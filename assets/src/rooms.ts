import {
  Kit,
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
  sides,
} from "./kit";
import layout from "./flat.json";
export function room(m: Kit, id: string) {
  const box = (
    t: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
  ) => m.box(t, x - 7, y, z - 5, w, h, d, r);
  if (id === "floor") {
    box(walnut, 7, -0.064, 5, 14.2, 0.072, 10.2);
    // Stagger the joints, keeping the top exactly on the physics plane.
    for (let i = 0; i < 30; i++) {
      const w = i < 18 ? 8 : 14;
      for (let x = 0; x < w;) {
        const length = Math.min(w - x, x === 0 ? 1 + (i % 3) : 3);
        box(
          oak,
          x + length / 2,
          -0.014,
          (i + 0.5) / 3,
          length - 0.012,
          0.028,
          1 / 3 - 0.009,
        );
        x += length;
      }
    }
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++)
        box(tile, 8.75 + i * 1.5, -0.014, 0.75 + j * 1.5, 1.5, 0.028, 1.5);
    for (const [x, z, w, d] of [
      [3.31, 2.25, 4.2, 2.92],
      [6.9, 7.88, 10.6, 1.47],
      [12.69, 3.22, 0.72, 1.68],
    ]) {
      const panels = w > 8 ? 4 : 1;
      for (let k = 0; k < panels; k++)
        box(
          rug,
          x - w / 2 + (w / panels) * (k + 0.5),
          0.002,
          z,
          w / panels,
          0.004,
          d,
        );
      for (const s of sides)
        for (let i = 0; i < 32; i++)
          box(
            cream,
            x + s * (w / 2 + 0.033),
            0.002,
            z + d * ((i + 0.5) / 32 - 0.5),
            0.067,
            0.004,
            d / 53,
          );
    }
    return;
  }
  const walls = layout.boxes.filter((b) => b.slot === "walls");
  const lintels = walls.filter((b) => b.min[1] > 0);
  for (const b of walls) {
    const [x0, y0, z0] = b.min,
      [x1, y1, z1] = b.max;
    const x = (x0 + x1) / 2,
      z = (z0 + z1) / 2,
      w = x1 - x0,
      d = z1 - z0,
      along = w > d;
    // Hide panel end caps within the solid jambs. Keep the 1 m clear span.
    const axis = along ? 0 : 2;
    const inset = (end: number) =>
      y0 === 0 &&
      lintels.some(
        (l) =>
          l.min[2 - axis] === b.min[2 - axis] &&
          l.max[2 - axis] === b.max[2 - axis] &&
          (l.min[axis] === end || l.max[axis] === end),
      )
        ? 0.038
        : 0;
    const start = inset(b.min[axis]),
      end = inset(b.max[axis]);
    const run = start + end,
      shift = (start - end) / 2;
    const cx = along ? x + shift : x,
      cz = along ? z : z + shift;
    if (run) {
      box(
        plaster,
        cx,
        1.05,
        cz,
        w - (along ? run : 0),
        2.1,
        d - (along ? 0 : run),
      );
      box(plaster, x, 2.35, z, w, 0.5, d);
    } else {
      const lift = y0 > 0 ? 0.024 : 0;
      box(plaster, x, (y1 + y0 + lift) / 2, z, w, y1 - y0 - lift, d);
    }
    for (const [y, h, r, t] of [
      [0.078, 0.156, 0.056, walnut],
      [0.176, 0.04, 0.067, oak],
      [0.492, 0.602, 0.015, sea],
      [0.816, 0.066, 0.059, cream],
      [0.868, 0.024, 0.049, brass],
      [2.5, 0.118, 0.053, cream],
      [2.58, 0.04, 0.087, oak],
    ]) {
      if (y < y0) continue;
      const cut = y < 2.1 ? run : 0;
      box(
        t,
        cut ? cx : x,
        y,
        cut ? cz : z,
        w + (along ? -cut : r),
        h,
        d + (along ? r : -cut),
      );
    }
    if (y0 === 0) {
      const n = Math.floor(Math.max(w, d) / 0.58);
      for (let i = 1; i < n; i++)
        box(
          oak,
          along ? x0 + (w * i) / n : x,
          0.487,
          along ? z : z0 + (d * i) / n,
          along ? 0.027 : w + 0.029,
          0.6,
          along ? d + 0.029 : 0.027,
        );
    }
  }
  // The three traversable doors stay completely open inside their collision spans.
  for (const [x, z, swap] of [
    [3.5, 6, 0],
    [10.5, 6, 0],
    [8, 1.3, 1],
  ]) {
    const frame = (
      t: number,
      a: number,
      y: number,
      w: number,
      h: number,
      d: number,
    ) =>
      box(
        t,
        x + (swap ? 0 : a),
        y,
        z + (swap ? a : 0),
        swap ? d : w,
        h,
        swap ? w : d,
        0.009,
      );
    for (const s of sides) {
      frame(cream, s * 0.565, 1.179, 0.13, 1.842, 0.184);
      frame(oak, s * 0.542, 1.058, 0.029, 2.116, 0.196);
      frame(walnut, s * 0.57, 0.129, 0.14, 0.258, 0.21);
    }
    frame(cream, 0, 2.172, 1.28, 0.144, 0.189);
    frame(oak, 0, 2.258, 1.37, 0.043, 0.218);
  }
  // Painted view behind recessed muntins on the solid exterior wall.
  for (const x of [3.15, 10.92]) {
    box(walnut, x, 1.635, 0.045, 2.67, 1.45, 0.094);
    m.windowLight(true);
    box(sky, x, 1.635, 0.099, 2.52, 1.307, 0.028);
    for (let i = 0; i < 11; i++) {
      const h = 0.14 + 0.095 * ((i * 7) % 4);
      box(
        i % 2 ? sea : slate,
        x - 1.11 + i * 0.224,
        0.99 + h / 2,
        0.117,
        0.211,
        h,
        0.009,
      );
      for (let j = 0; j < 2; j++)
        box(
          cream,
          x - 1.165 + i * 0.224 + j * 0.087,
          0.99 + h - 0.078,
          0.124,
          0.048,
          0.061,
          0.008,
        );
    }
    m.cylinder(gold, x - 7 + 0.63, 1.935, -4.877, 0.187, 0.014, 28, [0, 0, 1]);
    for (const s of sides) {
      box(cream, x + s * 1.298, 1.64, 0.13, 0.092, 1.477, 0.103, 0.012);
      box(milk, x, 1.637 + s * 0.696, 0.136, 2.62, 0.079, 0.084);
      box(cream, x + s * 0.444, 1.64, 0.15, 0.05, 1.36, 0.063);
      for (let j = 0; j < 5; j++) {
        const u = x + s * (1.025 + j * 0.095);
        m.cylinder(
          coral,
          u - 7,
          1.65,
          -4.764 + (j % 2) * 0.049,
          0.081,
          1.496,
          10,
        );
      }
    }
    m.windowLight(false);
    box(milk, x, 1.746, 0.15, 2.54, 0.042, 0.065);
    box(oak, x, 0.912, 0.167, 2.95, 0.069, 0.334, 0.014);
    box(brass, x, 2.407, 0.202, 3.152, 0.047, 0.05, 0.009);
  }
  // Glazed backsplash, wall clock and a row of copper utensils.
  for (let i = 0; i < 5; i++)
    box(tile, 13.943, 1.2, 0.4 + i * 0.8, 0.02, 0.6, 0.8);
  box(brass, 13.894, 1.372, 1.28, 0.032, 0.034, 1.33);
  for (let i = 0; i < 4; i++) {
    const z = 0.92 + 0.246 * i;
    box(walnut, 13.867, 1.28, z, 0.026, 0.22, 0.025);
    m.cylinder(
      i % 2 ? clay : brass,
      6.858,
      1.132,
      z - 5,
      0.082,
      0.04,
      14,
      [1, 0, 0],
    );
    m.cylinder(walnut, 6.836, 1.132, z - 5, 0.057, 0.006, 14, [1, 0, 0]);
  }
  for (const [t, r, z] of [
    [walnut, 0.325, 0.043],
    [brass, 0.287, 0.078],
    [cream, 0.27, 0.11],
  ])
    m.cylinder(t, -0.6, 1.76, z - 5, r, 0.044, 24, [0, 0, 1]);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    m.box(
      ink,
      -0.6 + 0.223 * Math.sin(a),
      1.76 + 0.223 * Math.cos(a),
      -4.864,
      0.014,
      0.046,
      0.006,
      0,
      -a,
    );
  }
  m.box(walnut, -0.641, 1.805, -4.858, 0.023, 0.134, 0.008, 0, 0.76);
  m.box(walnut, -0.526, 1.824, -4.857, 0.015, 0.201, 0.008, 0, -0.86);
  // Hall entry, mail slot, peephole and brass latch.
  box(walnut, 3.12, 1.137, 9.93, 1.585, 2.274, 0.137);
  box(slate, 3.12, 1.079, 9.85, 1.36, 2.158, 0.048);
  for (const s of sides)
    for (const y of [0.498, 1.58]) {
      box(sea, 3.12 + s * 0.315, y, 9.817, 0.511, 0.79, 0.028, 0.012);
      box(slate, 3.12 + s * 0.315, y, 9.801, 0.447, 0.72, 0.012);
    }
  box(brass, 3.12, 0.811, 9.772, 0.497, 0.13, 0.063, 0.013);
  box(ink, 3.12, 0.811, 9.735, 0.41, 0.048, 0.013);
  m.ball(brass, -3.365, 1.06, 4.747, 0.067);
  m.cylinder(brass, -3.88, 1.645, 4.771, 0.04, 0.052, 14, [0, 0, 1]);
  // Gallery prints on the dividing wall and two mouse-hole arches.
  for (const x of [1.32, 5.51, 6.65, 11.91]) {
    box(walnut, x, 1.57, 5.89, 0.865, 0.93, 0.107, 0.015);
    box(cream, x, 1.57, 5.832, 0.773, 0.831, 0.014);
    box(sky, x, 1.57, 5.82, 0.647, 0.711, 0.012);
    m.cylinder(gold, x - 7 + 0.11, 1.717, 0.801, 0.112, 0.026, 16, [0, 0, 1]);
    box(leaf, x, 1.357, 5.789, 0.643, 0.283, 0.028);
    box(sea, x, 1.291, 5.767, 0.643, 0.149, 0.019);
  }
  for (const s of sides) {
    const x = 7 + s * 6.945,
      z = s === 1 ? 7.6 : 8.4;
    box(walnut, x, 0.113, z, 0.073, 0.226, 0.454);
    m.cylinder(walnut, x - 7, 0.23, z - 5, 0.227, 0.073, 24, [1, 0, 0]);
    box(ink, x, 0.115, z, 0.081, 0.23, 0.39);
    m.cylinder(ink, x - 7, 0.23, z - 5, 0.195, 0.081, 24, [1, 0, 0]);
  }
}
