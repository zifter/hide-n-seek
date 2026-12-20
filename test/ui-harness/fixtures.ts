// Room fixtures for the UI harness (redesign-game-ui D15). Plain data shaped like the server's views.
import type { PlayerInfo, RoomView } from "../../src/shared/protocol";
import type { Results } from "../../src/shared/state";

export const LONG_RU = "ЩЩЩЩЩЩЩЩЩЩЩЩЩЩЩЩ";
export const LONG_EN = "WWWWWWWWWWWWWWWW";

export function players(long = false, lang: "ru" | "en" = "ru"): PlayerInfo[] {
  const p = (id: string, name: string, color: number, extra: Partial<PlayerInfo> = {}): PlayerInfo => ({ id, name, color, host: false, connected: true, score: 0, role: "none", leader: false, ...extra });
  return [
    p("me", long ? (lang === "ru" ? LONG_RU : LONG_EN) : "Саша", 0, { host: true, score: 21, leader: true }),
    p("b1", "bot", 6, { bot: "bot.name.1", score: 17 }),
    p("max", "Max", 3, { score: 12 }),
    p("am", "Александра-Мария", 8, { score: 15 }),
    p("b2", "bot", 4, { bot: "bot.name.2", score: 6 }),
    p("lel", "Лёля", 7, { connected: false }),
  ];
}

export function results(outcome: Results["outcome"] = "cheese"): Results {
  return {
    roundId: 3,
    outcome,
    endedAt: 0,
    seekingMs: 150_000,
    delivered: 3,
    coins: outcome === "cold" ? 0 : 2,
    entries: [
      { id: "max", name: "Max", role: "seeker", points: 6, cheese: 0 },
      { id: "me", name: "Саша", role: "hider", status: "in", at: null, points: 10, cheese: 2 },
      { id: "b1", name: "bot", role: "hider", status: "in", at: null, points: 8, cheese: 1 },
      { id: "am", name: "Александра-Мария", role: "hider", status: "caught", at: 72, points: 2, cheese: 0 },
      { id: "b2", name: "bot", role: "hider", status: "caught", at: 40, points: 1, cheese: 0 },
    ],
  };
}

export function room(phase: RoomView["phase"], opts: { host?: boolean; long?: boolean; lang?: "ru" | "en" } = {}): RoomView {
  const ps = players(opts.long, opts.lang);
  if (opts.host === false) {
    ps[0]!.host = false;
    ps[2]!.host = true;
  }
  return {
    code: "KRQV",
    phase,
    phaseEndsAt: null,
    roundId: 3,
    seekerId: "max",
    hidersLeft: 3,
    hidersTotal: 4,
    seekingMs: 150_000,
    delivered: 3,
    economy: true,
    players: ps,
    results: phase === "results" ? results() : null,
    ticketLive: false,
    self: { id: "me", role: "none", wallet: 9, reservations: [], shop: "hider", prices: { mousetrap: 4, popper: 5, spare: 3 }, swingReadyAt: 0, prankReadyAt: 0, heldUntil: 0 },
  };
}
