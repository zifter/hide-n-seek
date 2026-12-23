// Bot rounds in the house: node scripts/run-ts.mjs scripts/house/sim.ts <players> <rounds> <difficulty> [seed] [--map <variant>|flat] [--seconds n] [--light evening] [--fuse <s>] [--dark <room>] [--coins <n>] [--pranks on] [--echo off] [--finale off] [--cage on] [--camp stand|patrol]
// --fuse: the fuse box is used in every round, at this second of seeking if no bot did before.
// --dark: a round by day but for one room that stays dark all the time, to compare rooms.
// --coins: every round starts with this many coins in each wallet and the bots shop first (spec room-economy).
// --camp: a cat that keeps to the cage while somebody is in it: it stands there and looks, or it searches only near it.
// Prints one JSON line with the round results, who was caught where, and where bodies went.
import { RoomEngine } from "../../src/worker/engine";
import { BotDriver } from "../../src/worker/bots/driver";
import { catViewPoint, planTo, SeekerBrain } from "../../src/worker/bots/brain";
import { mapWithCage } from "../../src/shared/cage";
import { PROTOCOL_VERSION, ROUND } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";
import type { RoomId } from "../../src/shared/maps/types";
import { houseNamed } from "../../src/shared/maps/house";
import { isDark, roomAt as litRoomAt } from "../../src/shared/lights";
import { fuseOut, houseOut } from "../../src/worker/lamps";
import type { Difficulty } from "../../src/shared/protocol";

const [players, rounds, difficulty, seed] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4] as Difficulty, Number(process.argv[5] ?? 1)];
const flag = (n: string) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1]! : null);
const which = flag("--map") ?? "garden-flat";
const darkRoom = flag("--dark");
const fuseAt = flag("--fuse");
const coins = flag("--coins");
const whole = which === "flat" ? FLAT : houseNamed(`house:${which}`);
// Without cords nobody can switch it on.
const map = darkRoom ? { ...whole, cords: [], fuseBox: null } : whole;
const cage = flag("--cage") === "on";
const camp = flag("--camp");
if (camp) keepToCage(camp === "stand" ? 0 : 6);
const evening = flag("--light") === "evening";
const seconds = Number(flag("--seconds") ?? (players <= 5 ? 120 : players <= 8 ? 150 : 200));

// Storeys are 0.28 m apart: a tolerance upwards would count the bedroom as the living room.
const roomAt = (p: Vec3) => map.rooms.find((r) => p.every((v, i) => (i === 1 ? v >= r.min[1] - 0.2 && v < r.max[1] : v >= r.min[i]! - 0.3 && v <= r.max[i]! + 0.3)))?.id ?? "?";
const bump = (o: Record<string, number>, k: string, n = 1) => (o[k] = (o[k] ?? 0) + n);
const out = { map: map.id, players, difficulty, seconds, rounds, miceWin: 0, catWins: 0, mice: 0, caught: 0, caughtAt: [] as number[], firstCatch: [] as number[], stuck: [] as { who: string; at: string; s: number }[], catRoom: {} as Record<string, number>, catchRoom: {} as Record<string, number>, spotTime: {} as Record<string, number>, spotCaught: {} as Record<string, number>, waypoints: {} as Record<string, number>, cords: { off: 0, on: 0, back: 0, fuse: 0 }, items: { mousetrap: 0, popper: 0, spare: 0, placed: 0, snapped: 0, thrown: 0, popped: 0, shown: 0 }, echo: { calls: 0, mice: 0, spots: 0 }, pranks: { wobble: 0, fall: 0, dim: 0 }, cage: { in: 0, creaks: 0, opened: 0, freed: 0, again: 0, waitS: 0, nearS: 0 }, rooms: {} as Record<string, Record<"lit" | "dark", { mouseS: number; bothS: number; caught: number }>>, ms: 0 };
/** Per room and light: how long mice were there, how long with the cat, and how many it caught. */
const tally = (at: Vec3, dark: boolean) => (out.rooms[litRoomAt(map, at) ?? "?"] ??= { lit: { mouseS: 0, bothS: 0, caught: 0 }, dark: { mouseS: 0, bothS: 0, caught: 0 } })[dark ? "dark" : "lit"];
const t0 = Date.now();

