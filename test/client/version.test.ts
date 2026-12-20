// build-version-refresh: a returning player gets the new build, never mid-round, never in a loop.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Session } from "../../src/client/net/session";
import { guardedSessionStore, isSafePhase, VersionWatch, type GuardedStore } from "../../src/client/net/version";
import { isOtherBuild } from "../../src/shared/build";

/** A fake guarded store: `persistent` false or `failWrites` makes every write fail. */
function store(opts: { persistent?: boolean; failWrites?: boolean } = {}) {
  const m = new Map<string, string>();
  const g: GuardedStore = {
    persistent: opts.persistent ?? true,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void g.set(k, v),
    removeItem: (k) => void m.delete(k),
    set: (k, v) => {
      if (!g.persistent || opts.failWrites) return false;
      m.set(k, v);
      return true;
    },
  };
  return { g, m };
}

function watch(build = "aaaaaaa", s = store()) {
  const log: string[] = [];
  const w = new VersionWatch({ build, reload: () => log.push("reload"), prompt: (b) => log.push(b ? `prompt:${b}` : "prompt:off"), store: s.g });
  return { w, log, m: s.m };
}

describe("version watch (build-version-refresh)", () => {
  it("same build: nothing happens", () => {
    const { w, log } = watch();
    w.server("aaaaaaa", true);
    expect(log).toEqual(["prompt:off"]);
    expect(w.pending).toBeNull();
  });

  it("another build on the title, in the lobby or on results: reloads once, remembering the attempt", () => {
    const { w, log, m } = watch();
    w.server("bbbbbbb", true);
    expect(log).toEqual(["reload"]);
    expect(JSON.parse(m.get("nooks:reloadAttempts")!)).toEqual(["bbbbbbb"]);
  });

  it("after a reload that still got the old page (stale copy), it asks instead of looping", () => {
    const { w, log, m } = watch();
    m.set("nooks:reloadAttempts", JSON.stringify(["bbbbbbb"]));
    w.server("bbbbbbb", true);
    expect(log).toEqual(["prompt:bbbbbbb"]);
  });

  it("a stale page never auto-reloads B, C, B in turn: one attempt per build, at most two until a match", () => {
    const s = store();
    const a = watch("aaaaaaa", s);
    a.w.server("bbbbbbb", true); // reload 1 (still aaaaaaa: stale)
    const b = watch("aaaaaaa", s);
    b.w.server("ccccccc", true); // reload 2
    const c = watch("aaaaaaa", s);
    c.w.server("bbbbbbb", true); // B again: asks
    const d = watch("aaaaaaa", s);
    d.w.server("ddddddd", true); // a new build but the cap is reached: asks
    expect([a.log, b.log, c.log, d.log]).toEqual([["reload"], ["reload"], ["prompt:bbbbbbb"], ["prompt:ddddddd"]]);
    // The page finally runs the server's build: the series ends, and a later deploy reloads again.
    const e = watch("ddddddd", s);
    e.w.server("ddddddd", true);
    expect(JSON.parse(s.m.get("nooks:reloadAttempts")!)).toEqual([]);
    e.w.server("eeeeeee", true);
    expect(e.log.at(-1)).toBe("reload");
  });

  it("storage that cannot persist (denied, full, failing later): it asks, never reloads", () => {
    for (const s of [store({ persistent: false }), store({ failWrites: true })]) {
      const { w, log } = watch("aaaaaaa", s);
      w.server("bbbbbbb", true);
      expect(log).toEqual(["prompt:bbbbbbb"]);
    }
  });

  it("mid-round it never reloads: it prompts, and reloads when the round is over", () => {
    const { w, log } = watch();
    w.server("bbbbbbb", false);
    expect(log).toEqual(["prompt:bbbbbbb"]);
    w.phase(false);
    expect(log).toEqual(["prompt:bbbbbbb", "prompt:bbbbbbb"]);
    w.phase(true);
    expect(log.at(-1)).toBe("reload");
  });

  it("the prompt's button reloads now", () => {
    const { w, log } = watch();
    w.server("bbbbbbb", false);
    w.reloadNow();
    expect(log.at(-1)).toBe("reload");
  });

  it("dev builds never count as different; phases", () => {
    expect(isOtherBuild("dev", "bbbbbbb")).toBe(false);
    expect(isOtherBuild("aaaaaaa", "dev")).toBe(false);
    expect(isOtherBuild("aaaaaaa", undefined)).toBe(false);
    expect(isOtherBuild("aaaaaaa", "bbbbbbb")).toBe(true);
    const { w, log } = watch("dev");
    w.server("bbbbbbb", true);
    expect(log).toEqual(["prompt:off"]);
    expect(["lobby", "results", null, undefined].every(isSafePhase)).toBe(true);
    expect(["hiding", "seeking"].some(isSafePhase)).toBe(false);
  });
});

