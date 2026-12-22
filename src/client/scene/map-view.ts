// Draws a map definition (rebuild-on-babylon 3.2): each placement from its accepted GLB, or from its
// collision boxes in a flat placeholder material until the asset is accepted. Static meshes are
// frozen. A development toggle draws every collision box over the art.
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import type { MapBox, MapDef, Placement } from "../../shared/maps/types";
import { fetchAsset, loadAsset, type AssetEntry, type Manifest } from "./assets";
import { mergedBoxes } from "./boxes";
import type { Lighting } from "./lights";
import { applyLightmap, loadLightmap } from "./lightmap";
import { matte } from "./materials";
import { SharedMaterials } from "./shared-materials";

export interface MapView {
  /** Slots drawn from a GLB (the rest are placeholders). */
  readonly artSlots: ReadonlySet<string>;
  /** Every asset of the map on screen has loaded or failed. */
  readonly settled: boolean;
  /** The part of those assets that has loaded or failed, 0 to 1. */
  readonly progress: number;
  /** Gets the next map ready out of sight; resolves when all of it has loaded or failed. */
  load(map: MapDef): Promise<void>;
  /** Draws another map at once: what both have stays, the rest of the old one goes. */
  show(map: MapDef): void;
  setBoxesVisible(on: boolean): void;
  readonly boxesVisible: boolean;
  dispose(): void;
}

/** One placement of the current or the next map. */
interface Piece {
  slot: string;
  /** Its boxes while there is no art. */
  placeholder: Mesh | null;
  art: TransformNode | null;
  shown: boolean;
  gone: boolean;
  pending: boolean;
  /** It has art to load. */
  asked: boolean;
  loaded: Promise<void>;
}

/** Compiling ahead is given up after this long: the piece is then compiled when it is first drawn. */
const COMPILE_MS = 5000;

/** A placeholder colour in linear space, as the materials expect. */
function colorOf(hex: number): Color3 {
  return Color3.FromHexString(`#${hex.toString(16).padStart(6, "0")}`).toLinearSpace();
}

function freeze(mesh: AbstractMesh): void {
  mesh.freezeWorldMatrix();
  mesh.material?.freeze();
  mesh.doNotSyncBoundingInfo = true;
}

/**
 * Puts an imported asset at its placement, in the frame the Квартира kit is made in (assets/APARTMENT.md):
 * the importer's root keeps its Z reflection (glTF right-handed to Babylon left-handed) but drops its
 * half turn, and the slot's position and yaw go on a new parent.
 */
export function attachToSlot(scene: Scene, p: Pick<Placement, "slot" | "pos" | "yaw">, root: AbstractMesh): TransformNode {
  const slot = new TransformNode(`slot-${p.slot}`, scene);
  slot.position.set(p.pos[0], p.pos[1], p.pos[2]);
  slot.rotation.y = p.yaw;
  root.rotationQuaternion = null;
  root.rotation.setAll(0);
  root.parent = slot;
  return slot;
}

