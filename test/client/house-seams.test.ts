// No two shells of the house draw a face in the same place: the picture would flicker between them.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { Manifest } from "../../src/client/scene/assets";
import { houseOf, wholeHouse } from "../../src/shared/maps/house";
import { HOUSE_VARIANTS } from "../../src/shared/maps/house-variants";
import type { Placement } from "../../src/shared/maps/types";

type Point = [number, number, number];
interface Face {
  /** The direction it looks along: an axis and a sign. */
  way: string;
  axis: number;
  /** Where it lies on that axis. */
  at: number;
  /** Its corners on the other two axes, counterclockwise. */
  corners: [number, number][];
  /** What the corners span: from, from, to, to. */
  span: number[];
}

const manifest = JSON.parse(readFileSync("public/assets/manifest.json", "utf8")) as Manifest;
/** Faces closer than this look the same to the depth buffer from across a room, m. */
const NEAR = 0.0005;
/** Two pieces that share less than this in all only touch, m². */
const AREA = 0.00002;

/** The triangles of a model that lie square to an axis, in the house. Only those of two models can fall together. */
function faces(p: Placement): Face[] {
  const file = readFileSync(`public/assets/${manifest.assets[p.asset]!.file}`);
  const end = 20 + file.readUInt32LE(12);
  const doc = JSON.parse(file.toString("utf8", 20, end));
  const read = (id: number, n: number): number[][] => {
    const a = doc.accessors[id];
    const v = doc.bufferViews[a.bufferView];
    const size = a.componentType === 5126 ? 4 : 2;
    const from = end + 8 + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const step = v.byteStride ?? size * n;
    const one = (at: number) => (size === 4 ? file.readFloatLE(at) : file.readUInt16LE(at));
    return Array.from({ length: a.count }, (_, i) => Array.from({ length: n }, (_, k) => one(from + i * step + k * size)));
  };
  const [c, s] = [Math.cos(p.yaw), Math.sin(p.yaw)];
  const out: Face[] = [];
  for (const q of doc.meshes[0].primitives) {
    // The file's z points the other way than the game's.
    const at = read(q.attributes.POSITION, 3).map(([x, y, z]): Point => [p.pos[0] + x! * c - z! * s, p.pos[1] + y!, p.pos[2] - z! * c - x! * s]);
    const index = read(q.indices, 1).flat();
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, d] = [at[index[i]!]!, at[index[i + 1]!]!, at[index[i + 2]!]!];
      const [u, v] = [b.map((x, k) => x - a[k]!), d.map((x, k) => x - a[k]!)];
      const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
      const length = Math.hypot(...n);
      const axis = n.findIndex((x) => Math.abs(x) > 0.9999 * length);
      if (length < 1e-9 || axis < 0) continue;
      const corners = [a, b, d].map((r): [number, number] => [r[(axis + 1) % 3]!, r[(axis + 2) % 3]!]);
      if (n[axis]! < 0) corners.reverse();
      const [us, vs] = [corners.map((r) => r[0]), corners.map((r) => r[1])];
      const span = [Math.min(...us), Math.min(...vs), Math.max(...us), Math.max(...vs)];
      out.push({ way: (n[axis]! < 0 ? "-" : "+") + "xyz"[axis], axis, at: a[axis]!, corners, span });
    }
  }
  return out;
}

/** The part of `a` inside the convex `b`. */
function common(a: [number, number][], b: [number, number][]): [number, number][] {
  let rest = a;
  for (let i = 0; i < b.length && rest.length; i++) {
    const [p, q] = [b[i]!, b[(i + 1) % b.length]!];
    const side = ([x, y]: [number, number]) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
    rest = rest.flatMap((r, k) => {
      const next = rest[(k + 1) % rest.length]!;
      const [d, e] = [side(r), side(next)];
      const cut: [number, number][] = d >= 0 ? [r] : [];
      if (d >= 0 !== e >= 0) cut.push([r[0] + ((next[0] - r[0]) * d) / (d - e), r[1] + ((next[1] - r[1]) * d) / (d - e)]);
      return cut;
    });
  }
  return rest;
}
const area = (c: [number, number][]) => c.reduce((sum, [x, y], i) => sum + (x * c[(i + 1) % c.length]![1] - c[(i + 1) % c.length]![0] * y) / 2, 0);

const known = new Map<string, Map<string, Face[]>>();
/** The faces of a piece by their plane. */
function planes(p: Placement): Map<string, Face[]> {
  const key = `${p.slot} ${p.pos}`;
  let out = known.get(key);
  if (!out) {
    known.set(key, (out = new Map()));
    for (const f of faces(p)) {
      const plane = `${f.way} ${Math.floor(f.at / NEAR)}`;
      out.set(plane, [...(out.get(plane) ?? []), f]);
    }
  }
  return out;
}

const compared = new Map<string, string[]>();
/** Where the faces of two pieces fall together. */
function doubled(a: Placement, b: Placement): string[] {
  const key = `${a.slot} ${b.slot}`;
  let out = compared.get(key);
  if (out) return out;
  compared.set(key, (out = []));
  const [mine, others] = [planes(a), planes(b)];
  let total = 0;
  const [lo, hi]: [Point, Point] = [
    [Infinity, Infinity, Infinity],
    [-Infinity, -Infinity, -Infinity],
  ];
  for (const [plane, list] of mine) {
    const [way, at] = plane.split(" ") as [string, string];
    const near = [-1, 0, 1].flatMap((d) => others.get(`${way} ${Number(at) + d}`) ?? []);
    for (const f of near.length ? list : []) {
      for (const g of near) {
        if (Math.abs(f.at - g.at) > NEAR || f.span[2]! <= g.span[0]! || g.span[2]! <= f.span[0]! || f.span[3]! <= g.span[1]! || g.span[3]! <= f.span[1]!) continue;
        const shared = common(f.corners, g.corners);
        const size = shared.length > 2 ? area(shared) : 0;
        if (size < 1e-9) continue;
        total += size;
        for (const [u, v] of shared) {
          const q = [0, 0, 0] as Point;
          [q[f.axis], q[(f.axis + 1) % 3], q[(f.axis + 2) % 3]] = [f.at, u, v];
          q.forEach((c, k) => ((lo[k] = Math.min(lo[k]!, c)), (hi[k] = Math.max(hi[k]!, c))));
        }
      }
    }
  }
  if (total > AREA) out.push(`${a.slot} and ${b.slot}: ${(total * 1e4).toFixed(1)} cm² between ${lo.map((c) => c.toFixed(3))} and ${hi.map((c) => c.toFixed(3))}`);
  return out;
}

it("no two shells draw a face in the same place", () => {
  const found = new Set<string>();
  for (const map of [wholeHouse(), ...HOUSE_VARIANTS.map(houseOf)]) {
    const shells = map.placements.filter((p) => manifest.assets[p.asset]?.file.startsWith("room/") && p.asset.startsWith("house/"));
    shells.forEach((a, i) => shells.slice(i + 1).forEach((b) => doubled(a, b).forEach((x) => found.add(x))));
  }
  expect([...found]).toEqual([]);
});
