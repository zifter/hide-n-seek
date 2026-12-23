// @vitest-environment happy-dom
// Ghost pranks on the client (OpenSpec ghost-pranks): the control and its answers, and what the picture shows when.
import { readFileSync } from "node:fs";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyInput, type InputState } from "../../src/client/input/input";
import { TouchInput } from "../../src/client/input/touch";
import type { Manifest } from "../../src/client/scene/assets";
import type { Lighting } from "../../src/client/scene/lights";
import { createMapView } from "../../src/client/scene/map-view";
import { angleAt, createPrankView, dimAt, wobbled, type PrankView } from "../../src/client/scene/pranks";
import { ALL_LIT, createRoomLamps } from "../../src/client/scene/room-lamps";
import { setLang } from "../../src/client/ui/i18n";
import { PRANK, PROTOCOL_VERSION, ROUND } from "../../src/shared/constants";
import { leanAt, propSources, UPRIGHT, wobbleAt } from "../../src/shared/disguise";
import type { Vec3 } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";
import { houseNamed } from "../../src/shared/maps/house";
import type { RoomId } from "../../src/shared/maps/types";
import { prankTargets, type PrankedObject } from "../../src/shared/pranks";
import { fallWay, restAngle, toppled, type Toppled } from "../../src/shared/topple";
import { RoomEngine } from "../../src/worker/engine";
import { join, T0 } from "../engine/helpers";
import { startSession, type Harness } from "./session-harness";

const MAP = houseNamed("house:garden-flat");
const SLOT = [...propSources(MAP).keys()].find((s) => fallWay(MAP, s) !== null)!;
const AT = propSources(MAP).get(SLOT)!.placement.pos;

describe("how pranks move", () => {
  const rest = 1.4;
  it("a fall ends lying, stays, and stands up after 20 s; it never turns past its side", () => {
    let last = 0;
    for (let t = 0; t <= 400; t += 20) {
      const a = angleAt(t, rest);
      expect(a).toBeGreaterThanOrEqual(last);
      last = a;
    }
    expect(angleAt(400, rest)).toBeCloseTo(rest);
    for (let t = 400; t < PRANK.lieMs; t += 50) {
      expect(angleAt(t, rest)).toBeLessThanOrEqual(rest + 1e-9);
      if (t > 700) expect(angleAt(t, rest)).toBe(rest);
    }
    expect(angleAt(PRANK.lieMs + PRANK.riseMs / 2, rest)).toBeCloseTo(rest / 2);
    expect(angleAt(PRANK.lieMs + PRANK.riseMs, rest)).toBe(0);
    expect(angleAt(10, rest, true)).toBe(rest);
  });

  it("an object wobbles just like a mouse in disguise, for as long, and also with reduced motion", () => {
    const poses: (Toppled | null)[] = [];
    const view = createPrankView(() => MAP, (_, t) => void poses.push(t), () => undefined);
    // The start of a wobble of a mouse, and a prank at the same moment.
    const at = Array.from({ length: 20_000 }, (_, i) => T0 + i).find((t) => wobbleAt(5, t))!;
    const mouse = Array.from({ length: 60 }, (_, i) => wobbleAt(5, at + i * 10)).map((w) => (w ? leanAt(w.id, w.k) : UPRIGHT));
    for (const calm of [false, true]) {
      view.set([{ id: SLOT, how: "wobble", at }]);
      let now: Toppled | null = null;
      for (const [i, m] of mouse.entries()) {
        view.frame(at + i * 10, calm);
        now = poses.at(-1)!;
        expect(now?.angle ?? 0).toBeCloseTo(m.angle, 1);
        if (now?.angle) expect([now.axis, now.pos]).toEqual([m.axis, [0, 0, 0]]);
      }
      expect(now).toBeNull();
    }
    // Before it begins nothing moves.
    expect(wobbled(at, -1).angle).toBe(0);
  });

  it("lamps go down once, softly, and never brighter than before", () => {
    const light = Array.from({ length: 81 }, (_, i) => dimAt((i * PRANK.dimMs) / 80));
    const low = light.indexOf(Math.min(...light));
    expect(light[low]).toBeCloseTo(0.45);
    for (let i = 1; i < light.length; i++) {
      expect(Math.sign(light[i]! - light[i - 1]!)).toBe(i <= low ? -1 : 1);
      expect(Math.abs(light[i]! - light[i - 1]!)).toBeLessThan(0.03);
    }
    expect(dimAt(PRANK.dimMs / 2, true)).toBeCloseTo(0.75);
  });
});

