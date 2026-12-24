import { PROTOCOL_VERSION } from "../../src/shared/constants";
import { FLAT } from "../../src/shared/maps/flat";
import type { ServerMsg, SoloSettings } from "../../src/shared/protocol";
import { RoomEngine } from "../../src/worker/engine";

export const T0 = 1_000_000;

export function newRoom(solo: SoloSettings | null = null, economy?: boolean): RoomEngine {
  let n = 0;
  const e = RoomEngine.create("ABCD", "ticket", T0, FLAT, solo);
  return new RoomEngine(e.state, FLAT, { botsEnabled: true, random: () => `tok${++n}`, economy });
}

export function join(e: RoomEngine, conn: string, name: string, color: number, now = T0, extra: { ticket?: string; token?: string } = {}): string | undefined {
  return e.join(conn, { t: "join", v: PROTOCOL_VERSION, name, color, ...extra }, now).playerId;
}

/** Messages sent to a connection (or to all) since the last drain. */
export function sent(e: RoomEngine, conn: string): ServerMsg[] {
  const out: ServerMsg[] = [];
  for (const o of e.out) if ("msg" in o && (o.to === "all" || o.to.includes(conn))) out.push(o.msg);
  return out;
}

export function drain(e: RoomEngine): void {
  e.out = [];
}

/** Everybody here presses Next on the results; the host starts from the lobby. */
export function goOn(e: RoomEngine, now: number): void {
  if (e.state.phase === "lobby") return e.message(e.state.hostId!, { t: "start" }, now);
  for (const p of e.connectedHumans()) e.message(p.id, { t: "next" }, now);
}
