// `npm run assets:build` (rich-house-art D3): builds the kitchen pilot's art pack from the locked
// sources and the in-repo generator. Steps: read every part named in assets/catalog.json, merge
// into one document (one root node per part), dedup, prune, weld, quantize + EXT_meshopt_compression,
// write public/assets/kitchen.<hash>.glb; bake world-space AO per placed item and per architecture
// panel into kitchen-ao.<hash>.bin; write manifest.json (parts, bounds, triangles, bytes, AO index),
// provenance.json (inputs with hashes, steps, tool versions, licenses) and assets/LICENSES.md.
// `--check` rebuilds in memory and fails if any output differs from the committed files.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { Document, NodeIO, getBounds, type Node, type Primitive } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, mergeDocuments, meshopt, prune, unpartition, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import { archPanels } from "../../src/shared/art/arch";
import { KITCHEN_DECOR } from "../../src/shared/art/decor";
import { backSide, instanceBack, multiply, placeItem, transformNormal, transformPoint, type CatalogItem, type Mat4, type PartBounds } from "../../src/shared/art/placement";
import { compileLevel } from "../../src/shared/level/compile";
import { canonicalJson } from "../../src/shared/level/hash";
import { KITCHEN_PILOT } from "../../src/shared/level/kitchen-pilot";
import type { Vec3 } from "../../src/shared/map";
import { ambientOcclusion } from "./ao";
import { GENERATED, GENERATOR_FILES } from "./generate";
import { p, readLock, sha256, srcDir } from "./lock";
import { decodePng, downscale, encodePng } from "./png";

/** Shipped palette texture size (rich-house-art D1: one 256 x 256 palette). */
export const PALETTE_SIZE = 256;

export interface Catalog {
  packs: Record<string, string>;
  items: Record<string, CatalogItem>;
}

export interface ManifestPart {
  bounds: PartBounds;
  triangles: number;
  vertices: number;
  /** Vertex counts per primitive in AO order (depth-first: node primitives, then children). */
  primitives: number[];
}

export interface Manifest {
  version: 1;
  level: { id: string; hash: string };
  catalogHash: string;
  glb: { file: string; bytes: number };
  ao: { file: string; bytes: number; items: Record<string, { offset: number; count: number }>; panels: Record<string, { offset: number; count: number }> };
  textures: { name: string; width: number; height: number; bytes: number; gpuBytes: number }[];
  parts: Record<string, ManifestPart>;
  items: Record<string, CatalogItem>;
  totals: { triangles: number; geometryBytes: number; textureGpuBytes: number };
}

const OUT = p("public/assets/");
const VERSIONS = {
  node: process.versions.node.split(".")[0]!,
  "@gltf-transform/core": JSON.parse(readFileSync(p("node_modules/@gltf-transform/core/package.json"), "utf8")).version as string,
  meshoptimizer: JSON.parse(readFileSync(p("node_modules/meshoptimizer/package.json"), "utf8")).version as string,
};

function gitBlob(rel: string): string {
  try {
    return execFileSync("git", ["hash-object", rel], { cwd: p(""), encoding: "utf8" }).trim();
  } catch {
    return sha256(readFileSync(p(rel)));
  }
}

/** Depth-first primitives of a node with their world matrices (AO and level-check order). */
export function primitivesOf(node: Node): { prim: Primitive; matrix: Mat4 }[] {
  const out: { prim: Primitive; matrix: Mat4 }[] = [];
  const visit = (n: Node) => {
    const m = n.getWorldMatrix() as unknown as Mat4;
    for (const prim of n.getMesh()?.listPrimitives() ?? []) out.push({ prim, matrix: [...m] });
    for (const c of n.listChildren()) visit(c);
  };
  visit(node);
  return out;
}

