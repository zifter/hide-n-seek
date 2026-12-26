// @vitest-environment happy-dom
// The cheese heist on the player's side (spec cheese-heist): the take, what the screen says, the marks,
// the crumbs and the catch replay.
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import { readFileSync } from "node:fs";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Constants } from "@babylonjs/core/Engines/constants";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CATCH_MOMENT } from "../../src/client/game/catch-moment";
import { CheeseHands, type HandsFrame } from "../../src/client/game/cheese";
import { emptyInput } from "../../src/client/input/input";
import { TouchInput } from "../../src/client/input/touch";
import { CARRY_HEIGHT, createCheeseModels, type CheesePiece } from "../../src/client/scene/cheese";
import { clearOf, Marks, offThumbs, placeOnScreen, type Mark } from "../../src/client/ui/hud/marks";
import { setLang, t } from "../../src/client/ui/i18n";
import type { CheeseView } from "../../src/shared/cheese";
import { CHEESE, MOVE, NET, ROUND } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { mapWithCage } from "../../src/shared/cage";
import { HolesAhead, waysToHoles } from "../../src/client/game/holes";
import { createHolesView, holeFront, holeScale, outsideArch, type HoleLight } from "../../src/client/scene/holes";
import { FLAT } from "../../src/shared/maps/flat";
import { houseById } from "../../src/shared/maps/house";
import { houseId, HOUSE_VARIANTS } from "../../src/shared/maps/house-variants";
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

  it("on a phone a mark makes way for the thumbs and the buttons, and stays where neither is", () => {
    expect(offThumbs({ x: -0.8, y: -0.5 })).toEqual({ x: -0.8, y: 0.06 });
    expect(offThumbs({ x: 0.86, y: -0.5 })).toEqual({ x: 0.6, y: 0.06 });
    expect(offThumbs({ x: 0.86, y: 0.5 })).toEqual({ x: 0.86, y: 0.5 });
    expect(offThumbs({ x: 0, y: -0.5 })).toEqual({ x: 0, y: -0.5 });
  });

  it("a mark goes over what is there already, or beside or under it, but never out of the screen", () => {
    const at = (x: number, y: number, w = 58, h = 28) => ({ x, y, w, h });
    const free = (p: { x: number; y: number }) => p.x > 30 && p.x < 770 && p.y > 50 && p.y < 340;
    expect(clearOf(at(100, 100), [at(300, 100)], free)).toEqual(at(100, 100));
    const over = clearOf(at(100, 200), [at(110, 205), at(100, 175)], free)!;
    expect([over.x, over.y < 175 - 28]).toEqual([100, true]);
    const under = clearOf(at(100, 60), [at(110, 60)], free)!;
    expect([under.x, under.y > 60 + 28]).toEqual([100, true]);
    // The mouse is large and close: there is only room beside it.
    const beside = clearOf(at(400, 200), [at(420, 200, 200, 380)], free)!;
    expect([beside.x < 420 - 100 - 29, beside.y]).toEqual([true, 200]);
    // It fills the view: there is no place.
    expect(clearOf(at(400, 200), [at(400, 200, 900, 900)], free)).toBeNull();
  });

  it("a mark that falls right on another one in a corner always gets off it, however the numbers round", () => {
    for (let i = 0; i < 2000; i++) {
      const there = { x: 40 + i * 0.317, y: 40 + ((i * 0.713) % 200), w: 58, h: 28 };
      // Up and to the left is the edge of the screen.
      const at = clearOf({ ...there }, [there], (p) => p.x >= there.x && p.y >= there.y)!;
      expect(at.y - there.y).toBeCloseTo(28 + 4, 5);
    }
  });

  it("on a low screen the strong mark leaves the pause button and the resting stick free", () => {
    const scene = new Scene(new NullEngine());
    const layer = document.createElement("div");
    const m = new Marks(layer);
    const camera = new FreeCamera("c", Vector3.Zero(), scene);
    camera.fov = 1;
    const over = (a: number[], b: number[]) => a[0]! < b[2]! && a[2]! > b[0]! && a[1]! < b[3]! && a[3]! > b[1]!;
    for (const [w, h] of [[568, 304], [640, 320], [667, 325], [740, 340], [844, 390]] as const)
      for (let a = 0; a < 32; a++)
        for (const pitch of [-0.5, 0, 0.5]) {
          camera.rotation.set(pitch, (a * Math.PI) / 16, 0);
          camera.getViewMatrix(true);
          m.update([{ id: "a", kind: "hole", at: [3, 0.5, 4], distance: 12, keep: true, strong: true }], camera, w, h, true, null, { plates: [{ x: w - 36, y: 32, w: 48, h: 48 }, { x: 96, y: h - 96, w: 120, h: 120 }], left: 0, right: 0 });
          const [x, y] = [...(layer.firstChild as HTMLElement).style.transform.matchAll(/(-?[\d.]+)px/g)].map((v) => Number(v[1])) as [number, number];
          const box = [x - 31, y - 16, x + 31, y + 16];
          expect([over(box, [w - 60, 8, w - 12, 56]), over(box, [36, h - 156, 156, h - 36]), over(box, [0, 0, w, 1]), over(box, [0, h - 1, w, h])], `${w}x${h} ${a} ${pitch}`).toEqual([false, false, false, false]);
        }
  });

  it("the marks of holes all around are on the screen and off the buttons, wherever I look and however close the camera is", () => {
    const scene = new Scene(new NullEngine());
    const layer = document.createElement("div");
    const m = new Marks(layer);
    const camera = new FreeCamera("c", Vector3.Zero(), scene);
    camera.fov = 1;
    const mark = (id: string, at: Vec3, strong: boolean): Mark => ({ id, kind: "hole", at, distance: 5, keep: true, strong });
    for (const back of [0.25, 0.5, 1.6])
      for (let a = 0; a < 16; a++) {
        const yaw = (a * Math.PI) / 8;
        camera.position.set(-Math.sin(yaw) * back, 0.6, -Math.cos(yaw) * back);
        camera.rotation.set(0.2, yaw, 0);
        camera.getViewMatrix(true);
        m.update([mark("a", [3, 0.8, 4], true), mark("b", [-6, -2, 1], false)], camera, 844, 390, true, [0, 0, 0]);
        for (const el of layer.children) {
          const [x, y] = [...(el as HTMLElement).style.transform.matchAll(/(-?[\d.]+)px/g)].map((v) => Number(v[1])) as [number, number];
          expect([x > 40, x < 804, y > 60, y < 330]).toEqual([true, true, true, true]);
          // The stick, and the buttons.
          if (y > 200) expect([x > 200, x < 560]).toEqual([true, true]);
        }
      }
  });
});

