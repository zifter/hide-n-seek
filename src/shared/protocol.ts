// Protocol v2 (design D8; v2 since remove-crouch). Messages are `{ v: 2, t: "<type>", ... }` JSON. Client messages are
// validated with hand-written guards; anything malformed is dropped.
import { clampPitch, wrapAngle } from "./angle";
import { ITEM_KINDS, LIMITS, PROTOCOL_VERSION, type ItemKind, type Posture, type PropKind } from "./constants";
import type { Vec3 } from "./map";
import type { BotDifficulty, BotSettings, Outcome, Phase, Results, SeekerMode } from "./state";
import type { PrankAnim } from "./volatile";

// ---- Client → server ---------------------------------------------------------------------
export type ClientMsg =
  /** `build`: the client's build id (build-version-refresh); optional, older clients omit it. */
  | { v: 2; t: "join"; name: string; color: number; ticket?: string; build?: string; features?: string[] }
  | { v: 2; t: "rejoin"; token: string; build?: string; features?: string[] }
  /** Host, lobby or results (add-map-choice D2): the next round's map, a level id or "random". */
  | { v: 2; t: "setLevel"; level: string }
  | { v: 2; t: "setProfile"; name?: string; color?: number }
  | { v: 2; t: "start" }
  | { v: 2; t: "nextRound"; settings?: BotSettings }
  /** Host, lobby or results (add-solo-bots D11, D12): number of bots and their difficulty. */
  | { v: 2; t: "setBots"; count?: number; difficulty?: BotDifficulty }
  /** Host, lobby or results (D9): who seeks, and whether bots join the rotation. */
  | { v: 2; t: "setSeekerMode"; mode: SeekerMode; botsSeek?: boolean }
  | { v: 2; t: "toLobby" }
  | { v: 2; t: "move"; p: Vec3; yaw: number; pitch: number; posture: Posture; resync?: boolean; ack?: number }
  | { v: 2; t: "swingStart"; yaw: number }
  | { v: 2; t: "disguise" }
  | { v: 2; t: "undisguise" }
  | { v: 2; t: "prank" }
  | { v: 2; t: "takeStart"; piece: string }
  | { v: 2; t: "takeCancel" }
  | { v: 2; t: "takeCommit" }
  | { v: 2; t: "dropCheese" }
  | { v: 2; t: "buy"; item: ItemKind }
  | { v: 2; t: "useItem"; item: ItemKind; yaw: number; pitch: number };

export type ClientMsgType = ClientMsg["t"];

// ---- Server → client ---------------------------------------------------------------------
/**
 * Compact snapshot entry: id, x, y, z, yaw, pitch, posture, prop kind or "", prop yaw, carried
 * piece or "", flags, and for a disguised hider the copied prop's variant and the flaw seed
 * (rich-house-art D7, add-solo-bots D3; optional, older clients ignore them).
 */
export type SnapPlayer = [string, number, number, number, number, number, Posture, PropKind | "", number, string, number, string?, number?];

export const SNAP_FLAG = { outline: 1, held: 2, ghost: 4, grace: 8 } as const;

export interface PlayerInfo {
  id: string;
  name: string;
  /** Bots: localized name key (`bot.name.N`); the client shows the bot badge and the bot marker. */
  bot?: string;
  /** A bot whose place a waiting human reserved: it leaves at the round end (D11). */
  leaving?: true;
  /** A human waiting for a bot's place (joined a room full of bots mid-round). */
  waiting?: true;
  color: number;
  host: boolean;
  connected: boolean;
  score: number;
  /** Role in the current round as seen by the recipient ("hider" or "ghost" only if allowed). */
  role: "seeker" | "hider" | "ghost" | "spectator" | "none";
  leader: boolean;
}

export interface CheeseView {
  id: string;
  state: "home" | "carried" | "dropped" | "delivered";
  pos: Vec3 | null;
  carrier: string | null;
}

export interface SelfView {
  id: string;
  role: PlayerInfo["role"];
  wallet: number;
  reservations: ItemKind[];
  /** Hider-only disguise charge state. */
  charges?: { charges: number; cap: number; nextChargeAt: number | null; disguisedSince: number | null; prop: PropKind | null };
  /** Seeker-only item state. */
  items?: { mousetrap: number; popper: number; used: { mousetrap: number; popper: number }; spent: number };
  shop: "seeker" | "hider" | null;
  prices: Record<ItemKind, number>;
  swingReadyAt: number;
  prankReadyAt: number;
  heldUntil: number;
}

