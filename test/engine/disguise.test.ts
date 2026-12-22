import { describe, expect, it } from "vitest";
import { BODY, DISGUISE, MOVE, NET, ROUND } from "../../src/shared/constants";
import { disguisedCollision, propBox, propSources, tailTip, wobbleAt } from "../../src/shared/disguise";
import type { Box, Vec3 } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";
import { step, type Body } from "../../src/shared/physics";
import type { MaskState, ServerMsg } from "../../src/shared/protocol";
import { RoomEngine, type Player } from "../../src/worker/engine";
import { drain, join, newRoom, sent, T0 } from "./helpers";

const SEEK = T0 + ROUND.hidingMs;
/** A clear spot on the living room floor near the book on the coffee table. */
const NEAR_BOOK: Vec3 = [3.4, 0, 2.6];

/** A round with one cat and `mice` mice, all human. */
function round(mice = 2): { e: RoomEngine; cat: Player; m: Player[]; conn(p: Player): string } {
  const e = newRoom();
  for (let i = 0; i <= mice; i++) join(e, `c${i}`, `P${i}`, i, T0, i === 0 ? { ticket: "ticket" } : {});
  expect(e.startRound(T0)).toBe(true);
  const cat = e.seeker()!;
  drain(e);
  return { e, cat, m: e.hidersInPlay(), conn: (p) => p.conn! };
}

function place(p: Player, pos: Vec3, now = T0): void {
  p.pos = [...pos] as Vec3;
  p.groundY = pos[1];
  p.groundAt = p.lastMoveAt = now;
  p.air = false;
  p.budget = 0;
}

const masks = (e: RoomEngine, conn: string) => sent(e, conn).filter((m): m is ServerMsg & { t: "mask" } => m.t === "mask");
const slotOf = (p: Player) => p.mask?.slot;
const overlap = (a: Box, b: Box) => [0, 1, 2].every((i) => a.min[i]! < b.max[i]! - 1e-6 && a.max[i]! > b.min[i]! + 1e-6);

describe("disguise charges (spec hider-disguise)", () => {
  it("a mouse starts with one charge, spends it, and gets the next 60 s after the use", () => {
    const { e, m } = round();
    place(m[0]!, NEAR_BOOK);
    e.message(m[0]!.id, { t: "mask", on: true }, T0 + 10_000);
    expect(slotOf(m[0]!)).toBe("novel");
    expect(m[0]!.charges).toBe(0);
    e.advance(T0 + 69_999);
    expect(m[0]!.charges).toBe(0);
    drain(e);
    e.advance(T0 + 70_000);
    expect(m[0]!.charges).toBe(1);
    expect(masks(e, m[0]!.conn!).at(-1)!.mask).toMatchObject({ charges: 1, nextAt: null });
  });

  it("without a charge the request is refused and the mouse stays a mouse", () => {
    const { e, m } = round();
    place(m[0]!, NEAR_BOOK);
    e.message(m[0]!.id, { t: "mask", on: true }, T0 + 1000);
    e.message(m[0]!.id, { t: "mask", on: false }, T0 + 2000);
    expect(m[0]!.mask).toBeNull();
    drain(e);
    e.message(m[0]!.id, { t: "mask", on: true }, T0 + 3000);
    expect(m[0]!.mask).toBeNull();
    expect(masks(e, m[0]!.conn!).at(-1)!.error).toBe("noCharge");
  });

  it("charges do not stack over two unused minutes", () => {
    const { e, m } = round();
    e.advance(T0 + 120_000);
    expect(m[0]!.charges).toBe(1);
  });

  it("only the mouse itself hears about its charges", () => {
    const { e, cat, m } = round();
    place(m[0]!, NEAR_BOOK);
    e.message(m[0]!.id, { t: "mask", on: true }, T0 + 1000);
    expect(masks(e, m[0]!.conn!)).toHaveLength(1);
    expect(masks(e, m[1]!.conn!)).toHaveLength(0);
    expect(masks(e, cat.conn!)).toHaveLength(0);
    expect(JSON.stringify(e.statesFor(m[1]!))).not.toMatch(/charge|since|nextAt/);
  });
});

