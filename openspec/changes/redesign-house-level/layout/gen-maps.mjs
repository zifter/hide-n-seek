#!/usr/bin/env node
// Planning tool for the redesign-house-level change (not game code, no dependencies).
// Reads level-layout.json and writes ../maps/*.svg and metrics.md:
//  - structural checks (spots and nodes not inside solids, zones disjoint, neighbours symmetric,
//    gate tags consistent with zone tiers, nav connectivity per tier);
//  - a geometric router on occupancy grids (mouse 0.05 m + carrier rules, seeker 0.1 m; standing
//    bodies, there is no crouching since remove-crouch):
//    carry distance from every legal exit of every cheese spot to both holes per tier, and the
//    seeker's tour of all hiding spots per tier.
// This is a planning approximation. The implementation validator uses the shared physics and
// exact geometry (design D3).
// Usage: node gen-maps.mjs [--fast]   (--fast skips the seeker tour)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const raw = readFileSync(join(here, "level-layout.json"), "utf8");
const L = JSON.parse(raw);
const FAST = process.argv.includes("--fast");
const outDir = join(here, "..", "maps");
mkdirSync(outDir, { recursive: true });

const BODY = { mouse: { r: 0.16, h: 0.36 }, seeker: { r: 0.25, h: 1.0 } };
const SPEED = { walk: 3.0, carry: 2.25 };
const PICKUP = 0.7; // CHEESE.pickupRange
const SEEKING = { 2: 100, 3: 100, 4: 110, 5: 125, 6: 145, 7: 160, 8: 175, 9: 195, 10: 210 };
const INSPECT = L.metrics.inspectSeconds; // seconds to check one hiding spot by quality
const SPARE_TARGET = L.metrics.spareTarget;
const floors = Object.fromEntries(L.floors.map((f) => [f.id, f]));
const zoneById = Object.fromEntries(L.zones.map((z) => [z.id, z]));
const tiersOf = (players) => L.tiers.filter((t) => players >= t.players[0] && players <= t.players[1]).map((t) => t.id);
const TIERS = L.tiers.map((t) => t.id);
const opens = Object.fromEntries(L.tiers.map((t) => [t.id, new Set(t.opens)]));
// A gate is named after the zone class behind it and is open when the tier opens that class.
const gateOpen = (gate, tier) => !gate || opens[tier].has(gate);
const zoneOpen = (zid, tier) => opens[tier].has(zoneById[zid].tier);
const tiersOfZone = (zid) => TIERS.filter((t) => zoneOpen(zid, t));
const firstTierOfZone = (zid) => tiersOfZone(zid)[0];
const SEEK_NEW = L.metrics.seeking;
const md = [];
const issues = [];
const f1 = (x) => (x === undefined || !isFinite(x) ? "—" : x.toFixed(1));

// ---------------------------------------------------------------- structural checks
function solidBoxes(inst) {
  // Gameplay boxes of an instance (approximation of the compiler) in world space.
  if (!inst.solid) return [];
  const fy = floors[zoneById[inst.zone].floor].y;
  const [x0, z0, x1, z1] = inst.rect;
  const [y0, y1] = inst.y;
  const B = (a, b, c, d, lo, hi) => ({ min: [a, fy + lo, b], max: [c, fy + hi, d] });
  switch (inst.shape) {
    case "table": {
      const leg = 0.06;
      return [B(x0, z0, x1, z1, y1 - 0.05, y1), B(x0, z0, x0 + leg, z0 + leg, 0, y1), B(x1 - leg, z0, x1, z0 + leg, 0, y1), B(x0, z1 - leg, x0 + leg, z1, 0, y1), B(x1 - leg, z1 - leg, x1, z1, 0, y1)];
    }
    case "raised":
    case "hang":
      return [B(x0, z0, x1, z1, y0, y1)];
    case "shelves": {
      const out = (inst.levels || []).map((l) => B(x0, z0, x1, z1, l - 0.03, l));
      out.push(B(x0, z0, x1, z1, y1 - 0.03, y1));
      return out;
    }
    case "steps": {
      // stepped stack ascending toward +x (or +z when deeper in z), one box per level
      // stepped stack, one box per level, rising toward inst.ascend (default +x if narrower in x, else +z)
      const lv = inst.levels || [y1];
      const asc = inst.ascend || (x1 - x0 <= z1 - z0 ? "+x" : "+z");
      return lv.map((l, i) => {
        const t0 = i / lv.length;
        if (asc === "+x") return B(x0 + (x1 - x0) * t0, z0, x1, z1, 0, l);
        if (asc === "-x") return B(x0, z0, x1 - (x1 - x0) * t0, z1, 0, l);
        if (asc === "+z") return B(x0, z0 + (z1 - z0) * t0, x1, z1, 0, l);
        return B(x0, z0, x1, z1 - (z1 - z0) * t0, 0, l);
      });
    }
    default:
      return [B(x0, z0, x1, z1, y0, y1)];
  }
}
const allSolid = L.instances.flatMap((i) => solidBoxes(i).map((b) => ({ ...b, id: i.id })));
function insideSolid(p, r = BODY.mouse.r, h = BODY.mouse.h) {
  for (const b of allSolid) {
    if (b.max[1] <= p[1] + 1e-3 || b.min[1] >= p[1] + h - 1e-3) continue;
    const cx = Math.max(b.min[0], Math.min(p[0], b.max[0]));
    const cz = Math.max(b.min[2], Math.min(p[2], b.max[2]));
    if ((p[0] - cx) ** 2 + (p[2] - cz) ** 2 < (r - 0.01) ** 2) return b.id;
  }
  return null;
}
function supported(p, zid) {
  const fy = floors[zoneById[zid].floor].y;
  if (Math.abs(p[1] - fy) < 0.06) return true;
  for (const b of allSolid) {
    if (Math.abs(b.max[1] - p[1]) > 0.06) continue;
    if (p[0] >= b.min[0] - 0.12 && p[0] <= b.max[0] + 0.12 && p[2] >= b.min[2] - 0.12 && p[2] <= b.max[2] + 0.12) return true;
  }
  for (const s of L.stairs) {
    const [a, b, c, d] = s.rect;
    if (p[0] >= a && p[0] <= c && p[2] >= b && p[2] <= d) return true;
  }
  return false;
}
function zonesAt(p) {
  return L.zones.filter((z) => z.bounds.some((b) => p[0] >= b.min[0] && p[0] <= b.max[0] && p[2] >= b.min[2] && p[2] <= b.max[2] && p[1] >= b.min[1] - 0.01 && p[1] < b.max[1])).map((z) => z.id);
}
for (const s of L.spots) {
  const hit = insideSolid(s.pos);
  if (hit) issues.push(`spot ${s.id} overlaps solid ${hit}`);
  if (!supported(s.pos, s.zone)) issues.push(`spot ${s.id} has no support at y=${s.pos[1]}`);
  const zs = zonesAt(s.pos);
  if (zs.length !== 1 || zs[0] !== s.zone) issues.push(`spot ${s.id} is in zones [${zs}] but tagged ${s.zone}`);
}
for (const n of L.nav.nodes) {
  if (n.id.startsWith("s:")) continue;
  const hit = insideSolid(n.pos);
  if (hit) issues.push(`node ${n.id} overlaps solid ${hit}`);
  const zs = zonesAt(n.pos);
  if (zs.length !== 1 || zs[0] !== n.zone) issues.push(`node ${n.id} is in zones [${zs}] but tagged ${n.zone}`);
}
for (let i = 0; i < L.zones.length; i++)
  for (let j = i + 1; j < L.zones.length; j++)
    for (const a of L.zones[i].bounds)
      for (const b of L.zones[j].bounds) {
        const ov = [0, 1, 2].every((k) => Math.min(a.max[k], b.max[k]) - Math.max(a.min[k], b.min[k]) > 1e-6);
        if (ov) issues.push(`zones ${L.zones[i].id} and ${L.zones[j].id} overlap`);
      }
