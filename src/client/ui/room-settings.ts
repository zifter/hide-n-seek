// The settings of a room in one place (OpenSpec room-settings), interface v3: the mode, the bots and the rules of the round.
// The lobby and the results show the same ones, the practice screen the same rules. The host changes them, everybody else
// reads them.
import { cageOn } from "../../shared/cage-switch";
import { INFECTION, ROUND } from "../../shared/constants";
import { echoOn } from "../../shared/echo-switch";
import { economyOn } from "../../shared/economy-switch";
import { infectionOn } from "../../shared/infection-switch";
import { parseChoice, type ClientMsg, type RoomChoice, type RoomView } from "../../shared/protocol";
import { changedRules, DEFAULT_RULES, LIGHT_RULES, PAUSES, rulesOf, SEEK_TIMES, type Pause, type RoomRules, type RuleName } from "../../shared/room-rules";
import type { Without } from "./controls";
import { h } from "./dom";
import { t, type MessageKey } from "./i18n";
import { icon } from "./icons";
import { botControls, choices, modeControl } from "./panels";

const CHOICE_KEY = "nooks:room";

/** The settings this device last chose as the host of a room with friends. */
export function loadRoomChoice(): RoomChoice {
  try {
    return parseChoice(JSON.parse(localStorage.getItem(CHOICE_KEY) ?? "{}"));
  } catch {
    return {};
  }
}

export function saveRoomChoice(choice: RoomChoice): void {
  try {
    localStorage.setItem(CHOICE_KEY, JSON.stringify(parseChoice(choice)));
  } catch {
    // ignore
  }
}

const pauseText = (p: Pause): string => (p === "auto" ? t("room.pause.auto") : t("room.seconds", { n: p }));

/** What a round by these rules does not have, for the controls and the rules that are told. */
export const lacks = (rules: RoomRules, infection = false): Without => ({ ...(cageOn() && rules.cage && !infection ? {} : { cage: true }), ...(echoOn() && rules.echo ? {} : { echo: true }), ...(economyOn() && rules.shop ? {} : { shop: true }) });

/** What is not as usual, in one line. */
export function rulesSummary(chosen: Partial<RoomRules> | undefined): string {
  const said = (Object.entries(changedRules(chosen ?? {}) ?? {}) as [RuleName, RoomRules[RuleName]][]).map(([k, v]) => (k === "pause" ? t("room.with.pause", { n: v as number }) : t(`room.with.${k}.${v}` as MessageKey)));
  return said.length ? said.join(" · ") : t("room.usual");
}

/** `infection`: the next round will be one, so what it does not have is shown as such. */
export interface RuleRows {
  infection: boolean;
  /** Absent for those who only read. */
  set?: (rules: Partial<RoomRules>) => void;
  disabled?: boolean;
}

/** One row for every rule. */
export function ruleRows(rules: RoomRules, { infection, set, disabled = false }: RuleRows): HTMLElement[] {
  const pick = <K extends "seek" | "pause" | "light">(name: K, values: readonly RoomRules[K][], text: (v: RoomRules[K]) => string, note?: string) => {
    const label = t(`room.${name}`);
    return h(
      "div",
      { class: "setting" },
      h("span", { text: label }),
      set ? choices(label, values.map((v) => ({ on: rules[name] === v, text: text(v), focus: `${name}-${v}`, disabled, pick: () => set({ [name]: v }) }))) : h("strong", { text: text(rules[name]) }),
      note ? h("p", { class: "caption", text: note }) : null,
    );
  };
  const onOff = (name: "echo" | "cage" | "shop", why?: string) => {
    const label = t(`room.${name}`);
    const on = rules[name] && !why;
    const box = () => {
      const b = h("button", { type: "button", role: "switch", class: `switch${on ? " on" : ""}`, "aria-checked": String(on), "aria-label": label, "data-focus": `rule-${name}`, disabled: disabled || !!why, ...(why ? { "aria-describedby": `why-${name}` } : {}), onclick: () => set!({ [name]: !rules[name] }) });
      b.append(icon("check"));
      return b;
    };
    return h("div", { class: `setting${why ? " off" : ""}` }, h("span", { text: label }), set ? box() : h("strong", { text: t(on ? "room.on" : "room.off") }), why ? h("p", { class: "caption", id: `why-${name}`, text: why }) : null);
  };
  return [
    pick("seek", SEEK_TIMES, (v) => t(`room.seek.${v}`)),
    pick("pause", PAUSES, pauseText, rules.pause === "auto" ? t("room.pause.about", { alone: ROUND.resultsAloneMs / 1000, friends: ROUND.resultsFriendsMs / 1000 }) : undefined),
    pick("light", LIGHT_RULES, (v) => t(`room.light.${v}`)),
    ...(echoOn() ? [onOff("echo")] : []),
    ...(cageOn() ? [onOff("cage", infection ? t("room.noCage") : undefined)] : []),
    onOff("shop"),
  ];
}

/** The rules behind one button, which says what is not as usual. */
export interface Fold {
  open: boolean;
  toggle(): void;
}

export function foldButton(chosen: Partial<RoomRules> | undefined, fold: Fold, disabled = false): HTMLElement {
  return h("button", { type: "button", class: "fold", disabled, "aria-expanded": String(fold.open), "data-focus": "rules", onclick: fold.toggle }, h("span", { class: "fold-text" }, h("span", { text: t("room.rules") }), h("span", { class: "caption", text: rulesSummary(chosen) })), icon(fold.open ? "up" : "down"));
}

export function resetButton(changed: boolean, reset: () => void, disabled = false): HTMLElement {
  return h("button", { type: "button", class: "quiet reset", disabled: disabled || !changed, "data-focus": "rules-reset", onclick: reset, text: t("room.reset") });
}

/** Everything the room plays by. Without `fold` the rules are all open. `bots`: how many the host has asked for just now. */
export function roomSettings(room: RoomView, selfId: string, botsAvailable: boolean, send: (msg: ClientMsg) => void, fold: Fold | null = null, bots: number | null = null): HTMLElement {
  const isHost = room.players.find((p) => p.id === selfId)?.host ?? false;
  const { mode, rules } = room.settings;
  const infection = infectionOn() && mode === "infection" && room.players.filter((p) => p.connected).length >= INFECTION.minPlayers;
  const set = isHost ? (r: Partial<RoomRules>) => send({ t: "settings", rules: r }) : undefined;
  const open = !fold || fold.open;
  return h(
    "div",
    { class: `room-settings${isHost ? "" : " reads"}` },
    modeControl(room, selfId, send),
    botControls(room, selfId, botsAvailable, send, bots),
    h(
      "div",
      { class: "panel-section rules-of-round" },
      fold ? foldButton(rules, fold) : h("h3", { class: "caption", text: t("room.rules") }),
      ...(open ? ruleRows(rulesOf(rules), { infection, set }) : []),
      open && isHost ? resetButton(!!mode || !!rules, () => send({ t: "settings", mode: "hide", rules: { ...DEFAULT_RULES } })) : null,
    ),
    isHost ? null : h("p", { class: "caption", text: t("room.hostDecides") }),
  );
}

