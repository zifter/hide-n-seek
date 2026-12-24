// A swing is judged by where the cat looks when the hoop comes down, and by the mice it has on its screen (OpenSpec net-aim).
import { describe, expect, it } from "vitest";
import { MOVE, NET, NET_GUN, ROUND } from "../../src/shared/constants";
import { propBox } from "../../src/shared/disguise";
import type { Vec3 } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";
import { aimAt } from "../../src/shared/net-check";
import { netCatches, type FlyingNet } from "../../src/shared/net-gun";
import { parseClientMsg } from "../../src/shared/protocol";
import type { Player } from "../../src/worker/engine";
import { join, newRoom, T0 } from "./helpers";

const SEEK = T0 + ROUND.hidingMs;
const CAT: Vec3 = [5, 0, 8];
/** How far behind the room a client draws the others, ms. */
const DRAWN = 120;

/** The cat looks along the hall, a mouse before it; the third player is far away. */
function room() {
  const e = newRoom();
  const [cat, mouse, other] = ["Cat", "A", "B"].map((n, i) => e.player(join(e, `c${i + 1}`, n, i + 1, T0, i ? {} : { ticket: "ticket" })!)!) as [Player, Player, Player];
  e.start(T0);
  e.advance(SEEK);
  const put = (p: Player, pos: Vec3) => Object.assign(p, { pos: [...pos], groundY: pos[1] });
  put(cat, CAT);
  put(mouse, [6.2, 0, 8]);
  put(other, [12, 0, 4.5]);
  const press = (at: number, aim: { yaw: number; pitch: number }) => e.message(cat.id, { t: "swing", ...aim }, at);
  /** The hoop is down on the screen of the cat. */
  const down = (at: number, { yaw, pitch }: { yaw: number; pitch: number }, seen = at - DRAWN) => e.message(cat.id, { t: "move", pos: cat.pos, yaw, air: false, aim: { pitch, seen } }, at);
  /** The mouse runs across the view at full speed from `from` on, with a snapshot every 100 ms; where it is at a time. */
  const runs = (from: number, to: number) => {
    const at = (t: number): Vec3 => [6.2, 0, 7.4 + ((t - from) / 1000) * MOVE.mouseSpeed];
    for (let t = from; t <= to; t += 50) {
      put(mouse, at(t));
      if ((t - from) % 100 === 0) e.shown.note(e.hidersInPlay(), t);
    }
    return at;
  };
  return { e, cat, mouse, put, press, down, runs };
}
const beside = { yaw: Math.PI / 2 + 0.5, pitch: -0.5 };

describe("where the cat looks when the hoop is down", () => {
  it("counts, not where it looked at the press", () => {
    for (const hit of [true, false]) {
      const { mouse, press, down } = room();
      const on = aimAt(CAT, mouse.pos);
      press(SEEK + 1000, hit ? beside : on);
      down(SEEK + 1000 + NET.windUpMs, hit ? on : beside);
      expect(mouse.role).toBe(hit ? "caged" : "hider");
    }
  });

  it("may be heard of a little late, but never brings the hoop down sooner", () => {
    const late = room();
    late.press(SEEK + 1000, beside);
    late.e.advance(SEEK + 1000 + NET.windUpMs + 80);
    expect(late.mouse.role).toBe("hider");
    late.down(SEEK + 1000 + NET.windUpMs + 80, aimAt(CAT, late.mouse.pos));
    expect(late.mouse.role).toBe("caged");
    const soon = room();
    soon.press(SEEK + 1000, beside);
    soon.down(SEEK + 1010, aimAt(CAT, soon.mouse.pos));
    expect(soon.mouse.role).toBe("hider");
    soon.e.advance(SEEK + 1000 + NET.windUpMs);
    expect(soon.mouse.role).toBe("caged");
  });

  it("is where it looked at the press when nothing more is heard", () => {
    const { e, cat, mouse, press } = room();
    press(SEEK + 1000, aimAt(CAT, mouse.pos));
    e.advance(SEEK + 1000 + NET.windUpMs + NET.aimWaitMs - 1);
    expect(mouse.role).toBe("hider");
    e.advance(SEEK + 1000 + NET.windUpMs + NET.aimWaitMs);
    expect([mouse.role, cat.swing]).toEqual(["caged", null]);
  });

  it("counts for one swing only", () => {
    const { cat, mouse, press, down } = room();
    press(SEEK + 1000, beside);
    down(SEEK + 1150, beside);
    expect(cat.swing).toBeNull();
    down(SEEK + 1200, aimAt(CAT, mouse.pos));
    expect(mouse.role).toBe("hider");
  });

  it("standing next to a mouse is not enough", () => {
    const { mouse, put, press, down } = room();
    put(mouse, [5.5, 0, 8]);
    press(SEEK + 1000, { yaw: Math.PI / 2, pitch: 0 });
    down(SEEK + 1150, { yaw: Math.PI / 2, pitch: 0 });
    expect(mouse.role).toBe("hider");
  });
});

