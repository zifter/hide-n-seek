// What the HUD shows, computed from the room and the local player each frame (redesign-game-ui D5,
// interface v3). There is no cheese or coins yet, so those parts stay hidden.
import { DISGUISE, NET, type PropKind } from "../../../shared/constants";
import type { MaskError, Role, RoomView } from "../../../shared/protocol";
import type { MouseLook } from "../../input/input";
import { t, type MessageKey } from "../i18n";
import type { IconName } from "../icons";

export interface HudAction {
  id: string;
  key: string;
  icon: IconName;
  label: string;
  tone: "accent" | "plain";
  /** Cooldown left as a fraction 0..1 (the ring). */
  ring: number;
  disabled: boolean;
  active: boolean;
  badge?: string;
}

export interface HudView {
  visible: boolean;
  role: Role;
  feed: string[];
  timer: { text: string; tone: "plain" | "warn" };
  phase: string;
  /** The phase line tells a newcomer what to do: it is drawn to be read. */
  guide: boolean;
  cheese: number | null;
  mice: { left: number; total: number } | null;
  coins: string | null;
  hint: string;
  /** What the disguise control does now, or why it does nothing. */
  prompt: { text: string; tone: "accent" | "plain" | "off"; touch: boolean } | null;
  actions: HudAction[];
  backstage: { seconds: number } | null;
  spectatorCard: boolean;
  rotate: boolean;
  center: string;
  loading: string;
  fps: string;
  stats: string;
}

export interface HudInput {
  room: RoomView;
  role: Role;
  secondsLeft: number;
  /** Server time now and the cat's next allowed swing (for the cooldown ring). */
  now: number;
  nextSwingAt: number;
  feed: string[];
  touch: boolean;
  portrait: boolean;
  /** How the desktop mouse turns the view now. */
  mouseLook: MouseLook;
  /** One of the first rounds on this device: the line under the timer says what to do. */
  newcomer?: boolean;
  /** My disguise (a mouse in play). */
  mask?: MaskHud | null;
  /** The replay of the own catch plays: there is nothing to press. */
  replay?: boolean;
}

export interface MaskHud {
  charges: number;
  /** When the next charge arrives and when the disguise began, server ms. */
  nextAt: number | null;
  disguised: boolean;
  since: number;
  /** What a press would do: the object to become, or why not. */
  next: PropKind | "nothingNear" | "noRoom";
  /** A refusal to say for a moment. */
  error: MaskError | null;
  /** This device has not used the disguise yet: say what it is for. */
  first: boolean;
}

/** How far the disguise control is, for the tile and the touch button. */
export function maskGauge(m: MaskHud, now: number): { ready: boolean; left: number; ring: number } {
  if (m.disguised) {
    const left = Math.max(0, m.since + DISGUISE.maxMs - now);
    return { ready: true, left: Math.ceil(left / 1000), ring: 1 - Math.min(1, left / DISGUISE.maxMs) };
  }
  if (m.charges < 1) {
    const left = Math.max(0, (m.nextAt ?? now) - now);
    return { ready: false, left: Math.ceil(left / 1000), ring: Math.min(1, left / DISGUISE.rechargeMs) };
  }
  return { ready: m.next !== "nothingNear" && m.next !== "noRoom", left: 0, ring: 0 };
}

/** The last seconds of a disguise are said out loud. */
const MASK_ENDS_S = 10;

