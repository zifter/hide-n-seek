// The drawn world of one map: lights and shadows, the map's art or placeholders, and the quality
// setting (rebuild-on-babylon 3.2, 3.3).
import type { MapDef } from "../../shared/maps/types";
import { createAmbientShade } from "./ambient-shade";
import { loadManifest } from "./assets";
import { createLighting, loadEnvironment, type Lighting } from "./lights";
import { createMapView, type MapView } from "./map-view";
import { createTextureFiltering } from "./materials";
import type { Quality } from "./quality";
import type { Stage } from "./stage";

export interface World {
  map: MapDef;
  lighting: Lighting;
  view: MapView;
  setQuality(q: Quality, scale?: number): void;
  dispose(): void;
}

export async function createWorld(stage: Stage, map: MapDef, quality: Quality): Promise<World> {
  const downloads = Promise.all([loadManifest(), loadEnvironment(stage.scene)]);
  // Computed while the downloads run, and before any material is made.
  const removeShade = createAmbientShade(stage.scene, map);
  const [manifest, environment] = await downloads;
  const lighting = createLighting(stage.scene, map, quality, environment);
  const filtering = createTextureFiltering(stage.scene, quality);
  const view = createMapView(stage.scene, map, lighting, manifest);
  return {
    map,
    lighting,
    view,
    setQuality(q, scale) {
      stage.setQuality(q, scale);
      lighting.setQuality(q);
      filtering.setQuality(q);
    },
    dispose() {
      view.dispose();
      filtering.dispose();
      lighting.dispose();
      removeShade();
    },
  };
}

/** A slow look around the living room behind the menus. */
export function backdropCamera(stage: Stage): () => void {
  const cam = stage.camera;
  const start = performance.now();
  const obs = stage.scene.onBeforeRenderObservable.add(() => {
    const t = (performance.now() - start) / 1000;
    const yaw = -2.2 + Math.sin(t * 0.05) * 0.5;
    cam.position.set(6.5, 1.1, 4.6);
    cam.rotation.set(0.22, yaw, 0);
  });
  return () => stage.scene.onBeforeRenderObservable.remove(obs);
}
