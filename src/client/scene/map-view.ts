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
import type { Vec3 } from "../../shared/geom";
import type { MapBox, MapDef, Placement, RoomId } from "../../shared/maps/types";
import { fetchAsset, loadAsset, type AssetEntry, type Manifest } from "./assets";
import { mergedBoxes } from "./boxes";
import type { Lighting } from "./lights";
import { applyLightmap, loadLightmap } from "./lightmap";
import { matte } from "./materials";
import { openings, RoomSight, shadowRooms } from "./rooms";
import { SharedMaterials } from "./shared-materials";
import { mergeCasters } from "./still-shadows";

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
  /** Draws only what is in the rooms seen from the eye, and the shadows that fall into them. */
  look(eye: Vec3, viewProjection: ArrayLike<number>): void;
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
  /** It belongs to the map on screen. */
  shown: boolean;
  /** One of its rooms is seen; always, on a map that does not say which rooms it is in. */
  seen: boolean;
  /** What casts its shadow by itself now: nothing once its room's shadows are one mesh. */
  casting: AbstractMesh[];
  gone: boolean;
  pending: boolean;
  /** It has art to load. */
  asked: boolean;
  loaded: Promise<void>;
}

/** The shadows of the pieces of one room, in one mesh when all of them have loaded. */
interface RoomShadows {
  pieces: Piece[];
  /** The rooms they fall into; null: any. */
  rooms: ReadonlySet<RoomId> | null;
  shown: boolean;
  gone: boolean;
  ready: boolean;
  mesh: Mesh | null;
  done: Promise<void>;
}

