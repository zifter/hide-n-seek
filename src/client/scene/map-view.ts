// Draws a map definition (rebuild-on-babylon 3.2): each placement from its accepted GLB, or from its
// collision boxes in a flat placeholder material until the asset is accepted. Static meshes are
// frozen. A development toggle draws every collision box over the art.
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { kindOf } from "../../shared/disguise";
import type { Box, Vec3 } from "../../shared/geom";
import type { MapBox, MapDef, Placement, RoomId } from "../../shared/maps/types";
import type { Toppled } from "../../shared/topple";
import { fadesInDark } from "./ambient-shade";
import type { Manifest } from "./assets";
import { mergedBoxes } from "./boxes";
import { sunReach, type Lighting } from "./lights";
import { matte } from "./materials";
import { clusters, Models, placeModel, SWAY } from "./models";
import { MOVING } from "./moves";
import type { Motion } from "./moving";
import { openings, RoomSight, seesBox, shadowRooms, storeys, type View } from "./rooms";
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
  /** Whether something that is not a piece of the map, in this box, could be seen at the last look. */
  sees(box: Box): boolean;
  /** Moves the art of an object of the map on screen from where it stands, in the frame of its placement; null puts it back. */
  pose(slot: string, t: Toppled | null): void;
  /** The rooms seen at the last look; null on a map that does not say which rooms things are in. */
  readonly rooms: ReadonlySet<RoomId> | null;
  setBoxesVisible(on: boolean): void;
  readonly boxesVisible: boolean;
  dispose(): void;
}

/** One placement of the current or the next map. */
interface Piece {
  slot: string;
  at: Pick<Placement, "pos" | "yaw">;
  asset: string;
  /** Its boxes while there is no art. */
  placeholder: Mesh | null;
  art: TransformNode | null;
  /** Where its art is now, when a ghost has pranked it. */
  pose: Toppled | null;
  /** It belongs to the map on screen. */
  shown: boolean;
  /** Where it is: its boxes, then its art. */
  bounds: Box;
  /** It can be on the screen; always, on a map that does not say which rooms it is in. */
  seen: boolean;
  /** The meshes of its art and where they are, when it is so large that a glimpse of it seldom shows them all. */
  parts: { mesh: AbstractMesh; boxes: readonly Box[] }[];
  /** What casts its shadow by itself now: nothing once its room's shadows are one mesh. */
  casting: AbstractMesh[];
  gone: boolean;
  pending: boolean;
  /** It has art to load, and so a use of its model. */
  asked: boolean;
  loaded: Promise<void>;
}

/** The shadows of the pieces on one storey of a room, those in the sun apart from the others, in one mesh when all of them have loaded. */
interface RoomShadows {
  pieces: Piece[];
  /** The rooms they fall into; null: any. */
  rooms: ReadonlySet<RoomId> | null;
  /** The sun can reach some of them. */
  sun: boolean;
  shown: boolean;
  gone: boolean;
  ready: boolean;
  mesh: Mesh | null;
  done: Promise<void>;
}

/** From this size on, m, each mesh of a piece is looked for by itself. */
const LARGE = 1.5;

type Wanted = Map<string, { p: Placement; boxes: MapBox[] }>;

/** A placeholder colour in linear space, as the materials expect. */
function colorOf(hex: number): Color3 {
  return Color3.FromHexString(`#${hex.toString(16).padStart(6, "0")}`).toLinearSpace();
}

function freeze(mesh: AbstractMesh): void {
  mesh.freezeWorldMatrix();
  mesh.material?.freeze();
  mesh.doNotSyncBoundingInfo = true;
}

function slotNode(scene: Scene, p: Pick<Placement, "slot" | "pos" | "yaw">): TransformNode {
  const slot = new TransformNode(`slot-${p.slot}`, scene);
  slot.position.set(p.pos[0], p.pos[1], p.pos[2]);
  slot.rotation.y = p.yaw;
  return slot;
}

/**
 * Puts an imported asset at its placement, in the frame the Квартира kit is made in (assets/APARTMENT.md):
 * the importer's root keeps its Z reflection (glTF right-handed to Babylon left-handed) but drops its
 * half turn, and the slot's position and yaw go on a new parent.
 */
export function attachToSlot(scene: Scene, p: Pick<Placement, "slot" | "pos" | "yaw">, root: AbstractMesh): TransformNode {
  const slot = slotNode(scene, p);
  root.rotationQuaternion = null;
  root.rotation.setAll(0);
  root.parent = slot;
  return slot;
}

