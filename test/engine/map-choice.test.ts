// Map choice (add-map-choice 1.1, 1.2, 2.1-2.3): the registry, per-map tiers, the host's choice,
// the atomic round-start resolution with the persisted map draw, fallbacks and refusals, and client
// features. Three maps: the house, the kitchen pilot (private) and a test fixture map.
import { afterEach, describe, expect, it } from "vitest";
import { eligibleMaps, peekMapDraw } from "../../src/shared/level/choice";
import { DEFAULT_LEVEL, LEVELS, RANDOM_LEVEL, tierFor, type LevelEntry } from "../../src/shared/level/levels";
import type { ServerMsg } from "../../src/shared/protocol";
import type { EngineOptions } from "../../src/worker/engine";
import { Harness } from "./harness";

const TEST_MAP = "test-map";
const registry = LEVELS as Record<string, LevelEntry>;
const saved = new Map<string, LevelEntry | undefined>();

/** Adds or changes a registry entry for one test (restored after it). */
function patchLevel(id: string, patch: Partial<LevelEntry>): void {
  if (!saved.has(id)) saved.set(id, registry[id]);
  const base = registry[id] ?? registry["kitchen-pilot"]!;
  registry[id] = { ...base, ...patch };
}

/** The test fixture map: public, 2-10 players, the house's tier table, on the pilot's geometry. */
function addTestMap(patch: Partial<LevelEntry> = {}): void {
  patchLevel(TEST_MAP, { public: true, name: "map.test", features: [], ...patch });
}

afterEach(() => {
  for (const [id, entry] of saved) {
    if (entry) registry[id] = entry;
    else delete registry[id];
  }
  saved.clear();
});

/** A room on the house; `names[0]` holds the host ticket. */
function room(names: string[], opts: { engine?: Omit<EngineOptions, "random" | "economy">; seed?: number; level?: string; features?: Record<string, string[]> } = {}): Harness {
  const h = new Harness({ level: opts.level ?? DEFAULT_LEVEL, seed: opts.seed ?? 7, engine: opts.engine });
  names.forEach((n, i) => h.join(n, i, i === 0 ? "ticket-hash" : null, opts.features?.[n]));
  return h;
}

/** Plays the round in progress to its end (the hiders survive) and returns to results. */
function finishRound(h: Harness): void {
  if (h.s.phase === "hiding") h.toSeeking();
  if (h.s.phase === "seeking") h.advanceBy(h.s.phaseEndsAt! - h.t);
  expect(h.s.phase).toBe("results");
}

const NINE = ["a", "b", "c", "d", "e", "f", "g", "h", "i"];