for (const z of L.zones) for (const n of z.neighbours) if (!zoneById[n].neighbours.includes(z.id)) issues.push(`neighbours not symmetric: ${z.id} -> ${n}`);
const nodeById = Object.fromEntries(L.nav.nodes.map((n) => [n.id, n]));
for (const m of L.nav.moves) {
  // A move that crosses from an earlier-tier zone into a later-tier zone must carry that tier's gate.
  // (one-way moves from a later tier back into an earlier one need no gate: their source is closed anyway)
  const [ca, cb] = [nodeById[m.from].zone, nodeById[m.to].zone].map((z) => zoneById[z].tier);
  if (ca === cb || cb === "core") continue;
  if (m.gate !== cb) issues.push(`move ${m.from}->${m.to} gate ${m.gate || "none"} but enters zone class ${cb}`);
}
function navAdj(tier, pred) {
  const adj = {};
  for (const n of L.nav.nodes) if (zoneOpen(n.zone, tier)) adj[n.id] = [];
  for (const m of L.nav.moves) if (adj[m.from] && adj[m.to] && gateOpen(m.gate, tier) && pred(m)) adj[m.from].push(m.to);
  return adj;
}
function reach(adj, s) {
  const seen = new Set([s]);
  const st = [s];
  while (st.length) for (const v of adj[st.pop()]) if (!seen.has(v)) (seen.add(v), st.push(v));
  return seen;
}
const navLines = [];
for (const t of TIERS) {
  const adj = navAdj(t, (m) => m.bodies.includes("mouse"));
  const ids = Object.keys(adj);
  const bad = ids.filter((a) => reach(adj, a).size !== ids.length);
  const cadj = navAdj(t, (m) => m.bodies.includes("mouse") && m.carrierOk);
  const holeNodes = L.spots.filter((s) => s.kind === "hole").map((s) => s.node);
  const cheeseBad = L.spots.filter((s) => s.kind === "cheese" && zoneOpen(s.zone, t)).filter((s) => !holeNodes.every((h) => reach(cadj, s.node).has(h)));
  navLines.push(`- Tier ${t}: ${ids.length} nav nodes; mouse graph strongly connected: ${bad.length ? "NO (" + bad.slice(0, 5).join(", ") + ")" : "yes"}; cheese spots reaching both holes by carrier-ok moves: ${cheeseBad.length ? "NO (" + cheeseBad.map((s) => s.id).join(", ") + ")" : "all"}`);
  if (bad.length || cheeseBad.length) issues.push(`nav connectivity fails in tier ${t}`);
}

// ---------------------------------------------------------------- occupancy grids
const EXT = { cellar: [-10.5, -1.5, 3.5, 10.5], ground: [-14.5, -8.5, 14.5, 20.5], upper: [-10.5, -8.5, 4.5, 6.5], attic: [-10.5, -8.5, 4.5, 6.5] };
const FLOOR_IDS = ["cellar", "ground", "upper", "attic"];
function cellOf(g, fid, x, z) {
  const F = g.floors[fid];
  const i = Math.min(F.W - 1, Math.max(0, Math.floor((x - F.x0) / g.res)));
  const j = Math.min(F.H - 1, Math.max(0, Math.floor((z - F.z0) / g.res)));
  return F.off + j * F.W + i;
}
function cellPos(g, k) {
  for (const fid of FLOOR_IDS) {
    const F = g.floors[fid];
    if (k >= F.off && k < F.off + F.W * F.H) {
      const r = k - F.off;
      return { fid, x: F.x0 + ((r % F.W) + 0.5) * g.res, z: F.z0 + (Math.floor(r / F.W) + 0.5) * g.res };
    }
  }
}
function buildGrid(body, res, tier) {
  const g = { res, body, tier, floors: {}, n: 0 };
  for (const fid of FLOOR_IDS) {
    const [x0, z0, x1, z1] = EXT[fid];
    const W = Math.round((x1 - x0) / res);
    const H = Math.round((z1 - z0) / res);
    g.floors[fid] = { x0, z0, W, H, off: g.n };
    g.n += W * H;
  }
  const blocked = new Uint8Array(g.n).fill(1);
  const fill = (fid, a, b, c, d, v) => {
    const F = g.floors[fid];
    const i0 = Math.max(0, Math.floor((a - F.x0) / res)), i1 = Math.min(F.W - 1, Math.ceil((c - F.x0) / res) - 1);
    const j0 = Math.max(0, Math.floor((b - F.z0) / res)), j1 = Math.min(F.H - 1, Math.ceil((d - F.z0) / res) - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) blocked[F.off + j * F.W + i] = v;
  };
  const B = BODY[body];
  for (const z of L.zones) if (zoneOpen(z.id, tier)) fill(z.floor, ...z.rect, 0);
  for (const z of L.zones) {
    const [a, b, c, d] = z.rect;
    const t = 0.1;
    fill(z.floor, a - t, b - t, c + t, b + t, 1);
    fill(z.floor, a - t, d - t, c + t, d + t, 1);
    fill(z.floor, a - t, b - t, a + t, d + t, 1);
    fill(z.floor, c - t, b - t, c + t, d + t, 1);
  }
  for (const o of L.openings) {
    if (!o.span || o.kind === "window") continue;
    const open = gateOpen(o.gate, tier);
    const [s0, s1] = o.span;
    if (o.kind === "gate") {
      if (!open) fill(o.floor, ...(o.wall === "z" ? [s0, o.at - 0.06, s1, o.at + 0.06] : [o.at - 0.06, s0, o.at + 0.06, s1]), 1);
      continue;
    }
    const t = 0.16;
    if (open) fill(o.floor, ...(o.wall === "z" ? [s0, o.at - t, s1, o.at + t] : [o.at - t, s0, o.at + t, s1]), 0);
  }
  for (const inst of L.instances) {
    if (!inst.solid) continue;
    const fid = zoneById[inst.zone].floor;
    const [y0, y1] = inst.y;
    let blocks;
    switch (inst.shape) {
      case "table":
        blocks = body === "mouse" ? false : y1 - 0.05 < B.h;
        break;
      case "raised":
      case "hang":
        blocks = y0 < B.h;
        break;
      case "shelves":
        blocks = (inst.levels?.[0] ?? 0) - 0.03 < B.h;
        break;
      case "steps":
        blocks = !((inst.levels?.[0] ?? 1) <= 0.3);
        break;
      default:
        blocks = !(y0 <= 0.001 && y1 <= 0.3) && y0 < B.h;
    }
    if (blocks) fill(fid, ...inst.rect, 1);
  }
  for (const s of L.stairs) {
    fill(s.floor, ...s.rect, 1);
    if (s.id === "st-main") fill("upper", ...s.rect, 1);
    if (s.id === "st-cellar") fill("cellar", ...s.rect, 1);
    if (s.id === "st-attic") fill("attic", ...s.rect, 1);
  }
  if (body === "seeker") {
    fill("attic", -10.5, -8.5, 4.5, -7.09, 1);
    fill("attic", -10.5, 5.09, 4.5, 6.5, 1);
  }
  const out = new Uint8Array(blocked);
  const R = B.r / res;
  const disk = [];
  for (let dj = -Math.ceil(R); dj <= Math.ceil(R); dj++) for (let di = -Math.ceil(R); di <= Math.ceil(R); di++) if (di * di + dj * dj <= R * R) disk.push([di, dj]);
  for (const fid of FLOOR_IDS) {
    const F = g.floors[fid];
    for (let j = 0; j < F.H; j++)
      for (let i = 0; i < F.W; i++) {
        const k = F.off + j * F.W + i;
        if (!blocked[k]) continue;
        const edge = (i > 0 && !blocked[k - 1]) || (i < F.W - 1 && !blocked[k + 1]) || (j > 0 && !blocked[k - F.W]) || (j < F.H - 1 && !blocked[k + F.W]);
        if (!edge) continue;
        for (const [di, dj] of disk) {
          const ii = i + di, jj = j + dj;
          if (ii >= 0 && jj >= 0 && ii < F.W && jj < F.H) out[F.off + jj * F.W + ii] = 1;
        }
      }
  }
  g.blocked = out;
  const P = [];
  const add = (fa, a, fb, b, cost, bodies, oneWay, gate, name) => {
    if (!bodies.includes(body) || !gateOpen(gate, tier)) return;
    const p = { a: cellOf(g, fa, a[0], a[1]), b: cellOf(g, fb, b[0], b[1]), cost, oneWay, name };
    for (const c of [p.a, p.b]) if (g.blocked[c]) issues.push(`${body} grid tier ${tier}: portal ${name} end blocked`);
    P.push(p);
  };
  add("ground", [-1.7, 5.5], "upper", [-1.7, 0.2], 4.8, ["mouse", "seeker"], false, "upper", "main stair");
  add("ground", [-2.9, 0.2], "cellar", [-2.9, 4.9], 4.2, ["mouse", "seeker"], false, null, "cellar stair");
  add("ground", [-9.64, 1.6], "cellar", [-9.55, 4.95], 4.2, ["mouse"], false, null, "pantry slot + crate stair");
  add("cellar", [-8.4, 5.6], "ground", [-8.4, 10.2], 4.3, ["mouse", "seeker"], false, "garden", "bulkhead");
  add("upper", [-5.4, 5.15], "attic", [-5.4, -0.2], 4.8, ["mouse", "seeker"], false, "attic", "attic stair");
  add("upper", [-9.49, 5.3], "ground", [-9.3, 5.3], 0.5, ["mouse"], true, "upper-west", "laundry chute");
  add("attic", [3.62, -7.2], "upper", [3.62, -7.2], 0.5, ["mouse"], true, "attic", "chimney chase (attic)");
  add("upper", [3.62, -6.55], "ground", [3.62, -6.55], 0.5, ["mouse"], true, "upper", "chimney chase (bedroom)");
  g.portals = P;
  return g;
}
function dijkstra(g, sources, reverse = false) {
  const dist = new Float64Array(g.n).fill(Infinity);
  const prev = new Int32Array(g.n).fill(-1);
  const hk = [], hd = [];
  const push = (k, d) => {
    hk.push(k); hd.push(d);
    let i = hk.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (hd[p] <= hd[i]) break;
      [hk[p], hk[i]] = [hk[i], hk[p]];
      [hd[p], hd[i]] = [hd[i], hd[p]];
      i = p;
    }
  };
  const pop = () => {
    const k = hk[0], d = hd[0];
    const lk = hk.pop(), ld = hd.pop();
    if (hk.length) {
      hk[0] = lk; hd[0] = ld;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < hk.length && hd[l] < hd[m]) m = l;
        if (r < hk.length && hd[r] < hd[m]) m = r;
        if (m === i) break;
        [hk[m], hk[i]] = [hk[i], hk[m]];
        [hd[m], hd[i]] = [hd[i], hd[m]];
        i = m;
      }
    }
    return [k, d];
  };
  const portalAt = new Map();
  const addP = (from, to, c) => (portalAt.get(from) || portalAt.set(from, []).get(from)).push([to, c]);
  for (const p of g.portals) {
    const [a, b] = reverse ? [p.b, p.a] : [p.a, p.b];
    addP(a, b, p.cost);
    if (!p.oneWay) addP(b, a, p.cost);
  }
  for (const [k, d0] of sources) if (!g.blocked[k] && d0 < dist[k]) ((dist[k] = d0), push(k, d0));
  const r = g.res, rd = r * Math.SQRT2;
  const fl = FLOOR_IDS.map((f) => g.floors[f]);
  while (hk.length) {
    const [k, d] = pop();
    if (d > dist[k]) continue;
    const F = fl.find((F) => k >= F.off && k < F.off + F.W * F.H);
    const loc = k - F.off, i = loc % F.W, j = Math.floor(loc / F.W);
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= F.W || jj >= F.H) continue;
        const kk = F.off + jj * F.W + ii;
        if (g.blocked[kk]) continue;
        if (di && dj && (g.blocked[F.off + j * F.W + ii] || g.blocked[F.off + jj * F.W + i])) continue;
        const nd = d + (di && dj ? rd : r);
        if (nd < dist[kk]) ((dist[kk] = nd), (prev[kk] = k), push(kk, nd));
      }
    for (const [kk, c] of portalAt.get(k) || []) {
      const nd = d + c;
      if (!g.blocked[kk] && nd < dist[kk]) ((dist[kk] = nd), (prev[kk] = k), push(kk, nd));
    }
  }
  return { dist, prev };
}
function discCells(g, fid, x, z, rad) {
  const out = [];
  for (let dz = -rad; dz <= rad + 1e-9; dz += g.res) for (let dx = -rad; dx <= rad + 1e-9; dx += g.res) if (dx * dx + dz * dz <= rad * rad) out.push(cellOf(g, fid, x + dx, z + dz));
  return out;
}

