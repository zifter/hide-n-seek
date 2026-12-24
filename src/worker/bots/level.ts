// The bot level of one round: `BOT_LEVEL` is tuned for a few mice on a small map, this fits it to the
// room (spec bot-players). More mice are found by chance more often, so the cat reacts slower. On a map
// with a long way round it is brisker and surer, and mouse bots wait longer before they go for cheese.
import { BOT_LEVEL, BOT_PACK, BOT_ROOM } from "../../shared/constants";
import type { MapDef } from "../../shared/maps/types";
import { routesFrom } from "../../shared/nav";
import type { Difficulty } from "../../shared/protocol";
import { spotView } from "./brain";
import type { BotLevel } from "./types";

const ways = new WeakMap<MapDef, number>();

/** How far a cat walks to look at every hiding spot, always going to the nearest one left, m; worked out once per map. */
export function wayRound(map: MapDef): number {
  const known = ways.get(map);
  if (known !== undefined) return known;
  const left = new Set(map.hidingSpots.map((s) => spotView(map, s)).filter((id): id is string => id !== null));
  let at = [...left][0];
  let way = 0;
  while (at !== undefined) {
    left.delete(at);
    const { dist } = routesFrom(map, "cat", at);
    let next: string | undefined;
    for (const id of left) if ((dist.get(id) ?? Infinity) < (next === undefined ? Infinity : dist.get(next)!)) next = id;
    if (next !== undefined) way += dist.get(next)!;
    at = next;
  }
  ways.set(map, way);
  return way;
}

/** The level for a round with `mice` mice on this map. */
export function levelFor(map: MapDef, mice: number, difficulty: Difficulty): BotLevel {
  const base = BOT_LEVEL[difficulty];
  const { cage, crowd, far } = BOT_ROOM;
  const way = Math.max(0, (wayRound(map) - far.from) / (far.full - far.from));
  const long = Math.min(1, way) * far.share[difficulty];
  const to = (value: number, factor: number) => value * (1 + (factor - 1) * long);
  const full = Math.max(0, Math.min(1, (mice / map.hidingSpots.length - crowd.from) / (crowd.full - crowd.from)));
  const slower = 1 + full * crowd.reaction;
  const twice = map.cage ? Math.max(0, Math.min(1, (mice - cage.from) / (cage.full - cage.from))) : 0;
  const surer = (factor: number) => 1 + (factor - 1) * twice;
  const chances = (chance: number) => chance + (1 - chance) * (1 - (1 - chance) ** ((far.notice - 1) * long));
  return {
    ...base,
    reactionMs: to(base.reactionMs, far.reaction) * slower * surer(cage.reaction),
    swingDelayMs: to(base.swingDelayMs, far.swingDelay) * slower * surer(cage.swingDelay),
    aimErrorDeg: to(base.aimErrorDeg, far.aim) * surer(cage.aim),
    patienceMs: to(base.patienceMs, far.patience),
    searchSpeed: base.searchSpeed + (Math.max(base.searchSpeed, far.searchSpeed) - base.searchSpeed) * long,
    chaseSpeed: base.chaseSpeed + (Math.max(base.chaseSpeed, far.chaseSpeed) - base.chaseSpeed) * long,
    wobbleNotice: chances(base.wobbleNotice),
    tailNotice: chances(base.tailNotice),
    lookMs: to(base.lookMs, far.look) * surer(cage.look),
    cheeseCalmMs: base.cheeseCalmMs * (1 + (far.cheeseCalm - 1) * Math.min(far.cheeseMost, way)),
    rescueCalmMs: base.rescueCalmMs * surer(cage.calm[difficulty]),
  };
}

/** The level of each cat bot when there are `cats` of them (Infection): together they find a mouse soon enough. */
export function packLevel(level: BotLevel, cats: number, difficulty: Difficulty): BotLevel {
  const { reaction, swingDelay, look } = BOT_PACK.ease[difficulty];
  const more = Math.max(0, cats - 1);
  return { ...level, reactionMs: level.reactionMs * (1 + reaction * more), swingDelayMs: level.swingDelayMs * (1 + swingDelay * more), lookMs: level.lookMs * (1 + look * more) };
}