describe("allowed objects (spec hider-disguise)", () => {
  it("copies the nearest allowed object, and nothing else counts", () => {
    const { e, m } = round();
    // Next to the washing machine: the jar, not the laundry basket or the fern.
    place(m[0]!, [9.3, 0, 8.8]);
    e.message(m[0]!.id, { t: "mask", on: true }, T0 + 1000);
    expect(slotOf(m[0]!)).toBe("washing-jar");
  });

  it("with nothing within 3 m a forced request is refused and keeps the charge", () => {
    const { e, m } = round();
    place(m[0]!, [7, 0, 9]);
    const far = [...propSources(FLAT).values()].every((s) => Math.hypot(...s.placement.pos.map((v, i) => v - m[0]!.pos[i]!)) > DISGUISE.range);
    if (!far) m[0]!.pos = [7, 50, 9];
    e.message(m[0]!.id, { t: "mask", on: true }, T0 + 1000);
    expect(m[0]!.mask).toBeNull();
    expect(m[0]!.charges).toBe(1);
    expect(masks(e, m[0]!.conn!).at(-1)!.error).toBe("nothingNear");
  });

  it("works in hiding and seeking; the cat, ghosts and the lobby cannot", () => {
    const { e, cat, m } = round();
    place(m[0]!, NEAR_BOOK);
    e.message(m[0]!.id, { t: "mask", on: true }, T0 + 10_000);
    expect(m[0]!.mask).not.toBeNull();
    e.advance(SEEK);
    cat.pos = [...NEAR_BOOK] as Vec3;
    e.message(cat.id, { t: "mask", on: true }, SEEK + 100);
    expect(cat.mask).toBeNull();
    m[1]!.role = "ghost";
    e.message(m[1]!.id, { t: "mask", on: true }, SEEK + 100);
    expect(m[1]!.mask).toBeNull();
  });
});

describe("overlap (spec hider-disguise)", () => {
  it("refuses a spot where another disguised mouse is, without using the charge", () => {
    const { e, m } = round();
    place(m[0]!, NEAR_BOOK);
    place(m[1]!, [NEAR_BOOK[0] + 0.05, 0, NEAR_BOOK[2]]);
    e.message(m[0]!.id, { t: "mask", on: true }, T0 + 1000);
    e.message(m[1]!.id, { t: "mask", on: true }, T0 + 1100);
    expect(m[1]!.mask).toBeNull();
    expect(m[1]!.charges).toBe(1);
    expect(masks(e, m[1]!.conn!).at(-1)!.error).toBe("noRoom");
  });

  it("counts the whole height of an object: no cactus under a cactus in the air", () => {
    const { e, m } = round();
    place(m[0]!, [7, 0.38, 2.6]);
    m[0]!.air = true;
    place(m[1]!, [7, 0, 2.6]);
    e.setMask(m[0]!, true, T0 + 100);
    expect(propSources(FLAT).get(slotOf(m[0]!)!)!.kind).toBe("cactus");
    e.setMask(m[1]!, true, T0 + 100);
    expect(m[1]!.mask).toBeNull();
    expect(m[1]!.charges).toBe(1);
  });

  it("two objects sliding at each other stop side by side, on the client's step and the server's check", () => {
    const { e, m } = round();
    place(m[0]!, NEAR_BOOK);
    place(m[1]!, [NEAR_BOOK[0], 0, NEAR_BOOK[2] + 0.9]);
    e.message(m[0]!.id, { t: "mask", on: true }, T0 + 1000);
    e.message(m[1]!.id, { t: "mask", on: true }, T0 + 1000);
    const a = m[0]!;
    const b = m[1]!;
    const solid = disguisedCollision(FLAT, b.mask!.slot, [{ slot: a.mask!.slot, pos: a.pos }]);
    let body: Body = { pos: [...b.pos] as Vec3, vy: 0, onGround: true };
    drain(e);
    for (let i = 0, now = T0 + 1100; i < 30; i++, now += 100) {
      for (let k = 0; k < 6; k++) body = step(body, { vx: 0.1, vz: -MOVE.mouseSpeed * DISGUISE.speedFactor, jump: false }, MOVE.dt, solid, BODY.mouse);
      e.message(b.id, { t: "move", pos: body.pos, yaw: 0, air: !body.onGround }, now);
      expect(overlap(propBox(FLAT, { slot: a.mask!.slot, pos: a.pos })!, propBox(FLAT, { slot: b.mask!.slot, pos: b.pos })!)).toBe(false);
    }
    expect(sent(e, b.conn!).some((x) => x.t === "correct")).toBe(false);
    // Close to it, not stopped somewhere on the way.
    const [pa, pb] = [propBox(FLAT, { slot: a.mask!.slot, pos: a.pos })!, propBox(FLAT, { slot: b.mask!.slot, pos: b.pos })!];
    const gap = Math.max(pb.min[2] - pa.max[2], pb.min[0] - pa.max[0], pa.min[0] - pb.max[0]);
    expect(gap).toBeLessThan(0.06);
    // A client that pushes on is corrected.
    drain(e);
    const before = [...b.pos];
    e.message(b.id, { t: "move", pos: [a.pos[0], 0, a.pos[2] + 0.1], yaw: 0, air: false }, T0 + 6000);
    expect(b.pos).toEqual(before);
    expect(sent(e, b.conn!).some((x) => x.t === "correct")).toBe(true);
  });
});

