// Room API: POST create and lookup (game-hosting).
export interface LookupResult {
  exists: boolean;
  phase: string | null;
  playerCount: number;
  takenColors: number[];
}

export async function createRoom(): Promise<{ code: string; hostTicket: string } | { error: "rate_limited" | "network" | "generic" }> {
  try {
    const res = await fetch("/api/rooms", { method: "POST" });
    if (res.status === 429) return { error: "rate_limited" };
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
