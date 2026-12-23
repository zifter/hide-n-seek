// The finale of a round (spec finale): when it begins and how fast the cat is in it. The client moves its cat by the same
// rule the Worker checks.
import { FINALE, MOVE } from "./constants";

/** How long the finale of a round lasts, ms. */
export const finaleMs = (seekingMs: number): number => (seekingMs < FINALE.shortBelowMs ? FINALE.shortMs : FINALE.ms);

/** Whether the finale that begins at `at` is on; `at` is null where there is none. */
export const inFinale = (at: number | null | undefined, now: number): boolean => at != null && now >= at;

/** The speed of the cat, m/s. */
export const catSpeed = (finale: boolean): number => MOVE.catSpeed * (finale ? FINALE.catSpeed : 1);