for (let r = 0; r < rounds; r++) {
  let n = 0;
  const T0 = 1_000_000;
  const code = `S${seed}R${r}`;
  const e0 = RoomEngine.create(code, "ticket", T0, map, null);
  const e = new RoomEngine(e0.state, map, { botsEnabled: true, random: () => `tok${++n}`, light: () => (evening ? "evening" : "day"), economy: coins !== null, pranks: flag("--pranks") === "on", echo: flag("--echo") !== "off", finale: flag("--finale") !== "off", cage });
  e.join("c1", { t: "join", v: PROTOCOL_VERSION, name: "Host", color: 0, ticket: "ticket" } as never, T0);
  e.state.settings.difficulty = difficulty;
  e.state.settings.botsSeek = true;
  e.setBotCount(players, T0);
  // The connected human only watches: the round is bots against bots.
  const human = e.players.find((p) => !p.bot)!;
  human.seeks = 99;
  if (coins !== null) {
    for (const p of e.players) p.wallet = Number(coins);
    e.state.phase = "results";
  }
  if (!e.startRound(T0)) throw new Error("no round");
  human.role = "spectator";
  e.state.hidersAtStart = players - 1;
  e.state.seekingMs = seconds * 1000;
  for (const p of e.players) for (const b of p.items) out.items[b.item]++;
  let had = { traps: 0, poppers: 0 };
  const driver = new BotDriver();
  const rescues = new Map<string, number>();
  const opening = new Set<string>();
  const last = new Map<string, { pos: Vec3; since: number }>();
  let now = T0;
  while (e.inRound() && now < T0 + 400_000) {
    now += 50;
    const l = e.state.lamps;
    if (fuseAt && l?.fuse?.since === null && e.state.phase === "seeking" && now - T0 >= ROUND.hidingMs + Number(fuseAt) * 1000) {
      fuseOut(l, now);
      out.cords.fuse++;
    }
    if (darkRoom) e.state.lamps ??= { dark: [{ room: darkRoom as RoomId, since: 0, until: Infinity }], resting: [], fuse: null };
    const before = new Map(e.players.map((p) => [p.id, p.role]));
    const lamps = e.state.lamps;
    const isOut = (at: Vec3) => !!lamps && (houseOut(lamps) || isDark(lamps, map, at));
    const where = new Map(e.players.map((p) => [p.id, [...p.pos] as Vec3]));
    e.advance(now);
    if (!e.inRound()) break;
    driver.tick(e, now);
    if (e.state.echo?.wave?.at === now) out.echo.calls++;
    for (const f of e.state.echo?.found ?? []) if (f.at === now) (out.echo.mice += f.mice.length), (out.echo.spots += f.spots.length);
    for (const o of e.out) if ("msg" in o && o.msg.t === "lights" && o.msg.event) out.cords[o.msg.event.kind]++;
    const x = e.state.items;
    if (x) {
      if (x.traps.length > had.traps) out.items.placed++;
      if (x.traps.length < had.traps) out.items.snapped++;
      if (x.poppers.length > had.poppers) out.items.thrown++;
      if (x.poppers.length < had.poppers) out.items.popped++, (out.items.shown += x.shown?.pos.length ?? 0);
      had = { traps: x.traps.length, poppers: x.poppers.length };
    }
    for (const o of e.state.pranks?.objects ?? []) if (o.at === now) out.pranks[o.how]++;
    // One message goes to each connection: only the watching human has one, and it is told nothing of the cage.
    for (const p of e.players) {
      if (!p.bot) continue;
      const was = before.get(p.id);
      if (was === "hider" && p.role === "caged") out.cage.in++;
      if (was === "caged" && p.role === "hider") out.cage.freed++;
      if (was === "hider" && p.role === "ghost" && p.wasCaged) out.cage.again++;
      if (p.role === "caged") out.cage.waitS += 0.05;
      if ((p.rescues ?? 0) > (rescues.get(p.id) ?? 0)) out.cage.opened++;
      rescues.set(p.id, p.rescues ?? 0);
      const opens = !!p.opening;
      if (opens && !opening.has(p.id)) out.cage.creaks++, opening.add(p.id);
      if (!opens) opening.delete(p.id);
    }
    const catNow = e.seeker();
    if (cage && catNow && e.players.some((p) => p.role === "caged") && Math.hypot(...catNow.pos.map((v, i) => v - e.map.cage!.pos[i]!)) < 4) out.cage.nearS += 0.05;
    e.out = [];
    for (const p of e.players) {
      if (!p.bot) continue;
      if (before.get(p.id) === "hider" && (p.role === "ghost" || p.role === "caged")) {
        const at = where.get(p.id)!;
        tally(at, isOut(at)).caught++;
        out.caughtAt.push(Math.round(p.caughtAt! / 1000));
        bump(out.catchRoom, roomAt(at));
        const s = map.hidingSpots.find((x) => Math.hypot(x.pos[0] - at[0], x.pos[1] - at[1], x.pos[2] - at[2]) < 0.35);
        bump(out.spotCaught, s?.id ?? "on the run");
        last.delete(p.id);
      }
    }
    if ((now - T0) % 500 === 0 && e.state.phase === "seeking") {
      const cat = e.seeker();
      for (const h of e.hidersInPlay()) {
        const t = tally(h.pos, isOut(h.pos));
        t.mouseS += 0.5;
        if (cat && litRoomAt(map, cat.pos) === litRoomAt(map, h.pos)) t.bothS += 0.5;
      }
    }
    if ((now - T0) % 500 === 0)
      for (const p of e.players) {
        if (!p.bot || (p.role !== "seeker" && p.role !== "hider")) continue;
        const w = [...map.waypoints].find((x) => Math.hypot(x.pos[0] - p.pos[0], x.pos[2] - p.pos[2]) < 0.6 && Math.abs(x.pos[1] - p.pos[1]) < 0.35);
        const spot = map.hidingSpots.find((x) => Math.hypot(x.pos[0] - p.pos[0], x.pos[1] - p.pos[1], x.pos[2] - p.pos[2]) < 0.3);
        if (w && !spot) bump(out.waypoints, `${p.role === "seeker" ? "cat" : "mouse"}:${w.id}`);
        if (p.role === "seeker" && e.state.phase === "seeking") bump(out.catRoom, roomAt(p.pos), 0.5);
        if (p.role === "hider" && spot && e.state.phase === "seeking") bump(out.spotTime, spot.id, 0.5);
        // Standing still for long away from any hiding spot (a cat: anywhere) is a bot that is stuck.
        const l = last.get(p.id);
        const idle = p.role === "seeker" ? e.state.phase !== "seeking" : !!spot;
        if (!l || idle || Math.hypot(l.pos[0] - p.pos[0], l.pos[2] - p.pos[2]) > 0.25) {
          if (l && now - l.since > 6000 && !idle) out.stuck.push({ who: p.role, at: l.pos.map((v) => v.toFixed(1)).join(","), s: Math.round((now - l.since) / 1000) });
          last.set(p.id, { pos: [...p.pos] as Vec3, since: now });
        }
      }
  }
  for (const [id, l] of last) if (now - l.since > 6000) {
    const p = e.players.find((x) => x.id === id);
    const spot = map.hidingSpots.some((x) => Math.hypot(x.pos[0] - l.pos[0], x.pos[1] - l.pos[1], x.pos[2] - l.pos[2]) < 0.3);
    if (!spot && p) out.stuck.push({ who: "end", at: l.pos.map((v) => v.toFixed(1)).join(","), s: Math.round((now - l.since) / 1000) });
  }
  const res = e.state.results!;
  const mice = res.lines.filter((l) => l.role === "hider" && l.id !== human.id);
  out.mice += mice.length;
  const c = mice.filter((l) => l.caughtAt !== null).length;
  out.caught += c;
  if (res.outcome === "hiders") out.miceWin++;
  else out.catWins++;
  const times = mice.filter((l) => l.caughtAt !== null).map((l) => l.caughtAt! / 1000);
  if (times.length) out.firstCatch.push(Math.round(Math.min(...times)));
}
/** `within` m around the cage it searches; 0: it stands there. */
function keepToCage(within: number): void {
  type Any = Record<string, never> & { [k: string]: unknown };
  const proto = SeekerBrain.prototype as unknown as { search: (...a: unknown[]) => unknown; pickSpot: (...a: unknown[]) => unknown };
  const { search, pickSpot } = proto;
  const site = mapWithCage(whole, true).cage!.pos;
  const far = (p: Vec3) => Math.hypot(...p.map((v, i) => v - site[i]!));
  proto.pickSpot = function (this: Any, from: unknown, now: unknown) {
    if (!this.camps) return pickSpot.call(this, from, now);
    const near = whole.hidingSpots.filter((s) => far(s.pos) < within);
    return near[Math.floor((this.random as unknown as () => number)() * near.length)] ?? pickSpot.call(this, from, now);
  };
  proto.search = function (this: Any, p: any, body: any, work: any) {
    this.camps = ((p.cage?.inside ?? 0) > 0) as never;
    if (!this.camps || within) return search.call(this, p, body, work);
    Object.assign(this, { lastSeen: null, focus: null, look: null, goal: null });
    const post = whole.waypoints.find((w) => w.id === catViewPoint(mapWithCage(whole, true), site))!;
    const to = Math.atan2(site[0] - body.pos[0], site[2] - body.pos[2]);
    if (Math.hypot(post.pos[0] - body.pos[0], post.pos[2] - body.pos[2]) < 0.3 && far(body.pos) < 6) return { vx: 0, vz: 0, jump: false, swing: false, yaw: to + Math.sin(p.now / 900) * 1.2 };
    let path = this.post as any;
    if (!path || path.done || path.stuck || p.now - (this.postAt as any) > 6000) {
      path = planTo(mapWithCage(whole, true), "cat", body.pos, post.id, null, p.now);
      Object.assign(this, { post: path, postAt: p.now });
    }
    if (!path) return search.call(this, p, body, work);
    const input = path.next(body, p.now, 2.6);
    return { ...input, yaw: Math.atan2(input.vx, input.vz), swing: false };
  };
}

out.ms = Date.now() - t0;
console.log(JSON.stringify(out));
