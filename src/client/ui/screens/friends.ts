// «Играть с друзьями» (redesign-game-ui D4.4): create a room, or join by a 4-letter code typed into
// four tiles. Pasting a code or a whole room link fills all four. Letters outside the code alphabet
// are rejected with a shake and a hint.
import { ROOM } from "../../../shared/constants";
import { deepLinkLetters, normalizeRoomCode, pastedRoomCode } from "../../../shared/roomCode";
import { onLangChange, t } from "../i18n";
import { clear, h } from "../dom";
import { play } from "../motion";
import type { Screen } from "../router";
import { roundButton } from "./common";

export interface FriendsHandlers {
  create(): Promise<string | null>;
  join(code: string): Promise<string | null>;
  back(): void;
}

/** Extracts a room code from typed or pasted text: a bare code or any link whose path is a code. */
export function codeFromText(text: string): string | null {
  const s = text.trim();
  const direct = pastedRoomCode(s);
  if (direct) return direct;
  try {
    const u = new URL(s.includes("://") ? s : `https://${s}`);
    const letters = deepLinkLetters(u.pathname);
    return letters && normalizeRoomCode(letters);
  } catch {
    return null;
  }
}

export function friendsScreen(handlers: FriendsHandlers): Screen {
  const el = h("div", { class: "screen-wrap friends-screen" });
  let letters = ["", "", "", ""];
  let error = "";
  let busy: "create" | "join" | null = null;
  const tiles: HTMLInputElement[] = [];

  const code = () => letters.join("");
  const render = () => {
    clear(el);
    tiles.length = 0;
    const row = h("div", { class: "tiles", role: "group", "aria-label": t("start.joinByCode") });
    for (let i = 0; i < ROOM.codeLength; i++) {
      const inp = h("input", { class: "code-cell", value: letters[i], autocomplete: "off", autocapitalize: "characters", spellcheck: "false", inputmode: "text", "aria-label": `${t("start.joinByCode")} ${i + 1}` }) as HTMLInputElement;
      inp.addEventListener("input", () => onInput(i, inp));
      // What is typed takes the place of the letter that is there.
      for (const type of ["focus", "click"]) inp.addEventListener(type, () => inp.select());
      inp.addEventListener("keydown", (e) => onKey(i, e));
      inp.addEventListener("paste", (e) => onPaste(e));
      tiles.push(inp);
      row.append(inp);
    }
    const submit = async (e: Event) => {
      e.preventDefault();
      const c = normalizeRoomCode(code());
      if (!c) return fail(t("start.badCode"));
      busy = "join";
      render();
      error = (await handlers.join(c)) ?? "";
      busy = null;
      if (!error) return;
      render();
      tiles[0]?.focus();
    };
    el.append(
      h("div", { class: "title-top" }, roundButton("back", t("join.back"), handlers.back)),
      h(
        "main",
        { class: "panel sheet" },
        h("h2", { text: t("start.friends") }),
        h("p", { class: "muted", text: t("friends.lead") }),
        h("button", {
          type: "button",
          text: busy === "create" ? t("start.creating") : t("start.create"),
          class: "primary big",
          disabled: busy !== null,
          onclick: async () => {
            busy = "create";
            render();
            error = (await handlers.create()) ?? "";
            busy = null;
            if (error) render();
          },
        }),
        h("div", { class: "sep" }),
        h("form", { class: "join-by-code", onsubmit: submit }, h("label", { class: "caption", text: t("start.joinByCode") }), h("div", { class: "code-row" }, row, h("button", { type: "submit", class: "secondary big", disabled: busy !== null || code().length < ROOM.codeLength, text: t("start.join") }))),
        h("p", { class: "muted small", text: t("friends.paste") }),
        error ? h("p", { class: "error", role: "alert", text: error }) : null,
      ),
    );
  };
  const fail = (msg: string, tile?: number) => {
    error = msg;
    render();
    if (tile !== undefined) {
      tiles[tile]?.classList.add("bad");
      void play(tiles[tile]!, "nudge");
      tiles[tile]?.focus();
    }
  };
  const fill = (c: string) => {
    letters = c.split("");
    error = "";
    render();
    tiles[ROOM.codeLength - 1]?.focus();
  };
  const onInput = (i: number, inp: HTMLInputElement) => {
    // Some keyboards put a whole code or link in without a paste event.
    const whole = inp.value.length >= ROOM.codeLength ? codeFromText(inp.value) : null;
    if (whole) return fill(whole);
    // Before or after the letter that was there, if that was not selected.
    const v = (inp.value.length > 1 ? inp.value.toUpperCase().replace(letters[i]!, "") : inp.value.toUpperCase()).slice(-1);
    if (v && !ROOM.codeAlphabet.includes(v)) {
      inp.value = letters[i]!;
      return fail(t("start.badCode"), i);
    }
    letters[i] = v;
    inp.value = v;
    error = "";
    const submitBtn = el.querySelector<HTMLButtonElement>("form button[type=submit]");
    if (submitBtn) submitBtn.disabled = busy !== null || code().length < ROOM.codeLength;
    el.querySelector(".error")?.remove();
    if (v && i < ROOM.codeLength - 1) tiles[i + 1]!.focus();
  };
  const onKey = (i: number, e: KeyboardEvent) => {
    if (e.key === "Backspace" && !letters[i] && i > 0) tiles[i - 1]!.focus();
  };
  const onPaste = (e: ClipboardEvent) => {
    const text = e.clipboardData?.getData("text") ?? "";
    const c = codeFromText(text);
    if (!c) return;
    e.preventDefault();
    fill(c);
  };
  render();
  let off: (() => void) | null = null;
  return {
    el,
    enter: () => {
      off = onLangChange(render);
    },
    leave: () => off?.(),
  };
}
