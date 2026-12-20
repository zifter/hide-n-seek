// Tiny typed i18n: ru/en dictionaries, detection from browser languages, a remembered switch,
// and message-code rendering for server notices (game-localization).
import { en, type MessageKey } from "./en";
import { ru } from "./ru";

export type Lang = "ru" | "en";
export const LANGS: Lang[] = ["ru", "en"];
const STORAGE_KEY = "nooks:lang";
const dicts: Record<Lang, Record<MessageKey, string>> = { en, ru };

/** Russian if the browser's preferred languages put Russian before English, otherwise English. */
export function detectLang(languages: readonly string[]): Lang {
  for (const l of languages) {
    const base = l.toLowerCase().split("-")[0];
    if (base === "ru") return "ru";
    if (base === "en") return "en";
  }
  return "en";
}

let current: Lang = "en";
const listeners = new Set<() => void>();

export function initLang(storage: Pick<Storage, "getItem"> | null = safeStorage(), languages: readonly string[] = typeof navigator !== "undefined" ? navigator.languages ?? [navigator.language] : []): Lang {
  const saved = storage?.getItem(STORAGE_KEY);
  current = saved === "ru" || saved === "en" ? saved : detectLang(languages);
  if (typeof document !== "undefined") document.documentElement.lang = current;
  return current;
}

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang, storage: Pick<Storage, "setItem"> | null = safeStorage()): void {
  current = lang;
  storage?.setItem(STORAGE_KEY, lang);
  if (typeof document !== "undefined") document.documentElement.lang = lang;
  for (const l of listeners) l();
}

export function onLangChange(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

const PLURAL_ORDER: Record<Lang, Intl.LDMLPluralRule[]> = { ru: ["one", "few", "many", "other"], en: ["one", "other"] };
const pluralRules: Partial<Record<Lang, Intl.PluralRules>> = {};

/** The plural form of `n` among `forms`, ordered by the language's categories (ru: one|few|many|other, en: one|other). */
export function pluralForm(n: number, forms: string[], lang: Lang = current): string {
  const rules = (pluralRules[lang] ??= new Intl.PluralRules(lang));
  const i = PLURAL_ORDER[lang].indexOf(rules.select(n));
  return forms[i >= 0 ? i : forms.length - 1] ?? forms[forms.length - 1] ?? "";
}

/**
 * Renders a message. `{name}` is replaced by a parameter; `{plural:n|form|form…}` picks the form
 * of the numeric parameter `n` by the language's plural rules (redesign-game-ui D8).
 */
export function t(key: MessageKey, params?: Record<string, string | number>, lang: Lang = current): string {
  let s: string = dicts[lang][key] ?? en[key] ?? key;
  s = s.replace(/\{plural:(\w+)\|([^}]*)\}/g, (_, p: string, forms: string) => pluralForm(Number(params?.[p] ?? 0), forms.split("|"), lang));
  if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** Whether `key` is a known message key. */
export function hasMessage(key: string): key is MessageKey {
  return key in en;
}

/** Renders a server notice code (e.g. "left") as "notice.left". Unknown codes render nothing. */
export function tNotice(code: string, params?: Record<string, string | number>, lang: Lang = current): string {
  const key = `notice.${code}` as MessageKey;
  // A bot's name comes as a localized key (`params.bot`, add-solo-bots D1).
  const bot = params?.bot;
  const p = typeof bot === "string" && bot in en ? { ...params, name: t(bot as MessageKey, undefined, lang) } : params;
  return key in en ? t(key, p, lang) : "";
}

export function dictionaries(): Record<Lang, Record<string, string>> {
  return dicts;
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export type { MessageKey };
