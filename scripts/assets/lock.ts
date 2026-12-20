// Shared helpers for the asset scripts: the source lock, hashing and paths (rich-house-art D2, D3).
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("../../", import.meta.url));
export const p = (rel: string) => ROOT + rel;

export interface PackLock {
  name: string;
  author: string;
  license: string;
  repo: string;
  commit: string;
  retrieved: string;
  base: string;
  licenseFile: { path: string; sha256: string };
  page: string;
  files: Record<string, string>;
}

export interface SourcesLock {
  packs: Record<string, PackLock>;
}

export const ALLOWED_LICENSES = ["CC0-1.0"];

/** Generator modules whose output ships (provenance evidence for every `gen:` part). */
export const GENERATOR_FILES = ["scripts/assets/generate.ts", "scripts/assets/generate-house.ts", "scripts/assets/generate-halt.ts", "scripts/assets/mesh.ts"];

export const sha256 = (buf: Buffer | string) => createHash("sha256").update(buf).digest("hex");

export function readLock(path = p("assets/sources.lock.json")): SourcesLock {
  return JSON.parse(readFileSync(path, "utf8")) as SourcesLock;
}

export const srcDir = (pack: string) => p(`assets/src/${pack}/`);
export const rawUrl = (lock: PackLock, file: string) => `https://raw.githubusercontent.com/${lock.repo}/${lock.commit}/${file}`;

export function readSource(pack: string, file: string): Buffer {
  const f = srcDir(pack) + file;
  if (!existsSync(f)) throw new Error(`missing source ${pack}/${file}: run npm run assets:fetch`);
  return readFileSync(f);
}
