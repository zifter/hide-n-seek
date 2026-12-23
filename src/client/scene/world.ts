// The drawn world of one map: lights and shadows, the map's art or placeholders, and the quality
// setting (rebuild-on-babylon 3.2, 3.3).
import type { Light } from "../../shared/lights";
import type { MapDef } from "../../shared/maps/types";
import { createAmbientShade, mapLight, NO_LIGHT, type MapLight } from "./ambient-shade";
import { createCheeseModels, type CheeseModels } from "./cheese";
import { createPropModels, type PropModels } from "./disguise";
import type { RoomFiles } from "./downloads";
import { createDust } from "./dust";
import { createEveningView, type EveningView } from "./evening";
import { createLighting, readEnvironment, type Lighting } from "./lights";
import { createMapView, type MapView } from "./map-view";
import { createTextureFiltering, refreezeMaterials } from "./materials";
import type { Motion } from "./moving";
import { LOOP_S } from "./moves";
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
  /** Dark rooms and what else an evening round has. */
  evening: EveningView;
  /** Gets the next map ready out of sight, in the light of its round; resolves when it can be shown as it should look. */
  load(map: MapDef, light?: Light): Promise<void>;
  /** Draws another map from now on, also one that is not all loaded yet. */
  show(map: MapDef, light?: Light): void;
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
  const motion: Motion = { time: 0, on: true, light: true };
  const updateMotion = () => {
    dust.setOn(level !== "low" && !calm);
    motion.on = !calm;
    motion.light = level !== "low";
  };
  updateMotion();
  const shared = new SharedMaterials(stage.scene, manifest.materials);
  const view = createMapView(stage.scene, map, lighting, manifest, shared, motion);
  const props = createPropModels(stage.scene, map, manifest, shared);
  const cheese = createCheeseModels(stage.scene, manifest);
  const evening = createEveningView();
  // After the frame's camera is placed and before anything is drawn.
  const looking = stage.scene.onBeforeActiveMeshesEvaluationObservable.add(() => {
    motion.time = (performance.now() / 1000) % LOOP_S;
    const { x, y, z } = stage.camera.position;
    view.look([x, y, z], stage.scene.getTransformMatrix().m);
    lighting.look(y);
  });
  let shown = map;
  let disposed = false;
  /** The shade of the map on screen and of the next one; the light itself once it is ready. */
  const shades = new Map<MapDef, { done: Promise<void>; light: MapLight | null }>();
  const shadeOf = (m: MapDef) => {
    for (const other of shades.keys()) if (other !== m && other !== shown) shades.delete(other);
    let s = shades.get(m);
    if (!s) {
      const made: { done: Promise<void>; light: MapLight | null } = { done: Promise.resolve(), light: null };
      made.done = mapLight(m).then((light) => void (made.light = light));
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
      updateMotion();
      const next = shadeOf(m);
      shade.setLight(next.light ?? NO_LIGHT);
      refreezeMaterials(stage.scene);
      if (next.light) return;
      void next.done.then(() => {
        if (disposed || shown !== m) return;
        shade.setLight(next.light!);
        refreezeMaterials(stage.scene);
      });
    },
    lighting,
    view,
    props,
    cheese,
    evening,
    setQuality(q, scale) {
      stage.setQuality(q, scale);
      lighting.setQuality(q);
      filtering.setQuality(q);
      level = q;
      updateMotion();
    },
    setCalm(on) {
      calm = on;
      updateMotion();
    },
    dispose() {
      disposed = true;
      stage.scene.onBeforeActiveMeshesEvaluationObservable.remove(looking);
      evening.dispose();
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
