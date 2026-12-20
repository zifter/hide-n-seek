import { Model } from "./model";
export function body(m: Model) {
  const { cat, low } = m;
  m.bone("pose", "", 0, 0, 0);
  m.bone("torso", "pose", 0, 330, 0);
  m.bone("head", "torso", 0, cat ? 749 : 701, -47);
  m.sweep(
    "torso",
    1,
    [
      [0, 228, 0, 0],
      [0, 243, 0, 95, 80],
      [0, 286, 0, 153, 129],
      [0, 359, 0, cat ? 193 : 172, 157],
      [0, 424, -3, cat ? 190 : 165, 154],
      [0, 510, -10, 159, 134],
      [0, 581, -16, 142, 120],
      [0, 664, -27, 111, 105],
      [0, cat ? 766 : 714, -42, 117, 108],
      [0, cat ? 796 : 750, -45, 0],
    ],
    low ? 18 : 26,
  );
  for (const s of [-1, 1]) {
    const x = s * 92,
      arm = s * 171,
      grip = cat && s === 1;
    const leg = "leg" + s,
      shin = "shin" + s,
      foot = "foot" + s,
      upper = "arm" + s,
      lower = "forearm" + s;
    m.bone(leg, "pose", x, 324, 0);
    m.bone(shin, leg, x, 186, -20);
    m.bone(foot, shin, x, 62, 0);
    m.sweep(
      leg,
      0,
      [
        [x, 43, 0, 0, 0, shin],
        [x, 70, 0, 48, 48, shin],
        [x, 143, -14, 49, 49, shin],
        [x, 186, -20, 54, 54, shin, 0.5],
        [x, 235, -14, 62],
        [x, 300, 0, 73],
        [x, 341, 0, 0],
      ],
      12,
    );
    m.oval(foot, cat ? 4 : 5, [x, 54, -38], [76, 54, 110], 14, 8, 0, 0.81);
    if (!low)
      for (const k of [-1, 0, 1])
        m.oval(
          foot,
          cat ? 4 : 5,
          [x + k * 39, 42, -120 + 8 * Math.abs(k)],
          [31, 34, 36],
          8,
          5,
        );
    const elbow = arm + s * 52,
      hand = arm + s * 55,
      hy = grip ? 492 : 333,
      hz = grip ? -214 : -99;
    m.bone(upper, "torso", arm, 561, -11);
    m.bone(lower, upper, elbow, 438, -28);
    m.sweep(
      upper,
      0,
      [
        [hand, hy, hz, 0, 0, lower],
        [hand, hy + 4, hz + 25, 41, 41, lower],
        [elbow, grip ? 454 : 388, grip ? -101 : -55, 43, 43, lower],
        [elbow, 438, -28, 48, 48, lower, 0.5],
        [arm + s * 30, 509, -15, 51],
        [arm, 561, -11, 53],
        [arm - s * 32, 602, -10, 0],
      ],
      12,
    );
    m.oval(lower, cat ? 4 : 5, [hand, hy, hz], [63, 66, 65], 14, 8);
    m.oval(
      lower,
      cat ? 4 : 5,
      [hand - s * 42, hy + 19, hz - 34],
      [32, 36, 32],
      9,
      5,
    );
    if (!low)
      for (const k of [-1, 0, 1])
        m.oval(
          lower,
          cat ? 4 : 5,
          [hand + k * 29, hy - 19, hz - 38],
          [23, 34, 27],
          8,
          5,
        );
  }
  m.bone("tail", "pose", 0, 310, 112);
  m.bone("tip", "tail", -276, 263, 350);
  m.sweep(
    "tail",
    3,
    [
      [0, 315, 76, 0],
      [-13, 315, 126, cat ? 48 : 22],
      [-52, 286, 202, cat ? 51 : 20],
      [-120, 245, 268, cat ? 51 : 18],
      [-209, 224, 320, cat ? 50 : 16],
      [-285, 263, 350, cat ? 48 : 15, undefined, "tip", 0.5],
      [-332, 335, 355, cat ? 46 : 14, undefined, "tip"],
      [-342, 430, 333, cat ? 46 : 12, undefined, "tip"],
      [-387, cat ? 490 : 510, 298, cat ? 43 : 10, undefined, "tip"],
      [-445, cat ? 497 : 567, 269, cat ? 33 : 8, undefined, "tip"],
      [-465, cat ? 488 : 610, 262, cat ? 23 : 6, undefined, "tip"],
      [-478, cat ? 474 : 632, 256, 0, 0, "tip"],
    ],
    12,
    [0, 0, 1],
  );
}