describe("guarded session storage (build-version-refresh)", () => {
  const fake = (o: { throwSet?: boolean; throwGet?: boolean } = {}) => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => {
        if (o.throwGet) throw new Error("denied");
        return m.get(k) ?? null;
      },
      setItem: (k: string, v: string) => {
        if (o.throwSet) throw new DOMException("full", "QuotaExceededError");
        m.set(k, v);
      },
      removeItem: (k: string) => void m.delete(k),
      m,
    };
  };
  it("a working storage persists", () => {
    const st = fake();
    const g = guardedSessionStore(() => st as unknown as Storage);
    expect(g.persistent).toBe(true);
    expect(g.set("k", "v")).toBe(true);
    expect(st.m.get("k")).toBe("v");
  });
  it("writes rejected (QuotaExceededError) or the getter denied: not persistent, nothing throws, memory works", () => {
    for (const make of [() => fake({ throwSet: true }) as unknown as Storage, () => fake({ throwGet: true }) as unknown as Storage, (): Storage => { throw new Error("SecurityError"); }]) {
      const g = guardedSessionStore(make);
      expect(g.persistent).toBe(false);
      expect(g.set("k", "v")).toBe(false);
      expect(g.getItem("k")).toBe("v");
    }
  });

  it("Session: a seat token stays readable when writes are rejected from the start (full quota)", () => {
    const st = fake();
    st.m.set("nooks:token:KRQV", "tok");
    (st as unknown as { setItem: () => void }).setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    const g = guardedSessionStore(() => st as unknown as Storage);
    const session = new Session(g);
    expect(g.persistent).toBe(false);
    expect(session.token("KRQV")).toBe("tok");
    // A new token the page could not store is still what this page uses, and a clear wins over the stored one.
    session.setToken("KRQV", "tok2");
    expect(session.token("KRQV")).toBe("tok2");
    session.clearToken("KRQV");
    expect(session.token("KRQV")).toBeNull();
  });

  it("Session: a token write that fails after a good probe is kept in memory and read back", () => {
    const st = fake();
    const g = guardedSessionStore(() => st as unknown as Storage);
    const session = new Session(g);
    expect(g.persistent).toBe(true);
    session.setToken("KRQV", "old");
    expect(st.m.get("nooks:token:KRQV")).toBe("old");
    (st as unknown as { setItem: () => void }).setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    session.setToken("KRQV", "new");
    expect(session.token("KRQV")).toBe("new");
    expect(g.persistent).toBe(false);
    // Automatic reloads stay off once persistence failed.
    const log: string[] = [];
    new VersionWatch({ build: "aaaaaaa", reload: () => log.push("reload"), prompt: (b) => log.push(`prompt:${b}`), store: g }).server("bbbbbbb", true);
    expect(log).toEqual(["prompt:bbbbbbb"]);
  });
  it("a write that fails later turns persistence off", () => {
    const st = fake();
    const g = guardedSessionStore(() => st as unknown as Storage);
    (st as unknown as { setItem: () => void }).setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    expect(g.set("k", "v")).toBe(false);
    expect(g.persistent).toBe(false);
  });
});

describe("caching of the static files (build-version-refresh)", () => {
  const headers = readFileSync(new URL("../../public/_headers", import.meta.url), "utf8");
  /** The rules as path -> header lines (in file order). */
  const rules = new Map<string, string[]>();
  let cur: string | null = null;
  for (const line of headers.split("\n")) {
    if (!line.trim() || line.startsWith("#")) continue;
    if (!line.startsWith(" ")) rules.set((cur = line.trim()), []);
    else if (cur) rules.get(cur)!.push(line.trim());
  }
  it("the HTML entry revalidates on every load", () => {
    expect(rules.get("/")).toContain("Cache-Control: no-cache");
    expect(rules.get("/index.html")).toContain("Cache-Control: no-cache");
  });
  it("only hashed build files are immutable; the art manifest and provenance drop it", () => {
    expect(rules.get("/assets/*")).toContain("Cache-Control: public, max-age=31536000, immutable");
    for (const p of ["/assets/manifest.json", "/assets/provenance.json"]) expect(rules.get(p)).toEqual(["! Cache-Control", "Cache-Control: no-cache"]);
    // Every other file under public/assets has a content hash in its name.
    for (const f of readdirSync(new URL("../../public/assets/", import.meta.url))) {
      if (f === "manifest.json" || f === "provenance.json") continue;
      expect(f, f).toMatch(/\.[0-9a-f]{8,}\.[a-z0-9]+$/);
    }
  });
});
