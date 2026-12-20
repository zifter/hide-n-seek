import { describe, expect, it } from "vitest";
import { BOTS, Posture, type PropKind } from "../../src/shared/constants";
import { wobbleWindows } from "../../src/shared/flaw";
import { LevelAdapter } from "../../src/shared/level/adapter";
import { KITCHEN_PILOT } from "../../src/shared/level/kitchen-pilot";
import { mapFor } from "../../src/shared/level/levels";
import type { Vec3 } from "../../src/shared/map";
import type { SnapPlayer } from "../../src/shared/protocol";
import { LosBudget, PerceptBuilder, type WindowCache } from "../../src/worker/bots/perceive";
import type { SelfView } from "../../src/worker/bots/types";

const map = mapFor("kitchen-pilot", "S");
const level = new LevelAdapter(KITCHEN_PILOT, "S");
const normal = BOTS.difficulty.normal;

const seeker = (pos: Vec3, yaw: number): SelfView => ({ role: "seeker", pos, yaw, posture: Posture.standing, carrying: false, disguised: null, charges: 0, swingReadyAt: 0, heldUntil: 0, prankReadyAt: 0 });
const mouse = (id: string, p: Vec3, posture: Posture = Posture.standing): SnapPlayer => [id, p[0], p[1], p[2], 0, 0, posture, "", 0, "", 0];
const disguised = (id: string, p: Vec3, kind: PropKind, flaw: number, variant = "a"): SnapPlayer => [id, p[0], p[1], p[2], 0, 0, Posture.standing, kind, 0, "", 0, variant, flaw];

function run(b: PerceptBuilder, self: SelfView, players: SnapPlayer[], from: number, to: number, windows: WindowCache = new Map(), budget = new LosBudget(1e9)) {
  for (let now = from; now <= to; now += 100) {
    budget.reset();
    b.update({ now, self, players, cheese: [], selfId: "me", map, level, budget, windows, difficulty: normal });
  }
}

