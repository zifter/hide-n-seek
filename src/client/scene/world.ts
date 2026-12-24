// The drawn world of one map: lights and shadows, the map's art or placeholders, and the quality
// setting (rebuild-on-babylon 3.2, 3.3).
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Light } from "../../shared/lights";
import type { MapDef, RoomId } from "../../shared/maps/types";
import { type AmbientShade, createAmbientShade, mapLight, NO_LIGHT, type MapLight } from "./ambient-shade";
import { createCageModel, type CageModel } from "./cage";
import { createCheeseModels, type CheeseModels } from "./cheese";
import { createPropModels, type PropModels } from "./disguise";
import { createItemModels, type ItemModels } from "./item-models";
import { createNetGunView, type NetGunView } from "./net-gun";
import type { RoomFiles } from "./downloads";
import { createDust } from "./dust";
import { createEchoView, type EchoView } from "./echo";
import { createEveningView, type EveningView } from "./evening";
import { createHolesView, type HolesView } from "./holes";
import { lampMesh } from "./lamp-mesh";
import { createLighting, readEnvironment, type Lighting } from "./lights";
import { createMapView, type MapView } from "./map-view";
import { createTextureFiltering, refreezeMaterials } from "./materials";
import type { Motion } from "./moving";
import { LOOP_S } from "./moves";
import { createPrankView, type PrankView } from "./pranks";
import type { Quality } from "./quality";
import { setCharacterQuality } from "./characters";
import { ALL_LIT, createRoomLamps, type Darkness } from "./room-lamps";
import type { Avatar } from "./avatar";
import { SharedMaterials } from "./shared-materials";
import type { Stage } from "./stage";
import { createSwitches } from "./switches";

/** So far beside a character its shadow can fall into the next room, m. */
const SHADOW_REACH = 1.2;
const TALLEST = 1.4;

export interface World {
  /** The map on screen. */
  readonly map: MapDef;
  lighting: Lighting;
  view: MapView;
  /** The objects a mouse can turn into. */
  props: PropModels;
  cheese: CheeseModels;
  /** The light at the mouse holes, for whoever carries cheese. */
  holes: HolesView;
  /** Mousetraps and poppers; their models are only fetched for a room with coins. */
  items: ItemModels;
  /** The cage for caught mice. */
  cage: CageModel;
  /** The characters of the others: they are drawn only where they can be on the screen. */
  readonly bodies: Set<Pick<Avatar, "root" | "setSeen">>;
  /** The cat's net gun and its nets. */
  netGun: NetGunView;
  /** Dark rooms and what else an evening round has. */
  evening: EveningView;
  /** What ghosts have pranked. */
  pranks: PrankView;
  /** The cat's echo. */
  echo: EchoView;
  /** Gets the next map ready out of sight, in the light of its round; resolves when it can be shown as it should look. */
  load(map: MapDef, light?: Light): Promise<void>;
  /** Draws another map from now on, also one that is not all loaded yet. */
  show(map: MapDef, light?: Light): void;
  /** Which rooms of an evening are dark, and for whose eyes. */
  setDark(dark: Darkness): void;
  setQuality(q: Quality, scale?: number): void;
  /** No moving decoration, for players who reduce motion. */
  setCalm(on: boolean): void;
  dispose(): void;
}

