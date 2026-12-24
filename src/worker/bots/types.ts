// What a bot brain sees and what it may do (spec bot-players). A percept is anonymous: kinds,
// poses and local track numbers, never player ids, roles beyond what shows, or room state.
import type { Box, Vec3 } from "../../shared/geom";
import type { BOT_LEVEL } from "../../shared/constants";
import type { UsableItem } from "../../shared/items";
import type { FlyingNet } from "../../shared/net-gun";
import type { LightsView } from "../../shared/lights";
import type { Difficulty, Phase } from "../../shared/protocol";

export interface Observation {
  kind: "mouse" | "cat";
  pos: Vec3;
  /** Where its body faces. */
  yaw: number;
  /** A number this bot gave the thing while it stayed in view; a new one after it was lost. */
  track: number;
  /** Which cat it is: each wears the colour of its player on the scarf. */
  who?: string;
  /** A mouse with cheese over its head. */
  cheese?: boolean;
  /** Just out of the cage: it blinks, and the net would not get it. */
  safe?: boolean;
}

/** What a bot knows of the cheese: what a person in its place would see on the screen. */
export interface CheesePercept {
  /** The HUD counter. */
  delivered: number;
  /** A mouse bot's own hands. */
  carrying: boolean;
  /** Pieces lying about; a mouse knows of all of them (their marks), a cat gets none here. */
  pieces: { id: string; pos: Vec3 }[];
  /** Cheese spots on the cat's screen now, with or without their piece. */
  spots: { id: string; full: boolean }[];
  /** Crumbs on the cat's screen, in no order that tells their age. */
  crumbs: Vec3[];
}

/**
 * A mug, slipper, cactus, book or jar on the cat's screen. A disguised mouse comes in the same form
 * as a real object (spec bot-players, anonymous perception): only what shows can tell them apart.
 */
export interface ObjectObservation {
  pos: Vec3;
  /** Where it faces. */
  yaw: number;
  box: Box;
  track: number;
  /** The wobble it is making now, by a number that says nothing about the object; null when it stands still. */
  wobble: number | null;
  /** A tail tip is in view, close enough to make out. */
  tail: boolean;
  /** It lies on its side after a prank: no mouse in disguise ever does. */
  lying?: boolean;
}

/** The numbers of a bot level (`BOT_LEVEL`). */
export type BotLevel = Record<keyof (typeof BOT_LEVEL)[Difficulty], number>;

/** The cat's items (spec room-economy), as the bot's own screen shows them. */
export interface ItemsPercept {
  /** What a cat bot still has to use. */
  have: Partial<Record<UsableItem, number>>;
  /** Traps: for a mouse bot those in its view. */
  traps: { id: string; pos: Vec3 }[];
  /** For a cat bot: the mice a popper shows it now, and the ones it is told sit in a trap or under a net. */
  shown: Vec3[];
  held: Vec3[];
  /** For a cat bot: its net gun can shoot. For a mouse bot: the nets it has seen on their way for a moment. */
  gunReady?: boolean;
  nets?: FlyingNet[];
}

/** The cat's echo (spec echolocation). */
export interface EchoPercept {
  /** A cat bot can call now. */
  ready: boolean;
  /** What a cat bot is shown at this moment: mice, and the middles of blurred spots. */
  found: { at: number; mice: Vec3[]; spots: Vec3[] }[];
  /** The last wave a mouse bot heard, by when it began, from where, and whether it went over it. */
  wave: { at: number; pos: Vec3; reached: boolean } | null;
}

/** The cage (OpenSpec cage-rescue): where it stands everybody knows. */
export interface CagePercept {
  /** How many mice are in it. */
  inside: number;
  /** A door that creaks, since when. */
  creak: number | null;
  /** A mouse bot could open it where it stands. */
  can: boolean;
  /** Since when it does. */
  opening: number | null;
}

export interface Percept {
  phase: Phase;
  /** Server time, ms. */
  now: number;
  self: { pos: Vec3; yaw: number; onGround: boolean };
  /** What is on the bot's screen for long enough to react to. */
  seen: Observation[];
  /** Objects a mouse could be, on a seeker bot's screen. */
  objects: ObjectObservation[];
  /** A mouse bot's own disguise: on, and whether it could put one on here now. */
  mask: { on: boolean; ready: boolean };
  /** Mice left in play (the HUD counter everyone sees). */
  miceLeft: number;
  difficulty: Difficulty;
  /** The level fitted to this room and map; the difficulty's own values without it. */
  level?: BotLevel;
  /** Where objects took off or landed near enough for a seeker bot to hear: real ones never hop. */
  knocks?: Vec3[];
  /** The lamps of the lit room a seeker bot is in go down: which time, and the floor below them. */
  dim?: { id: number; pos: Vec3 };
  /** Hiding spots where a mouse bot can see another mouse, a person's, sitting. */
  taken?: string[];
  cheese?: CheesePercept;
  /** An evening round: what every client is told of the lamps, and the cord or fuse box it could pull where it stands. */
  lights?: LightsView & { cord: string | null };
  /** In a room with coins, during seeking. */
  items?: ItemsPercept;
  /** The finale is on. */
  finale?: boolean;
  /** During seeking, while the cat has its echo. */
  echo?: EchoPercept;
  /** During seeking, in a round with the cage. */
  cage?: CagePercept;
  /** How long the round still goes on, ms. */
  left?: number;
  /** In the mode Infection. */
  infection?: boolean;
  /** For a cat bot there: the other cats in its view, and how fast it may run, as a share of the first cat's speed. */
  cats?: Vec3[];
  speed?: number;
}

export interface Intent {
  vx: number;
  vz: number;
  jump: boolean;
  yaw: number;
  swing: boolean;
  /** Up or down, while it swings: where the hoop comes down. */
  pitch?: number;
  /** Put the disguise on or take it off. */
  mask?: boolean;
  /** The angle of the object it becomes, from the way the real one faces; not taken where it does not fit. */
  turn?: number;
  /** Take this piece of cheese (every tick until it is taken), or put down the one it carries. */
  take?: string;
  drop?: boolean;
  /** Pull this light cord, or the lever of the fuse box. */
  pull?: string;
  /** Open the cage (every tick until it is open). */
  open?: boolean;
  /** Call the echo. */
  echo?: boolean;
  /** Put down a trap, throw a popper or shoot a net, that way. */
  use?: { item: UsableItem; yaw: number; pitch: number };
}