function maskPrompt(m: MaskHud, now: number, touch: boolean): { text: string; tone: "accent" | "plain" | "off" } | null {
  if (m.error) return { text: t(`hint.${m.error}`), tone: "off" };
  const g = maskGauge(m, now);
  if (m.disguised) return g.left <= MASK_ENDS_S ? { text: t("hint.maskEnds", { s: g.left }), tone: "accent" } : { text: t(touch ? "hint.unmask" : "hint.unmaskTurn"), tone: "plain" };
  if (m.charges < 1) return null;
  if (m.next === "nothingNear" || m.next === "noRoom") return { text: t(`hint.${m.next}`), tone: "off" };
  return { text: t(m.first ? "hint.maskTip" : "hint.transform", { prop: t(`prop.${m.next}`) }), tone: "accent" };
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function hudView(i: HudInput): HudView {
  const { room, role } = i;
  const inRound = room.phase === "hiding" || room.phase === "seeking";
  const hiders = room.players.filter((p) => p.role === "hider" || p.role === "ghost");
  const left = room.players.filter((p) => p.role === "hider").length;
  const spectator = role === "spectator" || role === "none";
  const phaseKey: MessageKey =
    spectator ? "hud.role.spectator" : role === "ghost" ? "hud.phase.ghost" : room.phase === "hiding" ? (role === "seeker" ? "hud.phase.hide.seeker" : "hud.phase.hide.hider") : role === "seeker" ? "hud.phase.seek.seeker" : "hud.phase.seek.hider";
  const firstKey: MessageKey | null = !i.newcomer ? null : role === "hider" ? (room.phase === "hiding" ? "hud.first.hide" : "hud.first.still") : role === "seeker" && room.phase === "seeking" ? "hud.first.seek" : null;
  const actions: HudAction[] = [];
  if (role === "seeker" && room.phase === "seeking" && !i.touch) {
    const cd = Math.max(0, i.nextSwingAt - i.now);
    actions.push({ id: "net", key: t("key.lmb"), icon: "net", label: cd > 0 ? t("hud.netCooldown", { s: (cd / 1000).toFixed(1) }) : t("hud.net"), tone: "accent", ring: Math.min(1, cd / NET.missCooldownMs), disabled: cd > 0, active: false });
  }
  const mask = role === "hider" && inRound && !i.replay ? (i.mask ?? null) : null;
  if (mask && !i.touch) {
    const g = maskGauge(mask, i.now);
    actions.push({ id: "mask", key: "Q", icon: mask.disguised ? "mouse" : "mask", label: t(mask.disguised ? "touch.back" : "touch.transform"), tone: "accent", ring: g.ring, disabled: !g.ready, active: mask.disguised, ...(g.left > 0 ? { badge: String(g.left) } : {}) });
  }
  const prompt = mask && !(i.touch && i.portrait) ? maskPrompt(mask, i.now, i.touch) : null;
  const keys = role === "seeker" ? t("hint.keysSeeker") : role === "ghost" ? t("hint.keysGhost") : role === "hider" ? t("hint.keysHider") : "";
  // Until the game view holds the mouse, the hint starts with how to look around.
  const look = i.mouseLook === "locked" ? "" : `${t(i.mouseLook === "drag" ? "hint.lookDrag" : "hint.lookClick")} · `;
  const hint = i.touch || !keys || i.replay ? "" : look + keys;
  return {
    visible: inRound,
    role,
    feed: i.feed,
    timer: { text: clock(i.secondsLeft), tone: i.secondsLeft <= (room.phase === "seeking" ? 10 : 5) ? "warn" : "plain" },
    phase: t(firstKey ?? phaseKey),
    guide: firstKey !== null,
    cheese: null,
    // A late joiner watches the cat and the timer only (spec realtime-sync, restricted spectator).
    mice: inRound && !spectator ? { left, total: hiders.length } : null,
    coins: null,
    hint,
    prompt: prompt && { ...prompt, touch: i.touch },
    actions,
    backstage: role === "seeker" && room.phase === "hiding" ? { seconds: i.secondsLeft } : null,
    spectatorCard: role === "spectator",
    rotate: i.touch && i.portrait,
    // A late joiner gets the scoreboard (spec game-ui, restricted spectator).
    center: inRound && spectator ? [...room.players].sort((a, b) => b.score - a.score).map((p) => `${p.bot && p.botName ? t(`bot.name.${p.botName}` as MessageKey) : p.name} ${p.score}`).join(" · ") : "",
    loading: "",
    fps: "",
    stats: "",
  };
}