const HOUSES = [FLAT, ...HOUSE_VARIANTS.map((v) => mapWithCage(houseById(houseId(v))!, true))];

describe("the ways to the holes", () => {
  it.each(HOUSES.map((m) => [m.id, m] as const))("in %s each piece and each start knows its way to every hole", (_, map) => {
    for (const p of [...map.cheeseSpots.map((c) => c.pos), ...map.mouseSpawns.map((s) => s.pos)]) {
      const ways = waysToHoles(map, p);
      expect(ways).toHaveLength(map.mouseHoles.length);
      ways.forEach((w, i) => {
        const straight = Math.hypot(...map.mouseHoles[i]!.pos.map((v, k) => v - p[k]!));
        expect(w).toBeGreaterThan(straight - 0.01);
        expect(w).toBeLessThan(120);
      });
    }
    // At a hole that one is the nearest, and its light is right there.
    map.mouseHoles.forEach((h, i) => {
      expect(waysToHoles(map, h.pos)[i]).toBeLessThan(0.5);
      expect(Math.hypot(...holeFront(map, h).map((v, k) => v - h.pos[k]!))).toBeLessThan(1);
    });
  });

  it("another hole is the nearest one only when it is clearly nearer", () => {
    const [a, b] = FLAT.mouseHoles as [(typeof FLAT.mouseHoles)[0], (typeof FLAT.mouseHoles)[0]];
    const ahead = new HolesAhead();
    const nearest = (p: Vec3, now: number) => ahead.look(FLAT, p, now).find((h) => h.nearest)!.id;
    expect(nearest(a.pos, 0)).toBe(a.id);
    // Not looked up again at once.
    expect(nearest(b.pos, 100)).toBe(a.id);
    expect(nearest(b.pos, 300)).toBe(b.id);
    expect(ahead.look(FLAT, b.pos, 310).filter((h) => h.nearest)).toHaveLength(1);
  });
});

