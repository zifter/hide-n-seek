// One idempotent path for all time-based logic (design D2). Deadlines are derived from state
// fields; applying a deadline clears or changes the field in the same state update, so a late,
// early or duplicate call finds nothing to do.
import { CHEESE, ROOM } from "./constants";
import { HOUSE, type GameMap } from "./map";
import { mulberry32, pickDistinct } from "./rng";
import { checkEnd, endRound } from "./rules";
import { isActive, type Outcome, type RoomState } from "./state";

export type DeadlineKind = "grace" | "phase" | "ticket" | "expiry";

export interface Deadline {
  key: string;
  kind: DeadlineKind;
  at: number;
  subject?: string;
  /** Tie order: grace by join order, then phase end, then ticket, then room expiry. */
  order: [number, number];
}

const RANK: Record<DeadlineKind, number> = { grace: 0, phase: 1, ticket: 2, expiry: 3 };

export function deadlines(state: RoomState): Deadline[] {
  if (state.deleted) return [];
  const out: Deadline[] = [];
  for (const p of state.players) {
    if (p.graceUntil !== null) out.push({ key: `grace:${p.id}`, kind: "grace", at: p.graceUntil, subject: p.id, order: [RANK.grace, p.joinSeq] });
  }
  if (isActive(state.phase) && state.phaseEndsAt !== null && state.round) {
    out.push({ key: `phase:${state.round.id}:${state.phase}`, kind: "phase", at: state.phaseEndsAt, order: [RANK.phase, 0] });
  }
  if (state.ticket) out.push({ key: "ticket", kind: "ticket", at: state.ticket.expiresAt, order: [RANK.ticket, 0] });
  if (state.emptyExpiresAt !== null) out.push({ key: "expiry", kind: "expiry", at: state.emptyExpiresAt, order: [RANK.expiry, 0] });
  return out.sort((a, b) => a.at - b.at || a.order[0] - b.order[0] || a.order[1] - b.order[1]);
}

export function nextAlarmAt(state: RoomState): number | null {
  const d = deadlines(state);
  return d.length ? d[0]!.at : null;
}

export type AdvanceEvent =
  | { type: "forfeit"; id: string; at: number }
  | { type: "left"; id: string; name: string; at: number }
  | { type: "host"; id: string | null }
  | { type: "seeking"; at: number }
  | { type: "roundEnd"; outcome: Outcome; at: number }
  | { type: "deleted"; at: number };

export interface AdvanceResult {
  state: RoomState;
  events: AdvanceEvent[];
  changed: boolean;
}

/** Earliest-joined connected player, or null. */
export function successor(state: RoomState): string | null {
  const c = state.players.filter((p) => p.connected && !p.bot).sort((a, b) => a.joinSeq - b.joinSeq);
  return c[0]?.id ?? null;
}

/** Picks the cheese spots for a round from its seed (replayable, same for all clients). */
export function chooseCheeseSpots(seed: number, map: GameMap = HOUSE): string[] {
  return pickDistinct(
    map.cheeseSpots.map((s) => s.id),
    CHEESE.pieces,
    mulberry32(seed ^ 0x9e3779b9),
  );
}

/** Removes a player whose grace expired. Mutates state, appends events. */
function applyGrace(state: RoomState, id: string, at: number, events: AdvanceEvent[]): void {
  const idx = state.players.findIndex((p) => p.id === id);
  if (idx < 0) return;
  const p = state.players[idx]!;
  p.graceUntil = null;
  const r = state.round;
  if (r && isActive(state.phase)) {
    const h = r.hiders[id];
    if (h && h.status === "in") {
      h.status = "forfeited";
      h.at = at;
      h.cheesePts = 0;
      h.disguise = null;
      events.push({ type: "forfeit", id, at });
    }
    if (r.seekerId === id) {
      endRound(state, "abandoned", at);
      events.push({ type: "roundEnd", outcome: "abandoned", at });
    }
  }
  state.players.splice(idx, 1);
  // A waiting human's reservation is released when their grace expires before the round ends: the
  // bot stays (D11). If the round already ended earlier in this batch, the bot's place was given
  // at that end: the reservation stays and the engine removes the bot with the round end.
  if (isActive(state.phase) && state.round) for (const b of state.players) if (b.bot?.reservedBy === id) delete b.bot.reservedBy;
  events.push({ type: "left", id, name: p.name, at });
  if (state.hostId === id) {
    state.hostId = successor(state);
    events.push({ type: "host", id: state.hostId });
  }
  // The last human left: bots never keep a room alive (add-solo-bots D8, "no humans left"): the
  // round ends at this expiry with no winner and no points for anyone, staged cheese points are
  // dropped with the round, the bots leave, and the empty room waits in the lobby and expires.
  if (state.players.length && state.players.every((x) => x.bot)) {
    state.players = [];
    if (state.round) events.push({ type: "roundEnd", outcome: "none", at });
    state.round = null;
    state.phaseEndsAt = null;
    state.results = null;
    state.emptyExpiresAt ??= at + ROOM.emptyRoomExpiryMs;
  }
  if (!state.players.length && state.phase !== "lobby") {
    state.phase = "lobby";
    state.round = null;
    state.phaseEndsAt = null;
    state.results = null;
  }
  const outcome = checkEnd(state, at);
  if (outcome) events.push({ type: "roundEnd", outcome, at });
}

function applyPhase(state: RoomState, at: number, map: GameMap, events: AdvanceEvent[]): void {
  const r = state.round!;
  if (state.phase === "hiding") {
    state.phase = "seeking";
    state.phaseEndsAt = r.seekingAt + r.seekingMs;
    r.cheeseSpots = chooseCheeseSpots(r.seed, map);
    events.push({ type: "seeking", at });
    return;
  }
  // Seeking deadline: hiders still in play (including those in grace) win.
  endRound(state, "hiders", at);
  events.push({ type: "roundEnd", outcome: "hiders", at });
}

function applyTicket(state: RoomState, at: number, events: AdvanceEvent[]): void {
  state.ticket = null;
  if (!state.players.length) {
    state.deleted = true;
    events.push({ type: "deleted", at });
    return;
  }
  if (state.hostId === null) {
    state.hostId = successor(state);
    events.push({ type: "host", id: state.hostId });
  }
}

/**
 * Applies every deadline with `at <= now` in deadline order. Pure: returns a new state when
 * anything applied, otherwise the same object.
 */
export function advance(input: RoomState, now: number, map: GameMap = HOUSE): AdvanceResult {
  const first = deadlines(input)[0];
  if (!first || first.at > now) return { state: input, events: [], changed: false };
  const state: RoomState = structuredClone(input);
  const events: AdvanceEvent[] = [];
  for (let guard = 0; guard < 1000; guard++) {
    const d = deadlines(state)[0];
    if (!d || d.at > now || state.deleted) break;
    switch (d.kind) {
      case "grace":
        applyGrace(state, d.subject!, d.at, events);
        break;
      case "phase":
        applyPhase(state, d.at, map, events);
        break;
      case "ticket":
        applyTicket(state, d.at, events);
        break;
      case "expiry":
        state.emptyExpiresAt = null;
        state.deleted = true;
        events.push({ type: "deleted", at: d.at });
        break;
    }
  }
  return { state, events, changed: true };
}
