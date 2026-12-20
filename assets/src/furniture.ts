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
  sides,
  tau,
} from "./kit";
export const large = [
  "sofa",
  "armchair",
  "wall-shelf",
  "coffee-table",
  "kitchen-table",
  "bench",
  "chair",
  "stool",
  "tv-stand",
  "tv",
  "bookcase",
  "counter",
  "counter-short",
  "stove",
  "wall-cabinets",
  "fridge",
  "shoe-rack",
  "wardrobe",
  "coat-stand",
  "washer",
];
export function furniture(m: Kit, id: string) {
  const box = m.box.bind(m),
    cyl = m.cylinder.bind(m),
    ball = m.ball.bind(m),
    lo = !m.low;
  const disc = (
    t: number,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    n = 16,
  ) => cyl(t, x, y, z, r, h, n, [0, 0, 1]);
  function panel(
    t: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
  ) {
    box(t, x, y, z, w, h, 0.032, 0.009);
    if (lo) {
      box(t, x, y, z + 0.02, w - 0.067, h - 0.066, 0.012, 0.005);
      for (const s of sides)
        box(
          brass,
          x + s * (w / 2 - 0.022),
          y,
          z + 0.018,
          0.004,
          h - 0.05,
          0.004,
        );
    }
  }
  function pull(x: number, y: number, z: number, w = 0.116) {
    box(brass, x, y, z + 0.023, w, 0.018, 0.023, 0.007);
    if (lo)
      for (const s of sides)
        box(ink, x + s * w * 0.36, y, z + 0.01, 0.013, 0.014, 0.025);
  }
  if (id === "sofa" || id === "armchair") {
    const sofa = id === "sofa",
      w = sofa ? 2.4 : 0.9,
      d = sofa ? 1 : 0.9,
      h = sofa ? 0.9 : 0.95,
      t = sofa ? sea : coral,
      count = sofa ? 3 : 1;
    const inner = sofa ? 2 : 0.9,
      back = sofa ? 0.25 : 0.2;
    if (!sofa)
      for (const s of sides) {
        box(t, s * 0.393, 0.396, 0.095, 0.113, 0.108, 0.69, 0.05);
        box(cream, s * 0.393, 0.386, 0.438, 0.064, 0.006, 0.006);
      }
    for (const s of sides)
      for (const a of sides)
        cyl(
          walnut,
          s * (w / 2 - 0.087),
          0.065,
          a * (d / 2 - 0.09),
          0.041,
          0.13,
          9,
          [0, 1, 0],
          0.053,
        );
    box(walnut, 0, 0.126, 0, w - 0.052, 0.071, d - 0.045, 0.02);
    box(t, 0, 0.211, 0, w, 0.17, d, 0.052);
    box(
      t,
      0,
      (h + 0.27) / 2,
      -d / 2 + back * 0.42,
      w,
      h - 0.27,
      back * 0.84,
      0.06,
    );
    for (let i = 0; i < count; i++) {
      const cw = inner / count,
        x = (i - (count - 1) / 2) * cw;
      box(t, x, 0.365, 0.115, cw - 0.007, 0.17, d - 0.235, 0.063);
      box(
        t,
        x,
        (h + 0.43) / 2,
        -d / 2 + back * 0.5,
        cw - 0.006,
        h - 0.43,
        back,
        0.089,
      );
      if (lo) {
        box(cream, x, 0.357, d / 2 - 0.001, cw - 0.086, 0.006, 0.007);
        for (const s of sides) {
          disc(
            sofa ? slate : clay,
            x + s * cw * 0.188,
            0.675,
            -d / 2 + back,
            0.022,
            0.009,
            10,
          );
          disc(
            brass,
            x + s * cw * 0.188,
            0.675,
            -d / 2 + back + 0.005,
            0.009,
            0.005,
            8,
          );
        }
      }
    }
    if (sofa)
      for (const s of sides) {
        box(t, s * 1.1, 0.462, 0.114, 0.2, 0.376, 0.77, 0.073);
        box(t, s * 1.1, 0.62, 0.107, 0.194, 0.06, 0.75, 0.029);
        if (lo) box(cream, s * 1.1, 0.574, 0.49, 0.108, 0.006, 0.008);
      }
  } else if (
    ["bench", "chair", "stool", "coffee-table", "kitchen-table"].includes(id)
  ) {
    const [w, d, h, slab, leg] = (
      {
        bench: [1.4, 0.4, 0.45, 0.05, 0.05],
        chair: [0.45, 0.45, 0.46, 0.04, 0.04],
        stool: [0.36, 0.36, 0.6, 0.05, 0.05],
        "coffee-table": [1.2, 0.6, 0.45, 0.05, 0.05],
        "kitchen-table": [1.6, 1, 0.77, 0.05, 0.06],
      } as Record<string, number[]>
    )[id];
    const t = id === "chair" || id === "stool" ? sea : walnut;
    box(oak, 0, h - slab * 0.5, 0, w, slab, d, 0.014);
    for (const s of sides) {
      for (const a of sides) {
        const x = (s * (w - leg)) / 2,
          z = (a * (d - leg)) / 2;
        box(t, x, (h - slab) / 2, z, leg, h - slab, leg, 0.008);
        box(brass, x, 0.023, z, leg + 0.001, 0.036, leg + 0.001, 0.004);
        if (lo) box(oak, x, h - 0.087, z, leg + 0.002, 0.014, leg + 0.002);
      }
      box(walnut, 0, h - 0.021, (s * d) / 2, w - 0.047, 0.005, 0.0015);
      box(walnut, (s * w) / 2, h - 0.021, 0, 0.0015, 0.005, d - 0.047);
      if (lo) {
        for (const a of sides)
          cyl(
            brass,
            s * (w / 2 - 0.03),
            h,
            a * (d / 2 - 0.03),
            0.006,
            0.001,
            8,
          );
      }
    }
    if (id === "chair") {
      for (const s of sides)
        box(sea, s * 0.205, 0.682, -0.205, 0.04, 0.535, 0.04, 0.01);
      box(oak, 0, 0.876, -0.205, 0.444, 0.146, 0.04, 0.015);
      for (let i = -2; i <= 2; i++)
        box(sea, i * 0.072, 0.633, -0.205, 0.024, 0.344, 0.022, 0.008);
    } else if (id === "stool") {
      for (const s of sides) {
        box(t, 0, 0.23, s * 0.155, 0.31, 0.024, 0.024, 0.005);
        box(t, s * 0.155, 0.23, 0, 0.024, 0.024, 0.31, 0.005);
      }
    } else if (lo) {
      for (const s of sides)
        box(
          brass,
          0,
          h + 0.0003,
          s * (d / 2 - 0.026),
          w - 0.052,
          0.0006,
          0.002,
        );
    }
  } else if (id === "wall-shelf") {
    box(oak, 0, 1.325, 0, 1, 0.05, 0.3, 0.011);
    box(walnut, 0, 1.323, 0.149, 0.98, 0.014, 0.003);
    for (const s of sides) {
      box(brass, s * 0.385, 1.325, 0.15, 0.046, 0.048, 0.004, 0.002);
      disc(ink, s * 0.385, 1.325, 0.153, 0.006, 0.004);
      if (lo)
        for (const a of sides)
          cyl(brass, s * 0.385, 1.35, a * 0.1, 0.008, 0.001);
    }
  } else if (id === "tv") {
    box(ink, 0, 0.371, 0, 1.2, 0.658, 0.063, 0.021);
    box(slate, 0, 0.376, 0.032, 1.17, 0.617, 0.009, 0.004);
    box(ink, 0, 0.376, 0.037, 1.153, 0.598, 0.002);
    if (lo)
      for (let i = 0; i < 3; i++)
        box(
          slate,
          0.388 - i * 0.056,
          0.594,
          0.039,
          0.159,
          0.006,
          0.001,
          0,
          -0.59,
        );
    box(brass, 0, 0.057, 0.032, 0.074, 0.009, 0.003);
    for (const s of sides)
      box(ink, s * 0.432, 0.029, 0, 0.038, 0.058, 0.078, 0.007, s * 0.32);
    if (lo)
      for (let i = 0; i < 30; i++)
        box(slate, (i - 15) * 0.025, 0.057, 0.032, 0.013, 0.003, 0.001);
  } else if (id === "bookcase" || id === "shoe-rack" || id === "tv-stand") {
    const books = id === "bookcase",
      shoes = id === "shoe-rack";
    const [w, h, d] = books
      ? [1.8, 1.9, 0.5]
      : shoes
        ? [1.2, 0.4, 0.3]
        : [2, 0.5, 0.5];
    const rows = books ? 5 : 2,
      step = (h - 0.06) / rows;
    if (!shoes)
      box(walnut, 0, h / 2, -d / 2 + 0.012, w - 0.04, h - 0.04, 0.023);
    for (const s of sides)
      box(walnut, s * (w / 2 - 0.023), h / 2, 0, 0.046, h, d, 0.01);
    for (let i = 0; i <= rows; i++)
      box(oak, 0, i * step + 0.03, 0, w, 0.06, d, 0.009);
    if (books) {
      for (let j = 0; j < rows; j++) {
        const sign = j % 2 ? 1 : -1;
        box(walnut, 0, 0.06 + (j + 0.5) * step, 0, 0.036, step, 0.47);
        for (let k = 0; k < (lo ? 8 : 4); k++) {
          const bw = lo ? 0.084 : 0.165,
            x = sign * (0.09 + k * bw),
            bh = 0.21 + 0.022 * ((j * 7 + k * 3) % 5);
          box(
            [coral, cream, sea, gold, slate, clay][(j + k) % 6],
            x,
            0.06 + j * step + bh / 2,
            0.055,
            bw - 0.005,
            bh,
            0.31,
          );
          if (lo)
            box(
              brass,
              x,
              0.06 + j * step + bh * 0.76,
              0.211,
              bw - 0.016,
              0.014,
              0.004,
            );
        }
        if (lo)
          for (let k = 0; k < 3; k++)
            box(
              [ink, clay, cream][k],
              -sign * 0.43,
              0.092 + j * step + 0.065 * k,
              0.06,
              0.47 - k * 0.033,
              0.064,
              0.305,
            );
      }
    } else if (shoes) {
      for (const s of sides)
        for (const a of sides) {
          const x = s * 0.314 + a * 0.075,
            t = s === 1 ? sea : coral;
          box(cream, x, 0.081, 0, 0.132, 0.042, 0.261, 0.018);
          box(t, x, 0.134, -0.036, 0.128, 0.081, 0.195, 0.037);
          box(t, x, 0.119, 0.065, 0.13, 0.06, 0.136, 0.028);
          if (lo)
            for (let i = 0; i < 3; i++)
              box(milk, x, 0.176, 0.05 - i * 0.022, 0.095, 0.006, 0.009);
        }
    } else
      for (const s of sides) {
        panel(walnut, s * 0.67, 0.25, 0.196, 0.55, 0.386);
        pull(s * 0.67, 0.28, 0.215);
        box(ink, s * 0.36, 0.26, 0, 0.04, 0.423, 0.485);
      }
  } else if (
    ["counter", "counter-short", "wall-cabinets", "wardrobe"].includes(id)
  ) {
    const high = id === "wardrobe",
      wall = id === "wall-cabinets",
      w = high ? 1.8 : wall ? 4 : id === "counter" ? 2 : 1.2,
      h = high ? 2.2 : wall ? 0.7 : 0.9,
      d = high ? 0.6 : wall ? 0.36 : 0.7;
    const t = high ? walnut : wall ? cream : sea,
      n = high ? 3 : wall ? 8 : w === 2 ? 4 : 2;
    box(
      high ? walnut : ink,
      0,
      h / 2,
      -0.026,
      w - 0.016,
      h - 0.042,
      d - 0.06,
      0.015,
    );
    for (const s of sides)
      box(
        high ? oak : cream,
        0,
        h / 2 + s * (h / 2 - 0.026),
        0,
        w,
        0.052,
        d,
        0.011,
      );
    for (let i = 0; i < n; i++) {
      const x = ((i - (n - 1) / 2) * w) / n,
        y = h * 0.5;
      const drawers = !high && !wall && i === 0 ? 3 : 1;
      for (let j = 0; j < drawers; j++) {
        const ph = (h - 0.116) / drawers,
          cy = y + (j - (drawers - 1) / 2) * ph;
        panel(t, x, cy, d / 2 - 0.053, w / n - 0.012, ph - 0.009);
        if (high && lo) {
          for (const s of sides) {
            box(
              oak,
              x + s * 0.203,
              cy,
              d / 2 - 0.025,
              0.018,
              ph - 0.205,
              0.019,
              0.006,
            );
            box(
              oak,
              x,
              cy + s * (ph / 2 - 0.11),
              d / 2 - 0.025,
              0.422,
              0.018,
              0.019,
              0.005,
            );
          }
          for (let k = 0; k < 4; k++)
            box(
              walnut,
              x,
              cy + 0.674 + 0.052 * k,
              d / 2 - 0.021,
              0.231,
              0.019,
              0.008,
              0.003,
            );
        }
        pull(x, high ? 1.08 : wall ? 0.131 : cy + ph * 0.28, d / 2 - 0.035);
      }
    }
  } else if (id === "fridge") {
    box(cream, 0, 0.905, -0.078, 0.8, 1.79, 0.544, 0.046);
    for (const [y, h] of [
      [0.622, 1.19],
      [1.511, 0.578],
    ]) {
      box(sky, 0, y, 0.247, 0.797, h, 0.145, 0.05);
      box(
        cream,
        -0.279,
        y + (h > 1 ? 0.27 : -0.12),
        0.331,
        0.154,
        0.026,
        0.033,
        0.011,
      );
    }
    for (const s of sides)
      box(ink, s * 0.31, 0.023, 0, 0.105, 0.046, 0.53, 0.01);
    if (lo) {
      box(milk, 0.13, 1.486, 0.321, 0.248, 0.291, 0.004, 0, 0.08);
      for (let i = 0; i < 5; i++)
        box(
          slate,
          0.13,
          1.546 - i * 0.033,
          0.324,
          0.14 - 0.01 * i,
          0.007,
          0.002,
          0,
          0.08,
        );
      disc(coral, 0.14, 1.6, 0.33, 0.027, 0.02);
      disc(gold, -0.15, 1.48, 0.33, 0.035, 0.02);
    }
  } else if (id === "stove") {
    box(cream, 0, 0.44, -0.016, 0.8, 0.88, 0.665, 0.023);
    box(ink, 0, 0.409, 0.312, 0.735, 0.552, 0.046, 0.022);
    box(slate, 0, 0.392, 0.336, 0.611, 0.36, 0.004);
    box(brass, 0, 0.638, 0.341, 0.64, 0.018, 0.018, 0.007);
    for (const s of sides)
      for (const a of sides) {
        const x = s * 0.201,
          z = a * 0.157;
        cyl(ink, x, 0.885, z, 0.133, 0.019, 20);
        if (lo) {
          cyl(slate, x, 0.895, z, 0.108, 0.006, 20);
          cyl(ink, x, 0.899, z, 0.079, 0.002, 20);
        }
      }
    for (let i = -2; i <= 2; i++) {
      disc(ink, i * 0.137, 0.791, 0.326, 0.038, 0.044, 12);
      if (lo) box(milk, i * 0.137, 0.812, 0.35, 0.006, 0.019, 0.002);
    }
  } else if (id === "washer") {
    box(milk, 0, 0.425, -0.023, 0.6, 0.85, 0.554, 0.018);
    for (const [t, r, z] of [
      [slate, 0.234, 0.26],
      [ink, 0.215, 0.274],
      [sky, 0.174, 0.282],
      [slate, 0.16, 0.29],
    ])
      disc(t, 0, 0.38, z, r, 0.02, lo ? 32 : 18);
    box(cream, 0, 0.765, 0.258, 0.581, 0.137, 0.025, 0.01);
    box(ink, -0.135, 0.766, 0.274, 0.204, 0.062, 0.012);
    disc(slate, 0.122, 0.764, 0.279, 0.051, 0.035);
    if (lo)
      for (let i = 0; i < 5; i++)
        box(
          i === 0 ? coral : sky,
          -0.202 + i * 0.03,
          0.769,
          0.283,
          0.016,
          0.018,
          0.008,
        );
  } else if (id === "coat-stand") {
    m.lathe(
      walnut,
      0,
      0,
      0,
      [
        [0, 0],
        [0, 0.06],
        [0.055, 0.06],
        [0.14, 0.043],
        [0.23, 0.027],
        [1.34, 0.026],
        [1.41, 0.039],
        [1.5, 0.022],
        [1.71, 0.025],
        [1.74, 0.01],
        [1.74, 0],
      ],
      20,
    );
    ball(brass, 0, 1.758, 0, 0.042);
    for (let i = 0; i < 6; i++) {
      const a = (tau * i) / 6,
        x = 0.052 * Math.sin(a),
        z = 0.052 * Math.cos(a),
        y = 1.48 + i * 0.034;
      m.rod(brass, [0, y - 0.08, 0], [x, y, z], 0.009, 8);
      ball(oak, x, y + 0.006, z, 0.013, 0.02, 8);
    }
    for (const y of [0.196, 1.382, 1.685]) cyl(brass, 0, y, 0, 0.035, 0.018);
  } else throw Error(id);
}
