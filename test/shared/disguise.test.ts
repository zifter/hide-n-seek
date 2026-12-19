import { describe, expect, it } from "vitest";
import { BODY, DISGUISE, MOVE } from "../../src/shared/constants";
import { addCharge, disguiseOverlaps, disguiseSamples, nearestProp, settleCharges, settleDisguises, tryDisguise, tryUndisguise, DISGUISED_DIMS } from "../../src/shared/disguise";
import { capsuleSamples, sweep } from "../../src/shared/los";
import { HOUSE, type Box, type GameMap, type Vec3 } from "../../src/shared/map";
import { bodyBlocked } from "../../src/shared/physics";
import { newHiderRound } from "../../src/shared/rules";
import { walkRoute } from "./walk";

const mugMap: Pick<GameMap, "props"> = { props: [{ id: "m1", kind: "mug", pos: [0, 0, 0], yaw: 0 }] };
const req = (h = newHiderRound(), pos: Vec3 = [1.5, 0, 0], now = 0, others = [] as { id: string; prop: "mug"; pos: Vec3; yaw: number }[]) => ({ h, pos, yaw: 0, now, carrying: false, others });

describe("disguise charges", () => {
  it("first transform spends the charge, a new one is ready 60 s later", () => {
    const h = newHiderRound();
    const r = tryDisguise(mugMap, req(h));
    expect(r).toMatchObject({ ok: true, disguise: { prop: "mug" } });
    expect(h.charges).toBe(0);
    expect(h.nextChargeAt).toBe(60_000);
    settleCharges(h, 59_999);
    expect(h.charges).toBe(0);
    settleCharges(h, 60_000);
    expect(h.charges).toBe(1);
  });

  it("no charge: rejected, the hider stays a mouse", () => {
    const h = newHiderRound();
    h.charges = 0;
    h.nextChargeAt = 50_000;
    expect(tryDisguise(mugMap, req(h, [1.5, 0, 0], 10_000))).toEqual({ ok: false, error: "no_charge" });
    expect(h.disguise).toBeNull();
  });

  it("charges do not stack", () => {
    const h = newHiderRound();
    settleCharges(h, 120_000);
    expect(h.charges).toBe(1);
  });

  it("cap of two: both used, a delivery 10 s later gives one at once and the next 60 s after the last use", () => {
    const h = newHiderRound();
    h.cap = 2;
    h.charges = 2;
    expect(tryDisguise(mugMap, req(h, [1.5, 0, 0], 0)).ok).toBe(true);
    expect(tryUndisguise(h, 1_000)).toBe(true);
    expect(tryDisguise(mugMap, req(h, [1.5, 0, 0], 2_000)).ok).toBe(true);
    expect(h.charges).toBe(0);
    addCharge(h); // delivery at 12 s
    expect(h.charges).toBe(1);
    settleCharges(h, 61_999);
    expect(h.charges).toBe(1);
    settleCharges(h, 62_000);
    expect(h.charges).toBe(2);
  });

  it("double tap spends one charge (change lock and already disguised)", () => {
    const h = newHiderRound();
    h.cap = 2;
    h.charges = 2;
    expect(tryDisguise(mugMap, req(h, [1.5, 0, 0], 0)).ok).toBe(true);
    expect(tryDisguise(mugMap, req(h, [1.5, 0, 0], 100))).toEqual({ ok: false, error: "busy" });
    expect(h.charges).toBe(1);
    expect(tryUndisguise(h, 100)).toBe(false); // during the poof
  });
});