describe("a running mouse and a delay", () => {
  // 100 ms there and back: half of it before the cat sees something, half before the room hears of the swing.
  const [WAY, NOW] = [100, SEEK + 1500];
  const seen = NOW - WAY - DRAWN;

  it("is caught where the cat had it on its screen, not where it has got to", () => {
    for (const where of ["seen", "now"] as const) {
      const { mouse, press, down, runs } = room();
      const at = runs(SEEK + 1000, NOW);
      press(NOW - NET.windUpMs, beside);
      down(NOW, aimAt(CAT, at(where === "seen" ? seen : NOW)), seen);
      expect(mouse.role, where).toBe(where === "seen" ? "caged" : "hider");
    }
  });

  it("but not where it was long ago, whatever the client says", () => {
    const { mouse, press, down, runs } = room();
    const at = runs(SEEK + 1000, NOW);
    press(NOW - NET.windUpMs, beside);
    down(NOW, aimAt(CAT, at(NOW - 500)), NOW - 500);
    expect(mouse.role).toBe("hider");
    // Nor where it is going to be.
    const next = room();
    const way = next.runs(SEEK + 1000, NOW);
    next.press(NOW - NET.windUpMs, beside);
    next.down(NOW, aimAt(CAT, way(NOW + 300)), NOW + 300);
    expect(next.mouse.role).toBe("hider");
  });
});

describe("a press that is held up on its way", () => {
  // The hoop is down 150 ms after the press on the screen of the cat. The press comes 120 ms late, the news of the hoop in time.
  const HOOP = SEEK + 2000;
  const PRESS = HOOP - NET.windUpMs + 120;
  /** The cat runs on until the room lets the hoop come down. */
  const runsOn = ({ e, cat }: ReturnType<typeof room>, dir: 1 | -1) => {
    for (let t = HOOP + 50; t <= PRESS + NET.windUpMs; t += 50) e.message(cat.id, { t: "move", pos: [CAT[0], 0, CAT[2] + (dir * (t - HOOP) * MOVE.catSpeed) / 1000], yaw: Math.PI / 2, air: false }, t);
    e.advance(PRESS + NET.windUpMs);
  };

  it("is judged from where the cat was when its hoop came down", () => {
    for (const dir of [1, -1] as const) {
      const r = room();
      r.press(PRESS, beside);
      r.down(HOOP, aimAt(CAT, r.mouse.pos));
      // Never sooner than one wind-up after the press.
      expect(r.mouse.role).toBe("hider");
      runsOn(r, dir);
      expect(r.cat.pos[2]).not.toBeCloseTo(CAT[2], 1);
      expect(r.mouse.role).toBe("caged");
    }
    // Nor does running on bring the hoop over a mouse it was not over.
    const past = room();
    past.press(PRESS, beside);
    past.down(HOOP, aimAt([CAT[0], 0, CAT[2] + 0.4], past.mouse.pos));
    runsOn(past, 1);
    expect(past.mouse.role).toBe("hider");
  });

  it("looks back from the news of the hoop, not from the later moment", () => {
    const r = room();
    const at = r.runs(HOOP - 450, HOOP);
    const seen = HOOP - NET.rewindMs;
    const [x, y, z] = at(seen);
    r.press(PRESS, beside);
    // On the tail of the mouse: over nothing where it was 120 ms later.
    r.down(HOOP, aimAt(CAT, [x, y, z - 0.1]), seen);
    r.e.shown.note(r.e.hidersInPlay(), HOOP + 100);
    r.e.advance(PRESS + NET.windUpMs);
    expect(r.mouse.role).toBe("caged");
  });
});

