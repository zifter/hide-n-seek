import { env, runInDurableObject, SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { PROTOCOL_VERSION, NET, ROUND } from "../../src/shared/constants";
import { CLOSE } from "../../src/shared/protocol";
import type { Room } from "../../src/worker/room";
import { connect, createRoom, joinAs, lookup, ORIGIN } from "./helpers";

const stub = (code: string) => env.ROOMS.get(env.ROOMS.idFromName(code));

describe("room API (spec game-hosting)", () => {
  it("creates a room with a code and a host ticket, found by lookup", async () => {
    const { code, hostTicket } = await createRoom();
    expect(code).toMatch(/^[A-HJ-NP-Z]{4}$/);
    expect(hostTicket).toMatch(/^[0-9a-f]{32}$/);
    expect(await lookup(code)).toEqual({ exists: true, phase: "lobby", playerCount: 0, takenColors: [] });
  });

  it("says a missing room does not exist", async () => {
    expect((await lookup("ZZZZ")).exists).toBe(false);
  });

  it("refuses GET and foreign origins", async () => {
    expect((await SELF.fetch("https://nooks.zifter.dev/api/rooms")).status).toBe(405);
    const res = await SELF.fetch("https://nooks.zifter.dev/api/rooms", { method: "POST", headers: { Origin: "https://evil.example" } });
    expect(res.status).toBe(403);
    const ws = await SELF.fetch("https://nooks.zifter.dev/ws/ABCD", { headers: { Upgrade: "websocket", Origin: "https://evil.example" } });
    expect(ws.status).toBe(403);
    const none = await SELF.fetch("https://nooks.zifter.dev/api/rooms/lookup", { method: "POST", body: "{}" });
    expect(none.status).toBe(403);
    void ORIGIN;
  });

  it("rejects bad solo settings", async () => {
    const res = await SELF.fetch("https://nooks.zifter.dev/api/rooms", { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ solo: { role: "boss", bots: 50 } }) });
    expect(res.status).toBe(400);
  });
});

describe("rooms over WebSockets (spec game-rooms)", () => {
  it("begins with the settings the device of the host remembers, as far as they are known", async () => {
    const res = await SELF.fetch("https://nooks.zifter.dev/api/rooms", { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ mode: "infection", rules: { seek: "long", pause: 99, cage: true } }) });
    const { code, hostTicket } = await res.json<{ code: string; hostTicket: string }>();
    const host = await joinAs(code, "Host", 1, { ticket: hostTicket });
    const m = await host.c.waitFor((x) => x.t === "welcome");
    expect(m.t === "welcome" && m.room.settings).toMatchObject({ mode: "infection", rules: { seek: "long" } });
    expect(m.t === "welcome" && m.room.settings.rules).toEqual({ seek: "long" });
  });

  it("join: the ticket holder is host; lookup shows players and taken colours", async () => {
    const { code, hostTicket } = await createRoom();
    const host = await joinAs(code, "Host", 1, { ticket: hostTicket });
    const friend = await joinAs(code, "Friend", 2);
    const room = await friend.c.waitFor((m) => m.t === "welcome");
    expect(room.t === "welcome" && room.room.players.find((p) => p.host)?.id).toBe(host.id);
    expect(await lookup(code)).toMatchObject({ exists: true, playerCount: 2, takenColors: [1, 2] });
  });

  it("full room: the eleventh human is refused", async () => {
    const { code, hostTicket } = await createRoom();
    await joinAs(code, "Host", 0, { ticket: hostTicket });
    for (let i = 1; i < 10; i++) await joinAs(code, `P${i}`, i);
    const c = await connect(code);
    c.send({ t: "join", v: PROTOCOL_VERSION, name: "Late", color: 10 });
    expect(await c.waitFor((m) => m.t === "error")).toEqual({ t: "error", code: "full" });
  });

  it("who leaves for good is gone at once, who only loses the connection is not", async () => {
    const { code, hostTicket } = await createRoom();
    const host = await joinAs(code, "Host", 1, { ticket: hostTicket });
    const [gone, lost] = [await joinAs(code, "Gone", 2), await joinAs(code, "Lost", 3)];
    gone.c.ws.close(CLOSE.left, "left");
    await host.c.waitFor((m) => m.t === "notice" && m.code === "left" && m.params?.name === "Gone");
    expect(await lookup(code)).toMatchObject({ playerCount: 2, takenColors: [1, 3] });
    lost.c.ws.close(1000, "bye");
    await host.c.waitFor((m) => m.t === "room" && m.room.players.some((p) => p.name === "Lost" && !p.connected));
    expect(await lookup(code)).toMatchObject({ playerCount: 2, takenColors: [1, 3] });
  });

  it("a socket joins once: a second join on it is ignored", async () => {
    const { code, hostTicket } = await createRoom();
    const host = await joinAs(code, "Host", 1, { ticket: hostTicket });
    host.c.send({ t: "join", v: PROTOCOL_VERSION, name: "Sneaky", color: 5 });
    await new Promise((r) => setTimeout(r, 100));
    expect(await lookup(code)).toMatchObject({ playerCount: 1, takenColors: [1] });
  });

  it("closes an old protocol with a reload request", async () => {
    const { code } = await createRoom();
    const c = await connect(code);
    c.send({ t: "join", v: 999, name: "Old", color: 1 });
    for (let i = 0; i < 100 && !c.closed; i++) await new Promise((r) => setTimeout(r, 10));
    expect(c.closed?.code).toBe(4002);
  });
});

