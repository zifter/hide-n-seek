// The cat's net in first person (spec player-controls): drawn in its own rendering group with the
// depth buffer cleared first, so a wall right in front never hides it, and swung by the same action
// that starts a server swing.
import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { Scene } from "@babylonjs/core/scene";
import { NET } from "../../shared/constants";
import { createNet } from "./avatar";

/** Rendering group of first-person view models. */
export const VIEW_MODEL_GROUP = 1;

export interface FirstPersonNet {
  swing(): void;
  update(dt: number): void;
  setVisible(on: boolean): void;
  dispose(): void;
}

const REST = { x: 0.35, z: -0.25 };

export function createFirstPersonNet(scene: Scene, camera: Camera): FirstPersonNet {
  scene.setRenderingAutoClearDepthStencil(VIEW_MODEL_GROUP, true, true, false);
  const net = createNet(scene, "fp-net");
  net.parent = camera;
  net.position.set(0.32, -0.75, 0.7);
  net.rotation.set(REST.x, 0, REST.z);
  net.scaling.setAll(0.8);
  for (const m of net.getChildMeshes()) {
    m.renderingGroupId = VIEW_MODEL_GROUP;
    // In the shade behind a wall the net gets no sun either.
    m.receiveShadows = true;
  }
  let t = -1;
  const total = (NET.windUpMs + NET.swingMs) / 1000;
  return {
    swing() {
      t = 0;
    },
    update(dt) {
      if (t < 0) return;
      t += dt;
      const wind = NET.windUpMs / 1000;
      // Wind-up: the net lifts back; the swing: it sweeps forward and down across the view.
      const k = t < wind ? -(t / wind) * 0.5 : -0.5 + Math.sin(((t - wind) / (total - wind)) * Math.PI) * 1.9;
      net.rotation.x = REST.x + k;
      net.rotation.z = REST.z + (t < wind ? 0 : Math.sin(((t - wind) / (total - wind)) * Math.PI) * 0.6);
      if (t >= total) {
        t = -1;
        net.rotation.set(REST.x, 0, REST.z);
      }
    },
    setVisible(on) {
      net.setEnabled(on);
    },
    dispose() {
      net.dispose(false, true);
    },
  };
}
