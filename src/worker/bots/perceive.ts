// Anonymous, screen-filtered perception (add-solo-bots D3).
// 1. The source is the role's own view: the snapshot entries and cheese `viewPlayers` and
//    `viewCheese` build for this bot, never round state or other volatile data.
// 2. It is screen-filtered: a virtual camera like the client's (the seeker's first-person view;
//    for a mouse, free look within 15 m), line of sight to one of the object's sample points,
//    at least 6 px tall at 720 px, range halved in dark zones, and a reaction delay. Every body
//    has one height (there is no crouching: remove-crouch).
// 3. It is anonymous: observations carry local track numbers, matched frame to frame within 1 m.
import { BODY, BOTS, CHEESE, PROP_SIZE, Posture, type BotDifficultyRow, type PropKind } from "../../shared/constants";
import type { FlawWindow } from "../../shared/flaw";
import type { LevelAdapter } from "../../shared/level/adapter";
import { capsuleSamples, propSamples, segmentBlocked } from "../../shared/los";
import type { GameMap, Vec3 } from "../../shared/map";
import { bodyHeight, forward } from "../../shared/physics";
import type { CheeseView, SnapPlayer } from "../../shared/protocol";
import type { Clue, FlawEvent, Observation, ObsKind, SelfView } from "./types";

/** Line-of-sight tests shared by all bots in one tick (D5). */
export class LosBudget {
  used = 0;
  constructor(public limit: number = BOTS.losTestsPerTick) {}
  reset(): void {
    this.used = 0;
  }
  /** One segment test, or false (not seen) when the budget is spent. */
  clear(a: Vec3, b: Vec3, map: GameMap): boolean {
    if (this.used >= this.limit) return false;
    this.used++;
    return !segmentBlocked(a, b, map.grid ?? map.boxes);
  }
  get exhausted(): boolean {
    return this.used >= this.limit;
  }
}

/** Windows of every active disguise, computed once per tick for the room (D3 window cache). */
export type WindowCache = Map<number, FlawWindow[]>;

const H_FOV_HALF = Math.atan(Math.tan(((BOTS.cameraFovDeg / 2) * Math.PI) / 180) * (16 / 9));
const V_FOV_HALF = ((BOTS.cameraFovDeg / 2) * Math.PI) / 180;
const TAN_H = Math.tan(H_FOV_HALF);
const TAN_V = Math.tan(V_FOV_HALF);
/** The client camera's near plane (game.ts PerspectiveCamera). */
const CAMERA_NEAR = 0.03;
const r2 = (n: number) => Math.round(n * 100) / 100;

interface Candidate {
  kind: ObsKind;
  pos: Vec3;
  /** Facing of a seeker (a human sees where the cat looks). */
  yaw?: number;
  posture: Posture;
  carrying: boolean;
  propKind?: PropKind;
  propYaw?: number;
  /** Flaw seed of a disguised hider (from the snapshot, as the client gets it). */
  flaw?: number;
  height: number;
  samples: Vec3[];
}

interface Track extends Observation {
  flaw?: number;
}

export interface PerceiveInput {
  now: number;
  self: SelfView;
  /** This bot's snapshot entries (viewPlayers for the bot). */
  players: SnapPlayer[];
  cheese: CheeseView[];
  selfId: string;
  map: GameMap;
  level: LevelAdapter;
  budget: LosBudget;
  windows: WindowCache;
  difficulty: BotDifficultyRow;
}

export class PerceptBuilder {
  private tracks: Track[] = [];
  private nextTrack = 1;
  private lastRefresh = -Infinity;
  private prevRefresh = -Infinity;
  /** Window ids already reported (until the window ends). */
  private seenWindows = new Map<string, number>();
  private pending: FlawEvent[] = [];
  /** Clues found since the last brain step. */
  private clues: Clue[] = [];
  /** Pranks announced to this bot, checked for visibility at the next update. */
  private pranks: { pos: Vec3; at: number }[] = [];
  /** Crumb trails as clients draw them (one crumb per carrier every 400 ms, 8 s life), capped. */
  private crumbs: { pos: Vec3; at: number; seen: boolean }[] = [];
  private crumbAt = new Map<string, number>();
  /** Cheese pieces seen at home (id -> spot), to notice an empty spot later. */
  private seenCheese = new Map<string, Vec3>();
  refreshes = 0;

  constructor(private readonly phaseOffsetMs = 0) {}

