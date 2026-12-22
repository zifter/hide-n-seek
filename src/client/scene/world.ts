// The drawn world of one map: lights and shadows, the map's art or placeholders, and the quality
// setting (rebuild-on-babylon 3.2, 3.3).
import type { MapDef } from "../../shared/maps/types";
import { createAmbientShade } from "./ambient-shade";
import { loadManifest } from "./assets";
import { createPropModels, type PropModels } from "./disguise";
import { createDust } from "./dust";
import { createLighting, loadEnvironment, type Lighting } from "./lights";
import { createMapView, type MapView } from "./map-view";
import { createTextureFiltering } from "./materials";
import type { Quality } from "./quality";
import type { Stage } from "./stage";

export interface World {
  map: MapDef;
  lighting: Lighting;
  view: MapView;
  /** The objects a mouse can turn into. */
  props: PropModels;
  setQuality(q: Quality, scale?: number): void;
  /** No moving decoration, for players who reduce motion. */
  setCalm(on: boolean): void;
  dispose(): void;
}

export async function createWorld(stage: Stage, map: MapDef, quality: Quality): Promise<World> {
  // First of all, so that it does not queue behind the models. If it fails, Babylon asks again itself.
  const code = import("./scene-code").then(
    () => {},
    (e: unknown) => console.warn("scene code not loaded ahead", e),
  );
  const downloads = Promise.all([loadManifest(), loadEnvironment(stage.scene)]);
  // Computed while the downloads run, and before any material is made.
  const removeShade = createAmbientShade(stage.scene, map);
  const [manifest, environment] = await downloads;
  const lighting = createLighting(stage.scene, map, quality, environment);
  const filtering = createTextureFiltering(stage.scene, quality);
  const { x, y, z } = lighting.sun.direction;
  const dust = createDust(stage.scene, map, [x, y, z]);
  let level = quality;
  let calm = false;
  const updateDust = () => dust.setOn(level !== "low" && !calm);
  updateDust();
  const view = createMapView(stage.scene, map, lighting, manifest, code);
  const props = createPropModels(stage.scene, map, manifest);
  return {
    map,
    lighting,
    view,
    props,
    setQuality(q, scale) {
      stage.setQuality(q, scale);
      lighting.setQuality(q);
      filtering.setQuality(q);
      level = q;
      updateDust();
    },
    setCalm(on) {
      calm = on;
      updateDust();
    },
    dispose() {
      props.dispose();
      view.dispose();
      dust.dispose();
      filtering.dispose();
      lighting.dispose();
      removeShade();
    },
  };
}

/** A slow look around the living room behind the menus; it waits at its first moment while `still`. */
export function backdropCamera(stage: Stage, still: () => boolean = () => false): () => void {
  const cam = stage.camera;
  let start = performance.now();
  const obs = stage.scene.onBeforeRenderObservable.add(() => {
    if (still()) start = performance.now();
    const t = (performance.now() - start) / 1000;
    const yaw = -2.2 + Math.sin(t * 0.05) * 0.5;
    cam.position.set(6.5, 1.1, 4.6);
    cam.rotation.set(0.22, yaw, 0);
  });
  return () => stage.scene.onBeforeRenderObservable.remove(obs);
}
