// Each island gets an 8px gutter. Bake fibre relief and stitch channels in tangent space.
export function atlas(cat: boolean) {
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const ctx = c.getContext("2d")!,
    maps = [0, 1, 2].map(() => ctx.createImageData(1024, 1024));
  const fur = cat ? 0xf98130 : 0xa9887e,
    ivory = 0xffedcd,
    rust = 0xa83c20;
  const palette = [
    fur,
    fur,
    fur,
    cat ? fur : 0xf69599,
    ivory,
    0xf78085,
    0x28182a,
    0xfffcf4,
    0xffffff,
    0x9898ae,
    0xffb629,
    0xb7e754,
    0x394496,
    0x9c4929,
    0xffdfa4,
    rust,
  ];
  let seed = 127;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296 - 0.5;
  for (let y = 0; y < 1024; y++)
    for (let x = 0; x < 1024; x++) {
      const t = (y >> 8) * 4 + (x >> 8),
        u = ((x % 256) / 256 - 0.035) / 0.93,
        v = 1 - ((y % 256) / 256 - 0.035) / 0.93;
      const a = Math.abs(u - 0.5),
        fibre = random(),
        cloth = [8, 9, 12].includes(t),
        shiny = [6, 7, 10, 11].includes(t);
      let color = palette[t],
        alpha = 255;
      let shade =
        0.86 + 0.14 * Math.sin(Math.PI * Math.min(1, Math.max(0, v)) * 0.8);
      if (
        t === 1 &&
        a < 0.127 + 0.068 * Math.sin(4 * v) + 0.012 * Math.cos(21 * v) &&
        v > 0.135 + 4 * a * a
      )
        color = ivory;
      if (t === 2 && cat) {
        if (
          v >
            0.69 +
              Math.min(a, Math.abs(a - 0.056)) * 11 +
              (a > 0.03 ? 0.06 : 0) &&
          a < 0.09
        )
          color = rust;
        for (const h of [0.36, 0.49])
          if (
            a > 0.128 &&
            Math.abs(v - h - 0.32 * (a - 0.13)) <
              Math.min(0.045, (a - 0.128) * 0.49)
          )
            color = rust;
      }
      if (t === 3 && cat)
        color = v > 0.81 ? ivory : (v * 4.3) % 1 > 0.56 ? rust : fur;
      if (t === 5) shade += 0.12 * Math.cos(6 * (v - 0.5));
      if (t === 11) shade = 0.54 + 0.62 * (1 - v);
      if (t === 12 && (v * 4) % 1 < 0.27) color = ivory;
      if (t === 13)
        shade += 0.07 * Math.sin(109 * u + Math.sin(18 * v + u * 40));
      if (
        t === 14 &&
        Math.min(
          ...[-1, 1].map((s) =>
            Math.abs(Math.sin(Math.PI * (u * 16 + s * v * 6))),
          ),
        ) > 0.21
      )
        alpha = 0;
      const seam =
        cloth && (Math.abs(v - 0.18) < 0.014 || Math.abs(v - 0.82) < 0.014);
      const weave = Math.sin(x * 1.6) * Math.sin(y * 1.6);
      shade += shiny
        ? 0.005 * fibre
        : cloth
          ? 0.05 * weave + 0.035 * fibre
          : 0.058 * fibre +
            0.018 * Math.sin(349 * u + Math.sin(v * 16 + u * 45));
      if (seam) shade *= Math.cos(125 * u) > -0.25 ? 1.12 : 0.76;
      const offset = (y * 1024 + x) * 4;
      maps[0].data.set(
        [16, 8, 0].map((k) => ((color >> k) & 255) * shade).concat(alpha),
        offset,
      );
      const strength = shiny ? 1 : cloth ? 14 : 7;
      maps[1].data.set(
        [
          128 + strength * (random() + weave),
          128 + strength * random(),
          255,
          255,
        ],
        offset,
      );
      maps[2].data.set(
        [
          seam ? 203 : 230 + 25 * Math.sin(v * Math.PI),
          shiny ? 66 : cloth ? 210 : 174 + 12 * fibre,
          t === 10 ? 172 : 0,
          255,
        ],
        offset,
      );
    }
  return encodeMaps(ctx, maps);
}
export function encodeMaps(ctx: CanvasRenderingContext2D, maps: ImageData[]) {
  const c = ctx.canvas;
  return maps.map((m, i) => {
    ctx.putImageData(m, 0, 0);
    const bytes = Uint8Array.from(
      atob(c.toDataURL("image/webp", [0.83, 0.64, 0.78][i]).split(",")[1]),
      (c) => c.charCodeAt(0),
    );
    // Chromium embeds an sRGB profile even in data textures. glTF assigns colour
    // space by texture slot, so remove the redundant WebP ICC chunk.
    const data = new DataView(bytes.buffer);
    if (data.getUint32(30) === 0x49434350) {
      const size = data.getUint32(34, true);
      const skip = 8 + size + (size % 2);
      bytes.copyWithin(30, 30 + skip);
      bytes[20] &= ~0x20;
      data.setUint32(4, bytes.length - skip - 8, true);
      return bytes.slice(0, -skip);
    }
    return bytes;
  });
}
