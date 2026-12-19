import { describe, expect, it } from "vitest";
import { originAllowed } from "../../src/worker/origin";

const req = (origin?: string) => new Request("https://x/api/rooms", { method: "POST", headers: origin ? { Origin: origin } : {} });
const prod = { GAME_HOST: "nooks.zifter.dev" };
const dev = { GAME_HOST: "nooks.zifter.dev", DEV: "1", DEV_ORIGINS: "http://localhost:5173, http://192.168.1.20:5173,https://abc.trycloudflare.com" };

describe("origin check", () => {
  it("accepts only the game origin in production", () => {
    expect(originAllowed(req("https://nooks.zifter.dev"), prod)).toBe(true);
    expect(originAllowed(req("http://nooks.zifter.dev"), prod)).toBe(false);
    expect(originAllowed(req("https://evil.example"), prod)).toBe(false);
    expect(originAllowed(req(), prod)).toBe(false);
  });

  it("rejects development origins without DEV, even if DEV_ORIGINS is set", () => {
    expect(originAllowed(req("http://192.168.1.20:5173"), { ...dev, DEV: undefined })).toBe(false);
    expect(originAllowed(req("https://abc.trycloudflare.com"), { ...dev, DEV: undefined })).toBe(false);
  });

  it("accepts LAN and tunnel origins in development", () => {
    expect(originAllowed(req("http://192.168.1.20:5173"), dev)).toBe(true);
    expect(originAllowed(req("https://abc.trycloudflare.com"), dev)).toBe(true);
    expect(originAllowed(req("http://192.168.1.21:5173"), dev)).toBe(false);
  });

  it("follows GAME_HOST", () => {
    expect(originAllowed(req("https://hide.example.dev"), { GAME_HOST: "hide.example.dev" })).toBe(true);
    expect(originAllowed(req("https://nooks.zifter.dev"), { GAME_HOST: "hide.example.dev" })).toBe(false);
  });
});
