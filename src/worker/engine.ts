// Room game engine: all room logic on top of the pure shared rules, with an injected clock and no
// platform APIs, so it is unit-testable in Node. The Room Durable Object (room.ts) wraps it with
// storage, the alarm, sockets and timers. Every entry point calls advance(now) first (design D2).
import { advance as advanceState, chooseCheeseSpots, successor, type AdvanceEvent } from "../shared/advance";
import { applyReturns, carriedBy, commitTake, deliverPiece, dropPiece, holeAt, initPieces, startTake, takeStillValid } from "../shared/cheese";
import { BODY, BOTS, CHEESE, ECONOMY, LIMITS, MOVE, NET, PALETTE, Posture, ROOM, ROUND, type ItemKind, type PropKind } from "../shared/constants";
import { flawSeed } from "../shared/flaw";
import { ineligible, resolveMap, type ChoiceEnv, type Entrants, type Ineligible, type MapRefusal } from "../shared/level/choice";
import { isLargeRound, isLevelId, LEVELS, mapFor, RANDOM_LEVEL, tierFor } from "../shared/level/levels";
import type { TierId } from "../shared/level/types";
import { BotDriver, type TimingStage } from "./bots/driver";
import { disguiseOverlaps, disguiseSamples, settleCharges, settleDisguises, tryDisguise, tryUndisguise, type OtherDisguise } from "../shared/disguise";
import { dedupeName, hasRoomFor, isValidColor, sanitizeName, takenColors } from "../shared/identity";
import { capsuleSamples, firstHitFraction, netOrigin, sweep, type SweepTarget } from "../shared/los";
import { HOUSE, type GameMap, type Vec3 } from "../shared/map";
import { BELT_IDLE_MS, BELT_SYNC_MS, IDLE_STEP_MS, beltBoxAt, beltRestPoint, checkMove, checkWalkerMove, nextBeltState, walkerMaxSpeed, type BeltState } from "../shared/movement";
import { bodyHeight, forward, stepWalker, type WalkerState } from "../shared/physics";
import { fitPose, normalizePosture } from "../shared/pose";
import { activeObjects, tryPrank } from "../shared/prank";
import { CLOSE, r3v, type BotsView, type ClientMsg, type ErrorCode, type RoomView, type ServerMsg } from "../shared/protocol";
import { hashString, mulberry32, pickDistinct } from "../shared/rng";
import { canStart, checkEnd, endRound, isCarrierCatch, recordDelivery, startRound } from "../shared/rules";
import { buy } from "../shared/shop";
import {
  activeCount,
  hidersInPlay,
  isActive,
  newRoomState,
  reservationCount,
  roleOf,
  soloSeekerMode,
  type BotDifficulty,
  type BotSettings,
  type Outcome,
  type PlayerRec,
  type RoomSetup,
  type RoomState,
} from "../shared/state";
import { canSee, catchPositionsFor, roomView, seesHiders, viewCheese, viewPlayers, viewTraps } from "../shared/view";
import { BUILD } from "../shared/build";
import { newVolatile, type Checkpoint, type Volatile } from "../shared/volatile";

export type Out = { to: string; msg: ServerMsg } | { close: string; epoch: number; code: number; reason: string };

export interface EngineOptions {
  map?: GameMap;
  economy?: boolean;
  /** Random source for ids, seeds and prank targets (tests pass a seeded one). */
  random?: () => number;
  /** Clock for the timing instrumentation (tests may inject one). */
  perf?: () => number;
  /** Bots allowed (the Worker's BOTS_ENABLED flag; default on for engine tests). */
  bots?: boolean;
  /**
   * The level a room without one adopts (the Room passes the default house; engine tests leave it
   * unset and keep the MVP map for rooms created without a level).
   */
  defaultLevel?: string;
  /**
   * Tests and the private stress harness only (add-halt-s-tier 3.2): every round plays this tier,
   * whatever the player count.
   */
  forceTier?: TierId;
  /** A development Worker: private maps can be chosen and played (add-map-choice D2; default on for engine tests). */
  devLevels?: boolean;
  /** The bot contract passed for a level (the Room checks every choosable level; default all ready for engine tests). */
  levelReady?: (levelId: string) => boolean;
}

/** Per-stage timing totals (add-solo-bots D13 instrumentation). */
export interface StageTiming {
  totalMs: number;
  count: number;
  maxMs: number;
}

export interface CreateOptions {
  /** Compiled level id (dev and solo rooms); absent = the MVP house. */
  level?: string;
  /** The first round's map choice: a level id or "random" (solo creation; default: `level`). */
  nextLevel?: string;
  setup?: RoomSetup;
  /** Development Workers only: every round plays this tier (the stress harness, add-halt-s-tier 3.2). */
  devTier?: TierId;
}

/** Cute mouse names for bots, localized on the client as `bot.name.N` (owner decision). */
export const BOT_NAMES = ["Pugovka", "Kroshka", "Shusha", "Pyshka", "Sukharik", "Iriska", "Bulochka", "Orehus", "Plyushka", "Fasolka", "Zefirka", "Vatrushka"] as const;

export type JoinResult = { ok: true; playerId: string; epoch: number; fresh: boolean } | { ok: false; code: ErrorCode; params?: Record<string, unknown> };

