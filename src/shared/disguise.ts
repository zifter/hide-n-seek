// Hider disguise rules (hider-disguise, design D15). Pure; the room server is authoritative.
import { BODY, DISGUISE, PROP_SIZE, type BodyDims, type PropKind } from "./constants";
import type { Box, GameMap, PropInstance, Vec3 } from "./map";
import { propSamples } from "./los";
import type { DisguiseState, HiderRound } from "./state";

/** Settles lazily arriving charges. Mutates h. */
export function settleCharges(h: HiderRound, now: number): void {
  while (h.charges < h.cap && h.nextChargeAt !== null && now >= h.nextChargeAt) {
    h.charges++;
    h.nextChargeAt = h.charges < h.cap ? h.nextChargeAt + DISGUISE.rechargeMs : null;
  }
  if (h.charges >= h.cap) h.nextChargeAt = null;
}

/** Spends one charge; a new one arrives 60 s after this use. */
export function spendCharge(h: HiderRound, now: number): void {
  h.charges--;
  h.nextChargeAt = now + DISGUISE.rechargeMs;
}

/** A cheese delivery adds one charge up to the cap and does not touch a running timer. */
export function addCharge(h: HiderRound): void {
  h.charges = Math.min(h.cap, h.charges + 1);
  if (h.charges >= h.cap) h.nextChargeAt = null;
}

/** Nearest real prop within the pick range, or null. */
export function nearestProp(map: Pick<GameMap, "props">, pos: Vec3): PropInstance | null {
  let best: PropInstance | null = null;
  let bestD: number = DISGUISE.pickRange;
  for (const p of map.props) {
    const d = Math.hypot(p.pos[0] - pos[0], p.pos[1] - pos[1], p.pos[2] - pos[2]);
    if (d <= bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** Conservative world AABB of a prop box (bottom center at pos, rotated by yaw). */
export function propAabb(kind: PropKind, pos: Vec3, yaw: number): Box {
  const [sx, sy, sz] = PROP_SIZE[kind];
  const c = Math.abs(Math.cos(yaw));
  const s = Math.abs(Math.sin(yaw));
  const hx = (sx * c + sz * s) / 2;
  const hz = (sx * s + sz * c) / 2;
  return { tag: "furniture", min: [pos[0] - hx, pos[1], pos[2] - hz], max: [pos[0] + hx, pos[1] + sy, pos[2] + hz] };
}

export function boxesOverlap(a: Box, b: Box): boolean {
  return a.min[0] < b.max[0] && a.max[0] > b.min[0] && a.min[1] < b.max[1] && a.max[1] > b.min[1] && a.min[2] < b.max[2] && a.max[2] > b.min[2];
}

export interface OtherDisguise {
  id: string;
  prop: PropKind;
  pos: Vec3;
  yaw: number;
}

/** True if a disguise box at pos would overlap a real prop or another disguised hider. */
export function disguiseOverlaps(map: Pick<GameMap, "props">, kind: PropKind, pos: Vec3, yaw: number, others: readonly OtherDisguise[]): boolean {
  const mine = propAabb(kind, pos, yaw);
  for (const p of map.props) if (boxesOverlap(mine, propAabb(p.kind, p.pos, p.yaw))) return true;
  for (const o of others) if (boxesOverlap(mine, propAabb(o.prop, o.pos, o.yaw))) return true;
  return false;
}

export type DisguiseError = "no_charge" | "nothing_near" | "no_room" | "busy" | "carrying" | "not_allowed";

export interface DisguiseRequest {
  h: HiderRound;
  pos: Vec3;
  yaw: number;
  now: number;
  carrying: boolean;
  others: readonly OtherDisguise[];
  /** Per-disguise flaw seed (from the round seed). */
  flawSeed?: number;
}

/**
 * Validates and applies a transform. On success the charge is spent and the change lock set.
 * On failure nothing changes.
 */
export function tryDisguise(map: Pick<GameMap, "props">, req: DisguiseRequest): { ok: true; disguise: DisguiseState } | { ok: false; error: DisguiseError } {
  const { h, pos, now } = req;
  settleCharges(h, now);
  if (h.disguise || now < h.changingUntil) return { ok: false, error: "busy" };
  if (req.carrying) return { ok: false, error: "carrying" };
  const prop = nearestProp(map, pos);
  if (!prop) return { ok: false, error: "nothing_near" };
  if (h.charges < 1) return { ok: false, error: "no_charge" };
  if (disguiseOverlaps(map, prop.kind, pos, req.yaw, req.others)) return { ok: false, error: "no_room" };
  spendCharge(h, now);
  h.changingUntil = now + DISGUISE.changeLockMs;
  h.disguise = { prop: prop.kind, source: prop.id, since: now, yaw: req.yaw, ...(prop.variant ? { variant: prop.variant } : {}), ...(req.flawSeed !== undefined ? { flaw: req.flawSeed } : {}) };
  return { ok: true, disguise: h.disguise };
}

export function tryUndisguise(h: HiderRound, now: number): boolean {
  if (!h.disguise || now < h.changingUntil) return false;
  h.disguise = null;
  h.changingUntil = now + DISGUISE.changeLockMs;
  return true;
}

/** Ends every disguise older than 45 s. Returns the ids that returned. */
export function settleDisguises(hiders: Record<string, HiderRound>, now: number): string[] {
  const out: string[] = [];
  for (const [id, h] of Object.entries(hiders)) {
    if (h.disguise && now >= h.disguise.since + DISGUISE.maxMs) {
      h.disguise = null;
      h.changingUntil = Math.max(h.changingUntil, now);
      out.push(id);
    }
  }
  return out;
}

/** Disguised movement collides as the mouse body, so returning to mouse form always fits. */
export const DISGUISED_DIMS: BodyDims = { radius: BODY.hider.radius, height: BODY.hider.height };

/** Sample points for the net: the prop box when disguised. */
export function disguiseSamples(d: DisguiseState, pos: Vec3): Vec3[] {
  return propSamples(pos, d.prop, d.yaw);
}
