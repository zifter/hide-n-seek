// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { makeGhost, makeMouse, makeNet, makeSeeker } from "../../src/client/art/characters";
import { Game } from "../../src/client/game/game";
import { attack } from "../../src/client/game/net";
import { DEFAULT_SETTINGS } from "../../src/client/settings";
import { SNAP_FLAG, type RoomView, type SnapPlayer } from "../../src/shared/protocol";

vi.mock("three", async (importOriginal) => ({
  ...(await importOriginal<typeof import("three")>()),
  WebGLRenderer: class {
    domElement = document.createElement("canvas");
    shadowMap = {};
    info = {};
    setPixelRatio() {}
    setSize() {}
    setAnimationLoop() {}
    dispose() {}
  },
}));

const room = (role: RoomView["self"]["role"], roundId = 1): RoomView => ({
  code: "test",
  phase: "seeking",
  roundId,
  seekerId: "cat",
  players: [],
  phaseEndsAt: null,
  hidersLeft: 1,
  hidersTotal: 2,
  seekingMs: null,
  delivered: 0,
  economy: false,
  results: null,
  ticketLive: false,
  self: {
    id: "viewer",
    role,
    prankReadyAt: 0,
    heldUntil: 0,
    swingReadyAt: 0,
    wallet: 0,
    reservations: [],
    shop: null,
    prices: { mousetrap: 0, popper: 0, spare: 0 },
  },
});
const mouse: SnapPlayer = ["mouse", 1, 0, 1, 0, 0, 0, "mug", 0, "", SNAP_FLAG.outline, "a", 7];
const ghost: SnapPlayer = ["ghost", 2, 1, 1, 0, 0, 0, "", 0, "", SNAP_FLAG.ghost];
const cat: SnapPlayer = ["cat", 0, 0, 0, 0, 0, 0, "", 0, "", 0];
let game: Game;
let now: number;
function snapshot(...players: SnapPlayer[]) {
  game.message({ v: 2, t: "snapshot", at: now, players, cheese: [] });
}
function welcome(view: RoomView) {
  game.setRoom(view);
  game.message({ v: 2, t: "welcome", room: view, now, seed: null, objects: [], cheese: [], traps: [], you: { id: "viewer", token: "" } });
}
beforeEach(() => {
  now = 1250;
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    createRadialGradient: () => ({ addColorStop() {} }),
    fillRect() {},
    measureText: () => ({ width: 1 }),
    beginPath() {},
    roundRect() {},
    fill() {},
    fillText() {},
  } as unknown as CanvasRenderingContext2D);
  game = new Game(document.body, { settings: () => DEFAULT_SETTINGS, serverNow: () => now, send() {}, pause() {} });
  vi.spyOn(game, "kit").mockReturnValue({
    mouse: makeMouse,
    ghost: makeGhost,
    seeker: (c, b, n) => makeSeeker(c, b, n ?? makeNet()),
    prop: () => new THREE.Group(),
    cheese: () => new THREE.Group(),
  });
});
afterEach(() => {
  game.destroy();
  vi.restoreAllMocks();
});

describe("recipient boundaries", () => {
  it.each(["seeker", "spectator"] as const)("drops old ghosts and outlines before the first %s snapshot", (role) => {
    game.setRoom(room("ghost"));
    snapshot(ghost, mouse);
    const spirit = game.remoteStates().get("ghost")!.avatar;
    const hider = game.remoteStates().get("mouse")!.avatar;
    hider.setDisguise("mug", 0, true);
    expect(hider.root.getObjectByName("disguiseModel")).toBeDefined();
    expect(spirit.root.parent).toBe(game.parts.scene);
    welcome(room(role, 2));
    expect(game.remoteStates().size).toBe(0);
    expect(spirit.root.parent).toBeNull();
    expect(hider.root.parent).toBeNull();
  });
  it("clears on a same-round welcome and a same-role round change without flushing ordinary room updates", () => {
    game.setRoom(room("seeker"));
    snapshot(mouse);
    game.setRoom(room("seeker"));
    expect(game.remoteStates().size).toBe(1);
    welcome(room("seeker"));
    expect(game.remoteStates().size).toBe(0);
    snapshot(mouse);
    game.setRoom(room("seeker", 2));
    expect(game.remoteStates().size).toBe(0);
  });
  it("clears detached caught bodies and poofs when switching to spectator", () => {
    game.setRoom(room("hider"));
    snapshot(mouse);
    const body = game.remoteStates().get("mouse")!.avatar.rig!.root;
    game.message({ v: 2, t: "caught", ids: ["mouse"], names: ["mouse"], remaining: 1, pos: [[0, 0, 0]], carrier: false });
    const holder = body.parent!;
    expect(holder.parent).toBe(game.parts.scene);
    expect(game.parts.scene.children.some((o) => o instanceof THREE.Points)).toBe(true);
    game.setRoom(room("spectator"));
    expect(holder.parent).toBeNull();
    expect(game.parts.scene.children.some((o) => o instanceof THREE.Points)).toBe(false);
  });
});

describe("remote swing clock", () => {
  it("samples the server start before first appearance and again after rebuilding the avatar", () => {
    game.setRoom(room("spectator"));
    game.message({ v: 2, t: "swing", seeker: "cat", startAt: 1000, resolveAt: 1150, yaw: 0 });
    for (const time of [1250, 1320]) {
      now = time;
      snapshot(cat);
      const avatar = game.remoteStates().get("cat")!.avatar;
      expect(avatar.swingStartAt).toBe(1000);
      avatar.animate(1 / 30, 0, now);
      expect(avatar.rig!.current).toBe("catch");
      expect(avatar.net!.getObjectByName("netPivot")!.rotation.y).toBeCloseTo(attack(now - 1000).angles[1]);
      snapshot();
    }
    now = 3000;
    snapshot(cat);
    expect(game.remoteStates().get("cat")!.avatar.rig!.current).toBe("idle");
  });
  it("discards a swing at the round boundary", () => {
    game.setRoom(room("spectator"));
    game.message({ v: 2, t: "swing", seeker: "cat", startAt: 1000, resolveAt: 1150, yaw: 0 });
    game.setRoom(room("spectator", 2));
    snapshot(cat);
    expect(game.remoteStates().get("cat")!.avatar.swingStartAt).toBeNull();
  });
});
