// @vitest-environment happy-dom
// Map choice in the interface (add-map-choice 4.1, 4.2): the lobby and results map row (host and
// read-only), disabled maps with their reason, the solo map control, both languages, and no art
// download before the round's map is resolved.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../../src/client/app";
import { resetArtLoad } from "../../../src/client/art/assets";
import { dictionaries, setLang } from "../../../src/client/i18n";
import { mapName, mapRefusalText, mapRow } from "../../../src/client/ui/panels";
import { renderLobby } from "../../../src/client/ui/screens/lobby";
import { renderPause } from "../../../src/client/ui/screens/pause";
import { renderResults } from "../../../src/client/ui/screens/results";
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
    // The reason is in view, not only in the hover title (touch screens).
    expect(el.querySelector('.map-why[data-map="kitchen-pilot"]')!.textContent).toBe("Kitchen: Not for this many players");
    expect(el.querySelector(".map-reason")).toBeNull();
    const chosen = mapRow(room({ next: "kitchen-pilot", maps: [{ id: "grandma-house" }, { id: "kitchen-pilot", reason: "client_support" }] }), () => {})!;
    expect(chosen.querySelector(".map-reason")!.textContent).toBe("Someone needs to update the game first");
  });

  it("other players see the choice read-only; results name the next map", () => {
    const guest = mapRow(room({ host: false, next: "random" }), () => {})!;
    expect(guest.querySelector("button")).toBeNull();
    expect(guest.textContent).toContain("Random");
    const results = mapRow(room({ phase: "results", next: "kitchen-pilot" }), () => {}, true)!;
    expect(results.querySelector("h3")!.textContent).toBe("Next map: Kitchen · Played: House");
    expect(mapRow(room(), () => {})!.querySelector(".map-current")).toBeNull();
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

describe("a round on a map this client cannot play (review of PR #23)", () => {
  const sockets: Live[] = [];
  class Live {
    readyState = 0;
    onopen: (() => void) | null = null;
    onmessage: ((e: { data: string }) => void) | null = null;
    onclose: ((e: { code: number; reason: string }) => void) | null = null;
    onerror: (() => void) | null = null;
    sent: string[] = [];
    closed = false;
    constructor(readonly url: string) {
      sockets.push(this);
    }
    send(d: string) {
      this.sent.push(d);
    }
    close() {
      this.closed = true;
    }
    refuse() {
      this.readyState = 1;
      this.onopen?.();
      this.onmessage?.({ data: JSON.stringify({ v: 2, t: "error", code: "client_update", params: { level: "halt" } }) });
    }
  }
  beforeEach(() => {
    sockets.length = 0;
    document.body.innerHTML = '<div id="app"></div>';
    sessionStorage.clear();
    vi.stubGlobal("WebSocket", Live);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => (String(url).includes("lookup") ? { ok: true, json: async () => ({ exists: true, phase: "seeking", playerCount: 3, takenColors: [] }) } : new Response("no", { status: 500 }))),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    resetArtLoad();
    history.replaceState(null, "", "/");
  });
  const card = () => document.querySelector<HTMLElement>(".conn-card");

  for (const lang of ["en", "ru"] as const) {
    it(`a fresh join is settled with the reason and offered a reload, without retries (${lang})`, async () => {
      setLang(lang, mem);
      history.replaceState(null, "", "/KRQV");
      const app = new App(document.getElementById("app")!, {});
      app.route();
      await flush();
      const input = document.querySelector<HTMLInputElement>("#join-name")!;
      input.value = "Masha";
      input.dispatchEvent(new Event("input"));
      document.querySelector<HTMLFormElement>(".join-form")!.dispatchEvent(new Event("submit", { cancelable: true }));
      await flush();
      expect(sockets).toHaveLength(1);
      sockets[0]!.refuse();
      await flush();
      const text = lang === "ru" ? "Для этого раунда нужна новая версия: перезагрузите страницу" : "This round needs a newer version: reload the page";
      expect(document.querySelector(".join-screen .error")?.textContent).toBe(text);
      expect(document.querySelector<HTMLButtonElement>(".join-form button[type=submit]")!.disabled).toBe(false);
      expect(card()?.textContent).toContain(text);
      expect(card()?.querySelector("button.primary")?.textContent).toBe(lang === "ru" ? "Перезагрузить" : "Reload");
      expect(sockets[0]!.closed).toBe(true);
      await new Promise((r) => setTimeout(r, 50));
      expect(sockets).toHaveLength(1);
      app.current?.destroy();
    });
  }

  it("a reload with a stored seat is offered a reload card instead of a stuck connection card, and keeps the seat token", async () => {
    sessionStorage.setItem("nooks:token:KRQV", "tok");
    history.replaceState(null, "", "/KRQV");
    const app = new App(document.getElementById("app")!, {});
    app.route();
    await flush();
    sockets[0]!.refuse();
    await flush();
    // Only the reload card: the «getting back in» card is gone.
    expect([...document.querySelectorAll(".conn-card")].map((c) => c.textContent)).toEqual([expect.stringContaining("This round needs a newer version")]);
    expect(sessionStorage.getItem("nooks:token:KRQV")).toBe("tok");
    expect(sockets).toHaveLength(1);
    app.current?.destroy();
  });
});

describe("solo when only a non-default map is ready (review of PR #23)", () => {
  let bodies: { level?: string }[] = [];
  let botMaps: string[] = [];
  let ready: string[] = [];
  beforeEach(() => {
    bodies = [];
    document.body.innerHTML = '<div id="app"></div>';
    sessionStorage.clear();
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url).includes("/api/features")) return { ok: true, json: async () => ({ bots: true, botMaps, build: "dev" }) };
        if (String(url) === "/api/rooms") {
          const body = JSON.parse(String(init?.body)) as { level?: string };
          bodies.push(body);
          if (body.level && ready.includes(body.level)) return new Response(JSON.stringify({ code: "KRQV", hostTicket: "t" }), { status: 200 });
          return new Response(JSON.stringify({ error: "bots_unavailable", level: body.level }), { status: 503 });
        }
        return new Response("no", { status: 500 });
      }),
    );
    vi.stubGlobal("WebSocket", class { send() {} close() {} });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    history.replaceState(null, "", "/");
  });
  const openSolo = async () => {
    setLang("en", mem);
    const app = new App(document.getElementById("app")!, {});
    app.route();
    await flush();
    (app as unknown as { showSolo(): void }).showSolo();
    await flush();
    return app;
  };
  const start = async () => {
    document.querySelector<HTMLButtonElement>(".solo-screen button.primary")!.click();
    await flush();
  };

  it("sends the one ready map even though the picker is hidden; when it becomes unavailable, solo says bots are unavailable", async () => {
    botMaps = ["kitchen-pilot"];
    ready = [];
    await openSolo();
    expect(document.querySelector(".solo-map")).toBeNull(); // a single map: no picker
    await start();
    expect(bodies).toEqual([expect.objectContaining({ level: "kitchen-pilot" })]);
    expect(document.querySelector(".solo-screen .error")?.textContent).toBe("Bots are unavailable right now");
  });

  it("a refused map leaves the panel: the picker and the selection follow the maps left, and the retry plays one", async () => {
    botMaps = ["grandma-house", "kitchen-pilot"];
    ready = ["grandma-house"];
    await openSolo();
    document.querySelector<HTMLButtonElement>('.solo-map button[data-map="kitchen-pilot"]')!.click();
    await start();
    expect(bodies.at(-1)?.level).toBe("kitchen-pilot");
    // One map left: the picker is hidden, so the message names the map the next start plays.
    expect(document.querySelector(".solo-screen .error")?.textContent).toBe("Bots can’t play Kitchen right now. Start again to play House");
    expect(document.querySelector(".solo-map")).toBeNull();
    await start();
    expect(bodies.at(-1)?.level).toBe("grandma-house");
    expect(location.pathname).toBe("/KRQV");
  });
});