describe("perception (add-solo-bots 1.6)", () => {
  // The seeker stands in the open middle of the kitchen facing west (-x): yaw = +pi/2.
  const eyeSelf = seeker([-4.5, 0, -2.4], Math.PI / 2);

  it("sees a mouse in front in the open after the reaction time, and not before", () => {
    const b = new PerceptBuilder();
    run(b, eyeSelf, [mouse("m", [-7.5, 0, -2.4])], 0, 300);
    expect(b.observations(300, normal.reactionMs).filter((o) => o.kind === "mouse")).toHaveLength(0);
    run(b, eyeSelf, [mouse("m", [-7.5, 0, -2.4])], 400, 900);
    const obs = b.observations(900, normal.reactionMs).filter((o) => o.kind === "mouse");
    expect(obs).toHaveLength(1);
    expect(Object.keys(obs[0]!).sort()).toEqual(["carrying", "firstSeenAt", "kind", "lastSeenAt", "pos", "posture", "track", "visible"]);
  });

  it("does not see a mouse behind a wall (the icebox)", () => {
    const b = new PerceptBuilder();
    const self = seeker([-9.5, 0, -1.5], 0); // facing north along the west wall
    run(b, self, [mouse("m", [-9.6, 0, -3.6], Posture.standing)], 0, 2000);
    expect(b.observations(2000, normal.reactionMs).filter((o) => o.kind === "mouse")).toHaveLength(0);
  });

  it("does not see a mouse outside the view (behind the seeker)", () => {
    const b = new PerceptBuilder();
    run(b, eyeSelf, [mouse("m", [-2, 0, -2.4])], 0, 2000);
    expect(b.observations(2000, normal.reactionMs).filter((o) => o.kind === "mouse")).toHaveLength(0);
  });

  it("forgets a brief glimpse shorter than the reaction time", () => {
    const b = new PerceptBuilder();
    run(b, eyeSelf, [mouse("m", [-7.5, 0, -2.4])], 0, 300);
    run(b, eyeSelf, [], 400, 3000);
    expect(b.observations(3000, normal.reactionMs).filter((o) => o.kind === "mouse")).toEqual([]);
  });

  it("emits one wobble event per window for a visible disguise, none for real props", () => {
    const seed = 777;
    const b = new PerceptBuilder();
    const cache: WindowCache = new Map();
    const p = disguised("d", [-7, 0, -2.4], "slipper", seed);
    const events: number[] = [];
    for (let now = 0; now <= 30_000; now += 100) {
      cache.set(seed, wobbleWindows(seed, now - 100, now + 300));
      b.update({ now, self: eyeSelf, players: [p], cheese: [], selfId: "me", map, level, budget: new LosBudget(1e9), windows: cache, difficulty: normal });
      for (const e of b.takeEvents()) events.push(e.at);
    }
    const windows = wobbleWindows(seed, 0, 30_000).filter((w) => w.start > 500);
    // Exactly one event per window, inside it.
    const counted = events.filter((at) => at > 500);
    expect(counted.length).toBe(windows.length);
    for (const at of counted) expect(windows.some((w) => at >= w.start && at <= w.end)).toBe(true);
  });

  it("emits no wobble event for a disguise out of view", () => {
    const seed = 778;
    const b = new PerceptBuilder();
    const cache: WindowCache = new Map();
    const back = disguised("d", [-2, 0, -2.4], "slipper", seed);
    for (let now = 0; now <= 30_000; now += 100) {
      cache.set(seed, wobbleWindows(seed, now - 100, now + 300));
      b.update({ now, self: eyeSelf, players: [back], cheese: [], selfId: "me", map, level, budget: new LosBudget(1e9), windows: cache, difficulty: normal });
    }
    expect(b.takeEvents()).toEqual([]);
  });

  it("checks a wobble where the disguise is now, and never after its window (review fix)", () => {
    const seed = 778;
    const cache: WindowCache = new Map();
    const front = disguised("d", [-7.5, 0, -2.4], "slipper", seed);
    const back = disguised("d", [-2, 0, -2.4], "slipper", seed);
    const all = wobbleWindows(seed, 0, 30_000);
    const first = all.find((w) => w.start > 1_000)!;
    // Tracked in front; the disguise is behind the seeker during the window: no event.
    const b = new PerceptBuilder();
    for (let now = 0; now <= first.end + 200; now += 100) {
      cache.set(seed, wobbleWindows(seed, now - 100, now + 300));
      const at = now >= first.start - 100 ? back : front;
      b.update({ now, self: eyeSelf, players: [at], cheese: [], selfId: "me", map, level, budget: new LosBudget(1e9), windows: cache, difficulty: normal });
    }
    expect(b.takeEvents().filter((e) => e.at >= first.start)).toEqual([]);
    // A window that already ended gives nothing, even if the tick runs just after it.
    const c = new PerceptBuilder();
    for (let now = 0; now <= 30_000; now += 100) {
      cache.set(seed, wobbleWindows(seed, now - 100, now + 300));
      c.update({ now, self: eyeSelf, players: [front], cheese: [], selfId: "me", map, level, budget: new LosBudget(1e9), windows: cache, difficulty: normal });
    }
    for (const e of c.takeEvents()) expect(all.some((w) => e.at >= w.start && e.at <= w.end)).toBe(true);
  });

  it("a disguised hider is observed exactly like a real prop of that kind", () => {
    const b = new PerceptBuilder();
    // The real slippers by the stove, and a disguised hider as a slipper in front of the seeker.
    const self = seeker([-3.7, 0, -4.8], 0);
    run(b, self, [disguised("d", [-3.7, 0, -6.2], "slipper", 5)], 0, 1500);
    const props = b.observations(1500, normal.reactionMs).filter((o) => o.kind === "prop" && o.propKind === "slipper");
    expect(props.length).toBeGreaterThanOrEqual(2);
    const shape = (o: object) => Object.keys(o).sort().join(",");
    expect(new Set(props.map(shape)).size).toBe(1);
    expect(JSON.stringify(props)).not.toContain('"d"');
  });

  it("respects the shared line-of-sight budget: a spent budget sees nothing", () => {
    const b = new PerceptBuilder();
    const budget = new LosBudget(0);
    run(b, eyeSelf, [mouse("m", [-7.5, 0, -2.4])], 0, 2000, new Map(), budget);
    expect(b.observations(2000, normal.reactionMs)).toEqual([]);
  });

  it("dark zones halve the view range", () => {
    const darkDef = { ...KITCHEN_PILOT, zones: KITCHEN_PILOT.zones.map((z) => ({ ...z, mood: "dark-cellar" })) };
    const dark = new LevelAdapter(darkDef, "S");
    const self = seeker([-1.5, 0, -2.4], Math.PI / 2);
    const target = mouse("m", [-8.5, 0, -2.4]); // 7 m: inside 12 m, outside 6 m
    const see = (lv: LevelAdapter) => {
      const b = new PerceptBuilder();
      for (let now = 0; now <= 2000; now += 100) b.update({ now, self, players: [target], cheese: [], selfId: "me", map, level: lv, budget: new LosBudget(1e9), windows: new Map(), difficulty: normal });
      return b.observations(2000, normal.reactionMs).filter((o) => o.kind === "mouse").length;
    };
    expect(see(level)).toBe(1);
    expect(see(dark)).toBe(0);
  });

  it("an airborne disguised slipper is observed with exactly the values of a real slipper", () => {
    const b = new PerceptBuilder();
    const self = seeker([-3.7, 0, -4.8], 0);
    const airborne: SnapPlayer = ["d", -3.7, 0, -6.2, 0, 0, Posture.airborne, "slipper", 0.123, "", 0, "a", 9];
    run(b, self, [airborne], 0, 1500);
    const props = b.observations(1500, normal.reactionMs).filter((o) => o.kind === "prop" && o.propKind === "slipper");
    expect(props.length).toBeGreaterThanOrEqual(3);
    for (const o of props) {
      expect(o.posture).toBe(Posture.standing);
      expect(o.carrying).toBe(false);
      for (const v of [...o.pos, o.propYaw!]) expect(Math.round(v * 100) / 100).toBe(v);
    }
  });

  it("a sighting, an absence and a second sighting do not add up to the reaction time", () => {
    const b = new PerceptBuilder();
    run(b, eyeSelf, [mouse("m", [-7.5, 0, -2.4])], 0, 0);
    run(b, eyeSelf, [], 100, 500);
    run(b, eyeSelf, [mouse("m", [-7.5, 0, -2.4])], 600, 900);
    expect(b.observations(900, normal.reactionMs).filter((o) => o.kind === "mouse")).toEqual([]);
    run(b, eyeSelf, [mouse("m", [-7.5, 0, -2.4])], 1000, 1500);
    expect(b.observations(1500, normal.reactionMs).filter((o) => o.kind === "mouse")).toHaveLength(1);
  });

  it("uses camera-space depth: nothing directly underfoot, and nothing above the vertical frustum off the view axis", () => {
    // Facing -x (yaw pi/2); a mouse 1 m away at 45 degrees to the side: inside the horizontal field
    // of view, but below the vertical one in camera space (the old check used horizontal distance).
    const side = new PerceptBuilder();
    run(side, eyeSelf, [mouse("m", [-4.5 - Math.SQRT1_2, 0, -2.4 - Math.SQRT1_2])], 0, 2000);
    expect(side.observations(2000, normal.reactionMs).filter((o) => o.kind === "mouse")).toEqual([]);
    const under = new PerceptBuilder();
    run(under, eyeSelf, [mouse("m", [-4.52, 0, -2.4])], 0, 2000);
    expect(under.observations(2000, normal.reactionMs).filter((o) => o.kind === "mouse")).toEqual([]);
    // Farther along the same bearing it is on screen.
    const far = new PerceptBuilder();
    run(far, eyeSelf, [mouse("m", [-4.5 - 2.5, 0, -2.4 - 0.8])], 0, 2000);
    expect(far.observations(2000, normal.reactionMs).filter((o) => o.kind === "mouse")).toHaveLength(1);
  });
});

