// What the HUD shows, computed from the room and the local player each frame (redesign-game-ui D5,
// interface v3).
import { inFinale } from "../../../shared/finale";
import { CHEESE, DISGUISE, ECHO, ECONOMY, NET, PRANK, type PropKind, NET_GUN, CAGE } from "../../../shared/constants";
import { USABLE, type UsableItem } from "../../../shared/items";
import type { MaskError, Role, RoomView } from "../../../shared/protocol";
import type { CageHud } from "../../game/cage";
import type { EchoHud } from "../../game/echo";
import type { PrankHud } from "../../game/pranks";
import type { MouseLook } from "../../input/input";
import { t, type MessageKey } from "../i18n";
import type { IconName } from "../icons";
import { ITEM_ICON } from "../shop";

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
  timer: { text: string; tone: "plain" | "warn" | "finale" };
  phase: string;
  /** The phase line tells a newcomer what to do: it is drawn to be read. */
  guide: boolean;
  cheese: number | null;
  /** One more piece and the mice win: the cat is warned. */
  cheeseWarn: boolean;
  /** `cats`: how many of them are cats now (Infection). */
  mice: { left: number; caged: number; cats?: number; total: number } | null;
  coins: string | null;
  hint: string;
  /** What the cheese or the disguise control does now, or why it does nothing. */
  prompt: { text: string; tone: "accent" | "plain" | "off"; touch: boolean } | null;
  /** The ring of the net gun in the middle, or the dot of the hand net. */
  aim: AimHud | null;
  actions: HudAction[];
  backstage: { seconds: number } | null;
  spectatorCard: boolean;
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
  /** The message to turn the phone covers the round. */
  portrait: boolean;
  /** How the desktop mouse turns the view now. */
  mouseLook: MouseLook;
  /** One of the first rounds on this device: the line under the timer says what to do. */
  newcomer?: boolean;
  /** Not yet done on this device: opened the cage, heard it open as the cat, shot with the net gun, chose another item. */
  first?: { cage: boolean; cageCat: boolean; gun: boolean; swap?: boolean };
  /** The card with my role is on screen: it has the keys, and the middle stays free for my mouse. */
  card?: boolean;
  /** The item that a swipe, the wheel or its number has next. */
  other?: UsableItem | null;
  /** My disguise (a mouse in play). */
  mask?: MaskHud | null;
  /** The replay of the own catch plays: there is nothing to press. */
  replay?: boolean;
  /** Pieces delivered; null while there is no cheese. */
  cheese?: number | null;
  /** My hands (a mouse in play during seeking). */
  hands?: HandsHud | null;
  /** My coins; null in a room without them. */
  coins?: number | null;
  /** What the cat has in hand, by kind, and which one a press uses. */
  items?: { kind: UsableItem; left: number; selected: boolean; wait?: number }[];
  /** What is in the middle: where a net goes. */
  aim?: AimHud | null;
  /** A trap, or a net, holds me this much longer, ms. */
  heldMs?: number | null;
  heldByNet?: boolean;
  /** Infection: I have just become a cat, and hunt in so many ms. */
  turningMs?: number;
  /** Infection: the one mouse that is left is me, or another one. */
  last?: "me" | "other" | null;
  /** What E does at the light cord in reach. */
  lamp?: LampHud;
  /** My pranks (a ghost). */
  prank?: PrankHud | null;
  /** My echo (the cat); null while it is switched off. */
  echo?: EchoHud | null;
  /** The cage (the cat, a mouse in play or in it); null while it is switched off. */
  cage?: CageHud | null;
}

/** With the net gun: what the cat looks at is in reach of a net, or too far, or the next net is not ready. With the hand net: a dot where the hoop comes down. */
export type AimHud = "ready" | "far" | "loading" | "hoop";

/** Put a room's light out, on again, or the whole house out. */
export type LampHud = "off" | "on" | "fuse" | null;
export const lampLabel = (l: LampHud): MessageKey => (l === "fuse" ? "touch.fuse" : l === "on" ? "touch.lightOn" : "touch.lightOff");


export interface HandsHud {
  carrying: boolean;
  /** A piece is in reach. */
  near: boolean;
  /** How far my take is, 0..1; null when I am not taking anything. */
  progress: number | null;
  /** A take just failed: say so for a moment. */
  failed: boolean;
}

/** What the cheese control does now, or null when it has nothing to say. */
function cheesePrompt(c: HandsHud, disguised: boolean): { text: string; tone: "accent" | "plain" | "off" } | null {
  if (c.carrying) return { text: t("hint.carry"), tone: "accent" };
  if (c.progress !== null) return { text: t("hint.taking"), tone: "accent" };
  if (c.failed) return { text: t("hint.takeFailed"), tone: "off" };
  return c.near && !disguised ? { text: t("hint.take"), tone: "accent" } : null;
}