/** Bot settings of the room, for the host controls and the solo results (add-solo-bots D11, D12). */
export interface BotsView {
  /** Bots can run in this room (BOTS_ENABLED and a validated level). */
  available: boolean;
  /** Created by "Play solo": the results screen offers "Change settings". */
  solo: boolean;
  /** Bots in the room now. */
  count: number;
  /** Most bots the room can hold now (10 places minus humans, waiting humans and a live host ticket). */
  max: number;
  difficulty: BotDifficulty;
  seekerMode: SeekerMode;
  botsSeek: boolean;
  /** Humans waiting for a bot's place (0-3); while any wait, bots cannot be added. */
  reservations: number;
  /** Earliest time the next bot setting request is accepted (server clock, D12 throttle). */
  readyAt: number;
}

/** A map in the lobby map row (add-map-choice D5). */
export interface MapChoiceView {
  id: string;
  reason?: "unknown" | "range" | "client_support" | "bots";
}

export interface RoomView {
  code: string;
  /** Compiled level id (absent = the MVP house) and the round's tier. */
  level?: string;
  tier?: string;
  phase: Phase;
  phaseEndsAt: number | null;
  roundId: number | null;
  seekerId: string | null;
  hidersLeft: number;
  hidersTotal: number;
  seekingMs: number | null;
  delivered: number;
  economy: boolean;
  players: PlayerInfo[];
  results: Results | null;
  ticketLive: boolean;
  /** The map chosen for the next round: a level id or "random" (add-map-choice). */
  nextLevel?: string;
  /** Each choosable map, with why the players connected now could not play it next (absent: playable). */
  maps?: MapChoiceView[];
  /** Bot settings (absent on servers without bots). */
  bots?: BotsView;
  self: SelfView;
}

export interface ObjectView {
  id: string;
  anim: PrankAnim;
  startAt: number;
}

export interface TrapView {
  id: string;
  pos: Vec3;
}

export type ErrorCode =
  | "room_not_found"
  | "room_full"
  | "color_taken"
  | "name_invalid"
  | "bad_token"
  | "not_allowed"
  | "bad_version"
  /** A bot setting or settings change over the D12 throttle; `params.retryAt` when known. */
  | "rate_limited"
  /** Bots are switched off or the level failed its contract. */
  | "bots_unavailable"
  /** Bots cannot be added while humans wait for bot places. */
  | "bots_reserved"
  /** `nextRound` settings were rejected as a whole (nothing changed). */
  | "settings_invalid"
  /** A map choice refused (add-map-choice D2); `params.reason`: not_host, unknown, range, client_support. */
  | "level_refused"
  /** No map can start the round; `params.reason`: no_map_for_players, no_map_for_clients, no_map_for_bots. */
  | "no_map"
  /** This client lacks a feature the round in play needs: update and reload. */
  | "client_update"
  | DisguiseNoticeCode
  | "prank_cooldown"
  | "prank_room_cooldown"
  | "prank_nothing_near"
  | "take_failed"
  | "buy_failed"
  | "item_failed";

export type DisguiseNoticeCode = "disguise_no_charge" | "disguise_nothing_near" | "disguise_no_room" | "disguise_busy" | "disguise_carrying";

