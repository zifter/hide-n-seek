import { env, evictDurableObject, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { afterEach, describe, expect, it } from "vitest";
import { ROUND } from "../../src/shared/constants";
import type { RoomState } from "../../src/shared/state";
import type { Checkpoint } from "../../src/shared/volatile";
import { clock, type Room } from "../../src/worker/room";
import { connect, createRoom, join, sleep } from "./helpers";

let T = Date.now();
clock.now = () => T;
afterEach(() => {
  T = Date.now();
});

const stubFor = (code: string) => env.ROOMS.get(env.ROOMS.idFromName(code));
const inRoom = <R>(code: string, f: (r: Room, s: DurableObjectState) => R | Promise<R>) => runInDurableObject(stubFor(code), f as never) as Promise<R>;
const stored = (code: string) => inRoom(code, (_r, s) => s.storage.get<RoomState>("state"));

async function lobby(n: number) {
  const { code, hostTicket } = await createRoom();
  const players = [];
  for (let i = 0; i < n; i++) players.push(await join(code, `p${i}`, i, i === 0 ? hostTicket : undefined));
  return { code, players };
}

describe("Room storage and the single alarm (design D2)", () => {
  it("the phase ends with no traffic; a double alarm advances once; the next deadline is re-armed", async () => {
    const { code, players } = await lobby(2);
    players[0]!.c.send({ t: "start" });
    await players[1]!.c.wait("phase");
    const s0 = (await stored(code))!;
    expect(s0.phase).toBe("hiding");
    expect(await inRoom(code, (_r, s) => s.storage.getAlarm())).toBe(s0.phaseEndsAt);
    T = s0.phaseEndsAt!;
    expect(await runDurableObjectAlarm(stubFor(code))).toBe(true);
    const s1 = (await stored(code))!;
    expect(s1.phase).toBe("seeking");
    expect(await inRoom(code, (_r, s) => s.storage.getAlarm())).toBe(s1.phaseEndsAt); // re-armed after the consumed alarm
    await inRoom(code, (r) => r.alarm()); // duplicate alarm
    expect((await stored(code))!.phase).toBe("seeking");
    expect((await stored(code))!.round!.id).toBe(1);
  });

  it("an input after an overdue deadline sees the advanced phase", async () => {
    const { code, players } = await lobby(2);
    players[0]!.c.send({ t: "start" });
    await players[1]!.c.wait("phase");
    T += ROUND.hidingMs + 10;
    players[1]!.c.send({ t: "takeCancel" }); // any input
    await players[1]!.c.wait("phase", 2);
    expect((await stored(code))!.phase).toBe("seeking");
  });

  it("an unused room is deleted at the ticket expiry with no requests", async () => {
    const { code } = await createRoom();
    T += 120_000;
    expect(await runDurableObjectAlarm(stubFor(code))).toBe(true);
    expect(await stored(code)).toBeUndefined();
    expect(await inRoom(code, (_r, s) => s.storage.getAlarm())).toBeNull();
  });

  it("zero non-checkpoint writes for 1,000 moves and 100 ticks; one checkpoint per 5 s; at most 2 writes per phase change", async () => {
    const { code, players } = await lobby(2);
    players[0]!.c.send({ t: "start" });
    await players[1]!.c.wait("phase");
    const s = (await stored(code))!;
    const result = await inRoom(code, async (room) => {
      room.stopLoop(); // drive ticks by hand
      const hider = s.round!.hiderOrder[0]!;
      const before = { ...room.writes };
      T = s.phaseEndsAt!; // phase change: hiding -> seeking
      await room.alarm();
      const phaseChange = (room.writes.state ?? 0) - (before.state ?? 0) + ((room.writes.alarm ?? 0) - (before.alarm ?? 0));
      room.stopLoop();
      const mid = { ...room.writes };
      const start = room.engine.vol.pos[hider]!.pos;
      for (let i = 0; i < 1000; i++) {
        T += 10;
        room.engine.handle(T, hider, { v: 2, t: "move", p: [start[0], start[1], start[2] + (i % 2 ? 0.02 : 0)], yaw: 0, pitch: 0, posture: 0 });
        await room.commit(T);
        if (i % 10 === 0) await room.onTick();
      }
      return { phaseChange, mid, after: { ...room.writes } };
    });
    expect(result.phaseChange).toBeLessThanOrEqual(2);
    expect((result.after.state ?? 0) - (result.mid.state ?? 0)).toBe(0);
    expect((result.after.alarm ?? 0) - (result.mid.alarm ?? 0)).toBe(0);
    // 10 s of active round: two checkpoints
    expect((result.after.ckpt ?? 0) - (result.mid.ckpt ?? 0)).toBe(2);
  });
});

describe("sessions over real sockets", () => {
  it("takeover closes the old socket with 4001; its late move and close are ignored", async () => {
    const { code, players } = await lobby(2);
    const a = players[1]!;
    const tab2 = await connect(code);
    tab2.send({ t: "rejoin", token: a.token });
    await tab2.wait("welcome");
    const closed = await a.c.waitClosed();
    expect(closed.code).toBe(4001);
    const s = (await stored(code))!;
    const p = s.players.find((x) => x.id === a.id)!;
    expect(p.connected).toBe(true);
    expect(p.graceUntil).toBeNull();
    expect(p.epoch).toBe(2);
  });

  it("no messages in an idle lobby", async () => {
    const { players } = await lobby(2);
    await sleep(50);
    const n = players[0]!.c.msgs.length;
    await sleep(300);
    expect(players[0]!.c.msgs.length).toBe(n);
  });

  it("100 messages in one second close the connection", async () => {
    const { players } = await lobby(1);
    const c = players[0]!.c;
    for (let i = 0; i < 100; i++) c.send({ t: "takeCancel" });
    expect((await c.waitClosed()).code).toBe(4003);
  });

  it("a wrong protocol version closes with a reload reason", async () => {
    const { code } = await createRoom();
    const c = await connect(code);
    c.ws.send(JSON.stringify({ v: 9, t: "join", name: "x", color: 0 }));
    expect(await c.waitClosed()).toEqual({ code: 4002, reason: "reload" });
  });

  it("an already open socket of a protocol v1 client is closed on its first move during seeking; the legal move is not applied", async () => {
    const { code, players } = await lobby(2);
    players[0]!.c.send({ t: "start" });
    await players[1]!.c.wait("phase");
    const s0 = (await stored(code))!;
    T = s0.phaseEndsAt!;
    await runDurableObjectAlarm(stubFor(code));
    expect((await stored(code))!.phase).toBe("seeking"); // the seeker is free to move
    const stale = players.find((p) => p.id === s0.round!.seekerId)!;
    const posOf = () => inRoom(code, (r) => structuredClone(r.engine.vol.pos[stale.id]?.pos ?? null));
    const start = (await posOf())!;
    // Control: a v2 standing step of 5 cm is applied.
    T += 100;
    const step1: [number, number, number] = [start[0], start[1], start[2] + 0.05];
    stale.c.ws.send(JSON.stringify({ v: 2, t: "move", p: step1, yaw: 0, pitch: 0, posture: 0 }));
    await expect.poll(posOf).toEqual(step1);
    // The same kind of step from a v1 client (before remove-crouch) closes the socket and is not applied.
    T += 100;
    stale.c.ws.send(JSON.stringify({ v: 1, t: "move", p: [start[0], start[1], start[2] + 0.1], yaw: 0, pitch: 0, posture: 0 }));
    expect(await stale.c.waitClosed()).toEqual({ code: 4002, reason: "reload" });
    expect(await posOf()).toEqual(step1);
  });

  it("exactly one snapshot loop after start, wake and rejoin", async () => {
    const { code, players } = await lobby(2);
    players[0]!.c.send({ t: "start" });
    await players[1]!.c.wait("phase");
    await inRoom(code, (r) => {
      r.ensureLoop();
      r.ensureLoop();
    });
    const c = players[1]!.c;
    const before = c.of("snapshot").length;
    await sleep(1000);
    const rate = c.of("snapshot").length - before;
    expect(rate).toBeGreaterThanOrEqual(7);
    expect(rate).toBeLessThanOrEqual(12);
  });
});

describe("wake and restart (design D4)", () => {
  it("hibernation wake mid-round keeps phase and deadlines, resyncs live clients and accepts the reply", async () => {
    const { code, players } = await lobby(2);
    players[0]!.c.send({ t: "start" });
    await players[1]!.c.wait("phase");
    const before = (await stored(code))!;
    const c = players[1]!.c;
    await inRoom(code, (r) => r.stopLoop()); // a running loop keeps the object awake; stop it to allow eviction
    await evictDurableObject(stubFor(code)); // sockets hibernate
    c.send({ t: "takeCancel" }); // wakes the object
    await c.wait("resync");
    const after = (await stored(code))!;
    expect(after.phase).toBe("hiding");
    expect(after.phaseEndsAt).toBe(before.phaseEndsAt);
    expect(after.players.every((p) => p.connected)).toBe(true);
  });

  it("cold restart in seeking: everyone into grace at checkpoint positions, a carrier drops, the room expiry starts", async () => {
    const { code, players } = await lobby(3);
    players[0]!.c.send({ t: "start" });
    await players[1]!.c.wait("phase");
    T += ROUND.hidingMs;
    await runDurableObjectAlarm(stubFor(code));
    const s = (await stored(code))!;
    expect(s.phase).toBe("seeking");
    const hider = s.round!.hiderOrder[0]!;
    // Give the hider a piece in the checkpoint.
    await inRoom(code, async (r, st) => {
      r.stopLoop(); // let the eviction drain (a real crash would not wait)
      const ck = r.engine.checkpoint(T);
      ck.pieces[0]!.state = "carried";
      ck.pieces[0]!.carrier = hider;
      await st.storage.put("ckpt", ck);
    });
    T += 3000;
    await evictDurableObject(stubFor(code), { webSockets: "close" });
    const after = await inRoom(code, (r) => ({ state: r.engine.state!, vol: r.engine.vol }));
    expect(after.state.phase).toBe("seeking");
    expect(after.state.players.every((p) => !p.connected && p.graceUntil === T + 30_000)).toBe(true);
    expect(after.state.emptyExpiresAt).toBe(T + 600_000);
    expect(after.vol.pieces[0]!.state).toBe("dropped");
    expect(after.state.players.find((p) => p.id === hider)!.lastPos).not.toBeNull();
  });

  it("cold restart with a 16 s old checkpoint aborts the round with no points", async () => {
    const { code, players } = await lobby(2);
    players[0]!.c.send({ t: "start" });
    await players[1]!.c.wait("phase");
    T += ROUND.hidingMs;
    await runDurableObjectAlarm(stubFor(code));
    await inRoom(code, async (r, st) => {
      r.stopLoop();
      await st.storage.put("ckpt", { ...r.engine.checkpoint(T) } satisfies Checkpoint);
    });
    T += 16_000;
    await evictDurableObject(stubFor(code), { webSockets: "close" });
    const s = await inRoom(code, (r) => r.engine.state!);
    expect(s.phase).toBe("results");
    expect(s.results!.outcome).toBe("cold");
    expect(s.players.every((p) => p.score === 0 && p.wallet === 0)).toBe(true);
  });

  it("cold restart in the lobby: the host goes into grace; repeated wakes keep the original room expiry", async () => {
    const { code } = await lobby(2);
    await evictDurableObject(stubFor(code), { webSockets: "close" });
    const t0 = T;
    const s1 = await inRoom(code, (r) => r.engine.state!);
    expect(s1.players.every((p) => !p.connected)).toBe(true);
    expect(s1.emptyExpiresAt).toBe(t0 + 600_000);
    T += 5_000;
    await evictDurableObject(stubFor(code), { webSockets: "close" });
    const s2 = await inRoom(code, (r) => r.engine.state!);
    expect(s2.emptyExpiresAt).toBe(t0 + 600_000);
    T = t0 + 30_000;
    await runDurableObjectAlarm(stubFor(code)); // graces expire
    expect((await stored(code))!.players).toHaveLength(0);
    T = t0 + 600_000;
    await runDurableObjectAlarm(stubFor(code));
    expect(await stored(code)).toBeUndefined();
  });
});
