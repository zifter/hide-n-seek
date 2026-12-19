import { PALETTE, ROOM } from "./constants";

// Control, zero-width, bidi and line/paragraph separator characters.
const CONTROL_CHARS = new RegExp("[\\u0000-\\u001f\\u007f-\\u009f\\u200b-\\u200f\\u2028-\\u202e\\u2060-\\u206f\\ufeff]", "g");

/** Trims, removes control characters, collapses whitespace, and caps to 16 characters. */
export function sanitizeName(raw: string): string {
  const cleaned = raw.replace(/\s+/g, " ").replace(CONTROL_CHARS, "").replace(/ +/g, " ").trim();
  return [...cleaned].slice(0, ROOM.nameMaxLength).join("").trim();
}

/** Makes a name unique (case-insensitive) by appending a number, staying within 16 characters. */
export function dedupeName(name: string, taken: Iterable<string>): string {
  const lower = new Set([...taken].map((n) => n.toLowerCase()));
  if (!lower.has(name.toLowerCase())) return name;
  for (let i = 2; ; i++) {
    const suffix = ` ${i}`;
    const base = [...name].slice(0, ROOM.nameMaxLength - suffix.length).join("").trimEnd();
    const candidate = `${base}${suffix}`;
    if (!lower.has(candidate.toLowerCase())) return candidate;
  }
}

export function isValidColor(color: unknown): color is number {
  return typeof color === "number" && Number.isInteger(color) && color >= 0 && color < PALETTE.length;
}

export function takenColors(players: Iterable<{ color: number }>): number[] {
  return [...new Set([...players].map((p) => p.color))].sort((a, b) => a - b);
}

/**
 * Whether one more non-ticket player fits. While the host ticket is live and unused, one of
 * the 10 places stays reserved for the creator.
 */
export function hasRoomFor(playerCount: number, ticketLive: boolean, joiningWithTicket: boolean): boolean {
  const reserved = ticketLive && !joiningWithTicket ? 1 : 0;
  return playerCount + reserved < ROOM.maxPlayers;
}
