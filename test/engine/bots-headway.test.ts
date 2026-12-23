// A bot cat that does not get on goes another way (OpenSpec cat-gets-on).
import { describe, expect, it } from "vitest";
import { BODY, BOT_TUNING, MOVE } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { houseNamed } from "../../src/shared/maps/house";
import type { MapDef } from "../../src/shared/maps/types";
import { step, type Body } from "../../src/shared/physics";
import { rng, SeekerBrain } from "../../src/worker/bots/brain";
import { onScreen } from "../../src/worker/bots/perceive";
import type { Observation, Percept } from "../../src/worker/bots/types";

const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const inside = (b: SeekerBrain) => b as unknown as { path: { nextId(): string | null } | null; goal: { id: string } | null };

/** The cat from `from`, for `ms`, with a mouse that sits at `mouse`: where it was every 50 ms. `stays`: it cannot move at all. */
function runs(map: MapDef, from: Vec3, yaw: number, ms: number, seed: number, o: { mouse?: Vec3; stays?: boolean; each?: (now: number, b: SeekerBrain) => void } = {}): Vec3[] {
  const brain = new SeekerBrain(map, rng(seed));
  let body: Body = { pos: [...from] as Vec3, vy: 0, onGround: true };
  const way: Vec3[] = [];
  let [track, was] = [0, false];
  for (let now = 0; now < ms; now += 50) {
    const sees = !!o.mouse && onScreen("cat", body.pos, yaw, { id: "m", kind: "mouse", pos: o.mouse }, map.boxes, "normal");
    // Each time it comes into view it is another one to the cat.
    if (sees && !was) track++;
    was = sees;
    const seen: Observation[] = sees ? [{ kind: "mouse", pos: o.mouse!, yaw: 0, track }] : [];
    const p: Percept = { phase: "seeking", now, self: { pos: body.pos, yaw, onGround: body.onGround }, seen, objects: [], mask: { on: false, ready: false }, miceLeft: 3, difficulty: "normal" };
    const i = brain.think(p, body);
    o.each?.(now, brain);
    if (i.swing) break;
    yaw = i.yaw;
    if (!o.stays) for (let k = 0; k < 3; k++) body = step(body, { vx: i.vx, vz: i.vz, jump: k === 0 && i.jump }, MOVE.dt, map, BODY.cat);
    way.push(body.pos);
  }
  return way;
}

describe("a bot cat gets on", () => {
  it("goes to a mouse it sees round a corner instead of back to the last waypoint", () => {
    // In the winter garden it went to and fro here for up to 90 s, seeing the mouse from one end only.
    const mouse: Vec3 = [-0.31, 0, 6.16];
    const way = runs(houseNamed("house:ground"), [-1.83, 0, 4.86], 0.8, 6000, 1, { mouse });
    expect(Math.min(...way.map((p) => flat(p, mouse)))).toBeLessThan(1.5);
    expect(way.length).toBeLessThan(80);
  });

  it.each([
    ["big-upper", [7.7, 0, 3.84]],
    ["big-cellar", [7.15, 0.1, 5.7]],
  ] as const)("leaves the corner in %s where it once stood for the rest of the round", (house, corner) => {
    for (let seed = 1; seed <= 8; seed++) {
      const way = runs(houseNamed(`house:${house}`), [...corner] as Vec3, 0, 5000, seed);
      expect(Math.max(...way.map((p) => flat(p, [...corner] as Vec3))), `seed ${seed}`).toBeGreaterThan(BOT_TUNING.headwayWithin);
    }
  });

  it("tries another goal by another waypoint when nothing helps", () => {
    const map = houseNamed("house:ground");
    const from = map.waypoints.find((w) => w.id === "K-w")!.pos;
    const ways = new Map<number, string>();
    const goals = new Set<string>();
    runs(map, [from[0] - 0.4, from[1], from[2]], 0, 30_000, 3, {
      stays: true,
      each: (now, b) => {
        const { path, goal } = inside(b);
        if (goal) goals.add(goal.id);
        const id = path?.nextId();
        if (id) ways.set(Math.floor(now / (BOT_TUNING.headwayMs + 500)), id);
      },
    });
    expect(new Set(ways.values()).size).toBeGreaterThan(2);
    expect(goals.size).toBeGreaterThan(4);
  });
});