describe("a mouse in disguise", () => {
  const slot = "novel";

  it("is caught by the object the cat sees, also when it has just changed", () => {
    const mask = { slot, turn: 0, seed: 1, tail: 0, since: SEEK };
    const { e, mouse, press, down } = room();
    const swing = (at: number, target: ReturnType<typeof aimAt>, seen: number) => {
      press(at, beside);
      down(at + NET.windUpMs, target, seen);
      return mouse.role;
    };
    mouse.mask = mask as never;
    e.shown.note(e.hidersInPlay(), SEEK + 1100);
    // Over the book, where the ears of a mouse would be.
    const ears = { yaw: Math.PI / 2, pitch: aimAt(CAT, [6.2, 0.22, 8]).pitch };
    expect(swing(SEEK + 1000, ears, SEEK + 1100)).toBe("hider");
    mouse.mask = null;
    e.shown.note(e.hidersInPlay(), SEEK + 2100);
    e.shown.note(e.hidersInPlay(), SEEK + 2200);
    mouse.mask = mask as never;
    // It is a book by now, but the cat still had the mouse before it.
    expect(swing(SEEK + 2100, ears, SEEK + 2150)).toBe("caged");
    const book = room();
    book.mouse.mask = mask as never;
    book.press(SEEK + 1000, beside);
    book.down(SEEK + 1150, aimAt(CAT, propBox(FLAT, { slot, pos: book.mouse.pos, turn: 0 })!));
    expect(book.mouse.role).toBe("caged");
  });
});

describe("the net of the net gun", () => {
  const net: FlyingNet = { id: "n", from: [0, 1, 0], to: [0, 1, 6], at: 0, endAt: 600 };
  const ever = (body: Vec3) => Array.from({ length: 61 }, (_, i) => netCatches(net, i * 10, body, [])).some(Boolean);

  it("gets a mouse it touches with its rim, and none beside it", () => {
    const edge = 0.16 + NET_GUN.radius;
    expect([ever([edge - 0.02, 0.8, 4]), ever([edge + 0.02, 0.8, 4])]).toEqual([true, false]);
    // Under it: a mouse is 0.36 m high.
    expect([ever([0, 1 - NET_GUN.radius - 0.34, 4]), ever([0, 1 - NET_GUN.radius - 0.38, 4])]).toEqual([true, false]);
  });

  it("gets nobody beyond the place where it comes down", () => {
    expect([ever([0, 0.8, 6.1]), ever([0, 0.8, 6.2])]).toEqual([true, false]);
  });

  it("is small when it leaves the gun, as it is drawn", () => {
    expect([ever([0.4, 0.8, 0.5]), ever([0.4, 0.8, 2.5])]).toEqual([false, true]);
  });
});

describe("the messages", () => {
  it("take where the cat looks, and do without it", () => {
    expect(parseClientMsg(JSON.stringify({ t: "swing", yaw: 1, pitch: -0.5 }))).toEqual({ t: "swing", yaw: 1, pitch: -0.5 });
    expect(parseClientMsg(JSON.stringify({ t: "swing", yaw: 1, pitch: "x" }))).toEqual({ t: "swing", yaw: 1 });
    const move = { t: "move", pos: [0, 0, 0], yaw: 1, air: false };
    expect(parseClientMsg(JSON.stringify({ ...move, aim: { pitch: 0.1, seen: 5 } }))).toEqual({ ...move, aim: { pitch: 0.1, seen: 5 } });
    for (const aim of [null, 3, { pitch: 1 }, { pitch: null, seen: 1 }]) expect(parseClientMsg(JSON.stringify({ ...move, aim }))).toEqual(move);
  });
});
