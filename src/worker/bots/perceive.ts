// Bot perception (spec bot-players, perception is screen-filtered and anonymous). The seeker bot
// sees what its first-person camera would show: inside the horizontal field of view, within the
// difficulty's view range, with a clear line from its eye to some point of the mouse's body, and
// only after it stayed in view for the reaction time. It looks level, but down at a mouse right before
// its feet. Milestone 1 simplifications (design D8):
// the 6 px size test is replaced by the view range; a mouse bot sees the cat all around (its
// third-person camera turns freely) within its view range.
import { BOT_LEVEL, BOT_TUNING, BOT_VIEW_HALF_DEG, BOT_VIEW_HALF_V_DEG, BODY, DISGUISE } from "../../shared/constants";
import type { Box, Vec3 } from "../../shared/geom";
import { lineOfSight } from "../../shared/los";
import { boxSamples, mouseSamples } from "../../shared/net-check";
import type { Difficulty, Phase } from "../../shared/protocol";
import type { ObjectObservation, Observation } from "./types";

export interface Seeable {
  id: string;
  kind: "mouse" | "cat";
  pos: Vec3;
  yaw?: number;
  /** How many reaction times it takes to notice it (1 if not given). */
  notice?: number;
  /** It sits still in plain view near the cat: what was seen of it still counts after a glance away. */
  plain?: boolean;
  /** It carries cheese. */
  cheese?: boolean;
  /** Just out of the cage. */
  safe?: boolean;
}

/** A real object of the map, or a disguised mouse with its flaws: the wobble it makes and its tail tip. */
export interface SeeableObject {
  id: string;
  pos: Vec3;
  /** Where it faces. */
  yaw: number;
  box: Box;
  /** The slot of its own box among the boxes that hide things: that one does not hide it. */
  own?: string;
  wobble: number | null;
  tail: Vec3 | null;
  lying?: boolean;
}

/** Eye heights above the feet. */
export const EYE = { cat: 0.88, mouse: 0.3 } as const;

/**
 * Whether `viewer` (of `kind`, facing `yaw`, looking level or down before its feet) has `target` on screen now: some sample
 * point of it inside the cat's horizontal and vertical field of view (all around for a mouse),
 * within the view range, with a clear line from the eye.
 */
export function onScreen(kind: "mouse" | "cat", pos: Vec3, yaw: number, target: Seeable, boxes: readonly Box[], difficulty: Difficulty): boolean {
  return pointsOnScreen(kind, pos, yaw, target, boxes, difficulty) > 0;
}

/** How many of the target's sample points are on screen. */
export function pointsOnScreen(kind: "mouse" | "cat", pos: Vec3, yaw: number, target: Seeable, boxes: readonly Box[], difficulty: Difficulty): number {
  const far = Math.hypot(target.pos[0] - pos[0], target.pos[2] - pos[2]);
  if (far > BOT_LEVEL[difficulty].viewRange) return 0;
  const eye: Vec3 = [pos[0], pos[1] + EYE[kind], pos[2]];
  const points: Vec3[] = target.kind === "mouse" ? mouseSamples(target.pos, pos) : [[target.pos[0], target.pos[1] + BODY.cat.height * 0.5, target.pos[2]], [target.pos[0], target.pos[1] + BODY.cat.height * 0.9, target.pos[2]]];
  // Right before its feet it looks down, as a person does: there the lower edge of the frame does not count.
  const down = target.kind === "mouse" && far < BOT_TUNING.lookDown;
  return points.filter((p) => (kind !== "cat" || inFrame(eye, yaw, down ? [p[0], Math.max(p[1], eye[1]), p[2]] : p)) && lineOfSight(eye, p, boxes)).length;
}

/** Whether a point is inside the frame of the cat's level camera. */
function inFrame(eye: Vec3, yaw: number, p: Vec3): boolean {
  const dx = p[0] - eye[0];
  const dy = p[1] - eye[1];
  const dz = p[2] - eye[2];
  const fwd = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  if (fwd <= 0.01) return false;
  const side = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  // Both angles against the camera's forward depth, as a perspective projection does.
  return Math.abs(Math.atan2(side, fwd)) <= (BOT_VIEW_HALF_DEG * Math.PI) / 180 && Math.abs(Math.atan2(dy, fwd)) <= (BOT_VIEW_HALF_V_DEG * Math.PI) / 180;
}

/** Whether the cat has an object on screen, by the same rules as a mouse. */
export function objectOnScreen(pos: Vec3, yaw: number, o: SeeableObject, boxes: readonly (Box & { slot?: string })[], difficulty: Difficulty): boolean {
  if (Math.hypot(o.pos[0] - pos[0], o.pos[2] - pos[2]) > BOT_LEVEL[difficulty].viewRange) return false;
  const eye: Vec3 = [pos[0], pos[1] + EYE.cat, pos[2]];
  const points = boxSamples(o.box).filter((p) => inFrame(eye, yaw, p));
  if (!points.length) return false;
  const others = o.own ? boxes.filter((b) => b.slot !== o.own) : boxes;
  return points.some((p) => lineOfSight(eye, p, others));
}

