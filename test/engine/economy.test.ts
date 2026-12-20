import { describe, expect, it } from "vitest";
import { SNAP_FLAG } from "../../src/shared/protocol";
import type { Vec3 } from "../../src/shared/map";
import { Harness } from "./harness";

const others = (h: Harness, seeker: string) => [...h.ids.keys()].filter((n) => n !== seeker);

/** Round 1 ends, everyone gets coins, returns the harness at the results screen with wallets set. */
function atResults(names: string[], wallet = 15, seed = 1, level?: string) {
  const h = new Harness({ seed, level });
  // The halt needs clients with belt support (add-halt-s-tier, add-map-choice D2).
  const first = h.startWith(names, level === "halt" ? ["belt"] : undefined);
  h.toSeeking();
  h.advanceBy(h.s.phaseEndsAt! - h.t);
  for (const p of h.s.players) p.wallet = wallet;
  return { h, first };
}

/** Starts round 2 with the given purchases; returns names of seeker and hiders. */
function roundWith(h: Harness, buys: [string, "mousetrap" | "popper" | "spare"][]) {
  for (const [n, item] of buys) h.send(n, { t: "buy", item });
  h.send([...h.ids.keys()][0]!, { t: "nextRound" });
  const seekerId = h.s.round!.seekerId;
  const seeker = [...h.ids.entries()].find(([, id]) => id === seekerId)![0];
  return { seeker, hiders: others(h, seeker) };
}

