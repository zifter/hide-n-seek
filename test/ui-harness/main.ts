// UI harness (redesign-game-ui D15): renders screens from fixtures for browser tests and
// screenshots. Never part of the production build (it is not a Vite input of the game).
// ?s=<screen>&lang=ru|en&long=1&host=0&safe=notch|homebar&rm=1
import "../../src/client/ui/styles/tokens.css";
import "../../src/client/ui/styles/base.css";
import "../../src/client/ui/styles/hud.css";
import "../../src/client/ui/styles/screens.css";
import { setLang, t, tNotice } from "../../src/client/i18n";
import { injectSprite } from "../../src/client/ui/icons";
import { setReduceMotion } from "../../src/client/ui/motion";
import { rejoinCard, renderConn } from "../../src/client/ui/panels";
import { renderResults } from "../../src/client/ui/screens/results";
import { renderPause } from "../../src/client/ui/screens/pause";
import { Router } from "../../src/client/ui/router";
import { Hud } from "../../src/client/ui/hud/hud";
import { buildHudView } from "../../src/client/ui/hud/view";
import { Moments } from "../../src/client/ui/hud/moments";
import { renderLobby } from "../../src/client/ui/screens/lobby";
import { shopPanel } from "../../src/client/ui/shop";
import { soloPanel } from "../../src/client/ui/start";
import { joinForm } from "../../src/client/ui/screens/join";
import { titleScreen } from "../../src/client/ui/screens/title";
import { friendsScreen } from "../../src/client/ui/screens/friends";
import { settingsSheet } from "../../src/client/ui/screens/settings";
import { DEFAULT_SETTINGS } from "../../src/client/settings";
import { TouchInput } from "../../src/client/input/touch";
import { newInput } from "../../src/client/input/state";
import { room } from "./fixtures";
import type { ClientMsg, RoomView } from "../../src/shared/protocol";

const q = new URLSearchParams(location.search);
(window as unknown as { __harness: Record<string, unknown> }).__harness = {};
const lang = q.get("lang") === "en" ? "en" : "ru";
const memory = { getItem: () => null, setItem: () => {} };
setLang(lang, memory);
if (q.get("rm") === "1") setReduceMotion("on");
const safe = q.get("safe");
if (safe === "homebar") document.documentElement.style.setProperty("--safe-b", "34px");
if (safe === "notch") {
  document.documentElement.style.setProperty("--safe-l", "47px");
  document.documentElement.style.setProperty("--safe-r", "47px");
}
injectSprite();
const app = document.getElementById("app")!;
const long = q.get("long") === "1";
const host = q.get("host") !== "0";
const noop = () => {};
const wrap = () => {
  const w = document.createElement("div");
  w.className = "screen-wrap";
  app.append(w);
  return w;
};
const layer = (cls = "panel-layer") => {
  const w = document.createElement("div");
  w.className = cls;
  app.append(w);
  return w;
};

const mountScreen = (sc: { el: HTMLElement; enter?: () => void }) => {
  app.append(sc.el);
  sc.enter?.();
};

/** `maps=1` (add-map-choice): the room offers the house and the kitchen; `mapReason=range` disables the kitchen. */
const withMaps = (r: RoomView): RoomView =>
  q.get("maps")
    ? { ...r, level: "grandma-house", nextLevel: q.get("next") ?? "grandma-house", maps: [{ id: "grandma-house" }, { id: "kitchen-pilot", ...(q.get("mapReason") ? { reason: q.get("mapReason") as "range" } : {}) }] }
    : r;
/** Messages the screens sent (`window.__harness.sent`). */
const sent = (m: ClientMsg) => {
  const w = window as unknown as { __harness: { sent?: ClientMsg[] } };
  (w.__harness.sent ??= []).push(m);
};

