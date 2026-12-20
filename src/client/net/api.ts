// Room API: POST create and lookup (game-hosting).
import { CLIENT_FEATURES } from "./client-features";
export interface LookupResult {
  exists: boolean;
  phase: string | null;
  playerCount: number;
  takenColors: number[];
  /** Compiled level of the room (art preloads from the join form). */
  level?: string | null;
}

export interface SoloRequest {
  role: "seeker" | "mouse" | "turns";
  bots: number;
  difficulty?: "easy" | "normal" | "hard";
}

/**
 * `level` (solo rooms only): a public map id or "random" (add-map-choice D2); the server plays the
 * default house for a map it does not offer. The body carries this client's map features.
 */
export async function createRoom(solo?: SoloRequest, level?: string | null): Promise<{ code: string; hostTicket: string } | { error: "rate_limited" | "network" | "generic" | "bots_unavailable" | "client_update" }> {
  try {
    const body = { solo, ...(level ? { level } : {}), features: [...CLIENT_FEATURES] };
    const res = solo ? await fetch("/api/rooms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) : await fetch("/api/rooms", { method: "POST" });
    if (res.status === 429) return { error: "rate_limited" };
    if (res.status === 409) return { error: "client_update" };
    if (res.status === 403 || res.status === 503) return { error: "bots_unavailable" };
    if (!res.ok) return { error: "generic" };
    return (await res.json()) as { code: string; hostTicket: string };
  } catch {
    return { error: "network" };
  }
}

export async function lookupRoom(code: string): Promise<LookupResult | null> {
  try {
    const res = await fetch("/api/rooms/lookup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
    if (!res.ok) return null;
    return (await res.json()) as LookupResult;
  } catch {
    return null;
  }
}

/** Server features (bots behind BOTS_ENABLED and a matching level stamp; `botMaps`: the maps bots can play). */
export async function features(): Promise<{ bots: boolean; botMaps?: string[]; build?: string }> {
  try {
    const res = await fetch("/api/features", { cache: "no-store" });
    if (!res.ok) return { bots: false };
    return (await res.json()) as { bots: boolean; botMaps?: string[]; build?: string };
  } catch {
    return { bots: false };
  }
}
