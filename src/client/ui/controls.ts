// The controls of a role on this device: the role reveal and the rules in pause show the same ones.
import { cageOn } from "../../shared/cage-switch";
import { echoOn } from "../../shared/echo-switch";
import { h } from "./dom";
import { t, type MessageKey } from "./i18n";
import { icon, type IconName } from "./icons";

export type ControlRole = "seeker" | "hider" | "caged" | "ghost";

interface Control {
  /** Key caps on desktop: a literal or a message key. */
  key: string;
  /** What to look for on a phone. */
  icon: IconName;
  label: MessageKey;
  touchLabel?: MessageKey;
}

const MOVE: Control = { key: "WASD", icon: "stick", label: "rules.move", touchLabel: "rules.touchMove" };
const LOOK: Control = { key: "key.mouse", icon: "look", label: "rules.look", touchLabel: "rules.touchLook" };
const JUMP: Control = { key: "key.space", icon: "jump", label: "rules.jump" };

const ECHO: Control = { key: "R", icon: "echo", label: "rules.echo" };

const RESCUE: Control = { key: "E", icon: "rescue", label: "rules.cage" };

const CONTROLS: Record<ControlRole, Control[]> = {
  seeker: [MOVE, LOOK, { key: "key.lmb", icon: "net", label: "rules.net" }, ...(echoOn() ? [ECHO] : []), JUMP],
  hider: [MOVE, LOOK, JUMP, { key: "Q", icon: "mask", label: "reveal.maskKey" }, { key: "E", icon: "cheese", label: "reveal.cheeseKey" }, ...(cageOn() ? [RESCUE] : [])],
  caged: [LOOK, { key: "E", icon: "ghost", label: "rules.toGhost" }],
  ghost: [{ ...MOVE, label: "rules.fly" }, LOOK, { key: "key.space", icon: "up", label: "rules.up" }, { key: "Shift", icon: "down", label: "rules.down" }, { key: "E", icon: "prank", label: "rules.prank" }],
};

/** What a player does not have in this round: by the rules of the room, like the shop and its coins; in Infection there is no cage, and only the first cat has the echo. */
export interface Without {
  cage?: boolean;
  echo?: boolean;
  shop?: boolean;
}

/** One element per control: the key or the touch icon, then what it does. */
export function controlItems(role: ControlRole, touch: boolean, tag: "li" | "span", without: Without = {}): HTMLElement[] {
  return CONTROLS[role].filter((c) => !(without.cage && c === RESCUE) && !(without.echo && c === ECHO)).map((c) => h(tag, {}, touch ? icon(c.icon) : h("kbd", { class: "key", text: c.key.startsWith("key.") ? t(c.key as MessageKey) : c.key }), h("span", { text: t((touch && c.touchLabel) || c.label) })));
}
