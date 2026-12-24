// @vitest-environment happy-dom
// The cheese heist on the player's side (spec cheese-heist): the take, what the screen says, the marks,
// the crumbs and the catch replay.
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import { readFileSync } from "node:fs";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CATCH_MOMENT } from "../../src/client/game/catch-moment";
import { CheeseHands, type HandsFrame } from "../../src/client/game/cheese";
import { emptyInput } from "../../src/client/input/input";
import { TouchInput } from "../../src/client/input/touch";
import { CARRY_HEIGHT, createCheeseModels, type CheesePiece } from "../../src/client/scene/cheese";
import { placeOnScreen } from "../../src/client/ui/hud/marks";
import { setLang, t } from "../../src/client/ui/i18n";
import type { CheeseView } from "../../src/shared/cheese";
import { CHEESE, MOVE, NET, ROUND } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import type { ClientMsg } from "../../src/shared/protocol";
import { join, newRoom, T0 } from "../engine/helpers";
import { startSession, type Harness } from "./session-harness";

describe("the take (CheeseHands)", () => {
  const view = (by?: string): CheeseView => ({ delivered: 0, pieces: [{ id: "c1", pos: [1, 0, 1], home: true, ...(by ? { by } : {}) }] });
  function hands() {
    const sent: ClientMsg[] = [];
    const h = new CheeseHands(() => [], (m) => sent.push(m));
    h.set(view(), "me");
    const at = (now: number, over: Partial<HandsFrame> = {}) => h.update({ held: true, able: true, pos: [1, 0, 0.6], onGround: true, speed: 0, now, ...over }, "me", () => undefined);
    return { h, sent, at };
  }

  it("asks once and fills up over the hold time; then I count as loaded until the server speaks", () => {
    const { h, sent, at } = hands();
    for (let ms = 0; ms <= 900; ms += 50) at(ms);
    expect(sent).toEqual([{ t: "take", piece: "c1" }]);
    expect(h.progress(500)).toBeCloseTo(0.5);
    expect(h.loaded("me", 900)).toBe(false);
    at(1000);
    expect(h.loaded("me", 1000)).toBe(true);
    // Letting go after the time is up does not call it off.
    at(1050, { held: false });
    expect(sent).toHaveLength(1);
    h.set(view("me"), "me");
    expect([h.carrying("me"), h.progress(1100)]).toEqual([true, null]);
  });

  it.each([
    ["letting go", { held: false }],
    ["a step away", { pos: [1, 0, 0.35] as Vec3 }],
    ["a jump", { onGround: false }],
    ["a disguise", { able: false }],
  ])("%s calls it off", (_, over) => {
    const { h, sent, at } = hands();
    at(0);
    at(500, over);
    expect(sent.at(-1)).toEqual({ t: "letGo" });
    expect(h.progress(500)).toBeNull();
  });

  it("does not begin on the run, out of reach, or on a piece somebody carries", () => {
    const { h, sent, at } = hands();
    at(0, { speed: 2 });
    at(50, { pos: [1, 0, 0.2] });
    h.set(view("friend"), "me");
    at(100);
    expect(sent).toEqual([]);
  });

  it("a refusal is only news while I was trying, and a held key tries again a little later", () => {
    const { h, sent, at } = hands();
    expect(h.refused(0)).toBe(false);
    at(1000);
    expect(h.refused(1100)).toBe(true);
    at(1200);
    expect(sent).toHaveLength(1);
    at(1900);
    expect(sent).toHaveLength(2);
  });

  it("puts a piece down with a new press, not with the one that took it", () => {
    const { h, sent, at } = hands();
    at(0);
    h.set(view("me"), "me");
    at(1000);
    at(1100, { held: false });
    expect(sent).toHaveLength(1);
    at(1200);
    at(1250);
    expect(sent.slice(1)).toEqual([{ t: "drop" }]);
  });
});

