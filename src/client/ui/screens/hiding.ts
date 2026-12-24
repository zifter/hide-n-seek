// The hiding places on the results (OpenSpec hiding-places), interface v3: one or two lines about the round, a plan of each
// floor where somebody hid, and the mice with their longest places. A number joins a mouse in the list and on the plan, so
// colour is never the only sign; a press on a mouse shows its places alone.
import { PALETTE } from "../../../shared/constants";
import { floorsOf, onStorey, roomAt, storeyOf, type HidingMouse, type HidingStory } from "../../../shared/hiding";
import type { MapDef } from "../../../shared/maps/types";
import type { ResultLine } from "../../../shared/protocol";
import { colorHex, h } from "../dom";
import { getLang, t, type MessageKey } from "../i18n";
import { icon } from "../icons";
import { lineName } from "../panels";

export interface HidingView {
  story: HidingStory;
  map: MapDef;
}

/** Something happened near a mouse if the cat came this close, m; a place is worth a line from this long on, ms. */
const WORTH = { near: 2, ms: 20_000 } as const;
/** Markers in metres of the plan: the longest place, the others, and how far apart two numbers are. */
const MARK = { r: 0.72, small: 0.3, apart: 1.6 } as const;

/** Room around the plan for a number at the wall, m. */
const PAD = 0.6;

const clock = (ms: number) => `${Math.floor(Math.round(ms / 1000) / 60)}:${String(Math.round(ms / 1000) % 60).padStart(2, "0")}`;
/** About the width of a letter of a room's name, and the height of its line, m. */
const LETTER = { w: 0.38, h: 0.8 } as const;
const metres = (d: number) => (Math.round(d * 10) / 10).toLocaleString(getLang(), { minimumFractionDigits: 1 });
const roomName = (map: MapDef, pos: readonly number[]) => {
  const room = roomAt(map, pos as [number, number, number]);
  return room ? t(`room.${room.id}` as MessageKey) : "";
};

/** One or two lines about the round: the closest pass of the cat, and the most patient mouse. */
export function highlights({ story, map }: HidingView, nameOf: (id: string) => string): string[] {
  const out: string[] = [];
  const near = story.mice.filter((m) => m.near && m.near.d <= WORTH.near).sort((a, b) => a.near!.d - b.near!.d)[0];
  if (near) {
    const as = near.near!.as;
    const p = { name: nameOf(near.id), d: metres(near.near!.d) };
    out.push(as ? t("hiding.nearAs", { ...p, prop: t(`prop.${as}`) }) : t("hiding.near", p));
  }
  const calm = story.mice.filter((m) => m.places[0] && m.places[0].ms >= WORTH.ms).sort((a, b) => b.places[0]!.ms - a.places[0]!.ms)[0];
  if (calm) out.push(t("hiding.calm", { name: nameOf(calm.id), time: clock(calm.places[0]!.ms), room: roomName(map, calm.places[0]!.pos) }));
  return out;
}

const NS = "http://www.w3.org/2000/svg";
function s(tag: string, attrs: Record<string, string | number>, ...children: Node[]): SVGElement {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  el.append(...children);
  return el;
}

interface Mark {
  id: string;
  n: number;
  color: number;
  /** Where it was, and where its number is drawn: beside it when several are close together. */
  at: [number, number];
  to: [number, number];
}

/** Moves the numbers of mice that hid together apart, the same way every time. */
export function spread(marks: Mark[], [x0, y0, x1, y1]: readonly [number, number, number, number]): void {
  for (let round = 0; round < 40; round++) {
    let moved = false;
    for (let i = 0; i < marks.length; i++)
      for (let k = i + 1; k < marks.length; k++) {
        const [a, b] = [marks[i]!.to, marks[k]!.to];
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (d >= MARK.apart - 1e-3) continue;
        moved = true;
        // Two in the same place part in a direction of their own.
        const turn = i * 2.4 + k;
        const [ux, uy] = d > 0.01 ? [(b[0] - a[0]) / d, (b[1] - a[1]) / d] : [Math.cos(turn), Math.sin(turn)];
        const by = (MARK.apart - d) / 2;
        for (const [p, sign] of [[a, -1], [b, 1]] as const) {
          p[0] = Math.max(x0 + MARK.r, Math.min(x1 - MARK.r, p[0] + ux * by * sign));
          p[1] = Math.max(y0 + MARK.r, Math.min(y1 - MARK.r, p[1] + uy * by * sign));
        }
      }
    if (!moved) return;
  }
}

