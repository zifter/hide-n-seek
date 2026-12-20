import { encodeMaps } from "./atlas";
const palette = [
  0xd59756, 0x854939, 0xffe6b6, 0x302a3a, 0xf5ae47, 0x208b8e, 0xdd5044,
  0xffb629, 0x76a343, 0x355074, 0xfff6dd, 0xc96a49, 0x87ceeb, 0xecc890,
  0x8bcac1, 0xad3744,
];
export function surfaces(size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!,
    maps = [0, 1, 2].map(() => ctx.createImageData(size, size));
  const width = size / 4;
  let seed = 127;
  const rnd = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296 - 0.5;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const t = Math.floor(y / width) * 4 + Math.floor(x / width),
        i = (y * size + x) * 4;
      const u = ((x % width) / width - 0.048) / 0.904,
        v = ((y % width) / width - 0.048) / 0.904;
      const grain = rnd(),
        wood = t < 2,
        cloth = [5, 6, 9, 15].includes(t);
      const glaze = [3, 4, 10, 12, 14].includes(t);
      const edge = Math.min(u, v, 1 - u, 1 - v);
      let color = palette[t],
        tone = 0.96 + 0.032 * grain,
        relief = grain * 5;
      if (wood) {
        const line =
          110 * v +
          2 * Math.sin(13 * v + 4 * u) +
          Math.sin(17 * u + v * 22) * 0.45;
        tone +=
          0.055 * Math.cos(line) +
          0.038 * Math.sin(line * 2.7) +
          0.035 * Math.sin(21 * v + u * 2);
        relief += Math.cos(line) * 9;
      } else if (cloth) {
        const thread = Math.sin(x * 2.3) * Math.cos(y * 2.3);
        tone += 0.052 * thread + 0.045 * grain;
        relief += thread * 18;
      }
      if (t === 13 && Math.abs(Math.sin(u * 19)) < 0.17) tone *= 0.93;
      if (t === 14) {
        const seam = Math.min(
          Math.abs(Math.sin(u * Math.PI * 4)),
          Math.abs(Math.sin(v * Math.PI * 4)),
        );
        if (seam < 0.1) color = 0xffefcb;
        else if (
          Math.abs(Math.cos(u * Math.PI * 4)) +
            Math.abs(Math.cos(v * Math.PI * 4)) >
          1.82
        )
          color = 0x407878;
      }
      if (t === 15) {
        const diamond = (a: number) => Math.abs((a % 1) - 0.5);
        const pattern = diamond(u * 6) + diamond(v * 3);
        if (edge < 0.05 || (edge > 0.083 && edge < 0.105) || pattern < 0.22)
          color = 0xffcc79;
        if (pattern < 0.115 || (edge > 0.05 && edge < 0.083)) color = 0x244962;
      }
      maps[0].data.set(
        [16, 8, 0].map((k) => ((color >> k) & 255) * tone).concat(255),
        i,
      );
      maps[1].data.set([128 + grain * 6, 128 + relief, 255, 255], i);
      maps[2].data.set(
        [
          Math.min(255, 230 + Math.max(0, edge) * 220),
          glaze ? 73 : cloth ? 205 : 150,
          t === 4 ? 155 : 0,
          255,
        ],
        i,
      );
    }
  return encodeMaps(ctx, maps);
}