describe("marks over the scene", () => {
  it("a place in view is where it is; one out of view is gone, or waits at the edge on its side", () => {
    expect(placeOnScreen([0, 0, 5], 0.5, 2, false)).toEqual({ x: 0, y: 0 });
    expect(placeOnScreen([20, 0, 5], 0.5, 2, false)).toBeNull();
    expect(placeOnScreen([20, 0, 5], 0.5, 2, true)!.x).toBeCloseTo(0.86);
    expect(placeOnScreen([-1, 0, -5], 0.5, 2, false)).toBeNull();
    expect(placeOnScreen([-1, 0, -5], 0.5, 2, true)!.x).toBeCloseTo(-0.86);
  });
});

describe("the cheese in the scene", () => {
  it("is one draw for all pieces, each in its own place", async () => {
    globalThis.fetch = (async (url: string) => new Response(readFileSync(`public/assets/${String(url).replace(/^.*?assets\//, "").replace(/\?.*$/, "")}`))) as never;
    const scene = new Scene(new NullEngine());
    const m = createCheeseModels(scene, JSON.parse(readFileSync("public/assets/manifest.json", "utf8")), { prepare: async () => undefined, apply: () => undefined, disposeModel: () => undefined } as never);
    await m.preload();
    const at = (x: number): CheesePiece => ({ id: `c${x}`, pos: [x, 0, 2], yaw: 0, carrier: null });
    m.update([at(1), at(2), at(3)], 0);
    m.update([at(1), at(2), { ...at(3), pos: [4, 0, 2] }], 16);
    const drawn = scene.meshes.filter((x) => x.isEnabled() && x.getTotalVertices());
    expect(drawn.every((x) => x.isAnInstance)).toBe(true);
    expect(new Set(drawn.map((x) => (x as InstancedMesh).sourceMesh)).size).toBe(drawn.length / 3);
    const middles = drawn.map((x) => (x.computeWorldMatrix(true), Math.round(x.getBoundingInfo().boundingBox.centerWorld.x)));
    expect([...new Set(middles)].sort()).toEqual([1, 2, 4]);
    m.dispose();
    expect(scene.meshes.filter((x) => x.isEnabled())).toEqual([]);
  });

  const carried = (x: number, ground = true): CheesePiece => ({ id: "c1", pos: [x, 0, 0], yaw: 0, carrier: { id: "m", ground } });
  it("rides over the carrier's head and leaves crumbs that go after their time", () => {
    const m = createCheeseModels(new Scene(new NullEngine()), { assets: {} });
    m.update([{ id: "c1", pos: [0, 0.5, 0], yaw: 0, carrier: null }], 0);
    expect(m.crumbs).toBe(0);
    for (let i = 0; i <= 20; i++) m.update([carried(i * 0.1)], i * 50);
    expect(m.crumbs).toBe(1 + Math.floor(2 / (Math.ceil(CHEESE.crumbStep * 10) / 10)));
    m.update([carried(2)], 1000 + CHEESE.crumbMs);
    expect(m.crumbs).toBe(0);
    m.dispose();
  });

  it("no crumb falls in the air or in a replay, and a jump in position leaves no line between", () => {
    const m = createCheeseModels(new Scene(new NullEngine()), { assets: {} });
    m.update([carried(0)], 0);
    m.update([carried(0.5, false)], 50);
    m.update([carried(1)], 100, true);
    expect(m.crumbs).toBe(1);
    m.update([carried(9)], 150);
    expect(m.crumbs).toBe(2);
    m.dispose();
  });
});

describe("the cheese button on a phone", () => {
  it("holds while the thumb is on it, long enough from an assistive click, and names what it does", () => {
    vi.useFakeTimers({ toFake: ["performance"] });
    const root = document.createElement("div");
    document.body.append(root);
    const touch = new TouchInput(root);
    touch.setRole("hider", true, true);
    const b = touch.el.querySelector<HTMLButtonElement>(".tbtn-cheese")!;
    const ev = (type: string) => b.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: 700, clientY: 200, bubbles: true, cancelable: true, pointerType: "mouse" }));
    ev("pointerdown");
    expect([touch.read().take, touch.read().take]).toEqual([true, true]);
    ev("pointerup");
    expect(touch.read().take).toBe(false);
    b.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
    vi.advanceTimersByTime(CHEESE.holdMs + 100);
    expect(touch.read().take).toBe(true);
    vi.advanceTimersByTime(400);
    expect(touch.read().take).toBe(false);
    setLang("en", null);
    touch.setCheese(true, 0, true);
    expect(b.getAttribute("aria-label")).toBe(t("touch.drop"));
    touch.setRole("seeker", true, true);
    expect(b.hidden).toBe(true);
    vi.useRealTimers();
  });
});

