// The bot level contract check (add-solo-bots D4), shared by the Worker entry (solo creation,
// /api/features) and the Room (bots in a room run only on a level that passed it).
import { stampMatches } from "../shared/level/hash";
import { DEFAULT_LEVEL, LEVELS } from "../shared/level/levels";
import { structuralChecks } from "../shared/level/validate";
import { KITCHEN_PILOT_LIMITS } from "../shared/level/kitchen-pilot";
import { STAMP_SOURCE_HASH } from "../shared/level/stamp-sources.gen";

/**
 * Bots run only on level data that passed the contract in CI (add-solo-bots D4): at the first room
 * that needs bots, the Worker recomputes the level and physics hashes of what it bundled, compares
 * them with the committed stamp, and runs the cheap structural checks. Cached per isolate.
 */
const botLevelChecks = new Map<string, Promise<{ ok: boolean; reason?: string }>>();
export function checkBotLevel(levelId: string = DEFAULT_LEVEL): Promise<{ ok: boolean; reason?: string }> {
  let check = botLevelChecks.get(levelId);
  if (check) return check;
  check = (async () => {
    const l = LEVELS[levelId];
    if (!l) return { ok: false, reason: `unknown level ${levelId}` };
    const stamp = await stampMatches(l.def, l.stamp, STAMP_SOURCE_HASH[levelId]);
    if (!stamp.ok) return stamp;
    const issues = structuralChecks(l.def, KITCHEN_PILOT_LIMITS);
    return issues.length ? { ok: false, reason: `${issues.length} structural issue(s): ${issues[0]!.message}` } : { ok: true };
  })();
  botLevelChecks.set(levelId, check);
  return check;
}

/** Tests only: forget the cached check. */
export function resetBotLevelCheck(): void {
  botLevelChecks.clear();
}

