// The room protocol: versioned JSON over one WebSocket per player (spec realtime-sync). Times are
// server milliseconds; clients show deadlines relative to the server clock they learn from `now`.
import type { CageEvent, CageView } from "./cage";
import type { CheeseView } from "./cheese";
import { ITEM_KINDS, type ItemKind } from "./constants";
import type { PropState } from "./disguise";
import type { EchoFound, EchoWave } from "./echo";
import type { BuyError, Purse } from "./economy";
import type { Vec3 } from "./geom";
import type { HidingStory } from "./hiding";
import { USABLE, type ItemError, type ItemEvent, type ItemsView, type UsableItem } from "./items";
import type { Light, LightsEvent, LightsView } from "./lights";
import type { PrankedObject, PrankError } from "./pranks";
import { changedRules, parseRules, type RoomRules } from "./room-rules";

export type Phase = "lobby" | "hiding" | "seeking" | "results";
/** `caged`: a caught mouse in the cage, which a friend may still free. */
export type Role = "seeker" | "hider" | "caged" | "ghost" | "spectator" | "none";
export type Difficulty = "easy" | "normal" | "hard";
/** Who seeks: take turns (default), always the host, never the host. */
export type SeekerMode = "turns" | "host" | "notHost";
export type SoloRole = "seeker" | "mouse" | "turns";
/** Hide and seek, or Infection (OpenSpec infection-mode): a caught mouse turns into a cat. */
export type RoundMode = "hide" | "infection";

export interface SoloSettings {
  role: SoloRole;
  bots: number;
  difficulty: Difficulty;
  /** Absent: hide and seek. */
  mode?: RoundMode;
  /** Only what differs from the usual rules. */
  rules?: Partial<RoomRules>;
}

export interface PlayerView {
  id: string;
  name: string;
  color: number;
  bot: boolean;
  /** Bot names are localized on the client: an index into the bot name table. */
  botName?: number;
  host: boolean;
  connected: boolean;
  role: Role;
  score: number;
  /** In Infection: when this mouse turned into a cat, server ms. */
  turned?: number;
  /** On the results: ready for the next round. */
  next?: true;
}

/**
 * seeker / hiders win (cheese: by the third piece); last: in Infection the last mouse has won; aborted: the cat left; empty:
 * nobody left in play; cold: lost to a restart.
 */
export type Outcome = "seeker" | "hiders" | "cheese" | "last" | "aborted" | "empty" | "cold";

export interface ResultLine {
  id: string;
  /** Who it was, kept for players who left before the results. */
  name: string;
  botName?: number;
  color: number;
  round: number;
  total: number;
  /** Seeking time when caught or when they left (forfeit), ms; null if never. */
  caughtAt: number | null;
  forfeited: boolean;
  /** Caught, freed from the cage and not caught again. */
  freed?: true;
  role: "seeker" | "hider";
  /** Pieces of cheese it brought to a mouse hole. */
  cheese: number;
  /** How many times it opened the cage; absent if never. */
  rescues?: number;
  /** In Infection: whose net turned it into a cat, and as which one, the first is 1. */
  turned?: { by: string; n: number };
  /** In Infection: how many mice it caught as a cat, and whether it has won. */
  catches?: number;
  won?: true;
}

export interface Results {
  round: number;
  outcome: Outcome;
  /** Absent: hide and seek. */
  mode?: RoundMode;
  lines: ResultLine[];
  /** When the next round starts by itself at the latest, server ms; null while too few are there for one. */
  autoNextAt: number | null;
}

export interface RoomSettings {
  bots: number;
  difficulty: Difficulty;
  botsSeek: boolean;
  seekerMode: SeekerMode;
  solo: boolean;
  /** What the host has chosen for the next rounds. Absent: hide and seek. */
  mode?: RoundMode;
  /** What the host has changed in the rules of the round (rulesOf); absent if nothing. */
  rules?: Partial<RoomRules>;
}

/** What the device of the host remembers and gives a new room. */
export type RoomChoice = Pick<RoomSettings, "mode" | "rules">;

