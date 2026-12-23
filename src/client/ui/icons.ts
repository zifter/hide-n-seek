// One inline SVG icon sprite, drawn for this game in this repository (MIT), interface v3
// (redesign-game-ui D1). 24 px grid, 2 px stroke, straight facets only, like the low-poly models:
// round shapes are octagons, the mouse hole is a five-facet arch on a baseline. Butt caps, miter
// joins, at most one solid detail per icon. Icons are referenced with <use href="#i-name">.

type Pt = [number, number];
const f = (n: number) => String(+n.toFixed(2));
const pts = (a: Pt[]) => a.map(([x, y]) => `${f(x)},${f(y)}`).join(" ");
/** An n-gon approximating a circle or an ellipse. */
const ngon = (cx: number, cy: number, rx: number, ry = rx, n = 8, rot = 22.5): Pt[] =>
  Array.from({ length: n }, (_, k) => {
    const a = ((rot + (360 / n) * k) * Math.PI) / 180;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as Pt;
  });
/** An arch: vertical sides from the baseline up to `springY`, then a four-facet top. */
const arch = (x1: number, x2: number, baseY: number, springY: number): Pt[] => {
  const cx = (x1 + x2) / 2;
  const r = (x2 - x1) / 2;
  const top = [180, 225, 270, 315, 360].map((d) => [cx + r * Math.cos((d * Math.PI) / 180), springY + r * Math.sin((d * Math.PI) / 180)] as Pt);
  return [[x1, baseY], ...top, [x2, baseY]];
};
const poly = (a: Pt[], closed = false) => `<${closed ? "polygon" : "polyline"} points="${pts(a)}"/>`;
const solid = (a: Pt[]) => `<polygon points="${pts(a)}" fill="currentColor" stroke="none"/>`;
const cut = (a: Pt[]) => `<polygon points="${pts(a)}" fill="var(--icon-cut, #17130f)" stroke="none"/>`;
const line = (x1: number, y1: number, x2: number, y2: number) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
const diamond = (cx: number, cy: number, r: number) => solid([[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]]);

const MASK: Pt[] = [[2.5, 9], [5, 6.5], [12, 7.8], [19, 6.5], [21.5, 9], [20, 14.5], [15.5, 16.5], [12, 13.2], [8.5, 16.5], [4, 14.5]];
const HEAD: Pt[] = [[5.5, 13], [7.5, 10], [12, 9], [16.5, 10], [18.5, 13], [16, 18.5], [12, 20.5], [8, 18.5]];
const WEDGE: Pt[] = [[3, 18], [21, 18], [21, 8], [3, 13.5]];
const SPEAKER: Pt[] = [[3, 9], [7, 9], [13, 4], [13, 20], [7, 15], [3, 15]];
const mouseHead = (dy = 0) => `<polygon points="${pts(HEAD.map(([x, y]) => [x, y + dy] as Pt))}" fill="var(--icon-cut, #17130f)"/>`;

