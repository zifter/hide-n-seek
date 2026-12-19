// `npm run assets:fetch`: downloads the locked source files of every pack into the git-ignored
// assets/src/<pack>/ and verifies them against assets/sources.lock.json. `--update-lock` writes
// the hashes of a first download (review the diff: it is the evidence chain's root).
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { p, rawUrl, readLock, sha256, srcDir } from "./lock";

async function get(url: string): Promise<Buffer> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url);
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (attempt === 2) throw new Error(`${url}: HTTP ${res.status}`);
  }
  throw new Error("unreachable");
}

async function main(): Promise<void> {
  const update = process.argv.includes("--update-lock");
  const lock = readLock();
  let bad = 0;
  for (const [id, pack] of Object.entries(lock.packs)) {
    const want: [string, string, (h: string) => void][] = [
      [pack.licenseFile.path, pack.licenseFile.sha256, (h) => (pack.licenseFile.sha256 = h)],
      ...Object.entries(pack.files).map(([f, h]): [string, string, (h: string) => void] => [pack.base + f, h, (nh) => (pack.files[f] = nh)]),
    ];
    for (const [file, hash, set] of want) {
      const dest = srcDir(id) + file.replace(pack.base, "");
      let buf: Buffer;
      if (existsSync(dest) && hash && sha256(readFileSync(dest)) === hash) continue;
      buf = await get(rawUrl(pack, file));
      const h = sha256(buf);
      if (hash && h !== hash) {
        console.error(`${id}/${file}: sha256 ${h} does not match the lock ${hash}`);
        bad++;
        continue;
      }
      if (!hash) {
        if (!update) {
          console.error(`${id}/${file}: no hash in the lock (run with --update-lock)`);
          bad++;
          continue;
        }
        set(h);
      }
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, buf);
    }
    // License text copied verbatim next to the lock.
    writeFileSync(p(`assets/licenses/${id}.txt`), readFileSync(srcDir(id) + pack.licenseFile.path));
  }
  if (update) writeFileSync(p("assets/sources.lock.json"), JSON.stringify(lock, null, 2) + "\n");
  if (bad) process.exit(1);
  console.log("sources verified");
}

void main();