  /** Camera eye and whether a point is on screen. */
  private camera(self: SelfView): { eye: Vec3; onScreen: (p: Vec3) => boolean; range: number } {
    if (self.role === "seeker") {
      const h = bodyHeight(BODY.seeker) * BOTS.eyeFraction;
      const eye: Vec3 = [self.pos[0], self.pos[1] + h, self.pos[2]];
      const [fx, fz] = forward(self.yaw);
      // The bot's camera pitch, as a human tilts the mouse (it is sent in the bot's move messages).
      const cp = Math.cos(self.pitch ?? 0);
      const sp = Math.sin(self.pitch ?? 0);
      return {
        eye,
        range: Infinity,
        // Camera space: depth along the view axis, then the frustum slopes. Points overhead,
        // underfoot or behind the near plane are off screen.
        onScreen: (p) => {
          const dx = p[0] - eye[0];
          const dy = p[1] - eye[1];
          const dz = p[2] - eye[2];
          const horiz = dx * fx + dz * fz;
          const depth = horiz * cp + dy * sp;
          if (depth <= CAMERA_NEAR) return false;
          const side = dx * -fz + dz * fx;
          const up = dy * cp - horiz * sp;
          return Math.abs(side) <= depth * TAN_H && Math.abs(up) <= depth * TAN_V;
        },
      };
    }
    // Mouse free look (documented simplification): any direction, 15 m.
    const eye: Vec3 = [self.pos[0], self.pos[1] + bodyHeight(BODY.hider) + 0.22, self.pos[2]];
    return { eye, range: BOTS.mouseFreeLookRange, onScreen: () => true };
  }

  private candidates(inp: PerceiveInput): Candidate[] {
    const out: Candidate[] = [];
    const seekerView = inp.self.role === "seeker";
    for (const sp of inp.players) {
      if (sp[0] === inp.selfId) continue;
      const pos: Vec3 = [sp[1], sp[2], sp[3]];
      const posture = sp[6];
      const prop = sp[7];
      const ghost = (sp[10] & 4) !== 0;
      if (ghost) continue; // ghosts are not something a bot reacts to in the pilot
      if (prop) {
        // A disguise must look exactly like a real prop: normalized pose and values (a disguised
        // hider may still carry its airborne posture in the snapshot; real props have none).
        const [, sy] = PROP_SIZE[prop];
        const flaw = sp[12];
        const p2: Vec3 = [r2(pos[0]), r2(pos[1]), r2(pos[2])];
        out.push({ kind: "prop", pos: p2, posture: Posture.standing, carrying: false, propKind: prop, propYaw: r2(sp[8]), ...(flaw ? { flaw } : {}), height: sy, samples: propSamples(p2, prop, sp[8]) });
        continue;
      }
      // The seeker is drawn as the seeker (the room view names it); everyone else is a mouse.
      const isSeeker = !seekerView && this.seekerIds.has(sp[0]);
      const dims = isSeeker ? BODY.seeker : BODY.hider;
      const h = bodyHeight(dims);
      out.push({ kind: isSeeker ? "seeker" : "mouse", pos, posture, carrying: !!sp[9], ...(isSeeker ? { yaw: r2(sp[4]) } : {}), height: h, samples: capsuleSamples(pos, dims.radius, h, inp.self.pos) });
    }
    // Real props in view: map knowledge says where they are; on screen they look the same as a
    // disguised hider of that kind (no flaw).
    if (seekerView) {
      for (const p of inp.map.props) {
        const [, sy] = PROP_SIZE[p.kind];
        const p2: Vec3 = [r2(p.pos[0]), r2(p.pos[1]), r2(p.pos[2])];
        out.push({ kind: "prop", pos: p2, posture: Posture.standing, carrying: false, propKind: p.kind, propYaw: r2(p.yaw), height: sy, samples: propSamples(p2, p.kind, p.yaw) });
      }
    }
    for (const c of inp.cheese) {
      if (c.state !== "home" || !c.pos) continue;
      out.push({ kind: "cheese", pos: c.pos, posture: Posture.standing, carrying: false, height: 0.08, samples: [[c.pos[0], c.pos[1] + 0.04, c.pos[2]]] });
    }
    return out;
  }

  /** The seeker's snapshot entry: the round's seeker is the only entry a hider sees standing taller than a mouse. */
  private seekerIds = new Set<string>();
  setSeekerId(id: string | null): void {
    this.seekerIds = new Set(id ? [id] : []);
  }

