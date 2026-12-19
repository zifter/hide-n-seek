import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const script = resolve(import.meta.dirname, "../../scripts/render-wrangler.mjs");
const original = readFileSync(resolve(import.meta.dirname, "../../wrangler.jsonc"), "utf8");

function setup(host: string, wrangler = original) {
  const dir = mkdtempSync(join(tmpdir(), "nooks-config-"));
  writeFileSync(join(dir, "game.config.json"), JSON.stringify({ host }));
  writeFileSync(join(dir, "wrangler.jsonc"), wrangler);
  const env = { ...process.env, GAME_CONFIG: join(dir, "game.config.json"), WRANGLER_CONFIG: join(dir, "wrangler.jsonc") };
  const run = (...args: string[]) => execFileSync("node", [script, ...args], { env, stdio: "pipe" }).toString();
  return { dir, run, read: () => readFileSync(join(dir, "wrangler.jsonc"), "utf8") };
}

describe("render-wrangler", () => {
  it("is in sync for the committed config", () => {
    const { run } = setup("nooks.zifter.dev");
    expect(run("--check")).toContain("in sync");
  });

  it("changing the host updates only the route and GAME_HOST", () => {
    const { run, read } = setup("hide.example.dev");
    run();
    const next = read();
    const changed = next.split("\n").filter((line, i) => line !== original.split("\n")[i]);
    expect(changed).toHaveLength(2);
    expect(changed[0]).toContain('"pattern": "hide.example.dev"');
    expect(changed[1]).toContain('"GAME_HOST": "hide.example.dev"');
    expect(run("--check")).toContain("in sync");
  });

  it("--check fails on a hand-edited host", () => {
    const { run } = setup("nooks.zifter.dev", original.replace('"GAME_HOST": "nooks.zifter.dev"', '"GAME_HOST": "other.zifter.dev"'));
    expect(() => run("--check")).toThrow();
  });
});