/** Whether the cat has a small thing at `at` on screen within `range`: a crumb, a cheese spot. */
export function pointOnScreen(pos: Vec3, yaw: number, at: Vec3, range: number, boxes: readonly Box[]): boolean {
  if (Math.hypot(at[0] - pos[0], at[2] - pos[2]) > range) return false;
  const eye: Vec3 = [pos[0], pos[1] + EYE.cat, pos[2]];
  return inFrame(eye, yaw, at) && lineOfSight(eye, at, boxes);
}

/** Whether the cat can make out the tail tip: near, in the frame, and not behind the object itself. */
export function tailInView(pos: Vec3, yaw: number, o: SeeableObject, boxes: readonly Box[]): boolean {
  if (!o.tail || Math.hypot(o.tail[0] - pos[0], o.tail[2] - pos[2]) > DISGUISE.tailSight) return false;
  const eye: Vec3 = [pos[0], pos[1] + EYE.cat, pos[2]];
  return inFrame(eye, yaw, o.tail) && lineOfSight(eye, o.tail, boxes) && lineOfSight(eye, o.tail, [o.box]);
}

/**
 * How many reaction times a cat bot needs to notice a mouse: one if it moves; more for one that sits
 * still, the farther away and the less of it shows.
 */
export function noticeTimes(distance: number, viewRange: number, moving: boolean, points: number): number {
  if (moving) return 1;
  return 1 + BOT_TUNING.stillFar * Math.min(1, distance / viewRange) + (points <= 2 ? BOT_TUNING.stillPeek : 0);
}

/**
 * Keeps, per bot, how long each thing has been on screen, and turns that into anonymous
 * observations: a thing enters the percept after the reaction time (longer for a mouse that sits
 * still, `notice`), keeps a local track number
 * while it stays in view, and gets a new one after it was lost. The cat's head goes from side to side as
 * it walks: a mouse in plain view that it has not noticed yet goes on being noticed at the next glance.
 */
export class Sight {
  private since = new Map<string, { at: number; track: number; noticed: boolean; last: number; plain: { pos: Vec3; at: number } | null }>();
  private nextTrack = 1;
  /** When it looked last. */
  private updated = -Infinity;

  /** `keepMs`: a thing it knows already is known at once when it comes back into view within this time. */
  update(now: number, visible: Seeable[], reactionMs: number, keepMs = 0): Observation[] {
    return this.noticed(now, visible, reactionMs, keepMs).map(({ v, track }) => ({ kind: v.kind, pos: [...v.pos] as Vec3, yaw: v.yaw ?? 0, track, ...(v.kind === "cat" ? { who: v.id } : {}), ...(v.cheese ? { cheese: true } : {}), ...(v.safe ? { safe: true } : {}) }));
  }

  /** The same for objects; `tail` says whether an object's tail tip shows. Keep a separate Sight for them. */
  objects(now: number, visible: SeeableObject[], reactionMs: number, tail: (o: SeeableObject) => boolean): ObjectObservation[] {
    return this.noticed(now, visible, reactionMs).map(({ v, track }) => ({ pos: [...v.pos] as Vec3, yaw: v.yaw, box: v.box, track, wobble: v.wobble, tail: tail(v), ...(v.lying ? { lying: true } : {}) }));
  }

  private noticed<T extends { id: string; pos: Vec3; notice?: number; plain?: boolean }>(now: number, visible: T[], reactionMs: number, keepMs = 0): { v: T; track: number }[] {
    const ids = new Set(visible.map((v) => v.id));
    for (const [id, s] of this.since) if (!ids.has(id) && (s.noticed ? now - s.last >= keepMs : !s.plain || now - s.plain.at > BOT_TUNING.glanceAwayMs)) this.since.delete(id);
    const out: { v: T; track: number }[] = [];
    for (const v of visible) {
      let s = this.since.get(v.id);
      const away = !!s && s.last < this.updated;
      const moved = !!s?.plain && v.pos.some((x, i) => Math.abs(x - s!.plain!.pos[i]!) > 0.1);
      // Seen somewhere else than before the glance away, or too long after it, it is a new sight.
      if (away && !s!.noticed && (moved || now - s!.plain!.at > BOT_TUNING.glanceAwayMs)) s = undefined;
      if (!s) this.since.set(v.id, (s = { at: now, track: this.nextTrack++, noticed: false, last: now, plain: null }));
      // Only the time in view counts.
      else if (away) s.at += now - s.last;
      s.last = now;
      // At the edge of the frame only a part of it shows: that does not undo the plain view before.
      if (v.plain) s.plain = { pos: [...v.pos], at: now };
      else if (moved) s.plain = null;
      // Once noticed, it stays noticed while it is in view.
      s.noticed ||= now - s.at >= reactionMs * (v.notice ?? 1);
      if (s.noticed) out.push({ v, track: s.track });
    }
    this.updated = now;
    return out;
  }

  reset(): void {
    this.since.clear();
  }
}

/** The things a bot may look for in this phase: a seeker sees no mice while they hide. */
export function lookable(role: "seeker" | "hider", phase: Phase, others: Seeable[]): Seeable[] {
  if (role === "seeker") return phase === "seeking" ? others.filter((o) => o.kind === "mouse") : [];
  return others.filter((o) => o.kind === "cat");
}

export { BOT_LEVEL };
