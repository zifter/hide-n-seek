// @vitest-environment happy-dom
// The cage on this player's side (OpenSpec cage-rescue): opening it, sitting in it, coming out, and what the screen says.
import { readFileSync } from "node:fs";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { CageSide, CREAK_MS, type CageFrame, type CageHud } from "../../src/client/game/cage";
import { emptyInput } from "../../src/client/input/input";
import { TouchInput } from "../../src/client/input/touch";
import type { Manifest } from "../../src/client/scene/assets";
import { createCageModel } from "../../src/client/scene/cage";
import { createCheeseModels } from "../../src/client/scene/cheese";
import { CUES } from "../../src/client/ui/feedback";
import { t } from "../../src/client/ui/i18n";
import { Hud } from "../../src/client/ui/hud/hud";
import { hudView, type HudInput } from "../../src/client/ui/hud/view";
import { statusText } from "../../src/client/ui/screens/results";
import { cageExits, mapWithCage, seatAt } from "../../src/shared/cage";
import { CAGE, NET, ROUND } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";
import type { ClientMsg } from "../../src/shared/protocol";
import { RoomEngine } from "../../src/worker/engine";
import { join, T0 } from "../engine/helpers";
import { startSession, type Harness } from "./session-harness";

const MAP = mapWithCage(FLAT, true);
const DOOR = cageExits(MAP)[0]!.pos;

