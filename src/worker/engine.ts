// The room engine (specs game-rooms, round-lifecycle, seeker-tagging, realtime-sync): pure game
// state and rules with explicit timestamps, no I/O. The Room Durable Object feeds it connections,
// messages and the clock, and sends what it puts in the outbox. Bots are players without a
// connection; their brains drive them through the same paths as humans (rebuild-on-babylon D8).
import { BOTS, BODY, MOVE, NET, PALETTE, PROTOCOL_VERSION, ROOM, ROUND, SCORE, seekingMsFor } from "../shared/constants";
import type { Vec3 } from "../shared/geom";
import { dedupeName, isValidColor, sanitizeName } from "../shared/identity";
import type { MapDef } from "../shared/maps/types";
import { swingCatches, survivalPoints } from "../shared/net-check";
import { bodyBlocked } from "../shared/physics";
import type { ClientMsg, Outcome, Phase, PlayerState, PlayerView, ResultLine, Results, Role, RoomSettings, RoomView, ServerMsg, SoloSettings } from "../shared/protocol";
import { CLOSE } from "../shared/protocol";

export interface Player {
  id: string;
  name: string;
  color: number;
  bot: boolean;
  /** Bot name index (1-12), localized on the client. */
  botName?: number;
  /** Reconnect token (humans). */
  token: string;
  joinOrder: number;
  /** The current connection, null while offline. */
  conn: string | null;
  graceUntil: number | null;
  /** Left the room (grace expired) during a round; removed when the round is over. */
  left: boolean;
  /** A bot that gives its place to a human after this round. */
  leaving: boolean;
  role: Role;
  /** Seeking time when caught, ms. */
  caughtAt: number | null;
  forfeited: boolean;
  score: number;
  seeks: number;
  pos: Vec3;
  yaw: number;
  air: boolean;
  lastMoveAt: number;
  /** A swing in wind-up: resolves at `at` with `yaw`. */
  swing: { at: number; yaw: number } | null;
  nextSwingAt: number;
}

export interface RoomState {
  code: string;
  createdAt: number;
  ticket: string | null;
  ticketUsed: boolean;
  phase: Phase;
  round: number;
  deadline: number | null;
  seekingMs: number;
  seekingStartedAt: number | null;
  /** Hiders at the start of the round (for the all-caught bonus). */
  hidersAtStart: number;
  hostId: string | null;
  players: Player[];
  settings: RoomSettings;
  results: Results | null;
  nextJoin: number;
  nextBot: number;
  /** Solo settings applied when the creator joins (spec solo-play, atomic setup). */
  pendingSolo: SoloSettings | null;
  everJoined: boolean;
  /** Last position checkpoint, ms. */
  checkpointAt: number;
}

export type Out = { to: "all" | string[]; msg: ServerMsg } | { close: string; code: number; reason: string };

export interface JoinResult {
  ok: boolean;
  playerId?: string;
}

const DEFAULT_SETTINGS: RoomSettings = { bots: 0, difficulty: "normal", botsSeek: false, seekerMode: "turns", solo: false };

