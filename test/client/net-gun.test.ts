// @vitest-environment happy-dom
// The net gun on this player's side: loading, the nets I am told of, how they are drawn, and the ring to aim with.
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RoundItems } from "../../src/client/game/round-items";
import { emptyInput } from "../../src/client/input/input";
import { loadAsset, type Manifest } from "../../src/client/scene/assets";
import { createAvatar } from "../../src/client/scene/avatar";
import { loadCharacter } from "../../src/client/scene/characters";
import { coverPose, createNetGunView, kick, netClock, netPose } from "../../src/client/scene/net-gun";
import { Hud } from "../../src/client/ui/hud/hud";
import { hudView, type HudInput } from "../../src/client/ui/hud/view";
import { mapWithCage } from "../../src/shared/cage";
import { NET_GUN, ROUND } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import type { ItemsView } from "../../src/shared/items";
import { NET_LIES_MS, netAt, type FlyingNet } from "../../src/shared/net-gun";
import { FLAT } from "../../src/shared/maps/flat";
import { RoomEngine } from "../../src/worker/engine";
import { join, T0 } from "../engine/helpers";
import { startSession, type Harness } from "./session-harness";

const net: FlyingNet = { id: "netgun1", from: [0, 0.9, 0], to: [0, 0.5, 5], at: 1000, endAt: 1500 };
const view = (v: Partial<ItemsView> = {}): ItemsView => ({ traps: [], poppers: [], held: [], ...v });