// ---------------------------------------------------------------- carry routes (all exits)
const spotsOf = (k) => L.spots.filter((s) => s.kind === k);
const holes = spotsOf("hole");
const cheese = spotsOf("cheese");
function exitSources(g, s) {
  const fid = zoneById[s.zone].floor;
  const rel = s.pos[1] - floors[fid].y;
  // Pickup: the hider may stand anywhere within PICKUP m (3D, feet to piece) of the piece.
  // Floor positions within range start at cost 0; on a raised surface the carrier walks from
  // the nearest legal pickup point to an edge and drops (cost = max(0, edge distance - PICKUP)).
  const floorSrc = discCells(g, fid, s.pos[0], s.pos[2], Math.sqrt(Math.max(0, PICKUP ** 2 - rel ** 2))).map((k) => [k, 0]);
  if (rel < 0.31) return floorSrc;
  const tops = L.instances.filter((i) => i.solid && i.shape !== "hang" && zoneById[i.zone].floor === fid);
  const topOf = (i) => (i.shape === "shelves" ? (i.levels || []).concat([i.y[1]]).reduce((a, b) => (Math.abs(b - rel) < Math.abs(a - rel) ? b : a)) : i.y[1]);
  const start = tops.find((i) => s.pos[0] >= i.rect[0] - 0.05 && s.pos[0] <= i.rect[2] + 0.05 && s.pos[2] >= i.rect[1] - 0.05 && s.pos[2] <= i.rect[3] + 0.05 && Math.abs(topOf(i) - rel) < 0.06);
  if (!start) {
    issues.push(`cheese ${s.id}: no supporting top found`);
    return [];
  }
  const group = [start];
  for (let changed = true; changed; ) {
    changed = false;
    for (const t of tops) {
      if (group.includes(t) || Math.abs(topOf(t) - rel) > 0.3) continue;
      if (group.some((u) => t.rect[0] <= u.rect[2] + 0.06 && t.rect[2] >= u.rect[0] - 0.06 && t.rect[1] <= u.rect[3] + 0.06 && t.rect[3] >= u.rect[1] - 0.06)) (group.push(t), (changed = true));
    }
  }
  const src = [];
  const m = BODY.mouse.r + 0.12;
  for (const u of group) {
    const [a, b, c, d] = u.rect;
    for (let x = a - m; x <= c + m; x += g.res)
      for (let z = b - m; z <= d + m; z += g.res) {
        if (x > a - 0.02 && x < c + 0.02 && z > b - 0.02 && z < d + 0.02) continue;
        const k = cellOf(g, fid, x, z);
        if (g.blocked[k]) continue;
        const cx = Math.max(a, Math.min(x, c)), cz = Math.max(b, Math.min(z, d));
        src.push([k, Math.max(0, Math.hypot(cx - s.pos[0], cz - s.pos[2]) - PICKUP)]);
      }
  }
  src.push(...floorSrc);
  s._group = group.map((u) => u.id);
  return src;
}
const carry = {};
const routePaths = [];
for (const t of TIERS) {
  const g = buildGrid("mouse", 0.05, t);
  const fields = holes.map((h) => dijkstra(g, discCells(g, zoneById[h.zone].floor, h.pos[0], h.pos[2], 0.5).map((k) => [k, 0]), true));
  for (const c of cheese) {
    if (!zoneOpen(c.zone, t)) continue;
    const src = exitSources(g, c);
    const res = fields.map((f) => {
      let best = Infinity, bk = -1;
      for (const [k, d0] of src) if (f.dist[k] + d0 < best) ((best = f.dist[k] + d0), (bk = k));
      return { d: best, k: bk };
    });
    carry[c.id + "|" + t] = res.map((r) => r.d);
    if (t === tiersOfZone(c.zone).slice(-1)[0]) {
      const hi = res[0].d <= res[1].d ? 0 : 1;
      const path = [];
      for (let k = res[hi].k, n = 0; k >= 0 && n < 200000; k = fields[hi].prev[k], n++) path.push(k);
      routePaths.push({ id: c.id, cells: path, g });
    }
  }
}
md.push("# Layout metrics (generated by layout/gen-maps.mjs)\n");
md.push(`Data hash (sha256 of level-layout.json, first 16 hex): \`${createHash("sha256").update(raw).digest("hex").slice(0, 16)}\`\n`);
md.push("## Carry distance from every legal exit (grid router)\n");
md.push("Mouse grid 0.05 m, carrier (r 0.16 m, h 0.36 m; no crouching): steps ≤ 0.3 m, under tables and raised furniture, through mouse gaps and one-way drops. Pickup from any legal position within the 0.7 m pickup range (3D, including from the floor next to a low surface); the carrier then leaves the surface by dropping off any edge of its surface group (tops within 0.3 m that touch). Distances in m; time at 2.25 m/s. Rule: nearest hole 10-40 m in every tier where the spot is open.\n");
md.push("| Spot | Opens in | " + TIERS.map((t) => `${t}: sunroom / cellar`).join(" | ") + " | nearest (s) |");
md.push("|---|---|" + TIERS.map(() => "---|").join("") + "---|");
for (const c of cheese) {
  const cells = TIERS.map((t) => (carry[c.id + "|" + t] ? carry[c.id + "|" + t].map(f1).join(" / ") : "closed"));
  const near = Math.min(...TIERS.flatMap((t) => carry[c.id + "|" + t] || []));
  md.push(`| ${c.id} | ${tiersOfZone(c.zone).join(", ")} | ${cells.join(" | ")} | ${(near / SPEED.carry).toFixed(1)} |`);
  for (const t of TIERS) {
    const r = carry[c.id + "|" + t];
    if (!r) continue;
    const n = Math.min(...r);
    if (!(n >= 10 && n <= 40)) issues.push(`${c.id} tier ${t}: nearest carry ${n.toFixed(1)} m outside 10-40 m`);
    if (r.some((x) => !isFinite(x))) issues.push(`${c.id} tier ${t}: a hole is unreachable for a carrier`);
  }
}
md.push("");