export interface RoomView {
  code: string;
  phase: Phase;
  round: number;
  /** Phase deadline, server ms; null in the lobby and results without auto start. */
  deadline: number | null;
  /** Length of the seeking phase of the current round, ms. */
  seekingMs: number;
  /** While seeking: when the finale begins, server ms. Absent where there is none. */
  finaleAt?: number;
  /** What is played in this round; absent between rounds and for hide and seek. */
  mode?: RoundMode;
  /** In Infection: the last mouse, which has won and is hunted until the deadline. */
  last?: string;
  players: PlayerView[];
  settings: RoomSettings;
  results: Results | null;
  /** The map of this round, or of the last one between rounds. */
  map: string;
  /** Between rounds: the map of the next one, to be loaded early. During a round it is `map`. */
  nextMap: string;
  /** The light of this round, or of the last one between rounds, and of the next one, known as early as its map. */
  light: Light;
  nextLight: Light;
  /** The round has been started and waits for players who are still loading `nextMap`. */
  starting: boolean;
}

/** A player's movement state in snapshots. */
export interface PlayerState {
  id: string;
  pos: Vec3;
  yaw: number;
  air: boolean;
  /** The object a disguised mouse looks like. */
  prop?: PropState;
}

/** Why a transform was refused (spec hider-disguise). No charge is spent. */
export type MaskError = "noCharge" | "nothingNear" | "noRoom" | "busy" | "carrying";

/** A mouse's own disguise and charges; nobody else gets them. */
export interface MaskState {
  charges: number;
  /** When the next charge arrives, server ms; null at the cap. */
  nextAt: number | null;
  /** The object I look like and since when, server ms. */
  prop: PropState | null;
  since: number;
}

/** What just happened to a piece of cheese. `by` is the mouse, where the receiver may know it. */
export interface CheeseEvent {
  kind: "taken" | "dropped" | "delivered" | "back";
  by?: string;
  /** Delivered in the finale: the coins count double. */
  finale?: true;
}

// ---- Client → server -------------------------------------------------------------------------

/** Where the cat looks up or down when its hoop comes down (up is positive), and the server time it has on its screen. */
export interface SwingAim {
  pitch: number;
  seen: number;
}

export type ClientMsg =
  | { t: "join"; v: number; name: string; color: number; /** Nobody has chosen this colour: if it is taken, another one will do. */ anyColor?: true; token?: string; ticket?: string; /** The map this client has loaded already. */ ready?: string }
  | { t: "move"; pos: Vec3; yaw: number; air: boolean; /** The angle of my disguise (PropState). */ turn?: number; /** The hoop of my swing comes down now. */ aim?: SwingAim }
  /** With `pitch` a `move` with `aim` follows when the hoop comes down. */
  | { t: "swing"; yaw: number; pitch?: number }
  /** Turn into the nearest object (on), or back into a mouse. */
  | { t: "mask"; on: boolean }
  /** This client has loaded the map. */
  | { t: "ready"; map: string }
  /** Start taking a piece of cheese; the server finishes it after the hold time unless I let go. */
  | { t: "take"; piece: string }
  | { t: "letGo" }
  /** Put the piece I carry down here. */
  | { t: "drop" }
  /** Pull the light cord, or the lever of the fuse box, with this id. */
  | { t: "pull"; id: string }
  /** As a ghost: prank something near me. The server picks it. */
  | { t: "prank" }
  /** As the cat: call the echo. */
  | { t: "echo" }
  /** Start opening the cage I stand at; the server finishes it after the hold time unless I let go (`letGo`). */
  | { t: "open" }
  /** In the cage: no longer wait for a friend, but become a ghost. */
  | { t: "toGhost" }
  /** Buy an item in the shop. */
  | { t: "buy"; item: ItemKind }
  /** Put a mousetrap down, or throw a popper this way. */
  | { t: "use"; item: UsableItem; yaw: number; pitch: number }
  /** I opened or closed the shop, the hiding places or the settings on the results: alone with bots the next round waits for them. */
  | { t: "shop"; open: boolean }
  /** On the results: I am ready for the next round. It starts once everybody here is. */
  | { t: "next"; /** From the host: the number of bots on the screen, as for a start. */ bots?: number }
  /** The host starts the first round from the lobby. */
  | { t: "start"; /** The number of bots the host sees: the round gets it, whatever became of the changes before. */ bots?: number }
  | { t: "toLobby" }
  | { t: "settings"; bots?: number; difficulty?: Difficulty; botsSeek?: boolean; seekerMode?: SeekerMode; mode?: RoundMode; /** The rules to change; the others stay. */ rules?: Partial<RoomRules> }
  | { t: "soloNext"; solo: SoloSettings };