describe("refusals and the current map on the panels (review of PR #23)", () => {
  it("a refused start or choice is shown on the lobby and the results panel, in both languages", () => {
    for (const [lang, start, choice] of [
      ["en", "No map is ready for bots: remove the bots or wait for players", "Bots can’t play this map yet"],
      ["ru", "Ни одна карта не готова для ботов: уберите ботов или дождитесь игроков", "Боты пока не умеют играть на этой карте"],
    ] as const) {
      setLang(lang, mem);
      expect(mapRefusalText("no_map", { reason: "no_map_for_bots" })).toBe(start);
      expect(mapRefusalText("level_refused", { reason: "bots" })).toBe(choice);
      expect(mapRefusalText("settings_invalid", { reason: "x" })).toBeNull();
      const lobby = document.createElement("div");
      renderLobby(lobby, room(), { start: () => {}, copyLink: async () => true, status: start }, false);
      expect(lobby.querySelector(".panel-status")!.textContent).toBe(start);
      expect(lobby.querySelector(".panel-status")!.getAttribute("role")).toBe("alert");
      const results = document.createElement("div");
      const r = { ...room({ phase: "results" }), results: { roundId: 1, outcome: "hiders", delivered: 1, entries: [], awards: [], endedAt: 0 } } as unknown as RoomView;
      renderResults(results, r, { next: () => {}, lobby: () => {}, status: choice });
      expect(results.querySelector(".panel-status")!.textContent).toBe(choice);
    }
  });

  it("pause names the round's map", () => {
    const root = document.createElement("div");
    const stop = renderPause(root, { resume: () => {}, settings: () => {}, leave: () => {}, secondsLeft: () => 30, role: () => "hider", touch: false, map: "Kitchen" });
    expect(root.querySelector(".pause-map")!.textContent).toBe("Map: Kitchen");
    stop();
  });

  it("the solo change panel shows the room's choice, not the remembered map", () => {
    vi.stubGlobal("localStorage", { getItem: () => JSON.stringify({ map: "grandma-house" }), setItem: () => {} });
    const root = document.createElement("div");
    soloPanel(root, { back: () => {}, change: true, maps: ["grandma-house", "kitchen-pilot"], map: "kitchen-pilot", start: async () => null });
    expect(root.querySelector('.solo-map button[aria-pressed="true"]')!.getAttribute("data-map")).toBe("kitchen-pilot");
    vi.unstubAllGlobals();
  });
});