// ---------------------------------------------------------------- seeker hide tour per tier
const hides = spotsOf("hide");
const spawn = L.spots.find((s) => s.kind === "seekerSpawn");
md.push("## Seeker tour of every hiding spot (grid router)\n");
md.push(`Seeker grid 0.1 m (r 0.25 m, height 1.0 m, no crouching, no mouse gaps). A spot counts as checked from any seeker cell in the same room within 1.0 m (1.5 m for under and inside spots swept from the edge, 1.6 m for high spots checked from a perch), plus ${INSPECT.obvious} / ${INSPECT.clever} / ${INSPECT.risky} s per obvious / clever / risky spot. Tour: a continuous walk (the seeker really stands at one cell near each spot and walks on from there), the shortest of the 6 best planned orders (nearest neighbour from every first spot, improved by 2-opt and Or-opt on the set-to-set distances) walked continuously and a continuous greedy tour. "Spare" is the seeking time left after visiting every spot once, for the current D19 table and the proposed one (design D4); the target is at least ${SPARE_TARGET * 100}% of the seeking time, so the seeker can revisit, chase and react to pranks.\n`);
if (!FAST) {
  const tourByTier = {};
  const tourLines = [];
  for (const t of TIERS) {
    const g = buildGrid("seeker", 0.1, t);
    const open = hides.filter((h) => zoneOpen(h.zone, t));
    const pts = [spawn, ...open];
    const approach = pts.map((p) => {
      const rad = p === spawn ? 0.2 : p.tags?.includes("high") ? 1.6 : p.tags?.some((x) => x === "under" || x === "inside") ? 1.5 : 1.0;
      // only cells in the spot's own room (no checking through walls)
      const zr = zoneById[p.zone].rect;
      const cells = discCells(g, zoneById[p.zone].floor, p.pos[0], p.pos[2], rad).filter((k) => {
        if (g.blocked[k]) return false;
        const c = cellPos(g, k);
        return c.x >= zr[0] && c.x <= zr[2] && c.z >= zr[1] && c.z <= zr[3];
      });
      if (!cells.length) issues.push(`tier ${t}: the seeker cannot get within ${rad} m of ${p.id}`);
      return cells;
    });
    // Order by set-to-set distances (nearest neighbour + 2-opt), then walk it continuously:
    // the seeker moves to a real cell of each spot's approach set and continues from there.
    const D = pts.map((_, i) => {
      const f = dijkstra(g, approach[i].map((k) => [k, 0]));
      return pts.map((__, j) => approach[j].reduce((a, k) => Math.min(a, f.dist[k]), Infinity));
    });
    const unreachable = open.filter((_, j) => !isFinite(D[0][j + 1]));
    if (unreachable.length) issues.push(`tier ${t}: seeker cannot reach ${unreachable.map((h) => h.id).join(", ")}`);
    const cost = (a, b) => (isFinite(D[a][b]) ? D[a][b] : 60);
    let order = [0];
    const left = new Set(pts.map((_, i) => i).slice(1));
    while (left.size) {
      const cur = order[order.length - 1];
      let best = null;
      for (const j of left) if (best === null || cost(cur, j) < cost(cur, best)) best = j;
      order.push(best);
      left.delete(best);
    }
    const len = (o) => o.slice(1).reduce((a, j, i) => a + cost(o[i], j), 0);
    for (let improved = true; improved; ) {
      improved = false;
      for (let i = 1; i < order.length - 1; i++)
        for (let j = i + 1; j < order.length; j++) {
          const o2 = order.slice(0, i).concat(order.slice(i, j + 1).reverse(), order.slice(j + 1));
          if (len(o2) < len(order) - 1e-6) ((order = o2), (improved = true));
        }
    }
    const walkOrder = (o, log) => {
      let cur = approach[0][0], total = 0;
      for (const j of o.slice(1)) {
        const f = dijkstra(g, [[cur, 0]]);
        let bk = -1, bd = Infinity;
        for (const k of approach[j]) if (f.dist[k] < bd) ((bd = f.dist[k]), (bk = k));
        if (bk < 0) { total += 60; continue; }
        total += bd;
        cur = bk;
        if (log) log.push(`${pts[j].id} +${bd.toFixed(1)} = ${total.toFixed(1)}`);
      }
      return total;
    };
    // TOUR_DEBUG=<tier>: print the walked order with the length of every leg.
    if (process.env.TOUR_DEBUG === t) {
      const log = [];
      walkOrder(order, log);
      console.log(`tour ${t}:\n  ` + log.join("\n  "));
    }
    // More candidate orders (the seeker plans a good route): nearest neighbour from every first
    // spot, improved by 2-opt and Or-opt (move a run of 1-3 spots elsewhere) on the set-to-set
    // distances; the 6 shortest are walked continuously as well.
    const improve = (o) => {
      for (let improved = true; improved; ) {
        improved = false;
        for (let i = 1; i < o.length - 1; i++)
          for (let j = i + 1; j < o.length; j++) {
            const o2 = o.slice(0, i).concat(o.slice(i, j + 1).reverse(), o.slice(j + 1));
            if (len(o2) < len(o) - 1e-6) ((o = o2), (improved = true));
          }
        for (let seg = 1; seg <= 3; seg++)
          for (let i = 1; i + seg <= o.length; i++) {
            const run = o.slice(i, i + seg);
            const rest = o.slice(0, i).concat(o.slice(i + seg));
            for (let k = 1; k <= rest.length; k++) {
              if (k === i) continue;
              const o2 = rest.slice(0, k).concat(run, rest.slice(k));
              if (len(o2) < len(o) - 1e-6) ((o = o2), (improved = true));
            }
          }
      }
      return o;
    };
    const candidates = [order];
    for (let first = 1; first < pts.length; first++) {
      const o = [0, first];
      const lf = new Set(pts.map((_, i) => i).slice(1));
      lf.delete(first);
      while (lf.size) {
        const c = o[o.length - 1];
        let b = null;
        for (const j of lf) if (b === null || cost(c, j) < cost(c, b)) b = j;
        o.push(b);
        lf.delete(b);
      }
      candidates.push(improve(o));
    }
    candidates.sort((p, q) => len(p) - len(q));
    order = candidates[0];
    const continuousOrdered = Math.min(...candidates.slice(0, 6).map((o) => walkOrder(o)));
    // Greedy continuous tour: always walk to the nearest unvisited spot from the current cell.
    let cur = approach[0][0], greedy = 0;
    const rest = new Set(pts.map((_, i) => i).slice(1));
    while (rest.size) {
      const f = dijkstra(g, [[cur, 0]]);
      let bj = -1, bk = -1, bd = Infinity;
      for (const j of rest) for (const k of approach[j]) if (f.dist[k] < bd) ((bd = f.dist[k]), (bk = k), (bj = j));
      if (bj < 0) break;
      greedy += bd;
      cur = bk;
      rest.delete(bj);
    }
    const walk = Math.min(continuousOrdered, greedy);
    tourLines.push(`- Tier ${t}: set-to-set lower bound ${len(order).toFixed(0)} m (not walkable); continuous walk of that order ${continuousOrdered.toFixed(0)} m; continuous greedy ${greedy.toFixed(0)} m; used ${walk.toFixed(0)} m.`);
    tourByTier[t] = { n: open.length, walk, checks: open.reduce((a, h) => a + INSPECT[h.quality], 0) };
  }
  md.push(...tourLines, "");
  md.push("| Players | Tier | Spots | Tour (m) | Walk (s) | Checks (s) | Seeking D19 (s) | Spare D19 | Seeking proposed (s) | Spare proposed |");
  md.push("|---|---|---|---|---|---|---|---|---|---|");
  for (const p of [2, 3, 4, 5, 6, 7, 8, 9, 10])
    for (const t of tiersOf(p)) {
      const r = tourByTier[t];
      const walk = r.walk / SPEED.walk;
      const need = walk + r.checks;
      const sp = (S) => `${(S - need).toFixed(0)} s (${((100 * (S - need)) / S).toFixed(0)}%)`;
      md.push(`| ${p} | ${t} | ${r.n} | ${r.walk.toFixed(0)} | ${walk.toFixed(0)} | ${r.checks.toFixed(0)} | ${SEEKING[p]} | ${sp(SEEKING[p])} | ${SEEK_NEW[p]} | ${sp(SEEK_NEW[p])} |`);
      if (SEEK_NEW[p] - need < SPARE_TARGET * SEEK_NEW[p]) issues.push(`${p} players, tier ${t}: proposed spare below ${SPARE_TARGET * 100}%`);
    }
  md.push("");
}

