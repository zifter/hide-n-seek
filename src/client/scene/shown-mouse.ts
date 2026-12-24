// What is drawn over everything, so that it shows through walls: a mouse as one flat shape, for a popper and the cat's echo,
// and the light at the mouse holes for whoever carries cheese (holes.ts). Each piece has a strength of its own.
import { Constants } from "@babylonjs/core/Engines/constants";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import "@babylonjs/core/Meshes/instancedMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { Vec3 } from "../../shared/geom";

export const SHOWN = new Color3(1, 0.72, 0.22);

/** What the stencil says of a pixel: my own mouse is there, or a shape of a mouse was drawn there. */
const STENCIL = { mine: 1, shown: 2 } as const;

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

/** Every instance of this mesh gets a strength of its own (`setStrength`), all of them in one draw. */
export function fades(mesh: Mesh): void {
  mesh.registerInstancedBuffer("color", 4);
  mesh.instancedBuffers.color = new Color4(1, 1, 1, 1);
  mesh.hasVertexAlpha = true;
}

/** How clear an instance is, 0..1. A value of its own: a new instance shares the one of its mesh. */
export function setStrength(instance: InstancedMesh, k: number): void {
  instance.instancedBuffers.color = new Color4(1, 1, 1, k);
}

/** What `sparesMine` draws leaves out the pixels of this mesh and of its instances. */
export function mine(mesh: Mesh): void {
  const engine = mesh.getEngine();
  mesh.onBeforeBindObservable.add(() => {
    engine.setStencilBuffer(true);
    engine.setStencilFunction(Constants.ALWAYS);
    engine.setStencilFunctionReference(STENCIL.mine);
    engine.setStencilOperationPass(Constants.REPLACE);
  });
  mesh.onAfterRenderObservable.add(() => engine.setStencilBuffer(false));
}

/** Nothing of this material is drawn over my own mouse. */
export function sparesMine(m: StandardMaterial): void {
  Object.assign(m.stencil, { enabled: true, func: Constants.NOTEQUAL, funcRef: STENCIL.mine });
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
  const m = overAll(scene, "shown-mouse");
  // Each pixel once: a figure that fades stays one shape, without its head showing through its body.
  Object.assign(m.stencil, { enabled: true, func: Constants.NOTEQUAL, funcRef: STENCIL.shown, opStencilDepthPass: Constants.REPLACE });
  figure.material = m;
  figure.isPickable = false;
  figure.setEnabled(false);
  fades(figure);
  return figure;
}