const SCREENS: Record<string, () => void> = {
  title: () => {
    const router = new Router(app);
    const w = window as unknown as { __harness: Record<string, unknown> };
    router.show("title", () => titleScreen({ friends: () => (w.__harness.friends = true), settings: () => router.open("settings", () => settingsSheet(DEFAULT_SETTINGS, { change: noop, close: () => router.close("settings") }, { touch: false, vibrate: false })), ...(q.get("bots") === "0" ? {} : { solo: noop }) }));
  },
  friends: () => mountScreen(friendsScreen({ create: async () => null, join: async (c) => ((window as unknown as { __harness: Record<string, unknown> }).__harness.joined = c, null), back: noop })),
  settings: () => mountScreen(settingsSheet(DEFAULT_SETTINGS, { change: noop, close: noop }, { touch: q.get("touch") === "1", vibrate: q.get("vibrate") === "1" })),
  solo: () => soloPanel(wrap(), { start: async () => null, back: noop, progress: (cb) => (cb(0.64), noop), ...(q.get("maps") ? { maps: ["grandma-house", "kitchen-pilot"] } : {}) }),
  join: () =>
    joinForm(app, {
      code: "KRQV",
      lookup: { exists: true, phase: q.get("running") === "1" ? "seeking" : "lobby", playerCount: 3, takenColors: [3, 4, 6] },
      submit: async () => null,
      back: noop,
      refresh: async () => null,
      expired: q.get("expired") === "1",
      ...(q.get("art") ? { art: (p: (f: number) => void, st: (s: { type: "retry"; attempt: number } | { type: "failed" }) => void) => (q.get("art") === "fail" ? st({ type: "failed" }) : q.get("art") === "retry" ? (p(0.3), st({ type: "retry", attempt: 1 })) : p(0.64), noop) } : {}),
    }),
  lobby: () => {
    const l = layer();
    const r = withMaps(room("lobby", { host, long, lang }));
    const draw = () => renderLobby(l, r, { start: noop, copyLink: async () => true, share: noop, ...(q.get("maps") ? { send: (m: ClientMsg) => (sent(m), m.t === "setLevel" && ((r.nextLevel = m.level), draw())) } : {}) }, false, q.get("art") ? Number(q.get("art")) : undefined);
    draw();
  },
  results: () => {
    const l = layer();
    const r = withMaps(room("results", { host, long, lang }));
    const draw = (tab: "board" | "awards" | "shop") => renderResults(l, r, { next: noop, lobby: noop, extra: (x) => shopPanel(x, noop), ...(q.get("maps") ? { send: sent } : {}) }, tab, draw);
    draw((q.get("tab") as "board") ?? "board");
  },
  pause: () => {
    const l = layer("pause-layer");
    renderPause(l, { resume: noop, leave: noop, settings: noop, secondsLeft: () => 98, role: () => (q.get("role") ?? "hider") as "hider", touch: q.get("touch") === "1" });
  },
  reconnecting: () => renderConn(layer("conn"), "reconnecting", { playHere: noop, reload: noop, toStart: noop }),
  moments: () => {
    const w = document.createElement("div");
    w.className = "room";
    w.style.background = "linear-gradient(#c8a070, #6b4a2a)";
    app.append(w);
    const m = new Moments();
    w.append(m.el);
    (window as unknown as { __harness: Record<string, unknown> }).__harness.moments = m;
  },
  hud: () => {
    // ?phase=hiding shows the cat's dark countdown with the hiding shop beside it.
    const hiding = q.get("phase") === "hiding";
    const r = room(hiding ? "hiding" : "seeking", { long, lang });
    const role = (q.get("role") ?? (hiding ? "seeker" : "hider")) as "hider" | "seeker" | "ghost" | "spectator";
    const now = 1_000_000;
    r.phaseEndsAt = now + (hiding ? 26_000 : 102_000);
    r.delivered = 1;
    r.self = { ...r.self, role, swingReadyAt: now + 400, prankReadyAt: now + 4000, charges: { charges: 1, cap: 2, nextChargeAt: null, disguisedSince: null, prop: null } };
    const w = document.createElement("div");
    w.className = "room";
    w.style.background = "linear-gradient(#c8a070, #6b4a2a)";
    app.append(w);
    const hud = new Hud();
    w.append(hud.el);
    if (hiding && role === "seeker") {
      r.self = { ...r.self, shop: "seeker", items: { mousetrap: 0, popper: 0, spent: 0 } } as typeof r.self;
      const box = document.createElement("div");
      box.className = "hiding-shop";
      const panel = shopPanel(r, noop, t("shop.duringHiding"));
      if (panel) box.append(panel);
      w.append(box);
    }
    const feed = [tNotice("caught", { names: r.players[2]!.name, n: 3 }), tNotice("delivered", { name: r.players[0]!.name, n: 1, of: 3 })];
    // The contextual hint as the game passes it: ?hint=none for none, ?hint=prank for the ghost's
    // cooldown line; by default the cheese hold for mice and the cat, none for the ghost (the HUD then
    // shows the ghost's own prompt, as in a round).
    const hintQ = q.get("hint");
    const contextHint = hintQ === "none" ? "" : hintQ === "prank" ? t("hint.prankCooldown", { s: 3 }) : role === "ghost" ? "" : t("hint.take");
    // Phones: the real touch layer over the HUD, as in a round (interface v3 thumb zones).
    if (q.get("touch") === "1") {
      const touch = new TouchInput(w, newInput(), () => DEFAULT_SETTINGS);
      touch.setRole(role === "spectator" ? "spectator" : role);
      touch.setVisible(true);
      if (role === "seeker") touch.setItemVisible(true);
    }
    hud.update(buildHudView({ room: r, serverNow: now, now: 0, touchMode: q.get("touch") === "1", needLock: false, portrait: false, lastSwingAt: -1e9, hint: contextHint, feed, cheese: { carrying: false, inRange: true, progress: 0.55 }, item: role === "seeker" ? { kind: "mousetrap", left: 2 } : null }));
  },
  rejoin: () => layer().append(rejoinCard("KRQV")),
  replaced: () => renderConn(layer("conn"), "replaced", { playHere: noop, reload: noop, toStart: noop }),
  failed: () => renderConn(layer("conn"), "failed", { playHere: noop, reload: noop, toStart: noop }),
};


(SCREENS[q.get("s") ?? "title"] ?? SCREENS.title!)();
document.body.dataset.ready = "1";