describe("a late solo answer after the player left the panel (fix-solo-late-answer)", () => {
  let release: (r: Response) => void = () => {};
  let sockets = 0;
  beforeEach(() => {
    sockets = 0;
    document.body.innerHTML = '<div id="app"></div>';
    sessionStorage.clear();
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("/api/features")) return { ok: true, json: async () => ({ bots: true, botMaps: ["grandma-house", "kitchen-pilot"], build: "dev" }) };
        if (String(url) === "/api/rooms") return new Promise<Response>((r) => (release = r));
        return new Response("no", { status: 500 });
      }),
    );
    vi.stubGlobal(
      "WebSocket",
      class {
        constructor() {
          sockets++;
        }
        send() {}
        close() {}
      },
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    history.replaceState(null, "", "/");
  });

  const leaveWhileCreating = async () => {
    setLang("en", mem);
    const app = new App(document.getElementById("app")!, {});
    app.route();
    await flush();
    (app as unknown as { showSolo(): void }).showSolo();
    await flush();
    document.querySelector<HTMLButtonElement>(".solo-screen button.primary")!.click();
    await flush();
    // Back while the room is being created.
    document.querySelector<HTMLButtonElement>(".solo-screen .title-top button")!.click();
    await flush();
    expect(document.querySelector(".solo-screen")).toBeNull();
    return app;
  };

  it("a refusal that arrives after Back does not reopen the panel", async () => {
    await leaveWhileCreating();
    release(new Response(JSON.stringify({ error: "bots_unavailable", level: "kitchen-pilot" }), { status: 503 }));
    await flush();
    expect(document.querySelector(".solo-screen")).toBeNull();
  });

  it("a room that arrives after Back is not entered", async () => {
    await leaveWhileCreating();
    release(new Response(JSON.stringify({ code: "KRQV", hostTicket: "t" }), { status: 200 }));
    await flush();
    expect(location.pathname).toBe("/");
    expect(sockets).toBe(0);
    expect(document.querySelector(".solo-screen")).toBeNull();
  });
});