/** Deterministic small hash for seeds and shuffles. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function shuffled<T>(arr: readonly T[], seed: number): T[] {
  const out = [...arr];
  let x = seed || 1;
  for (let i = out.length - 1; i > 0; i--) {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    const j = x % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export class RoomEngine {
  out: Out[] = [];
  /** Set when state worth persisting changed. */
  dirty = false;
  /** The room is over (never joined, or every human gone): the DO deletes its storage. */
  expired = false;

  constructor(
    public state: RoomState,
    readonly map: MapDef,
    private readonly random: () => string = () => crypto.randomUUID(),
  ) {}

  static create(code: string, ticket: string, now: number, map: MapDef, solo: SoloSettings | null = null): RoomEngine {
    return new RoomEngine(
      {
        code,
        createdAt: now,
        ticket,
        ticketUsed: false,
        phase: "lobby",
        round: 0,
        deadline: null,
        seekingMs: 0,
        seekingStartedAt: null,
        hidersAtStart: 0,
        hostId: null,
        players: [],
        settings: { ...DEFAULT_SETTINGS, solo: !!solo },
        results: null,
        nextJoin: 1,
        nextBot: 1,
        pendingSolo: solo,
        everJoined: false,
        checkpointAt: now,
      },
      map,
    );
  }

  // ---- Queries -------------------------------------------------------------------------------

  get players(): Player[] {
    return this.state.players;
  }

  player(id: string): Player | undefined {
    return this.state.players.find((p) => p.id === id);
  }

  humans(): Player[] {
    return this.players.filter((p) => !p.bot && !p.left);
  }

  connectedHumans(): Player[] {
    return this.humans().filter((p) => p.conn !== null);
  }

  bots(): Player[] {
    return this.players.filter((p) => p.bot);
  }

  inRound(): boolean {
    return this.state.phase === "hiding" || this.state.phase === "seeking";
  }

  /** Hiders still in play: not caught, not forfeited (connected or in grace). */
  hidersInPlay(): Player[] {
    return this.players.filter((p) => p.role === "hider" && !p.forfeited);
  }

  seeker(): Player | undefined {
    return this.players.find((p) => p.role === "seeker");
  }

  /** Lookup answer (spec game-hosting): exists, phase, player count, taken colours. */
  lookup(): { exists: boolean; phase: Phase; playerCount: number; takenColors: number[] } {
    const live = this.players.filter((p) => !p.left);
    return { exists: true, phase: this.state.phase, playerCount: live.length, takenColors: [...new Set(live.map((p) => p.color))].sort((a, b) => a - b) };
  }

  private ticketLive(now: number): boolean {
    return !!this.state.ticket && !this.state.ticketUsed && now < this.state.createdAt + ROOM.hostTicketMs;
  }

  // ---- Views ---------------------------------------------------------------------------------

  view(): RoomView {
    const s = this.state;
    return {
      code: s.code,
      phase: s.phase,
      round: s.round,
      deadline: s.deadline,
      seekingMs: s.seekingMs,
      players: this.players.filter((p) => !p.left).map((p): PlayerView => ({
        id: p.id,
        name: p.name,
        color: p.color,
        bot: p.bot,
        ...(p.botName ? { botName: p.botName } : {}),
        host: p.id === s.hostId,
        connected: p.bot || p.conn !== null,
        role: p.role,
        score: p.score,
      })),
      settings: { ...s.settings },
      results: s.results,
    };
  }

  /** Whether `viewer` may see the state of `target` now (spec realtime-sync, role-based visibility). */
  canSee(viewer: Player, target: Player): boolean {
    if (viewer.id === target.id) return false;
    const phase = this.state.phase;
    if (phase !== "hiding" && phase !== "seeking") return false;
    if (target.role === "none" || target.role === "spectator") return false;
    if (viewer.role === "ghost") return true;
    if (viewer.role === "spectator" || viewer.role === "none") return target.role === "seeker";
    if (target.role === "ghost") return false;
    if (viewer.role === "seeker" && phase === "hiding") return false;
    return true;
  }

  statesFor(viewer: Player): PlayerState[] {
    return this.players.filter((t) => !t.left && this.canSee(viewer, t)).map((t) => ({ id: t.id, pos: t.pos, yaw: t.yaw, air: t.air }));
  }

  private sendRoom(now: number): void {
    this.out.push({ to: "all", msg: { t: "room", now, room: this.view() } });
  }

  private notice(code: string, params?: Record<string, string | number>): void {
    this.out.push({ to: "all", msg: { t: "notice", code, ...(params ? { params } : {}) } });
  }

  // ---- Connections ---------------------------------------------------------------------------

  /**
   * A join on connection `conn`. A valid token takes the player's slot back (closing an older
   * connection as replaced); a valid unused ticket makes the joiner host.
   */
  join(conn: string, msg: ClientMsg & { t: "join" }, now: number): JoinResult {
    this.advance(now);
    const s = this.state;
    if (msg.v !== PROTOCOL_VERSION) {
      this.out.push({ close: conn, code: CLOSE.reload, reason: "reload" });
      return { ok: false };
    }
    const reject = (code: "full" | "color_taken" | "bad_name" | "bad_color") => {
      this.out.push({ to: [conn], msg: { t: "error", code } });
      return { ok: false };
    };
    // Rejoin with a token.
    const back = msg.token ? this.players.find((p) => !p.bot && !p.left && p.token === msg.token) : undefined;
    if (back) {
      if (back.conn && back.conn !== conn) this.out.push({ close: back.conn, code: CLOSE.replaced, reason: "replaced" });
      back.conn = conn;
      back.graceUntil = null;
      this.dirty = true;
      this.welcome(back, conn, now);
      this.sendRoom(now);
      return { ok: true, playerId: back.id };
    }
    const name = sanitizeName(msg.name);
    if (!name) return reject("bad_name");
    if (!isValidColor(msg.color)) return reject("bad_color");
    const withTicket = !!msg.ticket && msg.ticket === s.ticket && this.ticketLive(now);
    const live = this.players.filter((p) => !p.left && !p.leaving);
    const reserved = this.ticketLive(now) && !withTicket ? 1 : 0;
    if (live.length + reserved >= ROOM.maxPlayers) {
      // A bot gives up its place to a human (spec solo-play): the newest bot leaves.
      const bot = [...live].reverse().find((p) => p.bot);
      if (!bot) return reject("full");
      if (this.inRound()) bot.leaving = true;
      else this.removePlayer(bot);
    }
    if (this.players.some((p) => !p.left && !p.leaving && p.color === msg.color)) {
      // A bot holding the colour moves to a free one; a human keeps it.
      const holder = this.players.find((p) => !p.left && !p.leaving && p.color === msg.color)!;
      if (!holder.bot) return reject("color_taken");
      holder.color = this.freeColor(msg.color);
    }
    const p: Player = {
      id: `p${s.nextJoin}`,
      name: dedupeName(name, this.players.filter((x) => !x.left && !x.bot).map((x) => x.name)),
      color: msg.color,
      bot: false,
      token: this.random(),
      joinOrder: s.nextJoin++,
      conn,
      graceUntil: null,
      left: false,
      leaving: false,
      role: this.inRound() ? "spectator" : "none",
      caughtAt: null,
      forfeited: false,
      score: 0,
      seeks: 0,
      pos: [...this.map.catSpawn.pos] as Vec3,
      yaw: 0,
      air: false,
      lastMoveAt: now,
      swing: null,
      nextSwingAt: 0,
    };
    s.players.push(p);
    s.everJoined = true;
    if (withTicket) {
      s.ticketUsed = true;
      s.hostId = p.id;
    } else if (!s.hostId || !this.player(s.hostId) || this.player(s.hostId)!.left) s.hostId = p.id;
    this.dirty = true;
    if (withTicket && s.pendingSolo) {
      // Atomic solo setup: bots, seeker mode and the start of the round in one step.
      this.applySolo(s.pendingSolo);
      s.pendingSolo = null;
      this.startRound(now);
      this.welcome(p, conn, now);
      return { ok: true, playerId: p.id };
    }
    this.welcome(p, conn, now);
    this.notice("joined", { name: p.name });
    this.sendRoom(now);
    return { ok: true, playerId: p.id };
  }

  private welcome(p: Player, conn: string, now: number): void {
    this.out.push({ to: [conn], msg: { t: "welcome", you: p.id, token: p.token, now, room: this.view(), states: this.statesFor(p) } });
  }

  /** The connection closed. Only the player's current connection counts (stale ones are fenced). */
  disconnect(conn: string, now: number): void {
    this.advance(now);
    const p = this.players.find((x) => x.conn === conn);
    if (!p) return;
    p.conn = null;
    p.graceUntil = now + ROOM.graceMs;
    this.dirty = true;
    this.sendRoom(now);
  }

  private freeColor(prefer: number): number {
    const taken = new Set(this.players.filter((p) => !p.left && !p.leaving).map((p) => p.color));
    for (let i = 0; i < PALETTE.length; i++) {
      const c = (prefer + i) % PALETTE.length;
      if (!taken.has(c)) return c;
    }
    return prefer;
  }

  private removePlayer(p: Player): void {
    this.state.players = this.players.filter((x) => x !== p);
    this.dirty = true;
  }

  // ---- Bots ----------------------------------------------------------------------------------

  /** Brings the bot count to `n` within the room limit (one place kept for a live ticket). */
  setBotCount(n: number, now: number): void {
    const s = this.state;
    const want = Math.max(0, Math.min(BOTS.maxBots, Math.floor(n)));
    s.settings.bots = want;
    const room = ROOM.maxPlayers - this.humans().length - (this.ticketLive(now) ? 1 : 0);
    const target = Math.max(0, Math.min(want, room));
    let bots = this.bots().filter((b) => !b.leaving);
    while (bots.length > target) {
      const b = bots[bots.length - 1]!;
      if (this.inRound()) b.leaving = true;
      else this.removePlayer(b);
      bots = this.bots().filter((x) => !x.leaving);
    }
    while (bots.length < target) {
      const nameIdx = ((s.nextBot - 1) % 12) + 1;
      const b: Player = {
        id: `b${s.nextBot++}`,
        name: "",
        botName: nameIdx,
        color: this.freeColor(s.nextBot * 3),
        bot: true,
        token: "",
        joinOrder: 1000 + s.nextBot,
        conn: null,
        graceUntil: null,
        left: false,
        leaving: false,
        role: this.inRound() ? "spectator" : "none",
        caughtAt: null,
        forfeited: false,
        score: 0,
        seeks: 0,
        pos: [...this.map.catSpawn.pos] as Vec3,
        yaw: 0,
        air: false,
        lastMoveAt: now,
        swing: null,
        nextSwingAt: 0,
      };
      s.players.push(b);
      bots = this.bots().filter((x) => !x.leaving);
    }
    this.dirty = true;
  }

  private applySolo(solo: SoloSettings): void {
    const st = this.state.settings;
    st.solo = true;
    st.difficulty = solo.difficulty;
    st.seekerMode = solo.role === "seeker" ? "host" : solo.role === "mouse" ? "notHost" : "turns";
    st.botsSeek = solo.role !== "seeker";
    this.setBotCount(solo.bots, this.state.createdAt);
  }

  // ---- Messages ------------------------------------------------------------------------------

  message(playerId: string, msg: ClientMsg, now: number): void {
    this.advance(now);
    const p = this.player(playerId);
    if (!p || p.left) return;
    const host = p.id === this.state.hostId;
    switch (msg.t) {
      case "move":
        return this.move(p, msg.pos, msg.yaw, msg.air, now);
      case "swing":
        return this.startSwing(p, msg.yaw, now);
      case "start":
        if (!host || this.inRound()) return;
        if (!this.startRound(now)) this.out.push({ to: [p.conn ?? ""], msg: { t: "error", code: "not_allowed" } });
        return;
      case "toLobby":
        if (!host || this.state.phase !== "results") return;
        this.toLobby(now);
        return;
      case "settings": {
        if (!host || this.inRound()) return;
        const st = this.state.settings;
        if (msg.difficulty) st.difficulty = msg.difficulty;
        if (msg.botsSeek !== undefined) st.botsSeek = msg.botsSeek;
        if (msg.seekerMode) st.seekerMode = msg.seekerMode;
        if (msg.bots !== undefined) this.setBotCount(msg.bots, now);
        this.dirty = true;
        this.sendRoom(now);
        return;
      }
      case "soloNext":
        // Change settings and start the next round as one request (spec solo-play).
        if (!host || this.state.phase !== "results") return;
        this.applySolo(msg.solo);
        if (!this.startRound(now)) this.out.push({ to: [p.conn ?? ""], msg: { t: "error", code: "not_allowed" } });
        return;
      case "join":
        return;
    }
  }

  /** Movement sanity check (spec realtime-sync): speed with credit, collision, bounds, the frozen cat. */
  move(p: Player, pos: Vec3, yaw: number, air: boolean, now: number): void {
    if (!this.inRound() || (p.role !== "seeker" && p.role !== "hider" && p.role !== "ghost")) return;
    const correct = () => this.out.push({ to: p.bot ? [] : [p.conn ?? ""], msg: { t: "correct", pos: p.pos } });
    if (p.role === "seeker" && this.state.phase === "hiding") {
      p.yaw = yaw;
      if (pos.some((v, i) => Math.abs(v - p.pos[i]!) > 1e-3)) correct();
      return;
    }
    const dt = Math.min(now - p.lastMoveAt, MOVE.maxCreditMs) / 1000;
    const dx = pos[0] - p.pos[0];
    const dy = pos[1] - p.pos[1];
    const dz = pos[2] - p.pos[2];
    const b = this.map.bounds;
    const inBounds = pos.every((v, i) => v >= b.min[i]! - 1e-6 && v <= b.max[i]! + 1e-6);
    let ok: boolean;
    if (p.role === "ghost") {
      ok = inBounds && Math.hypot(dx, dy, dz) <= MOVE.ghostSpeed * dt + MOVE.tolerance;
    } else {
      const speed = p.role === "seeker" ? MOVE.catSpeed : MOVE.mouseSpeed;
      const dims = p.role === "seeker" ? BODY.cat : BODY.mouse;
      ok = inBounds && Math.hypot(dx, dz) <= speed * dt + MOVE.tolerance && dy <= MOVE.jumpSpeed * dt + MOVE.tolerance && dy >= -MOVE.maxFallSpeed * dt - MOVE.tolerance && !bodyBlocked(this.map.boxes, pos, dims);
    }
    if (!ok) {
      correct();
      return;
    }
    p.pos = [pos[0], pos[1], pos[2]];
    p.yaw = yaw;
    p.air = air;
    p.lastMoveAt = now;
  }

  /** A swing start (spec seeker-tagging): wind-up now, resolved by the server one wind-up later. */
  startSwing(p: Player, yaw: number, now: number): void {
    if (this.state.phase !== "seeking" || p.role !== "seeker" || p.swing || now < p.nextSwingAt) return;
    p.yaw = yaw;
    p.swing = { at: now + NET.windUpMs, yaw };
    p.nextSwingAt = now + NET.missCooldownMs;
    this.out.push({ to: "all", msg: { t: "swing", id: p.id, yaw } });
  }

  private resolveSwing(p: Player, at: number): void {
    const sw = p.swing;
    p.swing = null;
    if (!sw || this.state.phase !== "seeking" || p.role !== "seeker") return;
    const caught = this.hidersInPlay().filter((h) => swingCatches(p.pos, sw.yaw, h.pos, this.map.boxes));
    if (!caught.length) return;
    p.nextSwingAt = Math.max(p.nextSwingAt, at + NET.swingMs);
    const t = at - (this.state.seekingStartedAt ?? at);
    for (const h of caught) {
      h.role = "ghost";
      h.caughtAt = t;
    }
    this.dirty = true;
    const left = this.hidersInPlay().length;
    const ids = caught.map((h) => h.id);
    const pos = caught[0]!.pos;
    // The catch position only to those who may see hiders; restricted spectators get none.
    const seeing = this.players.filter((x) => !x.bot && x.conn && x.role !== "spectator" && x.role !== "none").map((x) => x.conn!);
    const blind = this.players.filter((x) => !x.bot && x.conn && (x.role === "spectator" || x.role === "none")).map((x) => x.conn!);
    if (seeing.length) this.out.push({ to: seeing, msg: { t: "catch", ids, by: p.id, left, pos } });
    if (blind.length) this.out.push({ to: blind, msg: { t: "catch", ids, by: p.id, left } });
    this.sendRoom(at);
    this.checkEnd(at);
  }

  // ---- Rounds --------------------------------------------------------------------------------

  /** Whether bots may seek this round: by the host's setting, or when one human plays with bots (owner rule). */
  private botsMaySeek(): boolean {
    return this.state.settings.botsSeek || this.connectedHumans().filter((p) => !p.graceUntil).length === 1;
  }

  /** The seeker for the next round by the seeker mode (spec round-lifecycle, seeker rotation). */
  chooseSeeker(participants: Player[]): Player | null {
    const s = this.state;
    const host = participants.find((p) => p.id === s.hostId);
    const mode = s.settings.seekerMode;
    if (mode === "host" && host) return host;
    const botsOk = this.botsMaySeek();
    let pool = participants.filter((p) => (p.bot ? botsOk : true));
    if (mode === "notHost") {
      const others = pool.filter((p) => p.id !== s.hostId);
      if (others.length) pool = others;
    }
    if (!pool.length) return null;
    // Fewest turns first; humans before bots, then join order.
    return [...pool].sort((a, b) => a.seeks - b.seeks || Number(a.bot) - Number(b.bot) || a.joinOrder - b.joinOrder)[0]!;
  }

  /** Starts a round with the connected humans and the bots, or returns false if it cannot. */
  startRound(now: number): boolean {
    const s = this.state;
    for (const p of this.players.filter((x) => x.left || x.leaving)) this.removePlayer(p);
    const humans = this.connectedHumans().filter((p) => p.graceUntil === null);
    if (!humans.length) return false;
    // Top up bots to the target within the limit (a friend may have left).
    this.setBotCount(s.settings.bots, now);
    const participants = this.players.filter((p) => p.bot || (p.conn !== null && p.graceUntil === null));
    if (participants.length < ROOM.minPlayersToStart) return false;
    const seeker = this.chooseSeeker(participants);
    if (!seeker) return false;
    s.round++;
    s.phase = "hiding";
    s.deadline = now + ROUND.hidingMs;
    s.seekingMs = seekingMsFor(participants.length);
    s.seekingStartedAt = null;
    s.results = null;
    const spawns = shuffled(this.map.mouseSpawns, hash(`${s.code}:${s.round}`));
    let i = 0;
    for (const p of this.players) {
      const inRound = participants.includes(p);
      p.role = !inRound ? "spectator" : p === seeker ? "seeker" : "hider";
      p.caughtAt = null;
      p.forfeited = false;
      p.swing = null;
      p.nextSwingAt = 0;
      p.lastMoveAt = now;
      p.air = false;
      if (p === seeker) {
        p.pos = [...this.map.catSpawn.pos] as Vec3;
        p.yaw = this.map.catSpawn.yaw;
        p.seeks++;
      } else if (inRound) {
        p.pos = [...spawns[i++ % spawns.length]!] as Vec3;
        p.yaw = 0;
      }
    }
    s.hidersAtStart = participants.length - 1;
    this.dirty = true;
    this.sendRoom(now);
    // Everyone gets their own start position (welcome-like reset of prediction).
    for (const p of this.players) if (!p.bot && p.conn && p.role !== "spectator") this.out.push({ to: [p.conn], msg: { t: "correct", pos: p.pos } });
    return true;
  }

  private toLobby(now: number): void {
    const s = this.state;
    s.phase = "lobby";
    s.deadline = null;
    s.results = null;
    for (const p of this.players) p.role = "none";
    for (const p of this.players.filter((x) => x.left || x.leaving)) this.removePlayer(p);
    this.dirty = true;
    this.sendRoom(now);
  }

  private checkEnd(now: number): void {
    if (this.state.phase !== "seeking" && this.state.phase !== "hiding") return;
    const hiders = this.players.filter((p) => p.role === "hider" || p.role === "ghost");
    if (this.hidersInPlay().length > 0) return;
    const anyCaught = hiders.some((p) => p.caughtAt !== null);
    this.endRound(anyCaught ? "seeker" : "empty", now);
  }

  /** Ends the round and scores it (spec round-lifecycle, scoring). */
  endRound(outcome: Outcome, now: number): void {
    const s = this.state;
    const seekingMs = s.seekingMs;
    const elapsed = s.seekingStartedAt === null ? 0 : Math.min(seekingMs, now - s.seekingStartedAt);
    const lines: ResultLine[] = [];
    const seeker = this.seeker();
    for (const p of this.players) {
      if (p.role !== "hider" && p.role !== "ghost" && p.role !== "seeker") continue;
      let pts = 0;
      if (p.role === "seeker") {
        const catches = this.players.filter((h) => h.caughtAt !== null).length;
        if (outcome === "seeker" || outcome === "hiders") {
          pts = catches * SCORE.perCatch + (catches > 0 && catches === s.hidersAtStart ? SCORE.allCaughtBonus : 0);
        }
      } else if (outcome !== "empty") {
        if (p.forfeited) pts = 0;
        else if (p.caughtAt !== null) pts = survivalPoints(p.caughtAt, seekingMs, false);
        else if (outcome === "hiders") pts = survivalPoints(seekingMs, seekingMs, true);
        else pts = survivalPoints(elapsed, seekingMs, false);
      }
      p.score += pts;
      lines.push({ id: p.id, round: pts, total: p.score, caughtAt: p.caughtAt, forfeited: p.forfeited, role: p === seeker ? "seeker" : "hider" });
    }
    s.phase = "results";
    const withBots = this.bots().length > 0 && this.connectedHumans().length > 0;
    s.deadline = withBots ? now + ROUND.resultsWithBotsMs : null;
    s.results = { round: s.round, outcome, lines, autoNextAt: s.deadline };
    for (const p of this.players) p.swing = null;
    this.dirty = true;
    this.sendRoom(now);
  }

  // ---- Time ----------------------------------------------------------------------------------

  /** The earliest pending deadline, for the alarm. */
  nextDeadline(): number | null {
    const s = this.state;
    const times: number[] = [];
    if (s.deadline !== null) times.push(s.deadline);
    for (const p of this.players) {
      if (p.graceUntil !== null) times.push(p.graceUntil);
      if (p.swing) times.push(p.swing.at);
    }
    if (!s.everJoined) times.push(s.createdAt + ROOM.hostTicketMs);
    return times.length ? Math.min(...times) : null;
  }

  /**
   * Applies every deadline that has passed by `now`, in time order (spec round-lifecycle): on a tie
   * grace expiries first by join order, then the phase deadline, then swing resolutions. Applying
   * twice has no extra effect.
   */
  advance(now: number): void {
    for (let guard = 0; guard < 100; guard++) {
      const s = this.state;
      type Ev = { at: number; rank: number; order: number; run: () => void };
      const due: Ev[] = [];
      for (const p of this.players) {
        if (p.graceUntil !== null && p.graceUntil <= now) due.push({ at: p.graceUntil, rank: 0, order: p.joinOrder, run: () => this.graceExpired(p, p.graceUntil!) });
        if (p.swing && p.swing.at <= now) due.push({ at: p.swing.at, rank: 2, order: p.joinOrder, run: () => this.resolveSwing(p, p.swing!.at) });
      }
      if (s.deadline !== null && s.deadline <= now) due.push({ at: s.deadline, rank: 1, order: 0, run: () => this.phaseDeadline(s.deadline!) });
      if (!s.everJoined && s.createdAt + ROOM.hostTicketMs <= now) due.push({ at: s.createdAt + ROOM.hostTicketMs, rank: 1, order: 0, run: () => (this.expired = true) });
      if (!due.length || this.expired) return;
      due.sort((a, b) => a.at - b.at || a.rank - b.rank || a.order - b.order);
      due[0]!.run();
    }
  }

  private phaseDeadline(at: number): void {
    const s = this.state;
    if (s.phase === "hiding") {
      s.phase = "seeking";
      s.seekingStartedAt = at;
      s.deadline = at + s.seekingMs;
      this.dirty = true;
      this.sendRoom(at);
    } else if (s.phase === "seeking") {
      this.endRound("hiders", at);
    } else if (s.phase === "results") {
      s.deadline = null;
      if (!this.startRound(at)) this.toLobby(at);
    } else s.deadline = null;
  }

  private graceExpired(p: Player, at: number): void {
    const s = this.state;
    p.graceUntil = null;
    this.dirty = true;
    const wasHost = p.id === s.hostId;
    if (this.inRound() && (p.role === "seeker" || p.role === "hider" || p.role === "ghost")) {
      p.left = true;
      const humansLeft = this.connectedHumans().length + this.humans().filter((h) => h.graceUntil !== null).length;
      if (this.bots().length && humansLeft === 0) {
        // The last human is gone from a round with bots: no winner, no points, bots removed.
        for (const x of this.players) if (x.role === "hider" || x.role === "seeker" || x.role === "ghost") x.role = "none";
        this.endRound("empty", at);
      } else if (p.role === "seeker") {
        this.endRound("aborted", at);
      } else if (p.role === "hider") {
        p.forfeited = true;
        this.notice("forfeit", { name: p.name });
        this.checkEnd(at);
      }
    } else {
      this.removePlayer(p);
      this.notice("left", { name: p.name });
    }
    if (wasHost) {
      const next = this.connectedHumans().sort((a, b) => a.joinOrder - b.joinOrder)[0] ?? this.humans().sort((a, b) => a.joinOrder - b.joinOrder)[0];
      s.hostId = next?.id ?? null;
      if (next) this.notice("newHost", { name: next.name });
    }
    if (!this.humans().length) {
      // Nobody human is left: bots never keep a room alive.
      this.expired = true;
      return;
    }
    this.sendRoom(at);
  }

  // ---- Persistence ---------------------------------------------------------------------------

  serialize(): string {
    return JSON.stringify(this.state);
  }

  /**
   * Restores after a restart. Players whose connection survived (hibernation) stay connected; the
   * others go into grace. A round whose positions are older than the checkpoint limit is aborted.
   */
  static restore(json: string, map: MapDef, now: number, liveConns: ReadonlySet<string>): RoomEngine {
    const e = new RoomEngine(JSON.parse(json) as RoomState, map);
    const s = e.state;
    for (const p of s.players) {
      if (p.bot || p.left) continue;
      if (p.conn && !liveConns.has(p.conn)) {
        p.conn = null;
        p.graceUntil = p.graceUntil ?? now + ROOM.graceMs;
      }
      p.lastMoveAt = now;
    }
    if (e.inRound() && now - s.checkpointAt > ROUND.checkpointMaxAgeMs) {
      for (const p of s.players) p.swing = null;
      e.endRound("aborted", now);
    }
    e.out = [];
    return e;
  }
}