/** Dark figures on a light colour, light ones on a dark one. */
const figure = (c: number) => ((c >> 16) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11 > 130 ? "var(--ink-900)" : "var(--paper)");

/** The plan of one floor. North is up, as in the house. */
function plan(map: MapDef, storey: number, box: readonly [number, number, number, number], mice: readonly { m: HidingMouse; n: number; color: number }[]): SVGElement {
  const [x0, y0, x1, y1] = box;
  const rooms = map.rooms.filter((r) => onStorey(r, storey));
  const svg = s("svg", { viewBox: `${x0 - PAD} ${y0 - PAD} ${x1 - x0 + 2 * PAD} ${y1 - y0 + 2 * PAD}`, class: "plan", "aria-hidden": "true" });
  const rect = ([ax, az, bx, bz]: readonly number[]) => `M${ax} ${-bz!}H${bx}V${-az!}H${ax}Z`;
  for (const r of rooms) {
    const d = floorsOf(r).map(rect).join("");
    svg.append(s("path", { d, class: "plan-wall" }), s("path", { d, class: "plan-room" }));
  }
  const floor = storey * 2.88;
  svg.append(s("path", { class: "plan-thing", d: map.boxes.filter((b) => b.kind === "furniture" && storeyOf(b.min[1]) === storey && b.min[1] - floor < 1.2).map((b) => rect([b.min[0], b.min[2], b.max[0], b.max[2]])).join("") }));
  for (const r of rooms) {
    const [ax, , bx, bz] = floorsOf(r)[0]!;
    const name = t(`room.${r.id}` as MessageKey);
    // A long name in a narrow room takes a line for each word.
    const words = name.length * LETTER.w > bx - ax - 0.6 ? name.split(" ") : [name];
    words.forEach((word, i) => {
      const label = s("text", { x: ax + 0.3, y: -bz + 0.9 + i * LETTER.h, class: "plan-name" });
      label.textContent = word;
      svg.append(label);
    });
  }
  const marks: Mark[] = [];
  for (const { m, n, color } of mice)
    m.places.forEach((p, i) => {
      if (storeyOf(p.pos[1]) !== storey) return;
      const at: [number, number] = [p.pos[0], -p.pos[2]];
      if (i === 0) marks.push({ id: m.id, n, color, at, to: [...at] });
      else svg.append(s("circle", { cx: at[0], cy: at[1], r: MARK.small, fill: colorHex(color), class: "plan-dot", "data-mouse": m.id }));
    });
  spread(marks, box);
  for (const k of marks) {
    const text = s("text", { x: k.to[0], y: k.to[1], class: "plan-n", fill: figure(k.color) });
    text.textContent = String(k.n);
    svg.append(
      s(
        "g",
        { class: "plan-mark", "data-mouse": k.id },
        s("line", { x1: k.at[0], y1: k.at[1], x2: k.to[0], y2: k.to[1], stroke: colorHex(k.color) }),
        s("circle", { cx: k.at[0], cy: k.at[1], r: 0.16, fill: colorHex(k.color) }),
        s("circle", { cx: k.to[0], cy: k.to[1], r: MARK.r, fill: colorHex(k.color), class: "plan-disc" }),
        text,
      ),
    );
  }
  return svg;
}