describe("what I know of the nets", () => {
  it("one flies to its end and lies a moment; where I am told that it caught somebody it is over the mouse", () => {
    const i = new RoundItems();
    i.set(view({ nets: [net] }), { kind: "fired", id: net.id, pos: net.from, at: 1000 }, 1040);
    expect(i.drawn(1100).nets).toEqual([net]);
    i.set(view(), undefined, 1550);
    expect(i.drawn(1500 + NET_LIES_MS - 1).nets).toHaveLength(1);
    expect(i.drawn(1500 + NET_LIES_MS + 1).nets).toEqual([]);
    const j = new RoundItems();
    j.set(view({ nets: [net] }), undefined, 1040);
    j.set(view({ nets: [net], held: [{ id: "m", until: 4400, net: 4400 }, { id: "t", until: 4400 }] }), { kind: "netted", id: net.id, pos: [0, 0, 4], at: 1400 }, 1420);
    expect(j.drawn(1430).nets).toEqual([]);
    expect(j.netted(1430).map((h) => h.id)).toEqual(["m"]);
    // The server names the net until its end: it does not come back.
    j.set(view({ nets: [net], held: [{ id: "m", until: 4400, net: 4400 }] }), undefined, 1440);
    expect(j.drawn(1450).nets).toEqual([]);
    expect(j.netted(4401)).toEqual([]);
    expect(j.shots).toBe(1);
  });

  it("a net that is surely on my mouse stops it before the server says so, not one beside it", () => {
    const near: Vec3 = [0.2, 0.4, 3];
    const meets = (pos: Vec3) => {
      const i = new RoundItems();
      i.set(view({ nets: [net] }), undefined, 1010);
      let held = 0;
      for (let t = 1010; t < 1500; t += 16) if (i.holds("m", pos, t)) held ||= t;
      return { held, drawn: i.drawn(1490).nets.length };
    };
    expect(meets(near).held).toBeGreaterThan(1200);
    expect(meets(near)).toMatchObject({ drawn: 0 });
    expect(meets([0.45, 0.4, 3])).toEqual({ held: 0, drawn: 1 });
    // A thin wall between them.
    const w = new RoundItems();
    w.set(view({ nets: [net] }), undefined, 1010);
    expect(w.holds("m", near, 1300, [{ min: [0.02, 0, 0], max: [0.03, 2, 6] }] as never)).toBe(false);
    // No answer: it can run on.
    const i = new RoundItems();
    i.set(view({ nets: [net] }), undefined, 1010);
    expect(i.holds("m", near, 1300)).toBe(true);
    expect(i.holds("m", near, 1900)).toBe(false);
  });

  it("a net that flies past between two slow frames is noticed in the next one", () => {
    const side: Vec3 = [0.2, 0.4, 3];
    const first = (frame: number, offset: number, way: (t: number) => Vec3, n = net) => {
      const i = new RoundItems();
      i.set(view({ nets: [n] }), undefined, 1000);
      for (let t = 1000 + offset; t < 1700; t += frame) if (i.holds("m", way(t), t)) return t;
      return Infinity;
    };
    const across = (t: number): Vec3 => [-0.9 + ((t - 1000) / 1000) * 3, 0.4, 3];
    // The last bit of its way, right before it comes to its end.
    const short: FlyingNet = { ...net, to: [0, 0.66, 3], endAt: 1300 };
    for (const [way, n] of [[() => side, net], [across, net], [() => side, short]] as const) {
      const touch = first(2, 0, way, n);
      expect(touch).toBeLessThan(1330);
      for (const frame of [33, 50]) for (let offset = 0; offset < frame; offset += 3) {
        const seen = first(frame, offset, way, n);
        expect(seen, `${frame} ms, ${offset}`).toBeGreaterThan(touch - 5);
        expect(seen, `${frame} ms, ${offset}`).toBeLessThan(touch + frame + 5);
      }
    }
    // After a pause its way is not known: nothing is made up.
    const i = new RoundItems();
    i.set(view({ nets: [net] }), undefined, 1000);
    expect([i.holds("m", side, 1010), i.holds("m", side, 1450)]).toEqual([false, false]);
  });

  it("the net has taken the mouse beside mine: mine runs on at once, unless a trap holds it", () => {
    const start = (traps: ItemsView["traps"]) => {
      const i = new RoundItems();
      i.set(view({ nets: [net], traps }), undefined, 1010);
      i.holds("m", [0.2, 0.4, 2.55], 1240);
      expect(i.holds("m", [0.2, 0.4, 3], 1300)).toBe(true);
      i.set(view({ traps, held: [{ id: "other", until: 4290, net: 4290 }] }), { kind: "netted", id: net.id, pos: [-0.2, 0.4, 3], at: 1290 }, 1340);
      return i.holds("m", [0.2, 0.4, 3], 1350);
    };
    expect(start([])).toBe(false);
    expect(start([{ id: "t", pos: [0.2, 0.4, 3], yaw: 0 }])).toBe(true);
  });

  it("a mouse that looks like an object waits for the server's word", () => {
    const i = new RoundItems();
    i.set(view({ nets: [net] }), undefined, 1010);
    for (let t = 1010; t < 1500; t += 16) expect(i.holds("m", [0, 0.4, 3], t, null)).toBe(false);
    expect(i.drawn(1490).nets).toHaveLength(1);
    i.set(view({ held: [{ id: "m", until: 4300, net: 4300 }] }), { kind: "netted", id: net.id, pos: [0, 0.4, 3], at: 1300 }, 1495);
    expect(i.holds("m", [0, 0.4, 3], 1500, null)).toBe(true);
  });

  it("a mouse in a trap and under a net is under the net only as long as that lasts", () => {
    const i = new RoundItems();
    i.set(view({ held: [{ id: "m", until: 5000, net: 4000 }] }), undefined, 1000);
    expect([i.netted(3999).length, i.netted(4001).length, i.heldUntil("m", 4001)]).toEqual([1, 0, 5000]);
  });

  it("the gun loads for a second from my press, or from the shot the server tells of if that was later", () => {
    const i = new RoundItems();
    expect(i.loading(0)).toBe(0);
    i.shot(1000);
    expect([i.loading(1000), i.loading(1500), i.loading(2000)]).toEqual([1, 0.5, 0]);
    i.set(view({ nets: [{ ...net, at: 1060 }] }), undefined, 1100);
    expect(i.loading(2000)).toBeGreaterThan(0);
    expect(i.loading(2060)).toBe(0);
    i.reset();
    expect([i.loading(1100), i.shots]).toEqual([0, 0]);
  });
});

