import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { ItemsPlugin } from "../../src/client/game/features";
import type { Game } from "../../src/client/game/game";
import type { ServerMsg } from "../../src/shared/protocol";

function fakeGame(now: { t: number }) {
  const scene = new THREE.Scene();
  const g = {
    parts: { scene },
    effects: { poof() {} },
    serverNow: () => now.t,
    remoteStates: () => new Map(),
    touch: { setItemVisible() {}, setButtonLabel() {} },
    role: "seeker",
    room: null,
    isPlaying: () => true,
    paused: false,
    touchMode: false,
    contextHint: "",
    showHint() {},
    send() {},
    me: { yaw: 0, pitch: 0 },
  };
  return { g: g as unknown as Game, scene };
}
const reveal = (ids: string[], until: number): ServerMsg => ({ v: 1, t: "reveal", ids, pos: ids.map((_, i) => [i, 0, 0]), until });
const welcome = { v: 1, t: "welcome", you: { id: "s", token: "" }, now: 0, room: {} as never, seed: null, objects: [], cheese: [], traps: [] } as ServerMsg;

describe("seeker item effects (review)", () => {
  it("reveal silhouettes are tracked by hider id: a second reveal replaces, not duplicates", () => {
    const now = { t: 0 };
    const { g, scene } = fakeGame(now);
    const p = new ItemsPlugin();
    p.attach(g);
    const before = scene.children.length;
    p.message(reveal(["h1", "h2"], 1000));
    p.message(reveal(["h1"], 1500));
    expect(scene.children.length - before).toBe(2);
    now.t = 1200;
    p.frame(0.016, new Set(), null);
    expect(scene.children.length - before).toBe(1); // h2 expired, h1 renewed
  });

  it("a welcome clears missed effects; a popper whose pop was missed expires on its own", () => {
    const now = { t: 0 };
    const { g, scene } = fakeGame(now);
    const p = new ItemsPlugin();
    p.attach(g);
    const before = scene.children.length;
    p.message({ v: 1, t: "itemEvent", kind: "popperThrown", id: "p1", pos: [0, 1, 0], to: [0, 0, -5], at: 0, landAt: 600 });
    p.message(reveal(["h1"], 99_999));
    expect(scene.children.length - before).toBe(2);
    p.message(welcome);
    expect(scene.children.length - before).toBe(0);
    p.message({ v: 1, t: "itemEvent", kind: "popperThrown", id: "p2", pos: [0, 1, 0], to: [0, 0, -5], at: 0, landAt: 600 });
    now.t = 10_000;
    p.frame(0.016, new Set(), null);
    expect(scene.children.length - before).toBe(0);
  });
});
