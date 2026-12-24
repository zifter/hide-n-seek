// The room API (spec game-hosting): create and look up rooms.
import type { RoomChoice, SoloSettings } from "../../shared/protocol";

export interface LookupResult {
  exists: boolean;
  phase: string | null;
  playerCount: number;
  takenColors: number[];
}

export type ApiError = "rate_limited" | "network" | "bots_unavailable" | "generic";

/** `choice`: the settings the host's device remembers for a room with friends. */
export async function createRoom(solo?: SoloSettings, choice: RoomChoice = {}): Promise<{ code: string; hostTicket: string } | { error: ApiError }> {
  try {
    const res = await fetch("/api/rooms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(solo ? { solo } : choice) });
    if (res.status === 429) return { error: "rate_limited" };
    if (res.status === 403) return { error: "bots_unavailable" };
    if (!res.ok) return { error: "generic" };
    return (await res.json()) as { code: string; hostTicket: string };
  } catch {
    return { error: "network" };
  }
}

export async function lookupRoom(code: string): Promise<LookupResult | null> {
  try {
    const res = await fetch("/api/rooms/lookup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
    return res.ok ? ((await res.json()) as LookupResult) : null;
  } catch {
    return null;
  }
}
