import { seekerVsStillMice } from "../test/engine/bot-scenarios";
import { RoomEngine } from "../src/worker/engine";
const orig = RoomEngine.prototype.tick;
RoomEngine.prototype.tick = function (t: number) {
  if (!this.bots.trace) this.bots.trace = [];
  orig.call(this, t);
  const r = this.state?.round;
  if (!r || this.state!.phase !== "seeking") return;
  const s = (t - r.seekingAt) / 1000;
  if (s < 6 || s > 12) return;
  for (const x of this.bots.trace.splice(0)) if (x.msg.t !== "move") console.log(s.toFixed(1), x.msg.t, JSON.stringify(x.msg), x.result);
  const me = this.vol.pos[r.seekerId]!;
  const mice = r.hiderOrder.filter(id => r.hiders[id]!.status === "in").map(id => this.vol.pos[id]!.pos.map(x=>x.toFixed(2)).join(","));
  if (Math.round(s*10) % 5 === 0) console.log(s.toFixed(1), "seeker", me.pos.map(x=>x.toFixed(2)).join(","), "yaw", me.yaw.toFixed(2), "mice", mice.join(" | "));
};
console.log(seekerVsStillMice("kitchen-pilot", "hard", 5, 1));