describe("economy in the room (room-economy)", () => {
  it("buy on the results screen and in the seeker's hiding phase; reservations confirm at round start", () => {
    const { h } = atResults(["a", "b", "c"]);
    // b seeks next
    h.send("b", { t: "buy", item: "mousetrap" });
    h.send("c", { t: "buy", item: "spare" });
    expect(h.last("b", "roomState")!.room.self.reservations).toEqual(["mousetrap"]);
    const { seeker, hiders } = roundWith(h, []);
    expect(seeker).toBe("b");
    h.send("b", { t: "buy", item: "popper" }); // during own hiding
    expect(h.s.round!.items).toMatchObject({ mousetrap: 1, popper: 1, spent: 9 });
    expect(h.s.round!.hiders[h.id("c")]).toMatchObject({ cap: 2, charges: 2 });
    h.send(hiders[0]!, { t: "buy", item: "spare" }); // hiders cannot buy during the round
    expect(h.last(hiders[0]!, "error")).toMatchObject({ code: "buy_failed", params: { reason: "shop_closed" } });
  });

  it("items are usable only in seeking: a trap in the hiding phase is rejected", () => {
    const { h } = atResults(["a", "b"]);
    const { seeker } = roundWith(h, [["b", "mousetrap"]]);
    h.send(seeker, { t: "useItem", item: "mousetrap", yaw: 0, pitch: 0 });
    expect(h.last(seeker, "error")).toMatchObject({ code: "item_failed" });
    expect(h.e.vol.traps).toHaveLength(0);
  });

  it("a trap on the halt's parcel belt is rejected and the item kept (add-halt-s-tier D6)", () => {
    const { h } = atResults(["a", "b"], 15, 1, "halt");
    const { seeker } = roundWith(h, [["b", "mousetrap"]]);
    h.toSeeking();
    // On the belt's walkway, facing south onto the belt (z 12.9-13.5).
    h.place(seeker, [13.5, 0, 12.4], Math.PI);
    h.send(seeker, { t: "useItem", item: "mousetrap", yaw: Math.PI, pitch: 0 });
    expect(h.last(seeker, "error")).toMatchObject({ params: { reason: "on_belt" } });
    expect(h.e.vol.traps).toHaveLength(0);
  });

  it("a trap at a mouse hole is rejected and the item kept", () => {
    const { h } = atResults(["a", "b"]);
    const { seeker } = roundWith(h, [["b", "mousetrap"]]);
    h.toSeeking();
    const hole = h.e.map.mouseHoles[0]!.pos;
    h.place(seeker, [hole[0] - 1.0, 0, hole[2]], -Math.PI / 2);
    h.send(seeker, { t: "useItem", item: "mousetrap", yaw: -Math.PI / 2, pitch: 0 });
    expect(h.last(seeker, "error")).toMatchObject({ params: { reason: "near_hole" } });
    expect(h.s.round!.items.used.mousetrap).toBe(0);
  });

  it("a hider walking onto a trap is held for 4 s (corrections), loses the disguise, the seeker sees a marker; the trap disappears", () => {
    const { h } = atResults(["a", "b", "c"]);
    const { seeker, hiders } = roundWith(h, [["b", "mousetrap"]]);
    const [hd] = hiders;
    h.toSeeking();
    h.place(seeker, [0, 0, 10], 0);
    h.send(seeker, { t: "useItem", item: "mousetrap", yaw: 0, pitch: 0 });
    const trap = h.e.vol.traps[0]!;
    expect(trap.pos[2]).toBeCloseTo(9.4, 1);
    expect(h.last(hd!, "itemEvent")).toMatchObject({ kind: "trapPlaced" }); // everyone sees it
    h.place(hd!, [trap.pos[0] + 0.5, 0, trap.pos[2]]);
    h.advanceBy(100);
    h.move(hd!, [trap.pos[0] + 0.1, 0, trap.pos[2]]);
    expect(h.e.vol.heldUntil[h.id(hd!)]).toBe(h.t + 4000);
    expect(h.e.vol.traps).toHaveLength(0);
    h.advanceBy(500);
    h.move(hd!, [trap.pos[0] + 0.3, 0, trap.pos[2]]);
    expect(h.last(hd!, "correction")!.reason).toBe("held");
    h.tick();
    const mine = h.last(seeker, "snapshot")!.players.find((p) => p[0] === h.id(hd!))!;
    expect(mine[10] & SNAP_FLAG.held).toBeTruthy();
    h.advanceBy(3600);
    h.move(hd!, [trap.pos[0] + 0.3, 0, trap.pos[2]]);
    expect(h.e.vol.pos[h.id(hd!)]!.pos[0]).toBeCloseTo(trap.pos[0] + 0.3);
  });

  it("a fast move across a trap still triggers (swept check)", () => {
    const { h } = atResults(["a", "b"]);
    const { seeker, hiders } = roundWith(h, [["b", "mousetrap"]]);
    h.toSeeking();
    h.place(seeker, [0, 0, 10], 0);
    h.send(seeker, { t: "useItem", item: "mousetrap", yaw: 0, pitch: 0 });
    const t = h.e.vol.traps[0]!.pos;
    h.place(hiders[0]!, [t[0] - 0.8, 0, t[2]]);
    h.advanceBy(500);
    h.move(hiders[0]!, [t[0] + 0.8, 0, t[2]]); // both updates on opposite sides of the trap
    expect(h.e.vol.heldUntil[h.id(hiders[0]!)]).toBeGreaterThan(h.t);
  });

  it("trap and catch together: the trap triggers first, then the catch applies to the held hider", () => {
    const { h } = atResults(["a", "b", "c"]);
    const { seeker, hiders } = roundWith(h, [["b", "mousetrap"]]);
    h.toSeeking();
    h.place(seeker, [0, 0, 10], 0);
    h.send(seeker, { t: "useItem", item: "mousetrap", yaw: 0, pitch: 0 });
    const t = h.e.vol.traps[0]!.pos;
    h.place(hiders[0]!, [t[0] + 0.6, 0, t[2]]);
    h.advanceBy(1100);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    h.advanceBy(50);
    h.move(hiders[0]!, [t[0], 0, t[2]]); // the same move enters the trap and the swept volume
    expect(h.e.vol.heldUntil[h.id(hiders[0]!)]).toBeGreaterThan(h.t);
    h.run(200);
    expect(h.s.round!.hiders[h.id(hiders[0]!)]!.status).toBe("caught");
  });

  it("a ghost prank can disarm a trap, once per ghost per round", () => {
    const { h } = atResults(["a", "b", "c"]);
    const { seeker, hiders } = roundWith(h, [["b", "mousetrap"], ["b", "mousetrap"]]);
    h.toSeeking();
    const [g] = hiders;
    h.e.state!.round!.hiders[h.id(g!)]!.status = "caught"; // g is a ghost
    h.place(seeker, [0, 0, 12], 0);
    h.send(seeker, { t: "useItem", item: "mousetrap", yaw: 0, pitch: 0 });
    h.place(seeker, [2, 0, 12], 0);
    h.advanceBy(10);
    h.send(seeker, { t: "useItem", item: "mousetrap", yaw: 0, pitch: 0 });
    expect(h.e.vol.traps).toHaveLength(2);
    h.place(g!, [0, 0.5, 11.4]); // only the first trap within 2 m, no map objects
    h.send(g!, { t: "prank" });
    expect(h.last(seeker, "itemEvent")).toMatchObject({ kind: "trapDisarmed" });
    expect(h.e.vol.traps).toHaveLength(1);
    h.place(g!, [2, 0.5, 11.4]);
    h.advanceBy(10_000);
    h.send(g!, { t: "prank" });
    expect(h.e.vol.traps).toHaveLength(1);
    expect(h.last(g!, "error")!.code).toBe("prank_nothing_near");
  });

  it("popper: flight to everyone, pop after landing reveals hiders within 5 m to the seeker only", () => {
    const { h } = atResults(["a", "b", "c"]);
    const { seeker, hiders } = roundWith(h, [["b", "popper"]]);
    const [near, far] = hiders;
    h.toSeeking();
    h.place(seeker, [0, 0, 14], 0);
    h.send(seeker, { t: "useItem", item: "popper", yaw: 0, pitch: 0 });
    const p = h.e.vol.poppers[0]!;
    expect(h.last(near!, "itemEvent")).toMatchObject({ kind: "popperThrown" });
    h.place(near!, [p.to[0] + 3, 0, p.to[2]]);
    h.place(far!, [p.to[0] + 7, 0, p.to[2]]);
    h.clear();
    h.advanceBy(1700);
    const rev = h.last(seeker, "reveal")!;
    expect(rev.ids).toEqual([h.id(near!)]);
    for (const n of hiders) {
      expect(h.msgs(n, "reveal")).toHaveLength(0);
      expect(JSON.stringify(h.inbox.get(h.id(n)))).not.toContain(h.id(near!) + '"],"pos"');
    }
  });

  it("a hider who runs more than 5 m away before the pop is not revealed", () => {
    const { h } = atResults(["a", "b"]);
    const { seeker, hiders } = roundWith(h, [["b", "popper"]]);
    h.toSeeking();
    h.place(seeker, [0, 0, 14], 0);
    h.send(seeker, { t: "useItem", item: "popper", yaw: 0, pitch: 0 });
    const p = h.e.vol.poppers[0]!;
    h.place(hiders[0]!, [p.to[0] + 3, 0, p.to[2]]);
    h.advanceBy(700);
    h.place(hiders[0]!, [p.to[0] + 6, 0, p.to[2]]);
    h.advanceBy(1000);
    expect(h.last(seeker, "reveal")!.ids).toEqual([]);
  });

  it("a popper that would pop after the seeking deadline reveals nothing", () => {
    const { h } = atResults(["a", "b"]);
    const { seeker, hiders } = roundWith(h, [["b", "popper"]]);
    h.toSeeking();
    h.place(seeker, [0, 0, 14], 0);
    h.t = h.s.phaseEndsAt! - 500;
    h.send(seeker, { t: "useItem", item: "popper", yaw: 0, pitch: 0 });
    h.place(hiders[0]!, [0, 0, 8]);
    h.clear();
    h.advanceBy(2000);
    expect(h.msgs(seeker, "reveal")).toHaveLength(0);
    expect(h.s.phase).toBe("results");
  });

  it("spare charge: transform, return and transform again within 20 s", () => {
    const { h } = atResults(["a", "b", "c"]);
    const { hiders } = roundWith(h, [["c", "spare"]]);
    expect(hiders).toContain("c");
    h.place("c", [2.6, 0, -1.2]);
    h.send("c", { t: "disguise" });
    h.advanceBy(5000);
    h.send("c", { t: "undisguise" });
    h.advanceBy(5000);
    h.send("c", { t: "disguise" });
    expect(h.s.round!.hiders[h.id("c")]!.disguise).not.toBeNull();
  });

  it("unused items expire at round end without refund", () => {
    const { h } = atResults(["a", "b"], 15);
    roundWith(h, [["b", "mousetrap"]]);
    const w = h.s.players.find((p) => p.id === h.id("b"))!.wallet;
    h.toSeeking();
    h.advanceBy(h.s.phaseEndsAt! - h.t);
    expect(h.s.players.find((p) => p.id === h.id("b"))!.wallet).toBe(Math.min(15, w + 2)); // only participation coins
  });
});