describe("poses", () => {
  it("a net leaves the muzzle beside the eye, is on its true way soon, and then falls to the floor and goes", () => {
    const start = netPose(net, 0, 1000)!;
    expect(start.pos[0]).toBeGreaterThan(0.1);
    expect(start.size).toBeLessThan(0.5);
    const on = netPose(net, 0, 1300)!;
    netAt(net, 1300).forEach((v, k) => expect(on.pos[k]).toBeCloseTo(v, 6));
    expect(on.size).toBe(1);
    const lies = netPose(net, 0, 2200)!;
    expect(lies.pos[1]).toBeLessThan(0.05);
    expect(lies.down).toBe(1);
    for (let t = 1000; t < 1500 + NET_LIES_MS; t += 10) expect(netPose(net, 0, t)!.pos[1]).toBeGreaterThanOrEqual(0.03);
    expect(netPose(net, 0, 1500 + NET_LIES_MS)).toBeNull();
  });

  it("whoever sees the mice late sees the net late too, but not its start", () => {
    expect([netClock(net, 1000, 100), netClock(net, 1300, 100), netClock(net, 1500, 100), netClock(net, 1500, 0)]).toEqual([1000, 1200, 1400, 1500]);
    let last = -1;
    for (let t = 1000; t < 1600; t += 10) expect(netClock(net, t, 100)).toBeGreaterThan(last), (last = netClock(net, t, 100));
  });

  it("reduced motion: nothing spins, shakes or kicks", () => {
    for (let t = 1000; t < 1500; t += 50) expect(netPose(net, 0, t, true)).toMatchObject({ size: 1, spin: 0 });
    for (let left = 300; left <= NET_GUN.holdMs; left += 50) expect(coverPose(left, true)).toEqual({ wide: 1, high: 1, lean: 0 });
    expect(kick(50, true)).toBe(0);
    expect(kick(50)).toBeGreaterThan(0.5);
    expect([kick(-1), kick(1000)]).toEqual([0, 0]);
  });
});

describe("on screen", () => {
  const manifest = JSON.parse(readFileSync("public/assets/manifest.json", "utf8")) as Manifest;
  const real = globalThis.fetch;
  afterEach(() => void (globalThis.fetch = real));

  it("closed while the models are on their way, it leaves nothing behind", async () => {
    globalThis.fetch = (async (url: string) => new Response(readFileSync(`public/assets/${String(url).replace(/^.*?assets\//, "").replace(/\?.*$/, "")}`))) as never;
    const scene = new Scene(new NullEngine());
    const v = createNetGunView(scene, manifest, { prepare: async () => undefined, apply: () => undefined, disposeModel: (r: TransformNode) => r.dispose(false, true) } as never, { time: 0, on: true, light: false });
    const loading = v.preload();
    v.dispose();
    await loading;
    expect([scene.meshes.length, scene.geometries.length]).toEqual([0, 0]);
  });

  it("a cat whose model comes later has the gun in its paw all the same", async () => {
    const scene = new Scene(new NullEngine());
    const file = loadCharacter(scene, "cat", new Uint8Array(readFileSync("public/assets/character/cat.glb")));
    const cat = createAvatar(scene, "cat", 0xf2b53a, null);
    const gun = new TransformNode("gun", scene);
    cat.setGun(gun);
    expect(gun.isEnabled()).toBe(false);
    await file;
    await Promise.resolve();
    const grip = scene.transformNodes.find((n) => /(^| )grip$/.test(n.name))!;
    expect([gun.isEnabled(), gun.parent === grip.parent, grip.scaling.x]).toEqual([true, true, 0.0001]);
    cat.setGun(null);
    expect(grip.scaling.x).toBe(1);
    cat.dispose();
  });

  it("nets, covers and guns come and go with what there is, and the gun shows the nets it has left", async () => {
    globalThis.fetch = (async (url: string) => new Response(readFileSync(`public/assets/${String(url).replace(/^.*?assets\//, "").replace(/\?.*$/, "")}`))) as never;
    const scene = new Scene(new NullEngine());
    const camera = new FreeCamera("camera", Vector3.Zero(), scene);
    const shared = { prepare: async () => undefined, apply: () => undefined, disposeModel: () => undefined };
    const v = createNetGunView(scene, manifest, shared as never, { time: 0, on: true, light: false });
    await v.preload();
    v.update(FLAT, [net], [{ id: "m", pos: [1, 0, 2], yaw: 0, left: 1500 }], 1300);
    expect(scene.getTransformNodeByName("gun-net-netgun1")!.position.z).toBeCloseTo(3, 1);
    expect(scene.getTransformNodeByName("net-cover-m")!.position.asArray()).toEqual([1, 0, 2]);
    const shown = (node: string) => scene.getTransformNodeByName(node)!.getChildMeshes().filter((m) => m.isEnabled() && /net_\d/.test(m.name)).map((m) => m.name.slice(0, 5)).sort();
    for (const [shots, nets] of [[2, ["net_1", "net_2"]], [1, ["net_1"]], [0, []]] as const) {
      v.hand(camera, shots, Infinity, false);
      expect(shown("fp-gun")).toEqual(nets);
      const held: (TransformNode | null)[] = [];
      v.paw({ setGun: (g) => void held.push(g) }, shots, false);
      expect(shown("paw-gun")).toEqual(nets);
      v.paw(null, 0, false);
      expect(held.at(-1)).toBeNull();
      expect(scene.getTransformNodeByName("paw-gun")).toBeNull();
    }
    v.hand(camera, null, Infinity, false);
    expect(scene.getTransformNodeByName("fp-gun")!.isEnabled()).toBe(false);
    v.update(FLAT, [], [], 1300);
    expect([scene.getTransformNodeByName("gun-net-netgun1"), scene.getTransformNodeByName("net-cover-m")]).toEqual([null, null]);
    v.dispose();
    expect(scene.getTransformNodeByName("fp-gun")).toBeNull();
  });
});