describe("registry (1.1)", () => {
  it("the house is public for 2-10 players, the kitchen pilot is a private fixture; both use S/M and L/LG", () => {
    expect(LEVELS["grandma-house"]).toMatchObject({ public: true, name: "map.house", players: { min: 2, max: 10 }, features: [], largeAlternation: ["L", "LG"] });
    expect(LEVELS["kitchen-pilot"]).toMatchObject({ public: false, name: "map.kitchen", players: { min: 2, max: 10 }, features: [] });
    for (const id of ["grandma-house", "kitchen-pilot"]) {
      const e = LEVELS[id]!;
      expect(e.artPack).toBeTruthy();
      expect(e.preview).toMatch(/^\/ui\//);
      expect([2, 5, 6, 8].map((n) => tierFor(id, n))).toEqual(["S", "S", "M", "M"]);
      expect([0, 1, 2, 3].map((k) => tierFor(id, 9, k))).toEqual(["L", "LG", "L", "LG"]);
      expect(tierFor(id, 10, 1)).toBe("LG");
      // Out of range player counts clamp to the map's table.
      expect(tierFor(id, 1)).toBe("S");
      expect(tierFor(id, 12, 0)).toBe("L");
    }
  });
});

describe("per-map L/LG and «Random» without repeats (1.2)", () => {
  it("four large «Random» rounds over two maps alternate the maps, and each map plays L once and LG once", () => {
    addTestMap();
    // A production engine: the private pilot is out, the house and the test map remain.
    const h = room(NINE, { engine: { devLevels: false } });
    h.send("a", { t: "setLevel", level: RANDOM_LEVEL });
    expect(h.s.nextLevel).toBe(RANDOM_LEVEL);
    const played: [string, string][] = [];
    for (let r = 0; r < 4; r++) {
      h.send("a", r === 0 ? { t: "start" } : { t: "nextRound" });
      expect(h.s.phase).toBe("hiding");
      played.push([h.s.level!, h.s.round!.tier!]);
      finishRound(h);
    }
    for (let i = 1; i < 4; i++) expect(played[i]![0]).not.toBe(played[i - 1]![0]);
    for (const id of ["grandma-house", TEST_MAP]) expect(played.filter(([l]) => l === id).map(([, t]) => t)).toEqual(["L", "LG"]);
    expect(h.s.largeRounds).toEqual({ "grandma-house": 2, [TEST_MAP]: 2 });
    expect(h.s.mapRng!.draws).toBe(4);
  });

  it("with one eligible map «Random» repeats it", () => {
    const h = room(["a", "b", "c"], { engine: { devLevels: false } });
    h.send("a", { t: "setLevel", level: RANDOM_LEVEL });
    for (let r = 0; r < 3; r++) {
      h.send("a", r === 0 ? { t: "start" } : { t: "nextRound" });
      expect(h.s.level).toBe("grandma-house");
      finishRound(h);
    }
    expect(h.s.mapRng!.draws).toBe(3);
  });
});

describe("setLevel (2.1)", () => {
  const refusal = (h: Harness, n: string) => h.last(n, "error") as Extract<ServerMsg, { t: "error" }> | undefined;

  it("refuses a non-host, an unknown or private map, a map outside the player range, an unsupported map, and a choice during a round", () => {
    addTestMap({ players: { min: 3, max: 4 } });
    patchLevel("feature-map", { public: true, features: ["lift"] });
    const h = room(["a", "b", "c", "d", "e"], { engine: { devLevels: false } });
    h.send("b", { t: "setLevel", level: TEST_MAP });
    expect(refusal(h, "b")).toMatchObject({ code: "level_refused", params: { reason: "not_host" } });
    h.send("a", { t: "setLevel", level: "nowhere" });
    expect(refusal(h, "a")).toMatchObject({ code: "level_refused", params: { reason: "unknown" } });
    h.send("a", { t: "setLevel", level: "kitchen-pilot" }); // private on a production Worker
    expect(refusal(h, "a")).toMatchObject({ code: "level_refused", params: { reason: "unknown" } });
    h.send("a", { t: "setLevel", level: TEST_MAP }); // five connected, the map takes 3-4
    expect(refusal(h, "a")).toMatchObject({ code: "level_refused", params: { reason: "range" } });
    h.send("a", { t: "setLevel", level: "feature-map" }); // no client declared "lift"
    expect(refusal(h, "a")).toMatchObject({ code: "level_refused", params: { reason: "client_support" } });
    expect(h.s.nextLevel).toBe(DEFAULT_LEVEL);
    h.send("a", { t: "start" });
    h.send("a", { t: "setLevel", level: RANDOM_LEVEL });
    expect(refusal(h, "a")).toMatchObject({ code: "level_refused", params: { reason: "phase" } });
    expect(h.s.nextLevel).toBe(DEFAULT_LEVEL);
    // On results the host may choose again.
    finishRound(h);
    h.send("a", { t: "setLevel", level: RANDOM_LEVEL });
    expect(h.s.nextLevel).toBe(RANDOM_LEVEL);
  });

  it("the choice is in every room view: a late joiner's welcome and a reconnecting player's", () => {
    addTestMap();
    const h = room(["a", "b"]);
    h.send("a", { t: "setLevel", level: TEST_MAP });
    expect(h.last("b", "roomState")!.room.nextLevel).toBe(TEST_MAP);
    h.join("c", 2);
    expect(h.last("c", "welcome")!.room.nextLevel).toBe(TEST_MAP);
    h.drop("b");
    h.clear();
    expect(h.rejoin("b").ok).toBe(true);
    expect(h.last("b", "welcome")!.room.nextLevel).toBe(TEST_MAP);
    // The lobby keeps drawing the current map until a round resolves the choice (D4).
    expect(h.last("b", "welcome")!.room.level).toBe(DEFAULT_LEVEL);
    // The halt needs belt support, which these test clients do not declare (add-halt-s-tier).
    expect(h.last("b", "welcome")!.room.maps).toEqual([{ id: "grandma-house" }, { id: "halt", reason: "client_support" }, { id: "kitchen-pilot" }, { id: TEST_MAP }]);
  });
});

describe("atomic round start (2.2)", () => {
  it("«Random» over three eligible maps picks by the room's draw, never the last map, and draws once per committed start", () => {
    addTestMap();
    const h = room(["a", "b", "c"]);
    h.send("a", { t: "setLevel", level: RANDOM_LEVEL });
    const env = h.e.choiceEnv();
    for (let r = 0; r < 6; r++) {
      const rng = { ...h.s.mapRng! };
      const last = h.s.lastLevel;
      const all = eligibleMaps(h.e.entrants(h.s), env);
      expect(all).toEqual(["grandma-house", "kitchen-pilot", TEST_MAP]);
      const pool = last ? all.filter((id) => id !== last) : all;
      const want = pool[Math.floor(peekMapDraw(rng) * pool.length)];
      h.send("a", r === 0 ? { t: "start" } : { t: "nextRound" });
      expect(h.s.level).toBe(want);
      expect(h.s.level).not.toBe(last);
      expect(h.s.lastLevel).toBe(want);
      expect(h.s.mapRng).toEqual({ seed: rng.seed, draws: rng.draws + 1 });
      finishRound(h);
    }
  });

  it("a direct choice draws nothing, and a failed start changes nothing of the choice", () => {
    addTestMap();
    const h = room(["a"]);
    h.send("a", { t: "setLevel", level: RANDOM_LEVEL });
    const before = structuredClone({ rng: h.s.mapRng, last: h.s.lastLevel, large: h.s.largeRounds, level: h.s.level });
    h.send("a", { t: "start" }); // one player: the round cannot start
    expect(h.s.phase).toBe("lobby");
    expect({ rng: h.s.mapRng, last: h.s.lastLevel, large: h.s.largeRounds, level: h.s.level }).toEqual(before);
    h.join("b", 1);
    h.send("a", { t: "setLevel", level: TEST_MAP });
    h.send("a", { t: "start" });
    expect(h.s.level).toBe(TEST_MAP);
    expect(h.s.mapRng).toEqual(before.rng);
  });

  it("a restore between rounds resolves the same map and tier", () => {
    addTestMap();
    const h = room(NINE, { seed: 11 });
    h.send("a", { t: "setLevel", level: RANDOM_LEVEL });
    h.send("a", { t: "start" });
    finishRound(h);
    // The Room reloads on results: a fresh engine wakes from the stored state, then the host goes on.
    const stored = structuredClone(h.s);
    const live = new Map(NINE.map((n) => [h.id(n), { epoch: 1 }]));
    h.send("a", { t: "nextRound" });
    const first = { level: h.s.level, tier: h.s.round!.tier, rng: h.s.mapRng, large: h.s.largeRounds };
    const g = new Harness({ seed: 99 });
    g.e.wake(stored, null, live, h.t);
    g.e.handle(h.t, h.id("a"), { v: 2, t: "nextRound" });
    expect({ level: g.s.level, tier: g.s.round!.tier, rng: g.s.mapRng, large: g.s.largeRounds }).toEqual(first);
  });

  it("players leaving before the start: a map out of range falls back to the default with a notice", () => {
    addTestMap({ players: { min: 4, max: 6 } });
    const h = room(["a", "b", "c", "d"]);
    h.send("a", { t: "setLevel", level: TEST_MAP });
    expect(h.s.nextLevel).toBe(TEST_MAP);
    h.drop("c");
    h.drop("d");
    h.clear();
    h.send("a", { t: "start" });
    expect(h.s.phase).toBe("hiding");
    expect(h.s.level).toBe(DEFAULT_LEVEL);
    expect(h.last("b", "notice")).toMatchObject({ code: "map_fallback", params: { level: DEFAULT_LEVEL, reason: "range" } });
    // The choice stays for the next round.
    expect(h.s.nextLevel).toBe(TEST_MAP);
    expect(h.e.view(h.id("a"), h.t).maps).toContainEqual({ id: TEST_MAP, reason: "range" });
  });

  it("refuses the start when even the default map cannot be played: for the players, the clients, or the bots", () => {
    const cases: [Partial<LevelEntry>, EngineOptions | undefined, boolean, string][] = [
      [{ players: { min: 3, max: 10 } }, undefined, false, "no_map_for_players"],
      [{ features: ["lift"] }, undefined, false, "no_map_for_clients"],
      [{}, { levelReady: (id) => id !== DEFAULT_LEVEL }, true, "no_map_for_bots"],
    ];
    for (const [patch, engine, bots, reason] of cases) {
      patchLevel(DEFAULT_LEVEL, patch);
      const h = room(["a", "b"], { engine: engine ?? {} });
      if (bots) {
        h.send("a", { t: "setBots", count: 2 });
        expect(h.s.players.filter((p) => p.bot)).toHaveLength(2);
      }
      const before = structuredClone(h.s);
      h.send("a", { t: "start" });
      expect(h.last("a", "error")).toMatchObject({ code: "no_map", params: { reason } });
      expect(h.s.phase).toBe("lobby");
      expect(h.s.roundCounter).toBe(before.roundCounter);
      expect(h.s.lastLevel).toBeUndefined();
      registry[DEFAULT_LEVEL] = saved.get(DEFAULT_LEVEL)!;
      saved.delete(DEFAULT_LEVEL);
    }
  });

  it("with bots, a map without bot readiness falls back to the default; on results nothing changes when no map can start", () => {
    addTestMap();
    const h = room(["a", "b"], { engine: { levelReady: (id) => id !== TEST_MAP } });
    h.send("a", { t: "setLevel", level: TEST_MAP });
    h.send("a", { t: "setBots", count: 1 });
    h.send("a", { t: "start" });
    expect(h.s.level).toBe(DEFAULT_LEVEL);
    expect(h.last("a", "notice")).toMatchObject({ code: "map_fallback", params: { reason: "bots" } });
    finishRound(h);
    // Now the default map is not ready either: «next round» (with or without settings) is refused,
    // the room stays on results and nothing of the choice changes.
    h.e.levelReady = (id) => id === "kitchen-pilot";
    h.send("a", { t: "setLevel", level: TEST_MAP });
    const before = structuredClone(h.s);
    h.send("a", { t: "nextRound" });
    expect(h.last("a", "error")).toMatchObject({ code: "no_map", params: { reason: "no_map_for_bots" } });
    expect(h.s).toEqual(before);
    h.send("a", { t: "nextRound", settings: { bots: 1, difficulty: "normal", seekerMode: "rotate", botsSeek: false } });
    expect(h.last("a", "error")).toMatchObject({ code: "no_map", params: { reason: "no_map_for_bots" } });
    expect(h.s).toEqual(before);
  });
});

describe("client features (2.3)", () => {
  it("an old client (no features) makes a feature map ineligible; «Random» never picks it", () => {
    addTestMap({ features: ["lift"] });
    const h = room(["a", "b", "c"], { features: { a: ["lift"], b: ["lift"] }, engine: { devLevels: false } });
    expect(h.e.view(h.id("a"), h.t).maps).toEqual([{ id: "grandma-house" }, { id: TEST_MAP, reason: "client_support" }]);
    h.send("a", { t: "setLevel", level: RANDOM_LEVEL });
    for (let r = 0; r < 3; r++) {
      h.send("a", r === 0 ? { t: "start" } : { t: "nextRound" });
      expect(h.s.level).toBe(DEFAULT_LEVEL);
      finishRound(h);
    }
    // Once the old client leaves, the feature map is playable.
    h.drop("c");
    h.advanceBy(60_000);
    expect(h.e.view(h.id("a"), h.t).maps).toEqual([{ id: "grandma-house" }, { id: TEST_MAP }]);
  });

  it("an old client cannot join or rejoin a round on a feature map; the round goes on", () => {
    addTestMap({ features: ["lift"] });
    const f = { a: ["lift"], b: ["lift"], c: ["lift"] };
    const h = room(["a", "b", "c"], { features: f });
    h.send("a", { t: "setLevel", level: TEST_MAP });
    h.send("a", { t: "start" });
    expect(h.s.level).toBe(TEST_MAP);
    const round = h.s.round!.id;
    expect(h.join("old", 5)).toEqual({ ok: false, code: "client_update", params: { level: TEST_MAP } });
    expect(h.s.players.map((p) => p.name)).not.toContain("old");
    expect(h.join("new", 6, null, ["lift"]).ok).toBe(true);
    h.drop("c");
    expect(h.rejoin("c")).toEqual({ ok: false, code: "client_update", params: { level: TEST_MAP } });
    expect(h.rejoin("c", ["lift"]).ok).toBe(true);
    expect(h.s.phase).toBe("hiding");
    expect(h.s.round!.id).toBe(round);
    // Between rounds an old client joins; the map choice then accounts for it.
    finishRound(h);
    expect(h.join("old", 5).ok).toBe(true);
    h.send("a", { t: "nextRound" });
    expect(h.s.level).toBe(DEFAULT_LEVEL);
  });
});

describe("bots on a restored round (review of PR #23)", () => {
  it("a warm restore of a round on a map that failed its bot contract never steps bots, even though another map passed", () => {
    const h = room(["a"]);
    h.send("a", { t: "setBots", count: 3 });
    h.send("a", { t: "start" });
    expect(h.s.phase).toBe("hiding");
    expect(h.s.level).toBe(DEFAULT_LEVEL);
    h.run(500);
    const stored = structuredClone(h.s);
    const ckpt = h.e.checkpoint(h.t);
    const restore = (ready: (id: string) => boolean) => {
      const g = new Harness({ seed: 5, engine: { levelReady: ready } });
      g.e.wake(structuredClone(stored), ckpt, new Map([[h.id("a"), { epoch: 1 }]]), h.t + 100);
      let steps = 0;
      const step = g.e.bots.step.bind(g.e.bots);
      g.e.bots.step = (now: number) => {
        steps++;
        step(now);
      };
      g.at(h.t + 100).run(1000);
      return { g, steps };
    };
    // Only the pilot passed: the house round keeps its bots still; the room still offers bots.
    const failed = restore((id) => id === "kitchen-pilot");
    expect(failed.g.s.phase).toBe("hiding");
    expect(failed.g.e.botsAvailable()).toBe(true);
    expect(failed.g.e.botsRunHere()).toBe(false);
    expect(failed.steps).toBe(0);
    // Both passed: the same restore steps the bots.
    expect(restore(() => true).steps).toBeGreaterThan(0);
  });
});

describe("rooms stored before map choice (review of PR #23)", () => {
  /**
   * A room that played a round before map choice (no lastLevel, largeRounds, mapRng or nextLevel),
   * stored on results with the finished round's tier, then restored by the Room.
   */
  function legacyRoom(names: string[], tier: string, seed: number): Harness {
    const h = room(names, { seed });
    h.send("a", { t: "start" });
    finishRound(h);
    const stored = structuredClone(h.s);
    delete stored.lastLevel;
    delete stored.largeRounds;
    delete stored.mapRng;
    delete stored.nextLevel;
    stored.results!.tier = tier;
    h.e.wake(stored, null, new Map(names.map((n) => [h.id(n), { epoch: 1 }])), h.t);
    return h;
  }

  it("the first «Random» round after the upgrade never repeats the map the room last played", () => {
    addTestMap();
    for (let seed = 1; seed <= 12; seed++) {
      const h = legacyRoom(["a", "b", "c"], "S", seed);
      h.e.devLevels = false; // the house and the test map
      h.send("a", { t: "setLevel", level: RANDOM_LEVEL });
      h.send("a", { t: "nextRound" });
      expect(h.s.level, `seed ${seed}`).toBe(TEST_MAP);
    }
  });

  it("a never-played lobby has no last map; the next choice stays the default", () => {
    const h = room(["a", "b"]);
    const stored = structuredClone(h.s);
    delete stored.nextLevel;
    h.e.wake(stored, null, new Map(["a", "b"].map((n) => [h.id(n), { epoch: 1 }])), h.t);
    expect(h.s.lastLevel).toBeUndefined();
    expect(h.e.view(h.id("a"), h.t).nextLevel).toBe(DEFAULT_LEVEL);
    h.send("a", { t: "start" });
    expect(h.s.level).toBe(DEFAULT_LEVEL);
  });

  it("the L/LG alternation continues from the last large tier the room played, directly or after a detour", () => {
    addTestMap();
    for (const [last, next] of [["L", "LG"], ["LG", "L"]] as const) {
      // Straight on from results.
      const direct = legacyRoom(NINE, last, 3);
      direct.send("a", { t: "nextRound" });
      expect(direct.s.round!.tier).toBe(next);
      // Through the lobby (which clears the results and their tier).
      const lobby = legacyRoom(NINE, last, 3);
      lobby.send("a", { t: "toLobby" });
      lobby.send("a", { t: "start" });
      expect(lobby.s.round!.tier).toBe(next);
      // Another map's large round in between («Random» moves off the house first).
      const other = legacyRoom(NINE, last, 3);
      other.e.devLevels = false;
      other.send("a", { t: "setLevel", level: RANDOM_LEVEL });
      other.send("a", { t: "nextRound" });
      expect([other.s.level, other.s.round!.tier]).toEqual([TEST_MAP, "L"]);
      finishRound(other);
      other.send("a", { t: "nextRound" });
      expect([other.s.level, other.s.round!.tier]).toEqual([DEFAULT_LEVEL, next]);
      // A small round in between leaves the large count alone.
      const small = legacyRoom(NINE, last, 3);
      for (const n of NINE.slice(3)) small.drop(n);
      small.send("a", { t: "nextRound" });
      expect(small.s.round!.tier).toBe("S");
      finishRound(small);
      NINE.slice(3).forEach((_, k) => expect(small.join(`late${k}`, 3 + k).ok).toBe(true));
      small.send("a", { t: "nextRound" });
      expect(small.s.round!.tier).toBe(next);
    }
  });
});

describe("a map in the next-round settings (review of PR #23)", () => {
  it("is checked against the roster the settings make, all or nothing", () => {
    addTestMap({ players: { min: 2, max: 5 } });
    const h = room(["a"]);
    h.send("a", { t: "setBots", count: 8 });
    h.send("a", { t: "start" });
    finishRound(h);
    expect(h.e.view(h.id("a"), h.t).maps).toContainEqual({ id: TEST_MAP, reason: "range" });
    // Eight bots stay: the map does not fit, and nothing changes.
    const before = structuredClone(h.s);
    h.t += 3000;
    h.send("a", { t: "nextRound", settings: { bots: 8, level: TEST_MAP } });
    expect(h.last("a", "error")).toMatchObject({ code: "level_refused", params: { reason: "range", level: TEST_MAP } });
    expect(h.s).toEqual(before);
    // Fewer bots make it fit: the round starts on it.
    h.t += 3000;
    h.send("a", { t: "nextRound", settings: { bots: 3, level: TEST_MAP } });
    expect(h.s.phase).toBe("hiding");
    expect(h.s.level).toBe(TEST_MAP);
    expect(h.s.nextLevel).toBe(TEST_MAP);
  });
});
