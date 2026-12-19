import { nextAlarmAt } from "../src/shared/advance";
import { mulberry32 } from "../src/shared/rng";
import { RoomEngine } from "../src/worker/engine";
const level = process.argv[2] ?? "ground-east", role = (process.argv[3] ?? "seeker") as "seeker"|"mouse", diff = (process.argv[4] ?? "normal") as "normal";
const e = new RoomEngine({ random: mulberry32(Number(process.argv[5] ?? 1)) });
let t = 1_000_000;
e.create("SIMU", t, "th", { level, setup: { bots: 5, difficulty: diff, role, start: true } });
const j = e.join(t, { v: 2, t: "join", name: "Human", color: 0 }, "tok", "th"); if (!j.ok) throw 0;
e.drain(); e.bots.trace = [];
for (let i = 0; i < 4000 && e.state!.phase !== "results"; i++) {
  t += 100;
  const ps = e.vol.pos[j.playerId];
  if (ps && e.state!.phase === "seeking") e.handle(t - 30, j.playerId, { v: 2, t: "move", p: [...ps.pos], yaw: ps.yaw, pitch: 0, posture: ps.posture });
  for (let n = 0; n < 10; n++) { const due = e.nextTimerAt(); if (due === null || due > t) break; e.runTimers(due); }
  const al = nextAlarmAt(e.state!); if (al !== null && al <= t) e.alarm(al);
  e.tick(t); e.drain();
  if (i % 50 === 0 && e.state!.round) {
    const line = e.state!.players.filter(p => p.bot).map(p => { const d = e.bots.debug(p.id); const pos = e.vol.pos[p.id]?.pos; return `${p.name.slice(0,4)}:${d?.mode}@${pos?.map(x=>x.toFixed(1)).join(",")}`; }).join(" ");
    console.log(((t-1_000_000)/1000).toFixed(0).padStart(4), e.state!.phase.slice(0,4), "del", e.state!.round.deliveries.length, "pieces", e.vol.pieces.map(p=>p.state[0]).join(""), line);
  }
}
console.log(e.state!.results?.outcome, e.state!.results?.delivered, e.bots.trace!.filter(x=>x.msg.t!=="move").map(x=>`${x.msg.t}:${x.result}`).reduce((m,k)=>(m[k]=(m[k]??0)+1,m),{} as Record<string,number>));
