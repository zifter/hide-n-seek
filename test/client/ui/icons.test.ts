// @vitest-environment happy-dom
// Icon sprite (redesign-game-ui 1.2): every icon used in code exists in the sprite.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ICON_NAMES, icon, iconSprite, injectSprite } from "../../../src/client/ui/icons";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : f.endsWith(".ts") ? [join(dir, f)] : []));
}

describe("icon sprite (redesign-game-ui D1)", () => {
  it("has one symbol per icon and no duplicate ids", () => {
    const s = iconSprite();
    for (const n of ICON_NAMES) expect(s).toContain(`id="i-${n}"`);
    expect(new Set(ICON_NAMES).size).toBe(ICON_NAMES.length);
  });

  it("every icon referenced in the client exists", () => {
    const root = join(process.cwd(), "src/client");
    const used = new Set<string>();
    for (const f of files(root)) for (const m of readFileSync(f, "utf8").matchAll(/\bicon\(\s*"([a-z0-9-]+)"/g)) used.add(m[1]!);
    for (const n of used) expect(ICON_NAMES).toContain(n);
  });

  it("injects once and builds decorative or labelled icons", () => {
    injectSprite(document);
    injectSprite(document);
    expect(document.querySelectorAll("#nooks-icons").length).toBe(1);
    expect(document.getElementById("i-cheese")).not.toBeNull();
    const d = icon("cheese");
    expect(d.getAttribute("aria-hidden")).toBe("true");
    expect(d.querySelector("use")!.getAttribute("href")).toBe("#i-cheese");
    const l = icon("pause", "i", "Pause");
    expect(l.getAttribute("role")).toBe("img");
    expect(l.getAttribute("aria-label")).toBe("Pause");
  });
});
