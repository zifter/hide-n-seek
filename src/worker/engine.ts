// The room engine (specs game-rooms, round-lifecycle, seeker-tagging, realtime-sync): pure game
// state and rules with explicit timestamps, no I/O. The Room Durable Object feeds it connections,
// messages and the clock, and sends what it puts in the outbox. Bots are players without a
// connection; their brains drive them through the same paths as humans (rebuild-on-babylon D8).
import { BOTS, BODY, CAGE, CHEESE, DISGUISE, ECHO, ECONOMY, FINALE, INFECTION, LIGHTS, MOVE, NET, NET_GUN, PALETTE, PRANK, PROTOCOL_VERSION, ROOM, ROUND, SCORE, seekingMsFor, type ItemKind } from "../shared/constants";
import { mapWithCage, type CageEvent } from "../shared/cage";
import { cageOn } from "../shared/cage-switch";
import { holeAt, isFree, piecesAt, reachable, stillAt, type CheeseView, type Piece, type Take } from "../shared/cheese";
import { disguisedCollision, turningCollision, nearestSource, pickTail, propBox, propSources, turnFits, type PropBody, type PropState } from "../shared/disguise";
import { wrapAngle, type Collision, type Vec3 } from "../shared/geom";
import { echoOn } from "../shared/echo-switch";
import { netGunOn } from "../shared/net-gun-switch";
import { finaleMs, inFinale } from "../shared/finale";
import { finaleOn } from "../shared/finale-switch";
import type { HidingStory } from "../shared/hiding";
import { catWayOf, turnedUntil } from "../shared/infection";
import { infectionOn } from "../shared/infection-switch";
import { HIDING_PLACES } from "../shared/hiding-switch";
import { earnsParticipation, type BuyError } from "../shared/economy";
import { economyOn } from "../shared/economy-switch";
import { dedupeName, isValidColor, sanitizeName } from "../shared/identity";
import { isDark, pullable, type Light, type LightsEvent } from "../shared/lights";
import { lightOf } from "../shared/lights-switch";
import type { ItemError, ItemEvent, UsableItem } from "../shared/items";
import { only, type Maps } from "../shared/maps/active";
import type { LightSwitch, MapDef } from "../shared/maps/types";
import { swingCatches, survivalPoints, type Aim } from "../shared/net-check";
import { bodyBlocked, ghostStart, insideForGhost, nearestFit, step, supportBelow, type Body } from "../shared/physics";
import { prankTargets, freeTargets, inReach, trapTargets, type PrankedObject, type PrankError, type PrankTarget } from "../shared/pranks";
import { pranksOn } from "../shared/pranks-switch";
import { changedRules, DEFAULT_RULES, lightBy, pauseMs, rulesOf, seekingTime, type RoomRules } from "../shared/room-rules";
import type { CheeseEvent, ClientMsg, MaskError, Outcome, Phase, PlayerState, PlayerView, ResultLine, Results, Role, RoomChoice, RoomSettings, RoundMode, RoomView, ServerMsg, SoloSettings } from "../shared/protocol";
import { CLOSE } from "../shared/protocol";
import { addCoins, buy, fixLeaders, maxCharges, purseOf, settle, withoutShop, type Bought } from "./economy";
import { botsBuy } from "./bots/shop";
import { canOpen, cageFor, dropCage, goesInCage, inCage, isSafe, openers, putIn, rescuePoints, setFree, stand, stillOpens, type Caged, type Opening } from "./cage";
import { HidingRecord } from "./hiding";
import { catPlace, dropTurn, infectionPoints, newInfection, winners, type Infection } from "./infection";
import { disarm, eventFor, heldEnd, isHeld, itemsFor, newItems, popped, stepOnTrap, useItem, type Items } from "./items";
import { Shown } from "./shown";
import { dropNets, nextContact, Trails, undecided, withoutGun, type Contact } from "./net-gun";
import { callEcho, newEcho, reach, type Echo } from "./echo";
import { fuseOut, houseOut, lampsView, lightBack, lightOut, newLamps, type Lamps } from "./lamps";
import { newPranks, prankKey, prankOne, roomRests, settlePranks, type Pranks } from "./pranks";

/** What the server knows of a jump or a fall. */
export interface Flight {
  /** Height it began at, m, and when, ms. */
  from: number;
  at: number;
  /** Only down from the start: an object, a body that walked off a ledge, or one after a correction. */
  falls: boolean;
  /** Seen coming down: it does not rise again before it lands. */
  down: boolean;
}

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
  /** A bot that gave its place to this human and leaves once the round is scored. */
  reservedFor: string | null;
  role: Role;
  /** Seeking time when caught or when they forfeited, ms. */
  caughtAt: number | null;
  forfeited: boolean;
  score: number;
  /** Coins (spec room-economy); 0 while the room has none. */
  wallet: number;
  /** Coins for taking part in the last round that went into the wallet; null in a round, and for who got none. */
  played: number | null;
  /** Coins from cheese delivered in the finale, on top of its points; after the round, what the wallet had room for. */
  finaleCoins: number;
  /** Its page has the shop or the hiding places open on the results. */
  shopOpen?: boolean;
  /** On the results: ready for the next round. */
  next?: boolean;
  /** Items paid for the next round, and those of this round. */
  reserved: Bought[];
  items: Bought[];
  seeks: number;
  pos: Vec3;
  yaw: number;
  air: boolean;
  lastMoveAt: number;
  /** Horizontal movement budget, m: refills with time at the body's speed, capped. */
  budget: number;
  /** Feet height of the last accepted grounded position (the jump limit counts from it). */
  groundY: number;
  /** When the last accepted grounded position was taken (airborne time counts from it), ms. */
  groundAt: number;
  /** The server landed this body: airborne uploads are refused until it reports standing. */
  landedByServer?: boolean;
  /** The flight this walker is in, null on the ground. */
  flight?: Flight | null;
  /**
   * A swing: its hoop comes down at `at`, where the cat looks then. `aim` is what is known of that, by what the cat had on its
   * screen at `seen`; without it the latest facing counts. While the news of it is on its way (`waits`) the room waits a little.
   * `told`: when and where the cat was when the news came. That may be before `at`, if the press was held up on its way.
   */
  swing: { at: number; aim?: Aim & { seen?: number }; waits?: boolean; told?: { at: number; pos: Vec3 } } | null;
  nextSwingAt: number;
  /** The object a disguised mouse looks like, since when, and whether it is still in the jump it changed in; null as a mouse. */
  mask: (PropState & { since: number }) | null;
  /** Disguise charges left, and when the next one arrives (null at the cap). */
  charges: number;
  nextChargeAt: number | null;
  /** In a mousetrap, and under the net of a net gun, until then, ms: `heldEnd` and `isHeld` (items.ts) know both. */
  heldUntil?: number | null;
  netUntil?: number | null;
  /** No other change of shape is accepted before this. */
  changeUntil: number;
  /** The map this connection last said it has loaded. */
  ready?: string | null;
  /** The piece of cheese it is taking. */
  take: Take | null;
  /** When it last let go of a piece, ms. */
  droppedAt: number | null;
  /** Pieces it brought to a hole this round, and its cheese points until the round is scored. */
  delivered: number;
  cheesePts: number;
  /** Its place in the cage, while it is there; and whether it has been there this round. */
  caged?: Caged | null;
  wasCaged?: boolean;
  /** Opening the cage. */
  opening?: Opening | null;
  /** Freed: nobody catches it before this, ms. */
  safeUntil?: number | null;
  /** How many times it opened the cage this round. */
  rescues?: number;
  /** In Infection: when this mouse turned into a cat, server ms; then how many mice it has caught (the first cat too), and how many of them with cheese. */
  turnedAt?: number | null;
  catches?: number;
  recovered?: number;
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
  /** The pieces of this round; none before seeking starts. */
  cheese: Piece[];
  /** Mice caught with cheese this round. */
  recoveries: number;
  nextJoin: number;
  nextBot: number;
  /** Solo settings applied when the creator joins (spec solo-play, atomic setup). */
  pendingSolo: SoloSettings | null;
  everJoined: boolean;
  /** When a room with no humans left is deleted (spec game-rooms, room expiry). */
  emptyUntil: number | null;
  /** Last position checkpoint, ms. */
  checkpointAt: number;
  /** When the number of bots last changed, and when the other settings did lately, ms. */
  lastSettingsAt: number;
  settingsTimes?: number[];
  /** When a human last disconnected (the empty-room expiry counts from it), ms. */
  lastDisconnectAt?: number | null;
  /** The map of this round, or of the last one between rounds. */
  map?: string;
  /** The map of the next round, chosen as soon as one ends so that it loads behind the results. */
  nextMap?: string;
  /** The light of this round, or of the last one between rounds, and of the next one. */
  light?: Light;
  nextLight?: Light;
  /** The lamps of an evening round; null by day and between rounds. */
  lamps?: Lamps | null;
  /** What ghosts have pranked this round; null between rounds and while pranks are switched off. */
  pranks?: Pranks | null;
  /** The cat's echo this round; null between rounds and while it is switched off. */
  echo?: Echo | null;
  /** A start that waits until everybody has loaded the next map; `deadline` is when it stops waiting. */
  starting?: boolean;
  /** The mode Infection of this round; null between rounds and in hide and seek. */
  infection?: Infection | null;
  /** The traps and poppers of this round; null without coins and between rounds. */
  items?: Items | null;
  /** Who pays the leader's price in the shop. */
  leaders?: string[];
  /**
   * The pause after a round: since when, ms (the end of the round, or later when a next one became possible); when it is over
   * (null while too few are here for one); and who keeps it going with the shop open.
   */
  endedAt?: number;
  pauseEnds?: number | null;
  shopping?: string | null;
  /** Times of bot roster changes in the last minute (at most ten, spec game-rooms). */
  rosterChanges?: number[];
}

export type Out = { to: "all" | string[]; msg: ServerMsg } | { close: string; code: number; reason: string };

export interface JoinResult {
  ok: boolean;
  playerId?: string;
}

export interface EngineOptions {
  /** Bots allowed by the Worker (BOTS_ENABLED). */
  botsEnabled: boolean;
  random?: () => string;
  /** How long a start waits for players who have not loaded its map, ms (none by default). */
  loadWaitMs?: number;
  /** The light of a round (the first is 1) on a map with light cords, for tests and simulations. */
  light?: (round: number) => Light;
  /** Ghost pranks, for tests and simulations. */
  pranks?: boolean;
  /** The cat's echo, for tests and simulations. */
  echo?: boolean;
  /** The net gun in the shop, for tests and simulations. */
  netGun?: boolean;
  /** The finale of a round, for tests and simulations. */
  finale?: boolean;
  /** The cage for caught mice, for tests and simulations (else src/shared/cage-switch.ts). */
  cage?: boolean;
  /** The mode Infection, for tests and simulations (else src/shared/infection-switch.ts). */
  infection?: boolean;
  /** Coins and the shop, for tests and simulations (else src/shared/economy-switch.ts). */
  economy?: boolean;
  /** The hiding places after a round, for tests and simulations (else src/shared/hiding-switch.ts). */
  hiding?: boolean;
}

const DEFAULT_SETTINGS: RoomSettings = { bots: 0, difficulty: "normal", botsSeek: false, seekerMode: "turns", solo: false };

