// The Babylon.js stage (rebuild-on-babylon D2): one WebGL2 engine and one scene under the HTML
// interface. Babylon is imported per module so Vite tree-shakes it.
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { UniversalCamera } from "@babylonjs/core/Cameras/universalCamera";
import type { Quality } from "./quality";


export interface Stage {
  engine: Engine;
  scene: Scene;
  camera: UniversalCamera;
  /** `scale` multiplies the level's resolution. */
  setQuality(q: Quality, scale?: number): void;
  dispose(): void;
}

/** Render resolution cap by quality, as a device pixel ratio. */
export function pixelRatioCap(q: Quality): number {
  return q === "high" ? 2 : q === "medium" ? 1.5 : 1.25;
}

export function createStage(canvas: HTMLCanvasElement, quality: Quality): Stage {
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: import.meta.env.DEV, stencil: true, disableWebGL2Support: false }, false);
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0x17 / 255, 0x13 / 255, 0x0f / 255, 1);
  // The game reads its own input (input/input.ts) and never picks with the pointer. Babylon's scene
  // input would cancel every pointerdown on the canvas, which suppresses the mouse events.
  scene.detachControl();
  scene.preventDefaultOnPointerDown = false;
  const camera = new UniversalCamera("camera", new Vector3(0, 1.2, -3), scene);
  camera.inputs.clear();
  camera.minZ = 0.03;
  camera.maxZ = 60;
  camera.fov = 1.1;
  camera.setTarget(new Vector3(0, 0.3, 0));

  const setQuality = (q: Quality, scale = 1) => engine.setHardwareScalingLevel(1 / (Math.min(window.devicePixelRatio || 1, pixelRatioCap(q)) * scale));
  setQuality(quality);
  // The canvas is measured, not the window: a page opened in a background tab gets its size without
  // a window resize (Safari drew it at 300 x 150 pixels until the window changed).
  const watch = new ResizeObserver(() => engine.resize());
  watch.observe(canvas);
  engine.runRenderLoop(() => scene.render());
  return {
    engine,
    scene,
    camera,
    setQuality,
    dispose() {
      watch.disconnect();
      engine.dispose();
    },
  };
}
