// The first rounds on this device: the reveal stays longer and the line under the timer says what to do.
const ROUNDS_KEY = "nooks:rounds";
const REVEALED_KEY = "nooks:revealed";
export const NEWCOMER_ROUNDS = 3;

function read(s: () => Storage, key: string): string | null {
  try {
    return s().getItem(key);
  } catch {
    return null;
  }
}

function write(s: () => Storage, key: string, v: string): void {
  try {
    s().setItem(key, v);
  } catch {
    // private mode
  }
}

/** Counts a round started on this device; true while it is one of the first. */
export function startRound(): boolean {
  const n = Number(read(() => localStorage, ROUNDS_KEY)) || 0;
  if (n < NEWCOMER_ROUNDS) write(() => localStorage, ROUNDS_KEY, String(n + 1));
  return n < NEWCOMER_ROUNDS;
}

/** True once per round of a room in this tab: a reload does not replay the reveal. */
export function firstReveal(code: string, round: number): boolean {
  const id = `${code}:${round}`;
  if (read(() => sessionStorage, REVEALED_KEY) === id) return false;
  write(() => sessionStorage, REVEALED_KEY, id);
  return true;
}
