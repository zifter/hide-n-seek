import { describe, expect, it } from "vitest";
import { detectLang, dictionaries, getLang, initLang, setLang, t, tNotice } from "../../src/client/i18n";

class MemStorage {
  m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
}

describe("i18n (game-localization)", () => {
  it("detects Russian only when it comes before English", () => {
    expect(detectLang(["ru-RU", "en-US"])).toBe("ru");
    expect(detectLang(["en-GB", "ru"])).toBe("en");
    expect(detectLang(["de-DE", "ru"])).toBe("ru");
    expect(detectLang(["de-DE"])).toBe("en");
    expect(detectLang([])).toBe("en");
  });

  it("a manual switch is remembered and wins over detection", () => {
    const st = new MemStorage();
    expect(initLang(st, ["ru"])).toBe("ru");
    setLang("en", st);
    expect(initLang(st, ["ru"])).toBe("en");
    expect(getLang()).toBe("en");
  });

  it("both dictionaries have the same keys and no empty strings except the empty role", () => {
    const { en, ru } = dictionaries();
    expect(Object.keys(ru).sort()).toEqual(Object.keys(en).sort());
    for (const [k, v] of Object.entries(ru)) if (k !== "role.none") expect(v.length, k).toBeGreaterThan(0);
  });

  it("Russian strings carry the same placeholders as English", () => {
    const { en, ru } = dictionaries();
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");
    for (const k of Object.keys(en)) expect(ph(ru[k]!), k).toBe(ph(en[k]!));
  });

  it("renders message codes with params in each player's language", () => {
    expect(tNotice("caught", { names: "Masha", n: 2 }, "en")).toBe("Masha caught! 2 left");
    expect(tNotice("caught", { names: "Masha", n: 2 }, "ru")).toBe("Пойманы: Masha! Осталось: 2");
    expect(tNotice("nope", {}, "en")).toBe("");
    expect(t("hud.hidersLeft", { n: 1, total: 3 }, "ru")).toBe("Мыши: 1/3");
  });
});

describe("anonymous delivery notice for spectators (re-review)", () => {
  it("renders in both languages without a name", () => {
    expect(tNotice("deliveredAnon", { n: 1, of: 3 }, "en")).toBe("Cheese delivered: 1 of 3");
    expect(tNotice("deliveredAnon", { n: 1, of: 3 }, "ru")).toBe("Сыр донесён: 1 из 3");
  });
});