  private visible(c: Candidate, eye: Vec3, onScreen: (p: Vec3) => boolean, range: number, inp: PerceiveInput): boolean {
    const d = Math.hypot(c.pos[0] - eye[0], c.pos[2] - eye[2], c.pos[1] - eye[1]);
    let maxRange = Math.min(range, inp.self.role === "seeker" ? inp.difficulty.viewRange : BOTS.mouseFreeLookRange);
    if (inp.level.isDark(c.pos)) maxRange /= 2;
    if (d > maxRange) return false;
    const px = (c.height / Math.max(d, 0.05) / (2 * Math.tan(V_FOV_HALF))) * BOTS.referenceHeightPx;
    if (px < BOTS.minProjectedPx) return false;
    for (const s of c.samples) {
      if (!onScreen(s)) continue;
      if (inp.budget.clear(eye, s, inp.map)) return true;
      if (inp.budget.exhausted) return false;
    }
    return false;
  }

  private match(c: Candidate, now: number): Track {
    let best: Track | null = null;
    let bestD: number = BOTS.trackMatchM;
    for (const t of this.tracks) {
      if (t.kind !== c.kind || t.propKind !== c.propKind || t.lastSeenAt === now) continue;
      const d = Math.hypot(t.pos[0] - c.pos[0], t.pos[1] - c.pos[1], t.pos[2] - c.pos[2]);
      if (d <= bestD) {
        bestD = d;
        best = t;
      }
    }
    if (!best) {
      best = { track: this.nextTrack++, kind: c.kind, pos: c.pos, posture: c.posture, carrying: c.carrying, firstSeenAt: now, lastSeenAt: now, visible: true };
      this.tracks.push(best);
    } else if (best.lastSeenAt < this.prevRefresh) {
      // Missed at the previous refresh: the reaction time counts again from this sighting.
      best.firstSeenAt = now;
    }
    best.pos = [...c.pos] as Vec3;
    best.posture = c.posture;
    best.carrying = c.carrying;
    best.lastSeenAt = now;
    best.visible = true;
    if (c.yaw !== undefined) best.yaw = c.yaw;
    if (c.propKind) {
      best.propKind = c.propKind;
      best.propYaw = c.propYaw ?? 0;
    }
    if (c.flaw) best.flaw = c.flaw;
    else delete best.flaw;
    return best;
  }

  /**
   * Called every tick. Refreshes the full percept every 0.3 s (staggered per bot); between
   * refreshes it only checks tracked props during their wobble windows (budgeted).
   */
  update(inp: PerceiveInput): void {
    const { now } = inp;
    const cam = this.camera(inp.self);
    // Staggered refreshes: bot k first refreshes k x 100 ms later.
    if (this.lastRefresh === -Infinity) this.lastRefresh = now - BOTS.perceptRefreshMs + this.phaseOffsetMs;
    const refresh = now - this.lastRefresh >= BOTS.perceptRefreshMs - 1;
    if (refresh) {
      this.prevRefresh = this.refreshes ? this.lastRefresh : -Infinity;
      this.lastRefresh = now;
      this.refreshes++;
      // Expire tracks out of view for more than 0.5 s before matching new sightings to them.
      this.tracks = this.tracks.filter((t) => now - t.lastSeenAt <= BOTS.trackDropMs);
      for (const t of this.tracks) t.visible = false;
      for (const c of this.candidates(inp)) {
        if (!this.visible(c, cam.eye, cam.onScreen, cam.range, inp)) continue;
        this.match(c, now);
      }
      // Drop tracks out of view for more than 0.5 s; cap memory (oldest first out).
      this.tracks = this.tracks.filter((t) => now - t.lastSeenAt <= BOTS.trackDropMs);
      if (this.tracks.length > BOTS.memory.tracks) this.tracks = this.tracks.sort((a, b) => b.lastSeenAt - a.lastSeenAt).slice(0, BOTS.memory.tracks);
      // Cheese seen at home (for an emptied spot later).
      for (const t of this.tracks) {
        if (t.kind !== "cheese" || t.lastSeenAt !== now) continue;
        const c = inp.cheese.find((x) => x.pos && Math.abs(x.pos[0] - t.pos[0]) < 0.01 && Math.abs(x.pos[2] - t.pos[2]) < 0.01);
        if (c && this.seenCheese.size < 8) this.seenCheese.set(c.id, [...t.pos] as Vec3);
      }
    }
    this.updateClues(inp, cam, refresh);
    // Wobble windows: one visibility check inside each window, only for props already tracked.
    for (const t of this.tracks) {
      if (t.kind !== "prop" || !t.flaw) continue;
      for (const w of inp.windows.get(t.flaw) ?? []) {
        // Only while the window lasts (a 150 ms window always holds one 100 ms tick).
        if (now < w.start || now > w.end || this.seenWindows.has(w.id)) continue;
        // Where the disguise is now (its snapshot entry), not where the track last saw it.
        const sp = inp.players.find((x) => x[12] === t.flaw && x[7]);
        if (!sp) continue;
        this.seenWindows.set(w.id, w.end);
        const pos: Vec3 = [r2(sp[1]), r2(sp[2]), r2(sp[3])];
        const kind = sp[7] as PropKind;
        const c: Candidate = { kind: "prop", pos, posture: Posture.standing, carrying: false, height: PROP_SIZE[kind][1], samples: propSamples(pos, kind, sp[8]) };
        if (this.visible(c, cam.eye, cam.onScreen, cam.range, inp)) this.pending.push({ kind: "wobble", track: t.track, at: now });
      }
    }
    for (const [id, end] of this.seenWindows) if (now > end + 1000) this.seenWindows.delete(id);
  }