md.push("## Structure\n");
md.push(...navLines);
md.push("");
const counts = {}, countsS = {};
for (const c of L.props) {
  counts[c.kind] = (counts[c.kind] || 0) + c.n;
  if (zoneOpen(c.zone, TIERS[0])) countsS[c.kind] = (countsS[c.kind] || 0) + c.n;
}
const d3 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const nearProps = L.props.filter((c) => d3(c.pos, spawn.pos) < 6).map((c) => c.id);
const q = { obvious: 0, clever: 0, risky: 0 };
for (const h of hides) q[h.quality]++;
md.push(`- Zones ${L.zones.length}; instances ${L.instances.length}; openings ${L.openings.length} (windows ${L.openings.filter((o) => o.kind === "window").length}); nav nodes ${L.nav.nodes.length}, directed moves ${L.nav.moves.length}`);
md.push(`- Hiding spots ${hides.length} (obvious ${q.obvious}, clever ${q.clever}, risky ${q.risky}); per tier: ${TIERS.map((t) => `${t} ${hides.filter((h) => zoneOpen(h.zone, t)).length}`).join(", ")}`);
md.push(`- Disguise props: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ")}; tier ${TIERS[0]}: ${Object.entries(countsS).map(([k, v]) => `${k} ${v}`).join(", ")}; clusters within 6 m of the seeker spawn: ${nearProps.join(", ") || "none"}`);
md.push(`- Lamps ${L.lamps.length}; doors ${L.openings.filter((o) => o.kind === "door").length}; cheese spots per tier: ${TIERS.map((t) => `${t} ${cheese.filter((c) => zoneOpen(c.zone, t)).length}`).join(", ")}`);
md.push("");
md.push("## Issues\n");
md.push(issues.length ? issues.map((i) => "- " + i).join("\n") : "None.");
writeFileSync(join(here, "metrics.md"), md.join("\n") + "\n");

