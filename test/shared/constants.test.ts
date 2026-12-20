import { describe, expect, it } from "vitest";
import { BODY, CHEESE, DISGUISE, ECONOMY, NET, PRANK, PROP_SIZE, ROOM, ROUND, SCORE, seekingMsFor } from "../../src/shared/constants";

describe("constants match the specs", () => {
  it("rooms and rounds", () => {
    expect(ROUND.hidingMs).toBe(30_000);
    expect(ROOM.graceMs).toBe(30_000);
    expect(ROOM.hostTicketMs).toBe(120_000);
    expect(ROOM.emptyRoomExpiryMs).toBe(600_000);
    expect(ROUND.checkpointMs).toBe(5_000);
    expect([ROOM.minPlayersToStart, ROOM.recommendedPlayers, ROOM.maxPlayers]).toEqual([2, 4, 10]);
    expect(ROOM.codeAlphabet).toHaveLength(24);
  });

  it("seeking length table (design D19)", () => {
    expect([2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => seekingMsFor(n) / 1000)).toEqual([120, 120, 120, 120, 150, 150, 150, 200, 200]);
  });

  it("scores (provisional)", () => {
    expect(SCORE).toMatchObject({ survivalSixths: 6, survivalBonus: 2, perCatch: 3, allCaughtBonus: 2, carrierCatch: 1, cheeseCourier: 3, cheeseTeam: 1 });
  });

  it("net", () => {
    expect(NET).toMatchObject({ reach: 1.8, halfAngleDeg: 45, heightMin: -0.2, heightMax: 1.0, windUpMs: 150, swingMs: 250, missCooldownMs: 1000, reachTolerance: 0.3, angleToleranceDeg: 10 });
  });

  it("disguise, pranks, cheese", () => {
    expect(DISGUISE).toMatchObject({ startCharges: 1, cap: 1, capWithSpare: 2, rechargeMs: 60_000, maxMs: 45_000, speedFactor: 0.4, pickRange: 3 });
    expect(PRANK).toMatchObject({ range: 2, ghostCooldownMs: 10_000, roomCooldownMs: 3_000, fallenResetMs: 20_000 });
    expect(CHEESE).toMatchObject({ pieces: 3, spots: 8, pickupRange: 0.7, holdMs: 1000, takeExpiryMs: 1500, stillness: 0.2, carrySpeedFactor: 0.75, crumbLifeMs: 8000, returnMs: 20_000, holeZone: 0.5 });
  });

  it("economy (room-economy)", () => {
    expect(ECONOMY.walletCap).toBe(15);
    expect(ECONOMY.items.mousetrap).toMatchObject({ price: 4, limit: 2 });
    expect(ECONOMY.items.popper).toMatchObject({ price: 5, limit: 1 });
    expect(ECONOMY.items.spare).toMatchObject({ price: 3, limit: 1 });
    expect(ECONOMY).toMatchObject({ seekerRoundCap: 10, leaderSurcharge: 1.5, participationCoins: 2, trapHoldMs: 4000, trapHoleExclusion: 2, popperRange: 10, popperFlightMs: 600, popperFuseMs: 1000, popperRadius: 5, revealMs: 1000, trapDisarmsPerGhost: 1 });
  });

  it("every prop box fits inside the standing mouse capsule", () => {
    const { radius, height } = BODY.hider;
    for (const [sx, sy, sz] of Object.values(PROP_SIZE)) {
      expect(Math.hypot(sx, sz) / 2).toBeLessThanOrEqual(radius);
      expect(sy).toBeLessThanOrEqual(height);
    }
  });
});
