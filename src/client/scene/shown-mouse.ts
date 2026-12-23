// A mouse as one flat shape that is drawn over everything: what a popper and the cat's echo show through walls.
import { Constants } from "@babylonjs/core/Engines/constants";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { Vec3 } from "../../shared/geom";

export const SHOWN = new Color3(1, 0.72, 0.22);

/** Flat colour that shows through walls. */
export function overAll(scene: Scene, name: string, color: Color3 = SHOWN): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.disableLighting = true;
  m.emissiveColor = color;
  m.depthFunction = Constants.ALWAYS;
  m.disableDepthWrite = true;
  // Among the see-through things: those are drawn after the walls.
  m.alpha = 0.99;
  return m;
}

/** The shape to make instances of; not drawn itself. */
export function shownMouse(scene: Scene): Mesh {
  const ball = (d: Vec3, at: Vec3) => {
    const m = CreateSphere("shown", { diameterX: d[0], diameterY: d[1], diameterZ: d[2], segments: 10 }, scene);
    m.position.set(...at);
    return m;
  };
  const figure = Mesh.MergeMeshes([ball([0.25, 0.28, 0.3], [0, 0.14, -0.02]), ball([0.2, 0.18, 0.21], [0, 0.31, 0.05]), ball([0.17, 0.18, 0.05], [0.12, 0.42, 0.03]), ball([0.17, 0.18, 0.05], [-0.12, 0.42, 0.03])], true)!;
  figure.name = "shown-mouse";
  figure.material = overAll(scene, "shown-mouse");
  figure.isPickable = false;
  figure.setEnabled(false);
  return figure;
}