describe("my side of the cage", () => {
  const side = () => {
    const sent: ClientMsg[] = [];
    const c = new CageSide(() => MAP, (m) => sent.push(m));
    const f = (over: Partial<CageFrame>): CageFrame => ({ held: true, free: true, masked: false, carrying: false, stuck: false, pos: DOOR, onGround: true, speed: 0, inside: 1, now: 0, ...over });
    return { c, sent, f, step: (over: Partial<CageFrame>) => c.update(f(over), () => undefined) };
  };

  it("holding the control beside it opens it, letting go or going away stops that", () => {
    for (const cut of [{ held: false }, { pos: [DOOR[0], DOOR[1], DOOR[2] + 3] as Vec3 }, { stuck: true }, { inside: 0 }]) {
      const { c, sent, step } = side();
      step({ now: 100 });
      expect(sent).toEqual([{ t: "open" }]);
      step({ now: 100 + CAGE.openMs / 2 });
      expect(c.progress(100 + CAGE.openMs / 2)).toBeCloseTo(0.5);
      step({ now: 3000, ...cut });
      expect(sent.at(-1)).toEqual({ t: "letGo" });
      expect(c.progress(3000)).toBeNull();
    }
  });

  it("does nothing away from it, with nobody inside, in a mask, with cheese or held", () => {
    for (const no of [{ pos: [0, 0, 0] as Vec3 }, { inside: 0 }, { masked: true }, { carrying: true }, { stuck: true }, { free: false }]) {
      const { sent, step } = side();
      step(no);
      expect(sent).toEqual([]);
    }
  });

  it("the key is the cage's there, but with cheese in the paws it still puts that down", () => {
    const { c, step } = side();
    step({ held: false });
    expect(c.takes).toBe(true);
    step({ held: false, carrying: true });
    expect(c.takes).toBe(false);
    expect(c.hud(0, 1, false)).toMatchObject({ near: true, no: "carrying" });
  });

  it("a refusal ends it; the control still held tries again a little later", () => {
    const { c, sent, step } = side();
    step({ now: 100 });
    expect(c.news({ opening: null }, { kind: "stop", at: 200, by: "me" }, "me")).toBe(true);
    step({ now: 300 });
    expect(sent).toHaveLength(1);
    step({ now: 1000 });
    expect(sent).toHaveLength(2);
    expect(c.news({ opening: null }, { kind: "stop", at: 1200, by: "you" }, "me")).toBe(false);
  });

  it("a room that restarted knows nothing of it: a hold that goes on begins again", () => {
    const { c, sent, step } = side();
    step({ now: 100 });
    c.restart();
    expect(c.progress(3000)).toBeNull();
    step({ now: 3000 });
    expect(sent).toEqual([{ t: "open" }, { t: "open" }]);
    expect(c.progress(3000)).toBe(0);
  });

  it("a page that has just come knows who is safe", () => {
    const { c } = side();
    c.news({ opening: null, safe: [{ id: "a", until: 900 }] }, undefined, "me");
    expect([c.isSafe("a", 800), c.isSafe("a", 900), c.isSafe("b", 800)]).toEqual([true, false, false]);
  });

  it("after the time is up it waits for the server's word", () => {
    const { sent, step } = side();
    step({ now: 0 });
    step({ now: CAGE.openMs + 100, inside: 0, held: false });
    expect(sent).toHaveLength(1);
  });

  it("creaks at once and again while anybody opens it, and not after", () => {
    const { c } = side();
    c.news({ opening: { at: 1000 } }, { kind: "creak", at: 1000 }, "me");
    let n = 0;
    for (let t = 1000; t < 1000 + CAGE.openMs; t += 16) if (c.creaks(t)) n++;
    expect(n).toBe(Math.ceil(CAGE.openMs / CREAK_MS));
    c.news({ opening: null }, { kind: "stop", at: 3000 }, "me");
    expect(c.creaks(9000)).toBe(false);
  });

  it("inside, a hold gives up the wait once it is allowed, not one from before", () => {
    const { c, sent } = side();
    c.news({ opening: null, ghostAt: 5000 }, { kind: "in", at: 0 }, "me");
    c.wait(true, 4000);
    c.wait(true, 7000);
    expect(sent).toEqual([]);
    c.wait(false, 7100);
    c.wait(true, 7200);
    c.wait(false, 7300);
    c.wait(true, 7400);
    c.wait(true, 7400 + CAGE.ghostHoldMs - 1);
    expect(sent).toEqual([]);
    expect(c.hud(7800, 1, true).ghostHold).toBeCloseTo(0.5);
    c.wait(true, 7400 + CAGE.ghostHoldMs);
    c.wait(true, 7500 + CAGE.ghostHoldMs);
    expect(sent).toEqual([{ t: "toGhost" }]);
  });

  it("the door is open after a rescue until somebody is put in, and the freed are safe for a moment", () => {
    const { c } = side();
    c.news({ opening: null }, { kind: "opened", at: 1000, by: "a", ids: ["b"] }, "me");
    expect(c.opened(1500)).toBeCloseTo(0.5);
    expect([c.isSafe("b", 1000 + CAGE.safeMs - 1), c.isSafe("b", 1000 + CAGE.safeMs), c.isSafe("a", 1100)]).toEqual([true, false, false]);
    c.news({ opening: null }, { kind: "in", at: 9000 }, "me");
    expect(c.opened(9100)).toBeNull();
  });
});