export function createMapView(scene: Scene, map: MapDef, lighting: Lighting, manifest: Manifest, shared = new SharedMaterials(scene, manifest.materials)): MapView {
  const pieces = new Map<string, Piece>();
  let current = map;
  let next: MapDef | null = null;
  let ceiling: Mesh | null = null;
  let debug: Mesh | null = null;

  // One download per file: two slots with the same asset (the kitchen chairs) share it.
  const files = new Map<string, Promise<Uint8Array | null>>();
  const fetchOnce = (file: string, priority: RequestPriority) => {
    const got = files.get(file) ?? fetchAsset(file, priority).then(async (bytes) => (bytes && (await shared.prepare(bytes)), bytes));
    files.set(file, got);
    // Kept only while it is on its way: later maps find it in the browser's cache, or try a failed one again.
    void got.then(() => files.delete(file));
    return got;
  };

  /** The pieces of a map by what makes them the same in another map. */
  const wanted = (m: MapDef): Map<string, { p: Placement; boxes: MapBox[] }> => {
    const bySlot = new Map<string, MapBox[]>();
    for (const b of m.boxes) if (b.slot) bySlot.set(b.slot, [...(bySlot.get(b.slot) ?? []), b]);
    return new Map(
      m.placements.map((p) => {
        const boxes = bySlot.get(p.slot) ?? [];
        return [JSON.stringify([p.slot, p.asset, p.pos, p.yaw, p.color, boxes.map((b) => [b.min, b.max])]), { p, boxes }];
      }),
    );
  };

  const make = (p: Placement, boxes: MapBox[]): Piece => {
    const placeholder = mergedBoxes(scene, `ph-${p.slot}`, boxes);
    if (placeholder) {
      placeholder.material = matte(scene, `ph-${p.slot}`, colorOf(p.color));
      placeholder.receiveShadows = true;
      placeholder.setEnabled(false);
      if (p.castsShadow) lighting.addCaster(placeholder);
      freeze(placeholder);
    }
    const entry = manifest.assets[p.asset];
    const piece: Piece = { slot: p.slot, placeholder, art: null, shown: false, gone: false, pending: !!entry, asked: !!entry, loaded: Promise.resolve() };
    if (entry) piece.loaded = loadArt(piece, p, entry).finally(() => (piece.pending = false));
    return piece;
  };

  const loadArt = async (piece: Piece, p: Placement, entry: AssetEntry): Promise<void> => {
    // The rooms themselves come first, then what stands in them.
    const [bytes, lightmap] = await Promise.all([fetchOnce(entry.file, entry.lightmap ? "high" : "low"), entry.lightmap ? loadLightmap(scene, entry.lightmap) : null]);
    // Imported only now that the lightmap and the shared materials are in: an imported model is drawn at once,
    // so waiting after it would show it away from its slot.
    const loaded = bytes && !piece.gone ? await loadAsset(scene, entry, bytes) : null;
    if (piece.gone || !loaded) {
      // The piece went away while it was loading, or the GLB failed: drop what did load.
      loaded?.[0]!.dispose(false, true);
      lightmap?.dispose();
      return;
    }
    shared.apply(loaded, !!lightmap);
    // Before the materials are frozen below.
    if (lightmap && !applyLightmap(loaded, lightmap)) lightmap.dispose();
    const art = (piece.art = attachToSlot(scene, p, loaded[0]!));
    art.setEnabled(piece.shown);
    for (const m of loaded) {
      m.receiveShadows = true;
      if (p.castsShadow && m.getTotalVertices() > 0) lighting.addCaster(m);
    }
    art.computeWorldMatrix(true);
    for (const m of loaded) m.computeWorldMatrix(true);
    if (!piece.shown) await compile(loaded);
    if (piece.gone) return;
    for (const m of loaded) freeze(m);
    dropPlaceholder(piece);
  };

  const dropPlaceholder = (piece: Piece): void => {
    if (!piece.placeholder) return;
    lighting.removeCaster(piece.placeholder);
    piece.placeholder.dispose(false, true);
    piece.placeholder = null;
  };

  const setShown = (piece: Piece, on: boolean): void => {
    piece.shown = on;
    piece.art?.setEnabled(on);
    piece.placeholder?.setEnabled(on && !piece.art);
  };

  const drop = (piece: Piece): void => {
    piece.gone = true;
    dropPlaceholder(piece);
    if (!piece.art) return;
    for (const m of piece.art.getChildMeshes(false)) lighting.removeCaster(m);
    shared.disposeModel(piece.art);
    piece.art = null;
  };

  /** Makes what is missing of the maps that are needed, and drops what neither of them has. */
  const sync = (): void => {
    const now = wanted(current);
    const all = next ? new Map([...now, ...wanted(next)]) : now;
    for (const [key, piece] of pieces)
      if (!all.has(key)) {
        drop(piece);
        pieces.delete(key);
      }
    for (const [key, { p, boxes }] of all) {
      let piece = pieces.get(key);
      if (!piece) pieces.set(key, (piece = make(p, boxes)));
      if (piece.shown !== now.has(key)) setShown(piece, now.has(key));
    }
  };

  // The ceiling: drawn only from below, outside collision (the bounds top is the ceiling).
  const makeCeiling = ({ bounds: { min, max } }: MapDef): void => {
    ceiling?.dispose(false, true);
    ceiling = CreatePlane("ceiling", { width: max[0] - min[0], height: max[2] - min[2] }, scene);
    ceiling.position = new Vector3((min[0] + max[0]) / 2, max[1], (min[2] + max[2]) / 2);
    ceiling.rotation.x = -Math.PI / 2;
    const plaster = matte(scene, "ceiling", new Color3(0.99, 0.99, 0.98).toLinearSpace(), 0.95);
    plaster.emissiveColor = new Color3(0.08, 0.09, 0.1);
    ceiling.material = plaster;
    ceiling.receiveShadows = false;
    freeze(ceiling);
  };

  const shownPieces = () => [...pieces.values()].filter((p) => p.shown);
  const view: MapView = {
    get artSlots() {
      return new Set(shownPieces().flatMap((p) => (p.art ? [p.slot] : [])));
    },
    get settled() {
      return shownPieces().every((p) => !p.pending);
    },
    get progress() {
      const asked = shownPieces().filter((p) => p.asked);
      return asked.length ? asked.filter((p) => !p.pending).length / asked.length : 1;
    },
    async load(map) {
      next = map === current ? null : map;
      sync();
      await Promise.all([...wanted(map).keys()].map((key) => pieces.get(key)!.loaded));
    },
    show(map) {
      if (map === current) return;
      current = map;
      next = null;
      sync();
      makeCeiling(map);
      const boxes = view.boxesVisible;
      debug?.dispose(false, true);
      debug = null;
      view.setBoxesVisible(boxes);
    },
    get boxesVisible() {
      return !!debug?.isEnabled();
    },
    // Development overlay: every collision box as a wireframe over the art.
    setBoxesVisible(on) {
      if (on && !debug) {
        debug = mergedBoxes(scene, "collision-boxes", current.boxes);
        if (debug) {
          const mat = new StandardMaterial("collision-boxes", scene);
          mat.wireframe = true;
          mat.emissiveColor = new Color3(1, 0.2, 0.6);
          mat.disableLighting = true;
          debug.material = mat;
          debug.isPickable = false;
          freeze(debug);
        }
      }
      debug?.setEnabled(on);
    },
    dispose() {
      debug?.dispose(false, true);
      ceiling?.dispose(false, true);
      for (const piece of pieces.values()) drop(piece);
      pieces.clear();
    },
  };
  sync();
  makeCeiling(map);
  return view;
}

/** Compiles the shaders of meshes that are not drawn yet, so that showing them does not stop the picture. */
async function compile(meshes: readonly AbstractMesh[]): Promise<void> {
  const all = meshes.filter((m) => m.material && m.getTotalVertices() > 0).map((m) => m.material!.forceCompilationAsync(m).catch(() => undefined));
  await Promise.race([Promise.all(all), new Promise((resolve) => setTimeout(resolve, COMPILE_MS))]);
}
