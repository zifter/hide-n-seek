// The drawn world of one map: lights and shadows, the map's art or placeholders, and the quality
// setting (rebuild-on-babylon 3.2, 3.3).
import type { MapDef } from "../../shared/maps/types";
import { createAmbientShade, NO_SHADE, shadeGrid } from "./ambient-shade";
import { createCheeseModels, type CheeseModels } from "./cheese";
import { createPropModels, type PropModels } from "./disguise";
import type { RoomFiles } from "./downloads";
import { createDust } from "./dust";
import { createLighting, readEnvironment, type Lighting } from "./lights";
import { createMapView, type MapView } from "./map-view";
import { createTextureFiltering, refreezeMaterials } from "./materials";
import type { OcclusionGrid } from "./occlusion";
import type { Quality } from "./quality";
import { SharedMaterials } from "./shared-materials";
import type { Stage } from "./stage";

export interface World {
  /** The map on screen. */
  readonly map: MapDef;
  lighting: Lighting;
  view: MapView;
  /** The objects a mouse can turn into. */
  props: PropModels;
  cheese: CheeseModels;
  /** Gets the next map ready out of sight; resolves when it can be shown as it should look. */
  load(map: MapDef): Promise<void>;
  /** Draws another map from now on, also one that is not all loaded yet. */
  show(map: MapDef): void;
  setQuality(q: Quality, scale?: number): void;
  /** No moving decoration, for players who reduce motion. */
  setCalm(on: boolean): void;
  dispose(): void;
}

export async function createWorld(stage: Stage, map: MapDef, quality: Quality, files: RoomFiles): Promise<World> {
  const downloads = Promise.all([files.manifest, files.environment.then((file) => readEnvironment(stage.scene, file))]);
  // Computed while the downloads run, and before any material is made.
  const shade = createAmbientShade(stage.scene, map);
  const [manifest, environment] = await downloads;
  const lighting = createLighting(stage.scene, map, quality, environment);
  const filtering = createTextureFiltering(stage.scene, quality);
  const { x, y, z } = lighting.sun.direction;
  let dust = createDust(stage.scene, map, [x, y, z]);
  let level = quality;
  let calm = false;
  const updateDust = () => dust.setOn(level !== "low" && !calm);
  updateDust();
  const shared = new SharedMaterials(stage.scene, manifest.materials);
  const view = createMapView(stage.scene, map, lighting, manifest, shared);
  const props = createPropModels(stage.scene, map, manifest, shared);
  const cheese = createCheeseModels(stage.scene, manifest);
  // After the frame's camera is placed and before anything is drawn.
  const looking = stage.scene.onBeforeActiveMeshesEvaluationObservable.add(() => {
    const { x, y, z } = stage.camera.position;
    view.look([x, y, z], stage.scene.getTransformMatrix().m);
  });
  let shown = map;
  let disposed = false;
  /** The shade of the map on screen and of the next one; the grid itself once it is ready. */
  const shades = new Map<MapDef, { done: Promise<void>; grid: OcclusionGrid | null }>();
  const shadeOf = (m: MapDef) => {
    for (const other of shades.keys()) if (other !== m && other !== shown) shades.delete(other);
    let s = shades.get(m);
    if (!s) {
      const made: { done: Promise<void>; grid: OcclusionGrid | null } = { done: Promise.resolve(), grid: null };
      made.done = shadeGrid(m).then((grid) => void (made.grid = grid));
      shades.set(m, (s = made));
    }
    return s;
  };
  return {
    get map() {
      return shown;
    },
    async load(m) {
      await Promise.all([view.load(m), props.preload(m), cheese.preload(), m === shown ? null : shadeOf(m).done]);
    },
    show(m) {
      if (m === shown) return;
      shown = m;
      view.show(m);
      props.setMap(m);
      lighting.setMap(m);
      dust.dispose();
      dust = createDust(stage.scene, m, [x, y, z]);
      updateDust();
      const next = shadeOf(m);
      shade.setGrid(next.grid ?? NO_SHADE);
      refreezeMaterials(stage.scene);
      if (next.grid) return;
      void next.done.then(() => {
        if (disposed || shown !== m) return;
        shade.setGrid(next.grid!);
        refreezeMaterials(stage.scene);
      });
    },
    lighting,
    view,
    props,
    cheese,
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
      disposed = true;
      stage.scene.onBeforeActiveMeshesEvaluationObservable.remove(looking);
      props.dispose();
      view.dispose();
      dust.dispose();
      filtering.dispose();
      lighting.dispose();
      shade.dispose();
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
