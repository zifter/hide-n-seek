// Mesh building helpers for the in-repo generators (rich-house-art D2, D6, D7): flat-shaded,
// vertex-colored low-poly geometry in the toy-diorama style (chunky, softly bevelled shapes).
// Deterministic: no randomness except a seeded generator. Own work, MIT.

export type V3 = [number, number, number];

export interface GenMesh {
  positions: number[];
  normals: number[];
  colors: number[];
  indices: number[];
  /** Emissive parts (lamp bulb) are a separate mesh. */
  emissive?: boolean;
}

export const hex = (c: number): V3 => {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; // sRGB -> linear (glTF vertex colors are linear)
  };
  return [f((c >> 16) & 255), f((c >> 8) & 255), f(c & 255)];
};

export class Builder {
  m: GenMesh = { positions: [], normals: [], colors: [], indices: [] };
  private v(p: V3, n: V3, c: V3): number {
    const i = this.m.positions.length / 3;
    this.m.positions.push(...p);
    this.m.normals.push(...n);
    this.m.colors.push(c[0], c[1], c[2], 1);
    return i;
  }
  quad(a: V3, b: V3, c: V3, d: V3, n: V3, col: V3): void {
    const i = this.v(a, n, col), j = this.v(b, n, col), k = this.v(c, n, col), l = this.v(d, n, col);
    this.m.indices.push(i, j, k, i, k, l);
  }
  box(min: V3, max: V3, col: number | ((face: string) => number)): void {
    const [x0, y0, z0] = min;
    const [x1, y1, z1] = max;
    const c = (f: string) => hex(typeof col === "number" ? col : col(f));
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], c("front"));
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], c("back"));
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], c("left"));
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], c("right"));
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], c("top"));
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], c("bottom"));
  }
  /** Cylinder (or frustum) around y; colour per ring band via `col(t)` with t in [0,1] of height. */
  cylinder(cx: number, cz: number, y0: number, y1: number, r0: number, r1: number, seg: number, col: number | ((t: number, a: number) => number), bands = 1, caps = true): void {
    const c = (t: number, a: number) => hex(typeof col === "number" ? col : col(t, a));
    for (let b = 0; b < bands; b++) {
      const ta = b / bands;
      const tb = (b + 1) / bands;
      const ya = y0 + (y1 - y0) * ta;
      const yb = y0 + (y1 - y0) * tb;
      const ra = r0 + (r1 - r0) * ta;
      const rb = r0 + (r1 - r0) * tb;
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2;
        const a1 = ((i + 1) / seg) * Math.PI * 2;
        const am = (a0 + a1) / 2;
        const n: V3 = [Math.sin(am), (r0 - r1) / Math.max(1e-6, y1 - y0) * 0.5, Math.cos(am)];
        const l = Math.hypot(...n);
        const col0 = c((ta + tb) / 2, am);
        this.quad([cx + Math.sin(a0) * ra, ya, cz + Math.cos(a0) * ra], [cx + Math.sin(a1) * ra, ya, cz + Math.cos(a1) * ra], [cx + Math.sin(a1) * rb, yb, cz + Math.cos(a1) * rb], [cx + Math.sin(a0) * rb, yb, cz + Math.cos(a0) * rb], [n[0] / l, n[1] / l, n[2] / l], col0);
      }
    }
    if (caps) {
      for (const [y, r, up] of [
        [y1, r1, 1],
        [y0, r0, -1],
      ] as const) {
        const col0 = c(up > 0 ? 1 : 0, 0);
        const centre = this.vPublic([cx, y, cz], [0, up, 0], col0);
        for (let i = 0; i < seg; i++) {
          const a0 = (i / seg) * Math.PI * 2;
          const a1 = ((i + 1) / seg) * Math.PI * 2;
          const p0 = this.vPublic([cx + Math.sin(a0) * r, y, cz + Math.cos(a0) * r], [0, up, 0], col0);
          const p1 = this.vPublic([cx + Math.sin(a1) * r, y, cz + Math.cos(a1) * r], [0, up, 0], col0);
          if (up > 0) this.m.indices.push(centre, p0, p1);
          else this.m.indices.push(centre, p1, p0);
        }
      }
    }
  }
  vPublic(p: V3, n: V3, c: V3): number {
    return this.v(p, n, c);
  }

  /** A triangle with its face normal (counter-clockwise front). */
  tri(a: V3, b: V3, c: V3, col: number): void {
    const n = faceNormal(a, b, c);
    const k = hex(col);
    const i = this.v(a, n, k), j = this.v(b, n, k), l = this.v(c, n, k);
    this.m.indices.push(i, j, l);
  }
  /** A triangle whose winding is fixed so its normal points away from `inside`. */
  triIn(a: V3, b: V3, c: V3, col: number, inside: V3): void {
    const n = faceNormal(a, b, c);
    const mid: V3 = [(a[0] + b[0] + c[0]) / 3 - inside[0], (a[1] + b[1] + c[1]) / 3 - inside[1], (a[2] + b[2] + c[2]) / 3 - inside[2]];
    if (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0) this.tri(a, c, b, col);
    else this.tri(a, b, c, col);
  }
  /** A quad whose winding is fixed so its normal points away from `inside`. */
  face(a: V3, b: V3, c: V3, d: V3, col: number, inside: V3): void {
    let n = faceNormal(a, b, c);
    if (Math.hypot(...n) < 0.5) n = faceNormal(a, c, d);
    const mid: V3 = [(a[0] + b[0] + c[0] + d[0]) / 4 - inside[0], (a[1] + b[1] + c[1] + d[1]) / 4 - inside[1], (a[2] + b[2] + c[2] + d[2]) / 4 - inside[2]];
    if (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0) {
      this.quad(d, c, b, a, [-n[0], -n[1], -n[2]], hex(col));
      return;
    }
    this.quad(a, b, c, d, n, hex(col));
  }
  /**
   * A soft box: rounded corners in plan (radius `corner`, `seg` steps per corner) and a bevelled
   * top edge (`bevel`), the toy look of D1. Bottom at y0, centred on (cx, cz), w along x, d along z.
   */
  softBox(cx: number, cz: number, w: number, d: number, y0: number, y1: number, col: number, o: { corner?: number; bevel?: number; seg?: number; top?: number; bottom?: boolean; bottomBevel?: number } = {}): void {
    const corner = Math.min(o.corner ?? 0.02, w / 2 - 1e-4, d / 2 - 1e-4);
    const bevel = Math.min(o.bevel ?? 0.015, (y1 - y0) / 2, w / 2 - 1e-4, d / 2 - 1e-4);
    const bb = Math.min(o.bottomBevel ?? 0, (y1 - y0) / 2 - 1e-4);
    // Small corners stay sharp (no rounding steps), which keeps details cheap.
    const seg = o.seg ?? (corner < 0.008 ? 0 : 2);
    const ring = (inset: number, y: number): V3[] => roundRect(cx, cz, w - 2 * inset, d - 2 * inset, Math.max(0, corner - inset), seg).map(([x, z]) => [x, y, z]);
    const inside: V3 = [cx, (y0 + y1) / 2, cz];
    const levels: V3[][] = [];
    if (bb > 0) levels.push(ring(bb, y0));
    levels.push(ring(0, y0 + bb));
    levels.push(ring(0, y1 - bevel));
    if (bevel > 0) levels.push(ring(bevel, y1));
    for (let k = 0; k + 1 < levels.length; k++) {
      const a = levels[k]!;
      const b = levels[k + 1]!;
      const c = k === levels.length - 2 && bevel > 0 ? (o.top ?? col) : col;
      for (let i = 0; i < a.length; i++) {
        const j = (i + 1) % a.length;
        this.face(a[i]!, a[j]!, b[j]!, b[i]!, c, inside);
      }
    }
    this.cap(levels[levels.length - 1]!, o.top ?? col, inside);
    if (o.bottom !== false) this.cap(levels[0]!, col, inside);
  }
  /** A flat convex cap (fan) facing away from `inside`. */
  cap(pts: V3[], col: number, inside: V3): void {
    const c: V3 = [0, 0, 0];
    for (const p of pts) for (let k = 0; k < 3; k++) c[k]! += p[k]! / pts.length;
    let n = faceNormal(pts[0]!, pts[1]!, pts[2]!);
    for (let i = 1; Math.hypot(...n) < 0.5 && i + 2 < pts.length; i++) n = faceNormal(pts[0]!, pts[i]!, pts[i + 1]!);
    const out = n[0] * (c[0] - inside[0]) + n[1] * (c[1] - inside[1]) + n[2] * (c[2] - inside[2]) >= 0;
    const nn: V3 = out ? n : [-n[0], -n[1], -n[2]];
    const k = hex(col);
    const ci = this.v(c, nn, k);
    for (let i = 0; i < pts.length; i++) {
      const a = this.v(pts[i]!, nn, k);
      const b = this.v(pts[(i + 1) % pts.length]!, nn, k);
      if (out) this.m.indices.push(ci, a, b);
      else this.m.indices.push(ci, b, a);
    }
  }
  /** A surface of revolution around the y axis at (cx, cz): profile of [radius, y] from bottom to top. */
  lathe(cx: number, cz: number, profile: [number, number][], seg: number, col: number | ((i: number, a: number) => number), o: { capTop?: boolean; capBottom?: boolean; phase?: number } = {}): void {
    const ph = o.phase ?? 0;
    const pt = (r: number, y: number, a: number): V3 => [cx + Math.sin(a) * r, y, cz + Math.cos(a) * r];
    const c = (i: number, a: number) => (typeof col === "number" ? col : col(i, a));
    for (let i = 0; i + 1 < profile.length; i++) {
      const [r0, y0] = profile[i]!;
      const [r1, y1] = profile[i + 1]!;
      for (let s = 0; s < seg; s++) {
        const a0 = ph + (s / seg) * Math.PI * 2;
        const a1 = ph + ((s + 1) / seg) * Math.PI * 2;
        const am = (a0 + a1) / 2;
        const out: V3 = [cx + Math.sin(am) * 10, (y0 + y1) / 2, cz + Math.cos(am) * 10];
        const inside: V3 = [2 * cx - out[0], out[1] + (r1 - r0) * 10, 2 * cz - out[2]];
        if (r0 < 1e-6 && r1 < 1e-6) continue;
        if (r0 < 1e-6) this.triIn(pt(0, y0, am), pt(r1, y1, a1), pt(r1, y1, a0), c(i, am), inside);
        else if (r1 < 1e-6) this.triIn(pt(r0, y0, a0), pt(r0, y0, a1), pt(0, y1, am), c(i, am), inside);
        else this.face(pt(r0, y0, a0), pt(r0, y0, a1), pt(r1, y1, a1), pt(r1, y1, a0), c(i, am), inside);
      }
    }
    const ring = (r: number, y: number): V3[] => Array.from({ length: seg }, (_, s) => pt(r, y, ph + (s / seg) * Math.PI * 2));
    const first = profile[0]!;
    const last = profile[profile.length - 1]!;
    if (o.capBottom !== false && first[0] > 1e-6) this.cap(ring(first[0], first[1]), c(0, 0), [cx, first[1] + 1, cz]);
    if (o.capTop !== false && last[0] > 1e-6) this.cap(ring(last[0], last[1]), c(profile.length - 2, 0), [cx, last[1] - 1, cz]);
  }
  /** A cylinder (or cone frustum) between two points, any direction. */
  rod(p0: V3, p1: V3, r0: number, r1: number, seg: number, col: number, caps = true): void {
    const ax: V3 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
    const len = Math.hypot(...ax);
    const u: V3 = [ax[0] / len, ax[1] / len, ax[2] / len];
    const ref: V3 = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const v1 = norm(cross(u, ref));
    const v2 = cross(u, v1);
    const at = (p: V3, r: number, a: number): V3 => [p[0] + (v1[0] * Math.cos(a) + v2[0] * Math.sin(a)) * r, p[1] + (v1[1] * Math.cos(a) + v2[1] * Math.sin(a)) * r, p[2] + (v1[2] * Math.cos(a) + v2[2] * Math.sin(a)) * r];
    const mid: V3 = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2];
    for (let s = 0; s < seg; s++) {
      const a0 = (s / seg) * Math.PI * 2;
      const a1 = ((s + 1) / seg) * Math.PI * 2;
      const am = (a0 + a1) / 2;
      // Inside: a point on the axis on the far side of this face's normal.
      const o = at(mid, -Math.max(r0, r1), am);
      this.face(at(p0, r0, a0), at(p0, r0, a1), at(p1, r1, a1), at(p1, r1, a0), col, o);
    }
    if (caps) {
      const ring = (p: V3, r: number) => Array.from({ length: seg }, (_, s) => at(p, r, (s / seg) * Math.PI * 2));
      if (r0 > 1e-6) this.cap(ring(p0, r0), col, mid);
      if (r1 > 1e-6) this.cap(ring(p1, r1), col, mid);
    }
  }
  /** A low-poly ellipsoid centred at c. */
  ball(c: V3, r: V3, col: number | ((lat: number, lon: number) => number), w = 8, h = 5): void {
    const pt = (lat: number, lon: number): V3 => [c[0] + Math.cos(lat) * Math.sin(lon) * r[0], c[1] + Math.sin(lat) * r[1], c[2] + Math.cos(lat) * Math.cos(lon) * r[2]];
    const cc = (lat: number, lon: number) => (typeof col === "number" ? col : col(lat, lon));
    for (let i = 0; i < h; i++) {
      const la0 = -Math.PI / 2 + (i / h) * Math.PI;
      const la1 = -Math.PI / 2 + ((i + 1) / h) * Math.PI;
      for (let j = 0; j < w; j++) {
        const lo0 = (j / w) * Math.PI * 2;
        const lo1 = ((j + 1) / w) * Math.PI * 2;
        const colr = cc((la0 + la1) / 2, (lo0 + lo1) / 2);
        if (i === 0) this.triIn(pt(la0, 0), pt(la1, lo1), pt(la1, lo0), colr, c);
        else if (i === h - 1) this.triIn(pt(la0, lo0), pt(la0, lo1), pt(la1, 0), colr, c);
        else this.face(pt(la0, lo0), pt(la0, lo1), pt(la1, lo1), pt(la1, lo0), colr, c);
      }
    }
  }
  /** Appends another mesh moved by (dx, dy, dz) and turned by `yaw` about y (for repeated pieces). */
  add(o: GenMesh, dx = 0, dy = 0, dz = 0, yaw = 0): void {
    const base = this.m.positions.length / 3;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    for (let i = 0; i < o.positions.length; i += 3) {
      const x = o.positions[i]!, y = o.positions[i + 1]!, z = o.positions[i + 2]!;
      this.m.positions.push(x * c + z * s + dx, y + dy, -x * s + z * c + dz);
      const nx = o.normals[i]!, ny = o.normals[i + 1]!, nz = o.normals[i + 2]!;
      this.m.normals.push(nx * c + nz * s, ny, -nx * s + nz * c);
    }
    this.m.colors.push(...o.colors);
    for (const i of o.indices) this.m.indices.push(base + i);
  }
}

