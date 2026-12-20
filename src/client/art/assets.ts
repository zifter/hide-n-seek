// Art pack loading (rich-house-art D10): one shared promise, never twice. Retries twice, then the
// game keeps the collision-box fallback. A map's pack is fetched only once that map is resolved for
// a round (add-map-choice D4): at round start, or on a direct join into a running round; a lobby
// choice, «Random» or a fallback never fetches before then. Every map today uses the house pack.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { CatalogItem, PartBounds } from "../../shared/art/placement";

export interface ManifestLite {
  glb: { file: string; bytes: number };
  ao: { file: string; bytes: number; items: Record<string, { offset: number; count: number }>; panels: Record<string, { offset: number; count: number }> };
  textures: { name: string; width: number; height: number; bytes: number; gpuBytes: number }[];
  parts: Record<string, { bounds: PartBounds; triangles: number; vertices: number; primitives: number[] }>;
  items: Record<string, CatalogItem>;
  totals: { triangles: number; geometryBytes: number; textureGpuBytes: number };
}

export interface ArtPack {
  manifest: ManifestLite;
  /** Root object of every part, by part name (clone before use). */
  parts: Map<string, THREE.Object3D>;
  ao: Uint8Array;
  bytes: number;
}

export type ArtProgress = (loaded: number, total: number) => void;

let shared: Promise<ArtPack> | null = null;
let ready = false;

/** The pack has loaded (drawing it needs no download). */
export function artLoaded(): boolean {
  return ready;
}
const listeners = new Set<ArtProgress>();
export let artLoadStarts = 0;

/** Retry and failure notices of the shared art load, for the loading UI (redesign-game-ui D12). */
export type ArtStatus = { type: "retry"; attempt: number } | { type: "failed" };
const statusListeners = new Set<(s: ArtStatus) => void>();
export function onArtStatus(cb: (s: ArtStatus) => void): () => void {
  statusListeners.add(cb);
  return () => statusListeners.delete(cb);
}

async function fetchRetry(url: string, init?: RequestInit): Promise<Response> {
  let last: unknown;
  for (let i = 0; i < 3; i++) {
    if (i > 0) statusListeners.forEach((l) => l({ type: "retry", attempt: i }));
    try {
      const r = await fetch(url, init);
      if (r.ok) return r;
      last = new Error(`${url}: ${r.status}`);
    } catch (e) {
      last = e;
    }
  }
  statusListeners.forEach((l) => l({ type: "failed" }));
  throw last;
}

async function load(base: string): Promise<ArtPack> {
  artLoadStarts++;
  const manifest = (await (await fetchRetry(`${base}manifest.json`, { cache: "no-cache" })).json()) as ManifestLite;
  const total = manifest.glb.bytes + manifest.ao.bytes;
  let done = 0;
  const report = () => listeners.forEach((l) => l(done, total));
  const [glbBuf, aoBuf] = await Promise.all([
    fetchRetry(`${base}${manifest.glb.file}`).then(async (r) => {
      const b = await r.arrayBuffer();
      done += b.byteLength;
      report();
      return b;
    }),
    fetchRetry(`${base}${manifest.ao.file}`).then(async (r) => {
      const b = await r.arrayBuffer();
      done += b.byteLength;
      report();
      return b;
    }),
  ]);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.parseAsync(glbBuf, base);
  const parts = new Map<string, THREE.Object3D>();
  for (const child of gltf.scene.children) parts.set((child.userData.name as string | undefined) ?? child.name, child);
  return { manifest, parts, ao: new Uint8Array(aoBuf), bytes: total };
}

/** Starts (or joins) the single art load. */
export function loadArt(onProgress?: ArtProgress, base = "/assets/"): Promise<ArtPack> {
  if (onProgress) listeners.add(onProgress);
  shared ??= load(base).then(
    (p) => {
      ready = true;
      return p;
    },
    (e) => {
      shared = null;
      throw e;
    },
  );
  return shared;
}

/** Tests only. */
export function resetArtLoad(): void {
  shared = null;
  ready = false;
  artLoadStarts = 0;
  listeners.clear();
}
