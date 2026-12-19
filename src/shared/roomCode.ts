import { ROOM } from "./constants";

/** Random integer in [0, n) from a source of uniform floats in [0, 1). */
export type Rng = () => number;

export function generateRoomCode(rng: Rng = Math.random): string {
  let code = "";
  for (let i = 0; i < ROOM.codeLength; i++) {
    code += ROOM.codeAlphabet[Math.floor(rng() * ROOM.codeAlphabet.length)];
  }
  return code;
}

/** Normalizes user input or a path segment to a room code, or null if it is not one. */
export function normalizeRoomCode(input: string): string | null {
  const code = input.trim().toUpperCase();
  if (code.length !== ROOM.codeLength) return null;
  for (const ch of code) if (!ROOM.codeAlphabet.includes(ch)) return null;
  return code;
}

/** Path form `/abcd` used by deep links (any case, any 4 Latin letters). */
export const DEEP_LINK_PATH = /^\/([A-Za-z]{4})$/;
