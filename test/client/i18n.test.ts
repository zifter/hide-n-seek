import { describe, expect, it } from "vitest";
import { en } from "../../src/client/ui/i18n/en";
import { ru } from "../../src/client/ui/i18n/ru";
import { detectLang, pluralForm, t } from "../../src/client/ui/i18n";

describe("i18n tables", () => {
  it("ru has exactly the en keys", () => {
    expect(Object.keys(ru).sort()).toEqual(Object.keys(en).sort());
  });

  it("every placeholder of en is also in ru", () => {
    const names = (s: string) => [...new Set([...s.matchAll(/\{(?:plural:)?(\w+)/g)].map((m) => m[1]))].sort();
    for (const k of Object.keys(en) as (keyof typeof en)[]) expect(names(ru[k]), k).toEqual(names(en[k]));
  });

  it("detects Russian before English", () => {
    expect(detectLang(["ru-RU", "en-US"])).toBe("ru");
    expect(detectLang(["de", "en-GB", "ru"])).toBe("en");
    expect(detectLang([])).toBe("en");
  });

  it("renders both languages with plurals", () => {
    expect(t("app.title", undefined, "ru")).toBe("Норки");
    expect(t("solo.bots", { n: 1 }, "en")).toBe("1 bot");
    expect(t("solo.bots", { n: 5 }, "en")).toBe("5 bots");
    expect(pluralForm(3, ["бот", "бота", "ботов", "бота"], "ru")).toBe("бота");
  });
});