export async function buildArt(): Promise<{ glb: Uint8Array; ao: Uint8Array; manifest: Manifest; provenance: object; licenses: string }> {
  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
  const lock = readLock();
  const catalogText = readFileSync(p("assets/catalog.json"), "utf8");
  const catalog = JSON.parse(catalogText) as Catalog;
  const partNames = [...new Set(Object.values(catalog.items).flatMap((it) => [...Object.values(it.variants).flatMap((v) => v.parts), ...(it.accent ? [it.accent.part] : [])]))].sort();

  const doc = new Document();
  doc.createBuffer("main");
  const scene = doc.createScene("kitchen");
  const inputs: { pack: string; file: string; sha256: string; license: string }[] = [];
  const vcMat = doc.createMaterial("gen-vertex-color").setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(0.85).setMetallicFactor(0);
  const emMat = doc.createMaterial("gen-emissive").setBaseColorFactor([1, 0.95, 0.8, 1]).setEmissiveFactor([1, 0.85, 0.55]).setRoughnessFactor(1).setMetallicFactor(0);
  for (const name of partNames) {
    const root = doc.createNode(name);
    scene.addChild(root);
    const [prefix, model] = name.split(":") as [string, string];
    if (prefix === "gen") {
      const meshes = GENERATED[name];
      if (!meshes) throw new Error(`no generator for ${name}`);
      meshes().forEach((gm, i) => {
        const prim = doc
          .createPrimitive()
          .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(gm.positions)))
          .setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(new Float32Array(gm.normals)))
          .setAttribute("COLOR_0", doc.createAccessor().setType("VEC4").setArray(new Float32Array(gm.colors)))
          .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint16Array(gm.indices)))
          .setMaterial(gm.emissive ? emMat : vcMat);
        const mesh = doc.createMesh(`${name}:${i}`).addPrimitive(prim);
        root.addChild(doc.createNode(`${name}:${i}${gm.emissive ? ":emissive" : ""}`).setMesh(mesh));
      });
      continue;
    }
    const packId = catalog.packs[prefix];
    if (!packId) throw new Error(`unknown pack prefix in ${name}`);
    const pack = lock.packs[packId]!;
    for (const f of [`${model}.gltf`, `${model}.bin`]) {
      if (!pack.files[f]) throw new Error(`${packId}/${f} is not in the source lock`);
      inputs.push({ pack: packId, file: pack.base + f, sha256: pack.files[f]!, license: pack.license });
    }
    const src = await io.read(srcDir(packId) + `${model}.gltf`);
    for (const t of src.getRoot().listTextures()) {
      const uri = t.getURI();
      if (!pack.files[uri]) throw new Error(`${packId}/${uri} is not in the source lock`);
      if (!inputs.some((x) => x.pack === packId && x.file === pack.base + uri)) inputs.push({ pack: packId, file: pack.base + uri, sha256: pack.files[uri]!, license: pack.license });
    }
    const srcScene = src.getRoot().listScenes()[0]!;
    const roots = srcScene.listChildren();
    const map = mergeDocuments(doc, src);
    for (const n of roots) {
      const copy = map.get(n) as Node;
      root.addChild(copy);
    }
    (map.get(srcScene) as unknown as { dispose(): void }).dispose();
  }
  // Palette textures: 1024 -> 256 px (nearest; the palettes are blocks of flat color).
  for (const t of doc.getRoot().listTextures()) {
    const img = t.getImage();
    if (!img || t.getMimeType() !== "image/png") continue;
    const dec = decodePng(img);
    if (dec.width > PALETTE_SIZE) t.setImage(encodePng(downscale(dec, dec.width / PALETTE_SIZE)));
  }
  await doc.transform(unpartition(), dedup(), prune({ keepLeaves: true }), weld(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  // Textures: names stable for the manifest.
  for (const t of doc.getRoot().listTextures()) if (!t.getName()) t.setName(t.getURI());
  const glb = await io.writeBinary(doc);
  const glbName = `kitchen.${sha256(Buffer.from(glb)).slice(0, 10)}.glb`;

  // Manifest parts.
  const parts: Record<string, ManifestPart> = {};
  let geometryBytes = 0;
  let triangles = 0;
  for (const node of scene.listChildren()) {
    const prims = primitivesOf(node);
    const b = getBounds(node);
    let tris = 0;
    let verts = 0;
    for (const { prim } of prims) {
      const idx = prim.getIndices();
      const pos = prim.getAttribute("POSITION")!;
      tris += (idx ? idx.getCount() : pos.getCount()) / 3;
      verts += pos.getCount();
      // Decoded geometry on the GPU: every attribute as stored after quantization, plus indices.
      for (const a of prim.listAttributes()) geometryBytes += a.getCount() * a.getElementSize() * a.getComponentSize();
      if (idx) geometryBytes += idx.getCount() * idx.getComponentSize();
    }
    triangles += tris;
    parts[node.getName()] = { bounds: { min: b.min as Vec3, max: b.max as Vec3 }, triangles: tris, vertices: verts, primitives: prims.map((x) => x.prim.getAttribute("POSITION")!.getCount()) };
  }
  const textures = doc
    .getRoot()
    .listTextures()
    .map((t) => {
      const size = t.getSize() ?? [0, 0];
      const bytes = t.getImage()?.byteLength ?? 0;
      // Uploaded as RGBA8 with mipmaps (+1/3); D9 accounting.
      return { name: t.getName(), width: size[0], height: size[1], bytes, gpuBytes: Math.round(size[0] * size[1] * 4 * (4 / 3)) };
    });

  // AO bake: placed items (solid furniture and decor) and architecture panels of the pilot kitchen.
  const level = KITCHEN_PILOT;
  const map = compileLevel(level, "S");
  const zone = level.zones[0]!;
  const nodeByName = new Map(scene.listChildren().map((n) => [n.getName(), n]));
  const aoBytes: number[] = [];
  const aoItems: Manifest["ao"]["items"] = {};
  const aoPanels: Manifest["ao"]["panels"] = {};
  for (const inst of [...level.instances, ...KITCHEN_DECOR]) {
    const item = catalog.items[inst.artId];
    if (!item) throw new Error(`no catalog item for ${inst.artId}`);
    const box = { min: [inst.rect[0], inst.y[0], inst.rect[1]] as Vec3, max: [inst.rect[2], inst.y[1], inst.rect[3]] as Vec3 };
    const placed = placeItem(item, inst.variant, box, instanceBack(inst, zone.rect), (part) => parts[part]!.bounds);
    placed.forEach((pp, k) => {
      const offset = aoBytes.length;
      for (const { prim, matrix } of primitivesOf(nodeByName.get(pp.part)!)) {
        const m = multiply(pp.matrix, matrix);
        const pos = prim.getAttribute("POSITION")!;
        const nor = prim.getAttribute("NORMAL");
        const v: number[] = [];
        const nn: number[] = [];
        for (let i = 0; i < pos.getCount(); i++) {
          pos.getElement(i, v);
          if (nor) nor.getElement(i, nn);
          const wp = transformPoint(m, v as Vec3);
          const wn = nor ? transformNormal(m, nn as Vec3) : ([0, 1, 0] as Vec3);
          aoBytes.push(Math.round(ambientOcclusion(wp, wn, map.boxes) * 255));
        }
      }
      aoItems[`${inst.id}#${k}`] = { offset, count: aoBytes.length - offset };
    });
  }
  for (const panel of archPanels(level, map)) {
    const offset = aoBytes.length;
    for (const v of panel.positions) aoBytes.push(Math.round(ambientOcclusion(v, panel.normal, map.boxes) * 255));
    aoPanels[panel.id] = { offset, count: aoBytes.length - offset };
  }
  const ao = Uint8Array.from(aoBytes);
  const aoName = `kitchen-ao.${sha256(Buffer.from(ao)).slice(0, 10)}.bin`;

  const levelHash = sha256(canonicalJson({ ...level, hash: undefined, stamp: undefined }));
  const manifest: Manifest = {
    version: 1,
    level: { id: level.id, hash: levelHash },
    catalogHash: sha256(catalogText),
    glb: { file: glbName, bytes: glb.byteLength },
    ao: { file: aoName, bytes: ao.byteLength, items: aoItems, panels: aoPanels },
    textures,
    parts,
    items: catalog.items,
    totals: { triangles, geometryBytes, textureGpuBytes: textures.reduce((a, t) => a + t.gpuBytes, 0) },
  };
  const manifestText = JSON.stringify(manifest, null, 1) + "\n";
  const genInputs = [
    ...GENERATOR_FILES.map((f) => ({ generator: f, gitBlob: gitBlob(f), license: "MIT (own work)" })),
    { generator: "scripts/assets/build.ts", gitBlob: gitBlob("scripts/assets/build.ts"), license: "MIT (own work)" },
    { generator: "scripts/assets/png.ts", gitBlob: gitBlob("scripts/assets/png.ts"), license: "MIT (own work)" },
  ];
  const provenance = {
    version: 1,
    files: {
      [glbName]: {
        sha256: sha256(Buffer.from(glb)),
        inputs: [...inputs.sort((a, b) => (a.pack + a.file < b.pack + b.file ? -1 : 1)), ...genInputs],
        steps: ["merge parts (one root node per catalog part)", `palette PNGs downscaled to ${PALETTE_SIZE} px (nearest, block centres)`, "dedup", "prune", "weld", "meshopt (quantize + EXT_meshopt_compression)"],
        tools: VERSIONS,
        license: "CC0-1.0 (KayKit parts) AND MIT (generated parts)",
      },
      [aoName]: {
        sha256: sha256(Buffer.from(ao)),
        inputs: [{ level: level.id, hash: levelHash }, { catalog: "assets/catalog.json", sha256: manifest.catalogHash }, { derivedFrom: glbName }, { generator: "scripts/assets/ao.ts", gitBlob: gitBlob("scripts/assets/ao.ts"), license: "MIT (own work)" }],
        steps: ["world-space AO bake: 32 cosine rays, 0.6 m, collider boxes"],
        tools: VERSIONS,
        license: "MIT (own work, derived data)",
      },
      "manifest.json": { sha256: sha256(manifestText), inputs: genInputs, steps: ["generated"], tools: VERSIONS, license: "MIT (own work)" },
    },
  };
  const packsUsed = [...new Set(inputs.map((i) => i.pack))].sort();
  const licenses = [
    "# Asset licenses",
    "",
    "Generated by `npm run assets:build` from `assets/sources.lock.json` and `public/assets/provenance.json`. Do not edit.",
    "",
    ...packsUsed.flatMap((id) => {
      const pk = lock.packs[id]!;
      const files = inputs.filter((i) => i.pack === id).map((i) => i.file.replace(pk.base, ""));
      return [`## ${pk.name}`, "", `- Author: ${pk.author}`, `- License: ${pk.license} (text: \`assets/licenses/${id}.txt\`)`, `- Source: ${pk.page} at commit \`${pk.commit}\` (retrieved ${pk.retrieved})`, `- Shipped in: \`${glbName}\``, `- Files used: ${files.map((f) => `\`${f}\``).join(", ")}`, ""];
    }),
    "## Made in this repository",
    "",
    "- License: MIT (this repository's license)",
    `- Models from ${GENERATOR_FILES.map((f) => `\`${f}\``).join(", ")} (${Object.keys(GENERATED).join(", ")}) in \`${glbName}\`; the AO bake \`${aoName}\`.`,
    "- Characters (mouse, cat seeker, net) are built in code at runtime (`src/client/art/characters.ts`).",
    "",
  ].join("\n");
  return { glb, ao, manifest, provenance, licenses };
}

async function main(): Promise<void> {
  const check = process.argv.includes("--check");
  // Byte-identical outputs need the pinned toolchain: zlib (PNG) output differs between Node majors.
  const pinned = readFileSync(p(".nvmrc"), "utf8").trim().replace(/^v/, "").split(".")[0];
  const major = process.versions.node.split(".")[0];
  if (pinned && major !== pinned && !process.argv.includes("--any-node")) {
    console.error(`assets:build needs Node ${pinned} (.nvmrc) for byte-identical outputs; this is Node ${process.versions.node}. Use \`npx -p node@${pinned} node --import tsx scripts/assets/build.ts\`.`);
    process.exit(1);
  }
  const out = await buildArt();
  const files: Record<string, Uint8Array | string> = {
    [out.manifest.glb.file]: out.glb,
    [out.manifest.ao.file]: out.ao,
    "manifest.json": JSON.stringify(out.manifest, null, 1) + "\n",
    "provenance.json": JSON.stringify(out.provenance, null, 1) + "\n",
  };
  if (check) {
    let bad = 0;
    for (const [name, data] of Object.entries(files)) {
      const f = OUT + name;
      if (!existsSync(f) || sha256(readFileSync(f)) !== sha256(Buffer.from(data))) {
        console.error(`rebuild differs: public/assets/${name}`);
        bad++;
      }
    }
    if (readFileSync(p("assets/LICENSES.md"), "utf8") !== out.licenses) {
      console.error("rebuild differs: assets/LICENSES.md");
      bad++;
    }
    if (bad) process.exit(1);
    console.log("assets rebuild check: identical");
    return;
  }
  mkdirSync(OUT, { recursive: true });
  for (const f of readdirSync(OUT)) if (/^kitchen(-ao)?\.[0-9a-f]+\.(glb|bin)$/.test(f) && !(f in files)) rmSync(OUT + f);
  for (const [name, data] of Object.entries(files)) writeFileSync(OUT + name, data);
  writeFileSync(p("assets/LICENSES.md"), out.licenses);
  const m = out.manifest;
  console.log(`built ${m.glb.file} (${m.glb.bytes} B, ${Object.keys(m.parts).length} parts, ${m.totals.triangles} triangles), ${m.ao.file} (${m.ao.bytes} B)`);
}

if (process.argv[1] && process.argv[1].endsWith("build.ts")) void main();
