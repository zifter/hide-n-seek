// The rules of a room that its host may change (OpenSpec room-settings). The server checks and applies them; the client shows
// them. Only what differs from the usual game is stored and sent, so a room with the defaults is the game without settings.
import { ROUND } from "./constants";
import type { Light } from "./lights";

export const SEEK_TIMES = ["short", "normal", "long"] as const;
/** The pause after a round: by itself, or so many seconds. */
export const PAUSES = ["auto", 5, 15, 30] as const;
export const LIGHT_RULES = ["usual", "day", "evening"] as const;

export type SeekTime = (typeof SEEK_TIMES)[number];
export type Pause = (typeof PAUSES)[number];
export type LightRule = (typeof LIGHT_RULES)[number];

export interface RoomRules {
  seek: SeekTime;
  pause: Pause;
  light: LightRule;
  echo: boolean;
  cage: boolean;
  shop: boolean;
}

export type RuleName = keyof RoomRules;

/** Exactly the game as it is without settings. */
export const DEFAULT_RULES: Readonly<RoomRules> = { seek: "normal", pause: "auto", light: "usual", echo: true, cage: true, shop: true };

export const RULE_NAMES = Object.keys(DEFAULT_RULES) as RuleName[];

const VALUES: { [K in RuleName]: readonly RoomRules[K][] } = { seek: SEEK_TIMES, pause: PAUSES, light: LIGHT_RULES, echo: [true, false], cage: [true, false], shop: [true, false] };

/** The rules of a room: what was chosen, and the default for the rest. */
export const rulesOf = (chosen?: Partial<RoomRules>): RoomRules => ({ ...DEFAULT_RULES, ...chosen });

/** What of `rules` differs from the defaults; undefined if nothing does. */
export function changedRules(rules: Partial<RoomRules>): Partial<RoomRules> | undefined {
  const changed = RULE_NAMES.filter((k) => rules[k] !== undefined && rules[k] !== DEFAULT_RULES[k]);
  return changed.length ? Object.fromEntries(changed.map((k) => [k, rules[k]])) : undefined;
}

/** The known rules with allowed values in `x`; everything else is dropped. Never trusts the shape. */
export function parseRules(x: unknown): Partial<RoomRules> {
  if (!x || typeof x !== "object") return {};
  const o = x as Record<string, unknown>;
  return Object.fromEntries(RULE_NAMES.filter((k) => Object.hasOwn(o, k) && (VALUES[k] as readonly unknown[]).includes(o[k])).map((k) => [k, o[k]]));
}

/** The seeking time by the rule, from the usual one for the house and the players, in whole 5 s. */
export function seekingTime(usualMs: number, seek: SeekTime): number {
  return seek === "normal" ? usualMs : Math.round((usualMs * ROUND.seekTimes[seek]) / 5000) * 5000;
}

/** The pause after a round when so many people are there to read the results, ms. */
export function pauseMs(pause: Pause, people: number): number {
  return pause === "auto" ? (people > 1 ? ROUND.resultsFriendsMs : ROUND.resultsAloneMs) : pause * 1000;
}

/** The light of a round on a map with lamps, where `usual` is what it would have by itself. */
export const lightBy = (rule: LightRule, usual: Light): Light => (rule === "usual" ? usual : rule);