export function createMapView(scene: Scene, map: MapDef, lighting: Lighting, manifest: Manifest, shared = new SharedMaterials(scene, manifest.materials), motion: Motion = { time: 0, on: false, light: false }): MapView {
  const pieces = new Map<string, Piece>();
  let current = map;
  let next: MapDef | null = null;
  let ceiling: Mesh | null = null;
  let debug: Mesh | null = null;

  const models = new Models(scene, manifest, shared, motion);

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
      if (kindOf(p)) fadesInDark(placeholder.material);
      placeholder.receiveShadows = true;
      placeholder.setEnabled(false);
      freeze(placeholder);
    }
    const asked = models.has(p.asset);
    const piece: Piece = { slot: p.slot, at: p, asset: p.asset, placeholder, art: null, pose: null, bounds: boundsOf(boxes), shown: false, seen: true, parts: [], casting: [], gone: false, pending: asked, asked, loaded: Promise.resolve() };
    if (asked) piece.loaded = loadArt(piece, p).finally(() => (piece.pending = false));
    return piece;
  };

  /** Where its art is now. */
  const measure = (piece: Piece, art: TransformNode) => {
    const { min, max } = art.getHierarchyBoundingVectors();
    const more = MOVING[piece.asset] ? SWAY : 0; // its leaves and flags go beyond where they hang still
    piece.bounds = { min: [min.x - more, min.y - more, min.z - more], max: [max.x + more, max.y + more, max.z + more] };
    return { min, max };
  };

  const loadArt = async (piece: Piece, p: Placement): Promise<void> => {
    const parts = await models.use(p.asset);
    if (!parts || piece.gone) return;
    piece.art = slotNode(scene, p);
    const meshes = placeModel(parts, piece.art);
    const { min, max } = measure(piece, piece.art);
    if (meshes.length > 1 && Math.max(max.x - min.x, max.y - min.y, max.z - min.z) > LARGE) piece.parts = meshes.map((mesh) => ({ mesh, boxes: clusters(mesh, MOVING[p.asset] ? SWAY : 0.01) }));
    if (piece.pose) move(piece);
    apply(piece);
    dropPlaceholder(piece);
    cast();
  };

  /** Puts the art where its pose says, and lets it rest there again. Small objects cast no shadow, so nothing else follows. */
  const move = (piece: Piece): void => {
    const { art, pose, at } = piece;
    if (!art) return;
    const turn = Quaternion.RotationYawPitchRoll(at.yaw, 0, 0);
    art.position.set(...at.pos);
    if (pose) {
      art.position.addInPlace(new Vector3(...pose.pos).applyRotationQuaternion(turn));
      turn.multiplyInPlace(Quaternion.RotationAxis(new Vector3(...pose.axis), pose.angle));
    }
    art.rotationQuaternion = turn;
    art.computeWorldMatrix(true);
    for (const m of art.getChildMeshes(false)) {
      m.unfreezeWorldMatrix();
      m.doNotSyncBoundingInfo = false;
      m.computeWorldMatrix(true);
      m.freezeWorldMatrix();
      m.doNotSyncBoundingInfo = true;
    }
    measure(piece, art);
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
    const all = new Map<string, { map: MapDef; keys: string[]; sun: boolean; shown: boolean }>();
    for (const [map, list] of [[current, now], [next, coming]] as const) {
      if (!map || !list) continue;
      const byRoom = new Map<string, string[]>();
      const floors = storeys(map);
      const { x, y, z } = lighting.sun.direction;
      const inSun = sunReach(map, [x, y, z]);
      const SUN = "sun ";
      for (const [key, { p, boxes }] of list) {
        if (!p.castsShadow) continue;
        // A gallery apart from the floor below it: seen from there, it casts no key shadow (lights.ts).
        const sun = boxes.some(inSun) ? SUN : "";
        const place = sun + (p.rooms ? `${p.rooms[0]} ${floors.filter((y) => y < p.pos[1] + 0.1).length}` : "");
        byRoom.set(place, [...(byRoom.get(place) ?? []), key]);
      }
      // The rooms of the map are part of the key: they decide where the shadows fall.
      const ids = map.rooms.map((r) => r.id).join();
      for (const [room, keys] of byRoom) {
        const key = [room, ids, ...keys].join("|");
        if (!all.has(key)) all.set(key, { map, keys, sun: room.startsWith(SUN), shown: map === current });
      }
    }
    for (const [key, s] of shadows)
      if (!all.has(key)) {
        dropShadows(s);
        shadows.delete(key);
      }
    for (const [key, { map, keys, sun, shown }] of all) {
      let s = shadows.get(key);
      if (!s) shadows.set(key, (s = makeShadows(map, keys, sun, map === current ? now : coming!)));
      s.shown = shown;
    }
    cast();
  };

  const makeShadows = (map: MapDef, keys: string[], sun: boolean, list: Wanted): RoomShadows => {
    const lights = [lighting.key, lighting.sun].map(({ direction: { x, y, z } }): Vec3 => [x, y, z]);
    const parts = keys.map((key) => list.get(key)!);
    const rooms = parts.every(({ p }) => p.rooms)
      ? new Set(parts.flatMap(({ p, boxes }) => [...p.rooms!, ...lights.flatMap((l) => boxes.flatMap((b) => [...shadowRooms(b, l, map.rooms)]))]))
      : null;
    const s: RoomShadows = { pieces: keys.map((key) => pieces.get(key)!), rooms, sun, shown: false, gone: false, ready: false, mesh: null, done: Promise.resolve() };
    s.done = Promise.all(s.pieces.map((p) => p.loaded))
      // Rooms that are complete at the same time are merged in turns, not all in one frame.
      .then(() => new Promise((resolve) => setTimeout(resolve)))
      .then(() => {
        if (s.gone) return;
        s.mesh = mergeCasters(scene, `shadows-${parts[0]!.p.rooms?.[0] ?? "map"}`, s.pieces.flatMap(meshesOf), black);
        if (s.mesh) lighting.addCaster(s.mesh, s.sun);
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
  let last: View | null = null;
  /** The pieces on screen by their rooms. */
  let placed: { piece: Piece; rooms: readonly RoomId[] }[] = [];
  const setRooms = (now: Wanted): void => {
    sight = current.placements.some((p) => p.rooms) ? new RoomSight(current.rooms, openings(current)) : null;
    seen = last = null;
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
    castAlone(piece, []);
    // Not its material: that is the model's.
    piece.art?.dispose();
    piece.art = null;
    if (piece.asked) models.release(piece.asset);
  };

  let roomsFor: MapDef | null = null;
  /** Makes what is missing of the maps that are needed, and drops what neither of them has. */
  const sync = (): void => {
    const now = wanted(current);
    const all = next ? new Map([...now, ...wanted(next)]) : now;
    for (const [key, { p, boxes }] of all) {
      let piece = pieces.get(key);
      if (!piece) pieces.set(key, (piece = make(p, boxes)));
      if (piece.shown !== now.has(key)) {
        piece.shown = now.has(key);
        apply(piece);
      }
    }
    // After the new pieces, so that a model both maps use is not loaded again.
    for (const [key, piece] of pieces)
      if (!all.has(key)) {
        drop(piece);
        pieces.delete(key);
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
      const view = (last = sight.from(eye, viewProjection));
      for (const { piece, rooms } of placed) {
        // While its room is loading it casts its own shadow, which can be seen when the piece cannot.
        const whole = piece.casting.length > 0;
        const on = whole || view.sees(rooms, piece.bounds);
        if (on) for (const { mesh, boxes } of piece.parts) mesh.setEnabled(whole || boxes.some((b) => view.sees(rooms, b)));
        if (on === piece.seen) continue;
        piece.seen = on;
        apply(piece);
      }
      const before = seen;
      if (before && view.rooms.size === before.size && [...view.rooms].every((r) => before.has(r))) return;
      seen = view.rooms;
      cast();
    },
    sees: (box) => !last || seesBox(last, current.rooms, box),
    pose(slot, t) {
      const piece = shownPieces().find((p) => p.slot === slot);
      if (!piece) return;
      piece.pose = t;
      move(piece);
    },
    get rooms() {
      return seen;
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

/** The box round all of these. */
function boundsOf(boxes: readonly Box[]): Box {
  const out: Box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (const b of boxes)
    for (const i of [0, 1, 2] as const) {
      out.min[i] = Math.min(out.min[i], b.min[i]);
      out.max[i] = Math.max(out.max[i], b.max[i]);
    }
  return out;
}

function meets(a: ReadonlySet<RoomId>, b: ReadonlySet<RoomId>): boolean {
  return [...a].some((r) => b.has(r));
}
