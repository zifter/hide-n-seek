// The mode Infection (OpenSpec infection-mode): a caught mouse turns into a cat, the last mouse wins. What both sides know of it.
import { INFECTION } from "./constants";
import { catWay } from "./finale";

/** Until when a mouse that turned into a cat at `turned` can neither move nor swing, server ms. */
export const turnedUntil = (turned: number): number => turned + INFECTION.turnMs;

/** How far a cat may run in the `ms` before `now`, m: as `catWay`, and a new cat at its own speed. */
export const catWayOf = (turned: boolean, finaleAt: number | null, now: number, ms: number): number => catWay(finaleAt, now, ms) * (turned ? INFECTION.newCatSpeed : 1);