  /** A prank animation started on an object at `pos` (the objectEvent every client gets). */
  notePrank(pos: Vec3, at: number): void {
    if (this.pranks.length < 8) this.pranks.push({ pos: [...pos] as Vec3, at });
  }

  /** A small static thing at `pos` (crumb, empty spot, pranked object) is on this bot's screen. */
  private pointVisible(pos: Vec3, height: number, cam: ReturnType<PerceptBuilder["camera"]>, inp: PerceiveInput): boolean {
    const c: Candidate = { kind: "cheese", pos, posture: Posture.standing, carrying: false, height, samples: [[pos[0], pos[1] + height / 2, pos[2]]] };
    return this.visible(c, cam.eye, cam.onScreen, cam.range, inp);
  }

  /** Clues (D3): visible pranks, crumbs and emptied cheese spots. Budgeted like every LOS test. */
  private updateClues(inp: PerceiveInput, cam: ReturnType<PerceptBuilder["camera"]>, refresh: boolean): void {
    const { now } = inp;
    // Crumbs are drawn behind every carrier in this bot's view, whether or not it looks.
    for (const sp of inp.players) {
      if (sp[0] === inp.selfId || !sp[9]) continue;
      if (now - (this.crumbAt.get(sp[0]) ?? -Infinity) < CHEESE.crumbIntervalMs) continue;
      this.crumbAt.set(sp[0], now);
      this.crumbs.push({ pos: [sp[1], sp[2], sp[3]], at: now, seen: false });
    }
    this.crumbs = this.crumbs.filter((c) => now - c.at <= CHEESE.crumbLifeMs).slice(-BOTS.memory.crumbs);
    // Pranks: only if the object is on screen now (the animation runs for at least 0.4 s).
    for (const pr of this.pranks.splice(0)) {
      if (now - pr.at > 400) continue;
      if (this.pointVisible(pr.pos, 0.5, cam, inp)) this.clues.push({ kind: "prank", pos: pr.pos, at: pr.at });
    }
    if (!refresh) return;
    let checks = 0;
    for (let i = this.crumbs.length - 1; i >= 0 && checks < 2; i--) {
      const c = this.crumbs[i]!;
      if (c.seen) continue;
      checks++;
      if (this.pointVisible(c.pos, 0.1, cam, inp)) {
        c.seen = true;
        this.clues.push({ kind: "crumb", pos: c.pos, at: now });
        break;
      }
    }
    const home = new Set(inp.cheese.filter((c) => c.state === "home").map((c) => c.id));
    for (const [id, pos] of this.seenCheese) {
      if (home.has(id)) continue;
      if (this.pointVisible(pos, 0.08, cam, inp)) {
        this.clues.push({ kind: "cheeseGone", pos, at: now });
        this.seenCheese.delete(id);
      }
      break; // one check per refresh
    }
  }

  takeClues(): Clue[] {
    const c = this.clues;
    this.clues = [];
    return c;
  }

  /** Observations past the reaction delay. */
  observations(now: number, reactionMs: number): Observation[] {
    void now;
    return this.tracks
      .filter((t) => t.lastSeenAt - t.firstSeenAt >= reactionMs - 1)
      .map(({ flaw: _f, ...o }) => ({ ...o, pos: [...o.pos] as Vec3 }))
      .sort((a, b) => b.lastSeenAt - a.lastSeenAt);
  }

  /** Flaw events since the last call. */
  takeEvents(): FlawEvent[] {
    const e = this.pending;
    this.pending = [];
    return e;
  }

  reset(): void {
    this.tracks = [];
    this.pending = [];
    this.clues = [];
    this.pranks = [];
    this.crumbs = [];
    this.crumbAt.clear();
    this.seenCheese.clear();
    this.seenWindows.clear();
    this.lastRefresh = -Infinity;
  }
}