describe("the light at the holes", () => {
  it("is one draw through walls, clearest at the nearest hole, no smaller far away, and gone when I carry nothing", () => {
    const scene = new Scene(new NullEngine());
    const v = createHolesView(scene);
    const lit = () => scene.meshes.filter((m) => m.name.startsWith("hole-") && m.isEnabled()) as InstancedMesh[];
    const holes: HoleLight[] = [{ id: "a", pos: [0, 0, 3], nearest: true }, { id: "b", pos: [0, 0, 21], nearest: false }];
    v.update([], [0, 0, 0], 0, true);
    expect(scene.meshes).toEqual([]);
    v.update(holes, [0, 0, 0], 0, true);
    const [a, b] = lit() as [InstancedMesh, InstancedMesh];
    expect([lit().length, new Set(lit().map((m) => m.sourceMesh)).size]).toEqual([2, 1]);
    expect(a.material!.depthFunction).toBe(Constants.ALWAYS);
    expect(a.instancedBuffers["color"].a).toBeGreaterThan(b.instancedBuffers["color"].a);
    expect([a.scaling.x, b.scaling.x]).toEqual([1, holeScale(21)]);
    v.update(holes, [0, 0, 0], 350, true);
    expect(a.scaling.x).toBe(1);
    v.update(holes, [0, 0, 0], 350, false);
    expect(a.scaling.x).toBeGreaterThan(1);
    v.update([], [0, 0, 0], 400, false);
    expect(lit()).toEqual([]);
    v.dispose();
    expect(scene.meshes).toEqual([]);
  });

  it("has the shape of an arch that stands on the floor", () => {
    expect(outsideArch(0.5, 0.4)).toBeLessThan(0);
    for (const [x, y] of [[0.5, 0.05], [0.1, 0.4], [0.9, 0.4], [0.5, 0.95], [0.3, 0.7]] as const) expect(outsideArch(x, y)).toBeGreaterThan(0);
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
  const lights = () => h!.scene.meshes.filter((m) => m.name.startsWith("hole-") && m.name !== "hole-light").length;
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
    // Every hole has its light and its mark, and one of them stands out.
    expect(lights()).toBe(2);
    expect(marks("hole").filter((m) => m.classList.contains("strong"))).toHaveLength(1);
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
    expect([lights(), marks("hole").length]).toEqual([0, 0]);
    expect(marks("cheese").length).toBeGreaterThan(0);
    expect(height()).toBeCloseTo(0, 2);
    expect(me.pos).toEqual(local.body.pos);
  });

  it("the lights go when the piece is delivered", () => {
    const { e, me, press, run } = heist();
    press.take = true;
    run(1300);
    press.take = false;
    expect(lights()).toBe(2);
    const hole = FLAT.mouseHoles[0]!.pos;
    me.pos = [...hole];
    h!.receive({ t: "correct", pos: hole, yaw: 0 });
    run(200);
    expect(e.state.cheese[0]!.state).toBe("delivered");
    expect([lights(), marks("hole").length]).toEqual([0, 0]);
  });

  it.each(["hider", "seeker"] as const)("somebody else's piece lights nothing up (%s)", (role) => {
    const { e, me, friend, run } = heist(role);
    Object.assign(e.state.cheese[0]!, { state: "carried", carrier: friend.id });
    h!.receive({ t: "cheese", cheese: e.cheeseFor(me) });
    run(100);
    expect([lights(), marks("hole").length]).toEqual([0, 0]);
  });

  it("with the camera pressed against me the piece I hold is out of the picture too", () => {
    const { press, run } = heist();
    press.take = true;
    run(1300);
    const piece = () => h!.scene.getTransformNodeByName("cheese-c1")!.isEnabled();
    const shows = h!.session["rig"].showsBody;
    run(16);
    expect(piece()).toBe(shows);
    Object.defineProperty(h!.session["rig"], "showsBody", { get: () => false, set: () => undefined });
    run(16);
    expect(piece()).toBe(false);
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
    expect([lights(), marks("hole").length]).toEqual([0, 0]);
    run(2000);
    expect(height()).toBeCloseTo(0, 2);
  });
});