describe("the HUD", () => {
  const input = (over: Partial<HudInput>): HudInput => ({ room: { phase: "seeking", players: [], seekingMs: 180_000, finaleAt: null } as never, role: "seeker", secondsLeft: 60, now: 0, nextSwingAt: 0, feed: [], touch: false, portrait: false, mouseLook: "locked", ...over });
  it("shows the ring only with the gun in hand, the shots left and the wait", () => {
    const hud = new Hud();
    const ring = hud.el.querySelector<HTMLElement>(".hud-aim")!;
    hud.update(hudView(input({})));
    expect(ring.hidden).toBe(true);
    const v = hudView(input({ aim: "far", items: [{ kind: "netgun", left: 2, selected: true, wait: 0.5 }] }));
    hud.update(v);
    expect([ring.hidden, ring.dataset.aim]).toEqual([false, "far"]);
    expect(v.actions.find((a) => a.id === "item-netgun")).toMatchObject({ badge: "×2", ring: 0.5, disabled: true, key: "Q" });
    expect(hudView(input({ aim: "ready", role: "hider" })).aim).toBeNull();
    expect(hudView(input({ aim: "ready", touch: true, portrait: true })).aim).toBeNull();
  });

  it("the first gun says what it does, until the first shot", () => {
    const v = (gun: boolean, kind: "netgun" | "popper" = "netgun") => hudView(input({ first: { cage: true, cageCat: true, gun }, items: [{ kind, left: 2, selected: true }] })).prompt;
    expect(v(true)!.text).toContain("3");
    expect([v(false), v(true, "popper")]).toEqual([null, null]);
  });

  it("tells a mouse under a net how long", () => {
    const v = hudView(input({ role: "hider", heldMs: 1500, heldByNet: true }));
    expect(v.actions.find((a) => a.id === "held")).toMatchObject({ icon: "tangled", ring: 0.5 });
    expect(v.prompt!.text).toContain("2");
  });
});

