// Headless bot clients for load and phone tests (task 2.2, design D12).
// Usage: npm run bots -- --room ABCD [--count 9] [--url http://localhost:5173] [--minutes 5]
// Each bot opens a WebSocket from an allowed development origin, joins, and walks a scripted
// circle at the real upload rate (10 Hz, only on change), crouching now and then.
import WebSocket from "ws";
import type { SliceClientMsg, SliceServerMsg } from "../src/shared/slice";

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : fallback;
}

const base = arg("url", "http://localhost:5173");
const room = arg("room", "TEST").toUpperCase();
const count = Number(arg("count", "9"));
const minutes = Number(arg("minutes", "5"));
const origin = arg("origin", base);
const wsUrl = `${base.replace(/^http/, "ws")}/ws/${room}`;

interface BotStats {
  name: string;
  snapshots: number;
  maxGapMs: number;
  disconnects: number;
}

function runBot(index: number): BotStats {
  const stats: BotStats = { name: `bot${index + 1}`, snapshots: 0, maxGapMs: 0, disconnects: 0 };
  const ws = new WebSocket(wsUrl, { headers: { Origin: origin } });
  const send = (m: SliceClientMsg) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m));
  let lastSnap = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  const cx = (index % 3) * 4 - 4;
  const cz = Math.floor(index / 3) * 4 - 4;
  const radius = 1.5;
  const phase = index * 0.7;
  ws.on("open", () => {
    send({ v: 1, t: "join", name: stats.name });
    const start = Date.now();
    timer = setInterval(() => {
      const t = (Date.now() - start) / 1000;
      const a = phase + t * 0.9; // ~1.35 m/s along the circle
      const crouch = Math.floor(t / 7 + index) % 4 === 0;
      send({
        v: 1,
        t: "move",
        p: [cx + Math.cos(a) * radius, 0.35, cz + Math.sin(a) * radius],
        yaw: -a,
        posture: crouch ? 1 : 0,
      });
    }, 100);
  });
  ws.on("message", (data) => {
    const msg = JSON.parse(String(data)) as SliceServerMsg;
    if (msg.t === "snapshot") {
      const now = Date.now();
      if (lastSnap) stats.maxGapMs = Math.max(stats.maxGapMs, now - lastSnap);
      lastSnap = now;
      stats.snapshots++;
    }
  });
  ws.on("close", (code) => {
    if (timer) clearInterval(timer);
    if (!stopping) {
      stats.disconnects++;
      console.error(`${stats.name} disconnected (${code})`);
    }
  });
  ws.on("error", (err) => console.error(`${stats.name} error: ${err.message}`));
  sockets.push(ws);
  return stats;
}

const sockets: WebSocket[] = [];
let stopping = false;
const all = Array.from({ length: count }, (_, i) => runBot(i));
console.log(`${count} bots → ${wsUrl} for ${minutes} min (Origin ${origin})`);
const report = () => {
  for (const s of all) {
    console.log(`${s.name}: snapshots=${s.snapshots} maxGap=${s.maxGapMs}ms disconnects=${s.disconnects}`);
  }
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
