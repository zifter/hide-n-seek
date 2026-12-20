import { describe, expect, it } from "vitest";
import { FLAT } from "../../src/shared/maps/flat";
import { emptyInput } from "../../src/client/input/input";
import { LocalPlayer } from "../../src/client/game/local-player";

describe("local player", () => {
  it("keeps a jump pressed on a 120 Hz frame without a fixed step", () => {
    const p = new LocalPlayer("mouse", FLAT.mouseSpawns[0]!, 0);
    p.update(1 / 120, { ...emptyInput(), jump: true }, FLAT);
    p.update(1 / 120, emptyInput(), FLAT);
    expect(p.body.onGround).toBe(false);
    expect(p.body.pos[1]).toBeGreaterThan(0);
  });

  it("does not move a frozen cat", () => {
    const p = new LocalPlayer("cat", FLAT.catSpawn.pos, 0);
    p.frozen = true;
    p.update(0.5, { ...emptyInput(), moveZ: 1, jump: true }, FLAT);
    expect(p.body.pos).toEqual(FLAT.catSpawn.pos);
  });
});
