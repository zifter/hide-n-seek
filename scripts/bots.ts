// Headless bot clients for load and phone tests (task 2.2, design D12), protocol v1.
// Usage:
//   npm run bots -- [--room ABCD] [--count 9] [--url http://localhost:5173] [--minutes 5] [--start]
// Without --room, the first bot creates a room (and gets the host ticket) and prints the code.
// --start makes the host bot start the game once everyone joined and start the next round after results.
// Bots walk scripted circles at the real upload rate (10 Hz, only on change), crouch now and
// then, swing the net as the seeker, and fly and prank as ghosts.
import WebSocket from "ws";
import { PALETTE, Posture } from "../src/shared/constants";
import type { Vec3 } from "../src/shared/map";
import type { ClientMsg, ServerMsg } from "../src/shared/protocol";

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : fallback;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

const base = arg("url", "http://localhost:5173");
const count = Number(arg("count", "9"));
const minutes = Number(arg("minutes", "5"));
const origin = arg("origin", base);
const autoStart = flag("start");

interface BotStats {
  name: string;
  snapshots: number;
  maxGapMs: number;
  disconnects: number;
  corrections: number;
}

const sockets: WebSocket[] = [];
let stopping = false;

async function createRoom(): Promise<{ code: string; hostTicket: string }> {
  const res = await fetch(`${base}/api/rooms`, { method: "POST", headers: { Origin: origin } });
  if (!res.ok) throw new Error(`create room: HTTP ${res.status}`);
  return (await res.json()) as { code: string; hostTicket: string };
}

function runBot(index: number, room: string, ticket: string | null): BotStats {
  const stats: BotStats = { name: `bot${index + 1}`, snapshots: 0, maxGapMs: 0, disconnects: 0, corrections: 0 };
  const ws = new WebSocket(`${base.replace(/^http/, "ws")}/ws/${room}`, { headers: { Origin: origin } });
  sockets.push(ws);
  const send = (m: ClientMsg) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m));
  let me = "";
  let role = "none";
  let phase = "lobby";
  let host = false;
  let players = 0;
  let pos: Vec3 = [0, 0, 0];
  let center: Vec3 = [0, 0, 0];
  let lastSnap = 0;
  let color = index % PALETTE.length;
  const t0 = Date.now() + index * 137;
  let lastSent = "";

  const join = () => send({ v: 1, t: "join", name: stats.name, color, ...(ticket ? { ticket } : {}) });
  ws.on("open", join);

  const timer = setInterval(() => {
    if (phase !== "hiding" && phase !== "seeking") return;
    const t = (Date.now() - t0) / 1000;
    if (role === "hider" || (role === "seeker" && phase === "seeking")) {
      const a = t * 1.2 + index;
      const r = 1.2;
      const crouch = Math.floor(t / 6 + index) % 5 === 0;
      const next: Vec3 = [center[0] + Math.cos(a) * r, center[1], center[2] + Math.sin(a) * r];
      const msg: ClientMsg = { v: 1, t: "move", p: next, yaw: -a, pitch: 0, posture: crouch ? Posture.crouching : Posture.standing };
      const key = JSON.stringify(msg.p.map((x) => x.toFixed(2)));
      if (key !== lastSent) {
        lastSent = key;
        pos = next;
        send(msg);
      }
      if (role === "seeker" && Math.floor(t * 10) % 20 === 0) send({ v: 1, t: "swingStart", yaw: -a });
    } else if (role === "ghost") {
      const a = t * 0.8 + index;
      const next: Vec3 = [center[0] + Math.cos(a) * 2, center[1] + 1 + Math.sin(t) * 0.5, center[2] + Math.sin(a) * 2];
      pos = next;
      send({ v: 1, t: "move", p: next, yaw: -a, pitch: 0, posture: Posture.standing });
      if (Math.floor(t * 10) % 50 === 0) send({ v: 1, t: "prank" });
    }
  }, 100);

  ws.on("message", (data) => {
    const msg = JSON.parse(String(data)) as ServerMsg;
    switch (msg.t) {
      case "welcome":
        me = msg.you.id;
        role = msg.room.self.role;
        phase = msg.room.phase;
        host = msg.room.players.find((p) => p.id === me)?.host ?? false;
        if (index === 0) console.log(`room ${room}: ${base}/${room}`);
        break;
      case "roomState": {
        role = msg.room.self.role;
        if (msg.room.phase !== phase) lastSnap = 0; // measure gaps only within a phase
        phase = msg.room.phase;
        host = msg.room.players.find((p) => p.id === me)?.host ?? false;
        players = msg.room.players.filter((p) => p.connected).length;
        if (autoStart && host && phase === "lobby" && players >= Math.min(count, 10)) send({ v: 1, t: "start" });
        if (autoStart && host && phase === "results") setTimeout(() => send({ v: 1, t: "nextRound" }), 3000);
        break;
      }
      case "correction":
        if (msg.reason !== "spawn") stats.corrections++;
        pos = msg.p;
        center = [...msg.p] as Vec3;
        break;
      case "resync":
        send({ v: 1, t: "move", p: pos, yaw: 0, pitch: 0, posture: Posture.standing, resync: true });
        break;
      case "snapshot": {
        const now = Date.now();
        if (lastSnap) stats.maxGapMs = Math.max(stats.maxGapMs, now - lastSnap);
        lastSnap = now;
        stats.snapshots++;
        break;
      }
      case "error":
        if (msg.code === "color_taken") {
          color = (color + 1) % PALETTE.length;
          join();
        }
        break;
      default:
        break;
    }
  });
  ws.on("close", (code) => {
    clearInterval(timer);
    if (!stopping) {
      stats.disconnects++;
      console.error(`${stats.name} disconnected (${code})`);
    }
  });
  ws.on("error", (err) => console.error(`${stats.name} error: ${err.message}`));
  return stats;
}

async function main() {
  let room = arg("room", "");
  let ticket: string | null = null;
  if (!room) {
    const r = await createRoom();
    room = r.code;
    ticket = r.hostTicket;
  }
  room = room.toUpperCase();
  console.log(`${count} bots → ${base}/${room} for ${minutes} min (Origin ${origin})`);
  const all = Array.from({ length: count }, (_, i) => runBot(i, room, i === 0 ? ticket : null));
  const report = () => {
    for (const s of all) console.log(`${s.name}: snapshots=${s.snapshots} maxGap=${s.maxGapMs}ms corrections=${s.corrections} disconnects=${s.disconnects}`);
  };
  const reporter = setInterval(report, 30_000);
  const finish = () => {
    stopping = true;
    clearInterval(reporter);
    report();
    const failed = all.filter((s) => s.disconnects > 0).length;
    for (const ws of sockets) ws.close();
    setTimeout(() => process.exit(failed ? 1 : 0), 200);
  };
  setTimeout(finish, minutes * 60_000);
  process.on("SIGINT", finish);
}

void main();