describe("in a session", () => {
  let h: Harness | null = null;
  afterEach(() => {
    h?.dispose();
    h = null;
  });

  it("Q shoots where I look, not again before the gun is ready, and after the last net the hand net is back", () => {
    let input = emptyInput();
    let n = 0;
    const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, FLAT, { role: "seeker", bots: 1, difficulty: "easy" }).state, FLAT, { botsEnabled: true, random: () => `tok${++n}`, economy: true, netGun: true });
    const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    e.player(me)!.wallet = 9;
    e.message(me, { t: "buy", item: "netgun" }, T0 + 10);
    h = startSession({ input: { read: () => input, dropPresses: () => undefined, reset: () => undefined, dispose: () => undefined } as never });
    e["sendRoom"](T0 + 20);
    h.deliver(e, "c1");
    const start = T0 + ROUND.hidingMs;
    e.advance(start);
    const cat = e.player(me)!;
    e.out.push({ to: ["c1"], msg: { t: "correct", pos: cat.pos, yaw: cat.yaw } });
    h.deliver(e, "c1");
    h.frame();
    expect(document.querySelector<HTMLElement>(".hud-aim")!.hidden).toBe(false);
    const press = () => {
      input = { ...emptyInput(), item: true };
      h!.frame();
      input = emptyInput();
    };
    const shots = () => h!.socket.sent.filter((m) => m.t === "use") as { yaw: number; pitch: number }[];
    press();
    press();
    expect(shots()).toHaveLength(1);
    expect(shots()[0]).toMatchObject({ item: "netgun", yaw: h.session["local"]!.yaw });
    expect(h.cues.filter((c) => c === "netShot")).toHaveLength(1);
    e.message(me, shots()[0] as never, start + 100);
    h.deliver(e, "c1");
    h.frame();
    expect(h.session["items"].drawn(start + 150).nets).toHaveLength(1);
    // My own shot is not heard twice.
    expect(h.cues.filter((c) => c === "netShot")).toHaveLength(1);
    expect(h.session["items"].have).toEqual({ netgun: 1 });
    h.session["items"].shotAt = -Infinity;
    press();
    e.message(me, shots()[1] as never, start + 1200);
    h.deliver(e, "c1");
    h.frame();
    expect(h.session["items"].kinds).toEqual([]);
    // The hand net has only a dot there.
    expect(document.querySelector<HTMLElement>(".hud-aim")!.dataset.aim).toBe("hoop");
  });

  it("another cat has the gun in its paw on the first frame after the shot, and is heard", () => {
    let n = 0;
    const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, FLAT, { role: "mouse", bots: 1, difficulty: "easy" }).state, FLAT, { botsEnabled: true, random: () => `tok${++n}`, economy: true, netGun: true });
    const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    vi.useFakeTimers({ toFake: ["performance", "Date"], now: T0 });
    try {
      h = startSession();
      const start = T0 + ROUND.hidingMs;
      e.advance(start);
      const cat = e.seeker()!;
      const pos: Vec3 = [cat.pos[0], cat.pos[1], cat.pos[2] - 1];
      e.out.push({ to: ["c1"], msg: { t: "correct", pos, yaw: 0 } }, { to: ["c1"], msg: { t: "snap", now: start, states: e.statesFor(e.player(me)!) } });
      vi.setSystemTime(start);
      h.deliver(e, "c1");
      h.frame();
      const paw = vi.spyOn(h.session["ctx"].world.netGun, "paw");
      cat.items = [{ item: "netgun", paid: 6 }];
      e.use(cat, "netgun", 0, 0, start);
      h.deliver(e, "c1");
      vi.advanceTimersByTime(10);
      h.frame();
      expect(paw.mock.lastCall![0]).toBe(h.session["remotes"].get(cat.id)!.avatar);
      expect(h.cues).toContain("netShot");
    } finally {
      vi.useRealTimers();
    }
  });

  it("a mouse under a net stands still and is told so", () => {
    let n = 0;
    const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, FLAT, { role: "mouse", bots: 1, difficulty: "easy" }).state, FLAT, { botsEnabled: true, random: () => `tok${++n}`, economy: true, netGun: true });
    const me = join(e, "c1", "Me", 1, T0, { ticket: "ticket" })!;
    const push = { ...emptyInput(), forward: 1 };
    h = startSession({ input: { read: () => push, dropPresses: () => undefined, reset: () => undefined, dispose: () => undefined } as never });
    const start = T0 + ROUND.hidingMs;
    e.advance(start);
    const mouse = e.player(me)!;
    const cat = e.seeker()!;
    mouse.pos = [...cat.pos] as Vec3;
    e.out.push({ to: ["c1"], msg: { t: "correct", pos: mouse.pos, yaw: 0 } });
    h.deliver(e, "c1");
    h.frame();
    // What it looks like decides whether a net may be guessed.
    const holds = vi.spyOn(h.session["items"], "holds");
    const mask = h.session["mask"];
    h.session["mask"] = { ...mask!, prop: { slot: "book-1", turn: 0, seed: 1 } } as never;
    h.frame();
    expect(holds.mock.lastCall![3]).toBeNull();
    h.session["mask"] = mask;
    h.frame();
    expect(holds.mock.lastCall![3]).toBe(mapWithCage(FLAT, true).boxes);
    cat.items = [{ item: "netgun", paid: 6 }];
    // Straight down at a mouse at its feet.
    e.use(cat, "netgun", 0, -1.4, start + 100);
    for (let t = start + 110; t <= start + 200; t += 10) e.advance(t);
    expect(mouse.netUntil).toBeGreaterThan(start + 3000);
    h.deliver(e, "c1");
    h.frame();
    h.frame();
    expect(h.session["local"]!.frozen).toBe(true);
    expect(document.querySelector('[data-act="held"]')).not.toBeNull();
    expect(h.cues).toContain("netHit");
  });
});