// ---------------------------------------------------------------- SVG
const PX = 32;
const views = [
  { floor: "cellar", file: "floor-0-cellar.svg", title: "Cellar (y = -2.6 m), tier S+", box: [-10.6, -1.6, 10.6, 10.6] },
  { floor: "ground", file: "floor-1-ground-garden.svg", title: "Ground floor + garden (y = 0): house tier S+; garden + shed in garden rounds (LG, 9-10 players)", box: [-14.6, -8.6, 14.6, 20.6] },
  { floor: "upper", file: "floor-2-upper.svg", title: "Upper floor (y = 3.0 m): landing, bedroom, spare room tier M+; bathroom, sewing room in attic rounds (L)", box: [-10.6, -8.6, 10.6, 6.6] },
  { floor: "attic", file: "floor-3-attic.svg", title: "Attic (y = 6.0 m, ridge along z = -1): attic rounds (L, 9-10 players)", box: [-10.6, -8.6, 10.6, 6.6] },
];
const tierFill = { core: "#fbf6ec", upper: "#eef4fb", "upper-west": "#e3ecf8", garden: "#eef7e8", attic: "#f6effa" };
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const qColor = { obvious: "#2f6fdb", clever: "#8a3ffc", risky: "#e8590c" };
const propColor = { mug: "#d6336c", jar: "#0b7285", cactus: "#2b8a3e", book: "#5c3d99", slipper: "#c2255c" };
const heightFill = (top) => (top <= 0.3 ? "#e3d9c6" : top <= 0.65 ? "#c9b48f" : top <= 1.0 ? "#a88a5c" : "#7a6040");
for (const v of views) {
  const [x0, z0, x1, z1] = v.box;
  const W = (x1 - x0) * PX;
  const H = Math.max((z1 - z0) * PX, 880);
  const legendW = 340;
  const sx = (x) => ((x - x0) * PX).toFixed(1);
  const sz = (z) => ((z - z0) * PX + 40).toFixed(1);
  const o = [];
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W + legendW}" height="${H + 60}" viewBox="0 0 ${W + legendW} ${H + 60}" font-family="Helvetica, Arial, sans-serif"><style>text{paint-order:stroke;stroke:#fff;stroke-width:2.6px;stroke-linejoin:round} text.nh{stroke:none}</style>`);
  o.push(`<defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#8c7a5b" stroke-width="1.2"/></pattern><pattern id="eave" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><line x1="0" y1="0" x2="0" y2="8" stroke="#7f5fbf" stroke-width="1"/></pattern><marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#0c8599"/></marker><marker id="arrg" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#2b8a3e"/></marker></defs>`);
  o.push(`<rect x="0" y="0" width="${W + legendW}" height="${H + 60}" fill="#ffffff"/>`);
  o.push(`<text x="10" y="26" font-size="18" font-weight="bold">${esc(v.title)}</text>`);
  for (let x = Math.ceil(x0); x <= x1; x++) o.push(`<line x1="${sx(x)}" y1="${sz(z0)}" x2="${sx(x)}" y2="${sz(z1)}" stroke="${x % 5 === 0 ? "#d8d8d8" : "#f0f0f0"}"/>`);
  for (let z = Math.ceil(z0); z <= z1; z++) o.push(`<line x1="${sx(x0)}" y1="${sz(z)}" x2="${sx(x1)}" y2="${sz(z)}" stroke="${z % 5 === 0 ? "#d8d8d8" : "#f0f0f0"}"/>`);
  for (let x = Math.ceil(x0 / 5) * 5; x <= x1; x += 5) o.push(`<text x="${sx(x)}" y="${(Number(sz(z1)) + 14).toFixed(1)}" font-size="10" fill="#999" text-anchor="middle">x=${x}</text>`);
  for (let z = Math.ceil(z0 / 5) * 5; z <= z1; z += 5) o.push(`<text x="${(W + 4).toFixed(0)}" y="${sz(z)}" font-size="10" fill="#999">z=${z}</text>`);
  const zones = L.zones.filter((z) => z.floor === v.floor);
  for (const z of zones) {
    const [a, b, c, d] = z.rect;
    o.push(`<rect x="${sx(a)}" y="${sz(b)}" width="${((c - a) * PX).toFixed(1)}" height="${((d - b) * PX).toFixed(1)}" fill="${tierFill[z.tier]}" stroke="#333" stroke-width="${z.id === "garden" ? 2 : 5}" ${z.id === "garden" ? 'stroke-dasharray="10 5"' : ""}/>`);
  }
  if (v.floor === "attic") {
    const r = floors.attic.roof;
    const zs = (h) => ((r.ridgeH - h) / (r.ridgeH - r.eaveH)) * (r.eaveZ[1] - r.ridgeZ);
    const zn = (h) => ((r.ridgeH - h) / (r.ridgeH - r.eaveH)) * (r.ridgeZ - r.eaveZ[0]);
    for (const [za, zb, fill, label] of [
      [r.eaveZ[0], r.ridgeZ - zn(1.0), "url(#eave)", "roof < 1.0 m: mouse only (net from the 1.0 m line)"],
      [r.ridgeZ + zs(1.0), r.eaveZ[1], "url(#eave)", "roof < 1.0 m: mouse only (net from the 1.0 m line)"],
    ]) {
      o.push(`<rect x="${sx(-10)}" y="${sz(za)}" width="${(14 * PX).toFixed(1)}" height="${((zb - za) * PX).toFixed(1)}" fill="${fill}" opacity="0.8"/>`);
      o.push(`<text x="${sx(-9.8)}" y="${(Number(sz(za)) + 11).toFixed(1)}" font-size="9" fill="#5f3dc4">${esc(label)}</text>`);
    }
  }
  const stairsHere = L.stairs.filter((st) => st.floor === v.floor || (v.floor === "cellar" && ["st-cellar", "st-bulkhead"].includes(st.id)) || (v.floor === "upper" && st.id === "st-main") || (v.floor === "attic" && st.id === "st-attic"));
  for (const s of stairsHere) {
    const [a, b, c, d] = s.rect;
    o.push(`<rect x="${sx(a)}" y="${sz(b)}" width="${((c - a) * PX).toFixed(1)}" height="${((d - b) * PX).toFixed(1)}" fill="#dee2e6" stroke="#495057" stroke-width="1.5"/>`);
    for (let i = 1; i < s.steps; i++) {
      const z = b + ((d - b) * i) / s.steps;
      o.push(`<line x1="${sx(a)}" y1="${sz(z)}" x2="${sx(c)}" y2="${sz(z)}" stroke="#868e96" stroke-width="0.8"/>`);
    }
    const upZ = s.up === "N" ? b : d, loZ = s.up === "N" ? d : b, cx = (a + c) / 2, sgn = s.up === "N" ? 1 : -1;
    o.push(`<line x1="${sx(cx)}" y1="${sz(loZ - 0.3 * sgn)}" x2="${sx(cx)}" y2="${sz(upZ + 0.3 * sgn)}" stroke="#212529" stroke-width="1.5" marker-end="url(#arr)"/>`);
    o.push(`<text x="${(Number(sx(c)) + 3).toFixed(1)}" y="${sz((b + d) / 2)}" font-size="9" transform="rotate(90 ${(Number(sx(c)) + 3).toFixed(1)} ${sz((b + d) / 2)})">${esc(s.label)} ${s.from}→${s.to} m</text>`);
  }
  for (const f of L.instances.filter((ff) => zoneById[ff.zone].floor === v.floor)) {
    const [a, b, c, d] = f.rect;
    const w = ((c - a) * PX).toFixed(1), h = ((d - b) * PX).toFixed(1);
    let fill = heightFill(f.y[1]);
    let extra = "";
    if (f.shape === "table") extra = ' stroke-dasharray="3 2" fill-opacity="0.45"';
    if (f.shape === "raised") fill = "url(#hatch)";
    if (f.shape === "hang") extra = ' stroke-dasharray="1 2" fill-opacity="0.25"';
    if (f.shape === "bush") fill = "#8fbf6a";
    if (!f.solid) extra = ' stroke-dasharray="2 2" fill-opacity="0.15"';
    o.push(`<rect x="${sx(a)}" y="${sz(b)}" width="${w}" height="${h}" fill="${fill}" stroke="#5c4a2e" stroke-width="1"${extra}/>`);
    if (f.shape === "shelves" || f.shape === "steps") {
      const horiz = c - a > d - b;
      const n = (f.levels || []).length;
      for (let i = 1; i <= n; i++) {
        if (horiz) {
          const z = b + ((d - b) * i) / (n + 1);
          o.push(`<line x1="${sx(a)}" y1="${sz(z)}" x2="${sx(c)}" y2="${sz(z)}" stroke="#fff"/>`);
        } else {
          const x = a + ((c - a) * i) / (n + 1);
          o.push(`<line x1="${sx(x)}" y1="${sz(b)}" x2="${sx(x)}" y2="${sz(d)}" stroke="#fff"/>`);
        }
      }
    }
    if (f.tags?.includes("perch")) o.push(`<circle cx="${sx(c)}" cy="${sz(b)}" r="4" fill="#c92a2a"/>`);
    if (f.tags?.includes("landmark")) o.push(`<text x="${sx(a)}" y="${(Number(sz(b)) - 2).toFixed(1)}" font-size="11">★</text>`);
    if (f.label) {
      const vert = d - b > (c - a) * 1.8 && d - b > 1.2;
      const cx = sx((a + c) / 2), cz = sz((b + d) / 2);
      o.push(`<text x="${cx}" y="${cz}" font-size="8.5" text-anchor="middle" dominant-baseline="middle"${vert ? ` transform="rotate(-90 ${cx} ${cz})"` : ""}>${esc(f.label)}</text>`);
    }
  }
  for (const op of L.openings.filter((oo) => oo.floor === v.floor)) {
    const col = { door: "#8b5a2b", arch: "#adb5bd", mouseGap: "#2b8a3e", gate: "#c92a2a", floorSlot: "#2b8a3e", chute: "#9c36b5", window: "#74c0fc" }[op.kind];
    if (op.rect) {
      const [a, b, c, d] = op.rect;
      o.push(`<rect x="${sx(a)}" y="${sz(b)}" width="${((c - a) * PX).toFixed(1)}" height="${((d - b) * PX).toFixed(1)}" fill="#fff" stroke="${col}" stroke-width="2.5" ${op.kind === "chute" ? 'stroke-dasharray="2 2"' : ""}/>`);
      continue;
    }
    const [s0, s1] = op.span;
    const pts = op.wall === "z" ? [sx(s0), sz(op.at), sx(s1), sz(op.at)] : [sx(op.at), sz(s0), sx(op.at), sz(s1)];
    if (op.kind === "window") {
      o.push(`<line x1="${pts[0]}" y1="${pts[1]}" x2="${pts[2]}" y2="${pts[3]}" stroke="${col}" stroke-width="3"/>`);
      continue;
    }
    if (op.kind !== "gate") o.push(`<line x1="${pts[0]}" y1="${pts[1]}" x2="${pts[2]}" y2="${pts[3]}" stroke="#fff" stroke-width="7"/>`);
    o.push(`<line x1="${pts[0]}" y1="${pts[1]}" x2="${pts[2]}" y2="${pts[3]}" stroke="${col}" stroke-width="${op.kind === "mouseGap" ? 4 : 3}" ${op.kind === "arch" ? 'stroke-dasharray="4 3"' : ""}/>`);
    if (op.gate) {
      const mx = (Number(pts[0]) + Number(pts[2])) / 2, my = (Number(pts[1]) + Number(pts[3])) / 2;
      o.push(`<rect x="${(mx - 10).toFixed(1)}" y="${(my - 18).toFixed(1)}" width="20" height="13" rx="3" fill="#c92a2a"/><text x="${mx.toFixed(1)}" y="${(my - 8).toFixed(1)}" font-size="9" fill="#fff" text-anchor="middle" class="nh">${{ upper: "M+", "upper-west": "L", attic: "L", garden: "LG" }[op.gate] || op.gate}</text>`);
    }
  }
  for (const s of L.sightlines.filter((ss) => ss.floor === v.floor)) {
    o.push(`<polyline points="${s.pts.map(([x, z]) => `${sx(x)},${sz(z)}`).join(" ")}" fill="none" stroke="#e03131" stroke-width="1.2" stroke-dasharray="8 4" opacity="0.7"/>`);
    const [x, z] = s.pts[0];
    o.push(`<text x="${(Number(sx(x)) + 4).toFixed(1)}" y="${(Number(sz(z)) - 4).toFixed(1)}" font-size="9" fill="#e03131">${esc(s.label)}</text>`);
  }
  for (const rp of routePaths) {
    let seg = [];
    const flush = () => {
      if (seg.length > 1) o.push(`<polyline points="${seg.join(" ")}" fill="none" stroke="#f08c00" stroke-width="2.5" stroke-dasharray="1 4" stroke-linecap="round" opacity="0.9"/>`);
      seg = [];
    };
    for (let i = 0; i < rp.cells.length; i += 4) {
      const p = cellPos(rp.g, rp.cells[i]);
      if (p.fid !== v.floor) {
        flush();
        continue;
      }
      seg.push(`${sx(p.x)},${sz(p.z)}`);
    }
    flush();
  }
  for (const r of L.routes.filter((rr) => rr.floor === v.floor)) {
    if (r.kind === "drop") {
      const [x, z] = r.pts[0];
      o.push(`<circle cx="${sx(x)}" cy="${sz(z)}" r="7" fill="none" stroke="#9c36b5" stroke-width="2"/><text x="${sx(x)}" y="${(Number(sz(z)) + 3).toFixed(1)}" font-size="9" fill="#9c36b5" text-anchor="middle">↓</text>`);
      o.push(`<text x="${(Number(sx(x)) + 9).toFixed(1)}" y="${(Number(sz(z)) - 6).toFixed(1)}" font-size="8.5" fill="#9c36b5">${esc(r.label)}</text>`);
      continue;
    }
    const col = r.kind === "mouse" ? "#2b8a3e" : "#0c8599";
    o.push(`<polyline points="${r.pts.map(([x, z]) => `${sx(x)},${sz(z)}`).join(" ")}" fill="none" stroke="${col}" stroke-width="2.2" marker-end="url(#${r.kind === "mouse" ? "arrg" : "arr"})" ${r.kind === "mouse" ? 'stroke-dasharray="4 2"' : ""}/>`);
    if (r.label) {
      const [x, z] = r.pts[r.pts.length - 1];
      o.push(`<text x="${(Number(sx(x)) + 4).toFixed(1)}" y="${(Number(sz(z)) + 11).toFixed(1)}" font-size="8.5" fill="${col}">${esc(r.label)}</text>`);
    }
  }
  for (const c of L.chokepoints.filter((cc) => cc.floor === v.floor)) {
    const [x, z] = c.at;
    o.push(`<g stroke="#c92a2a" stroke-width="2.5"><line x1="${sx(x - 0.25)}" y1="${sz(z - 0.25)}" x2="${sx(x + 0.25)}" y2="${sz(z + 0.25)}"/><line x1="${sx(x - 0.25)}" y1="${sz(z + 0.25)}" x2="${sx(x + 0.25)}" y2="${sz(z - 0.25)}"/></g>`);
  }
  const fy = floors[v.floor].y;
  const onFloor = (s) => zoneById[s.zone].floor === v.floor;
  for (const h of hides.filter(onFloor)) {
    const [x, , z] = h.pos;
    const col = qColor[h.quality];
    if (h.quality === "obvious") o.push(`<circle cx="${sx(x)}" cy="${sz(z)}" r="5.5" fill="${col}" fill-opacity="0.85" stroke="#fff"/>`);
    else if (h.quality === "clever") o.push(`<rect x="${(Number(sx(x)) - 5).toFixed(1)}" y="${(Number(sz(z)) - 5).toFixed(1)}" width="10" height="10" fill="${col}" fill-opacity="0.85" stroke="#fff" transform="rotate(45 ${sx(x)} ${sz(z)})"/>`);
    else o.push(`<polygon points="${sx(x)},${(Number(sz(z)) - 7).toFixed(1)} ${(Number(sx(x)) + 6).toFixed(1)},${(Number(sz(z)) + 5).toFixed(1)} ${(Number(sx(x)) - 6).toFixed(1)},${(Number(sz(z)) + 5).toFixed(1)}" fill="${col}" fill-opacity="0.85" stroke="#fff"/>`);
  }
  for (const p of L.props.filter(onFloor)) {
    const [x, , z] = p.pos;
    const t = `${p.kind}×${p.n}`;
    o.push(`<rect x="${(Number(sx(x)) - 2).toFixed(1)}" y="${(Number(sz(z)) - 16).toFixed(1)}" width="${(t.length * 5.4 + 6).toFixed(1)}" height="12" rx="6" fill="${propColor[p.kind]}" opacity="0.9"/><text x="${(Number(sx(x)) + 1).toFixed(1)}" y="${(Number(sz(z)) - 7).toFixed(1)}" font-size="9" fill="#fff" class="nh">${t}</text>`);
  }
  for (const l of L.lamps.filter(onFloor)) o.push(`<circle cx="${sx(l.pos[0])}" cy="${sz(l.pos[2])}" r="4" fill="#fcc419" stroke="#e67700"/>`);
  cheese.forEach((c, i) => {
    if (!onFloor(c)) return;
    const [x, y, z] = c.pos;
    o.push(`<polygon points="${(Number(sx(x)) - 9).toFixed(1)},${(Number(sz(z)) + 7).toFixed(1)} ${(Number(sx(x)) + 9).toFixed(1)},${(Number(sz(z)) + 7).toFixed(1)} ${(Number(sx(x)) + 9).toFixed(1)},${(Number(sz(z)) - 3).toFixed(1)}" fill="#ffd43b" stroke="#e67700" stroke-width="1.5"/>`);
    o.push(`<text x="${(Number(sx(x)) + 11).toFixed(1)}" y="${(Number(sz(z)) + 6).toFixed(1)}" font-size="10" font-weight="bold" fill="#e67700">C${i + 1} (${(y - fy).toFixed(2)} m)</text>`);
  });
  for (const h of holes.filter(onFloor)) {
    const [x, , z] = h.pos;
    o.push(`<circle cx="${sx(x)}" cy="${sz(z)}" r="${0.5 * PX}" fill="none" stroke="#000" stroke-dasharray="3 2"/><circle cx="${sx(x)}" cy="${sz(z)}" r="7" fill="#000"/><text x="${(Number(sx(x)) - 10).toFixed(1)}" y="${(Number(sz(z)) - 18).toFixed(1)}" font-size="10" font-weight="bold" text-anchor="end">${esc(h.id)}</text>`);
  }
  if (onFloor(spawn)) {
    const [x, , z] = spawn.pos;
    const s = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 4 : 10, a = (Math.PI * i) / 5 - Math.PI / 2;
      s.push(`${(Number(sx(x)) + r * Math.cos(a)).toFixed(1)},${(Number(sz(z)) + r * Math.sin(a)).toFixed(1)}`);
    }
    o.push(`<polygon points="${s.join(" ")}" fill="#c92a2a"/><circle cx="${sx(x)}" cy="${sz(z)}" r="${6 * PX}" fill="none" stroke="#c92a2a" stroke-dasharray="2 4" opacity="0.6"/><text x="${(Number(sx(x)) + 12).toFixed(1)}" y="${(Number(sz(z)) + 4).toFixed(1)}" font-size="10" fill="#c92a2a" font-weight="bold">SEEKER (6 m: no props)</text>`);
  }
  for (const p of spotsOf("hiderSpawn").filter(onFloor)) o.push(`<circle cx="${sx(p.pos[0])}" cy="${sz(p.pos[2])}" r="6" fill="#37b24d" stroke="#fff"/><text x="${sx(p.pos[0])}" y="${(Number(sz(p.pos[2])) + 3).toFixed(1)}" font-size="8" fill="#fff" text-anchor="middle" class="nh">${p.id.split("-").pop()}</text>`);
  for (const z of zones) {
    const [a, b] = z.rect;
    o.push(`<text x="${sx(a + 0.15)}" y="${(Number(sz(b)) + 14).toFixed(1)}" font-size="12.5" font-weight="bold" fill="#343a40">${esc(z.name.en)}</text>`);
    o.push(`<text x="${sx(a + 0.15)}" y="${(Number(sz(b)) + 26).toFixed(1)}" font-size="10" fill="#495057">${esc(z.name.ru)}</text>`);
  }
  const lx = W + 14;
  let ly = 60;
  const leg = (svg, text) => {
    o.push(svg.replace(/LX/g, String(lx)).replace(/LY/g, String(ly)));
    o.push(`<text x="${lx + 26}" y="${ly + 4}" font-size="11">${esc(text)}</text>`);
    ly += 19;
  };
  o.push(`<text x="${lx}" y="${ly - 14}" font-size="13" font-weight="bold">Legend (1 grid cell = 1 m)</text>`);
  leg(`<rect x="LX" y="${ly - 6}" width="18" height="10" fill="#e3d9c6" stroke="#5c4a2e"/>`, "top ≤ 0.30 m (step, carrier OK)");
  leg(`<rect x="LX" y="${ly - 6}" width="18" height="10" fill="#c9b48f" stroke="#5c4a2e"/>`, "top 0.31-0.65 m (one hop)");
  leg(`<rect x="LX" y="${ly - 6}" width="18" height="10" fill="#a88a5c" stroke="#5c4a2e"/>`, "top 0.66-1.0 m (needs a step)");
  leg(`<rect x="LX" y="${ly - 6}" width="18" height="10" fill="#7a6040" stroke="#5c4a2e"/>`, "top > 1.0 m (risky / unreachable)");
  leg(`<rect x="LX" y="${ly - 6}" width="18" height="10" fill="#c9b48f" fill-opacity="0.45" stroke="#5c4a2e" stroke-dasharray="3 2"/>`, "table / chair: walk under");
  leg(`<rect x="LX" y="${ly - 6}" width="18" height="10" fill="url(#hatch)" stroke="#5c4a2e"/>`, "raised: ≥ 0.45 m gap, net-sweepable from the edge");
  leg(`<rect x="LX" y="${ly - 6}" width="18" height="10" fill="#e3d9c6" fill-opacity="0.25" stroke="#5c4a2e" stroke-dasharray="1 2"/>`, "hanging (coats, sheets, shelf)");
  leg(`<circle cx="${lx + 9}" cy="${ly - 1}" r="4" fill="#c92a2a"/>`, "seeker perch");
  leg(`<line x1="LX" y1="LY" x2="${lx + 18}" y2="LY" stroke="#8b5a2b" stroke-width="3"/>`, "door (ghost prank target)");
  leg(`<line x1="LX" y1="LY" x2="${lx + 18}" y2="LY" stroke="#adb5bd" stroke-width="3" stroke-dasharray="4 3"/>`, "archway");
  leg(`<line x1="LX" y1="LY" x2="${lx + 18}" y2="LY" stroke="#74c0fc" stroke-width="3"/>`, "window (glass blocks the net)");
  leg(`<line x1="LX" y1="LY" x2="${lx + 18}" y2="LY" stroke="#2b8a3e" stroke-width="4"/>`, "mouse-only gap 0.40-0.44 m");
  leg(`<rect x="LX" y="${ly - 8}" width="18" height="13" rx="3" fill="#c92a2a"/>`, "gate (named after the zone class behind it)");
  leg(`<polyline points="LX,LY ${lx + 18},LY" stroke="#0c8599" stroke-width="2.2" marker-end="url(#arr)"/>`, "climb route (heights in m)");
  leg(`<polyline points="LX,LY ${lx + 18},LY" stroke="#2b8a3e" stroke-width="2.2" stroke-dasharray="4 2" marker-end="url(#arrg)"/>`, "mouse-only route");
  leg(`<circle cx="${lx + 9}" cy="${ly - 1}" r="6" fill="none" stroke="#9c36b5" stroke-width="2"/>`, "one-way drop (chute / gap)");
  leg(`<line x1="LX" y1="LY" x2="${lx + 18}" y2="LY" stroke="#f08c00" stroke-width="2.5" stroke-dasharray="1 4" stroke-linecap="round"/>`, "shortest carry route (computed, tier L)");
  leg(`<line x1="LX" y1="LY" x2="${lx + 18}" y2="LY" stroke="#e03131" stroke-dasharray="8 4"/>`, "long sightline for the seeker");
  leg(`<g stroke="#c92a2a" stroke-width="2.5"><line x1="LX" y1="${ly - 6}" x2="${lx + 12}" y2="${ly + 6}"/><line x1="LX" y1="${ly + 6}" x2="${lx + 12}" y2="${ly - 6}"/></g>`, "chokepoint");
  leg(`<circle cx="${lx + 9}" cy="${ly - 1}" r="5.5" fill="${qColor.obvious}"/>`, "hiding spot: obvious");
  leg(`<rect x="${lx + 4}" y="${ly - 6}" width="10" height="10" fill="${qColor.clever}" transform="rotate(45 ${lx + 9} ${ly - 1})"/>`, "hiding spot: clever");
  leg(`<polygon points="${lx + 9},${ly - 8} ${lx + 15},${ly + 4} ${lx + 3},${ly + 4}" fill="${qColor.risky}"/>`, "hiding spot: risky (high, visible)");
  leg(`<rect x="LX" y="${ly - 8}" width="22" height="12" rx="6" fill="#0b7285"/>`, "disguise prop cluster (kind × count)");
  leg(`<circle cx="${lx + 9}" cy="${ly - 1}" r="4" fill="#fcc419" stroke="#e67700"/>`, "lamp (ghost prank target)");
  leg(`<polygon points="${lx},${ly + 6} ${lx + 18},${ly + 6} ${lx + 18},${ly - 4}" fill="#ffd43b" stroke="#e67700"/>`, "cheese spot (height above floor)");
  leg(`<circle cx="${lx + 9}" cy="${ly - 1}" r="7" fill="#000"/>`, "mouse hole (dashed: 0.5 m zone)");
  leg(`<polygon points="${lx + 9},${ly - 9} ${lx + 12},${ly - 2} ${lx + 18},${ly - 2} ${lx + 13},${ly + 2} ${lx + 15},${ly + 9} ${lx + 9},${ly + 5} ${lx + 3},${ly + 9} ${lx + 5},${ly + 2} ${lx},${ly - 2} ${lx + 6},${ly - 2}" fill="#c92a2a"/>`, "seeker spawn");
  leg(`<circle cx="${lx + 9}" cy="${ly - 1}" r="6" fill="#37b24d"/>`, "hider spawn (numbered)");
  leg(`<text x="LX" y="${ly + 4}" font-size="12">★</text>`, "landmark (art focus)");
  ly += 6;
  for (const line of ["Room fill: beige = tier S, blue = upper floor,", "darker blue = bathroom + sewing (L), lilac = attic (L), green = garden + shed (LG).", "Mouse: r 0.16, h 0.36, jump ≈0.7 m (no crouching).", "Seeker: r 0.25, h 1.0, net from the chest 0.7 m.", "Net: 1.8 m (+0.3), 90° (+20°), feet −0.2…+1.0 m."]) {
    o.push(`<text x="${lx}" y="${ly}" font-size="10" fill="#555">${esc(line)}</text>`);
    ly += 13;
  }
  o.push(`</svg>`);
  writeFileSync(join(outDir, v.file), o.join("\n"));
}
console.log(readFileSync(join(here, "metrics.md"), "utf8"));
