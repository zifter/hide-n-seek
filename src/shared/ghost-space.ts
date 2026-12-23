// Where a ghost may fly: the open rooms of a map and what lies between them (spec ghost-spectators).
import type { Box, Vec3 } from "./geom";

const EPS = 1e-6;

const covers = (parts: readonly Box[], p: Vec3) => parts.some((b) => p.every((v, i) => v > b.min[i]! && v < b.max[i]!));

/** The coordinates of an axis where something changes, in order, without doubles. */
function cuts(values: number[]): number[] {
  return values.sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1]! > EPS);
}

const middles = (at: readonly number[]) => at.slice(1).map((v, i) => (v + at[i]!) / 2);

/**
 * All places in `parts` at least `r` away (along each axis) from everything outside them and from `solid`, as
 * boxes that touch each other.
 */
export function shrink(parts: readonly Box[], r: number, solid: readonly Box[] = []): Box[] {
  const faces = [0, 1, 2].map((i) => cuts([...parts, ...solid].flatMap((b) => [b.min[i]!, b.max[i]!])));
  const at = faces.map((f) => cuts(f.flatMap((v) => [v - r, v + r])));
  const near = (i: number, v: number) => middles([v - r, ...faces[i]!.filter((f) => f > v - r + EPS && f < v + r - EPS), v + r]);
  const clear = (p: Vec3) => {
    const [xs, ys, zs] = p.map((v, i) => near(i, v)) as [number[], number[], number[]];
    return xs.every((x) => ys.every((y) => zs.every((z) => covers(parts, [x, y, z]) && !covers(solid, [x, y, z]))));
  };
  let out: Box[] = [];
  middles(at[1]!).forEach((y, j) =>
    middles(at[2]!).forEach((z, k) =>
      middles(at[0]!).forEach((x, i) => {
        if (clear([x, y, z])) out.push({ min: [at[0]![i]!, at[1]![j]!, at[2]![k]!], max: [at[0]![i + 1]!, at[1]![j + 1]!, at[2]![k + 1]!] });
      }),
    ),
  );
  // Fewer, larger boxes: neighbours with the same cross-section become one.
  for (const i of [0, 2, 1]) {
    const joined = new Map<string, Box[]>();
    for (const b of out) {
      const key = [0, 1, 2].filter((k) => k !== i).map((k) => `${b.min[k]!.toFixed(4)}:${b.max[k]!.toFixed(4)}`).join("|");
      const row = joined.get(key) ?? [];
      const last = row.find((o) => Math.abs(o.max[i]! - b.min[i]!) < EPS);
      if (last) last.max[i] = b.max[i]!;
      else row.push(b);
      joined.set(key, row);
    }
    out = [...joined.values()].flat();
  }
  return out;
}

/** The nearest place inside the boxes. */
export function nearestIn(space: readonly Box[], p: Vec3): Vec3 {
  let best = p;
  let least = Infinity;
  for (const { min, max } of space) {
    const q = p.map((v, i) => Math.max(min[i]!, Math.min(max[i]!, v))) as Vec3;
    const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2;
    if (d < least) [best, least] = [q, d];
  }
  return best;
}
