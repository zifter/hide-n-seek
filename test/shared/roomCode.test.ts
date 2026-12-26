import { describe, expect, it } from "vitest";
import { ROOM } from "../../src/shared/constants";
import { deepLinkLetters, generateRoomCode, normalizeRoomCode, pastedRoomCode } from "../../src/shared/roomCode";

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
    expect(deepLinkLetters("/abcd")).toBe("abcd");
    expect(deepLinkLetters("/wp-admin")).toBeNull();
  });

  it("opens a link with the end of a sentence behind it, and nothing else that is no code", () => {
    for (const end of [".", "/", "/.", ",", ")", "!", "...", "%C2%BB", "%20", "%E2%80%A6", "%3E", "%E2%80%8B"]) expect(deepLinkLetters(`/HMLT${end}`), end).toBe("HMLT");
    for (const path of ["/", "/HML.", "/HMLTX", "/HMLT.x", "/HMLT/x", "/.HMLT", "//HMLT", "/HM.LT", "/HMLT1", "/%E0%A4%A"]) expect(deepLinkLetters(path), path).toBeNull();
    expect([pastedRoomCode("hmlt."), pastedRoomCode("HMLO."), pastedRoomCode("HMLTX")]).toEqual(["HMLT", null, null]);
    // What the server takes as a code is as strict as before.
    expect(normalizeRoomCode("HMLT.")).toBeNull();
  });
});