describe("disguise placement", () => {
  it("copies the nearest allowed object within 3 m", () => {
    expect(nearestProp(HOUSE, [-5, 0.77, -6])!.id).toBe("mug2");
    expect(nearestProp(mugMap, [2.9, 0, 0])!.kind).toBe("mug");
    expect(nearestProp(mugMap, [3.1, 0, 0])).toBeNull();
  });

  it("nothing nearby: rejected without using the charge", () => {
    const h = newHiderRound();
    expect(tryDisguise(mugMap, req(h, [5, 0, 0]))).toEqual({ ok: false, error: "nothing_near" });
    expect(h.charges).toBe(1);
  });

  it("two hiders on one spot: no room, no charge used", () => {
    const h = newHiderRound();
    const other = { id: "x", prop: "mug" as const, pos: [1.5, 0, 0] as Vec3, yaw: 0 };
    expect(tryDisguise(mugMap, req(h, [1.52, 0, 0], 0, [other]))).toEqual({ ok: false, error: "no_room" });
    expect(h.charges).toBe(1);
  });

  it("overlap with a real prop is rejected", () => {
    expect(disguiseOverlaps(mugMap, "slipper", [0.05, 0, 0], 0, [])).toBe(true);
    expect(disguiseOverlaps(mugMap, "slipper", [0.5, 0, 0], 0, [])).toBe(false);
  });

  it("carrying cheese: rejected", () => {
    expect(tryDisguise(mugMap, { ...req(), carrying: true })).toEqual({ ok: false, error: "carrying" });
  });
});

describe("disguised body and duration", () => {
  it("a disguised slipper cannot enter a gap lower than the mouse", () => {
    const ground: Box = { tag: "ground", min: [-10, -0.2, -10], max: [10, 0, 10] };
    const shelf: Box = { tag: "furniture", min: [1, 0.2, -2], max: [3, 0.9, 2] };
    const map: GameMap = { ...HOUSE, bounds: { min: [-10, -1, -10], max: [10, 5, 10] }, boxes: [ground, shelf] };
    const r = walkRoute(map, [0, 0, 0], [[2, 0]], { dims: DISGUISED_DIMS, speed: MOVE.walkSpeed * DISGUISE.speedFactor });
    expect(r.ok).toBe(false);
  });

  it("the disguised body is the mouse body, so returning always fits where the disguise went", () => {
    expect(DISGUISED_DIMS).toEqual({ radius: BODY.hider.radius, height: BODY.hider.height });
    const ground: Box = { tag: "ground", min: [-10, -0.2, -10], max: [10, 0, 10] };
    // 0.3 m gap: lower than the mouse, so the disguise cannot slide under it either.
    const shelf: Box = { tag: "furniture", min: [1, 0.3, -2], max: [3, 0.9, 2] };
    const map: GameMap = { ...HOUSE, bounds: { min: [-10, -1, -10], max: [10, 5, 10] }, boxes: [ground, shelf] };
    const r = walkRoute(map, [0, 0, 0], [[2, 0]], { dims: DISGUISED_DIMS, speed: MOVE.walkSpeed * DISGUISE.speedFactor });
    expect(r.ok).toBe(false);
    expect(bodyBlocked([shelf], r.state.pos, BODY.hider.radius, BODY.hider.height)).toBe(false);
  });

  it("auto-return after 45 s", () => {
    const h = newHiderRound();
    tryDisguise(mugMap, req(h));
    expect(settleDisguises({ b: h }, 44_999)).toEqual([]);
    expect(settleDisguises({ b: h }, 45_000)).toEqual(["b"]);
    expect(h.disguise).toBeNull();
  });

  it("the net catches a disguised cactus but not a real one", () => {
    const seeker = { pos: [0, 0, 0] as Vec3, yaw: 0, dims: BODY.seeker };
    const h = newHiderRound();
    const cactusMap: Pick<GameMap, "props"> = { props: [{ id: "c", kind: "cactus", pos: [0, 0, -2.5], yaw: 0 }] };
    const r = tryDisguise(cactusMap, req(h, [0, 0, -1.2]));
    expect(r.ok).toBe(true);
    const targets = [{ id: "hider", samples: disguiseSamples(h.disguise!, [0, 0, -1.2]) }];
    expect(sweep(seeker, targets, [])).toEqual(["hider"]);
    // A real cactus is not a target at all; the same swing at it catches nobody.
    expect(sweep({ ...seeker, pos: [0, 0, -1.3] }, [{ id: "hider", samples: capsuleSamples([0, 0, 2], 0.16, 0.36, [0, 0, 0]) }], [])).toEqual([]);
  });
});
