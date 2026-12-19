import { describe, expect, it } from "vitest";
import { Posture } from "../../src/shared/constants";
import { clipFor, makeMouse, makeSeeker } from "../../src/client/art/characters";

describe("characters (rich-house-art 1.4, D6)", () => {
  it("the mouse has idle, run, crouch and crouch-walk clips and stays under 3k triangles", () => {
    const m = makeMouse(0xe6194b);
    expect(m.clipNames.sort()).toEqual(["crouch", "crouchWalk", "idle", "run"]);
    expect(m.triangles()).toBeLessThanOrEqual(3000);
    const parts = m.root.getObjectByName("body")!.userData.parts as string[];
    expect(parts).toContain("scarf");
    expect(parts).toContain("backpack");
    // One skinned mesh plus the blob shadow: two draw calls per mouse.
    expect((m as unknown as { drawCalls(): number }).drawCalls()).toBe(2);
    for (const bone of ["pose", "head", "tail", "earL", "footFL"]) expect(m.root.getObjectByName(bone)).toBeDefined();
    expect(m.root.getObjectByName("botMarker")).toBeUndefined();
    expect(makeMouse(0x3cb44b, true).root.getObjectByName("botMarker")).toBeDefined();
  });

  it("the seeker is a cat in a nightcap with idle, walk and crouch clips, under 3k triangles", () => {
    const s = makeSeeker(0x4363d8);
    expect(s.clipNames.sort()).toEqual(["crouch", "idle", "walk"]);
    expect(s.triangles()).toBeLessThanOrEqual(3000);
    expect(s.root.getObjectByName("body")!.userData.parts as string[]).toContain("nightcap");
  });

  it("selects clips from the interpolated state", () => {
    expect(clipFor(0, Posture.standing)).toBe("idle");
    expect(clipFor(2.5, Posture.standing)).toBe("run");
    expect(clipFor(2.5, Posture.airborne)).toBe("run");
    expect(clipFor(0, Posture.crouching)).toBe("crouch");
    expect(clipFor(1.2, Posture.crouching)).toBe("crouchWalk");
    expect(clipFor(2, Posture.standing, true)).toBe("walk");
  });

  it("switches clips and advances the mixer", () => {
    const m = makeMouse(0xffe119);
    m.update(0.1, 3, Posture.standing);
    expect(m.current).toBe("run");
    m.update(0.1, 0, Posture.crouching);
    expect(m.current).toBe("crouch");
  });
});
