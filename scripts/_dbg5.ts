import { LevelAdapter } from "../src/shared/level/adapter";
import { LEVELS, mapFor } from "../src/shared/level/levels";
import { sweep, capsuleSamples } from "../src/shared/los";
import { BODY } from "../src/shared/constants";
import { bodyHeight } from "../src/shared/physics";
const lv = process.argv[2] ?? "ground-east";
const a = new LevelAdapter(LEVELS[lv]!.def, "M"); const map = mapFor(lv, "M");
const yawTo = (f: number[], t: number[]) => Math.atan2(-(t[0] - f[0]), -(t[2] - f[2]));
for (const s of a.spotsOf("hide")) {
  const n = a.nearestNode(s.pos, "seeker")!;
  const near = [...a.nodes.values()].filter(x => a.movesFrom(x.id, "seeker").length).map(x => ({ x, d: Math.hypot(x.pos[0]-s.pos[0], x.pos[2]-s.pos[2], x.pos[1]-s.pos[1]) })).sort((p,q)=>p.d-q.d).slice(0,6);
  const ok = (pos: number[]) => sweep({ pos: pos as any, yaw: yawTo(pos, s.pos), dims: BODY.seeker }, [{ id: "m", samples: capsuleSamples(s.pos, BODY.hider.radius, bodyHeight(BODY.hider), pos as any) }], map.grid ?? map.boxes).length > 0;
  console.log(s.id.padEnd(16), s.quality?.padEnd(8), "stand", n.id.padEnd(14), n.pos.map(x=>x.toFixed(2)).join(","), "d", Math.hypot(n.pos[0]-s.pos[0], n.pos[2]-s.pos[2]).toFixed(2), "dy", (s.pos[1]-n.pos[1]).toFixed(2), ok(n.pos) ? "CATCH" : "miss", "| alt:", near.filter(z=>ok(z.x.pos)).map(z=>z.x.id+"@"+z.d.toFixed(1)).join(" "));
}