export function hidingPanel(view: HidingView, lines: readonly ResultLine[], selfId: string): HTMLElement {
  const { story, map } = view;
  const lineOf = (id: string) => lines.find((l) => l.id === id);
  const nameOf = (id: string) => lineName(lineOf(id));
  const time = (m: HidingMouse) => m.places[0]?.ms ?? 0;
  const mice = [...story.mice]
    .filter((m) => lineOf(m.id))
    .sort((a, b) => time(b) - time(a))
    .map((m, i) => ({ m, n: i + 1, color: PALETTE[lineOf(m.id)!.color] ?? 0xffffff }));
  // As wide as the whole house, so that every floor has the same scale, and as high as its own rooms.
  const wide = map.rooms.flatMap(floorsOf);
  const frame = (storey: number) => {
    const deep = map.rooms.filter((r) => onStorey(r, storey)).flatMap(floorsOf);
    return [Math.min(...wide.map((a) => a[0])), -Math.max(...deep.map((a) => a[3])), Math.max(...wide.map((a) => a[2])), -Math.min(...deep.map((a) => a[1]))] as const;
  };
  const storeys = [...new Set(mice.flatMap(({ m }) => m.places.map((p) => storeyOf(p.pos[1]))))].sort((a, b) => b - a);
  const plans = h("div", { class: "plans" });
  for (const k of storeys) plans.append(h("figure", { class: "floor" }, h("figcaption", { class: "caption", text: t(`floor.${k}` as MessageKey) }), plan(map, k, frame(k), mice)));

  const place = (p: HidingMouse["places"][number]) => [roomName(map, p.pos), clock(p.ms), p.as ? t(`hiding.${p.as}`) : ""].filter(Boolean).join(" · ");
  const root = h("div", { class: "hiding" });
  const rows = mice.map(({ m, n, color }) => {
    const [first, ...rest] = m.places;
    const row = h(
      "button",
      { type: "button", class: `hider${m.id === selfId ? " me" : ""}`, "aria-pressed": "false", "data-focus": `hider-${m.id}`, onclick: () => choose(root.dataset.mouse === m.id ? null : m.id) },
      h("span", { class: "hider-n", style: `background:${colorHex(color)};color:${figure(color)}`, text: String(n) }),
      h(
        "span",
        { class: "hider-text" },
        h("strong", { text: nameOf(m.id) }),
        h("span", { class: "small", text: first ? place(first) : t("hiding.none") }),
        rest.length ? h("span", { class: "caption", text: t("hiding.also", { places: rest.map(place).join("; ") }) }) : null,
      ),
    );
    row.dataset.mouse = m.id;
    return row;
  });
  /** Shows the places of one mouse alone, or of all. */
  const choose = (id: string | null) => {
    if (id) root.dataset.mouse = id;
    else delete root.dataset.mouse;
    for (const el of root.querySelectorAll<HTMLElement | SVGElement>("[data-mouse]")) el.classList.toggle("dim", id !== null && el.dataset.mouse !== id);
    for (const r of rows) r.setAttribute("aria-pressed", String(r.dataset.mouse === id));
  };
  // Infection: whose net turned whom, in the order it happened.
  const who = (id: string) => h("span", { class: "link-who" }, h("i", { class: "dot", style: `background:${colorHex(PALETTE[lineOf(id)?.color ?? -1] ?? 0xffffff)}` }), h("span", { text: nameOf(id) }));
  const turns = lines.filter((l) => l.turned).sort((a, b) => a.turned!.n - b.turned!.n);
  const chain = turns.length ? h("div", { class: "chain" }, h("h3", { class: "caption", text: t("hiding.chain") }), h("ol", {}, ...turns.map((l) => h("li", {}, h("span", { class: "num", text: String(l.turned!.n) }), who(l.turned!.by), icon("net"), who(l.id), h("span", { class: "num link-at", text: clock(l.caughtAt ?? 0) }))))) : null;
  const said = highlights({ story: { ...story, mice: mice.map((x) => x.m) }, map }, nameOf);
  root.append(
    h("div", { class: "hiding-said" }, said.length ? h("ul", {}, ...said.map((text, i) => h("li", {}, icon(i === 0 && mice.some((x) => x.m.near && x.m.near.d <= WORTH.near) ? "cat" : "mouse"), h("span", { text })))) : null, story.partial ? h("p", { class: "caption", text: t("hiding.partial") }) : null, chain),
    plans,
    h("div", { class: "hiders" }, ...rows),
  );
  return root;
}
