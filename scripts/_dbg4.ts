import { RoomEngine } from "../src/worker/engine";
import { seekerVsStillMice } from "../test/engine/bot-scenarios";
import { LevelAdapter } from "../src/shared/level/adapter";
import { LEVELS } from "../src/shared/level/levels";
const a = new LevelAdapter(LEVELS["ground-east"]!.def, "M");
const miss = new Map<string, number>(), all = new Map<string, number>();
const orig = RoomEngine.prototype.tick;
let last: RoomEngine | null = null;
RoomEngine.prototype.tick = function (t) { last = this; orig.call(this, t); };
const origEnd = (globalThis as any).x;
for (const d of ["easy", "hard"] as const) {
  miss.clear(); all.clear();
  for (let s = 1; s <= 10; s++) {
    let snap: Record<string, number[]> = {};
    const o2 = RoomEngine.prototype.tick;
    RoomEngine.prototype.tick = function (t) { o2.call(this, t); const r = this.state?.round; if (r) { snap = {}; for (const id of r.hiderOrder) if (r.hiders[id]!.status === "in") snap[id] = [...this.vol.pos[id]!.pos]; else delete snap[id]; } };
    seekerVsStillMice("ground-east", d, 5, s);
    RoomEngine.prototype.tick = o2;
    for (const p of Object.values(snap)) { const sp = a.spotsOf("hide").find(x => Math.hypot(x.pos[0]-p[0], x.pos[2]-p[2]) < 0.05)!; miss.set(sp.id+"/"+sp.quality, (miss.get(sp.id+"/"+sp.quality) ?? 0) + 1); }
  }
  console.log(d, [...miss].sort((x,y)=>y[1]-x[1]).map(x=>x.join(":")).join(" "));
}
