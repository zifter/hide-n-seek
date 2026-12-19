import { describe, expect, it } from "vitest";
import { generateRoomCode, normalizeRoomCode } from "../../src/shared/roomCode";

describe("room codes", () => {
  it("uses 4 letters without I and O", () => {
    for (let i = 0; i < 500; i++) {
      const c = generateRoomCode();
      expect(c).toMatch(/^[A-HJ-NP-Z]{4}$/);
    }
  });

  it("covers the whole alphabet", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 2000; i++) for (const ch of generateRoomCode()) seen.add(ch);
    expect(seen.size).toBe(24);
  });

  it("normalizes case and whitespace and rejects bad codes", () => {
    expect(normalizeRoomCode(" abcd ")).toBe("ABCD");
    expect(normalizeRoomCode("ABCI")).toBeNull();
    expect(normalizeRoomCode("ABO1")).toBeNull();
    expect(normalizeRoomCode("ABC")).toBeNull();
    expect(normalizeRoomCode("ABCDE")).toBeNull();
  });
});
