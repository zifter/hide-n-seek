// The real GameSession against the real room engine, without a browser or a network: messages the
// engine sends are delivered as they are, frames are Babylon's before-render callbacks.
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { FLAT } from "../../src/shared/maps/flat";
import type { ClientMsg, ServerMsg } from "../../src/shared/protocol";
import { loadCharacter } from "../../src/client/scene/characters";
import { GameSession, type SessionContext } from "../../src/client/game/session";
import { createCageModel } from "../../src/client/scene/cage";
import { createCheeseModels } from "../../src/client/scene/cheese";
import { createPropModels } from "../../src/client/scene/disguise";
import { createItemModels } from "../../src/client/scene/item-models";
import { createEveningView } from "../../src/client/scene/evening";
import { createHolesView } from "../../src/client/scene/holes";
import { createNetGunView } from "../../src/client/scene/net-gun";
import { createEchoView } from "../../src/client/scene/echo";
import { createPrankView } from "../../src/client/scene/pranks";
import { emptyInput } from "../../src/client/input/input";
import type { RoomEngine } from "../../src/worker/engine";

class FakeSocket extends EventTarget {
  static OPEN = 1;
  static last: FakeSocket;
  readyState = 1;
  sent: ClientMsg[] = [];
  constructor() {
    super();
    FakeSocket.last = this;
  }
  send(s: string): void {
    this.sent.push(JSON.parse(s) as ClientMsg);
  }
  close(): void {
    this.readyState = 3;
  }
}

export interface Harness {
  session: GameSession;
  scene: Scene;
  cues: string[];
  socket: FakeSocket;
  /** Delivers what the engine has for this connection. */
  deliver(e: RoomEngine, conn: string): void;
  receive(m: ServerMsg): void;
  frame(): void;
  dispose(): void;
}

export function startSession(over: Partial<SessionContext> = {}): Harness {
  const real = globalThis.WebSocket;
  (globalThis as { WebSocket: unknown }).WebSocket = FakeSocket;
  const scene = new Scene(new NullEngine());
  const camera = new FreeCamera("camera", Vector3.Zero(), scene);
  // No server to download the characters from: the plain stand-ins stay.
  for (const kind of ["mouse", "cat"] as const) void loadCharacter(scene, kind, new Uint8Array());
  const cues: string[] = [];
  const root = document.createElement("div");
  document.body.append(root);
  const nothing: object = new Proxy({}, { get: () => () => undefined });
  const ctx: SessionContext = {
    stage: { scene, camera, engine: scene.getEngine() } as unknown as SessionContext["stage"],
    world: { map: FLAT, bodies: new Set(), lighting: nothing, props: createPropModels(scene, FLAT, { assets: {} }), cheese: createCheeseModels(scene, { assets: {} }), holes: createHolesView(scene), pranks: createPrankView(() => FLAT, () => undefined, () => undefined), items: createItemModels(scene, { assets: {} }), cage: createCageModel(scene, { assets: {} }, null as never, { time: 0, on: true, light: false }), netGun: createNetGunView(scene, { assets: {} }, null as never, { time: 0, on: true, light: false }), echo: createEchoView(scene, () => undefined), evening: createEveningView(() => {}, { preload: async () => {}, setMap() {}, pull() {}, setFuse() {}, look() {}, dispose() {} }) } as unknown as SessionContext["world"],
    loadMap: () => Promise.resolve(true),
    showMap: () => true,
    root,
    input: { read: () => emptyInput(), dropPresses: () => undefined, reset: () => undefined, dispose: () => undefined } as unknown as SessionContext["input"],
    mouseLook: () => "locked",
    lockMouse: () => undefined,
    cue: (name) => void cues.push(name),
    hush: () => undefined,
    speaker: () => null,
    botsAvailable: true,
    touch: false,
    leave: () => undefined,
    joinFailed: () => undefined,
    closeResultsOverlays: () => undefined,
    overlayOpen: () => false,
    openSettings: () => undefined,
    ...over,
  };
  const session = new GameSession(ctx, "ABCD", { name: "Me", color: 1 });
  const socket = FakeSocket.last;
  const receive = (m: ServerMsg) => void socket.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(m) }));
  socket.dispatchEvent(new Event("open"));
  return {
    session,
    scene,
    cues,
    socket,
    receive,
    deliver: (e, conn) => {
      for (const o of e.out) if ("msg" in o && (o.to === "all" || o.to.includes(conn))) receive(o.msg);
      e.out = [];
    },
    frame: () => scene.onBeforeRenderObservable.notifyObservers(scene),
    dispose: () => {
      session.dispose();
      root.remove();
      (globalThis as { WebSocket: unknown }).WebSocket = real;
    },
  };
}