describe("the HUD", () => {
  const cage = (over: Partial<CageHud> = {}): CageHud => ({ inside: 1, near: false, no: null, progress: null, mine: false, by: null, ghostIn: null, ghostHold: 0, ...over });
  const players = ["seeker", "hider", "caged", "ghost"].map((role, i) => ({ id: `p${i}`, role, score: 0 }));
  const input = (over: Partial<HudInput>): HudInput => ({ room: { phase: "seeking", players, seekingMs: 180_000, finaleAt: null } as never, role: "hider", secondsLeft: 60, now: 0, nextSwingAt: 0, feed: [], touch: false, portrait: false, mouseLook: "locked", hands: { carrying: false, near: false, progress: null, failed: false }, ...over });

  it("counts the mice in the cage apart from the free ones and the ghosts", () => {
    const hud = new Hud();
    const v = hudView(input({ cage: cage() }));
    expect(v.mice).toEqual({ left: 1, caged: 1, total: 3 });
    hud.update(v);
    expect([...hud.el.querySelectorAll(".hud-mice i")].map((x) => x.className)).toEqual(["pip-mouse", "pip-mouse caged", "pip-mouse out"]);
  });

  it("says what E does at the cage, and what is in the way", () => {
    const tile = (c: Partial<CageHud>) => hudView(input({ cage: cage(c) })).actions.filter((a) => a.key === "E");
    expect(tile({ near: true })).toMatchObject([{ icon: "rescue", disabled: false }]);
    expect(tile({ near: true, no: "masked" })).toMatchObject([{ icon: "rescue", disabled: true }]);
    expect(tile({ near: true, no: "carrying" })).toMatchObject([{ icon: "cheese" }]);
    expect(tile({ near: true, mine: true, progress: 0.25 })).toMatchObject([{ icon: "rescue", active: true, ring: 0.75 }]);
    expect(hudView(input({ cage: cage({ near: true }) })).prompt).toMatchObject({ tone: "accent" });
    expect(hudView(input({ cage: cage({ near: true, no: "masked" }) })).prompt).toMatchObject({ tone: "off" });
    expect(hudView(input({ cage: cage() })).prompt).toBeNull();
  });

  it("the first time: what the cage is for, until I opened it or, as the cat, heard it open", () => {
    const first = { cage: true, cageCat: true, gun: true };
    const line = (over: Partial<HudInput>) => hudView(input({ cage: cage(), first, ...over })).phase;
    expect(line({})).toBe(t("hud.first.cage"));
    expect(line({ touch: true })).toBe(t("hud.first.cageTouch"));
    expect(line({ role: "seeker" })).toBe(t("hud.first.cageCat"));
    for (const over of [{ cage: cage({ inside: 0 }) }, { first: { cage: false, cageCat: false, gun: false } }, { replay: true }]) expect(line(over)).not.toBe(t("hud.first.cage"));
  });

  it("tells a mouse inside how long it has to wait, and who is at the door", () => {
    const inside = (c: Partial<CageHud>) => hudView(input({ role: "caged", cage: cage(c) }));
    const wait = inside({ ghostIn: 12_300 });
    expect(wait.prompt!.text).toContain("13");
    expect(wait.actions).toMatchObject([{ id: "toGhost", disabled: true, badge: "13" }]);
    expect(inside({ ghostIn: 0 }).actions).toMatchObject([{ id: "toGhost", disabled: false }]);
    expect(inside({ ghostIn: 12_300, progress: 0.3, by: "Lena" }).prompt!.text).toContain("Lena");
  });

  it("the cat is told that it creaks, not who is there", () => {
    const v = hudView(input({ role: "seeker", cage: cage({ progress: 0.2 }) }));
    expect([v.guide, v.prompt]).toEqual([true, null]);
    expect(v.phase).toMatch(/creaks|скрипит/);
    expect(hudView(input({ role: "seeker", cage: cage() })).phase).not.toBe(v.phase);
  });

  it("the results name the rescues", () => {
    const line = { role: "hider", caughtAt: null, forfeited: false, cheese: 1 } as never;
    expect(statusText(line)).not.toContain("rescue");
    expect(statusText({ ...(line as object), rescues: 2 } as never)).toMatch(/×1 · .*×2/);
  });

  it("the cues are short", () => {
    for (const name of ["creak", "cageOpen", "cageShut"] as const) for (const x of CUES[name]) expect((x.delay ?? 0) + x.ms).toBeLessThan(700);
    expect(Math.max(...CUES.creak.map((x) => (x.delay ?? 0) + x.ms))).toBeLessThan(CREAK_MS);
  });
});

