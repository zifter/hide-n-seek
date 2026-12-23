// The finale of a round (spec finale): when it begins and how fast the cat is in it. The client moves its cat by the same
// rule the Worker checks.
import { FINALE, MOVE } from "./constants";

/** How long the finale of a round lasts, ms. */
export const finaleMs = (seekingMs: number): number => (seekingMs < FINALE.shortBelowMs ? FINALE.shortMs : FINALE.ms);

/** Whether the finale that begins at `at` is on; `at` is null where there is none. */
export const inFinale = (at: number | null | undefined, now: number): boolean => at != null && now >= at;

/** The speed of the cat, m/s. */
export const catSpeed = (finale: boolean): number => MOVE.catSpeed * (finale ? FINALE.catSpeed : 1);

/** How far the cat may run in the `ms` before `now`, m: only the part of them in the finale counts at its speed. */
export function catWay(at: number | null, now: number, ms: number): number {
  const fast = at === null ? 0 : Math.max(0, Math.min(ms, now - at));
  return (catSpeed(false) * (ms - fast) + catSpeed(true) * fast) / 1000;
}