describe("body and movement (spec hider-disguise)", () => {
  function masked() {
    const r = round();
    place(r.m[0]!, NEAR_BOOK);
    r.e.message(r.m[0]!.id, { t: "mask", on: true }, T0 + 1000);
    drain(r.e);
    return { ...r, p: r.m[0]! };
  }
  const corrected = (e: RoomEngine, p: Player) => sent(e, p.conn!).some((m) => m.t === "correct");

  it("slides at 40% of the walking speed; faster is corrected", () => {
    const { e, p } = masked();
    let z = p.pos[2];
    for (let i = 1; i <= 10; i++) e.message(p.id, { t: "move", pos: [p.pos[0], 0, (z += 0.119)], yaw: 0, air: false }, T0 + 1000 + i * 100);
    expect(corrected(e, p)).toBe(false);
    expect(p.pos[2]).toBeCloseTo(NEAR_BOOK[2] + 1.19, 5);
    for (let i = 11; i <= 20; i++) e.message(p.id, { t: "move", pos: [p.pos[0], 0, p.pos[2] - 0.29], yaw: 0, air: false }, T0 + 1000 + i * 100);
    expect(corrected(e, p)).toBe(true);
  });

  it("does not jump", () => {
    const { e, p } = masked();
    e.message(p.id, { t: "move", pos: [p.pos[0], 0.2, p.pos[2]], yaw: 0, air: true }, T0 + 1100);
    expect(p.pos[1]).toBe(0);
    expect(corrected(e, p)).toBe(true);
  });

  it("does not jump by reporting the air at ground height first, and still falls", () => {
    const { e, p } = masked();
    e.message(p.id, { t: "move", pos: [...p.pos], yaw: 0, air: true }, T0 + 1100);
    e.message(p.id, { t: "move", pos: [p.pos[0], 0.4, p.pos[2]], yaw: 0, air: true }, T0 + 1200);
    expect(p.pos[1]).toBe(0);
    expect(corrected(e, p)).toBe(true);
  });

  it("finishes the jump it changed shape in, once", () => {
    const { e, m } = round();
    const p = m[0]!;
    place(p, NEAR_BOOK);
    e.message(p.id, { t: "move", pos: [3.4, 0.2, 2.6], yaw: 0, air: true }, T0 + 100);
    e.message(p.id, { t: "mask", on: true }, T0 + 110);
    expect(slotOf(p)).toBe("novel");
    e.message(p.id, { t: "move", pos: [3.4, 0.4, 2.6], yaw: 0, air: true }, T0 + 200);
    expect(p.pos[1]).toBe(0.4);
    e.message(p.id, { t: "move", pos: [3.4, 0, 2.6], yaw: 0, air: false }, T0 + 600);
    expect(p.pos[1]).toBe(0);
    e.message(p.id, { t: "move", pos: [3.4, 0.2, 2.6], yaw: 0, air: true }, T0 + 700);
    expect(p.pos[1]).toBe(0);
  });

  it("returns by choice at the same place, and a double tap changes shape once", () => {
    const { e, p } = masked();
    const pos = [...p.pos];
    e.message(p.id, { t: "mask", on: true }, T0 + 1100);
    e.message(p.id, { t: "mask", on: false }, T0 + 1200);
    expect(p.mask).not.toBeNull();
    expect(masks(e, p.conn!).map((m) => m.error)).toEqual(["busy", "busy"]);
    e.message(p.id, { t: "mask", on: false }, T0 + 2000);
    expect(p.mask).toBeNull();
    expect(p.pos).toEqual(pos);
    expect(p.charges).toBe(0);
  });

  it("returns by itself after 45 s", () => {
    const { e, p } = masked();
    e.advance(T0 + 1000 + DISGUISE.maxMs - 1);
    expect(p.mask).not.toBeNull();
    e.advance(T0 + 1000 + DISGUISE.maxMs);
    expect(p.mask).toBeNull();
    expect(masks(e, p.conn!).at(-1)!.mask.prop).toBeNull();
  });

  it("ends with the round", () => {
    const { e, p } = masked();
    e.endRound("hiders", T0 + 5000);
    expect(p.mask).toBeNull();
  });
});

