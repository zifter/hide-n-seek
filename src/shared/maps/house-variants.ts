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
  { id: "cellar", size: "S", rooms: ["hall", "stairs", "pantry", "boiler", "vault"], cat: "vault", holes: ["hall", "stairs"] },
  { id: "balcony", size: "S", rooms: ["hall", "garden", "stairs", "library", "landing"], cat: "gallery", holes: ["hall", "landing"] },
  { id: "chimney", size: "S", rooms: ["living", "hall", "garden", "library", "bedroom"], cat: "hall", holes: ["hall", "garden"] },
  { id: "bedrooms", size: "S", rooms: ["bedroom", "nursery", "bathroom", "landing", "library"], cat: "landing", holes: ["landing", "bathroom"] },
  { id: "gallery", size: "S", rooms: ["stairs", "landing", "library", "bedroom", "nursery"], cat: "gallery", holes: ["stairs", "landing"] },
  { id: "attic", size: "S", rooms: ["attic", "landing", "library"], cat: "landing", holes: ["landing", "attic"] },
  { id: "ground", size: "M", rooms: ["living", "kitchen", "hall", "garden", "pantry", "stairs"], cat: "stairs", holes: ["hall", "stairs"] },
  { id: "kitchen-cellar", size: "M", rooms: ["kitchen", "hall", "pantry", "stairs", "boiler", "vault"], cat: "vault", holes: ["hall", "stairs"] },
  { id: "garden-upper", size: "M", rooms: ["living", "hall", "garden", "stairs", "library", "landing", "bedroom"], cat: "gallery", holes: ["hall", "landing"] },
  { id: "attic-nursery", size: "M", rooms: ["attic", "landing", "library", "bedroom", "nursery"], cat: "landing", holes: ["landing", "attic"] },
  { id: "long-chute", size: "M", rooms: ["nursery", "bathroom", "landing", "stairs", "vault", "boiler", "pantry", "hall"], cat: "gallery", holes: ["landing", "vault"] },
  { id: "big-cellar", size: "L", rooms: ["living", "kitchen", "hall", "garden", "pantry", "stairs", "boiler", "vault"], cat: "stairs", holes: ["hall", "vault"] },
  { id: "big-upper", size: "L", rooms: ["living", "kitchen", "hall", "garden", "stairs", "library", "landing", "bedroom", "nursery", "bathroom"], cat: "gallery", holes: ["hall", "landing"] },
  { id: "big-attic", size: "L", rooms: ["hall", "garden", "stairs", "library", "landing", "bedroom", "nursery", "bathroom", "attic"], cat: "gallery", holes: ["hall", "attic"] },
];

/** Rooms whose art is in the game: a variant with any other room stays off in the live game. */
export const HOUSE_READY: ReadonlySet<RoomId> = new Set<RoomId>(["living", "kitchen", "hall", "garden", "pantry", "stairs", "boiler", "vault", "landing", "bedroom", "nursery", "bathroom", "library", "attic"]);
export const readyVariants = (ready: ReadonlySet<RoomId> = HOUSE_READY): HouseVariant[] => HOUSE_VARIANTS.filter((v) => v.rooms.every((r) => ready.has(r)));

/** The size for the players in the round (seeker included). */
export function houseSizeFor(players: number): HouseSize {
  return players <= 5 ? "S" : players <= 8 ? "M" : "L";
}

/** The map id of a variant, as `houseById` takes it. */
export const houseId = (v: Pick<HouseVariant, "id">): string => `house-${v.id}`;

/**
 * The map id for a round, or null while no variant of that size has all its art. The variants of a
 * size come in a random order fixed by the room's seed, all of them once before any comes again;
 * the next turn has another order and does not start with the variant just played.
 */
export function nextHouse(players: number, round: number, seed: number, ready: Iterable<RoomId> = HOUSE_READY): string | null {
  const size = houseSizeFor(players);
  const pool = readyVariants(new Set(ready)).filter((v) => v.size === size);
  if (!pool.length) return null;
  const nth = Math.max(0, Math.floor(round) || 0);
  const turn = Math.floor(nth / pool.length);
  const order = shuffled(pool, seed, turn);
  if (turn > 0 && order.length > 1 && order[0] === lastOf(pool, seed, turn - 1)) order.push(order.shift()!);
  return houseId(order[nth % pool.length]!);
}

/** The variant that ends a turn. Moving the first one to the end changes it, so turns are walked from the start. */
function lastOf(pool: readonly HouseVariant[], seed: number, turn: number): HouseVariant {
  let last: HouseVariant | null = null;
  for (let t = 0; t <= turn; t++) {
    const order = shuffled(pool, seed, t);
    last = order[0] === last ? order[0]! : order[order.length - 1]!;
  }
  return last!;
}

function shuffled(pool: readonly HouseVariant[], seed: number, turn: number): HouseVariant[] {
  const out = [...pool];
  let x = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(turn + 1, 0xc2b2ae35)) >>> 0 || 1;
  for (let i = out.length - 1; i > 0; i--) {
    for (const s of [13, -17, 5]) x = (s > 0 ? x ^ (x << s) : x ^ (x >>> -s)) >>> 0;
    const j = x % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
