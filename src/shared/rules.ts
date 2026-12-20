// Round rules: seeker rotation, round start and end, scoring (round-lifecycle, design D17/D19).
import { CHEESE, DISGUISE, ECONOMY, ROUND, SCORE, seekingMsFor } from "./constants";
import { addCharge } from "./disguise";
import { addCoins, creditPoints, fixLeaders, settleReservations } from "./shop";
import {
  hidersInPlay,
  type HiderRound,
  type Outcome,
  type PlayerRec,
  type ResultEntry,
  type RoomState,
  type RoundState,
} from "./state";

/**
 * Next seeker: the connected player with the fewest seeker turns, ties by join order. Bots take
 * part only when `botsSeek` is on, and then after the humans of the same turn count.
 */
export function pickSeeker(players: readonly PlayerRec[], botsSeek = false): PlayerRec | null {
  let best: PlayerRec | null = null;
  const key = (p: PlayerRec): [number, number, number] => [p.seekerTurns, p.bot ? 1 : 0, p.joinSeq];
  for (const p of players) {
    if (!p.connected || (p.bot && !botsSeek)) continue;
    if (!best) {
      best = p;
      continue;
    }
    const a = key(p);
    const b = key(best);
    if (a[0] < b[0] || (a[0] === b[0] && (a[1] < b[1] || (a[1] === b[1] && a[2] < b[2])))) best = p;
  }
  return best;
}

/** Seeker by the room's seeker mode (add-solo-bots D9). */
export function chooseSeeker(state: RoomState): PlayerRec | null {
  const mode = state.seekerMode ?? "rotate";
  const host = state.players.find((p) => p.id === state.hostId && p.connected) ?? null;
  if (mode === "me" && host) return host;
  // Bots seek only when allowed (owner decision: not with friends by default), except that they take
  // turns with a human who is alone with them (below). With
  // nobody else allowed, "never the host" falls back to the host.
  if (mode === "notMe") return pickSeeker(state.players.filter((p) => p.id !== state.hostId), !!state.botsSeek) ?? (host as PlayerRec | null);
  return pickSeeker(state.players, botsRotate(state));
}

/**
 * Bots take part in the rotating mode when the room lets them seek, and when one human is connected:
 * taking turns needs someone to take turns with (fair-seeker-rotation).
 */
function botsRotate(state: RoomState): boolean {
  return !!state.botsSeek || state.players.filter((p) => p.connected && !p.bot).length <= 1;
}

/**
 * Bots that were left out of the rotation (while two humans played) carry no backlog when they join
 * it: each connected bot counts at least one seeker turn fewer than the human with the fewest, so the
 * human seeks again after every bot has had one turn, never after a long run of bots (review of
 * PR #29). Only a committed round start calls this.
 */
function levelBotTurns(state: RoomState): void {
  if ((state.seekerMode ?? "rotate") !== "rotate" || !botsRotate(state)) return;
  const humans = state.players.filter((p) => p.connected && !p.bot);
  if (!humans.length) return;
  const floor = Math.min(...humans.map((p) => p.seekerTurns)) - 1;
  for (const b of state.players) if (b.bot && b.connected && b.seekerTurns < floor) b.seekerTurns = floor;
}

/** At least 2 connected players, at least one of them a human. */
export function canStart(state: RoomState): boolean {
  return state.players.filter((p) => p.connected).length >= 2 && state.players.some((p) => p.connected && !p.bot);
}

/** Survival points for time survived in seeking: 1 per full sixth, max 6. */
export function survivalPoints(seekingAt: number, seekingMs: number, until: number): number {
  if (until <= seekingAt) return 0;
  const sixth = seekingMs / SCORE.survivalSixths;
  return Math.max(0, Math.min(SCORE.survivalSixths, Math.floor((until - seekingAt) / sixth + 1e-9)));
}

export function newHiderRound(): HiderRound {
  return {
    status: "in",
    at: null,
    charges: DISGUISE.startCharges,
    cap: DISGUISE.cap,
    nextChargeAt: null,
    disguise: null,
    changingUntil: 0,
    cheesePts: 0,
    caughtWithCheese: false,
  };
}

/**
 * Starts a round: rotation picks the seeker among connected players, the other connected
 * players hide, players in grace sit out. Mutates state. Returns refunds from reservations.
 */
export function startRound(state: RoomState, now: number, seed: number): { refunds: Record<string, number> } | null {
  if (!canStart(state)) return null;
  levelBotTurns(state);
  const seeker = chooseSeeker(state);
  if (!seeker) return null;
  const hiders = state.players.filter((p) => p.connected && p.id !== seeker.id).sort((a, b) => a.joinSeq - b.joinSeq);
  const spectators = state.players.filter((p) => !p.connected).map((p) => p.id);
  seeker.seekerTurns++;
  state.roundCounter++;
  const round: RoundState = {
    id: state.roundCounter,
    seed,
    seekerId: seeker.id,
    hiders: Object.fromEntries(hiders.map((h) => [h.id, newHiderRound()])),
    hiderOrder: hiders.map((h) => h.id),
    spectators,
    startedAt: now,
    seekingAt: now + ROUND.hidingMs,
    seekingMs: seekingMsFor(hiders.length + 1),
    cheeseSpots: [],
    deliveries: [],
    catches: [],
    items: { mousetrap: 0, popper: 0, used: { mousetrap: 0, popper: 0 }, spent: 0 },
  };
  state.round = round;
  state.phase = "hiding";
  state.phaseEndsAt = round.seekingAt;
  state.results = null;
  const refunds = state.economy ? settleReservations(state) : {};
  return { refunds };
}

