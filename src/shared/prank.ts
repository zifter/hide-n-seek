// Ghost pranks (ghost-spectators, design D16). The server picks a random free interactive object
// within 2 m; per-ghost and room-wide cooldowns; objects mid-animation are locked.
import { ECONOMY, PRANK } from "./constants";
import { interactiveObjects, type GameMap, type InteractiveRef, type Vec3 } from "./map";
import type { ObjState, PrankAnim, Trap, Volatile } from "./volatile";

export function objState(vol: Volatile, id: string): ObjState {
  return (vol.objects[id] ??= { busyUntil: 0, fallenUntil: 0, count: 0, last: null });
}

export interface PrankCandidate {
  id: string;
  kind: InteractiveRef["kind"] | "trap";
}

const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Interactive objects (and armed traps, if this ghost may still disarm one) within range and free. */
export function prankCandidates(map: GameMap, vol: Volatile, ghostId: string, pos: Vec3, now: number, traps: readonly Trap[] = []): PrankCandidate[] {
  const out: PrankCandidate[] = [];
  for (const o of interactiveObjects(map)) {
    if (dist(o.pos, pos) > PRANK.range) continue;
    const s = vol.objects[o.id];
    if (s && (s.busyUntil > now || s.fallenUntil > now)) continue;
    out.push({ id: o.id, kind: o.kind });
  }
  if ((vol.ghostDisarms[ghostId] ?? 0) < ECONOMY.trapDisarmsPerGhost) {
    for (const t of traps) if (dist(t.pos, pos) <= PRANK.range) out.push({ id: t.id, kind: "trap" });
  }
  return out;
}

export type PrankError = "cooldown" | "room_cooldown" | "nothing_near";

export interface PrankResult {
  id: string;
  kind: PrankCandidate["kind"];
  anim: PrankAnim;
  startAt: number;
  until: number;
}

export function animDuration(anim: PrankAnim): number {
  switch (anim) {
    case "wobble":
      return PRANK.propWobbleMs;
    case "fall":
      return PRANK.propFallMs;
    case "swing":
      return PRANK.doorSwingMs;
    case "flicker":
      return PRANK.lampFlickerMs;
    case "snap":
      return 300;
  }
}

/**
 * Validates and applies a prank. A request rejected by the room cooldown does not start the
 * ghost's own cooldown. `rng` picks the target among candidates.
 */
export function tryPrank(
  map: GameMap,
  vol: Volatile,
  ghostId: string,
  pos: Vec3,
  now: number,
  rng: () => number,
  traps: readonly Trap[] = [],
): { ok: true; prank: PrankResult } | { ok: false; error: PrankError; retryAt?: number } {
  const own = vol.ghostCooldown[ghostId] ?? -Infinity;
  if (now < own) return { ok: false, error: "cooldown", retryAt: own };
  const cands = prankCandidates(map, vol, ghostId, pos, now, traps);
  if (!cands.length) return { ok: false, error: "nothing_near" };
  if (now < vol.roomPrankAt + PRANK.roomCooldownMs) return { ok: false, error: "room_cooldown", retryAt: vol.roomPrankAt + PRANK.roomCooldownMs };
  const c = cands[Math.min(cands.length - 1, Math.floor(rng() * cands.length))]!;
  vol.ghostCooldown[ghostId] = now + PRANK.ghostCooldownMs;
  vol.roomPrankAt = now;
  if (c.kind === "trap") {
    vol.ghostDisarms[ghostId] = (vol.ghostDisarms[ghostId] ?? 0) + 1;
    return { ok: true, prank: { id: c.id, kind: "trap", anim: "snap", startAt: now, until: now + animDuration("snap") } };
  }
  const s = objState(vol, c.id);
  const anim: PrankAnim = c.kind === "door" ? "swing" : c.kind === "lamp" ? "flicker" : s.count % 2 === 0 ? "wobble" : "fall";
  s.count++;
  const until = now + animDuration(anim);
  s.busyUntil = until;
  if (anim === "fall") s.fallenUntil = until + PRANK.fallenResetMs;
  s.last = { anim, startAt: now };
  return { ok: true, prank: { id: c.id, kind: c.kind, anim, startAt: now, until } };
}

/** Object states that matter to a joiner: fallen props and running animations. */
export function activeObjects(vol: Volatile, now: number): { id: string; anim: PrankAnim; startAt: number }[] {
  const out: { id: string; anim: PrankAnim; startAt: number }[] = [];
  for (const [id, s] of Object.entries(vol.objects)) {
    if (s.last && (s.busyUntil > now || s.fallenUntil > now)) out.push({ id, anim: s.last.anim, startAt: s.last.startAt });
  }
  return out;
}
