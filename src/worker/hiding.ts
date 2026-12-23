// The record of a round's hiding places (OpenSpec hiding-places). It is only in memory and never stored: a restart loses it.
// Its size is bounded: at most HIDING.kept places for each of the nine mice, however long the round is.
import { BODY, type PropKind } from "../shared/constants";
import { propSources } from "../shared/disguise";
import type { Vec3 } from "../shared/geom";
import { HIDING, roomAt, type HidingMouse, type HidingPlace, type HidingStory } from "../shared/hiding";
import type { MapDef } from "../shared/maps/types";
import type { Player } from "./engine";

interface Stay {
  pos: Vec3;
  ms: number;
  /** How long it looked like each object there, ms. */
  as: Map<PropKind, number>;
}

/** The cat near a mouse that keeps still: how close it came, and whether it swung its net there. */
interface Pass {
  d: number;
  as?: PropKind;
  swung: boolean;
}

interface Track {
  now: Stay | null;
  /** How long it has been in its place this time, ms. */
  still: number;
  kept: Stay[];
  pass: Pass | null;
  near: HidingMouse["near"];
}

const between = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Two decimals are enough for a plan. */
const cm = (x: number) => Math.round(x * 100) / 100;

/** From a mouse to the nearest point of the cat's middle line, m. */
function toCat(mouse: Vec3, cat: Vec3): number {
  const up = Math.max(cat[1], Math.min(cat[1] + BODY.cat.height, mouse[1]));
  return between(mouse, [cat[0], up, cat[2]]);
}

export class HidingRecord {
  private readonly tracks = new Map<string, Track>();
  private at: number;

  constructor(
    now: number,
    /** The record misses the beginning of the seeking. */
    private readonly partial: boolean,
  ) {
    this.at = now;
  }

  /** Looks at everybody in play; most calls come too early and do nothing. */
  sample(map: MapDef, mice: readonly Player[], cat: Player | undefined, now: number): void {
    const dt = now - this.at;
    if (dt < HIDING.sampleMs && this.tracks.size) return;
    this.at = now;
    // Who was caught or has left ends the place it was in, and nothing the cat did there was a pass.
    for (const [id, t] of this.tracks) if (t.now && !mice.some((m) => m.id === id)) this.leave(t);
    for (const m of mice) {
      let t = this.tracks.get(m.id);
      if (!t) this.tracks.set(m.id, (t = { now: null, still: 0, kept: [], pass: null, near: undefined }));
      if (t.now && between(t.now.pos, m.pos) > HIDING.placeRadius) this.leave(t);
      // Back in a place it had before: the time there goes on.
      if (!t.now) t.now = t.kept.find((s) => between(s.pos, m.pos) <= HIDING.placeRadius) ?? { pos: [...m.pos], ms: 0, as: new Map() };
      const kind = m.mask ? propSources(map).get(m.mask.slot)?.kind : undefined;
      t.now.ms += dt;
      t.still += dt;
      if (kind) t.now.as.set(kind, (t.now.as.get(kind) ?? 0) + dt);
      if (cat) this.passing(t, map, m, cat, now, kind);
    }
  }

  private leave(t: Track): void {
    this.keep(t);
    t.now = t.pass = null;
    t.still = 0;
  }

  private keep(t: Track): void {
    if (!t.now || t.now.ms < HIDING.placeMs || t.kept.includes(t.now)) return;
    t.kept.push(t.now);
    t.kept.sort((a, b) => b.ms - a.ms);
    t.kept.length = Math.min(t.kept.length, HIDING.kept);
  }

  private passing(t: Track, map: MapDef, mouse: Player, cat: Player, now: number, as: PropKind | undefined): void {
    const d = toCat(mouse.pos, cat.pos);
    if (t.pass && d > HIDING.passTo) this.passed(t);
    if (t.still < HIDING.passAfterMs || d > (t.pass ? HIDING.passTo : HIDING.passFrom)) return;
    const room = roomAt(map, mouse.pos);
    if (!room || roomAt(map, cat.pos) !== room) return;
    t.pass ??= { d: Infinity, swung: false };
    if (cat.swing || cat.nextSwingAt > now) t.pass.swung = true;
    if (d < t.pass.d) Object.assign(t.pass, { d, as });
  }

  /** The cat is gone again. If it swung its net, it had noticed something. */
  private passed(t: Track): void {
    const p = t.pass;
    t.pass = null;
    if (p && !p.swung && p.d < (t.near?.d ?? Infinity)) t.near = { d: cm(p.d), ...(p.as ? { as: p.as } : {}) };
  }

  /** The round is over: what everybody may know now. `free`: the mice still in play, whom the cat has not caught. */
  finish(round: number, free: readonly Player[]): HidingStory {
    const mice = [...this.tracks].map(([id, t]): HidingMouse => {
      if (free.some((m) => m.id === id)) this.passed(t);
      this.keep(t);
      const places = [...t.kept].sort((a, b) => b.ms - a.ms).slice(0, HIDING.told).map((s): HidingPlace => {
        const [as, ms] = [...s.as].sort((a, b) => b[1] - a[1])[0] ?? [undefined, 0];
        return { pos: s.pos.map(cm) as Vec3, ms: Math.round(s.ms), ...(as && ms * 2 > s.ms ? { as } : {}) };
      });
      return { id, places, ...(t.near ? { near: t.near } : {}) };
    });
    return { round, ...(this.partial ? { partial: true as const } : {}), mice };
  }
}
