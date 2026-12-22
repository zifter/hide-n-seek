// Which rooms of the house a round opens (nooks-house-level). Every variant is a playable level of
// its own: a loop for the cat, two ways out of every room for a mouse, two mouse holes, and at least
// four cheese places 10 to 40 m from the nearest hole (test/shared/house.test.ts).
import type { RoomId } from "./types";

export type HouseSize = "S" | "M" | "L";

export interface HouseVariant {
  id: string;
  /** How much is open: S for 2-5 players, M for 6-8, L for 9-10. */
  size: HouseSize;
  rooms: readonly RoomId[];
  /** Where the cat starts, a key of CAT_STARTS. */
  cat: "hall" | "stairs" | "gallery" | "landing" | "vault" | "living";
  /** The two mouse holes, by the room they are in. */
  holes: readonly [RoomId, RoomId];
}

export const HOUSE_VARIANTS: readonly HouseVariant[] = [
  { id: "garden-flat", size: "S", rooms: ["living", "kitchen", "hall", "garden"], cat: "hall", holes: ["hall", "garden"] },
  { id: "pantry-flat", size: "S", rooms: ["living", "kitchen", "hall", "pantry"], cat: "hall", holes: ["hall", "living"] },
  { id: "garden-stairs", size: "S", rooms: ["living", "hall", "garden", "stairs"], cat: "stairs", holes: ["hall", "stairs"] },
  { id: "pantry-stairs", size: "S", rooms: ["kitchen", "hall", "pantry", "stairs"], cat: "stairs", holes: ["hall", "stairs"] },
  { id: "cellar", size: "S", rooms: ["hall", "stairs", "pantry", "boiler", "vault"], cat: "stairs", holes: ["hall", "vault"] },
  { id: "balcony", size: "S", rooms: ["hall", "garden", "stairs", "library", "landing"], cat: "gallery", holes: ["hall", "landing"] },
  { id: "chimney", size: "S", rooms: ["living", "hall", "garden", "library", "bedroom"], cat: "hall", holes: ["hall", "garden"] },
  { id: "bedrooms", size: "S", rooms: ["bedroom", "nursery", "bathroom", "landing", "library"], cat: "landing", holes: ["landing", "bathroom"] },
  { id: "gallery", size: "S", rooms: ["stairs", "landing", "library", "bedroom", "nursery"], cat: "gallery", holes: ["stairs", "landing"] },
  { id: "attic", size: "S", rooms: ["attic", "landing", "library", "stairs"], cat: "landing", holes: ["stairs", "attic"] },
  { id: "attic-nursery", size: "S", rooms: ["attic", "landing", "library", "bedroom", "nursery"], cat: "landing", holes: ["landing", "attic"] },
  { id: "chute", size: "S", rooms: ["nursery", "bathroom", "landing", "stairs", "vault", "boiler"], cat: "stairs", holes: ["stairs", "vault"] },
  { id: "ground", size: "M", rooms: ["living", "kitchen", "hall", "garden", "pantry", "stairs"], cat: "stairs", holes: ["hall", "stairs"] },
  { id: "ground-cellar", size: "M", rooms: ["living", "kitchen", "hall", "pantry", "stairs", "boiler", "vault"], cat: "stairs", holes: ["hall", "vault"] },
  { id: "garden-upper", size: "M", rooms: ["living", "hall", "garden", "stairs", "library", "landing", "bedroom"], cat: "gallery", holes: ["hall", "landing"] },
  { id: "upper-attic", size: "M", rooms: ["stairs", "landing", "library", "bedroom", "nursery", "bathroom", "attic"], cat: "gallery", holes: ["stairs", "attic"] },
  { id: "long-chute", size: "M", rooms: ["nursery", "bathroom", "landing", "stairs", "vault", "boiler", "pantry", "hall"], cat: "gallery", holes: ["landing", "vault"] },
  { id: "big-cellar", size: "L", rooms: ["living", "kitchen", "hall", "garden", "pantry", "stairs", "boiler", "vault"], cat: "stairs", holes: ["hall", "vault"] },
  { id: "big-upper", size: "L", rooms: ["living", "kitchen", "hall", "garden", "stairs", "library", "landing", "bedroom", "nursery", "bathroom"], cat: "gallery", holes: ["hall", "landing"] },
  { id: "big-attic", size: "L", rooms: ["hall", "garden", "stairs", "library", "landing", "bedroom", "nursery", "bathroom", "attic"], cat: "gallery", holes: ["hall", "attic"] },
];

/** Rooms whose art is in the game: a variant with any other room stays off in the live game. */
export const HOUSE_READY: ReadonlySet<RoomId> = new Set<RoomId>(["living", "kitchen", "hall"]);
export const readyVariants = (ready: ReadonlySet<RoomId> = HOUSE_READY): HouseVariant[] => HOUSE_VARIANTS.filter((v) => v.rooms.every((r) => ready.has(r)));
