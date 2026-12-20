// Development walkabout (rebuild-on-babylon 3.2-3.5 checks): `?walk=mouse|cat|ghost` drops the local
// player into the flat with the role camera, a few standing characters for shadows, and the debug
// overlay with the collision boxes toggle. No server involved.
import { PALETTE } from "../../shared/constants";
import type { Vec3 } from "../../shared/geom";
import { createAvatar, createNet, type Avatar } from "../scene/avatar";
import { placeCamera } from "../scene/camera";
import type { Stage } from "../scene/stage";
import type { World } from "../scene/world";
import { DesktopInput } from "../input/input";
import { LocalPlayer, type LocalRole } from "./local-player";

export function startWalkabout(stage: Stage, world: World, role: LocalRole): () => void {
  const map = world.map;
  const spawn: Vec3 = role === "cat" ? map.catSpawn.pos : role === "ghost" ? [7, 1.5, 3] : map.mouseSpawns[0]!;
  const player = new LocalPlayer(role, spawn, role === "cat" ? map.catSpawn.yaw : 0);
  const input = new DesktopInput(stage.engine.getRenderingCanvas()!);
  const me: Avatar | null = role === "ghost" ? null : createAvatar(stage.scene, role, PALETTE[0], world.lighting, "me");
  if (role === "cat") me?.setVisible(false);
  // The cat sees its net in first person.
  const fpNet = role === "cat" ? createNet(stage.scene, "fp-net") : null;
  if (fpNet) {
    fpNet.parent = stage.camera;
    fpNet.position.set(0.32, -0.75, 0.7);
    fpNet.rotation.set(0.35, 0, -0.25);
    fpNet.scaling.setAll(0.8);
  }
  const extras: Avatar[] = [
    createAvatar(stage.scene, "cat", PALETTE[3], world.lighting, "npc-cat"),
    createAvatar(stage.scene, "mouse", PALETTE[1], world.lighting, "npc-mouse-1"),
    createAvatar(stage.scene, "mouse", PALETTE[2], world.lighting, "npc-mouse-2"),
  ];
  extras[0]!.setPose([5.2, 0, 2.6], 2.4, 0, false);
  extras[1]!.setPose([10.3, 0.77, 2.5], 1, 0, false);
  extras[2]!.setPose([3.2, 0, 1.9], -0.5, 0, false);

  if (import.meta.env.DEV) (window as unknown as { __walk: LocalPlayer }).__walk = player;
  const obs = stage.scene.onBeforeRenderObservable.add(() => {
    const dt = stage.engine.getDeltaTime() / 1000;
    const s = input.read();
    player.update(dt, s, map);
    if (s.action) me?.swing();
    const p = player.drawPos();
    me?.setPose(p, player.yaw, player.speed, !player.body.onGround);
    placeCamera(stage.camera, role, p, player.yaw, player.pitch, map.boxes);
  });
  return () => {
    stage.scene.onBeforeRenderObservable.remove(obs);
    input.dispose();
    me?.dispose();
    fpNet?.dispose(false, true);
    for (const a of extras) a.dispose();
  };
}
