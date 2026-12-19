// HUD view model (redesign-game-ui D5): a plain object computed from the room view and local state,
// so the HUD components can be tested without a 3D scene. Only what the server sent is read: a
// restricted spectator's view has no hider data, and so the spectator HUD shows none.
import { DISGUISE, NET, PRANK } from "../../../shared/constants";
import type { RoomView } from "../../../shared/protocol";
import { t, type MessageKey } from "../../i18n";
import type { IconName } from "../icons";

export type HudRole = RoomView["self"]["role"];

export interface HudAction {
  id: string;
  /** Key cap on desktop. */
  key: string;
  icon: IconName;
  label: string;
  /** Ring fill 0..1, in 1% steps. */
  ring: number;
  tone: "cyan" | "magenta" | "lemon" | "ghost" | "white";
  badge?: string;
  disabled: boolean;
  active: boolean;
}

export interface HudView {
  visible: boolean;
  live: boolean;
  role: HudRole;
  roleLabel: string;
  feed: string[];
  timer: { text: string; tone: "hide" | "live" | "late" };
  mice: string | null;
  cheese: string | null;
  coins: string | null;
  hint: string;
  actions: HudAction[];
  backstage: { seconds: number } | null;
  spectatorCard: boolean;
  rotate: boolean;
  center: string;
  fps: string;
  stats: string;
  /** A small loading or fallback notice under the timer. */
  loading: string;
}

/** Local state the HUD needs besides the room view. */
export interface HudSource {
  room: RoomView | null;
  serverNow: number;
  now: number;
  touchMode: boolean;
  /** Pointer lock missing on desktop (click to play). */
  needLock: boolean;
  portrait: boolean;
  lastSwingAt: number;
  hint: string;
  feed: string[];
  /** Filled each frame by the cheese and item plugins. */
  cheese?: { carrying: boolean; inRange: boolean; progress: number };
  item?: { kind: string; left: number } | null;
  fps?: string;
  stats?: string;
  /** Art loading during a round (D4.7, D12): 0..1 while loading, "failed" after the last retry. */
  art?: number | "failed" | null;
}

const pct = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 100) / 100;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function buildHudView(src: HudSource): HudView {
  const room = src.room;
  const playing = !!room && (room.phase === "hiding" || room.phase === "seeking");
  const role: HudRole = room?.self.role ?? "none";
  const empty: HudView = { loading: "", visible: false, live: false, role, roleLabel: "", feed: [], timer: { text: "", tone: "live" }, mice: null, cheese: null, coins: null, hint: "", actions: [], backstage: null, spectatorCard: false, rotate: false, center: "", fps: "", stats: "" };
  if (!room || !playing) return empty;
  const left = room.phaseEndsAt ? Math.max(0, Math.ceil((room.phaseEndsAt - src.serverNow) / 1000)) : 0;
  const seeking = room.phase === "seeking";
  const spectator = role === "spectator" || role === "none";
  const roleKey: Record<HudRole, MessageKey> = { seeker: "hud.role.seeker", hider: "hud.role.hider", ghost: "hud.role.ghost", spectator: "hud.role.spectator", none: "hud.role.spectator" };
  const timer = seeking ? { text: clock(left), tone: left <= 15 ? ("late" as const) : ("live" as const) } : { text: `${t("phase.hiding")} ${clock(left)}`, tone: "hide" as const };
  const self = room.self;
  const actions: HudAction[] = [];
  if (!src.touchMode) {
    if (role === "seeker") {
      const cd = Math.max(0, self.swingReadyAt - src.serverNow);
      const swinging = src.lastSwingAt + NET.windUpMs + NET.swingMs > src.now;
      actions.push({ id: "net", key: t("key.lmb"), icon: "net", label: t("touch.net"), ring: pct(cd > 0 ? 1 - cd / NET.missCooldownMs : 1), tone: "magenta", disabled: !seeking || cd > 0 || swinging, active: swinging });
      if (src.item) actions.push({ id: "item", key: "Q", icon: src.item.kind === "popper" ? "popper" : "trap", label: t(`item.${src.item.kind}` as MessageKey), ring: 1, tone: "lemon", badge: String(src.item.left), disabled: !seeking || src.item.left <= 0, active: false });
      actions.push({ id: "jump", key: "Space", icon: "jump", label: t("touch.jump"), ring: 1, tone: "white", disabled: !seeking, active: false });
    } else if (role === "hider" && self.charges) {
      const c = self.charges;
      const disguised = !!c.prop && !!c.disguisedSince;
      const ring = disguised ? 1 - (src.serverNow - c.disguisedSince!) / DISGUISE.maxMs : c.charges > 0 ? 1 : c.nextChargeAt ? 1 - Math.max(0, c.nextChargeAt - src.serverNow) / DISGUISE.rechargeMs : 0;
      actions.push({ id: "disguise", key: "Q", icon: disguised ? "mouse" : "mask", label: disguised ? t("touch.back") : t("touch.transform"), ring: pct(ring), tone: "cyan", ...(disguised ? {} : { badge: String(c.charges) }), disabled: !disguised && c.charges <= 0, active: disguised });
      const ch = src.cheese;
      if (seeking) actions.push({ id: "cheese", key: "E", icon: "cheese", label: ch?.carrying ? t("touch.drop") : t("touch.cheese"), ring: pct(ch?.progress ?? 0), tone: "lemon", disabled: !ch?.carrying && !ch?.inRange, active: !!ch?.carrying });
      actions.push({ id: "jump", key: "Space", icon: "jump", label: t("touch.jump"), ring: 1, tone: "white", disabled: disguised, active: false });
    } else if (role === "ghost") {
      const wait = Math.max(0, self.prankReadyAt - src.serverNow);
      actions.push({ id: "prank", key: t("key.lmb"), icon: "sparkle", label: t("touch.prank"), ring: pct(1 - wait / PRANK.ghostCooldownMs), tone: "ghost", disabled: wait > 0, active: false });
      actions.push({ id: "up", key: "Space", icon: "up", label: t("touch.up"), ring: 1, tone: "white", disabled: false, active: false });
      actions.push({ id: "down", key: "Shift", icon: "down", label: t("touch.down"), ring: 1, tone: "white", disabled: false, active: false });
    }
  }
  let hint = src.hint;
  const held = (self.heldUntil ?? 0) > src.serverNow ? Math.ceil((self.heldUntil - src.serverNow) / 1000) : 0;
  if (held) hint = t("hud.held", { s: held });
  if (!hint && role === "ghost") hint = t("hud.ghost");
  if (!hint && src.cheese?.carrying) hint = t("hint.carry");
  return {
    visible: true,
    live: seeking,
    role,
    roleLabel: t(roleKey[role]),
    feed: src.feed.slice(-3),
    timer,
    // Restricted spectators get no hider data (realtime-sync), so no mice-left count.
    mice: spectator ? null : `${room.hidersLeft}/${room.hidersTotal}`,
    cheese: seeking ? `${room.delivered}/3` : null,
    coins: room.economy && !spectator ? String(self.wallet) : null,
    hint,
    actions,
    backstage: role === "seeker" && room.phase === "hiding" ? { seconds: left } : null,
    spectatorCard: spectator,
    rotate: src.portrait,
    center: src.needLock && (role === "seeker" || role === "hider" || role === "ghost") ? t("hud.clickToPlay") : "",
    fps: src.fps ?? "",
    stats: src.stats ?? "",
    loading: src.art === "failed" ? t("art.failed") : typeof src.art === "number" && src.art < 1 ? t("solo.loading", { p: Math.round(src.art * 100) }) : "",
  };
}