/** Stages and returns per-player round points for an outcome (design D17). */
export function roundPoints(state: RoomState, outcome: Outcome, now: number): Record<string, number> {
  const r = state.round;
  const pts: Record<string, number> = {};
  if (!r || outcome === "cold" || outcome === "none") return pts;
  const end = Math.min(now, r.seekingAt + r.seekingMs);
  for (const id of r.hiderOrder) {
    const h = r.hiders[id]!;
    if (h.status === "forfeited") continue;
    if (outcome === "abandoned") {
      if (h.status === "in") pts[id] = survivalPoints(r.seekingAt, r.seekingMs, end) + h.cheesePts;
      continue;
    }
    if (h.status === "caught") pts[id] = survivalPoints(r.seekingAt, r.seekingMs, h.at ?? end) + h.cheesePts;
    else pts[id] = SCORE.survivalSixths + SCORE.survivalBonus + h.cheesePts; // survived (timeout or cheese victory)
  }
  if (outcome !== "abandoned") {
    const caught = r.catches.length;
    const carriers = r.catches.filter((c) => c.carrier).length;
    const allCaught = outcome === "seeker" && r.hiderOrder.every((id) => r.hiders[id]!.status === "caught");
    pts[r.seekerId] = caught * SCORE.perCatch + carriers * SCORE.carrierCatch + (allCaught ? SCORE.allCaughtBonus : 0);
  }
  return pts;
}

/** Ends the round: stage → credit → participation coins → leaders → results (design D18). */
export function endRound(state: RoomState, outcome: Outcome, now: number): void {
  const r = state.round;
  if (!r) return;
  const pts = roundPoints(state, outcome, now);
  for (const [id, p] of Object.entries(pts)) {
    const pl = state.players.find((x) => x.id === id);
    if (pl && p > 0) {
      if (state.economy) creditPoints(pl, p);
      else pl.score += p;
    }
  }
  let coins = 0;
  if (state.economy && outcome !== "cold") {
    coins = ECONOMY.participationCoins;
    const participants = new Set([r.seekerId, ...r.hiderOrder.filter((id) => r.hiders[id]!.status !== "forfeited")]);
    for (const p of state.players) if (participants.has(p.id)) addCoins(p, coins);
  }
  if (state.economy) fixLeaders(state);
  const entries: ResultEntry[] = [];
  const nameOf = (id: string) => state.players.find((p) => p.id === id)?.name ?? "?";
  const seekSec = (t: number | null) => (t === null ? null : Math.max(0, Math.round((t - r.seekingAt) / 100) / 10));
  // Measured times in ms for awards (redesign-game-ui D18), clamped at 0: a cold abort during
  // hiding has seekingAt in the future.
  const seekEnd = Math.min(now, r.seekingAt + r.seekingMs);
  const elapsedMs = Math.max(0, seekEnd - r.seekingAt);
  entries.push({ id: r.seekerId, name: nameOf(r.seekerId), role: "seeker", points: pts[r.seekerId] ?? 0, cheese: 0 });
  for (const id of r.hiderOrder) {
    const h = r.hiders[id]!;
    entries.push({
      id,
      name: nameOf(id),
      role: "hider",
      status: h.status,
      at: seekSec(h.at),
      points: pts[id] ?? 0,
      cheese: r.deliveries.filter((d) => d.courier === id).length,
      ...(h.status === "caught" && h.at !== null ? { ghostMs: Math.max(0, seekEnd - h.at) } : {}),
    });
  }
  for (const id of r.spectators) {
    if (state.players.some((p) => p.id === id)) entries.push({ id, name: nameOf(id), role: "spectator", points: 0, cheese: 0 });
  }
  state.results = {
    roundId: r.id,
    outcome,
    endedAt: now,
    seekingMs: r.seekingMs,
    delivered: r.deliveries.length,
    entries,
    coins,
    elapsedMs,
    ...(r.tier ? { tier: r.tier } : {}),
  };
  state.round = null;
  state.phaseEndsAt = null;
  state.phase = state.players.length ? "results" : "lobby";
}

/** Checks end conditions of an active round and ends it if one is met. Returns the outcome. */
export function checkEnd(state: RoomState, now: number): Outcome | null {
  const r = state.round;
  if (!r || (state.phase !== "hiding" && state.phase !== "seeking")) return null;
  if (r.deliveries.length >= CHEESE.pieces) {
    endRound(state, "cheese", now);
    return "cheese";
  }
  if (hidersInPlay(state).length === 0) {
    const outcome: Outcome = r.catches.length > 0 ? "seeker" : "none";
    endRound(state, outcome, now);
    return outcome;
  }
  return null;
}

/** Records cheese rewards for a delivery: courier +3, every other hider in play +1. */
export function stageDelivery(r: RoundState, courier: string): void {
  for (const id of r.hiderOrder) {
    const h = r.hiders[id]!;
    if (id === courier) h.cheesePts += SCORE.cheeseCourier;
    else if (h.status === "in") h.cheesePts += SCORE.cheeseTeam;
  }
}

/**
 * Records a delivery once per piece id (also across restarts): stages the cheese points and
 * gives the courier one disguise charge. Returns false for a repeated piece id.
 */
export function recordDelivery(r: RoundState, piece: string, courier: string, at: number): boolean {
  if (r.deliveries.some((d) => d.piece === piece)) return false;
  r.deliveries.push({ piece, courier, at });
  stageDelivery(r, courier);
  const h = r.hiders[courier];
  if (h) addCharge(h);
  return true;
}

/** A catch counts as a cheese recovery if the hider carries a piece or dropped one less than 1 s ago. */
export function isCarrierCatch(carrying: boolean, lastDropAt: number | undefined, now: number): boolean {
  return carrying || (lastDropAt !== undefined && now - lastDropAt < CHEESE.dropDenyMs);
}
