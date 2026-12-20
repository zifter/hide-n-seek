import { describe, expect, it } from "vitest";
import { ROOM } from "../../src/shared/constants";
import { DEEP_LINK_PATH, generateRoomCode, normalizeRoomCode } from "../../src/shared/roomCode";

describe("room codes", () => {
  it("generates 4 letters from the alphabet", () => {
    for (let i = 0; i < 200; i++) {
      const code = generateRoomCode();
      expect(code).toHaveLength(ROOM.codeLength);
      expect(normalizeRoomCode(code)).toBe(code);
    }
  });

  it("normalizes case and rejects O, I and wrong lengths", () => {
    expect(normalizeRoomCode(" abcd ")).toBe("ABCD");
    expect(normalizeRoomCode("ABCO")).toBeNull();
    expect(normalizeRoomCode("ABCI")).toBeNull();
    expect(normalizeRoomCode("ABC")).toBeNull();
  });

  it("matches deep link paths", () => {
    expect(DEEP_LINK_PATH.test("/abcd")).toBe(true);
    expect(DEEP_LINK_PATH.test("/wp-admin")).toBe(false);
  });
});