describe("touch", () => {
  it("the cheese button opens the cage, and one inside becomes a ghost, both by holding", () => {
    const touch = new TouchInput(document.body);
    const btn = (act: string) => document.querySelector<HTMLButtonElement>(`[data-act="${act}"]`)!;
    const press = (act: string, type = "pointerdown") => btn(act).dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1 }));
    touch.setRole("hider", true);
    touch.setCheese(false, 0.4, false, "cage");
    expect(btn("cheese").querySelector("use")!.getAttribute("href")).toBe("#i-rescue");
    expect(btn("cheese").classList.contains("disabled")).toBe(false);
    press("cheese");
    touch.read();
    expect(touch.read().take).toBe(true);
    press("cheese", "pointerup");
    touch.setRole("caged", true);
    expect(btn("toGhost").hidden).toBe(true);
    touch.setToGhost(true, 0);
    touch.setRole("caged", true);
    expect([...document.querySelectorAll<HTMLElement>(".tbtn")].filter((b) => !b.hidden).map((b) => b.dataset.act)).toEqual(["pause", "toGhost"]);
    press("toGhost");
    expect(touch.read().take).toBe(true);
    expect(touch.read().take).toBe(true);
    press("toGhost", "pointerup");
    expect(touch.read().take).toBe(false);
    touch.dispose();
  });
});

describe("the model", () => {
  it("stands in its place, also before it is downloaded, and goes", () => {
    const scene = new Scene(new NullEngine());
    const c = createCageModel(scene, { assets: {} }, null as never, { time: 0, on: true, light: false });
    c.update(MAP.cage!, 0, null);
    c.update(MAP.cage!, 0.5, null);
    const slots = scene.transformNodes.filter((n) => n.name === "cage");
    expect(slots).toHaveLength(1);
    expect(slots[0]!.position.asArray()).toEqual(MAP.cage!.pos);
    // Out of sight it costs nothing.
    c.look(() => false, [0, 1, 0]);
    expect(slots[0]!.isEnabled()).toBe(false);
    c.look(({ min, max }) => [0, 1, 2].every((i) => min[i]! <= MAP.cage!.pos[i]! && max[i]! >= MAP.cage!.pos[i]!), [0, 1, 0]);
    expect(slots[0]!.isEnabled()).toBe(true);
    c.update(null, 0, null);
    expect(scene.getTransformNodeByName("cage")).toBeNull();
    c.dispose();
  });

  it("is one piece while it is shut and in its parts while they move, near enough to make it out", async () => {
    globalThis.fetch = (async (url: string) => new Response(readFileSync(`public/assets/${String(url).replace(/^.*?assets\//, "").replace(/\?.*$/, "")}`))) as never;
    const scene = new Scene(new NullEngine());
    const manifest = JSON.parse(readFileSync("public/assets/manifest.json", "utf8")) as Manifest;
    const c = createCageModel(scene, manifest, { prepare: async () => undefined, apply: () => undefined, disposeModel: () => undefined } as never, { time: 0, on: true, light: false });
    await c.preload();
    const [x, y, z] = MAP.cage!.pos;
    const drawn = (progress: number, opened: number | null, away: number) => {
      // How far away the eye is counts from the frame before.
      for (let i = 0; i < 2; i++) (c.update(MAP.cage!, progress, opened), c.look(() => true, [x + away, y, z]));
      return scene.meshes.filter((m) => m.isEnabled() && m.getTotalVertices()).map((m) => m.name.split("_")[0]).sort();
    };
    expect(drawn(0, null, 2)).toEqual(["shut"]);
    expect(drawn(0.5, null, 2)).toEqual(["base", "door", "lock"]);
    expect(drawn(0.5, null, 9)).toEqual(["shut"]);
    expect(drawn(0, 0.2, 9)).toEqual(["base", "door", "lock"]);
    // The one piece stands where the parts do.
    const span = (names: RegExp) => {
      const boxes = scene.meshes.filter((m) => names.test(m.name) && !/LOD[1-9]/.test(m.name) && (m.isAnInstance || m.name === "shut")).map((m) => (m.computeWorldMatrix(true), m.refreshBoundingInfo({}), m.getBoundingInfo().boundingBox));
      return [...[0, 1, 2].map((i) => Math.min(...boxes.map((b) => b.minimumWorld.asArray()[i]!))), ...[0, 1, 2].map((i) => Math.max(...boxes.map((b) => b.maximumWorld.asArray()[i]!)))];
    };
    drawn(0.0001, null, 2);
    const [whole, parts] = [span(/^shut$/), span(/^(base|door|lock)/)];
    whole.forEach((v, i) => expect(v).toBeCloseTo(parts[i]!, 1));
    c.dispose();
    expect(scene.meshes.filter((m) => m.isEnabled())).toEqual([]);
  });

  it("leaves nothing behind when the world goes while the model or the cheese is still loading", async () => {
    globalThis.fetch = (async (url: string) => new Response(readFileSync(`public/assets/${String(url).replace(/^.*?assets\//, "").replace(/\?.*$/, "")}`))) as never;
    const manifest = JSON.parse(readFileSync("public/assets/manifest.json", "utf8")) as Manifest;
    const shared = { prepare: async () => undefined, apply: () => undefined, disposeModel: (root: { dispose(a: boolean, b: boolean): void }) => root.dispose(false, true) } as never;
    for (const make of [createCageModel, createCheeseModels])
      for (const early of [true, false]) {
        const scene = new Scene(new NullEngine());
        const m = make(scene, manifest, shared, { time: 0, on: true, light: false });
        const loading = m.preload();
        if (!early) await loading;
        m.dispose();
        await loading;
        expect([scene.meshes.length, early]).toEqual([0, early]);
      }
  });
});

