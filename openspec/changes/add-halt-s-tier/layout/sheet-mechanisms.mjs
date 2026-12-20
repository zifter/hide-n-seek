// The halt's mechanisms sheet: side views to scale (40 px per metre) with both bodies.
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const DEFS = `<defs><marker id="ar" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto-start-reverse"><path d="M0,0 L8,4 L0,8 z" fill="#495057" opacity="0.7"/></marker><marker id="arm" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#d6336c"/></marker></defs>`;

export function svgMechanisms() {
  const W = 1340, H = 940;
  const s = 40;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Helvetica, Arial, sans-serif" font-size="11">`, DEFS, `<rect width="100%" height="100%" fill="#fbfaf7"/>`];
  out.push(`<text x="24" y="28" font-size="18" font-weight="bold">Branch-Line Halt: mechanisms by phase (side views, 40 px per metre; mouse 0.36 m and cat 1.0 m to scale)</text>`);
  const mouse = (x, y) => `<rect x="${x - 6}" y="${y - 0.36 * s}" width="13" height="${0.36 * s}" rx="6" fill="#868e96"/>`;
  const cat = (x, y) => `<rect x="${x - 10}" y="${y - 1.0 * s}" width="20" height="${1.0 * s}" rx="9" fill="#e8590c" opacity="0.8"/>`;
  const box = (x, y, title, color, lines) => {
    out.push(`<rect x="${x}" y="${y}" width="425" height="285" fill="#fff" stroke="${color}" stroke-width="1.5" rx="6"/>`);
    out.push(`<text x="${x + 12}" y="${y + 20}" font-size="13" font-weight="bold" fill="${color}">${esc(title)}</text>`);
    lines.forEach((l, i) => out.push(`<text x="${x + 12}" y="${y + 200 + i * 14}" fill="#495057">${esc(l)}</text>`));
  };
  // Row 1
  box(16, 44, "P2 Parcel belt (S, the staff corridor)", "#d6336c", ["6 m x 0.8 m, top 0.25 m (a step: carriers board it),", "0.8 m/s west, always on. Walkways of 0.6 m on both", "sides. Static boxes with a surface velocity; the server", "credits the belt only while a body is supported by it."]);
  {
    const x0 = 60, yb = 44 + 160;
    out.push(`<line x1="${x0 - 20}" y1="${yb}" x2="${x0 + 330}" y2="${yb}" stroke="#adb5bd" stroke-width="3"/>`);
    out.push(`<rect x="${x0}" y="${yb - 0.25 * s}" width="${6 * s}" height="${0.25 * s}" fill="#ffc9de" stroke="#d6336c"/>`);
    for (let i = 0; i < 4; i++) out.push(`<line x1="${x0 + 220 - i * 60}" y1="${yb - 0.25 * s - 6}" x2="${x0 + 185 - i * 60}" y2="${yb - 0.25 * s - 6}" stroke="#d6336c" stroke-width="2" marker-end="url(#arm)"/>`);
    out.push(mouse(x0 + 90, yb - 0.25 * s));
    out.push(cat(x0 + 290, yb));
    out.push(`<text x="${x0 + 250}" y="${yb + 14}">walkway</text>`);
  }
  box(457, 44, "P3 Luggage lift (fixture; in the halt by P4: L ground-upper)", "#1864ab", ["Cage 1.4 x 1.4 m, grille doors (the net and sight pass).", "1.2 m/s: 3.6 m in 3.0 s; doors close 1 s before. Riders", "are out of reach at most 3.0 s; at a stop they are nettable", "through the grille. In LG it serves the cellar (3.0 m)."]);
  {
    const x0 = 520, yb = 44 + 175;
    for (const [lab, y] of [["upper 3.6", 0], ["ground 0", -3]]) {
      const yy = yb - 20 - (y + 3) * 0.75 * s * 0.7;
      out.push(`<line x1="${x0}" y1="${yy}" x2="${x0 + 280}" y2="${yy}" stroke="#adb5bd" stroke-width="3"/><text x="${x0 + 285}" y="${yy + 4}">${lab}</text>`);
    }
    const top = yb - 20 - 3 * 0.75 * s * 0.7;
    out.push(`<rect x="${x0 + 110}" y="${top - 56}" width="56" height="56" fill="#d0ebff" stroke="#1864ab" stroke-width="2"/>`);
    for (let i = 0; i < 6; i++) out.push(`<line x1="${x0 + 113 + i * 9}" y1="${top - 54}" x2="${x0 + 113 + i * 9}" y2="${top - 2}" stroke="#1864ab" opacity="0.5"/>`);
    out.push(cat(x0 + 138, top));
    out.push(`<line x1="${x0 + 138}" y1="${top}" x2="${x0 + 138}" y2="${yb - 20}" stroke="#1864ab" stroke-dasharray="3 3"/>`);
  }
  box(898, 44, "P4 See-saws (S platform; M track bed)", "#e8590c", ["Plank 2.4 x 0.5 m on a 0.45 m fulcrum; ends at 0.0 and", "0.9 m. Standing 0.3 s on the high end tips it in 0.5 s;", "concurrent riders: the heavier side by body count wins,", "ties keep the state. Collision: 6 steps of 0.15 m."]);
  {
    const cx = 898 + 200, yb = 44 + 165;
    out.push(`<line x1="${cx - 160}" y1="${yb}" x2="${cx + 160}" y2="${yb}" stroke="#adb5bd" stroke-width="3"/>`);
    out.push(`<path d="M${cx - 10},${yb} L${cx + 10},${yb} L${cx},${yb - 0.45 * s} Z" fill="#d9480f"/>`);
    out.push(`<line x1="${cx - 1.2 * s}" y1="${yb}" x2="${cx + 1.2 * s}" y2="${yb - 0.9 * s}" stroke="#d9480f" stroke-width="7"/>`);
    out.push(`<rect x="${cx + 1.2 * s + 4}" y="${yb - 1.2 * s}" width="70" height="6" fill="#868e96"/><text x="${cx + 1.2 * s + 4}" y="${yb - 1.2 * s - 5}">shelf 1.2 m / lip</text>`);
    out.push(mouse(cx - 1.0 * s, yb - 0.08 * s));
  }
  // Row 2
  box(16, 340, "P4 Trapdoor and lever (LG: luggage room)", "#e8590c", ["1.2 x 1.2 m. The lever (Use) starts a 1.2 s countdown", "ring on the trapdoor, then it opens for 3 s; 25 s lock.", "A 3 m fall onto the coal heap, no stun. Static exits: the", "coal stair to the yard and the stair to the luggage room."]);
  {
    const x0 = 90, yb = 340 + 100;
    out.push(`<line x1="${x0}" y1="${yb}" x2="${x0 + 100}" y2="${yb}" stroke="#adb5bd" stroke-width="4"/><line x1="${x0 + 148}" y1="${yb}" x2="${x0 + 260}" y2="${yb}" stroke="#adb5bd" stroke-width="4"/>`);
    out.push(`<line x1="${x0 + 100}" y1="${yb}" x2="${x0 + 100}" y2="${yb + 46}" stroke="#c92a2a" stroke-width="4"/>`);
    out.push(`<path d="M${x0 + 70},${yb + 80} Q ${x0 + 125},${yb + 45} ${x0 + 180},${yb + 80} Z" fill="#495057"/>`);
    out.push(`<circle cx="${x0 + 124}" cy="${yb - 25}" r="16" fill="none" stroke="#c92a2a" stroke-width="3" stroke-dasharray="70 30"/><text x="${x0 + 146}" y="${yb - 30}">1.2 s</text>`);
    out.push(`<line x1="${x0 + 240}" y1="${yb - 40}" x2="${x0 + 250}" y2="${yb - 10}" stroke="#343a40" stroke-width="3"/><text x="${x0 + 210}" y="${yb - 44}">lever</text>`);
  }
  box(457, 340, "P4 Dumbwaiter (mice; L: café to the flat kitchen)", "#e8590c", ["Box 0.6 x 0.6 x 0.5 m; the cat does not fit. 1.2 m/s:", "3.6 m in 3.0 s, so a rider is out of reach at most 3 s.", "The hatch stays open at a stop (4 s), so a", "rider there is nettable from the hatch front."]);
  {
    const x0 = 600, yb = 340 + 170;
    out.push(`<rect x="${x0}" y="${yb - 140}" width="34" height="140" fill="none" stroke="#1864ab" stroke-dasharray="3 3"/><rect x="${x0 + 3}" y="${yb - 80}" width="28" height="24" fill="#d0ebff" stroke="#1864ab" stroke-width="2"/>`);
    out.push(mouse(x0 + 17, yb - 56));
    for (const [lab, y] of [["flat kitchen", yb - 140], ["café", yb]]) out.push(`<text x="${x0 + 44}" y="${y + 4}">${lab}</text>`);
  }
  box(898, 340, "P4 Mail chute (L: parlour to the ticket office)", "#e8590c", ["A one-way slide for mice and carriers, 0.44 m bore (the cat", "does not fit). Top in the parlour at (8.4, 9.5), bottom in", "the ticket office at (8.4, 11.1): 3.6 m down over 1.6 m.", "Static geometry; the landing has three exits."]);
  {
    const x0 = 1000, yb = 340 + 60;
    out.push(`<path d="M${x0},${yb} L${x0 + 64},${yb + 120}" stroke="#7048e8" stroke-width="16" opacity="0.4"/>`);
    out.push(mouse(x0 + 14, yb + 30));
    out.push(`<line x1="${x0 - 40}" y1="${yb}" x2="${x0 + 10}" y2="${yb}" stroke="#adb5bd" stroke-width="3"/><line x1="${x0 + 50}" y1="${yb + 124}" x2="${x0 + 160}" y2="${yb + 124}" stroke="#adb5bd" stroke-width="3"/>`);
  }
  // Row 3
  box(16, 636, "P5 Turntable, experimental (LG yard)", "#5c940d", ["Deck 4.8 x 1.2 m: two rows of 15 squares of 0.6 m every", "0.3 m (continuous at any angle); its boxes sweep a 5.09 m", "circle, so the pit is 5.4 m wide and 0.9 m deep, with lips.", "90° in 3 s every 12 s. Motion off: a fixed bridge."]);
  {
    const cx = 210, cy = 636 + 110, r = 62;
    out.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="#e9ecef" stroke="#495057" stroke-width="2"/>`);
    const a = Math.PI / 6;
    for (let i = -7; i <= 7; i++) for (const off of [-0.3, 0.3]) {
      const px = cx + Math.cos(a) * i * 0.3 * 0.62 * s - Math.sin(a) * off * 0.62 * s;
      const py = cy + Math.sin(a) * i * 0.3 * 0.62 * s + Math.cos(a) * off * 0.62 * s;
      out.push(`<rect x="${px - 7}" y="${py - 7}" width="14" height="14" fill="#adb5bd" stroke="#343a40" stroke-width="0.6"/>`);
    }
    out.push(`<text x="${cx + r + 10}" y="${cy}">deck at 30°</text>`);
  }
  box(457, 636, "P5 Crate hoist, experimental (LG shed)", "#5c940d", ["A 0.8 m crate on a rope swings between the floor and the", "1.6 m loft every 8 s (translation only). Mice ride it; the", "cat climbs a walkable stair to the loft. With motion off,", "a crate stack of 0.29 m steps reaches the loft."]);
  {
    const x0 = 560, y0 = 636 + 50;
    out.push(`<line x1="${x0 + 100}" y1="${y0}" x2="${x0 + 40}" y2="${y0 + 100}" stroke="#5c940d" stroke-width="2"/><path d="M${x0 + 20},${y0 + 110} Q ${x0 + 100},${y0 + 150} ${x0 + 200},${y0 + 70}" fill="none" stroke="#5c940d" stroke-dasharray="4 3" marker-end="url(#ar)"/>`);
    out.push(`<rect x="${x0 + 24}" y="${y0 + 100}" width="32" height="26" fill="#94d82d" stroke="#5c940d"/>`);
    out.push(`<rect x="${x0 + 200}" y="${y0 + 64}" width="100" height="6" fill="#868e96"/><text x="${x0 + 220}" y="${y0 + 58}">loft 1.6 m</text>`);
  }
  box(898, 636, "Who can use what", "#495057", ["Cat: belt, lift, see-saws, lever; falls through the trapdoor.", "Mouse: all. Mouse only: dumbwaiter, chute, hoist crate.", "Carrier: belt, lift, dumbwaiter, chute, turntable.", "Disguised: belt, lift, turntable. Ghost: passes through."]);
  out.push("</svg>");
  return out.join("\n");
}