export type ServerMsg =
  | {
      v: 2;
      t: "welcome";
      you: { id: string; token: string };
      /** The server's build id (build-version-refresh); a client on another build reloads at a safe moment. */
      build?: string;
      now: number;
      room: RoomView;
      /** Rejoin seed: last accepted position, posture and facing. */
      seed: { p: Vec3; yaw: number; pitch: number; posture: Posture } | null;
      objects: ObjectView[];
      cheese: CheeseView[];
      traps: TrapView[];
    }
  | { v: 2; t: "roomState"; now: number; room: RoomView }
  | { v: 2; t: "phase"; phase: Phase; endsAt: number | null; roundId: number | null; now: number }
  | { v: 2; t: "snapshot"; at: number; players: SnapPlayer[]; cheese: CheeseView[] }
  | { v: 2; t: "resync" }
  | { v: 2; t: "swing"; seeker: string; startAt: number; yaw: number; resolveAt: number }
  | { v: 2; t: "caught"; ids: string[]; names: string[]; remaining: number; pos: Vec3[] | null; carrier: boolean }
  | { v: 2; t: "objectEvent"; id: string; anim: PrankAnim; startAt: number }
  | { v: 2; t: "cheeseEvent"; kind: "spawn" | "pickup" | "drop" | "return" | "deliver"; piece: string; by: string | null; pos: Vec3 | null; delivered: number }
  | { v: 2; t: "correction"; p: Vec3; yaw: number; posture: Posture; reason: string; ack?: number }
  | { v: 2; t: "results"; results: Results; outcome: Outcome }
  | { v: 2; t: "error"; code: ErrorCode; params?: Record<string, unknown> }
  | { v: 2; t: "notice"; code: string; params?: Record<string, string | number> }
  | { v: 2; t: "poof"; id: string; pos: Vec3; into: PropKind | null }
  | {
      v: 2;
      t: "itemEvent";
      kind: "trapPlaced" | "trapTriggered" | "trapDisarmed" | "trapGone" | "popperThrown" | "popperPopped";
      id: string;
      pos: Vec3 | null;
      to?: Vec3;
      at: number;
      landAt?: number;
      target?: string;
    }
  | { v: 2; t: "reveal"; ids: string[]; pos: Vec3[]; until: number };

/** WebSocket close codes. */
export const CLOSE = {
  replaced: 4001,
  badVersion: 4002,
  rateLimit: 4003,
  roomGone: 4004,
  protocol: 4005,
} as const;

// ---- Guards ------------------------------------------------------------------------------
/** Largest magnitude accepted for any number (positions, angles); the map is about 30 m. */
export const MAX_ABS_NUMBER = 1000;
const num = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= MAX_ABS_NUMBER;
const str = (x: unknown, max = 64): x is string => typeof x === "string" && x.length <= max;
const vec3 = (x: unknown): x is Vec3 => Array.isArray(x) && x.length === 3 && x.every(num);
// 1 was "crouching" before remove-crouch (protocol v1); v2 clients never send it.
const posture = (x: unknown): x is Posture => x === 0 || x === 2;
const difficulty = (x: unknown): x is BotDifficulty => x === "easy" || x === "normal" || x === "hard";
const seekerMode = (x: unknown): x is SeekerMode => x === "rotate" || x === "me" || x === "notMe";
const int = (x: unknown, lo: number, hi: number): x is number => typeof x === "number" && Number.isInteger(x) && x >= lo && x <= hi;

/** Bot settings with every field checked; absent fields stay absent. */
export function parseBotSettings(raw: unknown): BotSettings | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (o.bots !== undefined && !int(o.bots, 0, 9)) return null;
  if (o.difficulty !== undefined && !difficulty(o.difficulty)) return null;
  if (o.seekerMode !== undefined && !seekerMode(o.seekerMode)) return null;
  if (o.botsSeek !== undefined && typeof o.botsSeek !== "boolean") return null;
  if (o.level !== undefined && !(str(o.level, 32) && o.level.length > 0)) return null;
  return {
    ...(o.bots !== undefined ? { bots: o.bots as number } : {}),
    ...(o.difficulty !== undefined ? { difficulty: o.difficulty as BotDifficulty } : {}),
    ...(o.seekerMode !== undefined ? { seekerMode: o.seekerMode as SeekerMode } : {}),
    ...(o.botsSeek !== undefined ? { botsSeek: o.botsSeek as boolean } : {}),
    ...(o.level !== undefined ? { level: o.level as string } : {}),
  };
}

/** Client map features (add-map-choice D2): at most 16 short names. */
const features = (x: unknown): x is string[] => Array.isArray(x) && x.length <= 16 && x.every((f) => str(f, 32) && f.length > 0);

const item = (x: unknown): x is ItemKind => typeof x === "string" && (ITEM_KINDS as readonly string[]).includes(x);

export type ParseResult = { ok: true; msg: ClientMsg } | { ok: false; error: "version" | "malformed" };

