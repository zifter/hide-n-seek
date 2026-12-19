// Hashes for the level contract stamp (add-solo-bots D4): sha256 of the canonical level JSON and of
// the shared physics and body constants. Async (Web Crypto), the same in Node, the Worker and tests.
import { BODY, CHEESE, MOVE, NET, PROP_SIZE } from "../constants";
import type { LevelDef } from "./types";
import { STEP_DT, MOVE_TIMEOUT_S } from "./walk";

/** Bumped when the meaning of the contract checks changes. */
export const CONTRACT_VERSION = 1;

/** JSON with object keys sorted at every level (numbers as JSON prints them). */
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`)
    .join(",")}}`;
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function levelHash(def: LevelDef): Promise<string> {
  const { hash: _h, stamp: _s, ...rest } = def;
  return sha256Hex(canonicalJson(rest));
}

/** The physics and body constants the contract checks depend on. */
export function physicsInputs(): unknown {
  return { BODY, MOVE, NET, PROP_SIZE, cheese: { pickupRange: CHEESE.pickupRange, carrySpeedFactor: CHEESE.carrySpeedFactor, holeZone: CHEESE.holeZone }, STEP_DT, MOVE_TIMEOUT_S };
}

export function physicsHash(): Promise<string> {
  return sha256Hex(canonicalJson(physicsInputs()));
}

export interface ContractStamp {
  contract: number;
  level: string;
  physics: string;
  /** sha256 of the physics and validator source files (CI only; the Worker cannot read sources). */
  sources: string;
}

export function stampString(s: ContractStamp): string {
  return `${s.level.slice(0, 16)}.${s.physics.slice(0, 16)}.c${s.contract}`;
}

/** Worker-side check: the bundled level and physics match the stamp CI generated. */
export async function stampMatches(def: LevelDef, stamp: ContractStamp): Promise<{ ok: boolean; reason?: string }> {
  if (stamp.contract !== CONTRACT_VERSION) return { ok: false, reason: `contract version ${stamp.contract} != ${CONTRACT_VERSION}` };
  if ((await levelHash(def)) !== stamp.level) return { ok: false, reason: "level hash differs from the stamp" };
  if ((await physicsHash()) !== stamp.physics) return { ok: false, reason: "physics hash differs from the stamp" };
  return { ok: true };
}