describe("the net and the clock (spec hider-disguise)", () => {
  /** The cat 1.2 m from a disguised mouse, facing it. */
  function facing(maskAt: number) {
    const r = round();
    const p = r.m[0]!;
    place(p, NEAR_BOOK);
    r.m[1]!.pos = [12, 0, 4.5];
    r.e.message(p.id, { t: "mask", on: true }, maskAt);
    r.e.advance(SEEK);
    place(r.cat, [NEAR_BOOK[0], 0, NEAR_BOOK[2] + 1.2], SEEK);
    return { ...r, p };
  }

  it("catches a disguised mouse, which becomes a ghost and a mouse again", () => {
    const { e, cat, p } = facing(SEEK - 1000);
    e.message(cat.id, { t: "swing", yaw: Math.PI }, SEEK + 1000);
    e.advance(SEEK + 1000 + NET.windUpMs);
    expect(p.role).toBe("ghost");
    expect(p.mask).toBeNull();
  });

  it("tests the object's body, not the mouse's: a net too high for a book goes over it", () => {
    const { e, cat, p } = facing(SEEK - 1000);
    // Feet 0.25 m above the object's: the sweep starts at 0.05 m, over a mouse's head but under it.
    const inReach = (object: boolean) => {
      const saved = p.mask;
      if (!object) p.mask = null;
      const r = (e as unknown as { reaches(a: Player, b: Player): boolean }).reaches(cat, p);
      p.mask = saved;
      return r;
    };
    cat.yaw = Math.PI;
    cat.pos = [cat.pos[0], 0.35, cat.pos[2]];
    expect(inReach(false)).toBe(true);
    expect(inReach(true)).toBe(false);
  });

  it("a real object is never caught, and the miss cools down", () => {
    const { e, cat, m } = round();
    e.advance(SEEK);
    m[0]!.pos = [12, 0, 4.5];
    m[1]!.pos = [12, 0, 4.5];
    place(cat, [7.3, 0, 2.6], SEEK);
    e.message(cat.id, { t: "swing", yaw: Math.PI / 2 }, SEEK + 1000);
    e.advance(SEEK + 1000 + NET.windUpMs);
    expect(e.hidersInPlay()).toHaveLength(2);
    expect(cat.nextSwingAt).toBe(SEEK + 1000 + NET.missCooldownMs);
  });

  it("a swing just after the 45 s tests the mouse body, even when both are applied late", () => {
    const { e, cat, p } = facing(SEEK - 40_000 + ROUND.hidingMs);
    const end = p.mask!.since + DISGUISE.maxMs;
    e.message(cat.id, { t: "swing", yaw: Math.PI }, end + 50 - NET.windUpMs);
    let maskAtSwing: unknown = "not tested";
    const self = e as unknown as { reaches(a: Player, b: Player): boolean };
    const orig = self.reaches.bind(e);
    self.reaches = (a, b) => (b === p && (maskAtSwing = b.mask), orig(a, b));
    e.advance(end + 400);
    expect(maskAtSwing).toBeNull();
    expect(p.role).toBe("ghost");
  });

  it("survives a restart with the same object and start time, and expires if the time passed meanwhile", () => {
    const { e, m } = round();
    const p = m[0]!;
    place(p, NEAR_BOOK);
    e.message(p.id, { t: "mask", on: true }, T0 + 1000);
    e.state.checkpointAt = T0 + 40_000;
    const json = e.serialize();
    const live = new Set(e.players.map((x) => x.conn!));
    const back = RoomEngine.restore(json, FLAT, T0 + 41_000, live);
    expect(back.player(p.id)!.mask).toEqual(p.mask);
    const late = RoomEngine.restore(json, FLAT, T0 + 1000 + DISGUISE.maxMs, live);
    expect(late.player(p.id)!.mask).toBeNull();
    // A room saved before disguises existed.
    const old = JSON.parse(json) as { players: Record<string, unknown>[] };
    for (const x of old.players) for (const k of ["mask", "charges", "nextChargeAt", "changeUntil"]) delete x[k];
    const o = RoomEngine.restore(JSON.stringify(old), FLAT, T0 + 41_000, live).player(p.id)!;
    expect(o).toMatchObject({ mask: null, charges: 1, nextChargeAt: null });
  });
});

