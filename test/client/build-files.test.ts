import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error plain ESM script without type declarations
import { filesToKeep, keep, KEEP_MS, wait } from "../../scripts/build-files.mjs";
import { fetchPatiently } from "../../src/client/scene/downloads";

let dir: string;
let server: Server;
let url: string;
let site: (path: string) => string | null;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "nooks-build-"));
  mkdirSync(join(dir, "build"));
  writeFileSync(join(dir, "index.html"), "new page");
  writeFileSync(join(dir, "build/index-new.js"), "new");
  writeFileSync(join(dir, "build/index-new.js.map"), "{}");
  server = createServer((q, r) => {
    const body = site(q.url!);
    r.statusCode = body === null ? 404 : 200;
    r.end(q.method === "HEAD" ? undefined : (body ?? ""));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  server.close();
  rmSync(dir, { recursive: true });
  vi.restoreAllMocks();
});

describe("build files around a deploy", () => {
  it("keeps recent files of earlier builds and nothing that is not a build file", () => {
    const now = 1e12;
    const live = { "a-1.js": null, "b-1.css": now - 1000, "old-1.js": now - KEEP_MS, "same-1.js": null, "../x.js": null, "x.html": null };
    expect(filesToKeep(live, ["same-1.js"], now)).toEqual({ "a-1.js": now, "b-1.css": now - 1000 });
    expect(filesToKeep(null, [], now)).toEqual({});
  });

  it("adds the live build's files to the new one", async () => {
    site = (p) => ({ "/build-files.json": '{"index-old.js":null,"gone-old.js":null}', "/build/index-old.js": "old" })[p] ?? null;
    expect(await keep(url, dir, { now: 5, pauseMs: 1 })).toEqual({ own: 1, kept: 1, lost: 1 });
    expect(readFileSync(join(dir, "build/index-old.js"), "utf8")).toBe("old");
    expect(JSON.parse(readFileSync(join(dir, "build-files.json"), "utf8"))).toEqual({ "index-new.js": null, "index-old.js": 5 });
  });

  it("stops the deploy when the live site cannot be read, so that no file is lost by accident", async () => {
    server.close();
    server.closeAllConnections();
    await expect(keep(url, dir, { pauseMs: 1 })).rejects.toThrow("build-files.json");
  });

  it("does not take an old model for the new one", async () => {
    site = () => null;
    await keep(url, dir, { pauseMs: 1 });
    mkdirSync(join(dir, "assets/room"), { recursive: true });
    writeFileSync(join(dir, "assets/room/floor.glb"), "new floor");
    site = (p) => (p === "/" ? "new page" : p.startsWith("/assets/") ? "old floor" : "new");
    await expect(wait(url, dir, { pauseMs: 1, timeoutMs: 20 })).rejects.toThrow("/assets/room/floor.glb is an old version");
  });

  it("waits for the new page and all its files, and fails if they do not come", async () => {
    site = () => null;
    await keep(url, dir, { pauseMs: 1 });
    let asked = 0;
    site = (p) => (p === "/" ? "new page" : ++asked > 2 ? "new" : null);
    await wait(url, dir, { pauseMs: 1 });
    expect(asked).toBe(5); // two misses, then three good rounds
    site = (p) => (p === "/" ? "old page" : "new");
    await expect(wait(url, dir, { pauseMs: 1, timeoutMs: 20 })).rejects.toThrow("/ is an old version");
  });
});

describe("asking again for a model", () => {
  it("gets a file that was missing at first, and gives up in the end", async () => {
    let n = 0;
    site = () => (++n > 2 ? "model" : null);
    const text = (r: Response) => r.text();
    expect(await fetchPatiently(url, text, {}, [1, 1, 1])).toBe("model");
    site = () => null;
    await expect(fetchPatiently(url, text, {}, [1, 1])).rejects.toThrow("HTTP 404");
  });
});
