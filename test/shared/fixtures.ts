import { newRoomState, type PlayerRec, type RoomState } from "../../src/shared/state";
import { Posture } from "../../src/shared/constants";

export function mkPlayer(id: string, joinSeq: number, extra: Partial<PlayerRec> = {}): PlayerRec {
  return {
    id,
    name: id,
    color: joinSeq - 1,
    joinSeq,
    tokenHash: `tok-${id}`,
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
    ...extra,
  };
}

/** A lobby with the given players (ids = names), all connected, first is host. */
export function mkRoom(ids: string[], now = 0, economy = true): RoomState {
  const s = newRoomState("ABCD", now, null, economy);
  ids.forEach((id, i) => s.players.push(mkPlayer(id, i + 1)));
  s.nextJoinSeq = ids.length + 1;
  s.hostId = ids[0] ?? null;
  return s;
}

/** Disconnects a player at time t (grace until t + 30 s). */
export function drop(s: RoomState, id: string, t: number): void {
  const p = s.players.find((x) => x.id === id)!;
  p.connected = false;
  p.graceUntil = t + 30_000;
  if (!s.players.some((x) => x.connected)) s.emptyExpiresAt ??= t + 600_000;
}
