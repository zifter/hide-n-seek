// What a player sees when a round begins: a mouse itself and the room before it, the cat the room.
import { describe, expect, it } from "vitest";
import type { UniversalCamera } from "@babylonjs/core/Cameras/universalCamera";
import { LocalPlayer } from "../../src/client/game/local-player";
import { CAT_EYE, CameraRig, MOUSE_CAM, roomBehind, viewDir } from "../../src/client/scene/camera";
import { BODY } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { firstHitFraction } from "../../src/shared/los";
import { FLAT } from "../../src/shared/maps/flat";
import { houseOf } from "../../src/shared/maps/house";
import { HOUSE_VARIANTS } from "../../src/shared/maps/house-variants";
import type { MapDef, Start } from "../../src/shared/maps/types";

const MAPS: [string, MapDef][] = [["flat", FLAT], ...HOUSE_VARIANTS.map((v): [string, MapDef] => [v.id, houseOf(v)])];

/** The shortest of three level looks from the eye, straight ahead and a little to both sides, m. */
const openAhead = (map: MapDef, eye: Vec3, yaw: number): number =>
  Math.min(...[-0.2, 0, 0.2].map((turn) => 12 * firstHitFraction(eye, eye.map((v, i) => v + viewDir(yaw + turn, 0)[i]! * 12) as Vec3, map.boxes)));

/** The first picture of a mouse that starts there. */
function first(map: MapDef, start: Start) {
  const eye: Vec3 = [0, 0, 0];
  const camera = { position: { set: (x: number, y: number, z: number) => void eye.splice(0, 3, x, y, z) }, rotation: { set: () => undefined } } as unknown as UniversalCamera;
  const me = new LocalPlayer("mouse", start.pos, start.yaw);
  const rig = new CameraRig();
  rig.update(camera, "mouse", { feet: me.body.pos, yaw: me.yaw, pitch: me.pitch }, map.boxes, 1 / 60);
  const [x, y, z] = start.pos;
  // From the feet to the ears: low steps between the camera and the mouse hide it too.
  const hidden = [0.1, 0.35, 0.6, 0.85].filter((k) => firstHitFraction(eye, [x, y + BODY.mouse.height * k, z], map.boxes) < 1);
  return { drawn: rig.showsBody, hidden, behind: roomBehind([x, y + MOUSE_CAM.pivot, z], me.yaw, me.pitch, map.boxes), ahead: openAhead(map, eye, me.yaw) };
}

describe.each(MAPS)("the first view of a round in %s", (_name, map) => {
  it("shows every mouse itself, from its usual distance, and an open room before it", () => {
    for (const start of map.mouseSpawns) {
      const v = first(map, start);
      const where = `${start.pos} ${JSON.stringify(v)}`;
      expect(v.drawn, where).toBe(true);
      expect(v.hidden, where).toEqual([]);
      // Less, and the camera comes nearer and looks down on it.
      expect(v.behind, where).toBeGreaterThan(1.15);
      expect(v.ahead, where).toBeGreaterThan(3);
    }
  });

  it("shows the cat an open room", () => {
    const { pos, yaw } = map.catSpawn;
    expect(openAhead(map, [pos[0], pos[1] + CAT_EYE, pos[2]], yaw)).toBeGreaterThan(2.5);
  });
});
