// The two alternative settings (overview sketches only).
const PAD = 36;
const laneColor = { north: "#d9ecff", mid: "#ffe9c7", west: "#e8f5e1", east: "#f6e3f3", south: "#e6e3f7", flank: "#e4e1dc", upper: "#fff6cf", yard: "#e1f0da", cellar: "#dcdcdc" };
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const DEFS = "";
function svgOption(title, pitch, rooms, notes, w, h) {
  const s = 17;
  const W = PAD * 2 + w * s + 330;
  const H = Math.max(PAD * 2 + (h - Math.min(0, ...rooms.map((r) => r[2]))) * s + 40, 120 + pitch.length * 15);
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Helvetica, Arial, sans-serif" font-size="11">`, DEFS, `<rect width="100%" height="100%" fill="#fbfaf7"/>`];
  out.push(`<text x="${PAD}" y="24" font-size="17" font-weight="bold">${esc(title)}</text>`);
  const zMin = Math.min(0, ...rooms.map((r) => r[2]));
  const X = (x) => PAD + x * s;
  const Y = (z) => PAD + 20 + (z - zMin) * s;
  for (const [name, x0, z0, x1, z1, lane, tier] of rooms) {
    out.push(`<rect x="${X(x0)}" y="${Y(z0)}" width="${(x1 - x0) * s}" height="${(z1 - z0) * s}" fill="${laneColor[lane]}" stroke="#444" stroke-width="1.4"/>`);
    out.push(`<text x="${X(x0) + 4}" y="${Y(z0) + 13}" font-weight="bold">${esc(name)}</text>`);
    out.push(`<text x="${X(x0) + 4}" y="${Y(z0) + 26}" fill="#666">tier ${tier}</text>`);
  }
  for (const [x, z, label, color] of notes) {
    out.push(`<circle cx="${X(x)}" cy="${Y(z)}" r="7" fill="${color}" stroke="#fff"/><text x="${X(x) + 10}" y="${Y(z) + 4}" font-size="10">${esc(label)}</text>`);
  }
  let ly = PAD + 30;
  const lx = W - 320;
  for (const p of pitch) {
    out.push(`<text x="${lx}" y="${ly}">${esc(p)}</text>`);
    ly += 15;
  }
  out.push("</svg>");
  return out.join("\n");
}
const sandstone = svgOption(
  "Option B: Sandstone Hill Town (overview, terraces seen from above)",
  [
    "Pitch: a sun-baked southern hill town at mouse scale.",
    "Three terraces stepped up a slope; lanes are the",
    "lower street, the market square (mid) and the upper",
    "rooftop walk, joined by stairs and alleys.",
    "Mechanics: a well bucket (lift) from the square to the",
    "cistern; a water wheel (rotating platform) on the",
    "aqueduct; awning see-saws at the stalls; a laundry",
    "pulley line between the terraces; a grain chute.",
    "Floors: cistern, street, square, rooftops, bell tower.",
    "For: open and sunny, very different from the house.",
    "Against: mostly outdoors (sky, wide sightlines, more",
    "art: facades, awnings, sky); weaker rooms for hiding;",
    "a new outdoor lighting set; heavier on phones.",
  ],
  [
    ["Lower street", 0, 16, 34, 22, "south", "S"],
    ["Market square (well)", 8, 8, 26, 16, "mid", "S"],
    ["Potter's yard", 0, 8, 8, 16, "west", "S"],
    ["Bakery court", 26, 8, 34, 16, "east", "S"],
    ["Rooftop walk", 0, 2, 34, 8, "north", "M"],
    ["Cistern (under the square)", 10, 22, 24, 27, "cellar", "M"],
    ["Bell tower and aqueduct", 0, -4, 34, 2, "upper", "L / LG"],
  ],
  [
    [17, 12, "well bucket (lift to the cistern)", "#1864ab"],
    [30, -1, "water wheel (rotating)", "#495057"],
    [12, 14, "awning see-saw", "#d9480f"],
    [5, 5, "laundry pulley line", "#5c940d"],
    [24, 19, "grain chute", "#7048e8"],
  ],
  34,
  31,
);
const clockworks = svgOption(
  "Option C: The Clockmaker's Workshop (overview, floors stacked left to right)",
  [
    "Pitch: an old clock-and-toy workshop in a narrow",
    "town house, four floors round a tall stairwell.",
    "Lanes: the front shop, the workbench room (mid)",
    "and the back stair; the stairwell is the vertical mid.",
    "Mechanics: a counterweight lift (the clock weights),",
    "turning gears as rotating platforms, a pendulum",
    "swing, a toy train loop (conveyor), a cuckoo trapdoor.",
    "For: the richest mechanics; compact and vertical.",
    "Against: everything moves (hard to validate and to",
    "read on a phone); gears and pendulum collide in",
    "rotation, which our box physics does not model;",
    "close to the house's indoor rooms in mood.",
  ],
  [
    ["Front shop", 0, 0, 12, 6, "north", "S"],
    ["Workbench room", 0, 6, 12, 12, "mid", "S"],
    ["Back stair", 0, 12, 12, 15, "south", "S"],
    ["Toy room (1st)", 14, 0, 26, 12, "upper", "M"],
    ["Gear loft (2nd)", 28, 0, 40, 12, "upper", "L"],
    ["Cellar store", 14, 13, 26, 18, "cellar", "M"],
  ],
  [
    [6, 9, "counterweight lift", "#1864ab"],
    [34, 6, "gear platforms (rotating)", "#495057"],
    [20, 6, "toy train loop (conveyor)", "#d6336c"],
    [37, 10, "pendulum swing", "#5c940d"],
    [10, 3, "cuckoo trapdoor", "#c92a2a"],
  ],
  40,
  18,
);
export function svgAlternatives() {
  return { "option-b-sandstone-town.svg": sandstone, "option-c-clockmakers-workshop.svg": clockworks };
}