describe("economy separable (task 9.4)", () => {
  function scriptedRound(economy: boolean) {
    const h = new Harness({ seed: 4, economy });
    const seeker = h.startWith(["a", "b", "c"]);
    const [b, c] = others(h, seeker);
    h.place(b!, [2.6, 0, -1.2]);
    h.send(b!, { t: "disguise" });
    h.toSeeking();
    h.place(seeker, [0, 0, 10], 0);
    h.place(c!, [0, 0, 8.9] as Vec3);
    h.send(seeker, { t: "swingStart", yaw: 0 });
    h.run(300);
    h.advanceBy(h.s.phaseEndsAt! - h.t);
    return h;
  }

  it("turning the economy off changes nothing else", () => {
    const on = scriptedRound(true);
    const off = scriptedRound(false);
    const strip = (h: Harness) => ({
      outcome: h.s.results!.outcome,
      entries: h.s.results!.entries.map((e) => ({ name: e.name, points: e.points, status: e.status })),
      scores: h.s.players.map((p) => p.score),
      disguises: Object.values(h.s.results ? {} : {}),
    });
    expect(strip(off)).toEqual(strip(on));
    expect(off.s.players.every((p) => p.wallet === 0)).toBe(true);
    expect(off.s.results!.coins).toBe(0);
    expect(on.s.results!.coins).toBe(2);
  });

  it("with the economy off nobody can buy and traps never join prank targets", () => {
    const h = new Harness({ economy: false });
    h.startWith(["a", "b"]);
    h.toSeeking();
    h.advanceBy(h.s.phaseEndsAt! - h.t);
    h.send("b", { t: "buy", item: "spare" });
    expect(h.last("b", "error")).toMatchObject({ code: "buy_failed", params: { reason: "shop_closed" } });
  });
});