/** Three quarters of a turn seen from above, with an arrow head at the end. */
const turnIcon = (left: boolean) => {
  const m = ([x, y]: Pt): Pt => [left ? 24 - x : x, y];
  const way = [-22.5, -67.5, -112.5, -157.5, -202.5, -247.5, -292.5].map((d) => [12 + 7.5 * Math.cos((d * Math.PI) / 180), 13 + 7.5 * Math.sin((d * Math.PI) / 180)] as Pt);
  return poly(way.map(m)) + solid(([[22.6, 7], [21.6, 14.4], [15.4, 10.6]] as Pt[]).map(m));
};
const P = {
  // Game
  cheese: poly(WEDGE, true) + solid(ngon(15.5, 13.6, 1.5, 1.5, 6, 0)) + solid(ngon(9, 15.6, 1.2, 1.2, 6, 0)),
  "cheese-fill": `<polygon points="${pts(WEDGE)}" fill="currentColor"/>` + cut(ngon(15.5, 13.6, 1.6, 1.6, 6, 0)) + cut(ngon(9, 15.6, 1.3, 1.3, 6, 0)),
  // A hanging lamp and its cord with the handle.
  lamp: line(11, 2, 11, 5.5) + poly([[7.5, 5.5], [14.5, 5.5], [19, 13.5], [3, 13.5]], true) + solid([[8.5, 13.5], [13.5, 13.5], [12.5, 16.5], [9.5, 16.5]]) + line(17, 13.5, 17, 19) + diamond(17, 20.3, 2),
  hole: line(2, 20, 22, 20) + solid(arch(6.5, 17.5, 20, 12.5)),
  net: poly(ngon(9, 7.5, 6.5, 2.8), true) + poly([[2.5, 7.5], [4.5, 14], [9, 17.5], [13.5, 14], [15.5, 7.5]]) + line(3.6, 11.8, 14.4, 11.8) + line(9, 10.3, 9, 17.5) + line(15.2, 6.2, 21.5, 2.5),
  mask: poly(MASK, true) + diamond(8, 11, 1.9) + diamond(16, 11, 1.9),
  spare: `<g transform="translate(0 3) scale(.8)">${poly(MASK, true)}${diamond(8, 11, 1.9)}${diamond(16, 11, 1.9)}</g>` + line(19, 1.5, 19, 8.5) + line(15.5, 5, 22.5, 5),
  jump: line(2, 20, 9, 20) + poly([[5.5, 17], [7.5, 10.5], [11.5, 6.5], [15.5, 6.5], [18.5, 10]]) + solid([[21, 13.5], [16, 11.5], [20.5, 8.5]]),
  turnRight: turnIcon(false),
  turnLeft: turnIcon(true),
  take: poly([[5, 21], [19, 21], [19, 15], [5, 18.5]], true) + line(12, 12, 12, 3.5) + poly([[8, 7.5], [12, 3.5], [16, 7.5]]),
  drop: poly([[5, 9], [19, 9], [19, 3], [5, 6.5]], true) + line(12, 12, 12, 20.5) + poly([[8, 16.5], [12, 20.5], [16, 16.5]]),
  mouse: poly(ngon(6.5, 7.5, 3.6), true) + poly(ngon(17.5, 7.5, 3.6), true) + mouseHead() + diamond(10, 14, 1.2) + diamond(14, 14, 1.2),
  bot: line(12, 9, 12, 4.5) + diamond(12, 2.8, 1.9) + poly(ngon(6.5, 9.5, 3), true) + poly(ngon(17.5, 9.5, 3), true) + mouseHead(1) + diamond(10, 15, 1.2) + diamond(14, 15, 1.2),
  cat: poly([[4, 12.5], [5, 3.5], [9.5, 7.5], [14.5, 7.5], [19, 3.5], [20, 12.5], [17.5, 18], [12, 20.5], [6.5, 18]], true) + solid([[8, 12.5], [10.5, 12.5], [9.6, 14], [8.6, 14]]) + solid([[13.5, 12.5], [16, 12.5], [15.4, 14], [14.4, 14]]),
  host: line(3, 20, 21, 20) + poly([[5.5, 20], [7.5, 12], [11, 7], [16, 4.5], [20, 7], [16.5, 10], [18.5, 20]]) + line(6.6, 15.5, 17.8, 15.5) + diamond(20, 10.5, 2.2),
  ghost: poly([...arch(5, 19, 20, 11), [16.7, 18], [14.3, 20], [12, 18], [9.7, 20], [7.3, 18]], true) + diamond(9.5, 11.5, 1.5) + diamond(14.5, 11.5, 1.5),
  prank: `<g transform="rotate(-24 11 14)">${poly([[5, 9], [15, 9], [15, 17.5], [13, 19.5], [7, 19.5], [5, 17.5]], true)}${poly([[15, 11], [18, 11], [18, 15.5], [15, 15.5]])}</g>` + line(17.5, 3, 19, 6) + line(21.5, 6.5, 19.5, 8),
  // Rings around the one who calls; the outer one is open.
  echo: diamond(12, 12, 2.6) + poly(ngon(12, 12, 6), true) + poly(ngon(12, 12, 10.4).slice(2, 6)) + poly([...ngon(12, 12, 10.4).slice(6), ...ngon(12, 12, 10.4).slice(0, 2)]),
  // The board from the side: the hoop open on its spring, and the pedal.
  trap: poly([[2, 16.5], [22, 16.5], [22, 21], [2, 21]], true) + poly([[6, 14], [10, 4.5], [18.5, 4.5], [20.5, 7]]) + diamond(6, 13.5, 2.8) + solid([[12.5, 15.5], [20.5, 15.5], [20.5, 11.5], [12.5, 13.5]]),
  // The cup on its round foot, with paper flying out.
  popper: `<g transform="rotate(38 8 16)">${poly([[4, 8.5], [12, 8.5], [10.5, 17], [5.5, 17]], true)}${solid([[4.5, 17], [11.5, 17], [11.5, 19.5], [9.5, 22], [6.5, 22], [4.5, 19.5]])}${line(4.5, 12.5, 11.5, 12.5)}</g>` + line(11, 6, 11.5, 2) + line(15, 7.5, 18.5, 4) + line(17.5, 12, 22, 12) + diamond(15, 2.8, 1.4) + diamond(20.5, 8, 1.4) + diamond(6.8, 4.5, 1.4),
  // A round cage with cat's ears; for the rescue its door stands open.
  cage: poly([[4, 20.5], [4, 11.5], [7, 7], [17, 7], [20, 11.5], [20, 20.5]]) + line(2, 20.5, 22, 20.5) + line(9.3, 7, 9.3, 20.5) + line(14.7, 7, 14.7, 20.5) + solid([[7.5, 7], [7.5, 1.5], [11, 4.5], [13, 4.5], [16.5, 1.5], [16.5, 7]]),
  rescue: poly([[14, 7], [7, 7], [4, 11.5], [4, 20.5]]) + line(2, 20.5, 14.5, 20.5) + line(9, 7, 9, 20.5) + solid([[5.5, 7], [5.5, 1.5], [9, 4.5], [11, 4.5], [14.5, 1.5], [14.5, 7]]) + poly([[14, 8.5], [21, 6], [21, 23], [14, 20.5]], true) + diamond(17.5, 14.5, 1.6),
  // A horn with a grip, and the net it blows out.
  netgun: poly([[2, 11], [5.5, 11], [9.5, 8], [9.5, 18], [5.5, 15], [2, 15]], true) + solid([[2.5, 15], [6, 15], [5.5, 21.5], [2, 21.5]]) + poly([[12.5, 13], [17.5, 5], [22.5, 13], [17.5, 21]], true) + line(15, 9, 20, 17) + line(20, 9, 15, 17) + diamond(17.5, 3.6, 1.6) + diamond(17.5, 22.2, 1.6),
  // A mouse under the net.
  tangled: poly(ngon(7, 6, 3.2), true) + poly(ngon(17, 6, 3.2), true) + poly([[2, 20], [5, 9.5], [19, 9.5], [22, 20]], true) + line(5, 9.5, 14, 20) + line(12, 9.5, 20.5, 18) + line(19, 9.5, 10, 20) + line(12, 9.5, 3.5, 18) + diamond(2.5, 21, 1.8) + diamond(12, 21, 1.8) + diamond(21.5, 21, 1.8),
  stick: poly(ngon(12, 12, 9), true) + solid(ngon(12, 12, 3.6)),
  look: line(4, 12, 20, 12) + poly([[8, 7], [3, 12], [8, 17]]) + poly([[16, 7], [21, 12], [16, 17]]),
  up: poly([[5, 15.5], [12, 8.5], [19, 15.5]]),
  down: poly([[5, 8.5], [12, 15.5], [19, 8.5]]),
  coin: poly(ngon(12, 12, 9), true) + solid(arch(8.8, 15.2, 17, 12.2)),
  eye: poly([[2, 12], [7, 6.5], [17, 6.5], [22, 12], [17, 17.5], [7, 17.5]], true) + diamond(12, 12, 3.2),
  // System
  pause: solid([[6.5, 5], [10, 5], [10, 19], [6.5, 19]]) + solid([[14, 5], [17.5, 5], [17.5, 19], [14, 19]]),
  settings: line(3, 6, 21, 6) + line(3, 12, 21, 12) + line(3, 18, 21, 18) + diamond(8, 6, 3) + diamond(16, 12, 3) + diamond(10, 18, 3),
  back: poly([[15, 4], [7, 12], [15, 20]]),
  close: line(5, 5, 19, 19) + line(19, 5, 5, 19),
  check: poly([[4, 12.5], [9.5, 18], [20.5, 6.5]]),
  copy: poly([[8, 8], [20, 8], [20, 20], [8, 20]], true) + poly([[4, 16], [4, 4], [16, 4]]),
  share: line(12, 15, 12, 3) + poly([[7, 8], [12, 3], [17, 8]]) + poly([[8, 11], [5, 11], [5, 21], [19, 21], [19, 11], [16, 11]]),
  replay: poly([[5.2, 8], [8, 4.8], [12, 3.5], [16, 4.8], [19, 8], [20.5, 12], [19, 16], [16, 19.2], [12, 20.5], [8, 19.2], [5, 16], [3.5, 12]]) + solid([[1, 11], [6.2, 11], [3.6, 14.8]]),
  sound: poly(SPEAKER, true) + poly([[16, 8.5], [17.8, 12], [16, 15.5]]) + poly([[19, 5.5], [21.5, 12], [19, 18.5]]),
  mute: poly(SPEAKER, true) + line(16, 9, 22, 15) + line(22, 9, 16, 15),
  signal: poly(arch(3, 21, 20, 12)) + poly(arch(7.5, 16.5, 20, 15.5)) + solid(arch(10.5, 13.5, 20, 18.5)),
  "signal-off": poly(arch(3, 21, 20, 12)) + poly(arch(7.5, 16.5, 20, 15.5)) + line(3, 3, 21, 21),
  leave: poly([[13, 21], [3, 21], ...arch(3, 13, 21, 9).slice(1, -1), [13, 10.5]]) + line(8, 15, 21, 15) + poly([[17.5, 11.5], [21, 15], [17.5, 18.5]]),
  plus: line(12, 4, 12, 20) + line(4, 12, 20, 12),
  minus: line(4, 12, 20, 12),
  rotate: poly([[3, 8], [21, 8], [21, 18], [3, 18]], true) + poly([[7, 5], [12, 2.5], [17, 5]]) + solid([[19.5, 2], [19.5, 7], [15, 5.5]]),
} as const;

export type IconName = keyof typeof P;
export const ICON_NAMES = Object.keys(P) as IconName[];

/** The sprite markup: one <symbol> per icon. */
export function iconSprite(): string {
  const symbols = ICON_NAMES.map((n) => `<symbol id="i-${n}" viewBox="0 0 24 24">${P[n]}</symbol>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="display:none" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="butt" stroke-linejoin="miter" stroke-miterlimit="4">${symbols}</svg>`;
}

/** Adds the sprite to the document once. */
export function injectSprite(doc: Document = document): void {
  if (doc.getElementById("nooks-icons")) return;
  const host = doc.createElement("div");
  host.id = "nooks-icons";
  host.innerHTML = iconSprite();
  doc.body.prepend(host);
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** An icon element; decorative unless a label is given. */
export function icon(name: IconName, cls = "i", label?: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", cls);
  svg.setAttribute("viewBox", "0 0 24 24");
  if (label) {
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", label);
  } else svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(SVG_NS, "use");
  use.setAttribute("href", `#i-${name}`);
  svg.append(use);
  return svg;
}