describe("what the picture shows", () => {
  const setup = () => {
    const poses: [string, number | null][] = [];
    const rooms: Map<RoomId, number>[] = [];
    const view = createPrankView(() => MAP, (slot, t) => void poses.push([slot, t && t.angle]), (r) => void rooms.push(new Map(r)));
    return { poses, rooms, view };
  };
  it("somebody who joins late sees it lying at once, it is placed once, and it stands up in time", () => {
    const { poses, view } = setup();
    view.set([{ id: SLOT, how: "fall", at: 1000 }]);
    for (const now of [6000, 6016, 6032]) view.frame(now, false);
    expect(poses).toEqual([[SLOT, restAngle(MAP, SLOT, fallWay(MAP, SLOT)!)]]);
    view.frame(1000 + PRANK.lieMs + PRANK.riseMs, false);
    expect(poses.at(-1)).toEqual([SLOT, null]);
    const n = poses.length;
    view.frame(60_000, false);
    expect(poses).toHaveLength(n);
  });

  it("a new round puts everything back at once", () => {
    const { poses, rooms, view } = setup();
    view.set([{ id: SLOT, how: "fall", at: 1000 }, { id: "lamps:living", how: "dim", at: 1000 }, { id: "not-here", how: "fall", at: 1000 }]);
    view.frame(1800, false);
    expect([...rooms.at(-1)!]).toEqual([["living", expect.closeTo(0.45)]]);
    view.clear();
    expect(poses.at(-1)).toEqual([SLOT, null]);
    expect(rooms.at(-1)!.size).toBe(0);
  });

  it("only the light of the pranked room goes down, and it comes back whole", () => {
    const lamps = createRoomLamps(new Scene(new NullEngine()), MAP, () => undefined);
    const upload = vi.spyOn(lamps.texture, "update");
    const level = (id: RoomId) => (upload.mock.calls.at(-1)![0] as Float32Array)[MAP.rooms.findIndex((r) => r.id === id) * 4];
    lamps.update(ALL_LIT, 0.02);
    lamps.update(ALL_LIT, 0.02, new Map([["living", 0.45]]));
    expect([level("living"), level("kitchen")]).toEqual([expect.closeTo(0.45), 1]);
    lamps.update(ALL_LIT, 0.02, new Map());
    expect(level("living")).toBe(1);
    const n = upload.mock.calls.length;
    lamps.update(ALL_LIT, 0.02, new Map());
    expect(upload.mock.calls.length).toBe(n);
  });

  it("the object itself moves by its placement and comes back exactly, also when its model loads later", async () => {
    const all = (JSON.parse(readFileSync("public/assets/manifest.json", "utf8")) as Manifest).assets;
    const source = [...propSources(FLAT).values()].find((s) => all[s.placement.asset] && fallWay(FLAT, s.placement.slot) !== null)!;
    const slot = source.placement.slot;
    const only = { ...FLAT, boxes: FLAT.boxes.filter((b) => b.slot === slot), placements: [{ ...source.placement, rooms: ["living" as const] }] };
    vi.stubGlobal("fetch", async (url: string) => new Response(new Uint8Array(readFileSync(`public${url}`))));
    const scene = new Scene(new NullEngine());
    const light = { direction: new Vector3(-0.35, -1, 0.45) };
    const view = createMapView(scene, only, { key: light, sun: light, addCaster() {}, removeCaster() {} } as unknown as Lighting, { assets: { [source.placement.asset]: all[source.placement.asset]! } });
    const way = fallWay(FLAT, slot)!;
    const lying: Toppled = toppled(FLAT, slot, way, restAngle(FLAT, slot, way));
    view.pose(slot, lying);
    await vi.waitFor(() => expect(view.settled).toBe(true), 5000);
    const node = scene.transformNodes.find((n) => n.name === `slot-${slot}`)!;
    const box = () => {
      const { min, max } = node.getHierarchyBoundingVectors();
      return [min, max].map((v) => v.asArray().map((x) => Math.round(x * 1000) / 1000));
    };
    const down = box();
    view.pose(slot, null);
    const up = box();
    const [x, y, z] = source.placement.pos;
    // It lies on what it stood on, and is lower than it was high, or no higher than it was wide.
    expect(down[0]![1]).toBeCloseTo(y, 1);
    expect(down).not.toEqual(up);
    expect(up[0]![0]).toBeLessThan(x);
    expect(up[1]![2]).toBeGreaterThan(z);
    view.pose(slot, lying);
    expect(box()).toEqual(down);
    // Only the end of it that lies farthest from where it stood is on screen: it is drawn.
    const beyond = [0, 2].flatMap((i) => [{ i, by: down[1]![i]! - up[1]![i]!, at: down[1]![i]! - 0.01 }, { i, by: up[0]![i]! - down[0]![i]!, at: down[0]![i]! + 0.01 }]).sort((a, b) => b.by - a.by)[0]!;
    expect(beyond.by).toBeGreaterThan(0.03);
    const end = [0, 1, 2].map((i) => (i === beyond.i ? beyond.at : (down[0]![i]! + down[1]![i]!) / 2));
    const eye = new Vector3(...(end.map((v, i) => v + (i === 1 ? 0.2 : i === beyond.i ? 0 : 1)) as Vec3));
    const look = () => view.look([eye.x, eye.y, eye.z], Matrix.LookAtLH(eye, new Vector3(...(end as Vec3)), Vector3.Up()).multiply(Matrix.PerspectiveFovLH(0.02, 1, 0.03, 60)).m);
    look();
    expect(node.isEnabled()).toBe(true);
    view.pose(slot, null);
    look();
    expect(node.isEnabled()).toBe(false);
    view.pose(slot, lying);
    view.pose(slot, null);
    expect(box()).toEqual(up);
    view.dispose();
    vi.unstubAllGlobals();
  });
});

