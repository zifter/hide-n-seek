import { ROOM } from "./constants";

/** A source of uniform floats in [0, 1). */
export type Rng = () => number;

export function generateRoomCode(rng: Rng = Math.random): string {
  let code = "";
  for (let i = 0; i < ROOM.codeLength; i++) code += ROOM.codeAlphabet[Math.floor(rng() * ROOM.codeAlphabet.length)];
  return code;
}

/** Normalizes user input or a path segment to a room code, or null if it is not one. */
export function normalizeRoomCode(input: string): string | null {
  const code = input.trim().toUpperCase();
  if (code.length !== ROOM.codeLength) return null;
  for (const ch of code) if (!ROOM.codeAlphabet.includes(ch)) return null;
  return code;
}

/** What a sentence leaves at the end of a link or a code: punctuation, slashes, spaces. */
const TRAIL = /[\p{P}\p{Cf}\s>]+$/u;

/** A room code as it may be pasted, with what a sentence leaves behind it. The code itself is checked as strictly as ever. */
export const pastedRoomCode = (text: string): string | null => normalizeRoomCode(text.replace(TRAIL, ""));

/** The four letters (any case, any Latin ones) of a room link's path `/abcd`, also with something of a sentence behind them; else null. */
export function deepLinkLetters(path: string): string | null {
  let text = path;
  try {
    text = decodeURIComponent(path);
  } catch {
    // not an encoding: as it is
  }
  return /^\/([A-Za-z]{4})$/.exec(text.replace(TRAIL, ""))?.[1] ?? null;
}