type Wanted = Map<string, { p: Placement; boxes: MapBox[] }>;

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
  const wanted = (m: MapDef): Wanted => {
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
      freeze(placeholder);
    }
    const entry = manifest.assets[p.asset];
    const piece: Piece = { slot: p.slot, placeholder, art: null, shown: false, seen: true, casting: [], gone: false, pending: !!entry, asked: !!entry, loaded: Promise.resolve() };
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
    apply(piece);
    for (const m of loaded) m.receiveShadows = true;
    art.computeWorldMatrix(true);
    for (const m of loaded) m.computeWorldMatrix(true);
    if (!piece.shown || !piece.seen) await compile(loaded);
    if (piece.gone) return;
    for (const m of loaded) freeze(m);
    dropPlaceholder(piece);
    cast();
  };

  const dropPlaceholder = (piece: Piece): void => {
    if (!piece.placeholder) return;
    castAlone(piece, []);
    piece.placeholder.dispose(false, true);
    piece.placeholder = null;
  };

  /** Puts what a piece should show on its meshes. */
  const apply = (piece: Piece): void => {
    const on = piece.shown && piece.seen;
    piece.art?.setEnabled(on);
    piece.placeholder?.setEnabled(on && !piece.art);
  };

  // Shadows: each piece by itself while its room is loading, then the room's in one mesh.
  const shadows = new Map<string, RoomShadows>();
  const black = matte(scene, "still-shadows", Color3.Black());
  black.backFaceCulling = false;

  const meshesOf = (piece: Piece): AbstractMesh[] => (piece.art ? piece.art.getChildMeshes(false).filter((m) => m.getTotalVertices() > 0) : piece.placeholder ? [piece.placeholder] : []);
  const castAlone = (piece: Piece, meshes: AbstractMesh[]): void => {
    for (const m of piece.casting) if (!meshes.includes(m)) lighting.removeCaster(m);
    for (const m of meshes) if (!piece.casting.includes(m)) lighting.addCaster(m);
    piece.casting = meshes;
  };
  const cast = (): void => {
    for (const s of shadows.values()) {
      s.mesh?.setEnabled(s.shown && (!seen || !s.rooms || meets(s.rooms, seen)));
      if (s.shown) for (const piece of s.pieces) castAlone(piece, s.ready ? [] : meshesOf(piece));
    }
  };

  const syncShadows = (now: Wanted, coming: Wanted | null): void => {
    const all = new Map<string, { map: MapDef; keys: string[]; shown: boolean }>();
    for (const [map, list] of [[current, now], [next, coming]] as const) {
      if (!map || !list) continue;
      const byRoom = new Map<string, string[]>();
      for (const [key, { p }] of list) if (p.castsShadow) byRoom.set(p.rooms?.[0] ?? "", [...(byRoom.get(p.rooms?.[0] ?? "") ?? []), key]);
      // The rooms of the map are part of the key: they decide where the shadows fall.
      const ids = map.rooms.map((r) => r.id).join();
      for (const [room, keys] of byRoom) {
        const key = [room, ids, ...keys].join("|");
        if (!all.has(key)) all.set(key, { map, keys, shown: map === current });
      }
    }
    for (const [key, s] of shadows)
      if (!all.has(key)) {
        dropShadows(s);
        shadows.delete(key);
      }
    for (const [key, { map, keys, shown }] of all) {
      let s = shadows.get(key);
      if (!s) shadows.set(key, (s = makeShadows(map, keys, map === current ? now : coming!)));
      s.shown = shown;
    }
    cast();
  };

  const makeShadows = (map: MapDef, keys: string[], list: Wanted): RoomShadows => {
    const lights = [lighting.key, lighting.sun].map(({ direction: { x, y, z } }): Vec3 => [x, y, z]);
    const parts = keys.map((key) => list.get(key)!);
    const rooms = parts.every(({ p }) => p.rooms)
      ? new Set(parts.flatMap(({ p, boxes }) => [...p.rooms!, ...lights.flatMap((l) => boxes.flatMap((b) => [...shadowRooms(b, l, map.rooms)]))]))
      : null;
    const s: RoomShadows = { pieces: keys.map((key) => pieces.get(key)!), rooms, shown: false, gone: false, ready: false, mesh: null, done: Promise.resolve() };
    s.done = Promise.all(s.pieces.map((p) => p.loaded))
      // Rooms that are complete at the same time are merged in turns, not all in one frame.
      .then(() => new Promise((resolve) => setTimeout(resolve)))
      .then(() => {
        if (s.gone) return;
        s.mesh = mergeCasters(scene, `shadows-${parts[0]!.p.rooms?.[0] ?? "map"}`, s.pieces.flatMap(meshesOf), black);
        if (s.mesh) lighting.addCaster(s.mesh);
        s.ready = true;
        cast();
      });
    return s;
  };

  const dropShadows = (s: RoomShadows): void => {
    s.gone = true;
    if (!s.mesh) return;
    lighting.removeCaster(s.mesh);
    s.mesh.dispose();
  };

  /** Rooms and openings of the map on screen, and which rooms were seen last. */
  let sight: RoomSight | null = null;
  let seen: ReadonlySet<RoomId> | null = null;
  /** The pieces on screen by their rooms. */
  let placed: { piece: Piece; rooms: readonly RoomId[] }[] = [];
  const setRooms = (now: Wanted): void => {
    sight = current.placements.some((p) => p.rooms) ? new RoomSight(current.rooms, openings(current)) : null;
    seen = null;
    placed = [];
    for (const [key, { p }] of now) {
      const piece = pieces.get(key)!;
      if (p.rooms) placed.push({ piece, rooms: p.rooms });
      piece.seen = true;
      apply(piece);
    }
  };

  const drop = (piece: Piece): void => {
    piece.gone = true;
    dropPlaceholder(piece);
    if (!piece.art) return;
    castAlone(piece, []);
    shared.disposeModel(piece.art);
    piece.art = null;
  };

  let roomsFor: MapDef | null = null;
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
      if (piece.shown !== now.has(key)) {
        piece.shown = now.has(key);
        apply(piece);
      }
    }
    if (current !== roomsFor) {
      roomsFor = current;
      setRooms(now);
    }
    syncShadows(now, next && wanted(next));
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
      await Promise.all([...[...wanted(map).keys()].map((key) => pieces.get(key)!.loaded), ...[...shadows.values()].map((s) => s.done)]);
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
    look(eye, viewProjection) {
      if (!sight) return;
      const now = sight.from(eye, viewProjection);
      if (seen && now.size === seen.size && [...now].every((r) => seen!.has(r))) return;
      seen = now;
      for (const { piece, rooms } of placed) {
        const on = rooms.some((r) => now.has(r));
        if (on === piece.seen) continue;
        piece.seen = on;
        apply(piece);
      }
      cast();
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
      for (const s of shadows.values()) dropShadows(s);
      shadows.clear();
      black.dispose();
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

function meets(a: ReadonlySet<RoomId>, b: ReadonlySet<RoomId>): boolean {
  return [...a].some((r) => b.has(r));
}
