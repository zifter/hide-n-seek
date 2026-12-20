import { Quaternion } from "@babylonjs/core";
import { Model, Point, pi } from "./model";
export function clips(m: Model) {
  const cat = m.cat;
  return Object.entries({
    idle: cat ? 90 : 72,
    walk: cat ? 24 : 18,
    run: cat ? 14 : 10,
    jump: cat ? 20 : 17,
    [cat ? "catch" : "caught"]: cat ? 24.9 : 24,
  }).map(([name, n]) => {
    const frames =
      name === "catch"
        ? [0, 3, 4.5, 6, 8.25, 12, 14, 17, 19.5, n]
        : name === "caught"
          ? [0, 3, 8, 13, 17, 21, 24]
          : Array.from({ length: 17 }, (_, i) => (i * n) / 16);
    const tracks = new Map<string, number[]>();
    frames.forEach((frame, i) => {
      const f = frame / n,
        t = f * 2 * pi,
        w = Math.sin(t),
        a = Math.sin(f * pi);
      function key(b: string, p: Point, type = "rotation") {
        const id = b + ":" + type;
        if (!tracks.has(id)) tracks.set(id, []);
        tracks
          .get(id)!
          .push(
            ...(type === "rotation"
              ? Quaternion.FromEulerAngles(...p).asArray()
              : type === "scale"
                ? p
                : p.map((v) => v * m.unit)),
          );
      }
      const turn = (b: string, x = 0, y = 0, z = 0) => key(b, [x, y, z]);
      const lift = (y: number) => key("pose", [0, y, 0], "translation");
      if (name === "idle") {
        key("torso", [0, 330 + 4 * (1 - Math.cos(t)), 0], "translation");
        turn("torso", -0.037 - 0.026 * w, 0.045 * w, 0.03 + 0.023 * w);
        turn("head", 0.037 * w, 0.17 * Math.sin(t) ** 3, -0.049 - 0.055 * w);
        turn("arm-1", 0.22 + 0.12 * w, 0, -0.12);
        turn("forearm-1", 0.28 + 0.07 * w);
        for (const s of [-1, 1]) {
          turn("brow" + s, 0, 0, 0.14 * w * s);
          key("eye" + s, [1, i === 11 ? 0.09 : 1, 1], "scale");
          turn("ear" + s, 0, 0.1 * w * s, s * 0.16 * Math.max(w, 0) ** 5);
        }
      } else if (name === "walk" || name === "run") {
        const run = name === "run";
        // Match the supporting ankle height. Only the run has a flight phase.
        const reach = run ? 0.82 : 0.45;
        const extension = 262 * (1 - Math.cos(reach * Math.cos(t)));
        lift(-extension + (run ? 105 * Math.cos(t) ** 6 : 0));
        turn("torso", run ? -0.26 : -0.08, 0.14 * Math.cos(t), 0.047 * w);
        turn("head", run ? 0.21 : 0.06, -0.12 * Math.cos(t));
        for (const s of [-1, 1]) {
          const stride = s * Math.cos(t) * reach,
            bend = Math.max(0, -s * w) * (run ? 1.18 : 0.53);
          turn("leg" + s, stride + bend * 0.36);
          turn("shin" + s, -bend);
          turn("foot" + s, -stride + bend * 0.64);
          turn(
            "arm" + s,
            -stride * (cat && s === 1 ? 0.26 : 1),
            0,
            s * (run ? 0.25 : 0.09),
          );
          turn("forearm" + s, cat && s === 1 ? 0 : run ? 0.68 : 0.26);
        }
      } else if (name === "jump") {
        lift(31 * a);
        turn("torso", -0.22 * a);
        turn("head", 0.32 * a);
        for (const s of [-1, 1]) {
          turn("arm" + s, 0.34 * a, 0, s * a * (cat && s === 1 ? 0.26 : 1.55));
          turn("leg" + s, (0.56 + s * 0.43) * a);
          turn("shin" + s, -0.94 * a);
        }
      } else if (cat) {
        const sweep = [0, -0.55, -0.89, -0.58, 0.12, 0.87, 1.02, 0.85, 0.85, 0][
          i
        ];
        turn("torso", -0.26 * a, sweep * 0.68, -0.08 * a);
        turn("head", 0.16 * a, -0.38 * sweep);
        turn("arm1", 0.38 * a, 0.72 * sweep, 0.14 * a);
        turn(
          "grip",
          -1.92 *
            Math.max(0, Math.min(1, (frame - 4.5) / 7.5, (n - frame) / 5.4)),
          -0.19 * sweep,
          0.14 * sweep,
        );
        turn("arm-1", -0.48 * a, 0, -0.82 * a);
      } else {
        lift([0, 105, 175, 96, 0, 18, 0][i]);
        turn("pose", 0, [0, 0.36, pi, 2 * pi, 2 * pi, 2 * pi, 2 * pi][i]);
        turn("torso", -0.56 * f, 0, 0.22 * a);
        for (const s of [-1, 1]) {
          turn("ear" + s, 0, 0, -s * 0.85 * f);
          turn("arm" + s, 0.45 * a, 0, s * 2.35 * a);
          turn("leg" + s, s * 0.61 * a);
        }
      }
      turn("tail", 0.09 * w, 0.25 * w);
      turn("tip", 0.23 * w, 0.27 * Math.sin(t - 0.42));
      if (cat) turn("cap", 0, 0.08 * w, 0.09 * w);
      else {
        turn("pack", 0.12 * w);
        for (const s of [-1, 1])
          turn("scarf" + s, 0.17 * Math.sin(t + s * 0.47), 0, 0.09 * w);
      }
    });
    return { name, times: frames.map((f) => f / 30), tracks };
  });
}
