// @vitest-environment happy-dom
// Mousetraps and poppers on this player's side: what is in hand, what is drawn, and how a trap holds my own mouse.
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { afterEach, describe, expect, it } from "vitest";
import { RoundItems, SNAPPED_MS } from "../../src/client/game/round-items";
import { createItemModels } from "../../src/client/scene/item-models";
import { emptyInput } from "../../src/client/input/input";
import { ECONOMY, ROUND } from "../../src/shared/constants";
import type { ItemsView, Popper, Trap } from "../../src/shared/items";
import { join, newRoom, T0 } from "../engine/helpers";
import { startSession, type Harness } from "./session-harness";

const view = (v: Partial<ItemsView> = {}): ItemsView => ({ traps: [], poppers: [], held: [], ...v });
const trap: Trap = { id: "mousetrap1", pos: [2, 0, 2], yaw: 1 };
const popper: Popper = { id: "popper2", from: [0, 0.9, 0], to: [4, 0, 0], at: 1000, landAt: 1600, popAt: 2600 };

describe("what the cat has in hand", () => {
  it("the first kind, another by its number or a whole notch, and what is left when one is used up", () => {
    const i = new RoundItems();
    expect(i.selected).toBeNull();
    i.setHave({ mousetrap: 2, popper: 1 });
    expect(i.selected).toBe("mousetrap");
    i.choose(2, 0);
    expect(i.selected).toBe("popper");
    i.choose(null, 0.4);
    i.choose(null, 0.4);
    expect(i.selected).toBe("popper");
    i.choose(null, 0.4);
    expect(i.selected).toBe("mousetrap");
    i.choose(null, -1);
    expect(i.selected).toBe("popper");
    i.setHave({ mousetrap: 2 });
    i.choose(2, 0);
    i.choose(null, 1);
    expect(i.selected).toBe("mousetrap");
  });
});

describe("what is drawn", () => {
  it("a trap that snapped stays while it holds, a popper until its paper is down", () => {
    const i = new RoundItems();
    i.set(view({ traps: [trap], poppers: [popper] }), undefined, 1000);
    expect(i.drawn(1000)).toEqual({ traps: [{ ...trap, snapped: null }], poppers: [popper], nets: [] });
    i.set(view(), { kind: "popped", id: popper.id, pos: popper.to, at: 2600, ids: ["m"] }, 2650);
    expect(i.revealed(2700)).toEqual({ ids: ["m"], left: 950 });
    expect(i.revealed(2650 + ECONOMY.revealMs)).toBeNull();
    expect(i.drawn(3000).poppers).toHaveLength(1);
    expect(i.drawn(4200).poppers).toHaveLength(0);
    // Out of my sight it is just gone; snapped where I see it, it goes off.
    expect(i.drawn(4200).traps).toEqual([]);
    i.set(view({ traps: [trap] }), undefined, 5000);
    i.set(view(), { kind: "snapped", id: trap.id, pos: trap.pos, at: 5100 }, 5150);
    expect(i.drawn(5200).traps).toEqual([{ ...trap, snapped: 5100 }]);
    expect(i.drawn(5100 + SNAPPED_MS).traps).toEqual([]);
  });

  it("models come and go with what there is, also before they are downloaded", () => {
    const scene = new Scene(new NullEngine());
    const m = createItemModels(scene, { assets: {} });
    m.update([{ ...trap, snapped: null }], [popper], 1300, SNAPPED_MS);
    const flying = scene.getTransformNodeByName("item-popper2")!.position;
    expect([flying.x, flying.y > 0.9]).toEqual([2, true]);
    expect(scene.getTransformNodeByName("item-mousetrap1")!.position.x).toBe(2);
    m.reveal([{ id: "a", pos: [1, 0, 1], yaw: 0 }], 500, 1000);
    expect(scene.getMeshByName("shown-a")!.position.x).toBe(1);
    m.reveal([], 0, 1000);
    m.clear();
    expect([scene.getMeshByName("shown-a"), scene.getTransformNodeByName("item-popper2"), scene.getTransformNodeByName("item-mousetrap1")]).toEqual([null, null, null]);
    m.dispose();
  });
});

describe("in a session", () => {
  let h: Harness | null = null;
  afterEach(() => {
    h?.dispose();
    h = null;
  });

  it("a mouse stops on the trap at once, before the server has said so, and goes on after four seconds", () => {
    const i = new RoundItems();
    i.set(view({ traps: [{ ...trap, pos: [0, 0, 1] }] }), undefined, 0);
    expect(i.holds("me", [0, 0, 0], 0)).toBe(false);
    expect(i.holds("me", [0, 0, 0.45], 20)).toBe(false);
    expect(i.holds("me", [0, 0, 0.65], 40)).toBe(true);
    i.set(view({ held: [{ id: "me", until: 4100 }] }), undefined, 120);
    // The mark goes by the clock, also when the server's word does not come.
    expect([i.held(4000).length, i.held(4101).length]).toEqual([1, 0]);
    expect([i.holds("me", [0, 0, 0.65], 4000), i.holds("me", [0, 0, 0.65], 4101)]).toEqual([true, false]);
    // A guess the server does not confirm is soon over.
    const j = new RoundItems();
    j.set(view({ traps: [{ ...trap, pos: [0, 0, 1] }] }), undefined, 0);
    j.holds("me", [0, 0, 0.5], 0);
    expect([j.holds("me", [0, 0, 0.7], 10), j.holds("me", [0, 0, 0.7], 600)]).toEqual([true, false]);
  });

  it("the cat's Q puts down what is in hand, and the server's word shows it", () => {
    let input = emptyInput();
    const e = newRoom({ role: "seeker", bots: 1, difficulty: "easy" }, true);
    const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    e.player(me)!.wallet = 9;
    for (const item of ["mousetrap", "popper"] as const) e.message(me, { t: "buy", item }, T0 + 10);
    h = startSession({ input: { read: () => input, dropPresses: () => undefined, reset: () => undefined, dispose: () => undefined } as never });
    e["sendRoom"](T0 + 20);
    h.deliver(e, "c1");
    const start = T0 + ROUND.hidingMs;
    e.advance(start);
    const cat = e.player(me)!;
    e.out.push({ to: ["c1"], msg: { t: "correct", pos: cat.pos, yaw: cat.yaw } });
    h.deliver(e, "c1");
    h.frame();
    input = { ...emptyInput(), item: true, pick: 2 };
    h.frame();
    input = emptyInput();
    const used = h.socket.sent.filter((m) => m.t === "use");
    expect(used).toMatchObject([{ item: "popper" }]);
    // Where I look, in the server's way of counting: up is more.
    expect((used[0] as { pitch: number }).pitch).toBeCloseTo(-h.session["local"]!.pitch);
    e.message(me, used[0]!, start + 100);
    h.deliver(e, "c1");
    h.frame();
    expect(h.scene.transformNodes.filter((n) => n.name.startsWith("item-popper"))).toHaveLength(1);
    expect(h.cues).toContain("toss");
    expect(h.session["items"].kinds).toEqual(["mousetrap"]);
    e.endRound("hiders", start + 200);
    h.deliver(e, "c1");
    expect(h.scene.transformNodes.some((n) => n.name.startsWith("item-"))).toBe(false);
  });
});