describe("who sees what (spec hider-disguise, disguise visibility)", () => {
  it("the cat and friends get the object; a watcher gets no mice", () => {
    const { e, cat, m } = round();
    place(m[0]!, NEAR_BOOK);
    e.message(m[0]!.id, { t: "mask", on: true }, T0 + 1000);
    expect(e.statesFor(cat)).toHaveLength(0);
    e.advance(SEEK);
    const seen = (v: Player) => e.statesFor(v).find((s) => s.id === m[0]!.id);
    expect(seen(cat)!.prop!.slot).toBe("novel");
    expect(seen(m[1]!)!.prop!.slot).toBe("novel");
    join(e, "late", "Late", 9, SEEK + 100);
    expect(seen(e.players.at(-1)!)).toBeUndefined();
  });
});

describe("the flaw (spec hider-disguise, the disguise is slightly wrong)", () => {
  it("wobbles 3 to 7 s apart, at least once in any 10 s", () => {
    for (const seed of [1, 77, 123456, 4_000_000_000]) {
      const starts: number[] = [];
      let on = false;
      for (let t = T0; t < T0 + 300_000; t += 10) {
        const w = wobbleAt(seed, t) !== null;
        if (w && !on) starts.push(t);
        on = w;
      }
      const gaps = starts.slice(1).map((t, i) => t - starts[i]!);
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(2990);
      expect(Math.max(...gaps)).toBeLessThanOrEqual(7010);
      expect(new Set(gaps).size).toBeGreaterThan(5);
    }
  });

  it("the tail tip shows outside the object and not inside the wall behind the mouse", () => {
    const { e, m } = round();
    // Beside the washing machine with the back to the wall.
    place(m[0]!, [9.2, 0, 9.8]);
    m[0]!.yaw = Math.PI;
    e.message(m[0]!.id, { t: "mask", on: true }, T0 + 1000);
    const mask = m[0]!.mask!;
    const tip = tailTip(FLAT, mask.slot, m[0]!.pos, mask.tail);
    const b = propBox(FLAT, { slot: mask.slot, pos: m[0]!.pos })!;
    expect(tip[0] < b.min[0] || tip[0] > b.max[0] || tip[2] < b.min[2] || tip[2] > b.max[2]).toBe(true);
    expect(FLAT.boxes.some((x) => tip.every((v, i) => v > x.min[i]! && v < x.max[i]!))).toBe(false);
    expect(tip[2]).toBeLessThan(FLAT.bounds.max[2]);
  });
});
