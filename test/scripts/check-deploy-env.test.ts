import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without type declarations
import { checkProductionEnvironment } from "../../scripts/check-deploy-env.mjs";

const fx = (name: string) => resolve(import.meta.dirname, `fixtures/env-${name}.json`);
const load = (name: string) => JSON.parse(readFileSync(fx(name), "utf8"));
const script = resolve(import.meta.dirname, "../../scripts/check-deploy-env.mjs");
const run = (name: string, owner = "zifter") => {
  try {
    execFileSync("node", [script, fx(name), owner], { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
};

describe("deploy guard: the owner must be the sole required reviewer (re-review)", () => {
  it("accepts the owner as the only reviewer (other rule types allowed, login case-insensitive)", () => {
    expect(checkProductionEnvironment(load("owner-only"), "zifter")).toEqual({ ok: true });
    expect(checkProductionEnvironment(load("owner-with-wait-timer"), "zifter")).toEqual({ ok: true });
    expect(run("owner-only")).toBe(true);
  });

  it("rejects a non-owner reviewer", () => {
    expect(checkProductionEnvironment(load("non-owner"), "zifter")).toMatchObject({ ok: false, reason: expect.stringContaining("mallory") });
    expect(run("non-owner")).toBe(false);
  });

  it("rejects mixed reviewer lists: one approval from anyone listed would suffice", () => {
    for (const f of ["mixed-owner-and-user", "mixed-owner-and-team"]) {
      expect(checkProductionEnvironment(load(f), "zifter"), f).toMatchObject({ ok: false });
      expect(run(f), f).toBe(false);
    }
  });

  it("rejects teams, empty reviewer lists, no reviewer rule, a missing environment, and the wrong owner", () => {
    for (const f of ["team-only", "no-reviewers", "no-rules", "not-found"]) {
      expect(checkProductionEnvironment(load(f), "zifter"), f).toMatchObject({ ok: false });
      expect(run(f), f).toBe(false);
    }
    expect(checkProductionEnvironment(load("owner-only"), "someone-else")).toMatchObject({ ok: false });
    expect(checkProductionEnvironment(null, "zifter")).toMatchObject({ ok: false });
    expect(run("owner-only", "")).toBe(false);
  });
});
