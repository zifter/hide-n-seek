// build-version-refresh: a returning player gets the new build, never mid-round, never in a loop.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isSafePhase, VersionWatch } from "../../src/client/net/version";
import { isOtherBuild } from "../../src/shared/build";

function watch(build = "aaaaaaa") {
  const m = new Map<string, string>();
  const log: string[] = [];
  const w = new VersionWatch({
    build,
    reload: () => log.push("reload"),
    prompt: (b) => log.push(b ? `prompt:${b}` : "prompt:off"),
    store: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) },
  });
  return { w, log, m };
}

describe("version watch (build-version-refresh)", () => {
  it("same build: nothing happens", () => {
    const { w, log } = watch();
    w.server("aaaaaaa", true);
    expect(log).toEqual(["prompt:off"]);
    expect(w.pending).toBeNull();
  });

  it("another build on the title, in the lobby or on results: reloads once", () => {
    const { w, log } = watch();
    w.server("bbbbbbb", true);
    expect(log).toEqual(["reload"]);
  });

  it("after a reload that still got the old page (stale copy), it asks instead of looping", () => {
    const { w, log, m } = watch();
    m.set("nooks:reloadedFor", "bbbbbbb"); // this tab reloaded for bbbbbbb already
    w.server("bbbbbbb", true);
    expect(log).toEqual(["prompt:bbbbbbb"]);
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

  it("the prompt's button reloads now and remembers the build", () => {
    const { w, log, m } = watch();
    w.server("bbbbbbb", false);
    w.reloadNow();
    expect(log.at(-1)).toBe("reload");
    expect(m.get("nooks:reloadedFor")).toBe("bbbbbbb");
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
