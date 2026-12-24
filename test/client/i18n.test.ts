import { describe, expect, it } from "vitest";
import { en } from "../../src/client/ui/i18n/en";
import { ru } from "../../src/client/ui/i18n/ru";
import { ROUND } from "../../src/shared/constants";
import { detectLang, pluralForm, t } from "../../src/client/ui/i18n";

describe("i18n tables", () => {
  it("ru has exactly the en keys", () => {
    expect(Object.keys(ru).sort()).toEqual(Object.keys(en).sort());
  });

  it("every placeholder of en is also in ru", () => {
    const names = (s: string) => [...new Set([...s.matchAll(/\{(?:plural:)?(\w+)/g)].map((m) => m[1]))].sort();
    for (const k of Object.keys(en) as (keyof typeof en)[]) expect(names(ru[k]), k).toEqual(names(en[k]));
  });

  it("a text that names the time to hide names the real one", () => {
    // "Hide for 15 seconds", "15 seconds to hide", «Спрячься за 15 секунд», «15 секунд прячутся».
    const names = /(?:hide\D{0,12}|спря\D{0,12})(\d+) (?:s|с)|(\d+) (?:s|с)\S* (?:to hide|прячутся)/i;
    for (const table of [en, ru]) {
      const times = Object.values(table).flatMap((s) => {
        const m = names.exec(s);
        return m ? [Number(m[1] ?? m[2])] : [];
      });
      expect(times.length).toBeGreaterThanOrEqual(2);
      expect(new Set(times)).toEqual(new Set([ROUND.hidingMs / 1000]));
    }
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
