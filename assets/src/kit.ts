import { Vector3 as V, VertexData, Mesh, Scene } from "@babylonjs/core";
import type { Point } from "./model";
export const [
  oak,
  walnut,
  cream,
  ink,
  brass,
  sea,
  coral,
  gold,
  leaf,
  slate,
  milk,
  clay,
  sky,
  plaster,
  tile,
  rug,
] = Array.from({ length: 16 }, (_, i) => i);
export const sides = [-1, 1];
export const tau = 2 * Math.PI;
type Row = [number, number, number?];
// Local metres in the map's left-handed frame. Positive Z faces the room.
export class Kit {
  p: number[] = [];
  n: number[] = [];
  uv: number[] = [];
  faces: number[] = [];
  tangents: number[] = [];
  constructor(public low: boolean) {}
  private vertex(t: number, p: V, n: V, tangent: V, u: number, v: number) {
    this.p.push(...p.asArray());
    this.n.push(...n.asArray());
    const dir = tangent.subtract(n.scale(V.Dot(n, tangent))).normalize();
    this.tangents.push(...dir.asArray(), 1);
    this.uv.push(
      ((t % 4) + 0.048 + 0.904 * u) / 4,
      (Math.floor(t / 4) + 0.048 + 0.904 * v) / 4,
    );
  }
  private quad(a: number, b: number, c: number, d: number) {
    this.faces.push(a, c, b, b, c, d);
  }
  // Planar faces with two inset edge loops for smoothly shaded bevels.
  box(
    t: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
    angle = 0,
  ) {
    const size = [w / 2, h / 2, d / 2];
    r = this.low ? 0 : Math.min(r, ...size.map((a) => a * 0.87));
    const rot = (a: V) =>
      new V(
        a.x * Math.cos(angle) - a.y * Math.sin(angle),
        a.y * Math.cos(angle) + a.x * Math.sin(angle),
        a.z,
      );
    for (let k = 0; k < 3; k++)
      for (const s of sides) {
        const i = (k + 1) % 3,
          j = (k + 2) % 3;
        const cuts = (a: number) => (r ? [-a, -a + r, a - r, a] : [-a, a]);
        const row = cuts(size[i]),
          col = cuts(size[j]),
          start = this.p.length / 3;
        const vec = (a: number, b: number, c: number) => {
          const f = [0, 0, 0];
          f[i] = a;
          f[j] = b;
          f[k] = c;
          return V.FromArray(f);
        };
        for (let b = 0; b < col.length; b++)
          for (let a = 0; a < row.length; a++) {
            const u = row[a],
              v = col[b];
            const point = vec(u, v * s, size[k] * s);
            const core = V.FromArray(
              point
                .asArray()
                .map(
                  (q, l) => Math.sign(q) * Math.min(Math.abs(q), size[l] - r),
                ),
            );
            const n = r ? point.subtract(core).normalize() : vec(0, 0, s);
            const p = r ? core.add(n.scale(r)) : point;
            this.vertex(
              t,
              rot(p).add(new V(x, y, z)),
              rot(n),
              rot(vec(1, 0, 0)),
              0.5 + u / (2 * size[i]),
              0.5 + v / (2 * size[j]),
            );
            const q = start + b * row.length + a;
            if (a && b) this.quad(q - row.length - 1, q - row.length, q - 1, q);
          }
      }
  }
  // Revolve a profile in any plane. Rows can turn back inward for an open vessel.
  lathe(
    t: number,
    x: number,
    y: number,
    z: number,
    rows: Row[],
    n = 20,
    axis: Point = [0, 1, 0],
  ) {
    const up = new V(...axis).normalize();
    const right = V.Cross(
      Math.abs(up.z) > 0.9 ? V.Up() : V.Forward(),
      up,
    ).normalize();
    const front = V.Cross(right, up).normalize();
    const count = this.low ? Math.max(5, Math.round(n * 0.47)) : n;
    const start = this.p.length / 3;
    rows.forEach(([height, radius], j) => {
      const before = rows[Math.max(0, j - 1)],
        after = rows[Math.min(rows.length - 1, j + 1)];
      for (let i = 0; i <= count; i++) {
        const a = (tau * i) / count;
        const out = right.scale(Math.cos(a)).add(front.scale(Math.sin(a)));
        const tangent = V.Cross(out, up).normalize();
        const normal = out
          .scale(after[0] - before[0])
          .subtract(up.scale(after[1] - before[1]))
          .normalize();
        const p = new V(x, y, z).add(up.scale(height)).add(out.scale(radius));
        this.vertex(t, p, normal, tangent, i / count, j / (rows.length - 1));
        const q = start + j * (count + 1) + i;
        if (i && j) {
          if (before[1]) this.faces.push(q - count - 2, q - count - 1, q - 1);
          if (radius) this.faces.push(q - count - 1, q, q - 1);
        }
      }
    });
  }
  cylinder(
    t: number,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    n = 16,
    axis: Point = [0, 1, 0],
    top = r,
  ) {
    const a = h / 2;
    this.lathe(
      t,
      x,
      y,
      z,
      this.low
        ? [
            [-a, 0],
            [-a, r],
            [a, top],
            [a, 0],
          ]
        : [
            [-a, 0],
            [-a, 0.91 * r],
            [-a * 0.88, r],
            [a * 0.88, top],
            [a, 0.91 * top],
            [a, 0],
          ],
      n,
      axis,
    );
  }
  ball(
    t: number,
    x: number,
    y: number,
    z: number,
    r: number,
    h = r,
    n = 12,
    axis: Point = [0, 1, 0],
  ) {
    const count = this.low ? 3 : Math.max(4, Math.round(n / 2));
    const rows: Row[] = [];
    for (let i = 0; i <= count; i++) {
      const a = (i / count) * Math.PI;
      rows.push([-h * Math.cos(a), i === count ? 0 : r * Math.sin(a)]);
    }
    this.lathe(t, x, y, z, rows, n, axis);
  }
  rod(t: number, a: Point, b: Point, r: number, n = 10, top = r) {
    const v = new V(...b).subtract(new V(...a));
    this.cylinder(
      t,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      r,
      v.length(),
      n,
      v.normalize().asArray() as Point,
      top,
    );
  }
  // Arc tubing in XY, with the opening directed towards -X.
  arc(
    t: number,
    x: number,
    y: number,
    z: number,
    r: number,
    tube: number,
    angle = Math.PI,
    n = 20,
  ) {
    const aCount = this.low ? Math.ceil(n / 2) : n,
      bCount = this.low ? 4 : 8,
      start = this.p.length / 3;
    for (let i = 0; i <= aCount; i++) {
      const a = (i / aCount - 0.5) * angle;
      const dir = new V(Math.cos(a), Math.sin(a), 0);
      for (let j = 0; j <= bCount; j++) {
        const b = (tau * j) / bCount;
        const norm = dir.scale(Math.cos(b)).add(new V(0, 0, Math.sin(b)));
        this.vertex(
          t,
          new V(x, y, z).add(dir.scale(r)).add(norm.scale(tube)),
          norm,
          new V(-Math.sin(a), Math.cos(a), 0),
          i / aCount,
          j / bCount,
        );
        const q = start + i * (bCount + 1) + j;
        if (i && j) this.quad(q - bCount - 2, q - 1, q - bCount - 1, q);
      }
    }
  }
  mesh(scene: Scene, id: string) {
    const mesh = new Mesh(id + "_LOD" + Number(this.low), scene);
    const v = new VertexData();
    v.positions = this.p;
    v.normals = this.n;
    v.uvs = this.uv;
    v.indices = this.faces;
    v.tangents = this.tangents;
    v.applyToMesh(mesh);
    return mesh;
  }
}
