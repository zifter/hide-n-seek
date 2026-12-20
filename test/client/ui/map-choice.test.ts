// @vitest-environment happy-dom
// Map choice in the interface (add-map-choice 4.1, 4.2): the lobby and results map row (host and
// read-only), disabled maps with their reason, the solo map control, both languages, and no art
// download before the round's map is resolved.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../../src/client/app";
import { resetArtLoad } from "../../../src/client/art/assets";
import { dictionaries, setLang } from "../../../src/client/i18n";
import { mapName, mapRow } from "../../../src/client/ui/panels";
import { soloPanel, type SoloSettings } from "../../../src/client/ui/start";
import type { ClientMsg, RoomView } from "../../../src/shared/protocol";

const mem = { getItem: () => null, setItem: () => {} };
const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};

const room = (o: { host?: boolean; maps?: RoomView["maps"]; next?: string; phase?: string } = {}): RoomView =>
  ({
    code: "ABCD",
    level: "grandma-house",
    phase: o.phase ?? "lobby",
    nextLevel: o.next ?? "grandma-house",
    maps: o.maps ?? [{ id: "grandma-house" }, { id: "kitchen-pilot" }],
    players: [
      { id: "me", name: "Me", color: 0, host: o.host ?? true, connected: true, score: 0, role: "none", leader: false },
      { id: "b", name: "B", color: 1, host: !(o.host ?? true), connected: true, score: 0, role: "none", leader: false },
    ],
    self: { id: "me" },
  }) as unknown as RoomView;

beforeEach(() => setLang("en", mem));

describe("map row (add-map-choice 4.2)", () => {
  it("is absent while the room offers a single map (production today)", () => {
    expect(mapRow(room({ maps: [{ id: "grandma-house" }] }), () => {})).toBeNull();
    expect(mapRow({ ...room(), maps: undefined } as RoomView, () => {})).toBeNull();
  });

  it("the host picks a map or «Random»; each map shows its name and player range", () => {
    const sent: ClientMsg[] = [];
    const el = mapRow(room(), (m) => sent.push(m))!;
    const buttons = [...el.querySelectorAll<HTMLButtonElement>("button[data-map]")];
    expect(buttons.map((b) => b.dataset.map)).toEqual(["grandma-house", "kitchen-pilot", "random"]);
    expect(buttons[0]!.getAttribute("aria-pressed")).toBe("true");
    expect(buttons[0]!.textContent).toContain("House");
    expect(buttons[0]!.textContent).toContain("2–10 players");
    buttons[1]!.click();
    buttons[2]!.click();
    buttons[0]!.click(); // already chosen: nothing sent
    expect(sent).toEqual([
      { v: 2, t: "setLevel", level: "kitchen-pilot" },
      { v: 2, t: "setLevel", level: "random" },
    ]);
  });

  it("a map the players cannot play is disabled with its reason; a chosen one that became unplayable says why", () => {
    const el = mapRow(room({ maps: [{ id: "grandma-house" }, { id: "kitchen-pilot", reason: "range" }] }), () => {})!;
    const pilot = el.querySelector<HTMLButtonElement>('button[data-map="kitchen-pilot"]')!;
    expect(pilot.disabled).toBe(true);
    expect(pilot.title).toBe("Not for this many players");
    expect(el.querySelector(".map-reason")).toBeNull();
    const chosen = mapRow(room({ next: "kitchen-pilot", maps: [{ id: "grandma-house" }, { id: "kitchen-pilot", reason: "client_support" }] }), () => {})!;
    expect(chosen.querySelector(".map-reason")!.textContent).toBe("Someone needs to update the game first");
  });

  it("other players see the choice read-only; results name the next map", () => {
    const guest = mapRow(room({ host: false, next: "random" }), () => {})!;
    expect(guest.querySelector("button")).toBeNull();
    expect(guest.textContent).toContain("Random");
    const results = mapRow(room({ phase: "results", next: "kitchen-pilot" }), () => {}, true)!;
    expect(results.querySelector("h3")!.textContent).toBe("Next map: Kitchen");
  });

  it("both languages name the maps and every reason", () => {
    const { en, ru } = dictionaries();
    const keys = ["map.title", "map.house", "map.kitchen", "map.random", "map.players", "map.next", "map.update", "notice.map_fallback", "reveal.map"];
    for (const r of ["range", "client_support", "bots", "unknown", "not_host", "phase"]) keys.push(`map.reason.${r}`);
    for (const r of ["no_map_for_players", "no_map_for_clients", "no_map_for_bots"]) keys.push(`map.none.${r}`);
    for (const k of keys) {
      expect(en[k], k).toBeTruthy();
      expect(ru[k], k).toBeTruthy();
    }
    setLang("ru", mem);
    expect(mapName("grandma-house")).toBe("Дом");
    expect(mapName("random")).toBe("Случайная");
    expect(mapName("no-such-map")).toBe("no-such-map");
  });
});