const dist3 = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export class RoomEngine {
  private readonly baseMap: GameMap;
  readonly random: () => number;
  readonly bots: BotDriver;
  /** Clock for the instrumentation; tests may replace it when the runtime clock is too coarse. */
  perf: () => number;
  /** Stage timings since the last reset (instrumentation). */
  timings = new Map<TimingStage | "tick", StageTiming>();
  /** Whole-tick durations of recent ticks (ms), newest last, at most 10,000. */
  tickMs: number[] = [];
  state: RoomState | null = null;
  vol: Volatile = newVolatile();
  out: Out[] = [];
  /** Set when the round's volatile data should be checkpointed at once (round start, phase change). */
  checkpointNow = false;
  /** Last profile change per player (volatile write throttle). */
  private profileAt = new Map<string, number>();
  private lastNow = 0;
  private economyDefault: boolean;
  /** Bots allowed by the Worker (BOTS_ENABLED); the room also needs a validated level. */
  botsEnabled: boolean;
  /** See EngineOptions.defaultLevel. */
  defaultLevel: string | undefined;
  /** See EngineOptions.devLevels. */
  devLevels: boolean;
  /** See EngineOptions.levelReady. */
  levelReady: (levelId: string) => boolean;
  /** Last accepted host bot setting (D12 throttle, one per 2 s per room; memory only). */
  private botSettingAt = -Infinity;
  /** Times of recent bot roster changes (at most 10 per minute per room; memory only). */
  private rosterAt: number[] = [];
  private readonly forceTier: TierId | undefined;

  constructor(opts: EngineOptions = {}) {
    this.baseMap = opts.map ?? HOUSE;
    this.random = opts.random ?? Math.random;
    this.economyDefault = opts.economy ?? true;
    this.perf = opts.perf ?? (() => performance.now());
    this.botsEnabled = opts.bots ?? true;
    this.defaultLevel = opts.defaultLevel;
    this.forceTier = opts.forceTier;
    this.devLevels = opts.devLevels ?? true;
    this.levelReady = opts.levelReady ?? (() => true);
    this.bots = new BotDriver(this);
  }

  /** The room's map: the compiled level for the round's tier, or the MVP house. */
  get map(): GameMap {
    const s = this.state;
    return s?.level ? mapFor(s.level, s.round?.tier) : this.baseMap;
  }

  time<T>(stage: TimingStage | "tick", fn: () => T): T {
    const t0 = this.perf();
    try {
      return fn();
    } finally {
      const ms = this.perf() - t0;
      const t = this.timings.get(stage) ?? this.timings.set(stage, { totalMs: 0, count: 0, maxMs: 0 }).get(stage)!;
      t.totalMs += ms;
      t.count++;
      t.maxMs = Math.max(t.maxMs, ms);
    }
  }

  resetTimings(): void {
    this.timings.clear();
    this.tickMs = [];
  }

  // ---- Lifecycle ---------------------------------------------------------------------------

  /** Creates the room if it has no state. Returns false if the code is taken. */
  create(code: string, now: number, ticketHash: string, opts: CreateOptions = {}): boolean {
    if (this.state && !this.state.deleted) {
      this.advance(now);
      if (this.state && !this.state.deleted) return false;
    }
    this.state = newRoomState(code, now, ticketHash, this.economyDefault, ROOM.hostTicketMs);
    if (opts.level && isLevelId(opts.level)) this.state.level = this.state.nextLevel = opts.level;
    if (opts.nextLevel && (opts.nextLevel === RANDOM_LEVEL || isLevelId(opts.nextLevel))) this.state.nextLevel = opts.nextLevel;
    if (this.state.nextLevel === RANDOM_LEVEL) this.mapRngOf(this.state);
    if (opts.setup) this.state.setup = opts.setup;
    if (opts.devTier) this.state.devTier = opts.devTier;
    this.vol = newVolatile();
    this.bots.reset();
    return true;
  }

  // ---- Bots (add-solo-bots D1, D12) ------------------------------------------------------------

  /** Bots can run in this room: the Worker allows them and the room plays a validated level. */
  botsAvailable(): boolean {
    const s = this.live();
    return this.botsEnabled && !!s?.level && isLevelId(s.level) && Object.keys(LEVELS).some((id) => this.choosable(id) && this.levelReady(id));
  }

  /**
   * Bots may act in the round in play: bots are on, and the round's own map is offered here and
   * passed its bot contract (review of PR #23: a restored round on a failed map must not run bots
   * just because another map passed). Restored bots on such a map stand still; the next start
   * resolves a ready map.
   */
  botsRunHere(): boolean {
    const s = this.live();
    return this.botsEnabled && !!s?.level && this.choosable(s.level) && this.levelReady(s.level);
  }

  // ---- Map choice (add-map-choice D2) ------------------------------------------------------------

  /** The level can be chosen here: public, or any level on a development Worker. */
  choosable(levelId: string): boolean {
    const m = LEVELS[levelId];
    return !!m && (m.public || this.devLevels);
  }

  /** Eligibility inputs for the next round: the players connected now (humans and bots). */
  entrants(s: RoomState, atLeast = 0): Entrants {
    const on = s.players.filter((p) => p.connected);
    return { players: Math.max(atLeast, on.length), clientFeatures: on.filter((p) => !p.bot).map((p) => p.features), bots: on.some((p) => !!p.bot) };
  }

  choiceEnv(): ChoiceEnv {
    return { dev: this.devLevels, botReady: (id) => this.botsEnabled && this.levelReady(id) };
  }

  /**
   * The room's map draw (D2): seeded once from the engine's random source when «Random» is first
   * chosen (so rooms that never use it draw nothing extra and replays stay pinned), stored with the
   * room, and advanced only when a round start commits.
   */
  private mapRngOf(s: RoomState): { seed: number; draws: number } {
    return (s.mapRng ??= { seed: Math.floor(this.random() * 2 ** 31), draws: 0 });
  }

  /** Each choosable map and why the players connected now could not play it next (the lobby map row). */
  mapsView(s: RoomState): { id: string; reason?: Ineligible }[] {
    const e = this.entrants(s, 2);
    return Object.keys(LEVELS)
      .filter((id) => this.choosable(id))
      .sort()
      .map((id) => {
        const why = ineligible(id, e, this.choiceEnv());
        return why ? { id, reason: why } : { id };
      });
  }

  /** The host picks the next round's map, or «Random» (lobby and results). */
  private setLevel(p: PlayerRec, level: string): void {
    const s = this.state!;
    if (s.hostId !== p.id) return this.error(p.id, "level_refused", { reason: "not_host", level });
    if (s.phase !== "lobby" && s.phase !== "results") return this.error(p.id, "level_refused", { reason: "phase", level });
    const why = this.levelRefusal(s, level);
    if (why) return this.error(p.id, "level_refused", { reason: why, level });
    this.chooseLevel(s, level); // a persisted change: the Room sends everyone the room view
  }

  /** Why the players connected now (at least two: a round needs two) cannot choose `level`. */
  private levelRefusal(s: RoomState, level: string): Ineligible | null {
    if (level === RANDOM_LEVEL) return null;
    if (!this.choosable(level)) return "unknown";
    return ineligible(level, { ...this.entrants(s, 2), bots: false }, this.choiceEnv());
  }

  private chooseLevel(s: RoomState, level: string): void {
    if (level === RANDOM_LEVEL) this.mapRngOf(s);
    s.nextLevel = level;
  }

  /** Most bots the room can hold now: 10 places minus humans and an unused host ticket's place. */
  botRoom(s: RoomState): number {
    // Waiting humans count: they take their reserved bots' places at the round end.
    const humans = s.players.filter((p) => !p.bot).length;
    return Math.max(0, Math.min(BOTS.maxBots, ROOM.maxPlayers - humans - (s.ticket ? 1 : 0)));
  }

  /** The room's bot settings for the host controls (sent in every room view). */
  botsView(s: RoomState): BotsView {
    return {
      available: this.botsAvailable(),
      solo: !!s.solo,
      count: s.players.filter((p) => p.bot).length,
      max: this.botRoom(s),
      difficulty: s.botDifficulty ?? "normal",
      seekerMode: s.seekerMode ?? "rotate",
      botsSeek: !!s.botsSeek,
      reservations: reservationCount(s),
      readyAt: Math.max(0, this.botSettingAt + BOTS.settingIntervalMs),
    };
  }

  /** The room view for one recipient (with the bot settings). */
  view(id: string, now: number): RoomView {
    const s = this.state!;
    return roomView(s, this.vol, id, now, this.botsView(s), s.level ? this.mapsView(s) : undefined);
  }

  /** Adds a bot player (lobby or results only, never more than 10 players). */
  addBot(difficulty: BotDifficulty): PlayerRec | null {
    const s = this.live();
    if (!s || (s.phase !== "lobby" && s.phase !== "results") || activeCount(s) >= ROOM.maxPlayers) return null;
    const used = new Set(s.players.filter((p) => p.bot).map((p) => p.bot!.nameKey));
    const n = BOT_NAMES.findIndex((_, i) => !used.has(`bot.name.${i + 1}`));
    const idx = n < 0 ? s.players.filter((p) => p.bot).length % BOT_NAMES.length : n;
    const p: PlayerRec = {
      id: this.newId(),
      name: dedupeName(BOT_NAMES[idx]!, s.players.map((x) => x.name)),
      color: this.botColor(s),
      joinSeq: s.nextJoinSeq++,
      tokenHash: "",
      epoch: 0,
      connected: true,
      graceUntil: null,
      score: 0,
      wallet: 0,
      seekerTurns: 0,
      reservations: [],
      lastPos: null,
      lastYaw: 0,
      lastPosture: Posture.standing,
      lastPosAt: null,
      bot: { difficulty, nameKey: `bot.name.${idx + 1}` },
    };
    s.players.push(p);
    return p;
  }

  /**
   * A palette color no human and no other bot holds, else one no human holds, shared with the
   * fewest other bots (D11: humans have distinct colors; bots are told apart by the badge, the
   * name label and the bot marker).
   */
  private botColor(s: RoomState, except?: PlayerRec): number {
    const others = s.players.filter((p) => p !== except);
    const human = new Set(others.filter((p) => !p.bot).map((p) => p.color));
    const free = PALETTE.findIndex((_, i) => !others.some((p) => p.color === i));
    if (free >= 0) return free;
    let best = 0;
    let bestN = Infinity;
    PALETTE.forEach((_, i) => {
      if (human.has(i)) return;
      const n = others.filter((p) => p.color === i).length;
      if (n < bestN) {
        bestN = n;
        best = i;
      }
    });
    return best;
  }

  /** A human took a color: bots holding it switch to another color. */
  private recolorBots(s: RoomState, color: number): void {
    for (const b of s.players) if (b.bot && b.color === color) b.color = this.botColor(s, b);
  }

  /** Removes a bot (host roster change, replacement by a human, or a reserved bot at the round end). */
  private removeBot(s: RoomState, b: PlayerRec, notice: boolean): void {
    s.players = s.players.filter((p) => p !== b);
    delete this.vol.pos[b.id];
    if (notice) this.notice("left", { name: b.name, bot: b.bot!.nameKey });
  }

  /** The newest bot no waiting human has reserved yet. */
  private newestFreeBot(s: RoomState): PlayerRec | null {
    let best: PlayerRec | null = null;
    for (const p of s.players) if (p.bot && !p.bot.reservedBy && (!best || p.joinSeq > best.joinSeq)) best = p;
    return best;
  }

  /** Sets the number of bots (clamped to the room's free places), newest bots leave first. */
  private setBotCount(s: RoomState, wanted: number): void {
    const target = Math.max(0, Math.min(wanted, this.botRoom(s)));
    const bots = () => s.players.filter((p) => p.bot);
    while (bots().length > target) this.removeBot(s, bots().reduce((a, b) => (b.joinSeq > a.joinSeq ? b : a)), false);
    while (bots().length < target && this.addBot(s.botDifficulty ?? "normal")) {
      /* added */
    }
  }

  /**
   * Checks a host bot request against the D12 rules without changing anything. Returns null when
   * it may apply, or the error to answer with.
   */
  private botRequestError(s: RoomState, now: number, change: BotSettings): { code: ErrorCode; params?: Record<string, unknown> } | null {
    const count = s.players.filter((p) => p.bot).length;
    // With bots off (flag or level), every bot setting is refused, seeker modes included.
    if (!this.botsAvailable()) return { code: "bots_unavailable" };
    if (now - this.botSettingAt < BOTS.settingIntervalMs) return { code: "rate_limited", params: { retryAt: this.botSettingAt + BOTS.settingIntervalMs } };
    if (change.bots !== undefined && change.bots > count && reservationCount(s) > 0) return { code: "bots_reserved" };
    const roster = change.bots !== undefined && Math.min(change.bots, this.botRoom(s)) !== count;
    if (roster) {
      const recent = this.rosterAt.filter((t) => now - t < 60_000);
      if (recent.length >= BOTS.rosterChangesPerMinute) return { code: "rate_limited", params: { retryAt: recent[0]! + 60_000 } };
    }
    return null;
  }

  /** Applies checked bot settings (one accepted request). */
  private applyBotSettings(s: RoomState, now: number, change: BotSettings): void {
    this.botSettingAt = now;
    if (change.difficulty !== undefined) {
      s.botDifficulty = change.difficulty;
      for (const p of s.players) if (p.bot) p.bot.difficulty = change.difficulty;
    }
    if (change.seekerMode !== undefined) s.seekerMode = change.seekerMode;
    if (change.botsSeek !== undefined) s.botsSeek = change.botsSeek;
    if (change.bots !== undefined) {
      const before = s.players.filter((p) => p.bot).length;
      this.setBotCount(s, change.bots);
      if (s.players.filter((p) => p.bot).length !== before) {
        this.rosterAt = this.rosterAt.filter((t) => now - t < 60_000);
        this.rosterAt.push(now);
      }
    }
  }

  /** setBots / setSeekerMode (host, lobby or results; anything else is ignored, D11/D12). */
  private botSettings(now: number, p: PlayerRec, change: BotSettings): void {
    const s = this.state!;
    if (s.hostId !== p.id || (s.phase !== "lobby" && s.phase !== "results")) return;
    const err = this.botRequestError(s, now, change);
    if (err) return this.error(p.id, err.code, err.params);
    this.applyBotSettings(s, now, change);
  }

  /** "Next round" with settings: the settings and the round start apply together or not at all (D12). */
  private nextRound(now: number, p: PlayerRec, settings: BotSettings | undefined): void {
    const s = this.state!;
    if (s.hostId !== p.id || s.phase !== "results") return;
    if (!settings) return void this.startRound(now, p.id);
    const err = this.botRequestError(s, now, settings);
    if (err) return this.error(p.id, err.code === "rate_limited" ? "rate_limited" : "settings_invalid", { ...err.params, reason: err.code });
    const backup = structuredClone(s);
    const throttle = { at: this.botSettingAt, roster: [...this.rosterAt] };
    const out = this.out.length;
    this.applyBotSettings(s, now, settings);
    // A map in the settings is checked against the roster they made (fewer bots may unlock a
    // smaller map), all or nothing with them (add-map-choice, review of PR #23).
    const levelWhy = settings.level !== undefined ? this.levelRefusal(s, settings.level) : null;
    if (settings.level !== undefined && !levelWhy) this.chooseLevel(s, settings.level);
    const refused = levelWhy ? null : this.startRound(now, p.id);
    if (levelWhy || this.state!.phase === "results") {
      // The round could not start: nothing changes.
      this.state = backup;
      this.botSettingAt = throttle.at;
      this.rosterAt = throttle.roster;
      this.out.length = out;
      if (levelWhy) this.error(p.id, "level_refused", { reason: levelWhy, level: settings.level });
      else if (refused) this.error(p.id, "no_map", { reason: refused });
      else this.error(p.id, "settings_invalid", { reason: "cannot_start" });
    }
  }

  /** Applies the stored room setup in one turn when the creator joins (D12). */
  private applySetup(now: number): void {
    const s = this.state!;
    const setup = s.setup;
    if (!setup) return;
    s.setup = null;
    if (!this.botsAvailable()) return; // bots switched off since the room was created: a plain room
    s.solo = true;
    s.botDifficulty = setup.difficulty;
    Object.assign(s, soloSeekerMode(setup.role));
    this.setBotCount(s, Math.floor(setup.bots));
    if (setup.start && s.phase === "lobby") this.startRound(now, s.hostId ?? undefined);
  }

  /**
   * Legacy policy (default-grandma-house): a room stored before rooms had a level plays the MVP map
   * on the server while clients now draw the default house. On load, such a room adopts the default
   * level; a round in progress is ended first as interrupted ("cold": no points, like a restart
   * without a usable checkpoint), so server and clients never play different maps. Returns true
   * when the room changed.
   */
  adoptDefaultLevel(now: number): boolean {
    const s = this.live();
    if (!s || s.level || !this.defaultLevel || !isLevelId(this.defaultLevel)) return false;
    if (s.round && isActive(s.phase)) {
      endRound(s, "cold", now);
      this.onRoundEnd("cold");
    }
    s.level = this.defaultLevel;
    return true;
  }

  lookup(now: number): { exists: boolean; phase: string | null; playerCount: number; takenColors: number[]; level?: string } {
    this.advance(now);
    const s = this.live();
    if (!s) return { exists: false, phase: null, playerCount: 0, takenColors: [] };
    // Only human-held colors are taken for a joining human (D11): a bot switches color instead.
    return { exists: true, phase: s.phase, playerCount: s.players.length, takenColors: takenColors(s.players.filter((p) => !p.bot)), ...(s.level ? { level: s.level } : {}) };
  }

  live(): RoomState | null {
    return this.state && !this.state.deleted ? this.state : null;
  }

  drain(): Out[] {
    const o = this.out;
    this.out = [];
    return o;
  }

  // ---- Time --------------------------------------------------------------------------------

  /** Wake after hibernation or a cold restart (a recorded input): restore, apply deadlines, ask clients to resync. */
  wake(state: RoomState, ckpt: Checkpoint | null, live: Map<string, { epoch: number; pos?: Vec3; at?: number; yaw?: number; posture?: Posture }>, now: number): void {
    this.restore(state, ckpt, live, now);
    this.advance(now);
    this.requestResync();
  }

  /** The Room's alarm fired (a recorded input; other entry points advance internally). */
  alarm(now: number): void {
    this.advance(now);
  }

  /** Applies passed deadlines and the volatile consequences of their events. */
  advance(now: number): AdvanceEvent[] {
    if (!this.state || this.state.deleted) return [];
    const before = this.state;
    const r = advanceState(before, now, this.map);
    if (!r.changed) return [];
    this.state = r.state;
    for (const e of r.events) this.onEvent(e, before);
    return r.events;
  }

  private onEvent(e: AdvanceEvent, before: RoomState): void {
    switch (e.type) {
      case "forfeit":
        this.dropCarried(e.id, e.at);
        delete this.vol.takes[e.id];
        this.notice("forfeit", { name: before.players.find((p) => p.id === e.id)?.name ?? "?" });
        break;
      case "left":
        delete this.vol.pos[e.id];
        this.notice("left", { name: e.name });
        break;
      case "seeking": {
        // The same batch may already have ended the round (a very late wake): skip the setup then.
        const r = this.state?.round;
        if (r && this.state!.phase === "seeking") {
          this.vol.pieces = initPieces(this.map, r.cheeseSpots);
          this.checkpointNow = true;
          this.broadcastPhase(e.at);
        }
        break;
      }
      case "roundEnd":
        this.onRoundEnd(e.outcome);
        break;
      case "host":
      case "deleted":
        break;
    }
  }

  // ---- Award statistics (redesign-game-ui D18, task group 5) ------------------------------------
  // Memory only: never in the round state (a miss or a prank must not cause a state write) and
  // never in checkpoints. A restore of an active round cannot prove they are complete: partial.
  private stats: { roundId: number; partial: boolean; swings: number; hits: number; pranks: Record<string, number>; disguisedMs: Record<string, number>; open: Record<string, number> } | null = null;

  private roundStats(): NonNullable<RoomEngine["stats"]> | null {
    const r = this.state?.round;
    if (!r) return null;
    if (!this.stats || this.stats.roundId !== r.id) this.stats = { roundId: r.id, partial: false, swings: 0, hits: 0, pranks: {}, disguisedMs: {}, open: {} };
    return this.stats;
  }

  /** Accumulates disguise time from the authoritative disguise state (called each tick and at the end). */
  private trackDisguises(now: number): void {
    const r = this.state?.round;
    const st = this.roundStats();
    if (!r || !st) return;
    for (const [id, h] of Object.entries(r.hiders)) {
      const open = st.open[id];
      if (h.disguise && open === undefined) st.open[id] = now;
      else if (!h.disguise && open !== undefined) {
        st.disguisedMs[id] = (st.disguisedMs[id] ?? 0) + (now - open);
        delete st.open[id];
      }
    }
  }

  /** Folds the counters into the results, on every end path that has results (D18). */
  private foldStats(now: number): void {
    const res = this.state?.results;
    const st = this.stats;
    if (!res || !st || st.roundId !== res.roundId) return;
    for (const id of Object.keys(st.open)) {
      st.disguisedMs[id] = (st.disguisedMs[id] ?? 0) + (now - st.open[id]!);
      delete st.open[id];
    }
    for (const e of res.entries) {
      if (e.role === "seeker") e.stats = { swings: st.swings, hits: st.hits };
      else if (e.role === "hider") e.stats = { pranks: st.pranks[e.id] ?? 0, disguisedMs: Math.round(st.disguisedMs[e.id] ?? 0) };
    }
    if (st.partial) res.statsPartial = true;
    this.stats = null;
  }

  /**
   * Every round end (also the cold abort): reserved bots played and scored (their points are in the
   * results), then leave (D8, D11); with bots switched off, every bot leaves (migration plan).
   */
  private afterRound(s: RoomState): void {
    // A room stored without a level takes the default house at every round end (no round ever
    // starts on the MVP map in production; default-grandma-house).
    if (!s.level && this.defaultLevel && isLevelId(this.defaultLevel)) s.level = this.defaultLevel;
    for (const b of s.players.filter((p) => p.bot && (p.bot.reservedBy || !this.botsAvailable()))) this.removeBot(s, b, true);
  }

  private onRoundEnd(outcome: Outcome): void {
    const endAt = this.state?.results?.endedAt ?? 0;
    // The round is already gone from the state here; disguise intervals close at the end time.
    this.foldStats(endAt);
    this.clearRoundVolatile();
    const s = this.state!;
    this.afterRound(s);
    if (s.results) {
      for (const p of this.connected()) this.send(p.id, { v: 2, t: "results", results: s.results, outcome });
    }
    this.broadcastPhase(s.results?.endedAt ?? 0);
  }

  private clearRoundVolatile(): void {
    this.vol.pieces = [];
    this.vol.takes = {};
    this.vol.traps = [];
    this.vol.poppers = [];
    this.vol.heldUntil = {};
    this.vol.swing = { pending: null, nextAllowedAt: 0 };
    this.vol.ghostCooldown = {};
    this.vol.ghostDisarms = {};
    this.vol.lastDropAt = {};
  }

  /** Earliest in-memory timer (swing resolution, popper pop). */
  nextTimerAt(): number | null {
    let t: number | null = this.vol.swing.pending?.resolveAt ?? null;
    for (const p of this.vol.poppers) if (t === null || p.popAt < t) t = p.popAt;
    return t;
  }

  runTimers(now: number): void {
    const sw = this.vol.swing.pending;
    if (sw && now >= sw.resolveAt) this.resolveSwing(now);
    for (const p of [...this.vol.poppers]) if (now >= p.popAt) this.popPopper(p.id, now);
  }

  /** Snapshot loop tick (10 Hz in active phases). */
  tick(now: number): void {
    this.trackDisguises(now);
    const t0 = this.perf();
    this.time("advance", () => this.advance(now));
    const s = this.live();
    if (!s || !isActive(s.phase) || !s.round) return;
    this.time("settle", () => {
      this.advanceIdleRiders(now);
      this.settleDisguisesNow(now);
      for (const p of applyReturns(this.vol.pieces, now)) this.cheeseEvent("return", p.id, null, p.pos);
      for (const [id, t] of Object.entries(this.vol.takes)) if (now > t.expiresAt) delete this.vol.takes[id];
    });
    // Bots act through the human handlers, after advance and settling (D2).
    // Restored bots stay still while bots are switched off (they leave at the round end) or while
    // the round's own map has not passed its bot contract (add-map-choice, review of PR #23).
    if (s.players.some((p) => p.bot) && this.botsAvailable() && this.botsRunHere()) this.bots.step(now);
    const live = this.live();
    if (live && isActive(live.phase) && live.round) {
      // Snapshots go to humans only; bots read their own view in the percept builder.
      const snaps = this.time("snapshotBuild", () =>
        this.connected()
          .filter((p) => !p.bot)
          .map((p) => ({ id: p.id, msg: { v: 2, t: "snapshot", at: now, players: viewPlayers(live, this.vol, p.id, now), cheese: viewCheese(live, this.vol, p.id) } as ServerMsg })),
      );
      for (const x of snaps) this.send(x.id, x.msg);
    }
    const ms = this.perf() - t0;
    const t = this.timings.get("tick") ?? this.timings.set("tick", { totalMs: 0, count: 0, maxMs: 0 }).get("tick")!;
    t.totalMs += ms;
    t.count++;
    t.maxMs = Math.max(t.maxMs, ms);
    this.tickMs.push(ms);
    if (this.tickMs.length > 10_000) this.tickMs.splice(0, this.tickMs.length - 10_000);
  }

  private settleDisguisesNow(now: number): void {
    const s = this.live();
    if (!s?.round) return;
    for (const id of settleDisguises(s.round.hiders, now)) this.poof(id, null);
  }

  // ---- Connections -------------------------------------------------------------------------

  join(now: number, msg: Extract<ClientMsg, { t: "join" }>, tokenHash: string, ticketHash: string | null): JoinResult {
    this.advance(now);
    const s = this.live();
    if (!s) return { ok: false, code: "room_not_found" };
    const name = sanitizeName(msg.name);
    if (!name) return { ok: false, code: "name_invalid" };
    const humans = s.players.filter((p) => !p.bot);
    if (!isValidColor(msg.color)) return { ok: false, code: "color_taken", params: { taken: takenColors(humans) } };
    const withTicket = !!ticketHash && !!s.ticket && s.ticket.hash === ticketHash && now < s.ticket.expiresAt;
    // Capacity counts active players (humans and bots); a room full only because of bots gives a
    // bot's place to the human: at once between rounds, or reserved to the round end (D11).
    let replace: PlayerRec | null = null;
    if (!hasRoomFor(activeCount(s), !!s.ticket, withTicket)) {
      replace = this.newestFreeBot(s);
      if (!replace || (isActive(s.phase) && reservationCount(s) >= BOTS.maxReservations)) return { ok: false, code: "room_full" };
    }
    if (humans.some((p) => p.color === msg.color)) return { ok: false, code: "color_taken", params: { taken: takenColors(humans) } };
    const lacks = this.lacksFeatures(s, msg.features);
    if (lacks) return { ok: false, code: "client_update", params: { level: lacks } };
    if (replace && !isActive(s.phase)) {
      this.removeBot(s, replace, true);
      replace = null;
    }
    const id = this.newId();
    const p: PlayerRec = {
      id,
      name: dedupeName(name, s.players.map((x) => x.name)),
      color: msg.color,
      joinSeq: s.nextJoinSeq++,
      tokenHash,
      epoch: 1,
      connected: true,
      graceUntil: null,
      score: 0,
      wallet: 0,
      seekerTurns: 0,
      reservations: [],
      lastPos: null,
      lastYaw: 0,
      lastPosture: Posture.standing,
      lastPosAt: null,
      ...(msg.features?.length ? { features: [...msg.features] } : {}),
    };
    s.players.push(p);
    if (replace?.bot) replace.bot.reservedBy = id;
    this.recolorBots(s, p.color);
    s.emptyExpiresAt = null;
    if (withTicket) {
      s.hostId = id;
      s.ticket = null;
    } else if (s.hostId === null && !s.ticket) {
      s.hostId = id;
    }
    if (isActive(s.phase) && s.round) s.round.spectators.push(id); // late joiner: restricted spectator
    this.welcome(id, now, false);
    this.notice("joined", { name: p.name }, id);
    if (withTicket && s.setup) this.applySetup(now);
    return { ok: true, playerId: id, epoch: 1, fresh: true };
  }

  rejoin(now: number, tokenHash: string, features?: readonly string[]): JoinResult {
    this.advance(now);
    const s = this.live();
    if (!s) return { ok: false, code: "room_not_found" };
    const p = s.players.find((x) => x.tokenHash === tokenHash);
    if (!p) return { ok: false, code: "bad_token" };
    // A client without the features of the map in play cannot rejoin the round (it stays away
    // and the round goes on); between rounds it rejoins, and the map choice accounts for it.
    const lacks = this.lacksFeatures(s, features);
    if (lacks) return { ok: false, code: "client_update", params: { level: lacks } };
    if (features?.length) p.features = [...features];
    else delete p.features;
    const oldEpoch = p.epoch;
    p.epoch++;
    if (p.connected) this.out.push({ close: p.id, epoch: oldEpoch, code: CLOSE.replaced, reason: "replaced" });
    p.connected = true;
    p.graceUntil = null;
    s.emptyExpiresAt = null;
    if (s.hostId === null && !s.ticket) s.hostId = p.id;
    delete this.vol.takes[p.id];
    this.welcome(p.id, now, true);
    return { ok: true, playerId: p.id, epoch: p.epoch, fresh: false };
  }

  /**
   * A room stored before map choice (review of PR #23) has no `lastLevel` and no per-map large-round
   * counts. When it has played a round, that round was on its level: the level becomes the last map
   * (the first «Random» round never repeats it), and when the round in play or the finished round
   * on the results screen was a large round, the map's L/LG alternation continues from that tier.
   * Done once at restore, before a lobby visit (which clears the results) or another map's round can
   * lose the recorded tier; a never-played lobby has no history.
   */
  private adoptLegacyMapHistory(s: RoomState): void {
    if (s.lastLevel !== undefined || s.roundCounter <= 0 || !s.level || !isLevelId(s.level)) return;
    s.lastLevel = s.level;
    const tier = (s.round && isActive(s.phase) ? s.round.tier : s.results?.tier) ?? null;
    const i = tier ? (LEVELS[s.level]!.largeAlternation as readonly string[]).indexOf(tier) : -1;
    if (i >= 0 && !s.largeRounds?.[s.level]) s.largeRounds = { ...s.largeRounds, [s.level]: i + 1 };
  }

  /** The level in play when a round runs on a map whose features this client lacks. */
  private lacksFeatures(s: RoomState, features: readonly string[] | undefined): string | null {
    if (!s.level || !s.round || !isActive(s.phase)) return null;
    const need = LEVELS[s.level]?.features ?? [];
    return need.every((f) => features?.includes(f)) ? null : s.level;
  }

  /** A socket of the player's current epoch closed. */
  disconnect(now: number, playerId: string, epoch: number): void {
    this.advance(now);
    const s = this.live();
    const p = s?.players.find((x) => x.id === playerId);
    if (!s || !p || p.epoch !== epoch || !p.connected) return;
    p.connected = false;
    p.graceUntil = now + ROOM.graceMs;
    const ps = this.vol.pos[playerId];
    if (ps) {
      p.lastPos = [...ps.pos] as Vec3;
      p.lastYaw = ps.yaw;
      p.lastPosture = ps.posture;
      p.lastPosAt = ps.at;
    }
    if (!s.players.some((x) => x.connected && !x.bot)) s.emptyExpiresAt ??= now + ROOM.emptyRoomExpiryMs;
    this.dropCarried(playerId, now);
    delete this.vol.takes[playerId];
  }

  private welcome(id: string, now: number, rejoin: boolean): void {
    const s = this.state!;
    const ps = this.vol.pos[id];
    const p = s.players.find((x) => x.id === id)!;
    const seed = rejoin
      ? ps
        ? { p: r3v(ps.pos), yaw: ps.yaw, pitch: ps.pitch, posture: ps.posture }
        : p.lastPos
          ? { p: r3v(p.lastPos), yaw: p.lastYaw, pitch: 0, posture: p.lastPosture }
          : null
      : null;
    this.send(id, {
      v: 2,
      t: "welcome",
      you: { id, token: "" }, // the Room fills in the raw token for fresh joins
      build: BUILD,
      now,
      room: this.view(id, now),
      seed,
      objects: activeObjects(this.vol, now),
      cheese: viewCheese(s, this.vol, id),
      traps: viewTraps(this.vol),
    });
    if (rejoin && isActive(s.phase)) this.send(id, { v: 2, t: "resync" });
  }

  /** Called after a hibernation wake or cold restart: ask live clients for their state. */
  requestResync(): void {
    const s = this.live();
    if (!s || !isActive(s.phase)) return;
    for (const p of this.connected()) this.send(p.id, { v: 2, t: "resync" });
  }

  // ---- Messages ----------------------------------------------------------------------------

  handle(now: number, playerId: string, msg: ClientMsg): void {
    this.lastNow = now;
    this.advance(now);
    const s = this.live();
    const p = s?.players.find((x) => x.id === playerId);
    if (!s || !p) return;
    if (s.round && isActive(s.phase)) this.settleHider(playerId, now);
    switch (msg.t) {
      case "setProfile":
        return this.setProfile(p, msg);
      case "setLevel":
        return this.setLevel(p, msg.level);
      case "start":
        if (s.hostId === playerId && s.phase === "lobby") this.startRound(now, playerId);
        return;
      case "nextRound":
        return this.nextRound(now, p, msg.settings);
      case "setBots":
        return this.botSettings(now, p, { ...(msg.count !== undefined ? { bots: msg.count } : {}), ...(msg.difficulty !== undefined ? { difficulty: msg.difficulty } : {}) });
      case "setSeekerMode":
        return this.botSettings(now, p, { seekerMode: msg.mode, ...(msg.botsSeek !== undefined ? { botsSeek: msg.botsSeek } : {}) });
      case "toLobby":
        if (s.hostId === playerId && s.phase === "results") {
          s.phase = "lobby";
          s.results = null;
          this.broadcastPhase(now);
        }
        return;
      case "move":
        return this.move(now, playerId, msg);
      case "swingStart":
        return this.swingStart(now, playerId, msg.yaw);
      case "disguise":
        return this.disguise(now, playerId);
      case "undisguise":
        return this.undisguise(now, playerId);
      case "prank":
        return this.prank(now, playerId);
      case "takeStart":
        return this.takeStart(now, playerId, msg.piece);
      case "takeCancel":
        delete this.vol.takes[playerId];
        return;
      case "takeCommit":
        return this.takeCommit(now, playerId);
      case "dropCheese":
        return this.dropCheese(now, playerId);
      case "buy":
        return this.buy(playerId, msg.item);
      case "useItem":
        return this.useItem(now, playerId, msg.item, msg.yaw, msg.pitch);
      case "join":
      case "rejoin":
        return;
    }
  }

  private settleHider(id: string, now: number): void {
    const h = this.state?.round?.hiders[id];
    if (!h) return;
    settleCharges(h, now);
    this.settleDisguisesNow(now);
  }

  private setProfile(p: PlayerRec, msg: Extract<ClientMsg, { t: "setProfile" }>): void {
    const s = this.state!;
    if (s.phase !== "lobby" && s.phase !== "results") return;
    const now = this.lastNow;
    if (now - (this.profileAt.get(p.id) ?? -Infinity) < LIMITS.profileIntervalMs) return this.error(p.id, "not_allowed", { retryAt: (this.profileAt.get(p.id) ?? 0) + LIMITS.profileIntervalMs });
    this.profileAt.set(p.id, now);
    if (msg.name !== undefined) {
      const n = sanitizeName(msg.name);
      if (!n) return this.error(p.id, "name_invalid");
      p.name = dedupeName(n, s.players.filter((x) => x.id !== p.id).map((x) => x.name));
    }
    if (msg.color !== undefined) {
      const humans = s.players.filter((x) => !x.bot);
      if (!isValidColor(msg.color) || humans.some((x) => x.id !== p.id && x.color === msg.color)) {
        return this.error(p.id, "color_taken", { taken: takenColors(humans) });
      }
      p.color = msg.color;
      this.recolorBots(s, p.color);
    }
  }

  /**
   * Starts a round. A room with a level resolves the round's map first (add-map-choice D2): from the
   * entrants and the eligible maps, a direct choice, «Random» from the room's map draw, or the
   * default map as a fallback; when no map can be played the round does not start and the host
   * learns why (returned). The map, tier, draw, large-round count and last map are committed only
   * together with the round itself, so a failed start changes nothing of the choice.
   */
  private startRound(now: number, by?: string): MapRefusal | null {
    const s = this.state!;
    // Never more than 10 active players: stale reservations leave, then the newest bots (D11).
    this.afterRound(s);
    while (s.players.length > ROOM.maxPlayers) {
      const b = s.players.filter((p) => p.bot).reduce<PlayerRec | null>((a, p) => (!a || p.joinSeq > a.joinSeq ? p : a), null);
      if (!b) break;
      this.removeBot(s, b, true);
    }
    let pick: { level: string; drew: boolean; fallback?: Ineligible } | null = null;
    if (s.level && canStart(s)) {
      const r = resolveMap(s.nextLevel, s.lastLevel, this.entrants(s), this.choiceEnv(), s.nextLevel === RANDOM_LEVEL ? this.mapRngOf(s) : { seed: 0, draws: 0 });
      if (!r.ok) {
        const to = by ?? s.hostId;
        if (to) this.error(to, "no_map", { reason: r.reason });
        return r.reason;
      }
      pick = r;
    }
    const seed = Math.floor(this.random() * 2 ** 31);
    const res = startRound(s, now, seed);
    if (!res) return null;
    if (pick) {
      // The one commit of the map choice, with the round.
      const level = pick.level;
      const players = s.round!.hiderOrder.length + 1;
      const large = s.largeRounds?.[level] ?? 0;
      s.level = level;
      s.round!.tier = this.forceTier ?? s.devTier ?? tierFor(level, players, large);
      if (isLargeRound(level, players)) (s.largeRounds ??= {})[level] = large + 1;
      if (pick.drew) s.mapRng!.draws++;
      s.lastLevel = level;
      if (pick.fallback) this.notice("map_fallback", { level, reason: pick.fallback });
    }
    this.clearRoundVolatile();
    this.vol.objects = {};
    this.vol.roomPrankAt = -Infinity;
    const r = s.round!;
    // Spawns: seeker at the seeker spawn, hiders at distinct hider spawns.
    const sp = this.map.seekerSpawn;
    this.vol.pos = {};
    this.vol.pos[r.seekerId] = { pos: [...sp.pos] as Vec3, yaw: sp.yaw, pitch: 0, posture: Posture.standing, at: now, prevPosture: Posture.standing };
    const spawns = pickDistinct(this.map.hiderSpawns, r.hiderOrder.length, mulberry32(seed));
    r.hiderOrder.forEach((id, i) => {
      const pos = spawns[i % spawns.length]!;
      this.vol.pos[id] = { pos: [...pos] as Vec3, yaw: 0, pitch: 0, posture: Posture.standing, at: now, prevPosture: Posture.standing };
    });
    for (const [id, refund] of Object.entries(res.refunds)) this.notice("refund", { coins: refund }, undefined, id);
    this.checkpointNow = true;
    this.broadcastPhase(now);
    for (const id of [r.seekerId, ...r.hiderOrder]) {
      const ps = this.vol.pos[id]!;
      this.send(id, { v: 2, t: "correction", p: ps.pos, yaw: ps.yaw, posture: ps.posture, reason: "spawn" });
    }
    return null;
  }

  // ---- Movement ------------------------------------------------------------------------------

  private move(now: number, id: string, msg: Extract<ClientMsg, { t: "move" }>): void {
    const s = this.state!;
    if (!isActive(s.phase) || !s.round) return;
    const role = roleOf(s, id);
    if (role !== "seeker" && role !== "hider" && role !== "ghost") return;
    const prev = this.vol.pos[id];
    if (!prev) return;
    const r = s.round;
    const h = r.hiders[id];
    const correct = (reason: string) =>
      this.send(id, { v: 2, t: "correction", p: r3v(prev.pos), yaw: prev.yaw, posture: prev.posture, reason });

    if (role === "seeker" && s.phase === "hiding") {
      if (dist3(msg.p, prev.pos) > 0.05) return correct("frozen");
      prev.yaw = msg.yaw;
      prev.pitch = msg.pitch;
      return;
    }
    // After the server carried an idle rider and corrected it, uploads already in flight are stale:
    // wait for the client's first upload after the correction (marked resync), at most 1 s.
    // Only the answer to the latest belt correction (its ack) ends the wait: an answer to an older
    // one is as stale as any upload in flight (review of PR #24).
    // A reply to a superseded correction is stale whenever it arrives, also after the wait
    // (re-review of PR #24): the latest correction id is kept for that.
    if (msg.ack !== undefined && msg.ack !== prev.syncAck) return;
    if (prev.syncUntil !== undefined) {
      if (now < prev.syncUntil && !(msg.resync && msg.ack === prev.syncAck)) return;
      delete prev.syncUntil;
    }
    const held = (this.vol.heldUntil[id] ?? 0) > now;
    if (held) {
      // Fixed trap anchor: the position never changes while held, only the facing may. Held time
      // earns no movement credit afterwards (review of PR #24).
      if (dist3(msg.p, prev.pos) > 0.05) return correct("held");
      prev.yaw = msg.yaw;
      prev.pitch = msg.pitch;
      prev.at = now;
      return;
    }
    const disguised = role === "hider" && !!h?.disguise;
    const carrying = role === "hider" && !!carriedBy(this.vol.pieces, id);
    let posture = msg.posture;
    let budget: number;
    let belt: BeltState | undefined;
    if (role === "ghost") {
      const v = checkMove(this.map, prev.pos, prev.at, msg.p, now, { maxSpeed: MOVE.ghostSpeed, flying: true }, prev.tol ?? MOVE.tolerance);
      if (!v.ok) return correct(v.reason);
      budget = v.budget;
    } else {
      if ((disguised || carrying) && msg.p[1] > prev.pos[1] + MOVE.stepUp + 0.05 && posture === Posture.airborne) return correct("no_jump");
      if (disguised) posture = Posture.standing;
      const maxSpeed = walkerMaxSpeed({ disguised, carrying, held: false });
      const v = checkWalkerMove(this.map, prev, msg.p, now, { maxSpeed, r: (role === "seeker" ? BODY.seeker : BODY.hider).radius, heldUntil: this.vol.heldUntil[id] });
      if (!v.ok) return correct(v.reason);
      if (disguised && h?.disguise && disguiseOverlaps(this.map, h.disguise.prop, msg.p, h.disguise.yaw, this.otherDisguises(id))) return correct("overlap");
      budget = v.budget;
      belt = v.belt;
    }
    const from = prev.pos;
    this.vol.pos[id] = { pos: [msg.p[0], msg.p[1], msg.p[2]], yaw: msg.yaw, pitch: msg.pitch, posture, at: now, prevPosture: prev.posture, tol: budget, ...(belt ? { belt } : {}), ...(prev.syncAck !== undefined ? { syncAck: prev.syncAck } : {}) };
    if (role !== "hider") return;
    const t = this.vol.takes[id];
    if (t && !takeStillValid(t, msg.p)) delete this.vol.takes[id];
    this.checkTraps(now, id, from, msg.p);
    if (carrying) this.checkDelivery(now, id, msg.p);
  }

  /**
   * A walker standing on a belt whose uploads stopped for more than BELT_IDLE_MS is carried by the
   * server with the shared walker and no input, exactly as a client would be: along the belt, off
   * its end and onto the floor (add-halt-s-tier D6). The accepted position and its time move with
   * it, so the same interval is never credited twice. When the carrying starts and when it ends the
   * rider gets a "belt" correction, and uploads already in flight are ignored until the client's
   * first upload after it (marked resync), so a stale upload cannot undo the advance.
   */
  private advanceIdleRiders(now: number): void {
    for (const [id, ps] of Object.entries(this.vol.pos)) {
      if (ps.belt?.state !== "on" || (!ps.idle && now - ps.at <= BELT_IDLE_MS)) continue;
      if ((this.vol.heldUntil[id] ?? 0) > now) {
        ps.at = now; // a held walker keeps its trap anchor, and held time is never carried later
        continue;
      }
      const dims = roleOf(this.state!, id) === "seeker" ? BODY.seeker : BODY.hider;
      let st: WalkerState = { pos: [...ps.pos] as Vec3, vy: 0, posture: Posture.standing, onGround: true, carry: [ps.belt.vel[0], ps.belt.vel[1]] };
      const steps = Math.max(1, Math.ceil((now - ps.at) / IDLE_STEP_MS));
      const dt = (now - ps.at) / 1000 / steps;
      for (let i = 0; i < steps; i++) st = stepWalker(this.map, dims, st, { vx: 0, vz: 0, jump: false }, dt);
      // Off the end in mid-air: finish the fall now, so the rider rests on the floor.
      for (let i = 0; i < 60 && !st.onGround; i++) st = stepWalker(this.map, dims, st, { vx: 0, vz: 0, jump: false }, IDLE_STEP_MS / 1000);
      const started = !ps.idle;
      ps.pos = st.pos;
      ps.at = now;
      const belt = nextBeltState(this.map, undefined, now, st.pos, now, dims.radius);
      if (belt) {
        ps.belt = belt;
        ps.idle = true;
      } else {
        delete ps.belt;
        delete ps.idle;
      }
      if (started || !belt) {
        ps.syncUntil = now + BELT_SYNC_MS;
        ps.syncAck = ++this.vol.seq;
        this.send(id, { v: 2, t: "correction", p: r3v(ps.pos), yaw: ps.yaw, posture: ps.posture, reason: "belt", ack: ps.syncAck });
      }
    }
  }

  private otherDisguises(exclude: string): OtherDisguise[] {
    const r = this.state?.round;
    if (!r) return [];
    const out: OtherDisguise[] = [];
    for (const id of r.hiderOrder) {
      const d = r.hiders[id]!.disguise;
      const ps = this.vol.pos[id];
      if (id !== exclude && d && ps && r.hiders[id]!.status === "in") out.push({ id, prop: d.prop, pos: ps.pos, yaw: d.yaw });
    }
    return out;
  }

  // ---- Net swing (design D6) -----------------------------------------------------------------

  private swingStart(now: number, id: string, yaw: number): void {
    const s = this.state!;
    const r = s.round;
    if (s.phase !== "seeking" || !r || r.seekerId !== id) return;
    if (this.vol.swing.pending || now < this.vol.swing.nextAllowedAt) return;
    const ps = this.vol.pos[id];
    if (!ps) return;
    ps.yaw = yaw;
    const resolveAt = now + NET.windUpMs;
    this.vol.swing.pending = { startAt: now, resolveAt, roundId: r.id, yaw };
    const st = this.roundStats();
    if (st) st.swings++;
    for (const p of this.connected()) {
      if (canSee(s, p.id, id)) this.send(p.id, { v: 2, t: "swing", seeker: id, startAt: now, yaw, resolveAt });
    }
  }

  resolveSwing(now: number): void {
    const pending = this.vol.swing.pending;
    if (!pending) return;
    this.advance(now);
    this.settleDisguisesNow(now);
    this.vol.swing.pending = null;
    const s = this.live();
    const r = s?.round;
    if (!s || !r || s.phase !== "seeking" || r.id !== pending.roundId) return; // round over: no catch, no cooldown
    const seekerPos = this.vol.pos[r.seekerId];
    if (!seekerPos) return;
    const targets: SweepTarget[] = [];
    for (const hid of hidersInPlay(s)) {
      const ps = this.vol.pos[hid];
      if (!ps) continue;
      const d = r.hiders[hid]!.disguise;
      targets.push({
        id: hid,
        samples: d ? disguiseSamples(d, ps.pos) : capsuleSamples(ps.pos, BODY.hider.radius, bodyHeight(BODY.hider), seekerPos.pos),
      });
    }
    const caught = sweep({ pos: seekerPos.pos, yaw: seekerPos.yaw, dims: BODY.seeker }, targets, this.map.grid ?? this.map.boxes);
    this.vol.swing.nextAllowedAt = caught.length ? pending.resolveAt + NET.swingMs : pending.resolveAt + NET.missCooldownMs;
    // The cooldown is volatile (no state write, so no roomState broadcast): tell the seeker directly.
    this.sendRoomState(r.seekerId, now);
    if (!caught.length) return;
    const stc = this.roundStats();
    if (stc) stc.hits++; // one swing that catches one or more mice is one hit
    this.trackDisguises(now);
    const positions: Vec3[] = [];
    let anyCarrier = false;
    for (const hid of caught) {
      const h = r.hiders[hid]!;
      const pos = this.vol.pos[hid]!.pos;
      const carrier = isCarrierCatch(!!carriedBy(this.vol.pieces, hid), this.vol.lastDropAt[hid], now);
      anyCarrier ||= carrier;
      if (h.disguise) this.poof(hid, null);
      h.status = "caught";
      h.at = now;
      h.disguise = null;
      h.caughtWithCheese = carrier;
      r.catches.push({ id: hid, at: now, carrier });
      this.dropCarried(hid, now);
      delete this.vol.takes[hid];
      delete this.vol.heldUntil[hid];
      positions.push(r3v(pos));
    }
    const names = caught.map((hid) => s.players.find((p) => p.id === hid)?.name ?? "?");
    const remaining = hidersInPlay(s).length;
    for (const p of this.connected()) {
      // Whether a catch recovered cheese tells who carried it: only for those who may see hiders.
      const full = seesHiders(s, p.id);
      this.send(p.id, { v: 2, t: "caught", ids: caught, names, remaining, pos: catchPositionsFor(s, p.id, positions), carrier: full && anyCarrier });
    }
    checkEnd(s, now) && this.onRoundEnd(s.results!.outcome);
  }

  // ---- Disguise --------------------------------------------------------------------------------

  private disguise(now: number, id: string): void {
    const s = this.state!;
    const r = s.round;
    if (!r || !isActive(s.phase) || roleOf(s, id) !== "hider") return;
    const h = r.hiders[id]!;
    const ps = this.vol.pos[id];
    if (!ps) return;
    if ((this.vol.heldUntil[id] ?? 0) > now) return this.error(id, "not_allowed");
    const res = tryDisguise(this.map, { h, pos: ps.pos, yaw: ps.yaw, now, carrying: !!carriedBy(this.vol.pieces, id), others: this.otherDisguises(id), flawSeed: flawSeed(r.seed, id, now) });
    if (!res.ok) return this.error(id, `disguise_${res.error === "not_allowed" ? "busy" : res.error}` as ErrorCode);
    delete this.vol.takes[id];
    this.poof(id, res.disguise.prop);
  }

  private undisguise(now: number, id: string): void {
    const s = this.state!;
    const h = s.round?.hiders[id];
    if (!h || roleOf(s, id) !== "hider") return;
    if (tryUndisguise(h, now)) this.poof(id, null);
  }

  /** Disguise change effect, only to recipients who may see that hider. */
  private poof(id: string, into: PropKind | null): void {
    const s = this.state!;
    const ps = this.vol.pos[id];
    if (!ps) return;
    for (const p of this.connected()) if (canSee(s, p.id, id)) this.send(p.id, { v: 2, t: "poof", id, pos: r3v(ps.pos), into });
  }

  // ---- Ghost pranks ------------------------------------------------------------------------------

  private prank(now: number, id: string): void {
    const s = this.state!;
    if (!isActive(s.phase) || roleOf(s, id) !== "ghost") return;
    const ps = this.vol.pos[id];
    if (!ps) return;
    // The target is drawn from the round seed, the ghost and the time (not the room RNG), so the
    // same prank message gives the same result in a replay or a twin room (add-solo-bots D10).
    const rng = mulberry32(hashString(`${s.round?.seed ?? 0}:${id}:${now}`));
    const res = tryPrank(this.map, this.vol, id, ps.pos, now, rng, s.economy ? this.vol.traps : []);
    if (!res.ok) {
      const code: ErrorCode = res.error === "cooldown" ? "prank_cooldown" : res.error === "room_cooldown" ? "prank_room_cooldown" : "prank_nothing_near";
      return this.error(id, code, res.retryAt !== undefined ? { retryAt: res.retryAt } : undefined);
    }
    const sp = this.roundStats();
    if (sp) sp.pranks[id] = (sp.pranks[id] ?? 0) + 1;
    if (res.prank.kind === "trap") {
      const trap = this.vol.traps.find((t) => t.id === res.prank.id);
      this.vol.traps = this.vol.traps.filter((t) => t.id !== res.prank.id);
      for (const p of this.connected()) this.send(p.id, { v: 2, t: "itemEvent", kind: "trapDisarmed", id: res.prank.id, pos: trap?.pos ?? null, at: now });
      this.send(id, { v: 2, t: "roomState", now, room: this.view(id, now) });
      return;
    }
    for (const p of this.connected()) this.send(p.id, { v: 2, t: "objectEvent", id: res.prank.id, anim: res.prank.anim, startAt: res.prank.startAt });
    this.send(id, { v: 2, t: "roomState", now, room: this.view(id, now) });
  }

  // ---- Cheese ------------------------------------------------------------------------------------

  private takeStart(now: number, id: string, piece: string): void {
    const s = this.state!;
    const r = s.round;
    if (!r || s.phase !== "seeking" || roleOf(s, id) !== "hider") return;
    const ps = this.vol.pos[id];
    const p = s.players.find((x) => x.id === id)!;
    if (!ps || (this.vol.heldUntil[id] ?? 0) > now) return;
    const res = startTake(this.map, this.vol.pieces, piece, { roundId: r.id, playerId: id, epoch: p.epoch, pos: ps.pos, now, disguised: !!r.hiders[id]!.disguise });
    if (!res.ok) return this.error(id, "take_failed", { reason: res.error });
    this.vol.takes[id] = res.ticket;
  }

  private takeCommit(now: number, id: string): void {
    const s = this.state!;
    const r = s.round;
    const t = this.vol.takes[id];
    delete this.vol.takes[id];
    if (!r || s.phase !== "seeking" || roleOf(s, id) !== "hider" || !t) return;
    const ps = this.vol.pos[id]!;
    const p = s.players.find((x) => x.id === id)!;
    const fromHome = this.vol.pieces.find((x) => x.id === t.pieceId)?.state === "home";
    const res = commitTake(this.map, this.vol.pieces, t, { roundId: r.id, playerId: id, epoch: p.epoch, pos: ps.pos, now, disguised: !!r.hiders[id]!.disguise });
    if (!res.ok) return this.error(id, "take_failed", { reason: res.error });
    for (const [other, ot] of Object.entries(this.vol.takes)) if (ot.pieceId === res.piece.id) delete this.vol.takes[other];
    this.cheeseEvent("pickup", res.piece.id, id, null, fromHome);
  }

  private dropCheese(now: number, id: string): void {
    const s = this.state!;
    if (s.phase !== "seeking" || roleOf(s, id) !== "hider") return;
    this.dropCarried(id, now);
  }

  /** Drops the player's carried piece at their last accepted position. */
  private dropCarried(id: string, now: number): void {
    const piece = carriedBy(this.vol.pieces, id);
    if (!piece) return;
    const at = this.vol.pos[id]?.pos ?? this.state?.players.find((p) => p.id === id)?.lastPos ?? piece.home;
    // Cheese dropped on a belt rides it and rests past its end (placed there at once).
    const pos = beltRestPoint(this.map, at) ?? at;
    dropPiece(piece, pos, now);
    this.vol.lastDropAt[id] = now;
    this.cheeseEvent("drop", piece.id, id, piece.pos);
  }

  private checkDelivery(now: number, id: string, pos: Vec3): void {
    const s = this.state!;
    const r = s.round!;
    if (!holeAt(this.map, pos)) return;
    const piece = carriedBy(this.vol.pieces, id);
    if (!piece) return;
    deliverPiece(piece);
    if (!recordDelivery(r, piece.id, id, now)) return;
    this.cheeseEvent("deliver", piece.id, id, null);
    const name = s.players.find((p) => p.id === id)?.name ?? "?";
    // The courier's name tells a restricted spectator who carried cheese: they get the count only.
    for (const p of this.connected()) {
      if (seesHiders(s, p.id)) this.send(p.id, { v: 2, t: "notice", code: "delivered", params: { name, n: r.deliveries.length, of: CHEESE.pieces } });
      else this.send(p.id, { v: 2, t: "notice", code: "deliveredAnon", params: { n: r.deliveries.length, of: CHEESE.pieces } });
    }
    if (checkEnd(s, now)) this.onRoundEnd(s.results!.outcome);
  }

  /**
   * Cheese events. Restricted spectators get only what happens at the spots: a piece leaving its
   * home spot, a piece returning home, and deliveries (the count) — never drops, pickups of
   * dropped pieces, carriers or positions.
   */
  private cheeseEvent(kind: Extract<ServerMsg, { t: "cheeseEvent" }>["kind"], piece: string, by: string | null, pos: Vec3 | null, fromHome = false): void {
    const s = this.live();
    if (!s) return;
    const delivered = s.round?.deliveries.length ?? 0;
    for (const p of this.connected()) {
      if (seesHiders(s, p.id)) {
        this.send(p.id, { v: 2, t: "cheeseEvent", kind, piece, by, pos: pos ? r3v(pos) : null, delivered });
        continue;
      }
      const publicEvent = kind === "deliver" || kind === "return" || (kind === "pickup" && fromHome);
      if (!publicEvent) continue;
      this.send(p.id, { v: 2, t: "cheeseEvent", kind, piece, by: null, pos: kind === "return" && pos ? r3v(pos) : null, delivered });
    }
  }

  // ---- Economy ---------------------------------------------------------------------------------------

  private buy(id: string, item: ItemKind): void {
    const s = this.state!;
    const res = buy(s, id, item);
    if (!res.ok) this.error(id, "buy_failed", { reason: res.error, item });
  }

  private useItem(now: number, id: string, item: ItemKind, yaw: number, pitch: number): void {
    const s = this.state!;
    const r = s.round;
    if (!s.economy || !r || s.phase !== "seeking" || r.seekerId !== id) return this.error(id, "item_failed", { reason: "not_allowed", item });
    if (item === "spare") return;
    const left = r.items[item] - r.items.used[item];
    if (left <= 0) return this.error(id, "item_failed", { reason: "none_left", item });
    const ps = this.vol.pos[id];
    if (!ps) return;
    if (item === "mousetrap") {
      const [fx, fz] = forward(ps.yaw);
      const at: Vec3 = [ps.pos[0] + fx * ECONOMY.trapForward, ps.pos[1], ps.pos[2] + fz * ECONOMY.trapForward];
      at[1] = this.floorBelow(at, ps.pos[1] + 0.3);
      if (this.map.mouseHoles.some((h) => Math.hypot(h.pos[0] - at[0], h.pos[2] - at[2]) < ECONOMY.trapHoleExclusion && Math.abs(h.pos[1] - at[1]) < 1.5)) {
        return this.error(id, "item_failed", { reason: "near_hole", item });
      }
      // A trap would ride the belt; a hold must never start on a moving surface (add-halt-s-tier D6).
      if (beltBoxAt(this.map, at)) return this.error(id, "item_failed", { reason: "on_belt", item });
      r.items.used.mousetrap++;
      const trap = { id: `trap${++this.vol.seq}`, pos: at, placedAt: now };
      this.vol.traps.push(trap);
      for (const p of this.connected()) this.send(p.id, { v: 2, t: "itemEvent", kind: "trapPlaced", id: trap.id, pos: r3v(at), at: now });
      return;
    }
    // Popper: straight throw along the facing to the first box hit or 10 m, landing on the floor below.
    r.items.used.popper++;
    const origin = netOrigin(ps.pos, BODY.seeker);
    const [fx, fz] = forward(yaw);
    const cp = Math.cos(pitch);
    const dir: Vec3 = [fx * cp, Math.sin(pitch), fz * cp];
    const far: Vec3 = [origin[0] + dir[0] * ECONOMY.popperRange, origin[1] + dir[1] * ECONOMY.popperRange, origin[2] + dir[2] * ECONOMY.popperRange];
    const f = Math.max(0, firstHitFraction(origin, far, this.map.grid ?? this.map.boxes) - 0.02);
    const hit: Vec3 = [origin[0] + (far[0] - origin[0]) * f, origin[1] + (far[1] - origin[1]) * f, origin[2] + (far[2] - origin[2]) * f];
    const to: Vec3 = [hit[0], this.floorBelow(hit, hit[1]), hit[2]];
    const landAt = now + ECONOMY.popperFlightMs;
    const popper = { id: `popper${++this.vol.seq}`, from: origin, to, thrownAt: now, landAt, popAt: landAt + ECONOMY.popperFuseMs, roundId: r.id };
    this.vol.poppers.push(popper);
    for (const p of this.connected()) this.send(p.id, { v: 2, t: "itemEvent", kind: "popperThrown", id: popper.id, pos: r3v(origin), to: r3v(to), at: now, landAt });
  }

  private popPopper(popperId: string, now: number): void {
    const popper = this.vol.poppers.find((p) => p.id === popperId);
    this.vol.poppers = this.vol.poppers.filter((p) => p.id !== popperId);
    if (!popper) return;
    this.advance(now);
    const s = this.live();
    if (!s?.round || s.phase !== "seeking" || s.round.id !== popper.roundId) return; // the round left seeking: no pop
    this.settleDisguisesNow(now);
    const ids: string[] = [];
    const pos: Vec3[] = [];
    for (const hid of hidersInPlay(s)) {
      const ps = this.vol.pos[hid];
      if (ps && dist3(ps.pos, popper.to) <= ECONOMY.popperRadius) {
        ids.push(hid);
        pos.push(r3v(ps.pos));
      }
    }
    for (const p of this.connected()) this.send(p.id, { v: 2, t: "itemEvent", kind: "popperPopped", id: popper.id, pos: r3v(popper.to), at: now });
    this.send(s.round.seekerId, { v: 2, t: "reveal", ids, pos, until: now + ECONOMY.revealMs });
  }

  private checkTraps(now: number, id: string, from: Vec3, to: Vec3): void {
    const s = this.state!;
    if (!s.economy || !this.vol.traps.length || s.phase !== "seeking") return;
    const reach = ECONOMY.trapRadius + BODY.hider.radius;
    // A rider on a belt (or launched from one) is never held: a hold must not start on a moving
    // surface (add-halt-s-tier D6, review of PR #24).
    if (this.vol.pos[id]?.belt || beltBoxAt(this.map, to, BODY.hider.radius)) return;
    for (const trap of this.vol.traps) {
      if (Math.abs(trap.pos[1] - to[1]) > 0.5 && Math.abs(trap.pos[1] - from[1]) > 0.5) continue;
      if (segmentPointDist2D(from, to, trap.pos) > reach) continue;
      this.vol.traps = this.vol.traps.filter((t) => t.id !== trap.id);
      this.vol.heldUntil[id] = now + ECONOMY.trapHoldMs;
      this.sendRoomState(id, now); // volatile hold deadline: the hider learns it directly
      const h = s.round!.hiders[id]!;
      if (h.disguise) {
        h.disguise = null;
        this.poof(id, null);
      }
      delete this.vol.takes[id];
      for (const p of this.connected()) {
        this.send(p.id, { v: 2, t: "itemEvent", kind: "trapTriggered", id: trap.id, pos: r3v(trap.pos), at: now, ...(p.id === s.round!.seekerId || p.id === id ? { target: id } : {}) });
      }
      return;
    }
  }

  private floorBelow(p: Vec3, maxTop: number): number {
    let best = this.map.bounds.min[1];
    for (const b of this.map.boxes) {
      if (b.max[1] > maxTop + 1e-6) continue;
      if (p[0] < b.min[0] || p[0] > b.max[0] || p[2] < b.min[2] || p[2] > b.max[2]) continue;
      if (b.max[1] > best) best = b.max[1];
    }
    return best;
  }

  // ---- Persistence helpers -------------------------------------------------------------------------

  checkpoint(now: number): Checkpoint {
    const pos: Checkpoint["pos"] = {};
    for (const [id, p] of Object.entries(this.vol.pos)) pos[id] = [p.pos[0], p.pos[1], p.pos[2], p.yaw, p.posture];
    return { at: now, roundId: this.state?.round?.id ?? null, pos, pieces: structuredClone(this.vol.pieces), lastDropAt: { ...this.vol.lastDropAt } };
  }

  /**
   * Cold restart and wake reconcile (design D4). `live` maps player id → epoch of each open socket.
   * `attachments` carry the last accepted positions of live sockets (hibernation wake).
   */
  /**
   * A restored position where the player's body fits (remove-crouch: state from before the update may
   * hold a crouched body under furniture the one body height no longer fits under). Ghosts fly
   * through geometry and keep their position; a body with no free place within 3 m goes to its spawn.
   */
  private repairPose(s: RoomState, id: string, pos: Vec3): Vec3 {
    const role = roleOf(s, id);
    if (role !== "seeker" && role !== "hider") return [...pos] as Vec3;
    const dims = role === "seeker" ? BODY.seeker : BODY.hider;
    const fixed = fitPose(this.map, dims, pos);
    if (fixed) return fixed;
    const spawn = role === "seeker" ? this.map.seekerSpawn.pos : (this.map.hiderSpawns[0] ?? this.map.seekerSpawn.pos);
    return [...spawn] as Vec3;
  }

  restore(state: RoomState, ckpt: Checkpoint | null, live: Map<string, { epoch: number; pos?: Vec3; at?: number; yaw?: number; posture?: Posture }>, now: number): void {
    this.state = state;
    this.vol = newVolatile();
    const s = state;
    if (s.deleted) return;
    this.adoptLegacyMapHistory(s);
    const round = s.round;
    const ckptUsable = !!ckpt && !!round && ckpt.roundId === round.id && now - ckpt.at <= ROUND.checkpointMaxAgeMs;
    if (round && isActive(s.phase)) {
      if (ckpt && ckpt.roundId === round.id) {
        for (const [id, [x, y, z, yaw, raw]] of Object.entries(ckpt.pos)) {
          const posture = normalizePosture(raw);
          this.vol.pos[id] = { pos: [x, y, z], yaw, pitch: 0, posture, at: ckpt.at, prevPosture: posture };
        }
        this.vol.pieces = structuredClone(ckpt.pieces);
        this.vol.lastDropAt = { ...ckpt.lastDropAt };
        // A delivery is durable: never restore a delivered piece as carried or count it twice.
        for (const d of round.deliveries) {
          const p = this.vol.pieces.find((x) => x.id === d.piece);
          if (p) deliverPiece(p);
        }
      } else if (s.phase === "seeking" && !this.vol.pieces.length) {
        this.vol.pieces = initPieces(this.map, round.cheeseSpots.length ? round.cheeseSpots : chooseCheeseSpots(round.seed, this.map));
      }
    }
    // Newest known position per player: checkpoint, disconnect position or live attachment.
    const active = !!round && isActive(s.phase);
    for (const p of s.players) {
      // State from before remove-crouch may hold the old crouching posture and a crouched pose.
      p.lastPosture = normalizePosture(p.lastPosture);
      if (p.lastPos) p.lastPos = this.repairPose(s, p.id, p.lastPos);
      const cands: { pos: Vec3; at: number; yaw: number; posture: Posture }[] = [];
      const ck = this.vol.pos[p.id];
      if (ck) cands.push({ pos: ck.pos, at: ck.at, yaw: ck.yaw, posture: ck.posture });
      if (p.lastPos) cands.push({ pos: p.lastPos, at: p.lastPosAt ?? 0, yaw: p.lastYaw, posture: p.lastPosture });
      const a = live.get(p.id);
      if (a?.pos && a.epoch === p.epoch) cands.push({ pos: a.pos, at: a.at ?? 0, yaw: a.yaw ?? 0, posture: a.posture ?? Posture.standing });
      if (!cands.length) continue;
      const newest = cands.reduce((x, y) => (y.at > x.at ? y : x));
      const best = { ...newest, posture: normalizePosture(newest.posture), pos: this.repairPose(s, p.id, newest.pos) };
      if (active) this.vol.pos[p.id] = { pos: [...best.pos] as Vec3, yaw: best.yaw, pitch: 0, posture: best.posture, at: best.at, prevPosture: best.posture };
      // Reconcile every session without a live socket of its current epoch into grace (bots have none).
      const isLive = (!!a && a.epoch === p.epoch) || !!p.bot;
      if (p.connected && !isLive) {
        p.connected = false;
        p.graceUntil = now + ROOM.graceMs;
        p.lastPos = [...best.pos] as Vec3;
        p.lastPosAt = best.at;
        p.lastPosture = best.posture;
        p.lastYaw = best.yaw;
      }
    }
    for (const p of s.players) {
      const a = live.get(p.id);
      if (p.connected && !p.bot && !(a && a.epoch === p.epoch)) {
        p.connected = false;
        p.graceUntil = now + ROOM.graceMs;
      }
    }
    // A piece can only stay carried by a hider in play with a live connection. A stale checkpoint
    // may show it carried by someone who disconnected, was caught or left since: drop it at that
    // carrier's newest position (or send it home if the carrier is gone).
    for (const piece of this.vol.pieces) {
      if (piece.state !== "carried" || !piece.carrier) continue;
      const c = s.players.find((x) => x.id === piece.carrier);
      const eligible = !!c && c.connected && round?.hiders[c.id]?.status === "in";
      if (eligible) continue;
      const pos = this.vol.pos[piece.carrier]?.pos;
      if (pos) {
        const carrierId = piece.carrier; // dropPiece clears the carrier: keep the id for the recovery guard
        dropPiece(piece, beltRestPoint(this.map, pos) ?? pos, now);
        this.vol.lastDropAt[carrierId] = now;
      } else {
        piece.state = "home";
        piece.carrier = null;
        piece.pos = [...piece.home] as Vec3;
        piece.version++;
        piece.returnAt = null;
      }
    }
    if (s.hostId && !s.players.some((p) => p.id === s.hostId)) s.hostId = successor(s);
    if (!s.players.some((p) => p.connected && !p.bot)) s.emptyExpiresAt ??= now + ROOM.emptyRoomExpiryMs;
    this.bots.reset();
    // Restored active round: the memory counters cannot be proven complete (D18).
    this.stats = null;
    if (round && isActive(s.phase)) {
      const st = this.roundStats();
      if (st) st.partial = true;
    }
    // Cold abort: an active round without a usable checkpoint. It does not pass through
    // onRoundEnd, so the results are marked partial here and carry no counters (no awards).
    if (round && isActive(s.phase) && !ckptUsable && live.size === 0) {
      endRound(s, "cold", now);
      if (s.results) s.results.statsPartial = true;
      this.stats = null;
      this.clearRoundVolatile();
      this.afterRound(s);
    }
    // Positions were accepted before the restart; give movement checks a fresh credit window.
    for (const ps of Object.values(this.vol.pos)) ps.at = Math.max(ps.at, now - MOVE.maxCreditMs);
    this.out = [];
  }

  // ---- Output helpers ------------------------------------------------------------------------------

  connected(): PlayerRec[] {
    return this.state?.players.filter((p) => p.connected) ?? [];
  }

  /** Connected humans only (bots are always "connected"). */
  humans(): PlayerRec[] {
    return this.state?.players.filter((p) => p.connected && !p.bot) ?? [];
  }

  send(to: string, msg: ServerMsg): void {
    const p = this.state?.players.find((x) => x.id === to);
    if (!p?.connected) return;
    if (p.bot) this.bots.deliver(to, msg);
    else this.out.push({ to, msg });
  }

  error(to: string, code: ErrorCode, params?: Record<string, unknown>): void {
    this.send(to, { v: 2, t: "error", code, ...(params ? { params } : {}) });
  }

  /** Notice to all connected players (or one, or all but one). */
  notice(code: string, params: Record<string, string | number>, except?: string, only?: string): void {
    for (const p of this.connected()) {
      if (p.id === except || (only && p.id !== only)) continue;
      this.send(p.id, { v: 2, t: "notice", code, params });
    }
  }

  broadcastPhase(now: number): void {
    const s = this.live();
    if (!s) return;
    for (const p of this.connected()) this.send(p.id, { v: 2, t: "phase", phase: s.phase, endsAt: s.phaseEndsAt, roundId: s.round?.id ?? null, now });
  }

  /** roomState for one player (volatile deadlines that cause no persisted change). */
  sendRoomState(id: string, now: number): void {
    const s = this.live();
    if (s) this.send(id, { v: 2, t: "roomState", now, room: this.view(id, now) });
  }

  /** Sends roomState to every connected player (after a persisted change). */
  broadcastRoom(now: number): void {
    const s = this.live();
    if (!s) return;
    for (const p of this.connected()) this.send(p.id, { v: 2, t: "roomState", now, room: this.view(p.id, now) });
  }

  private newId(): string {
    const chars = "abcdefghijkmnpqrstuvwxyz23456789";
    let id = "";
    for (let i = 0; i < 10; i++) id += chars[Math.floor(this.random() * chars.length)];
    return id;
  }
}

/** Horizontal distance from point c to the segment a→b. */
export function segmentPointDist2D(a: Vec3, b: Vec3, c: Vec3): number {
  const dx = b[0] - a[0];
  const dz = b[2] - a[2];
  const len2 = dx * dx + dz * dz;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((c[0] - a[0]) * dx + (c[2] - a[2]) * dz) / len2)) : 0;
  return Math.hypot(a[0] + dx * t - c[0], a[2] + dz * t - c[2]);
}

