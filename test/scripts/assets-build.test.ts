import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { describe, expect, it } from "vitest";
import { buildArt, primitivesOf, type Manifest } from "../../scripts/assets/build";
import { p } from "../../scripts/assets/lock";
import { archPanels } from "../../src/shared/art/arch";
import { KITCHEN_DECOR } from "../../src/shared/art/decor";
import { backSide, multiply, placeItem, transformNormal, transformPoint } from "../../src/shared/art/placement";
import { compileLevel } from "../../src/shared/level/compile";
import { KITCHEN_PILOT } from "../../src/shared/level/kitchen-pilot";
import type { Vec3 } from "../../src/shared/map";

const sha = (b: Uint8Array | string) => createHash("sha256").update(b).digest("hex");
// Byte-identical builds need the pinned Node major (zlib output differs between majors).
const pinnedNode = readFileSync(p(".nvmrc"), "utf8").trim() === process.versions.node.split(".")[0];
const haveSources = existsSync(p("assets/src/kaykit-restaurant/LICENSE.txt")) && pinnedNode;

describe("asset pipeline (rich-house-art 1.3)", () => {
  it.skipIf(!haveSources)("two clean builds give identical outputs, equal to the committed files", async () => {
    const a = await buildArt();
    const b = await buildArt();
    expect(sha(a.glb)).toBe(sha(b.glb));
    expect(sha(a.ao)).toBe(sha(b.ao));
    expect(JSON.stringify(a.manifest)).toBe(JSON.stringify(b.manifest));
    expect(sha(a.glb)).toBe(sha(readFileSync(p(`public/assets/${a.manifest.glb.file}`))));
  }, 120_000);

  it("the manifest records every part with bounds, triangles and the byte totals", () => {
    const m = JSON.parse(readFileSync(p("public/assets/manifest.json"), "utf8")) as Manifest;
    expect(m.level.id).toBe("kitchen-pilot");
    expect(Object.keys(m.parts).length).toBeGreaterThan(20);
    for (const part of Object.values(m.parts)) {
      expect(part.triangles).toBeGreaterThan(0);
      expect(part.primitives.reduce((a, b) => a + b, 0)).toBe(part.vertices);
    }
    expect(m.totals.triangles).toBe(Object.values(m.parts).reduce((a, x) => a + x.triangles, 0));
    expect(m.glb.bytes).toBe(readFileSync(p(`public/assets/${m.glb.file}`)).byteLength);
  });

  it("AO is consistent across batches: coincident vertices of different placed items differ by at most 0.05", async () => {
    const m = JSON.parse(readFileSync(p("public/assets/manifest.json"), "utf8")) as Manifest;
    const ao = readFileSync(p(`public/assets/${m.ao.file}`));
    await MeshoptDecoder.ready;
    const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder }).read(p(`public/assets/${m.glb.file}`));
    const parts = new Map(doc.getRoot().listScenes()[0]!.listChildren().map((n) => [n.getName(), n]));
    const def = KITCHEN_PILOT;
    const zone = def.zones[0]!;
    const verts: { owner: string; pos: Vec3; n: Vec3; ao: number }[] = [];
    for (const inst of [...def.instances, ...KITCHEN_DECOR]) {
      const item = m.items[inst.artId]!;
      const box = { min: [inst.rect[0], inst.y[0], inst.rect[1]] as Vec3, max: [inst.rect[2], inst.y[1], inst.rect[3]] as Vec3 };
      placeItem(item, inst.variant, box, backSide(inst.rect, zone.rect), (part) => m.parts[part]!.bounds).forEach((pp, k) => {
        const e = m.ao.items[`${inst.id}#${k}`]!;
        let off = e.offset;
        for (const { prim, matrix } of primitivesOf(parts.get(pp.part)!)) {
          const mm = multiply(pp.matrix, matrix);
          const pos = prim.getAttribute("POSITION")!;
          const nor = prim.getAttribute("NORMAL")!;
          const v: number[] = [];
          const nn: number[] = [];
          for (let i = 0; i < pos.getCount(); i++) {
            pos.getElement(i, v);
            nor.getElement(i, nn);
            verts.push({ owner: `${inst.id}#${k}`, pos: transformPoint(mm, v as Vec3), n: transformNormal(mm, nn as Vec3), ao: ao[off++]! / 255 });
          }
        }
        expect(off).toBe(e.offset + e.count);
      });
    }
    for (const panel of archPanels(def, compileLevel(def, "S"))) {
      const e = m.ao.panels[panel.id]!;
      panel.positions.forEach((pos, i) => verts.push({ owner: panel.id, pos, n: panel.normal, ao: ao[e.offset + i]! / 255 }));
    }
    const buckets = new Map<string, typeof verts>();
    for (const v of verts) {
      const k = v.pos.map((x) => Math.round(x * 1000)).join(",");
      (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(v);
    }
    let pairs = 0;
    let worst = 0;
    for (const list of buckets.values()) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i]!;
          const b = list[j]!;
          if (a.owner === b.owner) continue;
          if (a.n[0] * b.n[0] + a.n[1] * b.n[1] + a.n[2] * b.n[2] < Math.cos((10 * Math.PI) / 180)) continue;
          pairs++;
          if (Math.abs(a.ao - b.ao) > worst) {
            worst = Math.abs(a.ao - b.ao);
            if (worst > 0.05) console.log("seam", JSON.stringify({ a: { o: a.owner, p: a.pos, n: a.n.map((x) => +x.toFixed(3)), ao: a.ao }, b: { o: b.owner, n: b.n.map((x) => +x.toFixed(3)), ao: b.ao } }));
          }
        }
      }
    }
    expect(pairs).toBeGreaterThan(10);
    expect(worst).toBeLessThanOrEqual(0.05);
  }, 60_000);
});
