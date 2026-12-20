// The level description format (redesign-house-level design D10). One `LevelDef` is the source
// for the compiler, the validator, the bots' LevelAdapter (add-solo-bots D4) and the art dresser
// (rich-house-art D4). All positions are world space [x, y, z]; footprints (`rect`) are world
// [x0, z0, x1, z1]; instance `y` ranges are relative to the zone floor.
import type { PropKind } from "../constants";
import type { Vec3 } from "../map";

export type { Vec3 };
export type Rect = [number, number, number, number];
export type ZoneId = string;
export type FloorId = string;
/** L = attic round, LG = garden round (9-10 players, alternating by round number). */
export type TierId = "S" | "M" | "L" | "LG";
/** Zone class; gates are named after the class behind them. */
export type ZoneTier = "core" | "upper" | "upper-west" | "attic" | "garden";
export type Body = "mouse" | "seeker";
export type Move = "walk" | "jump" | "drop";
export type SpotTag = "under" | "behind" | "inside" | "high" | "dark" | "prop-cluster";
export type SpotKind = "hide" | "cheese" | "hole" | "hiderSpawn" | "seekerSpawn";
export type SpotQuality = "obvious" | "clever" | "risky";
export type InstanceShape = "block" | "table" | "raised" | "shelves" | "steps" | "hang" | "bush";
export type InstanceTag = "landmark" | "perch" | "step" | "soft";
export type OpeningKind = "door" | "arch" | "mouseGap" | "floorSlot" | "chute" | "gate" | "window";

export const TIER_IDS: readonly TierId[] = ["S", "M", "L", "LG"];
export const SPOT_TAGS: readonly SpotTag[] = ["under", "behind", "inside", "high", "dark", "prop-cluster"];
export const MOVES: readonly Move[] = ["walk", "jump", "drop"];

export interface Roof {
  ridgeZ: number;
  ridgeH: number;
  eaveH: number;
  eaveZ: [number, number];
}

export interface FloorDef {
  id: FloorId;
  y: number;
  ceiling: number;
  roof?: Roof;
}

export interface TierDef {
  id: TierId;
  players: [number, number];
  opens: ZoneTier[];
}

export interface ZoneDef {
  id: ZoneId;
  floor: FloorId;
  tier: ZoneTier;
  name: { en: string; ru: string };
  /** 2D footprint used for walls. */
  rect: Rect;
  /** Disjoint 3D boxes (union); every node and spot lies in exactly one zone. */
  bounds: { min: Vec3; max: Vec3 }[];
  /** Symmetric. */
  neighbours: ZoneId[];
  /** Lighting mood tag for the art ("dark" moods halve bot view range). */
  mood: string;
}

export interface InstanceDef {
  id: string;
  zone: ZoneId;
  artId: string;
  variant: string;
  /** pos = bottom centre, world space. */
  transform: { pos: Vec3; yaw: number; size: Vec3 };
  /** false = decor only (no collider). */
  solid: boolean;
  colliders: "auto" | string[];
  shape: InstanceShape;
  rect: Rect;
  y: [number, number];
  levels?: number[];
  ascend?: "+x" | "-x" | "+z" | "-z";
  tags?: InstanceTag[];
  label?: string;
  /** Surface velocity of a block's top face in m/s along x and z: a belt (add-halt-s-tier D6). */
  surface?: [number, number];
}

export interface OpeningDef {
  id: string;
  kind: OpeningKind;
  floor: FloorId;
  wall?: "x" | "z";
  /** For wall "x" the wall is the line x = at; for "z" the line z = at. */
  at?: number;
  /** Extent along the wall. */
  span?: [number, number];
  rect?: Rect;
  gate?: ZoneTier;
  sill?: number;
  top?: number;
  note?: string;
}

export interface StairDef {
  id: string;
  floor: FloorId;
  rect: Rect;
  up: "N" | "S" | "E" | "W";
  from: number;
  to: number;
  steps: number;
}

export interface PropDef {
  id: string;
  zone: ZoneId;
  kind: PropKind;
  artId: string;
  variant: string;
  pos: Vec3;
  yaw: number;
}

export interface LampDef {
  id: string;
  zone: ZoneId;
  pos: Vec3;
  artId: string;
}

export interface SpotDef {
  id: string;
  kind: SpotKind;
  zone: ZoneId;
  pos: Vec3;
  node?: string;
  yaw?: number;
  tags?: SpotTag[];
  exposure?: number;
  capacity?: 1 | 2 | 3;
  quality?: SpotQuality;
  /** Instance ids that make the cover (art D4). */
  cover?: string[];
  label?: string;
}

export interface NavNode {
  id: string;
  pos: Vec3;
  zone: ZoneId;
}

export interface NavMove {
  from: string;
  to: string;
  move: Move;
  bodies: Body[];
  carrierOk: boolean;
  gate?: ZoneTier;
}

export interface LevelDef {
  id: string;
  version: number;
  formatVersion: 1;
  /** sha256 of the canonical JSON without hash and stamp (generated). */
  hash?: string;
  /** Contract stamp (bots D4): level hash + physics hash + contract version (generated, CI). */
  stamp?: string;
  floors: FloorDef[];
  tiers: TierDef[];
  zones: ZoneDef[];
  instances: InstanceDef[];
  openings: OpeningDef[];
  stairs: StairDef[];
  props: PropDef[];
  lamps: LampDef[];
  spots: SpotDef[];
  nav: { nodes: NavNode[]; moves: NavMove[] };
}
