#!/usr/bin/env node
// Deploy guard: checks the GitHub "production" environment (GET /repos/{owner}/{repo}/environments/production)
// before a production deploy. The deploy is allowed only if the environment exists and has a
// required-reviewers rule whose ONLY reviewer is the repository owner as a user. GitHub needs
// just one approval from any listed reviewer, so any extra user or team would let someone else
// approve a deploy.
// Usage: node scripts/check-deploy-env.mjs <environment.json> <owner-login>
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

/** @returns {{ ok: true } | { ok: false, reason: string }} */
export function checkProductionEnvironment(env, owner) {
  if (!owner || typeof owner !== "string") return { ok: false, reason: "no repository owner given" };
  if (!env || typeof env !== "object" || Array.isArray(env)) return { ok: false, reason: "no environment data" };
  if (env.name !== "production") return { ok: false, reason: `environment "production" not found${env.message ? ` (${env.message})` : ""}` };
  const rules = Array.isArray(env.protection_rules) ? env.protection_rules : [];
  const reviewerRules = rules.filter((r) => r && r.type === "required_reviewers");
  if (reviewerRules.length !== 1) return { ok: false, reason: "production must have exactly one required-reviewers rule" };
  const reviewers = Array.isArray(reviewerRules[0].reviewers) ? reviewerRules[0].reviewers : [];
  if (reviewers.length !== 1) return { ok: false, reason: `the owner must be the only required reviewer (found ${reviewers.length})` };
  const [r] = reviewers;
  if (r?.type !== "User") return { ok: false, reason: `the required reviewer must be a user, not ${r?.type ?? "unknown"}` };
  const login = r.reviewer?.login;
  if (typeof login !== "string" || login.toLowerCase() !== owner.toLowerCase()) return { ok: false, reason: `the required reviewer must be the owner ${owner}, not ${login ?? "unknown"}` };
  return { ok: true };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const [file, owner] = process.argv.slice(2);
  let env = null;
  try {
    env = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    env = null;
  }
  const res = checkProductionEnvironment(env, owner);
  if (!res.ok) {
    console.error(`Deploy blocked: ${res.reason}.`);
    process.exit(1);
  }
  console.log(`production environment requires approval from ${owner} only.`);
}