describe("a ghost's control", () => {
  let h: Harness | null = null;
  beforeEach(() => {
    setLang("en", null);
    vi.useFakeTimers({ now: T0, toFake: ["Date", "performance", "setTimeout", "clearTimeout"] });
  });
  afterEach(() => {
    h?.dispose();
    h = null;
    vi.useRealTimers();
  });

  /** Me as a ghost beside an object that can fall, with a cat and a mouse in play. */
  function haunting() {
    let n = 0;
    const e = new RoomEngine(RoomEngine.create("ABCD", "ticket", T0, MAP, null).state, MAP, { botsEnabled: true, random: () => `tok${++n}`, light: () => "day", pranks: true, economy: true });
    const cat = join(e, "c9", "Cat", 5, T0, { ticket: "ticket" })!;
    const me = join(e, "c1", "Me", 1)!;
    join(e, "c2", "Friend", 2);
    const input: InputState = emptyInput();
    const told: PrankView = { set: vi.fn(), frame: vi.fn(), clear: vi.fn() };
    h = startSession({ input: { read: () => ({ ...input }), dropPresses: () => undefined, reset: () => undefined, dispose: () => undefined } });
    const world = h.session["ctx"].world as unknown as { map: typeof MAP; pranks: PrankView };
    world.map = MAP;
    world.pranks = told;
    e.message(cat, { t: "settings", seekerMode: "host" }, T0);
    e.start(T0);
    const start = T0 + ROUND.hidingMs;
    vi.setSystemTime(start);
    e.advance(start);
    const ghost = e.player(me)!;
    ghost.role = "ghost";
    ghost.caughtAt = 0;
    ghost.pos = [...AT] as Vec3;
    e.out = [];
    // The page comes (back) to the round as a ghost.
    e.join("c1", { t: "join", v: PROTOCOL_VERSION, name: "Me", color: 1, token: ghost.token } as never, start);
    h.deliver(e, "c1");
    let now = start;
    const frame = (ms = 0) => {
      vi.setSystemTime((now += ms));
      e.advance(now);
      const from = h!.socket.sent.length;
      h!.frame();
      for (const m of h!.socket.sent.slice(from)) e.message(me, m, now);
      h!.deliver(e, "c1");
    };
    const asked = () => h!.socket.sent.filter((m) => m.t === "prank").length;
    const tile = () => document.querySelector<HTMLElement>('.act[data-act="prank"]')!;
    const prompt = () => document.querySelector(".hud-prompt")!.textContent;
    const press = (ms = 0) => {
      input.action = true;
      frame(ms);
      input.action = false;
      frame();
    };
    return { e, ghost, input, told, frame, asked, tile, prompt, press };
  }

  it("asks once, shows the rest as a ring, and says why it does nothing", () => {
    const { e, ghost, told, frame, asked, tile, prompt, press } = haunting();
    frame();
    frame(200);
    expect(document.querySelector(".hud-feed")!.textContent).toContain("You’re a ghost");
    expect(prompt()).toContain("Prank something here");
    expect(document.querySelector(".hud-hint, .hud-keys, .hud")!.textContent).toContain("prank");
    press();
    expect(asked()).toBe(1);
    expect(e.state.pranks!.objects).toHaveLength(1);
    expect(vi.mocked(told.set).mock.calls.at(-1)![0]).toEqual(e.state.pranks!.objects);
    frame();
    expect(tile().textContent).toMatch(/10.*Prank$/);
    expect(tile().dataset.ring).toBe("100");
    press(4000);
    expect(asked()).toBe(1);
    expect(prompt()).toContain("Next prank in 6 s");
    expect(tile().dataset.ring).toBe("60");
    // Away from everything.
    frame(PRANK.ghostMs);
    const bare = MAP.waypoints.map((w) => w.pos).find((p) => prankTargets(MAP).every((t) => t.kind === "lamps" || Math.hypot(...t.at[0]!.map((v, i) => v - p[i]!)) > PRANK.range + 0.3))!;
    ghost.pos = [...bare] as Vec3;
    h!.receive({ t: "correct", pos: bare, yaw: 0 });
    press(200);
    expect(asked()).toBe(1);
    expect(prompt()).toContain("Nothing to knock over here");
  });

  it("a reload brings the time and the objects back, and a round without them has none", () => {
    const { e, ghost, told, frame, tile, press } = haunting();
    frame();
    press();
    const objects: PrankedObject[] = [{ id: SLOT, how: "fall", at: e.state.pranks!.objects[0]!.at }];
    e.state.pranks!.objects = objects;
    e.join("c1", { t: "join", v: PROTOCOL_VERSION, name: "Me", color: 1, token: ghost.token } as never, e.state.pranks!.last! + 3000);
    h!.deliver(e, "c1");
    const sets = vi.mocked(told.set).mock.calls;
    expect(sets.at(-2)![0]).toEqual([]);
    expect(sets.at(-1)![0]).toEqual(objects);
    frame();
    frame();
    expect(tile().textContent).toMatch(/7.*Prank$/);
  });

  it("an armed trap is something to prank too, once a round, also after a reload", () => {
    const { e, ghost, frame, asked, prompt, press } = haunting();
    const bare = MAP.waypoints.map((w) => w.pos).find((p) => prankTargets(MAP).every((t) => t.kind === "lamps" || Math.hypot(...t.at[0]!.map((v, i) => v - p[i]!)) > PRANK.range + 0.3))!;
    const lay = (id: string) => e.state.items!.traps.push({ id, pos: [...bare] as Vec3, yaw: 0 });
    ghost.pos = [...bare] as Vec3;
    h!.receive({ t: "correct", pos: bare, yaw: 0 });
    frame(200);
    expect(prompt()).not.toContain("Prank something here");
    lay("t1");
    frame(200);
    frame(200);
    expect(prompt()).toContain("Prank something here");
    press();
    expect([asked(), e.state.items!.traps.length]).toEqual([1, 0]);
    lay("t2");
    frame(PRANK.ghostMs + 200);
    press(200);
    expect(asked()).toBe(1);
    expect(prompt()).toContain("Nothing to knock over here");
    e.join("c1", { t: "join", v: PROTOCOL_VERSION, name: "Me", color: 1, token: ghost.token } as never, Date.now());
    h!.deliver(e, "c1");
    frame(200);
    press(200);
    expect([asked(), e.state.items!.traps.length]).toEqual([1, 1]);
  });

  it("a mouse and the cat have no such control", () => {
    const { ghost, frame, asked, press } = haunting();
    ghost.role = "hider";
    h!.receive({ t: "room", now: T0 + ROUND.hidingMs, room: { ...h!.session.room!, players: h!.session.room!.players.map((p) => (p.role === "ghost" ? { ...p, role: "hider" as const } : p)) } });
    frame();
    press();
    expect(document.querySelector('.act[data-act="prank"]')).toBeNull();
    expect(asked()).toBe(0);
  });

  it("on a phone the button pranks, fills up again and says its seconds", () => {
    const root = document.createElement("div");
    document.body.append(root);
    const t = new TouchInput(root);
    t.setRole("hider", true, true);
    const b = t.el.querySelector<HTMLButtonElement>(".tbtn-prank")!;
    expect(b.hidden).toBe(true);
    t.setRole("ghost", true, true);
    expect(b.hidden).toBe(false);
    b.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
    expect([t.read().action, t.read().action]).toEqual([true, false]);
    t.setPrank({ ready: false, ring: 0.6, left: 6 });
    expect(b.classList.contains("disabled")).toBe(true);
    expect(b.style.getPropertyValue("--progress")).toBe("0.40");
    expect(b.textContent).toBe("Prank 6");
    t.setPrank({ ready: true, ring: 0, left: 0 });
    expect([b.textContent, b.classList.contains("disabled")]).toEqual(["Prank", false]);
    t.dispose();
    root.remove();
  });
});
