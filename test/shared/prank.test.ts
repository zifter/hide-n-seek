import { describe, expect, it } from "vitest";
import { PRANK } from "../../src/shared/constants";
import { HOUSE, type Vec3 } from "../../src/shared/map";
import { activeObjects, prankCandidates, tryPrank } from "../../src/shared/prank";
import { mulberry32 } from "../../src/shared/rng";
import { newVolatile } from "../../src/shared/volatile";

// Pantry shelf: jar1 (-9.6, 0.93, 2), jar2 (-9.6, 0.43, 4), book2 (-9.6, 0.43, 0)
const nearPantryShelf: Vec3 = [-9.0, 0.9, 2.2];

describe("ghost pranks", () => {
  it("candidates are interactive objects within 2 m", () => {
    const c = prankCandidates(HOUSE, newVolatile(), "g", nearPantryShelf, 0).map((x) => x.id);
    expect(c).toContain("jar1");
    expect(c).not.toContain("mug1");
    expect(prankCandidates(HOUSE, newVolatile(), "g", [0, 6, 14], 0)).toEqual([]);
  });

  it("the target is random among objects in range (seeded)", () => {
    const pos: Vec3 = [-9.4, 0.7, 1.0];
    const cands = prankCandidates(HOUSE, newVolatile(), "g", pos, 0).map((c) => c.id);
    expect(cands.length).toBeGreaterThanOrEqual(2);
    const seen = new Set<string>();
    const rng = mulberry32(42);
    for (let i = 0; i < 50; i++) {
      const vol = newVolatile();
      const r = tryPrank(HOUSE, vol, "g", pos, 0, rng);
      if (r.ok) seen.add(r.prank.id);
    }
    expect(seen.size).toBe(cands.length);
  });

  it("prank spam: a second prank 4 s later is rejected with the remaining cooldown", () => {
    const vol = newVolatile();
    expect(tryPrank(HOUSE, vol, "g", nearPantryShelf, 0, Math.random).ok).toBe(true);
    expect(tryPrank(HOUSE, vol, "g", nearPantryShelf, 4_000, Math.random)).toEqual({ ok: false, error: "cooldown", retryAt: PRANK.ghostCooldownMs });
  });

  it("8 ghosts in one second: one accepted, the rest hit the room cooldown and keep their own cooldown unused", () => {
    const vol = newVolatile();
    const results = Array.from({ length: 8 }, (_, i) => tryPrank(HOUSE, vol, `g${i}`, nearPantryShelf, i * 100, Math.random));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.slice(1).every((r) => !r.ok && r.error === "room_cooldown")).toBe(true);
    expect(Object.keys(vol.ghostCooldown)).toEqual(["g0"]);
    expect(tryPrank(HOUSE, vol, "g1", nearPantryShelf, 3_000, Math.random).ok).toBe(true);
  });

  it("an object mid-animation is locked; a fallen prop stands up after 20 s", () => {
    const vol = newVolatile();
    const pos: Vec3 = [-9.6, 0.43, 4.5]; // only jar2 in range... and the pantry door? check
    const only = prankCandidates(HOUSE, vol, "g", pos, 0).map((c) => c.id);
    expect(only).toEqual(["jar2"]);
    const first = tryPrank(HOUSE, vol, "g1", pos, 0, Math.random);
    expect(first).toMatchObject({ ok: true, prank: { id: "jar2", anim: "wobble" } });
    expect(tryPrank(HOUSE, vol, "g2", pos, 3_000, Math.random)).toMatchObject({ ok: true, prank: { anim: "fall" } });
    expect(prankCandidates(HOUSE, vol, "g", pos, 3_500)).toEqual([]); // fallen
    expect(activeObjects(vol, 10_000)).toEqual([{ id: "jar2", anim: "fall", startAt: 3_000 }]); // reconnect sees it lying
    expect(prankCandidates(HOUSE, vol, "g", pos, 3_000 + PRANK.propFallMs + PRANK.fallenResetMs).map((c) => c.id)).toEqual(["jar2"]);
  });

  it("disguised hiders are never targets (only map objects and traps are)", () => {
    const c = prankCandidates(HOUSE, newVolatile(), "g", nearPantryShelf, 0);
    expect(c.every((x) => ["prop", "door", "lamp", "trap"].includes(x.kind))).toBe(true);
  });

  it("a ghost disarms at most one trap per round", () => {
    const vol = newVolatile();
    const traps = [{ id: "t1", pos: [0, 0, 12] as Vec3, placedAt: 0 }];
    const r = tryPrank(HOUSE, vol, "g", [0, 0.5, 12.5], 0, () => 0, traps);
    expect(r).toMatchObject({ ok: true, prank: { kind: "trap", id: "t1" } });
    const traps2 = [{ id: "t2", pos: [0, 0, 12] as Vec3, placedAt: 0 }];
    expect(prankCandidates(HOUSE, vol, "g", [0, 0.5, 12.5], 20_000, traps2).map((c) => c.id)).not.toContain("t2");
    expect(prankCandidates(HOUSE, vol, "other", [0, 0.5, 12.5], 20_000, traps2).map((c) => c.id)).toContain("t2");
  });
});