describe("cheese in a session", () => {
  let h: Harness | null = null;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout", "Date"], now: T0 });
    setLang("en", null);
  });
  afterEach(() => {
    h?.dispose();
    h = null;
    vi.useRealTimers();
  });

  /** Two mice and a cat in the search; this client is `me`, who stands beside a piece on the floor. */
  function heist(role: "hider" | "seeker" = "hider") {
    const e = newRoom();
    const ids = [1, 2, 3].map((n) => join(e, `c${n}`, `P${n}`, n, T0, n === 1 ? { ticket: "ticket" } : {})!);
    e.message(ids[0]!, { t: "start" }, T0);
    const seeking = T0 + ROUND.hidingMs;
    e.advance(seeking);
    const me = role === "seeker" ? e.seeker()! : e.hidersInPlay()[0]!;
    const friend = e.hidersInPlay().find((p) => p !== me)!;
    e.seeker()!.pos = [1, 0, 1];
    if (role === "hider") me.pos = [7, 0, 8.4];
    friend.pos = [3, 0, 8.4];
    Object.assign(e.state.cheese[0]!, { state: "dropped", pos: [7, 0, 8], returnAt: seeking + 60_000 });
    vi.setSystemTime(seeking);
    const press = { ...emptyInput() };
    h = startSession({ input: { read: () => ({ ...press }), dropPresses: () => undefined, reset: () => undefined, dispose: () => undefined } });
    Object.defineProperty(h.scene.getEngine(), "getDeltaTime", { value: () => 16 });
    e.out = [];
    h.receive({ t: "welcome", you: me.id, token: "t", now: seeking, room: e.view(), states: e.statesFor(me) });
    h.receive({ t: "correct", pos: me.pos, yaw: 0 });
    if (role === "hider") h.receive({ t: "mask", mask: { charges: 1, nextAt: null, prop: null, since: 0 } });
    h.receive({ t: "cheese", cheese: e.cheeseFor(me) });
    /** Runs the client and the server together. */
    const run = (ms: number) => {
      for (let i = 0; i < ms; i += 16) {
        vi.advanceTimersByTime(16);
        h!.frame();
        for (const m of h!.socket.sent.splice(0)) if (m.t !== "join") e.message(me.id, m, Date.now());
        e.advance(Date.now());
        h!.deliver(e, me.conn!);
      }
    };
    return { e, me, friend, press, run };
  }
  const prompt = () => document.querySelector(".hud-prompt")!.textContent!;
  const marks = (kind: string) => [...document.querySelectorAll<HTMLElement>(`.map-mark[data-mark="${kind}"]`)];
  const height = () => h!.scene.getTransformNodeByName("cheese-c1")!.position.y;

  it("I hold the key, carry the piece slowly without jumping, and put it down", () => {
    const { e, me, press, run } = heist();
    run(100);
    expect(prompt()).toContain(t("hint.take").slice(2));
    // The one in reach has the prompt, the two others their marks.
    expect(marks("cheese")).toHaveLength(2);
    press.take = true;
    run(600);
    expect(prompt()).toContain(t("hint.taking"));
    run(700);
    expect(e.carriedBy(me)?.id).toBe("c1");
    expect(h!.cues).toContain("cheese");
    expect(prompt()).toContain(t("hint.carry"));
    expect([marks("cheese").length, marks("hole").length]).toEqual([0, 2]);
    expect(height()).toBeCloseTo(CARRY_HEIGHT, 2);
    press.take = false;
    press.moveZ = 1;
    run(300);
    press.jump = true;
    run(300);
    const local = h!.session["local"]!;
    expect(local.speed).toBeCloseTo(MOVE.carrierSpeed, 1);
    expect(local.body.pos[1]).toBe(0);
    Object.assign(press, { jump: false, moveZ: 0 });
    press.mask = true;
    run(32);
    press.mask = false;
    run(32);
    expect(prompt()).toContain(t("hint.carrying"));
    expect(me.mask).toBeNull();
    press.take = true;
    run(200);
    expect(e.carriedBy(me)).toBeUndefined();
    expect(height()).toBeCloseTo(0, 2);
    expect(me.pos).toEqual(local.body.pos);
  });

  it.each(["welcome", "resync"] as const)("a take does not outlive the connection (%s)", (kind) => {
    const { e, me, press, run } = heist();
    press.take = true;
    run(500);
    expect(me.take).not.toBeNull();
    me.take = null;
    // The key stays down: it is a new take, from the start.
    h!.receive(kind === "resync" ? { t: "resync" } : { t: "welcome", you: me.id, token: "t", now: Date.now(), room: e.view(), states: e.statesFor(me) });
    h!.receive({ t: "cheese", cheese: e.cheeseFor(me) });
    vi.advanceTimersByTime(16);
    h!.frame();
    expect(h!.socket.sent).toContainEqual({ t: "take", piece: "c1" });
    for (let i = 0; i < 50; i++) {
      vi.advanceTimersByTime(16);
      h!.frame();
      expect(h!.session["local"]!.carrying).toBe(false);
    }
  });

  it("a disguised mouse beside a piece still sees where it is", () => {
    const { run } = heist();
    run(50);
    expect(marks("cheese")).toHaveLength(2);
    h!.receive({ t: "mask", mask: { charges: 0, nextAt: null, prop: { slot: "floor-jar", seed: 5, tail: 0, turn: 0 }, since: Date.now() } });
    vi.advanceTimersByTime(16);
    h!.frame();
    expect(marks("cheese")).toHaveLength(3);
  });

  it("everyone hears of a delivery, only the mice of a take, and the cat is warned before the last piece", () => {
    const { e, friend, run } = heist("seeker");
    const take = (i: number) => Object.assign(e.state.cheese[i]!, { state: "carried", carrier: friend.id });
    run(50);
    expect(marks("cheese")).toHaveLength(0);
    h!.receive({ t: "cheese", cheese: { delivered: 0, pieces: [] }, event: { kind: "taken", by: friend.id } });
    const feed = () => document.querySelector(".hud")!.textContent!;
    expect(feed()).not.toContain(t("notice.pickup", { name: friend.name }));
    for (const i of [0, 1]) {
      take(i);
      friend.pos = [0.3, 0, 8.4];
      e.move(friend, [0.3, 0, 8.4], 0, false, Date.now());
      run(50);
    }
    expect(h!.cues.filter((c) => c === "delivered")).toHaveLength(2);
    expect(feed()).toContain(t("hud.cheeseWarn"));
  });

  it("the replay of my catch shows the piece over my head, and no marks", () => {
    const { e, me, press, run } = heist();
    press.take = true;
    run(1300);
    press.take = false;
    const cat = e.seeker()!;
    cat.pos = [me.pos[0], 0, me.pos[2] + 0.8];
    run(500);
    me.wasCaged = true; // the second catch: a ghost, not a mouse in the cage
    e.startSwing(cat, Math.PI, Date.now());
    run(NET.windUpMs + 32);
    expect(me.role).toBe("ghost");
    expect(e.state.cheese[0]!.state).toBe("dropped");
    run(CATCH_MOMENT.freeze + 200);
    expect(height()).toBeCloseTo(CARRY_HEIGHT, 2);
    expect(marks("hole")).toHaveLength(0);
    run(2000);
    expect(height()).toBeCloseTo(0, 2);
  });
});
