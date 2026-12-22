// The first rounds on this device: the reveal stays longer and the line under the timer says what to do.
const ROUNDS_KEY = "nooks:rounds";
const REVEALED_KEY = "nooks:revealed";
const HELPED_KEY = "nooks:helped";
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
export function startRound(code: string, round: number): boolean {
  const n = Number(read(() => localStorage, ROUNDS_KEY)) || 0;
  if (n >= NEWCOMER_ROUNDS) return false;
  write(() => localStorage, ROUNDS_KEY, String(n + 1));
  write(() => sessionStorage, HELPED_KEY, `${code}:${round}`);
  return true;
}

/** Whether this round is one of the first, also after a reload in the middle of it. */
export function helped(code: string, round: number): boolean {
  return read(() => sessionStorage, HELPED_KEY) === `${code}:${round}`;
}

/** True once per round of a room in this tab: a reload does not replay the reveal. */
export function firstReveal(code: string, round: number): boolean {
  const id = `${code}:${round}`;
  if (read(() => sessionStorage, REVEALED_KEY) === id) return false;
  write(() => sessionStorage, REVEALED_KEY, id);
  return true;
}
