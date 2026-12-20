// Per-recipient views (design D8). Every message that carries player states is built here so the
// filtering rules of realtime-sync are written and tested once.
import { ITEM_KINDS, type ItemKind } from "./constants";
import { DEFAULT_LEVEL, tierFor } from "./level/levels";
import { carriedBy } from "./cheese";
import { settleCharges } from "./disguise";
import type { Vec3 } from "./map";
import { r2, SNAP_FLAG, type BotsView, type CheeseView, type MapChoiceView, type PlayerInfo, type RoomView, type SnapPlayer, type TrapView } from "./protocol";
import { priceFor, shopRole } from "./shop";
import { hidersInPlay, isActive, roleOf, type RoleView, type RoomState } from "./state";
import type { Volatile } from "./volatile";

/** Whether `recipient` may see the avatar of `subject` right now. */
export function canSee(state: RoomState, recipient: string, subject: string): boolean {
  if (!isActive(state.phase) || !state.round) return false;
  const r = state.round;
  const rr = roleOf(state, recipient);
  const sr = roleOf(state, subject);
  if (sr === "spectator" || sr === "none") return false; // spectators have no avatar
  if (recipient === subject) return true;
  switch (rr) {
    case "ghost":
      return true;
    case "spectator":
    case "none":
      return subject === r.seekerId;
    case "seeker":
      return state.phase === "seeking" && sr === "hider";
    case "hider":
      return sr === "seeker" || sr === "hider";
  }
}

/** Whether the recipient may see hiders at all (carriers, drops, catch positions). */
export function seesHiders(state: RoomState, recipient: string): boolean {
  const rr = roleOf(state, recipient);
  if (rr === "ghost" || rr === "hider") return true;
  return rr === "seeker" && state.phase === "seeking";
}

function snapFor(state: RoomState, vol: Volatile, recipient: string, subject: string, now: number): SnapPlayer | null {
  const ps = vol.pos[subject];
  if (!ps) return null;
  const r = state.round!;
  const h = r.hiders[subject];
  const rr = roleOf(state, recipient);
  const sr = roleOf(state, subject);
  let flags = 0;
  let prop: SnapPlayer[7] = "";
  let propYaw = 0;
  if (h?.disguise && sr === "hider") {
    prop = h.disguise.prop;
    propYaw = r2(h.disguise.yaw);
    if (rr === "hider" || rr === "ghost") flags |= SNAP_FLAG.outline;
  }
  if ((vol.heldUntil[subject] ?? 0) > now) flags |= SNAP_FLAG.held;
  if (sr === "ghost") flags |= SNAP_FLAG.ghost;
  const pl = state.players.find((p) => p.id === subject);
  if (pl && !pl.connected) flags |= SNAP_FLAG.grace;
  const carry = carriedBy(vol.pieces, subject)?.id ?? "";
  const snap: SnapPlayer = [subject, r2(ps.pos[0]), r2(ps.pos[1]), r2(ps.pos[2]), r2(ps.yaw), r2(ps.pitch), ps.posture, prop, propYaw, carry, flags];
  // Only recipients that render this disguise get here (canSee); they get its variant and flaw seed.
  if (prop && h?.disguise) snap.push(h.disguise.variant ?? "", h.disguise.flaw ?? 0);
  return snap;
}

/** Player states for a snapshot or welcome, filtered for the recipient. */
export function viewPlayers(state: RoomState, vol: Volatile, recipient: string, now: number): SnapPlayer[] {
  if (!isActive(state.phase) || !state.round) return [];
  const out: SnapPlayer[] = [];
  const r = state.round;
  for (const id of [r.seekerId, ...r.hiderOrder]) {
    if (!canSee(state, recipient, id)) continue;
    const s = snapFor(state, vol, recipient, id, now);
    if (s) out.push(s);
  }
  return out;
}

/** Cheese visible to the recipient: home pieces and the count for all; carriers and drops only for those who may see hiders. */
export function viewCheese(state: RoomState, vol: Volatile, recipient: string): CheeseView[] {
  if (state.phase !== "seeking") return [];
  const full = seesHiders(state, recipient);
  const out: CheeseView[] = [];
  for (const p of vol.pieces) {
    if (p.state === "home") out.push({ id: p.id, state: "home", pos: p.pos, carrier: null });
    else if (p.state === "delivered") out.push({ id: p.id, state: "delivered", pos: null, carrier: null });
    // Restricted spectators see only pieces at their spots and deliveries: a carried or dropped
    // piece is simply absent for them (its state would hint where hiders are or were caught).
    else if (full) out.push({ id: p.id, state: p.state, pos: p.state === "dropped" ? p.pos : null, carrier: p.carrier });
  }
  return out;
}

