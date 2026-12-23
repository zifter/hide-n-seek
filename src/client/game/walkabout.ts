// Development walkabout (rebuild-on-babylon 3.2-3.5 checks): `?walk=mouse|cat|ghost` drops the local
// player into the flat with the role camera, a few standing characters for shadows, and the debug
// overlay with the collision boxes toggle. No server involved.
import { PALETTE } from "../../shared/constants";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Vec3 } from "../../shared/geom";
import type { RoomId } from "../../shared/maps/types";
import { createAvatar, type Avatar } from "../scene/avatar";
import { createFirstPersonNet } from "../scene/fp-net";
import { CameraRig } from "../scene/camera";
import type { Stage } from "../scene/stage";
import type { World } from "../scene/world";
import { DesktopInput } from "../input/input";
import { LocalPlayer, type LocalRole } from "./local-player";

export function startWalkabout(stage: Stage, world: World, role: LocalRole): () => void {
  const map = world.map;
  const spawn: Vec3 = role === "cat" ? map.catSpawn.pos : role === "ghost" ? [7, 1.5, 3] : map.mouseSpawns[0]!;
  const player = new LocalPlayer(role, spawn, role === "cat" ? map.catSpawn.yaw : 0);
  const rig = new CameraRig();
  const input = new DesktopInput(stage.engine.getRenderingCanvas()!);
  const me: Avatar | null = role === "ghost" ? null : createAvatar(stage.scene, role, PALETTE[0], world.lighting, "me");
  if (role === "cat") me?.setVisible(false);
  // The cat sees its net in first person.
  const fpNet = role === "cat" ? createFirstPersonNet(stage.scene, stage.camera) : null;
  const extras: Avatar[] = [
    createAvatar(stage.scene, "cat", PALETTE[3], world.lighting, "npc-cat"),
    createAvatar(stage.scene, "mouse", PALETTE[1], world.lighting, "npc-mouse-1"),
    createAvatar(stage.scene, "mouse", PALETTE[2], world.lighting, "npc-mouse-2"),
  ];
  extras[0]!.setPose([5.2, 0, 2.6], 2.4, 0, false);
  extras[1]!.setPose([10.3, 0.77, 2.5], 1, 0, false);
  extras[2]!.setPose([3.2, 0, 1.9], -0.5, 0, false);

  // `&evening` for an evening round, `&dark=kitchen,hall` (or `all`) for rooms without light.
  const asked = new URLSearchParams(location.search);
  const evening = asked.has("evening") || asked.has("dark");
  const off = asked.get("dark") ?? "";
  const dark = new Set<RoomId>(map.rooms.map((r) => r.id).filter((id) => off === "all" || off.split(",").includes(id)));
  if (evening) void world.load(map, "evening").then(() => world.show(map, "evening"));

  if (evening) {
    fpNet?.setLantern(true);
    extras[0]!.setLantern(true);
  }
  if (import.meta.env.DEV) Object.assign(window, { __walk: player, __net: fpNet, __camera: stage.camera, __dark: dark, __cat: extras[0] });
  const obs = stage.scene.onBeforeRenderObservable.add(() => {
    const dt = stage.engine.getDeltaTime() / 1000;
    const s = input.read();
    player.update(dt, s, map);
    if (s.action) {
      me?.swing();
      fpNet?.swing();
    }
    fpNet?.update(dt);
    const p = player.drawPos();
    me?.setPose(p, player.yaw, player.speed, !player.body.onGround);
    rig.update(stage.camera, role, { feet: p, yaw: player.yaw, pitch: player.pitch, stepped: player.stepped, landed: player.landed }, map.boxes, dt);
    if (role === "mouse") me?.setVisible(rig.showsBody);
    if (evening) {
      const { x, y, z } = role === "cat" ? new Vector3(...p) : extras[0]!.root.position;
      const yaw = role === "cat" ? player.yaw : extras[0]!.root.rotation.y;
      world.setDark({
        rooms: dark,
        viewer: role === "ghost" ? null : { role, pos: [p[0], p[1] + 0.3, p[2]], sight: role === "cat" ? 3.5 : 7 },
        lantern: { pos: [x + Math.sin(yaw) * 0.45, y + 0.75, z + Math.cos(yaw) * 0.45], reach: 4.5 },
      });
    }
  });
  return () => {
    stage.scene.onBeforeRenderObservable.remove(obs);
    input.dispose();
    me?.dispose();
    fpNet?.dispose();
    for (const a of extras) a.dispose();
  };
}
