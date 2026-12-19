// Small reader/writer for the git-ignored .dev.vars file (KEY=VALUE lines).
import { existsSync, readFileSync, writeFileSync } from "node:fs";

export function readDevVars(path) {
  const vars = {};
  if (!existsSync(path)) return vars;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m) vars[m[1]] = m[2].replace(/^"(.*)"$/, "$1");
  }
  return vars;
}

export function writeDevVar(path, key, value) {
  const lines = existsSync(path) ? readFileSync(path, "utf8").split(/\r?\n/) : [];
  let found = false;
  const out = lines.map((line) => {
    if (new RegExp(`^\\s*${key}\\s*=`).test(line)) {
      found = true;
      return `${key}=${value}`;
    }
    return line;
  });
  if (!found) out.push(`${key}=${value}`);
  writeFileSync(path, out.join("\n").replace(/\n*$/, "\n"));
}

/** Converts a comma-separated origin list into hostnames for Vite's server.allowedHosts. */
export function originsToHosts(list) {
  return String(list ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .flatMap((origin) => {
      try {
        return [new URL(origin).hostname];
      } catch {
        return [];
      }
    });
}
