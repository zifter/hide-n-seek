import { describe, expect, it } from "vitest";
import { parseClientMsg } from "../../src/shared/protocol";

const p = (o: unknown) => parseClientMsg(JSON.stringify(o));

describe("protocol v1 guards", () => {
  it("accepts well-formed messages", () => {
    expect(p({ v: 1, t: "join", name: "Masha", color: 2 })).toEqual({ ok: true, msg: { v: 1, t: "join", name: "Masha", color: 2 } });
    expect(p({ v: 1, t: "join", name: "M", color: 2, ticket: "abc" }).ok).toBe(true);
    expect(p({ v: 1, t: "rejoin", token: "tok" }).ok).toBe(true);
    expect(p({ v: 1, t: "move", p: [1, 2, 3], yaw: 0.1, pitch: 0, posture: 1 })).toMatchObject({ ok: true });
    expect(p({ v: 1, t: "move", p: [1, 2, 3], yaw: 0.1, pitch: 0, posture: 0, resync: true })).toMatchObject({ ok: true, msg: { resync: true } });
    for (const t of ["start", "nextRound", "toLobby", "disguise", "undisguise", "prank", "takeCancel", "takeCommit", "dropCheese"]) {
      expect(p({ v: 1, t }).ok, t).toBe(true);
    }
    expect(p({ v: 1, t: "swingStart", yaw: 1 }).ok).toBe(true);
    expect(p({ v: 1, t: "takeStart", piece: "cheese1" }).ok).toBe(true);
    expect(p({ v: 1, t: "buy", item: "mousetrap" }).ok).toBe(true);
    expect(p({ v: 1, t: "useItem", item: "popper", yaw: 0, pitch: 0 }).ok).toBe(true);
  });

  it("rejects wrong versions", () => {
    expect(p({ v: 2, t: "start" })).toEqual({ ok: false, error: "version" });
    expect(p({ t: "start" })).toEqual({ ok: false, error: "version" });
  });

  it("rejects malformed messages", () => {
    const bad = [
      "not json",
      "[1,2]",
      "null",
      JSON.stringify({ v: 1, t: "nope" }),
      JSON.stringify({ v: 1, t: "join", name: 5, color: 1 }),
      JSON.stringify({ v: 1, t: "join", name: "x" }),
      JSON.stringify({ v: 1, t: "rejoin", token: "" }),
      JSON.stringify({ v: 1, t: "move", p: [1, 2], yaw: 0, pitch: 0, posture: 0 }),
      JSON.stringify({ v: 1, t: "move", p: [1, 2, null], yaw: 0, pitch: 0, posture: 0 }),
      JSON.stringify({ v: 1, t: "move", p: [1, 2, 3], yaw: "x", pitch: 0, posture: 0 }),
      JSON.stringify({ v: 1, t: "move", p: [1, 2, 3], yaw: 0, pitch: 0, posture: 7 }),
      JSON.stringify({ v: 1, t: "swingStart" }),
      JSON.stringify({ v: 1, t: "takeStart", piece: 3 }),
      JSON.stringify({ v: 1, t: "buy", item: "rocket" }),
      "x".repeat(10_000),
    ];
    for (const raw of bad) expect(parseClientMsg(raw).ok, raw.slice(0, 40)).toBe(false);
    expect(parseClientMsg(new ArrayBuffer(4)).ok).toBe(false);
  });

  it("drops unknown extra fields", () => {
    const r = p({ v: 1, t: "start", evil: true });
    expect(r).toEqual({ ok: true, msg: { v: 1, t: "start" } });
  });
});