export function parseClientMsg(raw: unknown): ParseResult {
  if (typeof raw !== "string" || raw.length > LIMITS.maxMessageBytes) return { ok: false, error: "malformed" };
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return { ok: false, error: "malformed" };
  }
  if (!m || typeof m !== "object" || Array.isArray(m)) return { ok: false, error: "malformed" };
  const o = m as Record<string, unknown>;
  if (o.v !== PROTOCOL_VERSION) return { ok: false, error: "version" };
  const ok = (msg: ClientMsg): ParseResult => ({ ok: true, msg });
  const bad: ParseResult = { ok: false, error: "malformed" };
  switch (o.t) {
    case "join":
      if (!str(o.name, 64) || !num(o.color) || (o.ticket !== undefined && !str(o.ticket, 128))) return bad;
      if (o.build !== undefined && !str(o.build, 40)) return bad;
      if (o.features !== undefined && !features(o.features)) return bad;
      return ok({
        v: 2,
        t: "join",
        name: o.name,
        color: o.color,
        ...(o.ticket !== undefined ? { ticket: o.ticket as string } : {}),
        ...(o.build !== undefined ? { build: o.build as string } : {}),
        ...(o.features !== undefined ? { features: [...(o.features as string[])] } : {}),
      });
    case "rejoin":
      if (o.build !== undefined && !str(o.build, 40)) return bad;
      if (o.features !== undefined && !features(o.features)) return bad;
      return str(o.token, 128) && o.token.length > 0
        ? ok({ v: 2, t: "rejoin", token: o.token, ...(o.build !== undefined ? { build: o.build as string } : {}), ...(o.features !== undefined ? { features: [...(o.features as string[])] } : {}) })
        : bad;
    case "setLevel":
      return str(o.level, 32) && o.level.length > 0 ? ok({ v: 2, t: "setLevel", level: o.level }) : bad;
    case "setProfile":
      if ((o.name !== undefined && !str(o.name, 64)) || (o.color !== undefined && !num(o.color))) return bad;
      return ok({ v: 2, t: "setProfile", ...(o.name !== undefined ? { name: o.name as string } : {}), ...(o.color !== undefined ? { color: o.color as number } : {}) });
    case "nextRound": {
      if (o.settings === undefined) return ok({ v: 2, t: "nextRound" });
      const settings = parseBotSettings(o.settings);
      return settings ? ok({ v: 2, t: "nextRound", settings }) : bad;
    }
    case "setBots":
      if ((o.count === undefined && o.difficulty === undefined) || (o.count !== undefined && !int(o.count, 0, 9)) || (o.difficulty !== undefined && !difficulty(o.difficulty))) return bad;
      return ok({ v: 2, t: "setBots", ...(o.count !== undefined ? { count: o.count as number } : {}), ...(o.difficulty !== undefined ? { difficulty: o.difficulty as BotDifficulty } : {}) });
    case "setSeekerMode":
      if (!seekerMode(o.mode) || (o.botsSeek !== undefined && typeof o.botsSeek !== "boolean")) return bad;
      return ok({ v: 2, t: "setSeekerMode", mode: o.mode, ...(o.botsSeek !== undefined ? { botsSeek: o.botsSeek as boolean } : {}) });
    case "start":
    case "toLobby":
    case "disguise":
    case "undisguise":
    case "prank":
    case "takeCancel":
    case "takeCommit":
    case "dropCheese":
      return ok({ v: 2, t: o.t } as ClientMsg);
    case "move":
      if (!vec3(o.p) || !num(o.yaw) || !num(o.pitch) || !posture(o.posture)) return bad;
      return ok({ v: 2, t: "move", p: o.p, yaw: wrapAngle(o.yaw), pitch: clampPitch(o.pitch), posture: o.posture, ...(o.resync === true ? { resync: true } : {}), ...(Number.isSafeInteger(o.ack) && (o.ack as number) >= 0 ? { ack: o.ack as number } : {}) });
    case "swingStart":
      return num(o.yaw) ? ok({ v: 2, t: "swingStart", yaw: wrapAngle(o.yaw) }) : bad;
    case "takeStart":
      return str(o.piece, 32) ? ok({ v: 2, t: "takeStart", piece: o.piece }) : bad;
    case "buy":
      return item(o.item) ? ok({ v: 2, t: "buy", item: o.item }) : bad;
    case "useItem":
      return item(o.item) && num(o.yaw) && num(o.pitch) ? ok({ v: 2, t: "useItem", item: o.item, yaw: wrapAngle(o.yaw), pitch: clampPitch(o.pitch) }) : bad;
    default:
      return bad;
  }
}

export const r2 = (n: number) => Math.round(n * 100) / 100;
export const r3v = (v: Vec3): Vec3 => [r2(v[0]), r2(v[1]), r2(v[2])];
