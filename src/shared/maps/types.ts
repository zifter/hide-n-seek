// Map definitions (rebuild-on-babylon D6, D9): collision boxes, asset placements, spawns, hiding
// spots and bot waypoints. Collision never comes from the art: every box is authored here, and each
// placed asset owns the boxes that stand for it, so the client can draw them as a placeholder until
// the asset is accepted.
import type { Bounds, Box, Collision, Vec3 } from "../geom";

export type BoxKind = "floor" | "wall" | "furniture" | "prop";

export interface MapBox extends Box {
  kind: BoxKind;
  /** The placement this box belongs to (its placeholder and its art), if any. */
  slot?: string;
}

/** Asset classes of the budgets in design D6. */
export type AssetClass = "character" | "large" | "small" | "roomkit";

/** A visual asset placed on the map by id. `pos` is the bottom centre, `yaw` in radians. */
export interface Placement {
  /** Unique on the map; boxes refer to it. */
  slot: string;
  /** Asset id: the GLB at `public/assets/<asset>.glb` once accepted. */
  asset: string;
  class: AssetClass;
  pos: Vec3;
  yaw: number;
  /** Placeholder colour while the asset is missing. */
  color: number;
  /** Large furniture and characters cast shadows (D6). */
  castsShadow: boolean;
  /** The rooms a piece belongs to, on maps that open by room (the house); stairs join two. */
  rooms?: readonly RoomId[];
}

export type RoomId =
  | "kitchen"
  | "living"
  | "hall"
  // The house (nooks-house-level): the flat's rooms and the areas around them.
  | "garden"
  | "pantry"
  | "stairs"
  | "boiler"
  | "vault"
  | "landing"
  | "bedroom"
  | "nursery"
  | "bathroom"
  | "library"
  | "attic";

export interface MapRoom {
  id: RoomId;
  min: Vec3;
  max: Vec3;
  /** Its floor areas, [x0, z0, x1, z1], where it is not all of its box. */
  floors?: readonly (readonly [number, number, number, number])[];
}

export interface Spot {
  id: string;
  pos: Vec3;
  /** The waypoint a bot walks from to reach the spot (and back); the map test walks that leg. */
  near: string;
}

/** A light cord, or the fuse box. */
export interface LightSwitch {
  id: string;
  room: RoomId;
  /** On the face of its wall, at floor height: the origin of its model. */
  pos: Vec3;
  /** The way it faces, into the room. */
  yaw: number;
  /** The waypoint a mouse and a cat walk to it from. */
  near: string;
}

export interface HidingSpot extends Spot {
  room: RoomId;
  /** Under something (only mice fit), on top of something, or behind or beside something. */
  kind: "under" | "on" | "behind";
}

/** Bodies on waypoint links: a mouse, a mouse carrying cheese (no jumps, slower), the cat. */
export type BodyTag = "mouse" | "carrier" | "cat";

export interface Waypoint {
  id: string;
  pos: Vec3;
}

export interface WaypointLink {
  a: string;
  b: string;
  /** Bodies that may use the link; the waypoint test walks it with each of them. */
  bodies: BodyTag[];
  /** Taken with a jump at the start, one way (a to b). */
  jump?: boolean;
  /** Walked off an edge and dropped down, one way (a to b). Other links are walked both ways. */
  drop?: boolean;
}

export interface Start {
  pos: Vec3;
  yaw: number;
}

/** Where the cage for caught mice stands: the middle of its floor, and the way its door looks. */
export interface CageSite {
  pos: Vec3;
  yaw: number;
}

export interface MapDef extends Collision {
  id: string;
  version: number;
  bounds: Bounds;
  boxes: MapBox[];
  placements: Placement[];
  /** Glass openings drawn on the outer walls, through the wall: sunlight enters here (client only). */
  windows: Box[];
  rooms: MapRoom[];
  /** Start places. Whoever starts there looks along `yaw`: into the room, and a mouse with room for its camera behind it. */
  catSpawn: Start;
  mouseSpawns: Start[];
  hidingSpots: HidingSpot[];
  cheeseSpots: Spot[];
  mouseHoles: Spot[];
  /** One light cord in every room, and the fuse box (spec lights-out); a map without them has no evening. */
  cords: LightSwitch[];
  fuseBox: LightSwitch | null;
  /** The cage (OpenSpec cage-rescue); only while it is switched on (src/shared/cage.ts). */
  cage?: CageSite;
  waypoints: Waypoint[];
  links: WaypointLink[];
  /** Search time by players in the round, where the map needs its own. */
  seekingMs?: (players: number) => number;
}