// ---- Server → client -------------------------------------------------------------------------

export type ServerMsg =
  | { t: "welcome"; you: string; token: string; now: number; room: RoomView; states: PlayerState[] }
  | { t: "room"; now: number; room: RoomView }
  | { t: "snap"; now: number; states: PlayerState[] }
  /** A swing started at server time `at` (clients play it in step with the delayed pose). */
  | { t: "swing"; id: string; yaw: number; at: number }
  /**
   * `cheese`: one of them had cheese, or had dropped it a moment before; `caged`: who of them went into the cage; `turned`: they
   * are cats now.
   */
  | { t: "catch"; ids: string[]; by: string; left: number; pos?: Vec3; cheese?: true; caged?: string[]; turned?: true }
  | { t: "correct"; pos: Vec3; yaw?: number; turn?: number }
  /** My disguise and charges changed, or a transform was refused with `error`. */
  | { t: "mask"; mask: MaskState; error?: MaskError }
  /** The cheese as I may know it; none until seeking starts. */
  | { t: "cheese"; cheese: CheeseView; event?: CheeseEvent }
  /** Which rooms are dark in an evening round, at its start and with every change. */
  | { t: "lights"; lights: LightsView; event?: LightsEvent }
  /** All objects ghosts have pranked that are not as before yet, as far as I may know. */
  | { t: "pranks"; objects: PrankedObject[] }
  /** To a ghost alone: when it may prank again, server ms, and why its prank was refused. */
  | { t: "prank"; readyAt: number; error?: PrankError; /** This ghost has disarmed its one trap of the round. */ trap?: true }
  /** The cat has called: everybody hears and sees the wave. To the cat alone `readyAt`, when it may call again, also without a wave. */
  | { t: "echo"; wave?: EchoWave; readyAt?: number }
  /** To the cat alone: what its wave has just reached. */
  | ({ t: "echoed" } & EchoFound)
  /** To a mouse the wave has just gone over: whether the cat was shown a blurred spot or the mouse itself. */
  | { t: "echoHit"; spot: boolean }
  /**
   * My coins and my shop, at the join and with every change, or why a purchase was refused; never sent without coins in the
   * room, nor to anybody else.
   */
  | { t: "purse"; purse: Purse; error?: BuyError }
  /** The traps, poppers and held mice as I may know them, after a change, what happened, or why my item was refused. */
  | { t: "items"; items: ItemsView; event?: ItemEvent; error?: ItemError }
  /** Who hid where in the round that is over; never sent before its end. */
  | { t: "hiding"; story: HidingStory }
  /** The cage as I may know it, and what just happened to it; never sent to a restricted spectator. */
  | { t: "cage"; cage: CageView; event?: CageEvent }
  /** My take was refused or cancelled. */
  | { t: "takeOff" }
  /** Send your current movement state now, even when standing still (after a rejoin or a wake). */
  | { t: "resync" }
  | { t: "error"; code: JoinError | "not_allowed" | "bad_request" | "rate_limited"; taken?: number[] }
  | { t: "notice"; code: string; params?: Record<string, string | number> };

export type JoinError = "full" | "color_taken" | "bad_name" | "bad_color" | "no_room" | "expired";

/** WebSocket close codes the client acts on, and the one it sends itself (`left`). */
export const CLOSE = {
  /** The player opened the game in another tab. */
  replaced: 4001,
  /** Old protocol: reload the page. */
  reload: 4002,
  roomGone: 4003,
  rateLimited: 4004,
  rejected: 4005,
  /** From the client: the player has left the room for good, so no grace period. */
  left: 4006,
} as const;