export async function createWorld(stage: Stage, map: MapDef, quality: Quality, files: RoomFiles): Promise<World> {
  const downloads = Promise.all([files.manifest, files.environment.then((file) => readEnvironment(stage.scene, file))]);
  // Computed while the downloads run, and before any material is made.
  const lamps = createRoomLamps(stage.scene, map, (colors, lantern) => shade.setGuests(colors, lantern));
  const shade: AmbientShade = createAmbientShade(stage.scene, map, lamps.texture);
  const [manifest, environment] = await downloads;
  const lighting = createLighting(stage.scene, map, quality, environment);
  const filtering = createTextureFiltering(stage.scene, quality);
  setCharacterQuality(stage.scene, quality);
  const { x, y, z } = lighting.sun.direction;
  let dust = createDust(stage.scene, map, [x, y, z]);
  let level = quality;
  let calm = false;
  let late = false;
  let dark = ALL_LIT;
  let glass: Mesh | null = null;
  let down: ReadonlyMap<RoomId, number> = new Map();
  const motion: Motion = { time: 0, on: true, light: true };
  const updateMotion = () => {
    dust.setOn(level !== "low" && !calm && !late);
    motion.evening = late;
    motion.on = !calm;
    motion.light = level !== "low";
  };
  updateMotion();
  const shared = new SharedMaterials(stage.scene, manifest.materials);
  const view = createMapView(stage.scene, map, lighting, manifest, shared, motion);
  const props = createPropModels(stage.scene, map, manifest, shared);
  const cheese = createCheeseModels(stage.scene, manifest, shared, motion);
  const holes = createHolesView(stage.scene);
  const items = createItemModels(stage.scene, manifest, shared, motion);
  const cage = createCageModel(stage.scene, manifest, shared, motion);
  const netGun = createNetGunView(stage.scene, manifest, shared, motion);
  const switches = createSwitches(stage.scene, manifest, shared, motion);
  const pranks = createPrankView(() => shown, (slot, t) => view.pose(slot, t), (rooms) => void (down = rooms));
  const echo = createEchoView(stage.scene, (wave) => lamps.setWave(wave));
  const evening = createEveningView((next) => void (dark = next), switches);
  const bodies: World["bodies"] = new Set();
  // After the frame's camera is placed and before anything is drawn.
  const looking = stage.scene.onBeforeActiveMeshesEvaluationObservable.add(() => {
    motion.time = (performance.now() / 1000) % LOOP_S;
    const { x, y, z } = stage.camera.position;
    view.look([x, y, z], stage.scene.getTransformMatrix().m);
    lighting.look(y);
    for (const b of bodies) {
      const p = b.root.position;
      b.setSeen(view.sees({ min: [p.x - SHADOW_REACH, p.y, p.z - SHADOW_REACH], max: [p.x + SHADOW_REACH, p.y + TALLEST, p.z + SHADOW_REACH] }));
    }
    cage.look(view.sees, [x, y, z]);
    if (!late) return;
    const dt = stage.engine.getDeltaTime() / 1000;
    lamps.update(dark, dt, down);
    switches.look(view.rooms, dt);
  });
  let shown = map;
  let disposed = false;
  /** The shade of the map on screen and of the next one; the light itself once it is ready. */
  const shades = new Map<string, { map: MapDef; done: Promise<void>; light: MapLight | null }>();
  const shadeOf = (m: MapDef, late: boolean) => {
    for (const [key, { map: other }] of shades) if (other !== m && other !== shown) shades.delete(key);
    const key = `${m.id} ${late}`;
    let s = shades.get(key);
    if (!s) {
      const made: { map: MapDef; done: Promise<void>; light: MapLight | null } = { map: m, done: Promise.resolve(), light: null };
      made.done = mapLight(m, late).then((light) => void (made.light = light));
      shades.set(key, (s = made));
    }
    return s;
  };
  return {
    get map() {
      return shown;
    },
    async load(m, light = "day") {
      await Promise.all([view.load(m), props.preload(m), cheese.preload(), light === "evening" ? switches.preload() : null, m === shown && (light === "evening") === late ? null : shadeOf(m, light === "evening").done]);
    },
    setDark(next) {
      dark = next;
    },
    show(m, light = "day") {
      if (m === shown && (light === "evening") === late) return;
      pranks.clear();
      echo.clear();
      shown = m;
      late = light === "evening";
      dark = ALL_LIT;
      lamps.setMap(m);
      glass?.dispose(false, true);
      glass = late ? lampMesh(stage.scene, m.rooms) : null;
      view.show(m);
      props.setMap(m);
      lighting.setMap(m, late);
      dust.dispose();
      dust = createDust(stage.scene, m, [x, y, z]);
      updateMotion();
      const next = shadeOf(m, late);
      shade.setLight(next.light ?? NO_LIGHT);
      lamps.refresh();
      refreezeMaterials(stage.scene);
      if (next.light) return;
      void next.done.then(() => {
        if (disposed || shades.get(`${shown.id} ${late}`) !== next) return;
        shade.setLight(next.light!);
        lamps.refresh();
        refreezeMaterials(stage.scene);
      });
    },
    lighting,
    view,
    props,
    cheese,
    holes,
    items,
    cage,
    bodies,
    netGun,
    evening,
    pranks,
    echo,
    setQuality(q, scale) {
      stage.setQuality(q, scale);
      lighting.setQuality(q);
      filtering.setQuality(q);
      setCharacterQuality(stage.scene, q);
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
      echo.dispose();
      evening.dispose();
      items.dispose();
      cage.dispose();
      cheese.dispose();
      holes.dispose();
      netGun.dispose();
      props.dispose();
      view.dispose();
      dust.dispose();
      filtering.dispose();
      lighting.dispose();
      shade.dispose();
      glass?.dispose(false, true);
      lamps.dispose();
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
