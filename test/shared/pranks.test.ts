// What ghosts can prank, in every variant of the house (OpenSpec ghost-pranks).
import { describe, expect, it } from "vitest";
import { DISGUISE, PRANK } from "../../src/shared/constants";
import { propSources } from "../../src/shared/disguise";
import { roomAt } from "../../src/shared/lights";
import { FLAT } from "../../src/shared/maps/flat";
import { houseNamed } from "../../src/shared/maps/house";
import { HOUSE_VARIANTS } from "../../src/shared/maps/house-variants";
import { parseClientMsg } from "../../src/shared/protocol";
import { freeTargets, inReach, isPranked, lampsId, prankTargets } from "../../src/shared/pranks";
import { pranksOn } from "../../src/shared/pranks-switch";
import { insideForGhost } from "../../src/shared/physics";

const maps = HOUSE_VARIANTS.map((v) => houseNamed(`house:${v.id}`));

describe("prank targets", () => {
  it("every open room of every variant has an object and its lamps, and a ghost can get near all of them", () => {
    for (const map of maps) {
      const targets = prankTargets(map);
      expect(new Set(targets.map((t) => t.id)).size).toBe(targets.length);
      for (const r of map.rooms) {
        expect(targets.some((t) => t.kind === "prop" && roomAt(map, t.at[0]!) === r.id), `${map.id} ${r.id}`).toBe(true);
        expect(targets.filter((t) => t.id === lampsId(r.id))).toHaveLength(1);
      }
      for (const t of targets) for (const at of t.at) expect(inReach([t], insideForGhost(at, map)), `${map.id} ${t.id}`).toHaveLength(1);
    }
  });

  it("the flat has no evening and so no lamps", () => {
    expect(prankTargets(FLAT).every((t) => t.kind === "prop")).toBe(true);
    expect(prankTargets(FLAT)).toHaveLength(propSources(FLAT).size);
  });

  it("lamps by day, dark rooms and what still moves are left out", () => {
    const map = maps[0]!;
    const all = prankTargets(map);
    expect(freeTargets(map, null, [], 0).every((t) => t.kind === "prop")).toBe(true);
    expect(freeTargets(map, [], [], 0)).toEqual(all);
    expect(freeTargets(map, [{ room: "living" }], [], 0)).toEqual(all.filter((t) => t.id !== "lamps:living"));
    const o = { id: all[0]!.id, how: "wobble" as const, at: 1000 };
    expect(freeTargets(map, [], [o], 1000 + DISGUISE.wobbleMs - 1)).toEqual(all.slice(1));
    expect(freeTargets(map, [], [o], 1000 + DISGUISE.wobbleMs)).toEqual(all);
    expect(isPranked({ ...o, how: "fall" }, 1000 + PRANK.lieMs)).toBe(true);
    expect(isPranked({ ...o, how: "fall" }, 1000 + PRANK.lieMs + PRANK.riseMs)).toBe(false);
  });

  it("reaches 2 m in every direction", () => {
    const t = { id: "a", kind: "prop" as const, at: [[1, 1, 1] as const].map((p) => [...p] as [number, number, number]) };
    expect(inReach([t], [1, 1 + PRANK.range, 1])).toEqual([t]);
    expect(inReach([t], [1, 1.01 + PRANK.range, 1])).toEqual([]);
  });

  it("the message has nothing in it, and a development server can switch pranks", () => {
    expect(parseClientMsg('{"t":"prank","id":"mug-1"}')).toEqual({ t: "prank" });
    expect([pranksOn(true, ""), pranksOn(false, ""), pranksOn(false, "on"), pranksOn(true, "off")]).toEqual([true, false, true, false]);
  });
});