describe("solo map control (add-map-choice 4.2)", () => {
  class MemStorage {
    m = new Map<string, string>();
    getItem(k: string) {
      return this.m.get(k) ?? null;
    }
    setItem(k: string, v: string) {
      this.m.set(k, v);
    }
  }
  afterEach(() => vi.unstubAllGlobals());

  it("shows the maps bots can play and «Random» when there is more than one, remembers the choice, and starts with it", async () => {
    vi.stubGlobal("localStorage", new MemStorage());
    const root = document.createElement("div");
    const starts: SoloSettings[] = [];
    soloPanel(root, { back: () => {}, maps: ["grandma-house"], start: async () => null });
    expect(root.querySelector(".solo-map")).toBeNull();
    const close = soloPanel(root, { back: () => {}, maps: ["grandma-house", "kitchen-pilot"], start: async (s) => (starts.push(s), null) });
    const buttons = [...root.querySelectorAll<HTMLButtonElement>(".solo-map button")];
    expect(buttons.map((b) => b.dataset.map)).toEqual(["grandma-house", "kitchen-pilot", "random"]);
    root.querySelector<HTMLButtonElement>('.solo-map button[data-map="random"]')!.click();
    root.querySelector<HTMLButtonElement>("button.primary")!.click();
    await flush();
    expect(starts.at(-1)?.map).toBe("random");
    close();
    // Remembered: the next panel opens on «Random».
    soloPanel(root, { back: () => {}, maps: ["grandma-house", "kitchen-pilot"], start: async () => null });
    expect(root.querySelector('.solo-map button[aria-pressed="true"]')!.getAttribute("data-map")).toBe("random");
    // A remembered map the server no longer offers falls back to the default.
    localStorage.setItem("nooks:solo", JSON.stringify({ map: "kitchen-pilot" }));
    soloPanel(root, { back: () => {}, maps: ["grandma-house", "test-map"], start: async () => null });
    expect(root.querySelector('.solo-map button[aria-pressed="true"]')!.getAttribute("data-map")).toBe("grandma-house");
  });
});

describe("no art download before the round's map is resolved (add-map-choice 4.1)", () => {
  class FakeSocket {
    readyState = 0;
    onopen: (() => void) | null = null;
    onmessage: ((e: { data: string }) => void) | null = null;
    onclose: (() => void) | null = null;
    onerror: (() => void) | null = null;
    sent: string[] = [];
    constructor(readonly url: string) {}
    send(d: string) {
      this.sent.push(d);
    }
    close() {}
  }
  let fetched: string[] = [];
  const stub = (lookup: object) => {
    fetched = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        fetched.push(String(url));
        if (String(url).includes("/api/rooms/lookup")) return { ok: true, json: async () => lookup };
        if (String(url).includes("/api/features")) return { ok: true, json: async () => ({ bots: true, botMaps: ["grandma-house"], build: "dev" }) };
        return new Response("nope", { status: 500 });
      }),
    );
  };
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    sessionStorage.clear();
    vi.stubGlobal("WebSocket", FakeSocket);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    resetArtLoad();
    history.replaceState(null, "", "/");
  });
  const art = () => fetched.filter((u) => u.startsWith("/assets/"));

  it("a cold direct link to a lobby fetches no pack while the player types a name", async () => {
    stub({ exists: true, phase: "lobby", playerCount: 2, takenColors: [], level: "grandma-house" });
    history.replaceState(null, "", "/KRQV");
    const app = new App(document.getElementById("app")!, {});
    app.route();
    await flush();
    expect(document.querySelector(".join-screen")).not.toBeNull();
    expect(document.querySelector(".join-screen [role=progressbar]")).toBeNull();
    await new Promise((r) => setTimeout(r, 50));
    expect(art()).toEqual([]);
  });

  it("a cold direct link into a running round fetches that round's pack at once", async () => {
    stub({ exists: true, phase: "seeking", playerCount: 2, takenColors: [], level: "grandma-house" });
    history.replaceState(null, "", "/KRQV");
    const app = new App(document.getElementById("app")!, {});
    app.route();
    await flush();
    expect(art()[0]).toBe("/assets/manifest.json");
  });

  it("the solo panel fetches nothing while the player picks the map and the rest", async () => {
    stub({});
    const app = new App(document.getElementById("app")!, {});
    app.route();
    await flush();
    (app as unknown as { showSolo(): void }).showSolo();
    await flush();
    expect(document.querySelector(".solo-screen")).not.toBeNull();
    expect(art()).toEqual([]);
  });
});
