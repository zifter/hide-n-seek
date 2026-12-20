import { describe, expect, it } from "vitest";
import { parseClientMsg } from "../../src/shared/protocol";
import { PROTOCOL_VERSION } from "../../src/shared/constants";

const p = (o: unknown) => parseClientMsg(JSON.stringify(o));

describe("protocol v1 guards", () => {
  it("accepts well-formed messages", () => {
    expect(p({ v: 2, t: "join", name: "Masha", color: 2 })).toEqual({ ok: true, msg: { v: 2, t: "join", name: "Masha", color: 2 } });
    expect(p({ v: 2, t: "join", name: "M", color: 2, ticket: "abc" }).ok).toBe(true);
    expect(p({ v: 2, t: "rejoin", token: "tok" }).ok).toBe(true);
    expect(p({ v: 2, t: "move", p: [1, 2, 3], yaw: 0.1, pitch: 0, posture: 2 })).toMatchObject({ ok: true, msg: { posture: 2 } });
    // 1 was "crouching" in protocol v1 (before remove-crouch): v2 never carries it.
    expect(p({ v: 2, t: "move", p: [1, 2, 3], yaw: 0.1, pitch: 0, posture: 1 })).toEqual({ ok: false, error: "malformed" });
    expect(p({ v: 2, t: "move", p: [1, 2, 3], yaw: 0.1, pitch: 0, posture: 0, resync: true })).toMatchObject({ ok: true, msg: { resync: true } });
    // The answer to a belt correction carries its id (add-halt-s-tier D6); only non-negative integers.
    expect(p({ v: 2, t: "move", p: [1, 2, 3], yaw: 0, pitch: 0, posture: 0, resync: true, ack: 7 })).toMatchObject({ ok: true, msg: { resync: true, ack: 7 } });
    for (const ack of [-1, 1.5, "7", null]) expect((p({ v: 2, t: "move", p: [1, 2, 3], yaw: 0, pitch: 0, posture: 0, resync: true, ack }) as { msg?: { ack?: unknown } }).msg?.ack).toBeUndefined();
    for (const t of ["start", "nextRound", "toLobby", "disguise", "undisguise", "prank", "takeCancel", "takeCommit", "dropCheese"]) {
      expect(p({ v: 2, t }).ok, t).toBe(true);
    }
    expect(p({ v: 2, t: "swingStart", yaw: 1 }).ok).toBe(true);
    expect(p({ v: 2, t: "takeStart", piece: "cheese1" }).ok).toBe(true);
    expect(p({ v: 2, t: "buy", item: "mousetrap" }).ok).toBe(true);
    expect(p({ v: 2, t: "useItem", item: "popper", yaw: 0, pitch: 0 }).ok).toBe(true);
  });

  it("rejects wrong versions", () => {
    expect(p({ v: 1, t: "start" })).toEqual({ ok: false, error: "version" });
    // A v1 client (crouch physics) is turned away on every message, including moves on an open socket.
    expect(p({ v: 1, t: "move", p: [-5, 0, -5.5], yaw: 0, pitch: 0, posture: 1 })).toEqual({ ok: false, error: "version" });
    expect(PROTOCOL_VERSION).toBe(2);
    expect(p({ t: "start" })).toEqual({ ok: false, error: "version" });
  });

  it("rejects malformed messages", () => {
    const bad = [
      "not json",
      "[1,2]",
      "null",
      JSON.stringify({ v: 2, t: "nope" }),
      JSON.stringify({ v: 2, t: "join", name: 5, color: 1 }),
      JSON.stringify({ v: 2, t: "join", name: "x" }),
      JSON.stringify({ v: 2, t: "rejoin", token: "" }),
      JSON.stringify({ v: 2, t: "move", p: [1, 2], yaw: 0, pitch: 0, posture: 0 }),
      JSON.stringify({ v: 2, t: "move", p: [1, 2, null], yaw: 0, pitch: 0, posture: 0 }),
      JSON.stringify({ v: 2, t: "move", p: [1, 2, 3], yaw: "x", pitch: 0, posture: 0 }),
      JSON.stringify({ v: 2, t: "move", p: [1, 2, 3], yaw: 0, pitch: 0, posture: 7 }),
      JSON.stringify({ v: 2, t: "swingStart" }),
      JSON.stringify({ v: 2, t: "takeStart", piece: 3 }),
      JSON.stringify({ v: 2, t: "buy", item: "rocket" }),
      "x".repeat(10_000),
    ];
    for (const raw of bad) expect(parseClientMsg(raw).ok, raw.slice(0, 40)).toBe(false);
    expect(parseClientMsg(new ArrayBuffer(4)).ok).toBe(false);
  });

  it("drops unknown extra fields", () => {
    const r = p({ v: 2, t: "start", evil: true });
    expect(r).toEqual({ ok: true, msg: { v: 2, t: "start" } });
  });
});