/** What the cage has to say: to a mouse beside it how to open it, to one in it what it waits for. */
function cagePrompt(c: CageHud, role: Role): { text: string; tone: "accent" | "plain" | "off" } | null {
  if (role === "caged") {
    if (c.progress !== null) return { text: c.by ? t("hint.cagedRescue", { name: c.by }) : t("hint.cagedOpening"), tone: "accent" };
    if (c.ghostIn === null) return null;
    return c.ghostIn > 0 ? { text: t("hint.cagedWait", { s: Math.ceil(c.ghostIn / 1000) }), tone: "plain" } : { text: t("hint.cagedGhost"), tone: "accent" };
  }
  if (c.mine) return { text: t("hint.cageOpening"), tone: "accent" };
  if (!c.near) return null;
  return c.no ? { text: t(c.no === "masked" ? "hint.cageMasked" : "hint.cageCarrying"), tone: "off" } : { text: t("hint.cage"), tone: "accent" };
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

/** How far the prank control is, for the tile and the touch button. */
export const prankGauge = (p: PrankHud): { ready: boolean; left: number; ring: number } => ({ ready: p.near && p.left === 0, left: Math.ceil(p.left / 1000), ring: p.left / PRANK.ghostMs });

/** The rest of the cat's echo, for the tile and the touch button. */
export const echoGauge = (e: EchoHud): { left: number; ring: number } => ({ left: Math.ceil(e.left / 1000), ring: e.left / ECHO.cooldownMs });

/** Why a prank did not work, or that one would work here. */
function prankPrompt(p: PrankHud): { text: string; tone: "accent" | "off" } | null {
  if (p.error === "cooldown") return p.left > 0 ? { text: t("hint.prankCooldown", { s: prankGauge(p).left }), tone: "off" } : null;
  if (p.error) return { text: t(p.error === "room" ? "hint.prankRoom" : "hint.prankNothing"), tone: "off" };
  return p.near && p.left === 0 ? { text: t("hint.prank"), tone: "accent" } : null;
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

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** What is different in the finale, in a few words: `coins` where there are any. */
const finaleLine = (cat: boolean, coins: boolean, cats: number): string => [t(cat ? "finale.fastYou" : cats > 1 ? "finale.fastCats" : "finale.fastCat"), ...(coins ? [t("finale.coins")] : [])].join(" · ");

export function hudView(i: HudInput): HudView {
  const { room, role } = i;
  const inRound = room.phase === "hiding" || room.phase === "seeking";
  const infection = room.mode === "infection";
  const cats = room.players.filter((p) => p.role === "seeker").length;
  const hiders = room.players.filter((p) => p.role === "hider" || p.turned || p.role === "caged" || p.role === "ghost");
  const left = room.players.filter((p) => p.role === "hider").length;
  const spectator = role === "spectator" || role === "none";
  const phaseKey: MessageKey =
    spectator ? "hud.role.spectator" : role === "ghost" ? "hud.phase.ghost" : role === "caged" ? "hud.phase.caged" : room.phase === "hiding" ? (role === "seeker" ? "hud.phase.hide.seeker" : "hud.phase.hide.hider") : role === "seeker" ? "hud.phase.seek.seeker" : cats > 1 ? "hud.phase.seek.cats" : "hud.phase.seek.hider";
  const cheese = inRound ? (i.cheese ?? null) : null;
  // In Infection the third piece does not end the round.
  const cheeseWarn = role === "seeker" && !infection && cheese === CHEESE.pieces - 1;
  const last = role === "hider" || role === "seeker" ? (i.last ?? null) : null;
  // The cat hears that somebody is there, not who.
  const creak = role === "seeker" && i.cage?.progress != null;
  const inCage = room.phase === "seeking" && !i.replay && !!i.cage?.inside;
  const cageKey: MessageKey | null = inCage && role === "hider" && i.first?.cage ? (i.touch ? "hud.first.cageTouch" : "hud.first.cage") : inCage && role === "seeker" && i.first?.cageCat ? "hud.first.cageCat" : null;
  const firstKey: MessageKey | null = cageKey ? cageKey : !i.newcomer ? null : role === "hider" ? (room.phase === "hiding" ? "hud.first.hide" : "hud.first.still") : role === "seeker" && room.phase === "seeking" ? "hud.first.seek" : null;
  const finale = room.phase === "seeking" && inFinale(room.finaleAt, i.now);
  const actions: HudAction[] = [];
  const lamp = i.replay ? null : (i.lamp ?? null);
  if (role === "seeker" && room.phase === "seeking" && !i.touch) {
    const cd = Math.max(0, i.nextSwingAt - i.now);
    if (lamp) actions.push({ id: "lamp", key: "E", icon: "lamp", label: t("touch.lightOn"), tone: "accent", ring: 0, disabled: false, active: false });
    // The one a press uses has its key; the others say how to choose them.
    for (const x of i.items ?? []) actions.push({ id: `item-${x.kind}`, key: x.selected ? "Q" : String(USABLE.indexOf(x.kind) + 1), icon: ITEM_ICON[x.kind], label: t(`item.${x.kind}`), tone: "accent", ring: x.wait ?? 0, disabled: !!x.wait, active: x.selected && (i.items?.length ?? 0) > 1, badge: `×${x.left}` });
    if (i.echo) {
      const g = echoGauge(i.echo);
      actions.push({ id: "echo", key: "R", icon: "echo", label: t("touch.echo"), tone: "accent", ring: g.ring, disabled: g.left > 0, active: false, ...(g.left > 0 ? { badge: String(g.left) } : {}) });
    }
    actions.push({ id: "net", key: t("key.lmb"), icon: "net", label: cd > 0 ? t("hud.netCooldown", { s: (cd / 1000).toFixed(1) }) : t("hud.net"), tone: "accent", ring: Math.min(1, cd / NET.missCooldownMs), disabled: cd > 0, active: false });
  }
  const mask = role === "hider" && inRound && !i.replay ? (i.mask ?? null) : null;
  if (mask && !i.touch) {
    const g = maskGauge(mask, i.now);
    actions.push({ id: "mask", key: "Q", icon: mask.disguised ? "mouse" : "mask", label: t(mask.disguised ? "touch.back" : "touch.transform"), tone: "accent", ring: g.ring, disabled: !g.ready, active: mask.disguised, ...(g.left > 0 ? { badge: String(g.left) } : mask.charges > 1 ? { badge: `×${mask.charges}` } : {}) });
  }
  const held = role === "hider" && !i.replay && i.heldMs ? i.heldMs : 0;
  if (held && !i.touch) actions.push({ id: "held", key: "", icon: i.heldByNet ? "tangled" : "trap", label: t(i.heldByNet ? "hud.netted" : "hud.held", { s: Math.ceil(held / 1000) }), tone: "accent", ring: Math.min(1, held / (i.heldByNet ? NET_GUN.holdMs : ECONOMY.trapHoldMs)), disabled: true, active: false });
  const hands = role === "hider" && room.phase === "seeking" && !i.replay ? (i.hands ?? null) : null;
  const cage = i.replay ? null : (i.cage ?? null);
  const atDoor = role === "hider" && !!cage && ((cage.near && cage.no !== "carrying") || cage.mine);
  // One key for the cage, the cheese and the cord: the tile shows what it does here.
  if (cage && atDoor && !i.touch) actions.push({ id: "cheese", key: "E", icon: "rescue", label: t("touch.cage"), tone: "accent", ring: cage.mine ? 1 - (cage.progress ?? 0) : 0, disabled: cage.no !== null, active: cage.mine });
  else if (hands && lamp && !i.touch) actions.push({ id: "cheese", key: "E", icon: "lamp", label: t(lampLabel(lamp)), tone: "accent", ring: 0, disabled: false, active: false });
  else if (hands && !i.touch)
    actions.push({ id: "cheese", key: "E", icon: hands.carrying ? "cheese-fill" : "cheese", label: t(hands.carrying ? "touch.drop" : "touch.cheese"), tone: "accent", ring: hands.progress === null ? 0 : 1 - hands.progress, disabled: !hands.carrying && !hands.near, active: hands.carrying || hands.progress !== null });
  if (role === "caged" && cage && cage.ghostIn !== null && !i.touch)
    actions.push({ id: "toGhost", key: "E", icon: "ghost", label: t("touch.toGhost"), tone: "accent", ring: cage.ghostIn > 0 ? Math.min(1, cage.ghostIn / CAGE.ghostAfterMs) : 1 - cage.ghostHold, disabled: cage.ghostIn > 0, active: cage.ghostHold > 0, ...(cage.ghostIn > 0 ? { badge: String(Math.ceil(cage.ghostIn / 1000)) } : {}) });
  const prank = role === "ghost" && inRound && !i.replay ? (i.prank ?? null) : null;
  if (prank && !i.touch) {
    const g = prankGauge(prank);
    actions.push({ id: "prank", key: "E", icon: "prank", label: t("touch.prank"), tone: "accent", ring: g.ring, disabled: !g.ready, active: false, ...(g.left > 0 ? { badge: String(g.left) } : {}) });
  }
  // A refused disguise says why first; then the cheese, which is only sometimes in reach.
  const said = (role === "seeker" && i.turningMs ? { text: t("hint.turning", { s: Math.ceil(i.turningMs / 1000) }), tone: "accent" as const } : null) ?? (held ? { text: t(i.heldByNet ? "hint.netted" : "hint.held", { s: Math.ceil(held / 1000) }), tone: "accent" as const } : null) ?? (mask?.error ? maskPrompt(mask, i.now, i.touch) : null) ?? (cage && role !== "seeker" ? cagePrompt(cage, role) : null) ?? (hands ? cheesePrompt(hands, mask?.disguised ?? false) : null) ?? (lamp ? { text: t(lamp === "fuse" ? "hint.fuse" : lamp === "off" ? "hint.lightOff" : "hint.lightOn"), tone: "accent" as const } : null) ?? (mask ? maskPrompt(mask, i.now, i.touch) : null) ?? (prank ? prankPrompt(prank) : null) ?? (role === "seeker" && room.phase === "seeking" && i.first?.swap && i.other ? { text: t(i.touch ? "hint.swapTouch" : "hint.swap", { item: t(`item.${i.other}`), key: USABLE.indexOf(i.other) + 1 }), tone: "accent" as const } : null) ?? (role === "seeker" && room.phase === "seeking" && i.first?.gun && i.items?.some((x) => x.kind === "netgun" && x.selected) ? { text: t("hint.gun"), tone: "accent" as const } : null) ?? (role === "seeker" && room.phase === "seeking" && i.newcomer && i.echo && !i.echo.used && !i.echo.left ? { text: t("hint.echo"), tone: "accent" as const } : null);
  const prompt = (i.touch && i.portrait) || (i.card && role === "hider") ? null : said;
  const inHand = i.items?.find((x) => x.selected);
  const keys = role === "seeker" ? `${inHand ? `${t("hint.useItem", { item: t(`item.${inHand.kind}`) })} · ` : ""}${t(i.echo ? "hint.keysSeekerEcho" : "hint.keysSeeker")}` : role === "caged" ? t("hint.keysCaged") : role === "ghost" ? t("hint.keysGhost") : role === "hider" ? t("hint.keysHider") : "";
  // Until the game view holds the mouse, the hint starts with how to look around.
  const look = i.mouseLook === "locked" ? "" : `${t(i.mouseLook === "drag" ? "hint.lookDrag" : "hint.lookClick")} · `;
  const hint = i.touch || !keys || i.replay || (i.card && role === "hider") ? "" : look + keys;
  return {
    visible: inRound,
    role,
    feed: i.feed,
    timer: { text: clock(i.secondsLeft), tone: i.secondsLeft <= (room.phase === "seeking" ? 10 : 5) ? "warn" : finale ? "finale" : "plain" },
    phase: creak ? t("notice.cageCreak") : last ? t(last === "me" ? "hud.lastYou" : "hud.last") : finale && !cheeseWarn ? `${t("hud.finale")} · ${finaleLine(role === "seeker", i.coins != null, cats)}` : t(cheeseWarn ? "hud.cheeseWarn" : (firstKey ?? phaseKey)),
    guide: creak || last !== null || firstKey !== null || cheeseWarn || finale,
    cheese,
    cheeseWarn,
    // A late joiner watches the cat and the timer only (spec realtime-sync, restricted spectator).
    mice: inRound && !spectator ? { left, caged: room.players.filter((p) => p.role === "caged").length, ...(infection ? { cats: room.players.filter((p) => p.turned).length } : {}), total: hiders.length } : null,
    coins: inRound && !i.replay && (role === "hider" || role === "seeker") && i.coins != null ? String(i.coins) : null,
    hint,
    prompt: prompt && { ...prompt, touch: i.touch },
    aim: role === "seeker" && room.phase === "seeking" && !i.replay && !(i.touch && i.portrait) ? (i.aim ?? null) : null,
    actions,
    backstage: role === "seeker" && room.phase === "hiding" ? { seconds: i.secondsLeft } : null,
    spectatorCard: role === "spectator",
    // A late joiner gets the scoreboard (spec game-ui, restricted spectator).
    center: inRound && spectator ? [...room.players].sort((a, b) => b.score - a.score).map((p) => `${p.bot && p.botName ? t(`bot.name.${p.botName}` as MessageKey) : p.name} ${p.score}`).join(" · ") : "",
    loading: "",
    fps: "",
    stats: "",
  };
}
