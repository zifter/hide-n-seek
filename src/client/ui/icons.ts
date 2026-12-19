// One inline SVG icon sprite, drawn in this repository (MIT), 24 px grid, strokes in currentColor
// (redesign-game-ui D1). Icons are referenced with <use href="#i-name">, so each path ships once.

const P = {
  play: '<path d="M7 4v16l13-8z" fill="currentColor"/>',
  friends: '<circle cx="9" cy="8" r="3.5"/><circle cx="17" cy="9" r="2.8"/><path d="M2.5 20c.5-4 3.2-6 6.5-6s6 2 6.5 6M15 14.5c3 0 5.5 1.6 6 5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3.4"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  copy: '<rect x="8" y="8" width="11" height="12" rx="2"/><path d="M5 15V5h10"/>',
  share: '<path d="M12 14V3M8 7l4-4 4 4M6 11v9h12v-9"/>',
  crown: '<path d="M4 17 3 8l5 4 4-6 4 6 5-4-1 9z"/>',
  bot: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 8V4M9.5 13.5h0M14.5 13.5h0" stroke-width="3"/>',
  "wifi-off": '<path d="M3.5 9.5a13 13 0 0 1 17 0M6.5 13a8.5 8.5 0 0 1 11 0M9.5 16a4 4 0 0 1 5 0M4 4l16 16"/>',
  cheese: '<path d="M3 17 18 8l3 3v7H3z"/><circle cx="10" cy="14.5" r="1"/><circle cx="15" cy="13" r="1.2"/>',
  star: '<path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5l-5.3 2.9 1.2-6-4.5-4.1 6-.7z"/>',
  clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M10 2h4"/>',
  mouse: '<circle cx="7" cy="7" r="3.5"/><circle cx="17" cy="7" r="3.5"/><path d="M5 14a7 6 0 0 0 14 0 7 6 0 0 0-14 0z"/>',
  paw: '<ellipse cx="12" cy="15.5" rx="4.5" ry="3.8"/><circle cx="6.5" cy="10.5" r="1.8"/><circle cx="10" cy="7" r="1.8"/><circle cx="14" cy="7" r="1.8"/><circle cx="17.5" cy="10.5" r="1.8"/>',
  net: '<circle cx="9" cy="9" r="6"/><path d="M13.5 13.5 21 21M5 6l8 8M9 3l3 12"/>',
  trap: '<rect x="3" y="14" width="18" height="6" rx="1"/><path d="M6 14c0-5 3-8 6-8s6 3 6 8"/>',
  popper: '<path d="m4 20 5-12 7 7z"/><path d="m14 6 1-2.5M17.5 9l2.5-1M16.5 4.5l2-2"/>',
  mask: '<path d="M3 10c0-2 3-3 9-3s9 1 9 3c0 4-2.5 6-5 6-1.6 0-2.5-1.5-4-1.5S9.6 16 8 16c-2.5 0-5-2-5-6z"/><path d="M7 11h2M15 11h2"/>',
  jump: '<path d="M4 20h16M7 16c1.5-7 8-9 10-4"/><path d="m14 9 3 3 1-4"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  sparkle: '<path d="m12 3 2 6.2L20 11l-6 2-2 7-2-7-6-2 6-1.8z"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M9 20h6M12 14v6"/>',
  replay: '<path d="M4 12a8 8 0 1 0 8-8H8M8 1v6h6"/><path d="M10 9v6l5-3z" fill="currentColor"/>',
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  "sound-off": '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="m16 9 5 6M21 9l-5 6"/>',
  vibrate: '<rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4 8v8M20 8v8M2 10v4M22 10v4"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.6 2.6 14.4 0 17M12 3.5c-2.6 2.6-2.6 14.4 0 17"/>',
  quality: '<rect x="3.5" y="5" width="17" height="12" rx="1.5"/><path d="m6.5 14 3.5-4 3 3 2-2 2.5 3M9 20.5h6"/>',
  motion: '<circle cx="15" cy="12" r="4.5"/><path d="M3.5 9h5M2.5 12h5M3.5 15h5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  hole: '<path d="M4 20v-7a8 8 0 0 1 16 0v7z"/>',
  rotate: '<rect x="3" y="8" width="18" height="10" rx="2"/><path d="M7 5.5A7 7 0 0 1 18 6M18.5 2.8 18 6l-3.2-.6"/>',
  signal: '<path d="M4 20v-3M9 20v-7M14 20V9M19 20V4" stroke-width="3"/>',
} as const;

export type IconName = keyof typeof P;
export const ICON_NAMES = Object.keys(P) as IconName[];

/** The sprite markup: one <symbol> per icon. */
export function iconSprite(): string {
  const symbols = ICON_NAMES.map((n) => `<symbol id="i-${n}" viewBox="0 0 24 24">${P[n]}</symbol>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="display:none" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${symbols}</svg>`;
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