describe("in a session", () => {
  let h: Harness | null = null;
  beforeAll(() => vi.stubGlobal("__DEV_CAGE__", "on"));
  afterAll(() => vi.unstubAllGlobals());
  afterEach(() => {
    h?.dispose();
    h = null;
  });

  /** Me and a friend as mice, a cat, the round in its seeking phase. */
  function round() {
    let input = emptyInput();
    let n = 0;
    const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, FLAT, null).state, FLAT, { botsEnabled: true, random: () => `tok${++n}`, light: () => "day", cage: true, finale: false });
    const cat = e.player(join(e, "c0", "Cat", 0, T0, { ticket: "ticket" })!)!;
    const me = e.player(join(e, "c1", "Me", 1)!)!;
    const friend = e.player(join(e, "c2", "Lena", 2)!)!;
    e.message(cat.id, { t: "settings", seekerMode: "host" }, T0);
    h = startSession({ input: { read: () => input, dropPresses: () => undefined, reset: () => undefined, dispose: () => undefined } as never });
    e.start(T0);
    const start = T0 + ROUND.hidingMs;
    e.advance(start);
    const put = (p: typeof me, pos: Vec3) => Object.assign(p, { pos: [...pos], groundY: pos[1], air: false });
    put(friend, DOOR);
    h.deliver(e, "c1");
    const catchOne = (p: typeof me, at: number) => {
      put(cat, [p.pos[0] - 0.6, p.pos[1], p.pos[2]]);
      cat.nextSwingAt = 0;
      e.message(cat.id, { t: "swing", yaw: Math.PI / 2 }, at);
      e.advance(at + NET.windUpMs);
      put(cat, [0, 30, 0]);
    };
    const sync = () => {
      h!.deliver(e, "c1");
      h!.frame();
    };
    return { e, me, friend, cat, start, put, catchOne, sync, press: (over: Partial<ReturnType<typeof emptyInput>>) => void (input = { ...emptyInput(), ...over }) };
  }

  it("caught, I sit in the cage and look around; opened, I am a mouse again beside it", () => {
    const { e, me, friend, start, put, catchOne, sync, press } = round();
    put(me, [0, 30, 0]);
    catchOne(me, start + 100);
    expect(me.role).toBe("caged");
    sync();
    const s = h!.session;
    // No replay without a recording: at once in the cage.
    expect(s["lastRole"]).toBe("caged");
    const seat = seatAt(MAP.cage!, 0);
    expect(s["local"]!.body.pos).toEqual(seat.pos);
    press({ moveZ: 1, jump: true, lookYaw: 0.5 });
    for (let i = 0; i < 5; i++) h!.frame();
    expect(s["local"]!.body.pos).toEqual(seat.pos);
    expect(s["local"]!.yaw).not.toBeCloseTo(seat.yaw);
    expect(document.querySelector(".pip-mouse.caged")).not.toBeNull();
    press({});
    e.message(friend.id, { t: "open" }, start + 2000);
    expect(friend.opening).toBeTruthy();
    sync();
    expect(h!.cues).toContain("creak");
    expect(document.querySelector(".hud-prompt")!.textContent).toContain("Lena");
    e.advance(start + 2000 + CAGE.openMs);
    expect(me.role).toBe("hider");
    sync();
    expect(s["lastRole"]).toBe("hider");
    expect(s["local"]!.caged).toBe(false);
    expect(s["local"]!.body.pos).toEqual(me.pos);
    // Beside the friend, not in the same place.
    expect(Math.hypot(me.pos[0] - friend.pos[0], me.pos[2] - friend.pos[2])).toBeGreaterThan(0.3);
    expect(s["mask"]).not.toBeNull();
    expect(h!.cues).toContain("cageOpen");
    expect(document.querySelector('[data-moment="free"]')).not.toBeNull();
  });

  it("a friend in the cage stays on screen, and I open it by holding E", () => {
    const { e, me, friend, start, put, catchOne, sync, press } = round();
    put(friend, [0, 30, 0]);
    put(me, DOOR);
    e.out.push({ to: ["c1"], msg: { t: "correct", pos: me.pos, yaw: 0 } });
    catchOne(friend, start + 100);
    sync();
    h!.receive({ t: "snap", now: start + 400, states: e.statesFor(me) } as never);
    h!.frame();
    expect(h!.session["remotes"].has(friend.id)).toBe(true);
    expect(document.querySelector('[data-mark="cage"]')).toBeNull();
    press({ take: true });
    h!.frame();
    expect(h!.socket.sent.filter((m) => m.t === "open")).toHaveLength(1);
    // Where I stand goes first: the server judges by it.
    expect(h!.socket.sent.at(-2)!.t).toBe("move");
    press({});
    h!.frame();
    expect(h!.socket.sent.at(-1)!.t).toBe("letGo");
    // Out of sight no frame is drawn: the page lets go at once.
    press({ take: true });
    h!.frame();
    expect(h!.socket.sent.at(-1)!.t).toBe("open");
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    hidden.mockRestore();
    expect(h!.socket.sent.at(-1)!.t).toBe("letGo");
    // The room restarted while I held on.
    h!.frame();
    h!.receive({ t: "resync" } as never);
    expect(h!.session["cage"].progress(h!.session["clock"].now())).toBeNull();
  });

  it("a popper no longer shows a mouse that sits in the cage, and the cat is not told who opened it", () => {
    const { friend, start, sync } = round();
    sync();
    const s = h!.session;
    const now = s["clock"].now();
    s["items"].set({ traps: [], held: [], poppers: [] } as never, { kind: "popped", id: "p1", pos: [0, 0, 0], at: now, ids: [friend.id, "x"] } as never, now);
    expect(s["items"].revealed(now)!.ids).toEqual([friend.id, "x"]);
    h!.receive({ t: "catch", ids: [friend.id], by: "c", left: 1, pos: [0, 0, 0], caged: [friend.id] } as never);
    expect(s["items"].revealed(now)!.ids).toEqual(["x"]);
    h!.receive({ t: "cage", cage: { opening: null }, event: { kind: "opened", at: start + 9000, ids: [friend.id] } } as never);
    h!.frame();
    expect(document.body.textContent).toContain(t("notice.cageOpenedCat", { n: 1 }));
  });

  it("the cat has learned the creak once it has heard it, also when nobody was freed", () => {
    const { e, cat, start, sync } = round();
    sync();
    const s = h!.session;
    expect(s["first"].cageCat).toBe(true);
    Object.assign(s, { myRole: () => "seeker" });
    expect(cat.role).toBe("seeker");
    h!.receive({ t: "cage", cage: { opening: { at: start + 100 } }, event: { kind: "creak", at: start + 100 } } as never);
    expect(s["first"].cageCat).toBe(false);
    expect(e.state.phase).toBe("seeking");
  });
});
