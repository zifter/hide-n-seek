// Russian-first copy (redesign-game-ui 1.6, D8): plurals, alphabets, gendered forms, glossary.
import { describe, expect, it } from "vitest";
import { dictionaries, pluralForm, t } from "../../../src/client/i18n";

const { en, ru } = dictionaries();

describe("plural forms (game-localization)", () => {
  it("picks the Russian one, few and many forms", () => {
    const f = ["бот", "бота", "ботов", "бота"];
    const got = [0, 1, 2, 5, 11, 21, 22, 25].map((n) => `${n} ${pluralForm(n, f, "ru")}`);
    expect(got).toEqual(["0 ботов", "1 бот", "2 бота", "5 ботов", "11 ботов", "21 бот", "22 бота", "25 ботов"]);
  });

  it("renders plural messages in both languages", () => {
    expect(t("solo.bots", { n: 1 }, "ru")).toBe("1 бот");
    expect(t("solo.bots", { n: 3 }, "ru")).toBe("3 бота");
    expect(t("solo.bots", { n: 5 }, "ru")).toBe("5 ботов");
    expect(t("solo.bots", { n: 1 }, "en")).toBe("1 bot");
    expect(t("solo.bots", { n: 9 }, "en")).toBe("9 bots");
    expect(t("notice.refund", { coins: 2 }, "ru")).toBe("Возврат: 2 монеты");
  });
});

describe("alphabets", () => {
  it("English strings have no Cyrillic, except the Russian language name", () => {
    for (const [k, v] of Object.entries(en)) if (k !== "lang.ru") expect(v, k).not.toMatch(/[А-Яа-яЁё]/);
  });

  it("Russian strings use Latin only for keys, codes and names that stay Latin", () => {
    const allowed = new Set(["WASD", "Esc", "Shift", "Space", "Q", "E", "ABCD", "O", "I", "debug", "English", "ПКМ"]);
    for (const [k, v] of Object.entries(ru)) {
      if (k.startsWith("bot.name.")) continue;
      const latin = v.replace(/\{[^}]*\}/g, "").match(/[A-Za-z]+/g) ?? [];
      for (const w of latin) expect(allowed, `${k}: ${w}`).toContain(w);
    }
  });
});

describe("no gendered forms next to players (D8)", () => {
  // Past-tense and short-participle forms that would assume a player's gender.
  // JS \b is ASCII-only, so word boundaries are spelled with Unicode letter classes.
  const GENDERED = /(?<!\p{L})(пойман[а]?|поймал[а]?|ушла|ушёл|уцелел[а]?|сдал(ся|ась)|выбыл[а]?|победил[а]?|попал(ся|ась)|донёс|донесла|одному|одной)(?!\p{L})/iu;
  it("the scan itself catches gendered words", () => {
    expect("Чемпион ушёл со сцены").toMatch(GENDERED);
    expect("Пуговка поймана").toMatch(GENDERED);
    expect("Играть одному").toMatch(GENDERED);
    expect("В сачке: Пуговка").not.toMatch(GENDERED);
  });
  it("the Russian dictionary has none", () => {
    for (const [k, v] of Object.entries(ru)) expect(v, k).not.toMatch(GENDERED);
  });

  it("uses «кот», never «ловец»", () => {
    for (const [k, v] of Object.entries(ru)) expect(v, k).not.toMatch(/ловец|ловца/i);
    expect(ru["role.seeker"]).toBe("Кот");
  });
});