/** Traps are visible to everyone (room-economy). */
export function viewTraps(vol: Volatile): TrapView[] {
  return vol.traps.map((t) => ({ id: t.id, pos: t.pos }));
}

/** Role of `subject` as the recipient may know it. */
function visibleRole(state: RoomState, recipient: string, subject: string): PlayerInfo["role"] {
  const sr: RoleView = roleOf(state, subject);
  if (sr === "none" || sr === "spectator" || sr === "seeker") return sr;
  const rr = roleOf(state, recipient);
  // Caught status is public (catch messages name who was caught); it reveals no position.
  if (rr === "spectator" || rr === "none") return sr === "ghost" ? "ghost" : "hider";
  return sr;
}

/**
 * The tier a client draws (default-grandma-house D5): the round's during a round, the finished
 * round's on the results screen, and in the lobby the tier the room's current map would get with
 * the players connected now (its own table; L or LG by that map's large-round count). The lobby
 * keeps drawing the current map: another map is drawn only once a round start resolves it
 * (add-map-choice D4).
 */
export function viewTier(state: RoomState): string | undefined {
  if (state.round && isActive(state.phase)) return state.round.tier;
  if (state.phase === "results") return state.results?.tier;
  if (state.phase === "lobby" && state.level) return tierFor(state.level, Math.max(2, state.players.filter((p) => p.connected).length), state.largeRounds?.[state.level] ?? 0);
  return undefined;
}

export function roomView(state: RoomState, vol: Volatile, recipient: string, now: number, bots?: BotsView, maps?: MapChoiceView[]): RoomView {
  const r = state.round;
  const me = state.players.find((p) => p.id === recipient);
  const myRole = roleOf(state, recipient);
  const h = r?.hiders[recipient];
  if (h) settleCharges(h, now);
  const waiting = new Set(state.players.map((p) => p.bot?.reservedBy).filter((x): x is string => !!x));
  const prices = Object.fromEntries(ITEM_KINDS.map((k) => [k, priceFor(state, recipient, k)])) as Record<ItemKind, number>;
  return {
    code: state.code,
    ...(state.level ? { level: state.level } : {}),
    ...(viewTier(state) ? { tier: viewTier(state) } : {}),
    ...(state.level ? { nextLevel: state.nextLevel ?? DEFAULT_LEVEL } : {}),
    ...(maps ? { maps } : {}),
    phase: state.phase,
    phaseEndsAt: state.phaseEndsAt,
    roundId: r?.id ?? null,
    seekerId: r?.seekerId ?? null,
    hidersLeft: hidersInPlay(state).length,
    hidersTotal: r?.hiderOrder.length ?? 0,
    seekingMs: r?.seekingMs ?? null,
    delivered: r?.deliveries.length ?? 0,
    economy: state.economy,
    ticketLive: state.ticket !== null,
    results: state.results,
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      host: state.hostId === p.id,
      connected: p.connected,
      score: p.score,
      role: visibleRole(state, recipient, p.id),
      leader: state.leaders.includes(p.id),
      ...(p.bot ? { bot: p.bot.nameKey } : {}),
      ...(p.bot?.reservedBy ? { leaving: true as const } : {}),
      ...(!p.bot && waiting.has(p.id) ? { waiting: true as const } : {}),
    })),
    ...(bots ? { bots } : {}),
    self: {
      id: recipient,
      role: myRole,
      wallet: me?.wallet ?? 0,
      reservations: me?.reservations.map((x) => x.item) ?? [],
      ...(h && myRole === "hider"
        ? {
            charges: {
              charges: h.charges,
              cap: h.cap,
              nextChargeAt: h.nextChargeAt,
              disguisedSince: h.disguise?.since ?? null,
              prop: h.disguise?.prop ?? null,
            },
          }
        : {}),
      ...(r && r.seekerId === recipient ? { items: structuredClone(r.items) } : {}),
      shop: shopRole(state, recipient),
      prices,
      swingReadyAt: r && r.seekerId === recipient ? vol.swing.nextAllowedAt : 0,
      prankReadyAt: vol.ghostCooldown[recipient] ?? 0,
      heldUntil: vol.heldUntil[recipient] ?? 0,
    },
  };
}

/** Catch positions go only to recipients allowed to see hiders. */
export function catchPositionsFor(state: RoomState, recipient: string, positions: Vec3[]): Vec3[] | null {
  return seesHiders(state, recipient) || roleOf(state, recipient) === "seeker" ? positions : null;
}
