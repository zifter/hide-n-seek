import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchPacked } from "../../src/client/scene/assets";

const model = readFileSync("public/assets/room/walls.glb");
const answer = (make: () => Response) => vi.stubGlobal("fetch", vi.fn(async () => make()));
afterEach(() => vi.unstubAllGlobals());

describe("gzipped models", () => {
  it("come out as the same bytes", async () => {
    answer(() => new Response(new Uint8Array(gzipSync(model))));
    expect(Buffer.from((await fetchPacked("/assets/room/walls.glb"))!).equals(model)).toBe(true);
    expect(fetch).toHaveBeenCalledWith("/assets/room/walls.glb.gz", {});
  });

  it("are taken as they are when something on the way has unpacked them", async () => {
    answer(() => new Response(new Uint8Array(model)));
    expect(Buffer.from((await fetchPacked("/x.glb"))!).equals(model)).toBe(true);
  });

  it("are given up when they are missing, broken or something else", async () => {
    answer(() => new Response("no", { status: 404 }));
    expect(await fetchPacked("/x.glb")).toBeNull();
    answer(() => new Response("<html>"));
    expect(await fetchPacked("/x.glb")).toBeNull();
    answer(() => new Response(new Uint8Array(gzipSync(model).subarray(0, 5000))));
    expect(await fetchPacked("/x.glb")).toBeNull();
    answer(() => new Response(new Uint8Array(gzipSync("<html>"))));
    expect(await fetchPacked("/x.glb")).toBeNull();
  });
});