describe("a round to the end (spec round-lifecycle)", () => {
  async function started() {
    const { code, hostTicket } = await createRoom();
    const a = await joinAs(code, "A", 1, { ticket: hostTicket });
    const b = await joinAs(code, "B", 2);
    a.c.send({ t: "start" });
    await a.c.waitFor((m) => m.t === "room" && m.room.phase === "hiding");
    return { code, a, b };
  }

  it("time runs out: the mouse wins", async () => {
    const { code, a, b } = await started();
    const t0 = Date.now();
    await runInDurableObject(stub(code), async (room: Room) => {
      await room.tick(t0 + ROUND.hidingMs + 1);
      expect(room.engine!.state.phase).toBe("seeking");
      await room.tick(t0 + ROUND.hidingMs + room.engine!.state.seekingMs + 2);
    });
    const end = await b.c.waitFor((m) => m.t === "room" && m.room.phase === "results");
    expect(end.t === "room" && end.room.results!.outcome).toBe("hiders");
    void a;
  });

  it("the cat catches the mouse: the cat wins, and both see the catch", async () => {
    const { code, a, b } = await started();
    const t0 = Date.now();
    let seekerConn: "a" | "b" = "a";
    let catYaw = 0;
    await runInDurableObject(stub(code), async (room: Room) => {
      const e = room.engine!;
      await room.tick(t0 + ROUND.hidingMs + 1);
      const seeker = e.seeker()!;
      seekerConn = seeker.id === a.id ? "a" : "b";
      const { pos, yaw } = room.engine!.map.catSpawn;
      seeker.pos = [...pos];
      e.hidersInPlay()[0]!.pos = [pos[0] + Math.sin(yaw), pos[1], pos[2] + Math.cos(yaw)];
      catYaw = yaw;
    });
    const cat = seekerConn === "a" ? a : b;
    const mouse = seekerConn === "a" ? b : a;
    cat.c.send({ t: "swing", yaw: catYaw });
    await mouse.c.waitFor((m) => m.t === "swing");
    await runInDurableObject(stub(code), async (room: Room) => {
      await room.tick(Date.now() + NET.windUpMs + 1);
    });
    const caught = await mouse.c.waitFor((m) => m.t === "catch");
    expect(caught.t === "catch" && caught.ids).toEqual([mouse.id]);
    const end = await cat.c.waitFor((m) => m.t === "room" && m.room.phase === "results");
    expect(end.t === "room" && end.room.results!.outcome).toBe("seeker");
  });

  it("sends snapshots during the round, without mice to the cat while hiding", async () => {
    const { code, a, b } = await started();
    await runInDurableObject(stub(code), async (room: Room) => {
      await room.tick(Date.now() + 200);
    });
    const snapA = await a.c.waitFor((m) => m.t === "snap");
    const snapB = await b.c.waitFor((m) => m.t === "snap");
    const counts = [snapA, snapB].map((s) => (s.t === "snap" ? s.states.length : -1)).sort();
    // The mouse sees the cat; the cat sees nobody.
    expect(counts).toEqual([0, 1]);
  });
});

describe("solo (spec solo-play)", () => {
  it("a solo room starts hiding with the bots as soon as the creator has the map", async () => {
    const { code, hostTicket } = await createRoom({ role: "mouse", bots: 3, difficulty: "normal" });
    const me = await joinAs(code, "Me", 1, { ticket: hostTicket });
    const start = await me.c.waitFor((m) => m.t === "room" && m.room.phase === "hiding");
    expect(start.t === "room" && start.room.players.filter((p) => p.bot)).toHaveLength(3);
  });
});