export function faceNormal(a: V3, b: V3, c: V3): V3 {
  const n = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
  const l = Math.hypot(...n);
  return l < 1e-12 ? [0, 0, 0] : [n[0] / l, n[1] / l, n[2] / l];
}

export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Rounded rectangle outline in plan (x, z), counter-clockwise seen from above. */
export function roundRect(cx: number, cz: number, w: number, d: number, r: number, seg: number): [number, number][] {
  const hw = w / 2;
  const hd = d / 2;
  // Always 4 * (seg + 1) points (repeated at sharp corners) so rings of a soft box line up.
  if (r <= 1e-5 || seg === 0) r = 0;
  const out: [number, number][] = [];
  const corners: [number, number, number][] = [
    [cx + hw - r, cz - hd + r, -Math.PI / 2],
    [cx + hw - r, cz + hd - r, 0],
    [cx - hw + r, cz + hd - r, Math.PI / 2],
    [cx - hw + r, cz - hd + r, Math.PI],
  ];
  for (const [x, z, a0] of corners) for (let k = 0; k <= seg; k++) {
    const a = a0 + (seg ? k / seg : 0) * (Math.PI / 2);
    out.push([x + Math.cos(a) * r, z + Math.sin(a) * r]);
  }
  return out;
}

/** Seeded generator (mulberry32) for deterministic scatter. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

