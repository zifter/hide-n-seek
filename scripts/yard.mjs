// Packs the two rings around the house (assets/blender/yard.py) into the picture that the game loads: trees above, town
// below, colours multiplied by alpha so that no dark edge comes in when it is drawn small.
//
//     node scripts/yard.mjs <near.png> <far.png>
import sharp from "sharp";

const parts = await Promise.all(process.argv.slice(2, 4).map((f) => sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true })));
const { width, height } = parts[0].info;
const data = Buffer.concat(parts.map((p) => p.data));
for (let i = 0; i < data.length; i += 4) for (let k = 0; k < 3; k++) data[i + k] = Math.round((data[i + k] * data[i + 3]) / 255);
const out = await sharp(data, { raw: { width, height: 2 * height, channels: 4 } })
  .webp({ quality: 82, alphaQuality: 90, effort: 6, exact: true })
  .toFile("public/assets/env/yard.webp");
console.log(out);
