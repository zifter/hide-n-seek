import { Vector3 as V, VertexData, Mesh, Scene } from "@babylonjs/core";
export type Point = [number, number, number];
type Ring = [number, number, number, number, number?, string?, number?];
export const pi = Math.PI;
export class Model {
  tangents: number[] = [];
  p: number[] = [];
  n: number[] = [];
  uv: number[] = [];
  faces: number[][] = [[], []];
  joints: number[] = [];
  weights: number[] = [];
  bones: { name: string; parent: string; at: V }[] = [];
  constructor(
    public cat: boolean,
    public low: boolean,
  ) {}
  get unit() {
    return this.cat ? 0.001 : 0.00036;
  }
  bone(name: string, parent: string, ...point: Point) {
    this.bones.push({ name, parent, at: new V(...point).scale(this.unit) });
  }
  // Paths travel bottom to top. Front is -Z, centred at u=.5.
  sweep(
    owner: string,
    tile: number,
    path: Ring[],
    segments = 12,
    axis: Point = [1, 0, 0],
    power = 1,
    spin = 0,
  ) {
    // Cubic midpoint subdivision rounds the tail without shifting the authored bends.
    if (owner === "tail" && !this.low) {
      const curve: Ring[] = [];
      for (let j = 0; j < path.length - 1; j++) {
        const a = path[Math.max(0, j - 1)],
          b = path[j],
          c = path[j + 1],
          d = path[Math.min(j + 2, path.length - 1)];
        const mid = (k: 0 | 1 | 2 | 3) =>
          (9 * (b[k] + c[k]) - a[k] - d[k]) / 16;
        const weight = (r: Ring) => (r[5] === "tip" ? (r[6] ?? 1) : 0);
        const blend = (weight(b) + weight(c)) / 2;
        curve.push(b, [
          mid(0),
          mid(1),
          mid(2),
          mid(3),
          undefined,
          blend ? "tip" : owner,
          blend || 1,
        ]);
      }
      path = [...curve, path[path.length - 1]];
    }
    const count = this.low
      ? Math.max(4, Math.round(segments * 0.52))
      : segments;
    const start = this.p.length / 3,
      centers = path.map(([x, y, z]) => new V(x, y, z));
    const face = this.faces[tile === 8 || tile === 9 ? 1 : 0];
    const shape = (x: number) => Math.sign(x) * Math.pow(Math.abs(x), power);
    path.forEach(([, , , w, d = w, other = owner, blend = 1], j) => {
      const dir = centers[Math.min(j + 1, path.length - 1)]
        .subtract(centers[Math.max(0, j - 1)])
        .normalize();
      let front = V.Cross(dir, new V(...axis)).normalize();
      if (front.length() < 0.1) front = V.Cross(dir, V.Up()).normalize();
      const right = V.Cross(front, dir).normalize();
      for (let i = 0; i <= count; i++) {
        const u = i / count,
          v = j / (path.length - 1),
          a = (u - 0.5) * 2 * pi + spin;
        const pt = centers[j]
          .add(right.scale(w * shape(Math.sin(a))))
          .add(front.scale(d * shape(Math.cos(a))));
        this.p.push(...pt.scale(this.unit).asArray());
        this.uv.push(
          ((tile % 4) + 0.035 + 0.93 * u) / 4,
          (Math.floor(tile / 4) + 0.965 - 0.93 * v) / 4,
        );
        const index = (s: string) => this.bones.findIndex((b) => b.name === s);
        this.joints.push(
          blend === 1 ? index(other) : index(owner),
          blend === 1 ? 0 : index(other),
          0,
          0,
        );
        this.weights.push(
          blend === 1 ? 1 : 1 - blend,
          blend === 1 ? 0 : blend,
          0,
          0,
        );
        const k = start + j * (count + 1) + i;
        if (i && j) {
          if (path[j - 1][3]) face.push(k - count - 2, k - 1, k - count - 1);
          if (w) face.push(k - count - 1, k - 1, k);
        }
      }
    });
    // Area-weighted smooth normals, sharing the wrap and pole normals.
    const normals = Array.from({ length: path.length * count }, () => V.Zero());
    const slot = (j: number, i: number) =>
      normals[j * count + (path[j][3] ? i % count : 0)];
    const pos = (j: number, i: number) =>
      V.FromArray(this.p, 3 * (start + j * (count + 1) + i));
    for (let j = 1; j < path.length; j++)
      for (let i = 1; i <= count; i++) {
        const a = pos(j - 1, i - 1),
          b = pos(j, i - 1),
          c = pos(j - 1, i),
          d = pos(j, i);
        const normal = V.Cross(b.subtract(c), d.subtract(a)).normalize();
        for (const y of [j - 1, j])
          for (const x of [i - 1, i]) slot(y, x).addInPlace(normal);
      }
    for (let j = 0; j < path.length; j++)
      for (let i = 0; i <= count; i++) {
        const normal = slot(j, i).normalize();
        this.n.push(...normal.asArray());
        const row = Math.min(path.length - 2, Math.max(1, j));
        const tangent = pos(row, (i + 1) % count)
          .subtract(pos(row, (i + count - 1) % count))
          .normalize();
        this.tangents.push(
          ...tangent
            .subtract(normal.scale(V.Dot(tangent, normal)))
            .normalize()
            .asArray(),
          1,
        );
      }
  }
  oval(
    b: string,
    t: number,
    [x, y, z]: Point,
    [w, h, d]: Point,
    s = 12,
    r = 7,
    angle = 0,
    power = 1,
  ) {
    const rings: Ring[] = [];
    if (this.low) r = Math.max(3, Math.round(r * 0.51));
    for (let i = 0; i <= r; i++) {
      const a = pi * (i / r - 0.5),
        f = i === 0 || i === r ? 0 : Math.cos(a) ** power;
      const dy = h * Math.sign(a) * Math.abs(Math.sin(a)) ** power;
      rings.push([
        x - Math.sin(angle) * dy,
        y + Math.cos(angle) * dy,
        z,
        w * f,
        d * f,
      ]);
    }
    this.sweep(b, t, rings, s, [Math.cos(angle), Math.sin(angle), 0], power);
  }
  mesh(scene: Scene) {
    const m = new Mesh(
      (this.cat ? "cat" : "mouse") + "_LOD" + Number(this.low),
      scene,
    );
    const v = new VertexData();
    v.tangents = this.tangents;
    v.positions = this.p;
    v.normals = this.n;
    v.uvs = this.uv;
    v.indices = this.faces.flat();
    for (let i = 0; i < v.indices.length; i += 3) {
      const j = v.indices[i];
      v.indices[i] = v.indices[i + 1];
      v.indices[i + 1] = j;
    }
    v.applyToMesh(m);
    console.log(m.name, v.indices.length / 3, this.p.length / 3);
  }
}