describe("observable clues (add-solo-bots D3, 4.1)", () => {
  const eyeSelf = seeker([-4.5, 0, -2.4], Math.PI / 2); // open kitchen, facing west
  const step = (b: PerceptBuilder, self: SelfView, players: SnapPlayer[], now: number, cheese: import("../../src/shared/protocol").CheeseView[] = []) =>
    b.update({ now, self, players, cheese, selfId: "me", map, level, budget: new LosBudget(1e9), windows: new Map(), difficulty: normal });

  it("a prank on an object in view is a clue; a prank out of view is not", () => {
    const b = new PerceptBuilder();
    b.notePrank([-7.5, 0.4, -2.4], 1000); // in front
    step(b, eyeSelf, [], 1000);
    expect(b.takeClues().map((c) => c.kind)).toEqual(["prank"]);
    b.notePrank([-1.5, 0.4, -2.4], 1100); // behind the seeker
    step(b, eyeSelf, [], 1100);
    expect(b.takeClues()).toEqual([]);
  });

  it("a crumb trail is a clue only when a crumb is on screen", () => {
    const carrier: SnapPlayer = ["c", -1.5, 0, -2.4, 0, 0, Posture.standing, "", 0, "p1", 0];
    const b = new PerceptBuilder();
    for (let now = 0; now <= 1200; now += 100) step(b, eyeSelf, [carrier], now);
    expect(b.takeClues().filter((c) => c.kind === "crumb")).toEqual([]);
    const ahead: SnapPlayer = ["c", -7, 0, -2.4, 0, 0, Posture.standing, "", 0, "p1", 0];
    for (let now = 1300; now <= 2500; now += 100) step(b, eyeSelf, [ahead], now);
    expect(b.takeClues().some((c) => c.kind === "crumb")).toBe(true);
  });

  it("Missing cheese not yet seen: no clue until the bot sees the empty spot", () => {
    const spot: Vec3 = [-7.5, 0, -2.4];
    const piece = { id: "p1", state: "home" as const, pos: spot, carrier: null };
    const b = new PerceptBuilder();
    // Seen at home while facing it, then taken while the seeker looks the other way.
    for (let now = 0; now <= 1200; now += 100) step(b, eyeSelf, [], now, [piece]);
    const away = seeker([-4.5, 0, -2.4], -Math.PI / 2);
    for (let now = 1300; now <= 3000; now += 100) step(b, away, [], now, [{ ...piece, state: "carried", pos: null, carrier: "x" }]);
    expect(b.takeClues().filter((c) => c.kind === "cheeseGone")).toEqual([]);
    for (let now = 3100; now <= 4000; now += 100) step(b, eyeSelf, [], now, [{ ...piece, state: "carried", pos: null, carrier: "x" }]);
    expect(b.takeClues().filter((c) => c.kind === "cheeseGone")).toHaveLength(1);
  });

  it("a cheese spot the bot never saw occupied gives no clue when seen empty", () => {
    const b = new PerceptBuilder();
    for (let now = 0; now <= 2000; now += 100) step(b, eyeSelf, [], now, [{ id: "p1", state: "carried", pos: null, carrier: "x" }]);
    expect(b.takeClues()).toEqual([]);
  });

  it("the seeker's facing is observed (a human sees where the cat looks)", () => {
    const b = new PerceptBuilder();
    b.setSeekerId("s");
    const self: SelfView = { ...eyeSelf, role: "hider" };
    const cat: SnapPlayer = ["s", -7, 0, -2.4, 1.2, 0, Posture.standing, "", 0, "", 0];
    for (let now = 0; now <= 1200; now += 100) step(b, self, [cat], now);
    const o = b.observations(1200, normal.reactionMs).find((x) => x.kind === "seeker");
    expect(o?.yaw).toBe(1.2);
  });
});