/** Parses one client message, or null if it is malformed. Never trusts the shape. */
export function parseClientMsg(raw: string): ClientMsg | null {
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || typeof m !== "object") return null;
  const o = m as Record<string, unknown>;
  const num = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
  const vec = (x: unknown): x is Vec3 => Array.isArray(x) && x.length === 3 && x.every(num);
  const diff = (x: unknown): x is Difficulty => x === "easy" || x === "normal" || x === "hard";
  switch (o.t) {
    case "join":
      if (!num(o.v) || typeof o.name !== "string" || !num(o.color)) return null;
      return { t: "join", v: o.v, name: o.name.slice(0, 64), color: o.color, ...(o.anyColor === true ? { anyColor: true as const } : {}), ...(typeof o.token === "string" ? { token: o.token.slice(0, 64) } : {}), ...(typeof o.ticket === "string" ? { ticket: o.ticket.slice(0, 64) } : {}), ...(typeof o.ready === "string" ? { ready: o.ready.slice(0, 64) } : {}) };
    case "move":
      return vec(o.pos) && num(o.yaw) ? { t: "move", pos: o.pos, yaw: o.yaw, air: o.air === true, ...(num(o.turn) ? { turn: o.turn } : {}), ...swingAim(o.aim) } : null;
    case "swing":
      return num(o.yaw) ? { t: "swing", yaw: o.yaw, ...(num(o.pitch) ? { pitch: o.pitch } : {}) } : null;
    case "mask":
      return typeof o.on === "boolean" ? { t: "mask", on: o.on } : null;
    case "ready":
      return typeof o.map === "string" ? { t: "ready", map: o.map.slice(0, 64) } : null;
    case "take":
      return typeof o.piece === "string" ? { t: "take", piece: o.piece.slice(0, 16) } : null;
    case "pull":
      return typeof o.id === "string" ? { t: "pull", id: o.id.slice(0, 32) } : null;
    case "buy": {
      const item = ITEM_KINDS.find((k) => k === o.item);
      return item ? { t: "buy", item } : null;
    }
    case "use": {
      const item = USABLE.find((k) => k === o.item);
      return item && num(o.yaw) && num(o.pitch) ? { t: "use", item, yaw: o.yaw, pitch: o.pitch } : null;
    }
    case "shop":
      return typeof o.open === "boolean" ? { t: "shop", open: o.open } : null;
    case "letGo":
    case "drop":
    case "prank":
    case "echo":
    case "open":
    case "toGhost":
    case "toLobby":
      return { t: o.t };
    case "next":
    case "start":
      return { t: o.t, ...(num(o.bots) ? { bots: Math.floor(o.bots) } : {}) };
    case "settings": {
      const out: ClientMsg & { t: "settings" } = { t: "settings" };
      if (num(o.bots)) out.bots = Math.floor(o.bots);
      if (diff(o.difficulty)) out.difficulty = o.difficulty;
      if (typeof o.botsSeek === "boolean") out.botsSeek = o.botsSeek;
      if (o.seekerMode === "turns" || o.seekerMode === "host" || o.seekerMode === "notHost") out.seekerMode = o.seekerMode;
      if (o.mode === "hide" || o.mode === "infection") out.mode = o.mode;
      if (o.rules !== undefined) out.rules = parseRules(o.rules);
      return out;
    }
    case "soloNext": {
      const s = parseSolo(o.solo);
      return s ? { t: "soloNext", solo: s } : null;
    }
    default:
      return null;
  }
}

function swingAim(x: unknown): { aim?: SwingAim } {
  const { pitch, seen } = (x ?? {}) as Partial<SwingAim>;
  return Number.isFinite(pitch) && Number.isFinite(seen) ? { aim: { pitch: pitch!, seen: seen! } } : {};
}

/** Parses solo settings (1-9 bots), or null. */
export function parseSolo(x: unknown): SoloSettings | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const role = o.role === "seeker" || o.role === "mouse" || o.role === "turns" ? o.role : null;
  const bots = typeof o.bots === "number" && Number.isInteger(o.bots) && o.bots >= 1 && o.bots <= 9 ? o.bots : null;
  const difficulty = o.difficulty === undefined ? "normal" : o.difficulty === "easy" || o.difficulty === "normal" || o.difficulty === "hard" ? o.difficulty : null;
  return role && bots !== null && difficulty ? { role, bots, difficulty, ...parseChoice(o) } : null;
}

/** The mode and the rules in `x`; what is unknown or as usual is left out. */
export function parseChoice(x: unknown): RoomChoice {
  if (!x || typeof x !== "object") return {};
  const { mode, rules } = x as Record<string, unknown>;
  const changed = changedRules(parseRules(rules));
  return { ...(mode === "infection" ? { mode } : {}), ...(changed ? { rules: changed } : {}) };
}