/** Deterministic small hash for seeds and shuffles. */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** A number of 0..1 from a random string; every one takes a string of its own, so that none tells of another. */
function fraction(s: string): number {
  let h = hash(s);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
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

/** What others may know of a disguise: not how long it has lasted. */
function propState(m: PropState): PropState {
  return { slot: m.slot, seed: m.seed, tail: m.tail, turn: m.turn };
}

/** Ends a disguise and its charges with the player's part in the round. */
function dropMask(p: Player): void {
  p.heldUntil = p.netUntil = null;
  p.mask = null;
  p.charges = 0;
  p.nextChargeAt = null;
  p.changeUntil = 0;
}


/** How much an object that turns where it stands may touch what is beside it, m. */
const TURN_SLACK = 0.005;
/** A body this far from the ground it left is really in the air, m: the first moment of a jump is farther. */
const OFF_GROUND = 0.02;

/** A player's cheese business before a round, and after it is scored. */
function dropCheese(p: Player): void {
  p.take = null;
  p.droppedAt = null;
  p.delivered = 0;
  p.cheesePts = 0;
}

/** Spacing of the swept-body samples between two uploaded positions, m. */
const SWEEP_STEP = 0.05;
/**
 * When a body that stood at `groundY` (last accepted at `lastMoveAt`) and is airborne at height `y`
 * now took off: from the shared jump (rising branch) or, below the ground it left, from a fall from
 * rest. Standing still sends nothing, so the last accepted move may be much older.
 */
export function takeoffTime(lastMoveAt: number, now: number, y: number, groundY: number): number {
  const h = y - groundY;
  const v = MOVE.jumpSpeed;
  const g = MOVE.gravity;
  let t: number;
  if (h >= 0) t = h >= (v * v) / (2 * g) ? v / g : (v - Math.sqrt(Math.max(0, v * v - 2 * g * h))) / g;
  else t = Math.sqrt((-2 * h) / g);
  return Math.max(lastMoveAt, now - t * 1000);
}

/**
 * No flight on the flat lasts this long (a jump plus the longest fall is about 1.2 s): a body
 * airborne longer, silent or refused, lands where the server's own fall puts it, ms.
 */
const MAX_FLIGHT_MS = 1500;

/** How late an upload may come and still be judged by the moment it was sent, s. */
const LATE_S = 0.25;
/** How far over its curve a flight may be, m. */
const FLIGHT_SLACK = 0.02;

/** The highest a body can be above the ground it left, `t` s after the takeoff: a jump's own curve. */
export function jumpHeight(t: number): number {
  const top = Math.max(t, MOVE.jumpSpeed / MOVE.gravity);
  return MOVE.jumpSpeed * top - (MOVE.gravity * top * top) / 2;
}

export class RoomEngine {
  out: Out[] = [];
  /** Set when state worth persisting changed. */
  dirty = false;
  /** The room is over (never joined, or empty for the expiry time): the DO deletes its storage. */
  expired = false;
  readonly botsEnabled: boolean;
  private readonly random: () => string;
  private readonly loadWaitMs: number;
  private readonly maps: Maps;
  private readonly light: (round: number) => Light;
  /** For each cat: the mice it saw a moment ago, and the pieces of cheese it was not told of. */
  private inLantern = new Map<string, Set<string>>();
  private cheeseHidden = new Map<string, string>();
  private readonly pranks: boolean;
  private readonly echoOn: boolean;
  private readonly gunOn: boolean;
  /** What the snapshots have shown of the mice, for the swings. */
  readonly shown = new Shown();
  /** The ways of the mice, for the nets of the net gun. */
  readonly trails = new Trails();
  private readonly finale: boolean;
  private readonly cageOn: boolean;
  private readonly infectionOn: boolean;
  readonly economyOn: boolean;
  readonly hiding: boolean;
  /** Who hides where in this round, and what is told of it on the results. Never stored. */
  private record: HidingRecord | null = null;
  private story: HidingStory | null = null;
  /** The server has restarted while the cat was seeking. */
  private resumed = false;
  /** The purse each connection was last sent. */
  private pursesSent = new Map<string, string>();
  /** The traps and poppers each connection was last told of. */
  private itemsSent = new Map<string, string>();
  /** The map of this round, or of the last one between rounds. */
  map: MapDef;

  constructor(
    public state: RoomState,
    maps: Maps | MapDef,
    opts: EngineOptions = { botsEnabled: true },
  ) {
    this.cageOn = opts.cage ?? cageOn();
    this.infectionOn = opts.infection ?? infectionOn();
    const all = "boxes" in maps ? only(maps) : maps;
    this.maps = {
      byId: (id) => {
        const map = all.byId(id);
        return map && mapWithCage(map, this.cageOn);
      },
      next: (players, round, seed) => all.next(players, round, seed),
    };
    this.loadWaitMs = opts.loadWaitMs ?? 0;
    this.light = opts.light ?? lightOf;
    this.pranks = opts.pranks ?? pranksOn();
    this.echoOn = opts.echo ?? echoOn();
    this.gunOn = opts.netGun ?? netGunOn();
    this.finale = opts.finale ?? finaleOn();
    this.economyOn = opts.economy ?? economyOn();
    this.hiding = opts.hiding ?? HIDING_PLACES;
    const known = state.map === undefined ? null : this.maps.byId(state.map);
    if (!known) state.map = this.maps.next(ROOM.minPlayersToStart, state.round + 1, hash(state.code));
    this.map = mapWithCage(known ?? this.maps.byId(state.map!)!, this.cage);
    // A deploy may have dropped the map that was chosen.
    if (state.nextMap === undefined || !this.maps.byId(state.nextMap)) state.nextMap = state.map!;
    this.botsEnabled = opts.botsEnabled;
    this.random = opts.random ?? (() => crypto.randomUUID());
  }

  static create(code: string, ticket: string, now: number, maps: Maps | MapDef, solo: SoloSettings | null = null, opts?: EngineOptions): RoomEngine {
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
        cheese: [],
        recoveries: 0,
        nextJoin: 1,
        nextBot: 1,
        pendingSolo: solo,
        everJoined: false,
        emptyUntil: null,
        checkpointAt: now,
        lastSettingsAt: 0,
      },
      maps,
      opts,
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

  /** The rules the host has chosen, with the usual ones for the rest. */
  get rules(): RoomRules {
    return rulesOf(this.state.settings.rules);
  }

  /** The cage and the net gun are not part of Infection. */
  get cage(): boolean {
    return this.cageOn && this.rules.cage && !this.state.infection;
  }

  private get echo(): boolean {
    return this.echoOn && this.rules.echo;
  }

  /** Coins, the shop and everything sold in it. */
  get economy(): boolean {
    return this.economyOn && this.rules.shop;
  }

  get netGun(): boolean {
    return this.gunOn && !this.state.infection;
  }

  /** Whether a round with so many players is played as Infection. */
  infects(players: number): boolean {
    return this.infectionOn && this.state.settings.mode === "infection" && players >= INFECTION.minPlayers;
  }

  /** Hiders still in play: not caught, not forfeited (connected or in grace). */
  hidersInPlay(): Player[] {
    return this.players.filter((p) => p.role === "hider" && !p.forfeited);
  }

  /** The cat of the round: the first one, the only one with the echo and the items. */
  seeker(): Player | undefined {
    return this.players.find((p) => p.role === "seeker" && !p.turnedAt);
  }

  /** Every cat in the round: in Infection also the mice that have turned. */
  cats(): Player[] {
    return this.players.filter((p) => p.role === "seeker" && !p.left);
  }

  /** Lookup answer (spec game-hosting): colours held by humans are the taken ones; bots move off. */
  lookup(): { exists: boolean; phase: Phase; playerCount: number; takenColors: number[] } {
    const live = this.players.filter((p) => !p.left && !p.reservedFor);
    return { exists: true, phase: this.state.phase, playerCount: live.length, takenColors: this.humanColors() };
  }

  private humanColors(): number[] {
    return [...new Set(this.humans().map((p) => p.color))].sort((a, b) => a - b);
  }

  private ticketLive(now: number): boolean {
    return !!this.state.ticket && !this.state.ticketUsed && now < this.state.createdAt + ROOM.hostTicketMs;
  }

  // ---- Views ---------------------------------------------------------------------------------

  /** A late joiner of a round in progress: it learns nothing about single mice (spec realtime-sync). */
  private restricted(p: Player): boolean {
    return this.inRound() && (p.role === "spectator" || p.role === "none");
  }

  /** When the finale of this round begins, server ms; null before the cat seeks and in rooms without one. */
  get finaleAt(): number | null {
    const { phase, deadline, seekingMs, seekingStartedAt, infection } = this.state;
    if (!this.finale || phase !== "seeking" || deadline === null) return null;
    // The hunt for the last mouse moves the deadline, and is played as a finale from its beginning.
    return infection?.last ? Math.min(seekingStartedAt! + seekingMs - finaleMs(seekingMs), infection.last.at) : deadline - finaleMs(seekingMs);
  }

  /** The room as everyone sees it; for a restricted spectator a caught mouse still reads as a hider, also one in the cage. */
  view(restricted = false): RoomView {
    const s = this.state;
    return {
      code: s.code,
      phase: s.phase,
      round: s.round,
      deadline: s.deadline,
      seekingMs: s.seekingMs,
      ...(this.finaleAt === null ? {} : { finaleAt: this.finaleAt }),
      players: this.players
        .filter((p) => !p.left)
        .map((p): PlayerView => ({
          id: p.id,
          name: p.name,
          color: p.color,
          bot: p.bot,
          ...(p.botName ? { botName: p.botName } : {}),
          host: p.id === s.hostId,
          connected: p.bot || p.conn !== null,
          role: restricted && (p.role === "ghost" || p.role === "caged") ? "hider" : p.role,
          score: p.score,
          ...(p.turnedAt ? { turned: p.turnedAt } : {}),
          ...(s.phase === "results" && p.next ? { next: true as const } : {}),
        })),
      ...(s.infection ? { mode: "infection" as const, ...(s.infection.last ? { last: s.infection.last.id } : {}) } : {}),
      settings: { ...s.settings },
      results: s.results,
      map: s.map!,
      nextMap: this.inRound() ? s.map! : s.nextMap!,
      light: s.light ?? "day",
      nextLight: (this.inRound() ? s.light : s.nextLight) ?? "day",
      starting: !!s.starting,
    };
  }

  /** Whether `viewer` may see the state of `target` now (spec realtime-sync, role-based visibility). */
  canSee(viewer: Player, target: Player): boolean {
    if (viewer.id === target.id) return false;
    const phase = this.state.phase;
    if (phase !== "hiding" && phase !== "seeking") return false;
    if (target.left || target.role === "none" || target.role === "spectator") return false;
    if (viewer.role === "ghost") return true;
    if (viewer.role === "spectator" || viewer.role === "none") return target.role === "seeker";
    if (target.role === "ghost") return false;
    // Everybody knows where the cage is and who is in it.
    if (target.role === "caged") return true;
    // Cats see each other, by their lanterns too.
    if (viewer.role === "seeker") return phase !== "hiding" && (target.role === "seeker" || !this.hiddenFromCat(viewer, target));
    return true;
  }

  statesFor(viewer: Player): PlayerState[] {
    return this.players.filter((t) => this.canSee(viewer, t)).map((t) => ({ id: t.id, pos: t.pos, yaw: t.yaw, air: t.air, ...(t.mask ? { prop: propState(t.mask) } : {}) }));
  }

  private sendRoom(now: number): void {
    this.chooseMap(now);
    this.sendPurses();
    // To those who are here now, by name: "all" would also reach somebody who joins before this goes out, and the whole room is
    // not for a watcher.
    const watching = this.players.filter((p) => !p.bot && p.conn && this.restricted(p)).map((p) => p.conn!);
    const others = this.players.filter((p) => !p.bot && p.conn && !this.restricted(p)).map((p) => p.conn!);
    if (others.length) this.out.push({ to: others, msg: { t: "room", now, room: this.view() } });
    if (watching.length) this.out.push({ to: watching, msg: { t: "room", now, room: this.view(true) } });
  }

  /** Tells every player about their own coins if that changed. */
  private sendPurses(): void {
    // Switched on again, everybody is told anew.
    if (!this.economy) return this.pursesSent.clear();
    const now = new Map<string, string>();
    for (const p of this.players) {
      if (p.bot || !p.conn) continue;
      const purse = purseOf(this, p);
      const json = JSON.stringify(purse);
      now.set(p.conn, json);
      if (this.pursesSent.get(p.conn) !== json) this.toPlayer(p, { t: "purse", purse });
    }
    this.pursesSent = now;
  }

  private notice(code: string, params?: Record<string, string | number>): void {
    this.out.push({ to: "all", msg: { t: "notice", code, ...(params ? { params } : {}) } });
  }

  private toPlayer(p: Player, msg: ServerMsg): void {
    if (!p.bot && p.conn) this.out.push({ to: [p.conn], msg });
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
      this.out.push({ to: [conn], msg: { t: "error", code, ...(code === "color_taken" ? { taken: this.humanColors() } : {}) } });
      return { ok: false };
    };
    // Rejoin with a token.
    const back = msg.token ? this.players.find((p) => !p.bot && !p.left && p.token === msg.token) : undefined;
    if (back) {
      if (back.conn && back.conn !== conn) this.out.push({ close: back.conn, code: CLOSE.replaced, reason: "replaced" });
      back.conn = conn;
      back.take = null;
      this.stopOpening(back, now);
      back.graceUntil = null;
      // It may be a reloaded page: only what this connection says counts.
      back.ready = msg.ready ?? null;
      s.emptyUntil = null;
      if (!s.hostId && !this.ticketLive(now)) s.hostId = back.id;
      this.arrived(back, now);
      this.dirty = true;
      this.welcome(back, conn, now);
      if (this.inRound() && (back.role === "seeker" || back.role === "hider" || back.role === "caged" || back.role === "ghost")) {
        // The rejoining client starts from its last accepted pose, then reports where it is.
        this.toPlayer(back, { t: "correct", pos: back.pos, yaw: back.yaw, ...(back.mask ? { turn: back.mask.turn } : {}) });
        this.toPlayer(back, { t: "resync" });
        if (back.role === "hider") this.sendMask(back);
      }
      // Back before the others: perhaps everybody who is here has pressed Next by now.
      if (!this.startIfReady(now)) this.sendRoom(now);
      return { ok: true, playerId: back.id };
    }
    if (msg.token) {
      // An unknown token: the seat was released (its grace ran out). Say so instead of seating a
      // new player silently; the client clears the token and offers the form again.
      this.out.push({ to: [conn], msg: { t: "error", code: "expired" } });
      return { ok: false };
    }
    const name = sanitizeName(msg.name);
    if (!name) return reject("bad_name");
    if (!isValidColor(msg.color)) return reject("bad_color");
    // Validate everything before changing anything.
    const withTicket = !!msg.ticket && msg.ticket === s.ticket && this.ticketLive(now);
    const taken = this.humanColors();
    const color = msg.anyColor && taken.includes(msg.color) ? this.freeColor(msg.color) : msg.color;
    if (taken.includes(color)) return reject("color_taken");
    const seated = this.players.filter((p) => !p.left && !p.reservedFor);
    const reserved = this.ticketLive(now) && !withTicket ? 1 : 0;
    let botOut: Player | null = null;
    if (seated.length + reserved >= ROOM.maxPlayers) {
      // A bot gives up its place to a human (spec solo-play): the newest bot leaves; during a round
      // it is reserved and leaves once the round is scored.
      botOut = [...seated].reverse().find((p) => p.bot) ?? null;
      if (!botOut) return reject("full");
      if (this.inRound() && this.bots().filter((b) => b.reservedFor).length >= BOTS.maxReserved) return reject("full");
    }
    const id = `p${s.nextJoin}`;
    if (botOut) {
      if (this.inRound()) botOut.reservedFor = id;
      else this.removePlayer(botOut);
    }
    // A bot holding the colour moves to a free one.
    for (const b of this.bots()) if (b.color === color) b.color = this.freeColor(b.color, color);
    const p = this.newPlayer(id, now);
    p.name = dedupeName(name, this.humans().map((x) => x.name));
    p.color = color;
    p.token = this.random();
    p.ready = msg.ready ?? null;
    p.joinOrder = s.nextJoin++;
    p.conn = conn;
    s.players.push(p);
    s.everJoined = true;
    s.emptyUntil = null;
    if (withTicket) {
      s.ticketUsed = true;
      s.hostId = p.id;
    } else if (!s.hostId && !this.ticketLive(now)) s.hostId = p.id;
    this.arrived(p, now);
    this.dirty = true;
    if (withTicket && s.pendingSolo) {
      // Atomic solo setup: bots, seeker mode and the start of the round in one step.
      this.applySolo(s.pendingSolo, now);
      s.pendingSolo = null;
      this.start(now);
      this.welcome(p, conn, now);
      return { ok: true, playerId: p.id };
    }
    this.welcome(p, conn, now);
    this.notice("joined", { name: p.name });
    this.sendRoom(now);
    return { ok: true, playerId: p.id };
  }

  private newPlayer(id: string, now: number): Player {
    return {
      id,
      name: "",
      color: 0,
      bot: false,
      token: "",
      joinOrder: 0,
      conn: null,
      graceUntil: null,
      left: false,
      reservedFor: null,
      role: this.inRound() ? "spectator" : "none",
      caughtAt: null,
      forfeited: false,
      score: 0,
      wallet: 0,
      played: null,
      finaleCoins: 0,
      reserved: [],
      items: [],
      seeks: 0,
      pos: [...this.map.catSpawn.pos] as Vec3,
      yaw: 0,
      air: false,
      lastMoveAt: now,
      budget: 0,
      groundY: 0,
      groundAt: now,
      swing: null,
      nextSwingAt: 0,
      mask: null,
      charges: 0,
      nextChargeAt: null,
      changeUntil: 0,
      take: null,
      droppedAt: null,
      delivered: 0,
      cheesePts: 0,
    };
  }

  private welcome(p: Player, conn: string, now: number): void {
    this.chooseMap(now);
    this.out.push({ to: [conn], msg: { t: "welcome", you: p.id, token: p.token, now, room: this.view(this.restricted(p)), states: this.statesFor(p) } });
    if (this.state.cheese.length) this.sendCheese([p]);
    if (this.state.lamps) this.toPlayer(p, { t: "lights", lights: lampsView(this.state.lamps, this.map) });
    this.sendPranks(p, now);
    this.sendEcho(p, now);
    if (this.inRound()) this.sendCage(undefined, [p], now);
    if (this.story) this.toPlayer(p, { t: "hiding", story: this.story });
  }

  /**
   * The connection closed. Only the player's current connection counts (stale ones are fenced). Who has `left` the room does
   * not come back: what the end of the grace period does happens at once.
   */
  disconnect(conn: string, now: number, left = false): void {
    this.advance(now);
    const p = this.players.find((x) => x.conn === conn);
    if (!p) return;
    p.conn = null;
    p.take = null;
    this.stopOpening(p, now);
    p.graceUntil = now + ROOM.graceMs;
    this.drop(p, now);
    if (!p.bot) this.state.lastDisconnectAt = now;
    // With nobody here the bots stand still, and so do their paws.
    if (!this.connectedHumans().length) 
      for (const b of this.bots()) {
        b.take = null;
        this.stopOpening(b, now);
      }
    if (left) this.graceExpired(p, now);
    this.setPause(now);
    this.dirty = true;
    this.sendRoom(now);
    this.startIfLoaded(now);
    this.startIfReady(now);
  }

  /** Counts a bot roster change; false when the room already had ten in the last minute. */
  private rosterChange(now: number): boolean {
    const list = (this.state.rosterChanges ?? []).filter((t) => now - t < 60_000);
    if (list.length >= BOTS.rosterChangesPerMinute) {
      this.state.rosterChanges = list;
      return false;
    }
    list.push(now);
    this.state.rosterChanges = list;
    return true;
  }

  /** A free colour: one nobody holds, else one only bots hold (never a human's). */
  private freeColor(prefer: number, avoid = -1): number {
    const human = new Set(this.humanColors());
    const any = new Set(this.players.filter((p) => !p.left).map((p) => p.color));
    for (const pool of [any, human])
      for (let i = 0; i < PALETTE.length; i++) {
        const c = (prefer + i) % PALETTE.length;
        if (c !== avoid && !pool.has(c)) return c;
      }
    return prefer;
  }

  /** The name of the `n`th bot of the room: the next one in the table that no bot here has. */
  private freeBotName(n: number): number {
    const names = Array.from({ length: BOTS.names }, (_, i) => ((n - 1 + i) % BOTS.names) + 1);
    return names.find((name) => !this.bots().some((b) => b.botName === name)) ?? names[0]!;
  }

  private removePlayer(p: Player): void {
    this.state.players = this.players.filter((x) => x !== p);
    this.dirty = true;
  }

  // ---- Bots ----------------------------------------------------------------------------------

  /** Brings the bot count to `n` within the room limit (one place kept for a live ticket). */
  setBotCount(n: number, now: number): void {
    const s = this.state;
    const want = this.botsEnabled ? Math.max(0, Math.min(BOTS.maxBots, Math.floor(n))) : 0;
    s.settings.bots = want;
    const active = () => this.bots().filter((b) => !b.reservedFor);
    const room = ROOM.maxPlayers - this.humans().length - (this.ticketLive(now) ? 1 : 0);
    // While bots are reserved for late joiners, none are added.
    const target = Math.max(0, Math.min(want, room));
    while (active().length > target) {
      const b = active()[active().length - 1]!;
      if (this.inRound()) b.reservedFor = "host";
      else this.removePlayer(b);
    }
    while (active().length < target && !this.bots().some((b) => b.reservedFor)) {
      const b = this.newPlayer(`b${s.nextBot}`, now);
      b.bot = true;
      b.botName = this.freeBotName(s.nextBot);
      b.joinOrder = 1000 + s.nextBot;
      b.color = this.freeColor(s.nextBot * 3);
      s.nextBot++;
      s.players.push(b);
    }
    this.dirty = true;
  }

  /** Another number of bots, chosen by the host. */
  private changeBots(n: number, now: number): void {
    const could = this.canStart(now);
    this.setBotCount(n, now);
    // Next was pressed for a round with a friend who is away, not for one with these bots.
    if (!could && this.canStart(now)) for (const x of this.connectedHumans()) x.next = false;
  }

  /** The number of bots that came with a start: it counts as a change, but is never too early or one too many. */
  private takeBots(n: number | undefined, now: number): void {
    if (n === undefined || n === this.state.settings.bots || !this.botsEnabled) return;
    this.rosterChange(now);
    this.state.lastSettingsAt = now;
    this.changeBots(n, now);
    this.setPause(now);
  }

  private applySolo(solo: SoloSettings, now: number): void {
    const st = this.state.settings;
    st.solo = true;
    st.difficulty = solo.difficulty;
    st.seekerMode = solo.role === "seeker" ? "host" : solo.role === "mouse" ? "notHost" : "turns";
    st.botsSeek = solo.role !== "seeker";
    // With too few players the mode is only shown.
    this.setMode(this.expected(now, solo.bots) < INFECTION.minPlayers ? "hide" : solo.mode);
    this.setRules({ ...DEFAULT_RULES, ...solo.rules });
    this.setBotCount(solo.bots, now);
  }

  /** What the host's device remembers of an earlier room, before anybody is here. */
  choose({ mode, rules }: RoomChoice): void {
    this.setMode(mode);
    if (rules) this.setRules(rules);
  }

  /** Changes these rules of the room. Without the shop everybody has back what they paid for the next round. */
  private setRules(rules: Partial<RoomRules>): void {
    const st = this.state.settings;
    const changed = changedRules({ ...st.rules, ...rules });
    if (changed) st.rules = changed;
    else delete st.rules;
    if (this.economy) return;
    for (const p of this.players) {
      const back = p.reserved.reduce((sum, b) => sum + b.paid, 0);
      if (!back) continue;
      p.reserved = [];
      addCoins(p, back);
      this.toPlayer(p, { t: "notice", code: "refund", params: { coins: back } });
    }
  }

  private setMode(mode: RoundMode | undefined): void {
    const st = this.state.settings;
    if (this.infectionOn && mode === "infection") st.mode = mode;
    else delete st.mode;
  }

  // ---- Messages ------------------------------------------------------------------------------

  message(playerId: string, msg: ClientMsg, now: number): void {
    this.advance(now);
    const p = this.player(playerId);
    if (!p || p.left) return;
    const host = p.id === this.state.hostId;
    const refuse = (code: "not_allowed" | "rate_limited") => this.toPlayer(p, { t: "error", code });
    switch (msg.t) {
      case "move":
        this.move(p, msg.pos, msg.yaw, msg.air, now, msg.turn);
        if (msg.aim && p.swing?.waits) {
          p.swing = { at: p.swing.at, aim: { yaw: msg.yaw, ...msg.aim }, told: { at: now, pos: [...p.pos] } };
          // The hoop is down already: the news of it was on its way.
          if (p.swing.at <= now) this.resolveSwing(p, now);
        }
        return;
      case "swing":
        return this.startSwing(p, msg.yaw, now, msg.pitch);
      case "mask":
        return this.setMask(p, msg.on, now);
      case "take":
        return this.startTake(p, msg.piece, now);
      case "letGo":
        p.take = null;
        this.stopOpening(p, now);
        return;
      case "open":
        this.startOpening(p, now);
        return;
      case "toGhost":
        this.becomeGhost(p, now);
        return;
      case "drop":
        return this.drop(p, now);
      case "pull":
        return this.pull(p, msg.id, now);
      case "prank":
        this.prank(p, now);
        return;
      case "echo":
        this.callEcho(p, now);
        return;
      case "buy":
        return this.buy(p, msg.item);
      case "shop":
        return this.setShopping(p, msg.open, now);
      case "use":
        this.use(p, msg.item, msg.yaw, msg.pitch, now);
        return;
      case "start":
        // After a round everybody says for themselves that they are ready.
        if (!host || this.state.phase !== "lobby" || this.state.starting) return;
        if (this.expected(now, msg.bots) < ROOM.minPlayersToStart) return refuse("not_allowed");
        this.takeBots(msg.bots, now);
        if (!this.start(now)) refuse("not_allowed");
        return;
      case "next":
        if (this.state.phase !== "results" || this.state.starting) return;
        if (p.next && this.canStart(now)) return;
        if (this.expected(now, host ? msg.bots : undefined) < ROOM.minPlayersToStart) return refuse("not_allowed");
        if (host) this.takeBots(msg.bots, now);
        p.next = true;
        this.dirty = true;
        if (!this.startIfReady(now)) this.sendRoom(now);
        return;
      case "ready":
        p.ready = msg.map;
        this.dirty = true;
        this.startIfLoaded(now);
        return;
      case "toLobby":
        if (!host || this.state.phase !== "results") return;
        this.toLobby(now);
        return;
      case "settings": {
        if (!host || this.inRound()) return;
        const st = this.state.settings;
        const changed = (msg.difficulty !== undefined && msg.difficulty !== st.difficulty) || (msg.botsSeek !== undefined && msg.botsSeek !== st.botsSeek) || (msg.seekerMode !== undefined && msg.seekerMode !== st.seekerMode) || (msg.bots !== undefined && msg.bots !== st.bots) || (msg.mode !== undefined && msg.mode !== (st.mode ?? "hide")) || (!!msg.rules && JSON.stringify({ ...this.rules, ...msg.rules }) !== JSON.stringify(this.rules));
        if (!changed) return;
        if (msg.bots !== undefined && !this.botsEnabled) return refuse("not_allowed");
        // With too few players the mode is only shown.
        if (msg.mode === "infection" && msg.mode !== st.mode && (!this.infectionOn || this.expected(now, msg.bots) < INFECTION.minPlayers)) return refuse("not_allowed");
        const times = (this.state.settingsTimes ?? []).filter((t) => now - t < BOTS.settingsBurst.ms);
        if (times.length >= BOTS.settingsBurst.changes) return refuse("rate_limited");
        if (msg.bots !== undefined && msg.bots !== st.bots) {
          if (now - this.state.lastSettingsAt < BOTS.settingsIntervalMs || !this.rosterChange(now)) return refuse("rate_limited");
          this.state.lastSettingsAt = now;
        }
        this.state.settingsTimes = [...times, now];
        if (msg.difficulty) st.difficulty = msg.difficulty;
        if (msg.botsSeek !== undefined) st.botsSeek = msg.botsSeek;
        if (msg.seekerMode) st.seekerMode = msg.seekerMode;
        if (msg.mode) this.setMode(msg.mode);
        if (msg.rules) this.setRules(msg.rules);
        if (msg.bots !== undefined) this.changeBots(msg.bots, now);
        this.setPause(now);
        this.dirty = true;
        this.sendRoom(now);
        return;
      }
      case "soloNext": {
        // Change settings and start the next round as one request (spec solo-play): applied
        // together or not at all.
        if (!host || this.state.phase !== "results" || this.state.starting) return;
        // With a friend here nobody starts for the others.
        if (!this.botsEnabled || this.connectedHumans().length > 1) return refuse("not_allowed");
        if (now - this.state.lastSettingsAt < BOTS.settingsIntervalMs) return refuse("rate_limited");
        if (msg.solo.bots !== this.state.settings.bots && (this.state.rosterChanges ?? []).filter((t) => now - t < 60_000).length >= BOTS.rosterChangesPerMinute) return refuse("rate_limited");
        const backup = JSON.stringify(this.state);
        const outLen = this.out.length;
        this.applySolo(msg.solo, now);
        if (!this.start(now)) {
          this.state = JSON.parse(backup) as RoomState;
          this.out.length = outLen;
          this.pursesSent.clear();
          return refuse("not_allowed");
        }
        this.state.lastSettingsAt = now;
        if (msg.solo.bots !== JSON.parse(backup).settings.bots) this.rosterChange(now);
        return;
      }
      case "join":
        return;
    }
  }

  /**
   * Movement check (spec realtime-sync): a horizontal budget that refills with time at the body's
   * speed, the swept body clear of the map between the two positions, the jump limit above the last
   * ground, a ground claim that stands on something, the bounds and the frozen cat.
   */
  move(p: Player, pos: Vec3, yaw: number, air: boolean, now: number, turnTo?: number): void {
    if (this.inRound() && p.role === "caged") {
      // It may look around.
      p.yaw = yaw;
      if (Math.hypot(...pos.map((v, i) => v - p.pos[i]!)) > 0.05) this.toPlayer(p, { t: "correct", pos: p.pos });
      return;
    }
    if (!this.inRound() || (p.role !== "seeker" && p.role !== "hider" && p.role !== "ghost")) return;
    const correct = () => this.toPlayer(p, { t: "correct", pos: p.pos, ...(p.mask ? { turn: p.mask.turn } : {}) });
    if (p.role === "seeker" && this.state.phase === "hiding") {
      p.yaw = yaw;
      if (pos.some((v, i) => Math.abs(v - p.pos[i]!) > 1e-3)) correct();
      return;
    }
    if (isHeld(p, now)) {
      if (Math.hypot(...pos.map((v, i) => v - p.pos[i]!)) > 0.05) correct();
      else p.yaw = yaw;
      return;
    }
    if (heldEnd(p)) {
      // Held time earns no way afterwards.
      p.lastMoveAt = Math.max(p.lastMoveAt, heldEnd(p));
      p.heldUntil = p.netUntil = null;
      // It has stood there all the time: it may jump at once.
      p.landedByServer = false;
    }
    const elapsed = Math.max(0, now - p.lastMoveAt) / 1000;
    const b = this.map.bounds;
    const inBounds = pos.every((v, i) => v >= b.min[i]! - 1e-6 && v <= b.max[i]! + 1e-6);
    const from = p.pos;
    const dist = Math.hypot(pos[0] - from[0], pos[2] - from[2]);
    let ok: boolean;
    let flight: Flight | null = null;
    let refill: number;
    let cost: number;
    if (p.role === "ghost") {
      // Never on the shell of the house. Kept inside, not refused: one caught beside a wall starts there.
      if (inBounds) pos = insideForGhost(pos, this.map);
      const cap = MOVE.ghostSpeed * (MOVE.maxCreditMs / 1000) + MOVE.tolerance;
      refill = Math.min(cap, p.budget + MOVE.ghostSpeed * elapsed);
      cost = Math.hypot(pos[0] - from[0], pos[1] - from[1], pos[2] - from[2]);
      ok = inBounds && cost <= refill + 1e-6;
    } else {
      // An object is slow on the ground and a little faster in a jump, from the take-off to the landing;
      // calling the ground air does not make it faster.
      const off = (y: number, inAir: boolean) => inAir && Math.abs(y - p.groundY) > OFF_GROUND;
      const slow = !p.mask ? 1 : off(pos[1], air) || off(from[1], p.air) ? DISGUISE.airFactor : DISGUISE.speedFactor;
      const loaded = !!this.carriedBy(p);
      const speed = loaded ? MOVE.carrierSpeed : MOVE.mouseSpeed * slow;
      const way = (ms: number) => (p.role === "seeker" ? catWayOf(!!p.turnedAt, this.finaleAt, now, ms) : (speed * ms) / 1000);
      const dims = p.role === "seeker" ? BODY.cat : BODY.mouse;
      const turned = p.mask && turnTo !== undefined ? wrapAngle(turnTo) : null;
      const solid = turned === null ? this.collisionFor(p) : disguisedCollision(this.map, { slot: p.mask!.slot, turn: turned }, this.otherMasks(p));
      // It may have turned before, on or after the way: only the end is known exactly.
      const swept = turned === null ? solid : turningCollision(this.map, p.mask!.slot, p.mask!.turn, turned, this.otherMasks(p));
      const cap = way(MOVE.maxCreditMs) + MOVE.tolerance;
      refill = Math.min(cap, p.budget + way(elapsed * 1000));
      cost = dist;
      flight = p.air && p.flight ? p.flight : air || p.air ? this.takeoff(p, pos, now, dims, solid) : null;
      const rise = pos[1] - (flight?.from ?? p.groundY);
      const fall = from[1] - pos[1];
      ok =
        inBounds &&
        pos[1] + dims.height <= b.max[1] + 1e-6 &&
        dist <= refill + 1e-6 &&
        // A mouse with cheese steps up but never jumps: in the air it only comes down.
        rise <= (loaded && !air ? MOVE.stepUp + 1e-3 : MOVE.maxRise) &&
        (!loaded || !air || fall >= -1e-3) &&
        fall <= MOVE.maxFallSpeed * Math.max(elapsed, 0.05) + MOVE.tolerance &&
        this.flightOk(p, pos, air, now, flight) &&
        this.sweptClear(from, pos, dims, swept) &&
        (turned === null || (!bodyBlocked(solid.boxes, pos, dims) && this.hadRoomToTurn(p, pos, turned))) &&
        (air || this.standing(pos, dims, solid));
      if (ok && turned !== null) p.mask!.turn = turned;
    }
    if (!ok) {
      // A refused move keeps the refilled budget; only accepted moves spend it.
      p.lastMoveAt = now;
      p.budget = Math.max(0, refill);
      // The correction puts a body in the air at rest: from there it falls, and staying is no answer.
      if (p.air && p.role !== "ghost") p.flight = { from: from[1] - FLIGHT_SLACK - 1e-3, at: now, falls: true, down: true };
      correct();
      return;
    }
    p.budget = refill - cost;
    if (p.role !== "ghost" && !air) {
      p.groundY = pos[1];
      p.groundAt = now;
      p.landedByServer = false;
      p.flight = null;
    } else if (flight) {
      if (!p.air) p.groundAt = flight.at;
      const sinks = p.air && pos[1] < from[1] - 1e-3;
      // One that has only sunk since the last ground walked off a ledge.
      p.flight = { ...flight, falls: flight.falls || (sinks && !flight.down && from[1] <= p.groundY + 1e-3), down: flight.down || sinks };
    }
    p.pos = [pos[0], pos[1], pos[2]];
    p.yaw = yaw;
    p.air = air;
    p.lastMoveAt = now;
    if (this.netGun && p.role === "hider") this.trails.moved(p.id, from, p.pos, now);
    this.checkTraps(p, from, now);
    if (p.take && !stillAt(p.take.from, p.pos)) this.cancelTake(p);
    this.checkOpening(p, now);
    this.deliverAt(p, now);
  }

  /**
   * Whether a disguised mouse had room to turn its object to `turn`, by the client's own rule. Only one
   * that stands still is judged: on the move the object may slide into the furniture at any angle (its
   * body is a mouse's), and turning and sliding between two uploads come in an order nobody tells.
   */
  private hadRoomToTurn(p: Player, pos: Vec3, turn: number): boolean {
    if (p.pos.some((v, i) => Math.abs(v - pos[i]!) > 1e-3)) return true;
    return turnFits(this.map, { slot: p.mask!.slot, pos, turn: p.mask!.turn }, turn, this.otherMasks(p), TURN_SLACK);
  }

  /**
   * The flight that the first airborne position `pos` belongs to. The body may have walked onto a
   * ledge since its last upload and left the ground there, so the flight begins at the highest ground
   * it could step onto on the way.
   */
  private takeoff(p: Player, pos: Vec3, now: number, dims: { radius: number }, solid: Collision): Flight {
    let from = p.groundY;
    const n = Math.max(1, Math.ceil(Math.hypot(pos[0] - p.pos[0], pos[2] - p.pos[2]) / SWEEP_STEP));
    for (let i = 0; i <= n; i++) {
      const x = p.pos[0] + ((pos[0] - p.pos[0]) * i) / n;
      const z = p.pos[2] + ((pos[2] - p.pos[2]) * i) / n;
      // A little wider than the body: its real path was not quite straight.
      from = Math.max(from, supportBelow(solid.boxes, x, z, dims.radius + 0.05, from + MOVE.stepUp) ?? from);
    }
    const falls = pos[1] < p.groundY - MOVE.stepUp;
    // Standing still sends nothing, so the last accepted move may be much older than the takeoff.
    return { from, at: takeoffTime(p.lastMoveAt, now, falls ? pos[1] : Math.max(from, pos[1]), from), falls, down: falls };
  }

  /**
   * A flight goes up at most once and then only down, and at every moment the body is no higher than
   * a jump (or a fall) from where it began would have it: nobody hovers or bounces in the air. The
   * height counts, not the fall since the last upload: one that came late, or two at once, tell the
   * truth too.
   */
  private flightOk(p: Player, pos: Vec3, air: boolean, now: number, flight: Flight | null): boolean {
    if (!flight) return true;
    // A body the server landed must report the ground before it may fly again.
    if (air && p.landedByServer) return false;
    // It may have landed and taken a step up since the last upload.
    if (p.air && flight.down && pos[1] > p.pos[1] + (air ? 0 : MOVE.stepUp) + 1e-3) return false;
    if (!air) return true;
    const t = Math.max(0, (now - flight.at) / 1000 - LATE_S);
    return pos[1] <= flight.from + (flight.falls ? (-MOVE.gravity * t * t) / 2 : jumpHeight(t)) + FLIGHT_SLACK;
  }

  /**
   * The authoritative pose never hangs in the air: a walker airborne for longer than any real
   * flight (silent, or with its updates refused) falls with the shared physics to where it lands
   * (collision-safe), and that is the pose corrections send.
   */
  private settleAirborne(now: number): void {
    if (!this.inRound()) return;
    // Bots stay frozen while no human is connected (spec bot-players).
    const botsFrozen = !this.connectedHumans().some((h) => h.graceUntil === null);
    for (const p of this.players) {
      if ((p.bot && botsFrozen) || !p.air || (p.role !== "hider" && p.role !== "seeker") || now - p.groundAt < MAX_FLIGHT_MS) continue;
      const from = p.pos;
      p.pos = this.landing(p);
      p.air = false;
      p.groundY = p.pos[1];
      p.groundAt = now;
      p.lastMoveAt = now;
      p.landedByServer = true;
      p.flight = null;
      this.toPlayer(p, { t: "correct", pos: p.pos });
      this.checkTraps(p, from, now);
    }
  }

  /** A body of a round saved before something stood there (the cage) goes to the nearest place where it fits (spec realtime-sync). */
  private makeFit(p: Player, now: number): void {
    if (p.role !== "hider" && p.role !== "seeker") return;
    const dims = p.role === "seeker" ? BODY.cat : BODY.mouse;
    const solid = this.collisionFor(p);
    if (!bodyBlocked(solid.boxes, p.pos, dims)) return;
    const pos = nearestFit(solid, p.pos, dims) ?? (p.role === "seeker" ? this.map.catSpawn : this.map.mouseSpawns[0]!).pos;
    stand(p, { pos, yaw: p.yaw }, now);
    this.dirty = true;
    this.toPlayer(p, { t: "correct", pos: p.pos });
  }

  /** Where a walker in the air comes down if it falls from here. */
  private landing(p: Player): Vec3 {
    const dims = p.role === "seeker" ? BODY.cat : BODY.mouse;
    let body: Body = { pos: [...p.pos] as Vec3, vy: 0, onGround: false };
    for (let i = 0; i < 600 && !body.onGround; i++) body = step(body, { vx: 0, vz: 0, jump: false }, MOVE.dt, this.collisionFor(p), dims);
    return body.pos;
  }

  /** What a player's body collides with: the map, and for a disguised one also what its object must not overlap. */
  collisionFor(p: Player): Collision {
    return p.mask ? disguisedCollision(this.map, p.mask, this.otherMasks(p)) : this.map;
  }

  private otherMasks(p: Player): PropBody[] {
    return this.hidersInPlay().flatMap((h) => (h !== p && h.mask ? [{ slot: h.mask.slot, pos: h.pos, turn: h.mask.turn }] : []));
  }

  /** Whether a body stands on the floor or on a box top at `pos`. */
  private standing(pos: Vec3, dims: { radius: number }, solid: Collision): boolean {
    if (Math.abs(pos[1] - this.map.bounds.min[1]) < 1e-3) return true;
    const top = supportBelow(solid.boxes, pos[0], pos[2], dims.radius, pos[1] + 1e-3);
    return top !== null && Math.abs(top - pos[1]) < 0.02;
  }

  /**
   * Whether the body passes from `a` to `b` without going through the map. The samples follow the
   * straight path, height included, with a body lifted by the step-up and slightly thinner, so
   * stepping onto a ledge or clipping an edge in a jump arc between two uploads does not count,
   * while a wall, a floor or a table top passed through from below still does. The head stays
   * under the top of the bounds.
   */
  sweptClear(a: Vec3, b: Vec3, dims: { radius: number; height: number }, solid: Collision = this.map): boolean {
    if (bodyBlocked(solid.boxes, b, dims)) return false;
    const thin = { radius: dims.radius * 0.6, height: Math.max(0.05, dims.height - MOVE.stepUp - 0.05) };
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / SWEEP_STEP);
    for (let i = 1; i < n; i++) {
      const k = i / n;
      const p: Vec3 = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + MOVE.stepUp + 0.02, a[2] + (b[2] - a[2]) * k];
      if (bodyBlocked(solid.boxes, p, thin)) return false;
      if (a[1] + (b[1] - a[1]) * k + dims.height > this.map.bounds.max[1] + 1e-6) return false;
    }
    return true;
  }

  // ---- Disguise (spec hider-disguise) ---------------------------------------------------------

  /**
   * A mouse asks to turn into the nearest object (`on`), or back. Refusals cost no charge. The object
   * faces the way the real one does, or by `turn` from it (bots) where that fits.
   */
  setMask(p: Player, on: boolean, now: number, turn = 0): void {
    if (!this.inRound() || p.role !== "hider" || p.forfeited) return;
    const refuse = (error: MaskError) => this.sendMask(p, error);
    // Asking to return after the time ran out just gets the state again.
    if (!on && !p.mask) return this.sendMask(p);
    if (on && this.carriedBy(p)) return refuse("carrying");
    if (now < p.changeUntil || (on && (p.mask || isHeld(p, now)))) return refuse("busy");
    if (!on) return this.unmask(p, now);
    const slot = this.maskFor(p);
    if (typeof slot !== "string") return refuse(slot.error);
    p.charges--;
    p.nextChargeAt = now + DISGUISE.rechargeMs;
    p.changeUntil = now + DISGUISE.changeMs;
    const body = { slot, pos: p.pos, turn: 0 };
    if (turn && turnFits(this.map, body, turn, this.otherMasks(p))) body.turn = wrapAngle(turn);
    p.mask = { slot, seed: hash(`${this.state.code}:${this.state.round}:${p.id}:${now}`), tail: pickTail(this.map, body, p.yaw), turn: body.turn, since: now };
    if (p.take) this.cancelTake(p);
    this.checkOpening(p, now);
    this.dirty = true;
    this.sendMask(p);
  }

  /** The object a mouse would become here, or why it cannot. */
  maskFor(p: Player): string | { error: MaskError } {
    const source = nearestSource(this.map, p.pos);
    if (!source) return { error: "nothingNear" };
    if (p.charges < 1) return { error: "noCharge" };
    const slot = source.placement.slot;
    return bodyBlocked(disguisedCollision(this.map, { slot, turn: 0 }, this.otherMasks(p)).boxes, p.pos, BODY.mouse) ? { error: "noRoom" } : slot;
  }

  /** Back to a mouse on the same spot: the object only went where the mouse fits. */
  private unmask(p: Player, now: number): void {
    p.mask = null;
    p.changeUntil = now + DISGUISE.changeMs;
    this.dirty = true;
    this.sendMask(p);
  }

  /** `extra`: not the one the mouse waits for, so the wait for that goes on. */
  private chargeArrived(p: Player, at: number, extra = false): void {
    p.charges = Math.min(maxCharges(p), p.charges + 1);
    p.nextChargeAt = p.charges >= maxCharges(p) ? null : extra ? p.nextChargeAt : at + DISGUISE.rechargeMs;
    this.sendMask(p);
  }

  private sendMask(p: Player, error?: MaskError): void {
    this.toPlayer(p, { t: "mask", mask: { charges: p.charges, nextAt: p.nextChargeAt, prop: p.mask ? propState(p.mask) : null, since: p.mask?.since ?? 0 }, ...(error ? { error } : {}) });
  }

  // ---- Cheese (spec cheese-heist) --------------------------------------------------------------

  /** The piece a mouse carries. */
  carriedBy(p: Player): Piece | undefined {
    return this.state.cheese.find((c) => c.state === "carried" && c.carrier === p.id);
  }

  /** The cheese as `viewer` may know it: a restricted spectator only learns of pieces at their spots. */
  cheeseFor(viewer: Player): CheeseView {
    const all = this.state.cheese;
    const only = this.restricted(viewer);
    const cat = viewer.role === "seeker";
    return {
      delivered: all.filter((c) => c.state === "delivered").length,
      pieces: all.filter((c) => (c.state === "home" || (!only && c.state !== "delivered")) && !(cat && this.cheeseInDark(viewer, c))).map((c) => ({ id: c.id, pos: cat ? this.shownAt(viewer, c) : c.pos, home: c.state === "home", ...(c.carrier ? { by: c.carrier } : {}) })),
    };
  }

  /**
   * Tells players about the cheese. A restricted spectator gets a delivery without the name, and
   * nothing at all when a piece it cannot see changes. Neither does the cat of `piece` in the dark: if one it
   * saw is gone with that, `updateLantern` tells it, without a word of who and how. Of a delivery it always hears, but
   * not by whom if the dark hides that mouse: near a hole in the dark, the name would say where it is.
   */
  private sendCheese(to: readonly Player[] = this.players, event?: CheeseEvent, unseen = false, piece?: Piece): void {
    for (const p of to) {
      const only = this.restricted(p);
      if ((only && unseen) || (piece && p.role === "seeker" && this.cheeseInDark(p, piece))) continue;
      const by = event?.by ? this.player(event.by) : undefined;
      const e = event?.kind === "delivered" && (only || (p.role === "seeker" && by && this.hiddenFromCat(p, by))) ? { kind: event.kind, ...(event.finale ? { finale: event.finale } : {}) } : only ? undefined : event;
      this.toPlayer(p, { t: "cheese", cheese: this.cheeseFor(p), ...(e ? { event: e } : {}) });
    }
  }

  /** A mouse begins to take a piece: `takeDone` finishes it if the mouse stays there and holds on. */
  startTake(p: Player, piece: string, now: number): void {
    const c = this.state.cheese.find((x) => x.id === piece);
    p.take = null;
    if (!c || this.state.phase !== "seeking" || p.role !== "hider" || p.forfeited || p.mask || p.air || this.carriedBy(p) || !isFree(c) || !reachable(this.map.boxes, p.pos, c.pos)) {
      this.toPlayer(p, { t: "takeOff" });
      return;
    }
    p.take = { piece, version: c.version, conn: p.conn, from: [...p.pos] as Vec3, startedAt: now };
  }

  private cancelTake(p: Player): void {
    p.take = null;
    this.toPlayer(p, { t: "takeOff" });
  }

  /** The hold time is over at `at`, seen at `now`: the piece is the mouse's if nothing changed since. */
  private takeDone(p: Player, at: number, now: number): void {
    const take = p.take!;
    const c = this.state.cheese.find((x) => x.id === take.piece);
    if (!c || c.version !== take.version || !isFree(c) || take.conn !== p.conn || p.air || now > take.startedAt + CHEESE.takeExpiryMs) return this.cancelTake(p);
    const fromSpot = c.state === "home";
    p.take = null;
    c.state = "carried";
    c.carrier = p.id;
    c.version++;
    c.returnAt = null;
    this.dirty = true;
    this.sendCheese(this.players, { kind: "taken", by: p.id }, !fromSpot, c);
    this.deliverAt(p, at);
  }

  /** A carrier lets go of its piece where it stands (in the air: on what is below). */
  drop(p: Player, now: number): void {
    const c = this.carriedBy(p);
    if (!c) return;
    const below = p.air ? (supportBelow(this.map.boxes, p.pos[0], p.pos[2], BODY.mouse.radius, p.pos[1]) ?? this.map.bounds.min[1]) : p.pos[1];
    c.state = "dropped";
    c.carrier = null;
    c.pos = [p.pos[0], below, p.pos[2]];
    c.version++;
    c.returnAt = now + CHEESE.returnMs;
    p.droppedAt = now;
    this.dirty = true;
    this.sendCheese(this.players, { kind: "dropped", by: p.id }, true, c);
  }

  private goHome(c: Piece): void {
    c.state = "home";
    c.pos = [...this.map.cheeseSpots.find((s) => s.id === c.spot)!.pos] as Vec3;
    c.version++;
    c.returnAt = null;
    this.dirty = true;
    this.sendCheese(this.players, { kind: "back" }, false, c);
  }

  /** A carrier in a mouse hole's zone delivers: points wait for the round's end, the charge comes at once. */
  private deliverAt(p: Player, now: number): void {
    const c = this.state.phase === "seeking" && p.role === "hider" ? this.carriedBy(p) : undefined;
    if (!c || !holeAt(this.map, p.pos)) return;
    c.state = "delivered";
    c.carrier = null;
    c.version++;
    p.delivered++;
    const more = inFinale(this.finaleAt, now) ? FINALE.coins - 1 : 0;
    for (const h of this.hidersInPlay()) {
      const pts = h === p ? SCORE.courier : SCORE.cheeseTeam;
      h.cheesePts += pts;
      h.finaleCoins += pts * more;
    }
    if (p.charges < maxCharges(p)) this.chargeArrived(p, now, true);
    this.dirty = true;
    this.sendCheese(this.players, { kind: "delivered", by: p.id, ...(more ? { finale: true } : {}) });
    // In Infection the mice play on, each for itself.
    if (!this.state.infection && this.state.cheese.every((x) => x.state === "delivered")) this.endRound("cheese", now);
  }

  // ---- Light (spec lights-out) -----------------------------------------------------------------

  /** A mouse puts the light out with the cord of its room, the cat puts it on again with the same one. */
  pull(p: Player, id: string, now: number): void {
    const l = this.state.lamps;
    const cord = this.pullableBy(p, now);
    if (!l || cord?.id !== id) return;
    if (cord === this.map.fuseBox) {
      fuseOut(l, now);
      return this.sendLights({ kind: "fuse", id, at: now });
    }
    if (p.role === "seeker") lightBack(l, cord, now);
    else lightOut(l, cord, now);
    this.sendLights({ kind: p.role === "seeker" ? "on" : "off", id, at: now });
  }

  /** The cord, or the fuse box, this player can pull where it stands, or null. */
  pullableBy(p: Player, now: number): LightSwitch | null {
    const l = this.state.lamps;
    if (!l || this.state.phase !== "seeking") return null;
    if (p.role === "seeker") return pullable(this.map, lampsView(l, this.map), "cat", p.pos, now);
    return p.role === "hider" && !p.forfeited && !p.mask && !this.carriedBy(p) ? pullable(this.map, lampsView(l, this.map), "mouse", p.pos, now) : null;
  }

  /** Whether a place in a dark room is beyond the light of the cat's lantern. */
  tooDark(cat: Player, pos: Vec3, reach: number = LIGHTS.lantern): boolean {
    const l = this.state.lamps;
    if (!l || (!l.dark.length && !houseOut(l))) return false;
    return Math.hypot(pos[0] - cat.pos[0], pos[1] - cat.pos[1], pos[2] - cat.pos[2]) > reach && (houseOut(l) || isDark(l, this.map, pos));
  }

  /** Whether the dark hides a mouse from the cat. One it sees already stays in sight a little farther. */
  hiddenFromCat(cat: Player, h: Player): boolean {
    return this.tooDark(cat, h.pos, LIGHTS.lantern + (this.inLantern.get(cat.id)?.has(h.id) ? LIGHTS.lanternEdge : 0));
  }

  /** Which mice each cat sees now; the cheese goes with them. */
  private updateLantern(): void {
    const cats = this.state.lamps ? this.cats() : [];
    for (const id of this.inLantern.keys()) if (!cats.some((c) => c.id === id)) this.inLantern.delete(id);
    for (const id of this.cheeseHidden.keys()) if (!cats.some((c) => c.id === id)) this.cheeseHidden.delete(id);
    for (const cat of cats) {
      this.inLantern.set(cat.id, new Set(this.hidersInPlay().filter((h) => !this.hiddenFromCat(cat, h)).map((h) => h.id)));
      const hidden = this.state.cheese.filter((c) => this.cheeseInDark(cat, c)).map((c) => c.id).join();
      if (hidden === (this.cheeseHidden.get(cat.id) ?? "")) continue;
      this.cheeseHidden.set(cat.id, hidden);
      this.sendCheese([cat]);
    }
  }

  /** A piece the cat cannot see in the dark: one that lies there, at its spot too, or goes with a mouse it cannot see. */
  private cheeseInDark(cat: Player, c: Piece): boolean {
    if (c.state === "delivered") return false;
    const by = c.state === "carried" && c.carrier ? this.player(c.carrier) : undefined;
    return by ? this.hiddenFromCat(cat, by) : this.tooDark(cat, c.pos);
  }

  /** A carried piece keeps the place where it lay; if that is in the dark, the cat gets where it is now. */
  private shownAt(cat: Player, c: Piece): Vec3 {
    const by = c.state === "carried" && c.carrier ? this.player(c.carrier) : undefined;
    return by && this.tooDark(cat, c.pos) ? by.pos : c.pos;
  }

  private returnLight(cord: string, at: number): void {
    const l = this.state.lamps!;
    lightBack(l, this.map.cords.find((c) => c.id === cord)!, at);
    // While the whole house is out, nothing is to be seen or heard of it.
    this.sendLights(houseOut(l) ? undefined : { kind: "back", id: cord, at });
  }

  /** The house is lit again, except where a cord still keeps a room dark. */
  private returnHouse(at: number): void {
    this.state.lamps!.fuse!.until = null;
    this.sendLights({ kind: "back", id: this.map.fuseBox!.id, at });
  }

  private sendLights(event?: LightsEvent): void {
    if (!this.state.lamps) return;
    this.dirty = true;
    this.out.push({ to: "all", msg: { t: "lights", lights: lampsView(this.state.lamps, this.map), ...(event ? { event } : {}) } });
  }

  // ---- The cat's items (spec room-economy) ------------------------------------------------------

  use(p: Player, item: UsableItem, yaw: number, pitch: number, now: number): ItemError | null {
    const done = useItem(this, p, item, yaw, pitch, now);
    if (typeof done === "string") {
      this.toPlayer(p, { t: "items", items: itemsFor(this, p, now), error: done });
      return done;
    }
    this.dirty = true;
    this.sendPurses();
    this.sendItems(now, done);
    return null;
  }

  private checkTraps(p: Player, from: Vec3, now: number): void {
    const event = stepOnTrap(this, p, from, now);
    if (event) this.holdStill(p, now, event);
  }

  /** A net of the net gun has caught a mouse: from that moment it cannot move for a while, where it was then. */
  private netted({ net, mouse, at, pos }: Contact): void {
    if (!bodyBlocked(this.collisionFor(mouse).boxes, pos, BODY.mouse)) mouse.pos = pos;
    if (mouse.air) {
      // It comes down, maybe on a trap.
      const from = mouse.pos;
      mouse.pos = this.landing(mouse);
      this.checkTraps(mouse, from, at);
    }
    if (mouse.take) this.cancelTake(mouse);
    if (mouse.opening && at <= mouse.opening.at + CAGE.openMs) {
      // It was not to the end at the door after all.
      delete mouse.opening.held;
      this.stopOpening(mouse, at);
    }
    mouse.netUntil = at + NET_GUN.holdMs;
    this.holdStill(mouse, at, { kind: "netted", id: net.id, pos: mouse.pos, at, ids: [mouse.id] });
  }

  /** A mouse is held where it is: it stands there, as a mouse. */
  private holdStill(p: Player, now: number, event: ItemEvent): void {
    p.air = false;
    p.groundY = p.pos[1];
    p.groundAt = now;
    p.landedByServer = true;
    p.flight = null;
    p.budget = 0;
    if (p.mask) this.unmask(p, now);
    this.dirty = true;
    this.toPlayer(p, { t: "correct", pos: p.pos });
    this.sendItems(now, event);
  }

  /** Tells every player what they may know of the items, if that changed or something happened. */
  sendItems(now: number, event?: ItemEvent): void {
    if (!this.economy) return;
    const told = new Map<string, string>();
    for (const p of this.players) {
      if (p.bot || !p.conn) continue;
      const items = itemsFor(this, p, now);
      const json = JSON.stringify(items);
      told.set(p.conn, json);
      const heard = event ? eventFor(this, p, event) : null;
      if (heard || this.itemsSent.get(p.conn) !== json) this.toPlayer(p, { t: "items", items, ...(heard ? { event: heard } : {}) });
    }
    this.itemsSent = told;
  }

  // ---- Pranks (spec ghost-spectators) ------------------------------------------------------------

  /** A ghost pranks something near it, picked by the server. Whether it did. */
  prank(p: Player, now: number): boolean {
    const s = this.state.pranks;
    if (!s || !this.inRound() || p.role !== "ghost") return false;
    const refuse = (error: PrankError) => {
      this.toPlayer(p, { t: "prank", readyAt: s.ready[p.id] ?? now, error });
      return false;
    };
    if (now < (s.ready[p.id] ?? 0)) return refuse("cooldown");
    const near = inReach(this.prankTargets(now, p), p.pos);
    if (!near.length) return refuse("nothing");
    if (roomRests(s, now)) return refuse("room");
    const random = hash(this.random());
    const trap = near[random % near.length]!;
    s.ready[p.id] = now + PRANK.ghostMs;
    this.dirty = true;
    this.toPlayer(p, { t: "prank", readyAt: s.ready[p.id]!, ...(trap.kind === "trap" ? { trap: true } : {}) });
    if (trap.kind === "trap") {
      s.last = now;
      (s.disarmed ??= []).push(p.id);
      this.sendItems(now, disarm(this, trap.id, now));
      return true;
    }
    prankOne(s, this.map, near, random, now);
    const cat = this.seeker();
    this.out.push({ to: this.players.filter((x) => x !== cat && !x.bot && x.conn).map((x) => x.conn!), msg: { t: "pranks", objects: s.objects.map((o) => ({ ...o })) } });
    this.updateCatPranks(now);
    return true;
  }

  /** What this ghost can prank now, wherever it is; a trap only once a round (spec room-economy). */
  prankTargets(now: number, ghost: Player): PrankTarget[] {
    const l = this.state.lamps;
    const traps = this.state.pranks?.disarmed?.includes(ghost.id) ? [] : (this.state.items?.traps ?? []);
    return [...freeTargets(this.map, l ? lampsView(l, this.map).dark : null, this.state.pranks?.objects ?? [], now), ...trapTargets(traps)];
  }

  /** The pranked objects a player may know of: the cat not of those the dark has hidden from it all the time. */
  pranksFor(p: Player): PrankedObject[] {
    const s = this.state.pranks;
    const all = s?.objects ?? [];
    if (!s || p.role !== "seeker") return all;
    const targets = prankTargets(this.map);
    // Which rooms are lit everybody knows, and only their lamps go down.
    return all.filter((o) => o.how === "dim" || s.told.includes(prankKey(o)) || !this.tooDark(p, targets.find((t) => t.id === o.id)!.at[0]!));
  }

  /** The cat is told of an object when it could first see it. It gets no other message about pranks. */
  private updateCatPranks(now: number): void {
    const s = this.state.pranks;
    const cat = this.seeker();
    if (s) settlePranks(s, this.map, now);
    // While it is away it is told nothing: what it may know when it comes back is decided then.
    if (!s?.objects.length || !cat?.conn) return;
    if (this.pranksFor(cat).some((o) => !s.told.includes(prankKey(o)))) this.tellPranks(cat, s);
  }

  /** Everything this player may know of the pranked objects; for the cat it is kept what that was. */
  private tellPranks(p: Player, s: Pranks): void {
    const objects = this.pranksFor(p);
    if (p.role === "seeker" && objects.length !== s.told.length) {
      s.told = objects.map(prankKey);
      this.dirty = true;
    }
    if (objects.length) this.toPlayer(p, { t: "pranks", objects: objects.map((o) => ({ ...o })) });
  }

  /** To somebody whose page may know nothing yet: the pranked objects, and a ghost's own time. */
  private sendPranks(p: Player, now: number): void {
    const s = this.state.pranks;
    if (!s) return;
    settlePranks(s, this.map, now);
    this.tellPranks(p, s);
    const trap = s.disarmed?.includes(p.id);
    if (p.role === "ghost" && (trap || (s.ready[p.id] ?? 0) > now)) this.toPlayer(p, { t: "prank", readyAt: s.ready[p.id]!, ...(trap ? { trap } : {}) });
  }

  // ---- Echo (spec echolocation) ------------------------------------------------------------------

  /** The cat calls its echo. Whether it did. */
  callEcho(p: Player, now: number): boolean {
    const echo = this.state.echo;
    if (!echo || this.state.phase !== "seeking" || p !== this.seeker()) return false;
    if (now < echo.readyAt) {
      this.toPlayer(p, { t: "echo", readyAt: echo.readyAt });
      return false;
    }
    const wave = callEcho(echo, p, now);
    this.dirty = true;
    const others = this.players.filter((x) => x !== p && !x.bot && x.conn).map((x) => x.conn!);
    if (others.length) this.out.push({ to: others, msg: { t: "echo", wave } });
    this.toPlayer(p, { t: "echo", wave, readyAt: echo.readyAt });
    return true;
  }

  /** To somebody who has just come: a wave that is still spreading, and to the cat its rest and what it still sees. */
  private sendEcho(p: Player, now: number): void {
    const echo = this.state.echo;
    const cat = p === this.seeker();
    if (!echo || (!cat && !echo.wave)) return;
    this.toPlayer(p, { t: "echo", ...(echo.wave ? { wave: echo.wave } : {}), ...(cat ? { readyAt: echo.readyAt } : {}) });
    if (cat) for (const f of echo.found) if (now - f.at < ECHO.showMs) this.toPlayer(p, { t: "echoed", ...f });
  }

  /** The wave spreads: the cat, and nobody else, is shown the mice it gets to. */
  private updateEcho(now: number): void {
    const echo = this.state.echo;
    if (!echo || this.state.phase !== "seeking") return;
    const { found, hit } = reach(echo, this.hidersInPlay(), () => fraction(this.random()), now);
    for (const h of hit) this.toPlayer(h, { t: "echoHit", spot: !!h.mask });
    // Not saved for itself: after a restart in this second the cat may be shown the same again, which costs nobody anything.
    if (!found) return;
    const cat = this.seeker();
    if (cat) this.toPlayer(cat, { t: "echoed", ...found });
  }

  // ---- The cage (OpenSpec cage-rescue) -----------------------------------------------------------

  /**
   * Tells the players in the round about the cage; watchers would learn from it who is caught. A page that has just come (`now`)
   * also hears who cannot be caught yet.
   */
  private sendCage(event?: CageEvent, to: readonly Player[] = this.players, now?: number): void {
    if (!this.cage) return;
    for (const p of to) {
      if (this.restricted(p)) continue;
      const { by, ...bare } = event ?? { by: undefined };
      this.toPlayer(p, { t: "cage", cage: cageFor(this, p, now), ...(event ? { event: p.role === "seeker" ? (bare as CageEvent) : event } : {}) });
    }
  }

  /** A mouse begins to open the cage: `opened` finishes it if it stays there and holds on. Whether it did. */
  startOpening(p: Player, now: number): boolean {
    // Nobody else gets an answer: it would tell a watcher about the cage.
    if (!this.cage || !this.inRound() || p.role !== "hider") return false;
    if (p.opening) return true;
    if (!canOpen(this, p, now)) {
      this.sendCage({ kind: "stop", at: now, by: p.id }, [p]);
      return false;
    }
    if (p.take) this.cancelTake(p);
    const first = !openers(this).length;
    p.opening = { from: [...p.pos] as Vec3, at: now, conn: p.conn };
    if (first) this.sendCage({ kind: "creak", at: now, by: p.id });
    return true;
  }

  /** It let go, went away or was held. After its time is over that changes nothing any more. */
  stopOpening(p: Player, now: number): void {
    if (!p.opening || (p.opening.held && stillOpens(this, p, now))) return;
    p.opening = null;
    this.sendCage({ kind: "stop", at: now, by: p.id });
  }

  private checkOpening(p: Player, now: number): void {
    if (p.opening && !stillOpens(this, p, now)) this.stopOpening(p, now);
  }

  /** The hold time is over at `at`, seen at `now`: nobody loses it because the room was late. */
  private opened(p: Player, at: number, now: number): void {
    if (!stillOpens(this, p, now)) return this.stopOpening(p, now);
    const free = setFree(this, p, at);
    for (const x of openers(this)) x.opening = null;
    this.dirty = true;
    this.sendRoom(at);
    this.sendCage({ kind: "opened", at, by: p.id, ids: free.map((x) => x.id) });
    for (const x of free) {
      this.toPlayer(x, { t: "correct", pos: x.pos, yaw: x.yaw });
      this.sendMask(x);
    }
  }

  /** A mouse has waited long enough in the cage and goes on as a ghost: nobody frees it any more. */
  becomeGhost(p: Player, now: number): void {
    if (!this.inRound() || p.role !== "caged" || !p.caged || now < p.caged.at + CAGE.ghostAfterMs) return;
    this.asGhost(p);
    this.leftCage(now);
    this.dirty = true;
    this.sendRoom(now);
  }

  private asGhost(p: Player): void {
    p.role = "ghost";
    p.caged = null;
    // The way to where its ghost begins, and no more: its first move may come at once.
    p.budget = Math.hypot(...ghostStart(p.pos, this.map).map((v, i) => v - p.pos[i]!));
    dropMask(p);
  }

  /** A caught mouse is a cat from now on, where it was caught; for a moment it can only look around. */
  private asCat(p: Player, now: number): void {
    dropMask(p);
    // It may have been in a jump.
    const pos = p.air ? this.landing(p) : p.pos;
    p.role = "seeker";
    p.turnedAt = now;
    p.swing = null;
    stand(p, { pos: catPlace(this.map, pos), yaw: p.yaw }, now);
    p.heldUntil = p.nextSwingAt = turnedUntil(now);
  }

  /** There may be nobody left to free. */
  private leftCage(now: number): void {
    if (!inCage(this).length) for (const x of openers(this)) this.stopOpening(x, now);
  }

  /** Whether the hoop of `cat` comes down on a mouse, as the cat saw it: as an object or as itself. */
  private reaches(cat: Player, h: Player, at: number): boolean {
    const { seen, ...aim } = cat.swing?.aim ?? { yaw: cat.yaw, seen: undefined };
    const told = cat.swing?.told ?? { at, pos: cat.pos };
    const { pos, mask } = seen === undefined ? h : this.shown.at(h, Math.max(told.at - NET.rewindMs, Math.min(told.at, seen)));
    return swingCatches(told.pos, aim, (mask && propBox(this.map, { slot: mask.slot, pos, turn: mask.turn })) ?? pos, this.map.boxes);
  }

  /** A swing start (spec seeker-tagging): wind-up now, resolved by the server when the hoop is down. */
  startSwing(p: Player, yaw: number, now: number, pitch?: number): void {
    if (this.state.phase !== "seeking" || p.role !== "seeker" || p.swing || now < p.nextSwingAt || isHeld(p, now)) return;
    p.yaw = yaw;
    p.swing = { at: now + NET.windUpMs, ...(pitch === undefined ? {} : { aim: { yaw, pitch }, waits: !p.bot }) };
    p.nextSwingAt = now + NET.missCooldownMs;
    this.out.push({ to: "all", msg: { t: "swing", id: p.id, yaw, at: now } });
  }

  private resolveSwing(p: Player, at: number): void {
    const inRound = this.state.phase === "seeking" && p.role === "seeker";
    const caught = inRound ? this.hidersInPlay().filter((h) => !isSafe(h, at) && this.reaches(p, h, at)) : [];
    p.swing = null;
    if (!caught.length) return;
    p.nextSwingAt = at + NET.swingMs;
    const infection = this.state.infection;
    const t = at - (this.state.seekingStartedAt ?? at);
    let cheese = false;
    const pos = caught[0]!.pos;
    for (const h of caught) {
      if (this.carriedBy(h)) this.drop(h, at);
      if (h.droppedAt !== null && at - h.droppedAt < CHEESE.dropGraceMs) {
        this.state.recoveries++;
        p.recovered = (p.recovered ?? 0) + 1;
        cheese = true;
      }
      h.take = null;
      h.opening = null;
      h.caughtAt = t;
      p.catches = (p.catches ?? 0) + 1;
      if (infection) {
        infection.turned.push({ id: h.id, by: p.id, at });
        this.asCat(h, at);
      } else if (goesInCage(this, h)) {
        // Its charges wait for it.
        h.mask = null;
        putIn(this, h, at);
      } else this.asGhost(h);
    }
    const caged = caught.filter((h) => h.role === "caged").map((h) => h.id);
    this.dirty = true;
    const left = this.hidersInPlay().length;
    const ids = caught.map((h) => h.id);
    // Only to those who may see hiders; restricted spectators do not learn of it.
    const seeing = this.players.filter((x) => !x.bot && x.conn && x.role !== "spectator" && x.role !== "none").map((x) => x.conn!);
    const msg = (withCheese: boolean) => ({ t: "catch" as const, ids, by: p.id, left, pos, ...(withCheese ? { cheese: true as const } : {}), ...(caged.length ? { caged } : {}), ...(infection ? { turned: true as const } : {}) });
    // Another cat that the dark hides the piece from does not learn that it lies there.
    const unaware = cheese ? this.cats().filter((x) => x !== p && !caught.includes(x) && this.state.cheese.some((c) => c.state === "dropped" && this.cheeseInDark(x, c))).map((x) => x.conn) : [];
    const [told, rest] = [seeing.filter((c) => !unaware.includes(c)), seeing.filter((c) => unaware.includes(c))];
    if (told.length) this.out.push({ to: told, msg: msg(cheese) });
    if (rest.length) this.out.push({ to: rest, msg: msg(false) });
    this.sendRoom(at);
    // Also when a friend was caught at the door: it has stopped creaking.
    this.sendCage(caged.length ? { kind: "in", at } : undefined);
    for (const h of caught) if (h.role === "caged" || infection) this.toPlayer(h, { t: "correct", pos: h.pos, yaw: h.yaw });
    // From now on they know as much of the cheese as a cat may.
    if (infection) this.sendCheese(caught);
    this.checkEnd(at);
  }

  // ---- Rounds --------------------------------------------------------------------------------

  /** Whether bots may seek this round: by the host's setting, or when one human plays with bots (owner rule). */
  botsMaySeek(): boolean {
    return this.state.settings.botsSeek || this.connectedHumans().filter((p) => p.graceUntil === null).length === 1;
  }

  /** Those of `participants` who take turns as the cat; one alone is always the cat. */
  rotation(participants: Player[]): Player[] {
    const { hostId, settings } = this.state;
    if (settings.seekerMode === "host" && participants.some((p) => p.id === hostId)) return participants.filter((p) => p.id === hostId);
    const botsOk = this.botsMaySeek();
    const pool = participants.filter((p) => !p.bot || botsOk);
    const others = pool.filter((p) => p.id !== hostId);
    return settings.seekerMode === "notHost" && others.length ? others : pool;
  }

  /** The seeker for the next round by the seeker mode (spec round-lifecycle, seeker rotation). */
  chooseSeeker(participants: Player[]): Player | null {
    const s = this.state;
    const host = participants.find((p) => p.id === s.hostId);
    if (s.settings.seekerMode === "host" && host) return host;
    const pool = this.rotation(participants);
    if (!pool.length) return null;
    // Fewest turns first; humans before bots, then join order.
    return [...pool].sort((a, b) => a.seeks - b.seeks || Number(a.bot) - Number(b.bot) || a.joinOrder - b.joinOrder)[0]!;
  }

  /** Who would play a round that starts now. */
  participants(): Player[] {
    return this.players.filter((p) => !p.left && !p.reservedFor && (p.bot || (p.conn !== null && p.graceUntil === null)));
  }

  /** How many would play a round that starts now, with so many bots chosen. */
  expected(now: number, bots: number = this.state.settings.bots): number {
    // The bots as the start will top them up: an empty room loses them but keeps their number.
    const seats = ROOM.maxPlayers - this.humans().length - (this.ticketLive(now) ? 1 : 0);
    return this.connectedHumans().length + (this.botsEnabled ? Math.max(0, Math.min(bots, seats, BOTS.maxBots)) : 0);
  }

  /** The map of the next round, by who would play it now. */
  private chooseMap(now: number): void {
    const s = this.state;
    if (this.inRound()) return;
    s.nextMap = this.maps.next(Math.max(ROOM.minPlayersToStart, this.expected(now)), s.round + 1, hash(s.code));
    s.nextLight = this.maps.byId(s.nextMap)?.cords.length ? lightBy(this.rules.light, this.light(s.round + 1)) : "day";
  }

  private allLoaded(): boolean {
    return this.connectedHumans().every((p) => p.graceUntil !== null || p.ready === this.state.nextMap);
  }

  /**
   * Starts the round, or first waits a while for players who are still loading its map. False if no round
   * is possible (and nothing changes).
   */
  start(now: number): boolean {
    const s = this.state;
    // Everybody who will play is seated first: the map depends on how many they are.
    for (const p of this.players.filter((x) => x.left || x.reservedFor)) this.removePlayer(p);
    if (this.connectedHumans().length) this.setBotCount(s.settings.bots, now);
    this.chooseMap(now);
    if (!this.loadWaitMs || this.allLoaded()) return this.startRound(now);
    const ready = this.participants();
    if (ready.length < ROOM.minPlayersToStart || !this.chooseSeeker(ready)) return this.startRound(now);
    s.starting = true;
    s.deadline = now + (this.connectedHumans().length > 1 ? this.loadWaitMs : ROUND.loadWaitAloneMs);
    if (s.results) s.results.autoNextAt = null;
    this.dirty = true;
    this.sendRoom(now);
    return true;
  }

  /** A waiting start goes ahead once the last player has the map (or has gone). */
  private startIfLoaded(now: number): void {
    // With nobody connected there is nobody to start for yet: the deadline decides.
    if (!this.state.starting || !this.connectedHumans().length) return;
    this.chooseMap(now);
    if (this.allLoaded() && !this.startRound(now)) this.toLobby(now);
  }

  /** Starts a round with the connected humans and the bots, or returns false (and changes nothing). */
  startRound(now: number): boolean {
    const s = this.state;
    const humans = this.connectedHumans().filter((p) => p.graceUntil === null);
    if (!humans.length) return false;
    for (const p of this.players.filter((x) => x.left || x.reservedFor)) this.removePlayer(p);
    // Top up bots to the target within the limit (a friend may have left).
    this.setBotCount(s.settings.bots, now);
    const participants = this.players.filter((p) => p.bot || (p.conn !== null && p.graceUntil === null));
    if (participants.length < ROOM.minPlayersToStart) return false;
    const seeker = this.chooseSeeker(participants);
    if (!seeker) return false;
    botsBuy(this);
    s.starting = false;
    s.shopping = null;
    s.map = s.nextMap!;
    s.infection = this.infects(participants.length) ? newInfection() : null;
    this.map = mapWithCage(this.maps.byId(s.map)!, this.cage);
    s.light = s.nextLight ?? "day";
    s.lamps = s.light === "evening" ? newLamps(this.map) : null;
    // Nobody is a ghost in Infection.
    s.pranks = this.pranks && !s.infection ? newPranks() : null;
    s.echo = this.echo ? newEcho() : null;
    s.round++;
    s.phase = "hiding";
    s.deadline = now + ROUND.hidingMs;
    s.seekingMs = seekingTime((this.map.seekingMs ?? seekingMsFor)(participants.length), this.rules.seek);
    s.seekingStartedAt = null;
    s.results = null;
    this.record = this.story = null;
    this.resumed = false;
    s.checkpointAt = now;
    const spawns = shuffled(this.map.mouseSpawns, hash(`${s.code}:${s.round}`));
    let i = 0;
    const refunds = new Map<Player, number>();
    for (const p of this.players) {
      const inRound = participants.includes(p);
      p.role = !inRound ? "spectator" : p === seeker ? "seeker" : "hider";
      p.caughtAt = null;
      p.forfeited = false;
      p.played = null;
      p.finaleCoins = 0;
      p.next = false;
      p.swing = null;
      p.nextSwingAt = 0;
      p.lastMoveAt = now;
      p.budget = 0;
      p.air = false;
      if (p === seeker) {
        p.pos = [...this.map.catSpawn.pos] as Vec3;
        p.yaw = this.map.catSpawn.yaw;
        p.seeks++;
      } else if (inRound) {
        const start = spawns[i++ % spawns.length]!;
        p.pos = [...start.pos] as Vec3;
        p.yaw = start.yaw;
      }
      p.groundY = p.pos[1];
      p.groundAt = now;
      p.landedByServer = false;
      p.flight = null;
      dropMask(p);
      dropCheese(p);
      dropCage(p);
      dropTurn(p);
      const back = settle(p, this.netGun);
      if (back) refunds.set(p, back);
      if (p.role === "hider") p.charges = maxCharges(p);
    }
    s.cheese = [];
    s.items = this.economy ? newItems() : null;
    this.trails.clear();
    this.shown.clear();
    s.recoveries = 0;
    s.hidersAtStart = participants.length - 1;
    this.dirty = true;
    this.sendRoom(now);
    // Everyone starts from their own position.
    for (const p of this.players) if (p.role !== "spectator") this.toPlayer(p, { t: "correct", pos: p.pos, yaw: p.yaw });
    for (const p of this.players) if (p.role === "hider") this.sendMask(p);
    this.sendLights();
    for (const [p, coins] of refunds) this.toPlayer(p, { t: "notice", code: "refund", params: { coins } });
    if (this.infectionOn && s.settings.mode === "infection" && !s.infection) this.notice("infectionFew", { n: INFECTION.minPlayers });
    return true;
  }

  private toLobby(now: number): void {
    const s = this.state;
    s.phase = "lobby";
    s.deadline = null;
    s.infection = null;
    s.lamps = null;
    s.pranks = null;
    s.echo = null;
    s.starting = false;
    s.shopping = null;
    s.results = null;
    this.record = this.story = null;
    for (const p of this.players) {
      p.role = "none";
      p.next = false;
    }
    for (const p of this.players.filter((x) => x.left || x.reservedFor)) this.removePlayer(p);
    this.dirty = true;
    this.sendRoom(now);
  }

  private checkEnd(now: number): void {
    if (!this.inRound()) return;
    const { infection } = this.state;
    const free = this.hidersInPlay();
    if (infection && free.length === 1) this.startHunt(infection, free[0]!, now);
    if (free.length > 0) return;
    if (infection?.turned.length || infection?.last) return this.endRound("last", now);
    // Also one that was freed and has left since.
    const anyCaught = this.players.some((p) => p.wasCaged || (p.caughtAt !== null && !p.forfeited));
    this.endRound(anyCaught ? "seeker" : "empty", now);
  }

  /** One mouse is left: it has won, and is hunted for a while. Before the cat seeks nobody is. */
  private startHunt(infection: Infection, p: Player, now: number): void {
    const s = this.state;
    if (s.phase !== "seeking" || infection.last) return;
    infection.last = { id: p.id, at: now };
    s.deadline = Math.min(s.deadline!, now + INFECTION.huntMs);
    this.dirty = true;
    this.sendRoom(now);
  }

  /** Ends the round and scores it (spec round-lifecycle, scoring). */
  endRound(outcome: Outcome, now: number): void {
    const s = this.state;
    const seekingMs = s.seekingMs;
    const elapsed = s.seekingStartedAt === null ? 0 : Math.max(0, Math.min(seekingMs, now - s.seekingStartedAt));
    const lines: ResultLine[] = [];
    const atEnd = this.players.filter((h) => h.caughtAt !== null && !h.forfeited).length;
    // Each mouse counts once for the cat, also one that a friend has freed since.
    const catches = this.players.filter((h) => h.wasCaged || (h.caughtAt !== null && !h.forfeited)).length;
    const infection = s.infection;
    const won = new Set(infection && (outcome === "last" || outcome === "hiders") ? winners(this) : []);
    // After a restart that ended the round there is no record.
    this.story = this.record?.finish(s.round) ?? null;
    this.record = null;
    for (const p of this.players) {
      if (p.role !== "hider" && p.role !== "caged" && p.role !== "ghost" && p.role !== "seeker") continue;
      const mouse = p.role !== "seeker" || !!p.turnedAt;
      let pts = 0;
      if (infection) pts = infectionPoints(this, p, outcome, won.has(p.id), elapsed);
      else if (outcome === "seeker" || outcome === "hiders" || outcome === "cheese") {
        if (p.role === "seeker") pts = catches * SCORE.perCatch + s.recoveries * SCORE.recovery + (atEnd > 0 && atEnd === s.hidersAtStart ? SCORE.allCaughtBonus : 0);
        else if (p.forfeited) pts = 0;
        else if (p.caughtAt !== null) pts = survivalPoints(p.caughtAt, seekingMs, false);
        else pts = survivalPoints(seekingMs, seekingMs, true);
      } else if (outcome === "aborted" && p.role !== "seeker" && !p.forfeited) {
        // The cat left: hiders keep their points so far, without the bonus.
        pts = p.caughtAt !== null ? survivalPoints(p.caughtAt, seekingMs, false) : survivalPoints(elapsed, seekingMs, false);
      }
      // Points for cheese and rescues go with whatever a mouse gets for the round.
      const counts = mouse && !p.forfeited && outcome !== "empty" && outcome !== "cold";
      if (counts) pts += p.cheesePts + rescuePoints(p);
      p.score += pts;
      if (this.economy) {
        addCoins(p, pts);
        p.finaleCoins = counts ? addCoins(p, p.finaleCoins) : 0;
        if (earnsParticipation(p, outcome)) p.played = addCoins(p, ECONOMY.participation);
      } else p.finaleCoins = 0;
      lines.push({
        id: p.id,
        name: p.name,
        ...(p.botName ? { botName: p.botName } : {}),
        color: p.color,
        round: pts,
        total: p.score,
        caughtAt: p.caughtAt,
        forfeited: p.forfeited,
        ...(p.wasCaged && p.caughtAt === null ? { freed: true as const } : {}),
        role: mouse ? "hider" : "seeker",
        cheese: p.delivered,
        ...(p.rescues ? { rescues: p.rescues } : {}),
        ...(infection ? this.turnOf(p, infection, won) : {}),
      });
    }
    if (this.economy) fixLeaders(this);
    s.phase = "results";
    s.endedAt = now;
    s.shopping = null;
    s.cheese = [];
    s.items = null;
    s.lamps = null;
    s.pranks = null;
    s.echo = null;
    s.infection = null;
    for (const p of this.players) {
      p.swing = null;
      p.items = [];
      p.shopOpen = false;
      p.next = false;
      dropMask(p);
      dropCheese(p);
      dropCage(p);
      dropTurn(p);
      if (p.role !== "spectator" && p.role !== "none") p.role = "none";
    }
    // Reserved bots are scored, then leave; departed humans go.
    for (const p of this.players.filter((x) => x.left || x.reservedFor)) this.removePlayer(p);
    s.deadline = null;
    s.pauseEnds = null;
    s.results = { round: s.round, outcome, ...(infection ? { mode: "infection" as const } : {}), lines, autoNextAt: null };
    this.setPause(now);
    this.dirty = true;
    this.sendRoom(now);
    if (this.story) this.out.push({ to: "all", msg: { t: "hiding", story: this.story } });
  }

  /** What the results tell of a player in Infection. */
  private turnOf(p: Player, { turned }: Infection, won: ReadonlySet<string>): Pick<ResultLine, "turned" | "catches" | "won"> {
    const i = turned.findIndex((t) => t.id === p.id);
    return { ...(i < 0 ? {} : { turned: { by: turned[i]!.by, n: i + 1 } }), catches: p.catches ?? 0, ...(won.has(p.id) ? { won: true as const } : {}) };
  }

  // ---- Shop (spec room-economy) ------------------------------------------------------------------

  /** Buys an item; the answer goes to the buyer alone. */
  buy(p: Player, item: ItemKind): void {
    if (!this.economy) return;
    const error: BuyError | null = buy(this, p, item);
    if (error) return this.toPlayer(p, { t: "purse", purse: purseOf(this, p), error });
    this.dirty = true;
    this.sendPurses();
  }

  // ---- The pause after a round (spec round-lifecycle) ------------------------------------------------

  /**
   * One rule for every pause: it is over when everybody here has pressed Next, and at `deadline` at the latest. That is the
   * chosen length after the round ended, or after a round first became possible again. It may grow, when a friend comes or the
   * host chooses a longer one, but never gets shorter. One person alone who reads the shop, the hiding places or the
   * settings has until `openShopMs`, or until they are closed. `within`: this long at least, up to that limit.
   */
  private setPause(now: number, within = 0): void {
    const s = this.state;
    const [first, ...others] = this.connectedHumans();
    // With nobody here the pause goes on as it was.
    if (s.phase !== "results" || s.starting || !s.results || !first) return;
    const before = s.deadline;
    s.shopping = null;
    if (!this.canStart(now)) {
      s.pauseEnds = null;
      s.deadline = null;
      this.forgetReady(now);
    } else {
      if (s.pauseEnds == null) s.endedAt = now;
      s.pauseEnds = Math.max(s.pauseEnds ?? 0, s.endedAt! + pauseMs(this.rules.pause, others.length + 1));
      const limit = s.endedAt! + ECONOMY.openShopMs;
      if (!others.length && first.shopOpen) s.shopping = first.id;
      s.deadline = Math.max(now, s.pauseEnds, s.shopping ? limit : Math.min(now + within, limit));
    }
    s.results.autoNextAt = s.deadline;
    if (s.deadline !== before) this.dirty = true;
  }

  /** Who had pressed Next did so for a round that cannot be any more. While somebody may still come back to it, it can. */
  private forgetReady(now: number): void {
    if (this.canStart(now) || this.humans().some((p) => p.graceUntil !== null)) return;
    for (const p of this.players) p.next = false;
  }

  /** Whether a round could start with those who are here. */
  private canStart(now: number): boolean {
    return this.connectedHumans().length > 0 && this.expected(now) >= ROOM.minPlayersToStart;
  }

  /** Starts the next round if everybody here is ready for it; bots and people who dropped out do not count. */
  private startIfReady(now: number): boolean {
    const s = this.state;
    if (s.phase !== "results" || s.starting || !this.canStart(now) || !this.connectedHumans().every((p) => p.next)) return false;
    return this.start(now);
  }

  /** Somebody has opened or closed what the pause waits for when they are alone. */
  private setShopping(p: Player, open: boolean, now: number): void {
    const s = this.state;
    if (s.phase !== "results") return;
    // Kept also with friends here: the last one may go while the shop is open.
    p.shopOpen = open;
    this.dirty = true;
    const { deadline } = s;
    this.setPause(now);
    if (s.deadline === deadline) return;
    this.sendRoom(now);
    this.applyDue(now);
  }

  /**
   * Somebody connected, perhaps on a fresh page: what they had open is closed now. If it is not, their page says so again,
   * and has a moment for that. Whoever comes to somebody who reads alone finds the pause as long as it was.
   */
  private arrived(p: Player, now: number): void {
    const s = this.state;
    const reader = s.shopping === p.id;
    p.shopOpen = false;
    // A start that waits for one person alone does not keep the next one waiting as long.
    if (s.starting && s.deadline !== null && this.connectedHumans().length > 1) s.deadline = Math.min(s.deadline, now + this.loadWaitMs);
    if (!reader && s.phase === "results" && s.deadline !== null) s.pauseEnds = Math.max(s.pauseEnds ?? 0, s.deadline);
    this.setPause(now, reader ? ECONOMY.shopBackMs : 0);
  }

  // ---- Time ----------------------------------------------------------------------------------

  /**
   * The earliest durable deadline, for the alarm. Swing resolutions are not in it: the round loop
   * applies them, and they are never stored.
   */
  nextDeadline(): number | null {
    const s = this.state;
    const times: number[] = [];
    if (s.deadline !== null) times.push(s.deadline);
    for (const p of this.players) if (p.graceUntil !== null) times.push(p.graceUntil);
    if (!s.everJoined || (this.ticketPending() && !s.hostId)) times.push(s.createdAt + ROOM.hostTicketMs);
    if (s.emptyUntil !== null) times.push(s.emptyUntil);
    return times.length ? Math.min(...times) : null;
  }

  private ticketPending(): boolean {
    return !!this.state.ticket && !this.state.ticketUsed;
  }

  /**
   * Applies every deadline that has passed by `now`, in time order (spec round-lifecycle): on a tie
   * grace expiries first by join order, then the phase deadline, then disguises that ran out and
   * cheese (returns before takes) and light that comes back, so a swing tests what a mouse is and has at that moment, then swing
   * resolutions. Applying twice has no
   * extra effect.
   */
  advance(now: number): void {
    this.settleAirborne(now);
    // A net gun holds a mouse without a word here.
    for (const p of openers(this)) this.checkOpening(p, now);
    this.applyDue(now);
    this.recordHiding(now);
    this.updateLantern();
    this.sendItems(now);
    this.updateCatPranks(now);
    this.updateEcho(now);
  }

  private recordHiding(now: number): void {
    const s = this.state;
    if (!this.hiding || s.phase !== "seeking") return;
    this.record ??= new HidingRecord(now, this.resumed);
    this.record.sample(this.map, this.hidersInPlay(), this.cats(), now);
  }

  private applyDue(now: number): void {
    // Mice whose opening is over, but a net may have been earlier: that is known in a moment.
    const waiting = new Set<Player>();
    for (let guard = 0; guard < 200; guard++) {
      if (this.expired) return;
      const s = this.state;
      type Ev = { at: number; rank: number; order: number; run: () => void; opens?: Player };
      const due: Ev[] = [];
      for (const p of this.players) {
        if (p.graceUntil !== null && p.graceUntil <= now) {
          const at = p.graceUntil;
          due.push({ at, rank: 0, order: p.joinOrder, run: () => this.graceExpired(p, at) });
        }
        if (p.mask && p.mask.since + DISGUISE.maxMs <= now) {
          const at = p.mask.since + DISGUISE.maxMs;
          due.push({ at, rank: 1.5, order: p.joinOrder, run: () => this.unmask(p, at) });
        }
        if (p.nextChargeAt !== null && p.nextChargeAt <= now) {
          const at = p.nextChargeAt;
          due.push({ at, rank: 1.5, order: p.joinOrder, run: () => this.chargeArrived(p, at) });
        }
        if (p.take && p.take.startedAt + CHEESE.holdMs <= now) {
          const at = p.take.startedAt + CHEESE.holdMs;
          due.push({ at, rank: 1.6, order: p.joinOrder, run: () => this.takeDone(p, at, now) });
        }
        if (p.opening && !waiting.has(p) && p.opening.at + CAGE.openMs <= now) {
          const at = p.opening.at + CAGE.openMs;
          due.push({ at, rank: 1.6, order: p.joinOrder, run: () => this.opened(p, at, now), opens: p });
        }
        const down = p.swing && p.swing.at + (p.swing.waits ? NET.aimWaitMs : 0);
        if (down !== null && down <= now) {
          const at = down;
          due.push({ at, rank: 2, order: p.joinOrder, run: () => this.resolveSwing(p, at) });
        }
      }
      for (const d of s.lamps?.dark ?? []) {
        const cord = this.map.cords.find((c) => c.room === d.room);
        if (d.until <= now && cord) due.push({ at: d.until, rank: 1.5, order: 0, run: () => this.returnLight(cord.id, d.until) });
      }
      const fuseEnd = s.lamps?.fuse?.until ?? null;
      if (fuseEnd !== null && fuseEnd <= now) due.push({ at: fuseEnd, rank: 1.5, order: 1, run: () => this.returnHouse(fuseEnd) });
      for (const x of s.items?.poppers ?? []) if (x.popAt <= now) due.push({ at: x.popAt, rank: 1.7, order: 0, run: () => ((this.dirty = true), this.sendItems(x.popAt, popped(this, x, x.popAt))) });
      for (const c of s.cheese) if (c.returnAt !== null && c.returnAt <= now) due.push({ at: c.returnAt, rank: 1.5, order: 0, run: () => this.goHome(c) });
      if (s.deadline !== null && s.deadline <= now) {
        const at = s.deadline;
        due.push({ at, rank: 1, order: 0, run: () => this.phaseDeadline(at) });
      }
      const ticketEnd = s.createdAt + ROOM.hostTicketMs;
      if (ticketEnd <= now && (!s.everJoined || (this.ticketPending() && !s.hostId))) due.push({ at: ticketEnd, rank: 1, order: 1, run: () => this.ticketExpired(ticketEnd) });
      if (s.emptyUntil !== null && s.emptyUntil <= now) due.push({ at: s.emptyUntil, rank: 1, order: 2, run: () => (this.expired = true) });
      due.sort((a, b) => a.at - b.at || a.rank - b.rank || a.order - b.order);
      // The nets fly as far as the next thing that happens.
      const contact = nextContact(this, due[0]?.at ?? now);
      if (contact) {
        this.netted(contact);
        continue;
      }
      if (!due.length) return dropNets(this, now);
      const { opens, at, run } = due[0]!;
      if (opens && stillOpens(this, opens, now) && undecided(this, opens, at)) {
        opens.opening!.held = true;
        waiting.add(opens);
      } else run();
    }
  }

  /** The creator never used the ticket: an unused room goes; otherwise the first connected human hosts. */
  private ticketExpired(at: number): void {
    const s = this.state;
    s.ticket = null;
    this.dirty = true;
    if (!s.everJoined) {
      this.expired = true;
      return;
    }
    if (!s.hostId) {
      const next = this.connectedHumans().sort((a, b) => a.joinOrder - b.joinOrder)[0];
      s.hostId = next?.id ?? null;
      if (next) this.notice("newHost", { name: next.name });
      this.sendRoom(at);
    }
  }

  private phaseDeadline(at: number): void {
    const s = this.state;
    if (s.phase === "hiding") {
      s.phase = "seeking";
      s.seekingStartedAt = at;
      s.deadline = at + s.seekingMs;
      s.cheese = piecesAt(shuffled(this.map.cheeseSpots, hash(`${s.code}:${s.round}:cheese`)).slice(0, CHEESE.pieces));
      this.dirty = true;
      this.sendRoom(at);
      this.sendCheese();
      // Mice may have left while they were hiding.
      if (s.infection) this.checkEnd(at);
    } else if (s.phase === "seeking") {
      this.endRound(s.infection?.last ? "last" : "hiders", at);
    } else if (s.starting) {
      // Whoever is still loading joins in with what they have.
      if (!this.startRound(at)) this.toLobby(at);
    } else if (s.phase === "results") {
      s.deadline = null;
      if (s.results) s.results.autoNextAt = null;
      if (!this.start(at)) this.toLobby(at);
    } else s.deadline = null;
  }

  private graceExpired(p: Player, at: number): void {
    const s = this.state;
    p.graceUntil = null;
    this.dirty = true;
    const wasHost = p.id === s.hostId;
    // A bot reserved for this human stays in the room.
    for (const b of this.bots()) if (b.reservedFor === p.id) b.reservedFor = null;
    if (this.inRound() && (p.role === "seeker" || p.role === "hider" || p.role === "caged" || p.role === "ghost")) {
      p.left = true;
      const humansLeft = this.humans().filter((h) => h.conn !== null || h.graceUntil !== null).length;
      if (this.bots().length && humansLeft === 0) {
        // The last human is gone from a round with bots: no winner, no points.
        for (const x of this.players) if (x.role === "hider" || x.role === "seeker" || x.role === "caged" || x.role === "ghost") x.role = "none";
        this.endRound("empty", at);
      } else if (p.role === "seeker") {
        // In Infection the others hunt on without it, and without the swing it had begun.
        p.swing = null;
        if (this.cats().length) this.notice("left", { name: p.name });
        else this.endRound("aborted", at);
      } else if (p.role === "hider") {
        p.forfeited = true;
        dropMask(p);
        p.caughtAt = s.seekingStartedAt === null ? 0 : Math.max(0, at - s.seekingStartedAt);
        this.notice("forfeit", { name: p.name });
        this.checkEnd(at);
      } else if (p.role === "caged") {
        // Nobody frees a seat without a player.
        this.asGhost(p);
        this.leftCage(at);
        // In the same words as for a mouse in play: a watcher does not learn from them who was caught.
        this.notice("forfeit", { name: p.name });
      } else this.notice("forfeit", { name: p.name });
    } else {
      this.removePlayer(p);
      this.forgetReady(at);
      this.notice("left", { name: p.name });
    }
    if (wasHost) {
      // Only a connected human takes over; a vacancy is filled by the next one who joins or returns.
      const next = this.connectedHumans().sort((a, b) => a.joinOrder - b.joinOrder)[0];
      s.hostId = next?.id ?? null;
      if (next) this.notice("newHost", { name: next.name });
    }
    if (!this.humans().length) {
      // Nobody human is left: bots never keep a room alive. The empty lobby keeps its code for the
      // expiry time.
      for (const b of this.bots()) this.removePlayer(b);
      // Also a start that still waited for them: whoever comes next begins their own.
      if (this.inRound() || s.phase === "results" || s.starting) this.toLobby(at);
      // The expiry counts from the last human's disconnect (spec game-rooms).
      s.emptyUntil = (s.lastDisconnectAt ?? at) + ROOM.emptyRoomExpiryMs;
      return;
    }
    this.sendRoom(at);
  }

  // ---- Persistence ---------------------------------------------------------------------------

  serialize(): string {
    return JSON.stringify(this.state);
  }

  /**
   * Restores after a restart. Players whose connection survived (hibernation) stay connected and are
   * asked for their position; the others go into grace (kept if already running). A round whose
   * positions are older than the checkpoint limit ends with no points.
   */
  static restore(json: string, maps: Maps | MapDef, now: number, liveConns: ReadonlySet<string>, opts?: EngineOptions): RoomEngine {
    const saved = JSON.parse(json) as RoomState;
    const lastMap = saved.map;
    const e = new RoomEngine(saved, maps, opts);
    const s = e.state;
    const map = e.map;
    e.resumed = s.phase === "seeking";
    // Rooms saved before the cheese.
    s.cheese ??= [];
    s.recoveries ??= 0;
    // Switched off since: nothing of them goes on.
    if (!e.pranks || s.infection) s.pranks = null;
    else if (e.inRound()) s.pranks ??= newPranks();
    if (!e.echo) s.echo = null;
    else if (e.inRound()) s.echo ??= newEcho();
    for (const p of s.players) {
      p.swing = null;
      p.take = null;
      p.opening = null;
      // Switched off since: whoever waited in the cage goes on as a ghost.
      if (p.role === "caged" && (!e.cage || !e.map.cage || !p.caged)) e.asGhost(p);
      p.droppedAt ??= null;
      p.delivered ??= 0;
      p.cheesePts ??= 0;
      p.wallet ??= 0;
      p.played ??= null;
      p.finaleCoins ??= 0;
      p.reserved ??= [];
      p.items ??= [];
      // Rooms saved before disguises, or with an object the map no longer has.
      p.mask = p.mask && propSources(map).has(p.mask.slot) ? p.mask : null;
      if (p.mask) p.mask.turn ??= 0;
      p.charges ??= p.role === "hider" ? DISGUISE.charges : 0;
      p.nextChargeAt ??= null;
      p.changeUntil ??= 0;
      if (p.bot || p.left) continue;
      if (p.conn && !liveConns.has(p.conn)) {
        p.conn = null;
        if (p.graceUntil === null) {
          // It drops now, with the restart: the empty room's expiry counts from here.
          p.graceUntil = now + ROOM.graceMs;
          s.lastDisconnectAt = now;
        }
        e.dirty = true;
      }
      p.lastMoveAt = now;
    }
    // Rooms saved before the shop.
    if (s.phase === "results") {
      s.endedAt ??= (s.deadline ?? now) - ROUND.resultsAloneMs;
      // And before the pause for friends.
      if (s.pauseEnds === undefined) s.pauseEnds = s.deadline === null ? null : s.endedAt + ROUND.resultsAloneMs;
    }
    if (!e.economyOn) withoutShop(e);
    else if (e.economy && e.inRound()) s.items ??= newItems();
    if (!e.gunOn) withoutGun(e);
    // A round whose positions are missing or stale ends cold before any deadline can score it.
    // So does one on a map this version of the game no longer has, or in a mode that is switched off now.
    const cold = e.inRound() && ((!!s.infection && !e.infectionOn) || (lastMap !== undefined && lastMap !== s.map) || !(typeof s.checkpointAt === "number" && now - s.checkpointAt <= ROUND.checkpointMaxAgeMs));
    if (cold) e.endRound("cold", now);
    else if (e.inRound()) for (const p of s.players) e.makeFit(p, now);
    // A carrier who did not come through the restart drops the piece where it was last seen.
    for (const p of s.players) if (!p.bot && !p.conn) e.drop(p, now);
    e.advance(now);
    // The restart may have lost the only player who was still loading.
    e.startIfLoaded(now);
    if (!cold && e.inRound()) for (const p of s.players) if (!p.bot && p.conn && p.role !== "spectator") {
      e.toPlayer(p, { t: "resync" });
      if (p.role === "hider") e.sendMask(p);
    }
    if (s.cheese.length) e.sendCheese();
    if (e.inRound()) e.sendCage();
    e.sendLights();
    // The cat may have been told on the way here.
    const told = e.out.some((o) => "msg" in o && o.msg.t === "pranks");
    for (const p of s.players) if (!p.bot && p.conn && !(told && p.role === "seeker")) e.sendPranks(p, now);
    return e;
  }
}
