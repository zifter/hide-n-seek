import { seekerVsStillMice } from "../test/engine/bot-scenarios";
import { RoomEngine } from "../src/worker/engine";
const orig = RoomEngine.prototype.tick;
let n = 0;
RoomEngine.prototype.tick = function (t: number) {
  orig.call(this, t);
  if (++n % 20 === 0 && this.state?.phase === "seeking") {
    const r = this.state.round!;
    const d = this.bots.debug(r.seekerId);
    console.log(((t - r.seekingAt) / 1000).toFixed(0), d?.mode, d?.pos.map((x) => x.toFixed(2)).join(","), "path", d?.path.length, "caught", r.catches.length);
  }
};
console.log(seekerVsStillMice(process.argv[2] ?? "kitchen-pilot", (process.argv[3] ?? "hard") as "hard", 5, Number(process.argv[4] ?? 1)));