describe("bounded inputs (regression: unbounded yaw froze peers)", () => {
  it("rejects huge numbers and normalizes angles", () => {
    expect(p({ v: 2, t: "move", p: [1, 0, 1], yaw: 1e300, pitch: 0, posture: 0 }).ok).toBe(false);
    expect(p({ v: 2, t: "move", p: [1e6, 0, 1], yaw: 0, pitch: 0, posture: 0 }).ok).toBe(false);
    expect(p({ v: 2, t: "swingStart", yaw: -5e5 }).ok).toBe(false);
    const r = p({ v: 2, t: "move", p: [1, 0, 1], yaw: 100, pitch: 9, posture: 0 });
    if (!r.ok || r.msg.t !== "move") throw new Error();
    expect(Math.abs(r.msg.yaw)).toBeLessThanOrEqual(Math.PI);
    expect(r.msg.pitch).toBeCloseTo(Math.PI / 2);
    const s = p({ v: 2, t: "swingStart", yaw: 7 });
    if (!s.ok || s.msg.t !== "swingStart") throw new Error();
    expect(s.msg.yaw).toBeCloseTo(7 - 2 * Math.PI);
  });
});

describe("build ids on join and rejoin (build-version-refresh)", () => {
  const p = (o: object) => parseClientMsg(JSON.stringify(o));
  it("keeps a build string, drops a malformed one", () => {
    expect(p({ v: 2, t: "join", name: "A", color: 1, build: "abc1234" })).toEqual({ ok: true, msg: { v: 2, t: "join", name: "A", color: 1, build: "abc1234" } });
    expect(p({ v: 2, t: "rejoin", token: "tok", build: "abc1234" })).toEqual({ ok: true, msg: { v: 2, t: "rejoin", token: "tok", build: "abc1234" } });
    expect(p({ v: 2, t: "join", name: "A", color: 1 })).toEqual({ ok: true, msg: { v: 2, t: "join", name: "A", color: 1 } });
    expect(p({ v: 2, t: "join", name: "A", color: 1, build: 7 })).toEqual({ ok: false, error: "malformed" });
    expect(p({ v: 2, t: "rejoin", token: "tok", build: "x".repeat(41) })).toEqual({ ok: false, error: "malformed" });
  });
});

describe("map choice messages (add-map-choice 2.1, 2.3)", () => {
  const p = (o: object) => parseClientMsg(JSON.stringify(o));
  it("parses setLevel and refuses an empty or oversized id", () => {
    expect(p({ v: 2, t: "setLevel", level: "random" })).toEqual({ ok: true, msg: { v: 2, t: "setLevel", level: "random" } });
    expect(p({ v: 2, t: "setLevel", level: "" }).ok).toBe(false);
    expect(p({ v: 2, t: "setLevel", level: "x".repeat(33) }).ok).toBe(false);
    expect(p({ v: 2, t: "setLevel" }).ok).toBe(false);
  });
  it("join and rejoin carry optional client features: at most 16 names of 1-32 characters", () => {
    expect(p({ v: 2, t: "join", name: "A", color: 0, features: ["lift"] })).toEqual({ ok: true, msg: { v: 2, t: "join", name: "A", color: 0, features: ["lift"] } });
    expect(p({ v: 2, t: "rejoin", token: "t", features: [] })).toEqual({ ok: true, msg: { v: 2, t: "rejoin", token: "t", features: [] } });
    expect(p({ v: 2, t: "join", name: "A", color: 0 })).toEqual({ ok: true, msg: { v: 2, t: "join", name: "A", color: 0 } });
    for (const bad of ["lift", [""], ["x".repeat(33)], [1], Array(17).fill("a")]) {
      expect(p({ v: 2, t: "join", name: "A", color: 0, features: bad }).ok).toBe(false);
      expect(p({ v: 2, t: "rejoin", token: "t", features: bad }).ok).toBe(false);
    }
  });
});
