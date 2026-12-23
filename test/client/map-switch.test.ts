import { readFileSync } from "node:fs";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Manifest } from "../../src/client/scene/assets";
import type { Lighting } from "../../src/client/scene/lights";
import { createMapView, type MapView } from "../../src/client/scene/map-view";
import { FLAT } from "../../src/shared/maps/flat";
import type { MapDef } from "../../src/shared/maps/types";

const all = (JSON.parse(readFileSync("public/assets/manifest.json", "utf8")) as Manifest).assets;
const manifest: Manifest = { assets: Object.fromEntries(["flat/stool", "flat/chair", "flat/bin", "flat/floor"].map((id) => [id, all[id]!])) };

/** The flat with only these slots. */
function part(id: string, slots: string[]): MapDef {
  return { ...FLAT, id, boxes: FLAT.boxes.filter((b) => b.slot && slots.includes(b.slot)), placements: FLAT.placements.filter((p) => slots.includes(p.slot)) };
}
const slotOf = (asset: string) => FLAT.placements.find((p) => p.asset === asset)!.slot;
const [stool, chair, bin] = [slotOf("flat/stool"), slotOf("flat/chair"), slotOf("flat/bin")];
const A = part("a", [stool, chair]);
// The floor has a lightmap.
const C = part("c", [stool, slotOf("flat/floor")]);
const B = part("b", [stool, bin]);

const LIGHT = { direction: new Vector3(-0.35, -1, 0.45) };

let scene: Scene;
let view: MapView;
let casters: Set<AbstractMesh>;
let hold: Promise<void> | null;
const drawn = () => [...new Set(scene.transformNodes.concat(scene.meshes).filter((n) => /^(slot|ph)-/.test(n.name) && n.isEnabled()).map((n) => n.name))].sort();

beforeEach(async () => {
  hold = null;
  vi.stubGlobal("fetch", async (url: string) => {
    await hold;
    return new Response(new Uint8Array(readFileSync(`public${url}`)));
  });
  scene = new Scene(new NullEngine());
  casters = new Set();
  view = createMapView(scene, A, { key: LIGHT, sun: LIGHT, addCaster: (m: AbstractMesh) => casters.add(m), removeCaster: (m: AbstractMesh) => casters.delete(m) } as unknown as Lighting, manifest);
  await vi.waitFor(() => expect(view.settled).toBe(true), 5000);
});
afterEach(() => {
  view.dispose();
  scene.dispose();
  vi.unstubAllGlobals();
});

describe("another map between rounds", () => {
  it("is loaded out of sight and then takes over; what both have stays the same object", async () => {
    expect(drawn()).toEqual([`slot-${chair}`, `slot-${stool}`].sort());
    const kept = scene.transformNodes.find((n) => n.name === `slot-${stool}`);
    await view.load(B);
    expect(drawn()).toEqual([`slot-${chair}`, `slot-${stool}`].sort());
    view.show(B);
    expect(drawn()).toEqual([`slot-${bin}`, `slot-${stool}`].sort());
    expect(scene.transformNodes.find((n) => n.name === `slot-${stool}`)).toBe(kept);
    expect(scene.transformNodes.some((n) => n.name === `slot-${chair}`)).toBe(false);
    expect([...casters].some((m) => m.isDisposed())).toBe(false);
  });

  it("casts the shadows of a loaded room as one mesh, in the same places", async () => {
    await vi.waitFor(() => expect([...casters].map((m) => m.name)).toEqual(["shadows-map"]));
    const [merged] = [...casters];
    const pieces = scene.transformNodes.filter((n) => /^slot-/.test(n.name)).map((n) => n.getHierarchyBoundingVectors());
    const { minimumWorld: min, maximumWorld: max } = merged!.getBoundingInfo().boundingBox;
    for (const i of ["x", "y", "z"] as const) {
      expect(min[i]).toBeCloseTo(Math.min(...pieces.map((p) => p.min[i])), 2);
      expect(max[i]).toBeCloseTo(Math.max(...pieces.map((p) => p.max[i])), 2);
    }
    await view.load(B);
    view.show(B);
    expect([...casters].filter((m) => m.isEnabled())).toHaveLength(1);
    expect(casters.has(merged!)).toBe(false);
  });

  it("loads a model once for all its pieces and lets it go with the last", async () => {
    const chairs = FLAT.placements.filter((p) => p.asset === "flat/chair").map((p) => p.slot);
    expect(chairs.length).toBeGreaterThan(1);
    const asked = vi.fn();
    const files = globalThis.fetch;
    vi.stubGlobal("fetch", (url: string) => (asked(url), files(url)));
    await view.load(part("chairs", chairs));
    // Chair A was there already: its model serves the others too.
    expect(asked).not.toHaveBeenCalled();
    view.show(part("chairs", chairs));
    expect(drawn()).toEqual(chairs.map((c) => `slot-${c}`).sort());
    await view.load(part("bin", [bin]));
    view.show(part("bin", [bin]));
    expect(scene.meshes.filter((m) => m.name === "__root__")).toHaveLength(1);
  });

  it("keeps a piece out of sight on until its room's shadows are one mesh", async () => {
    let go = () => {};
    hold = new Promise((r) => (go = r));
    // A chair that was not there before, so its model has to load.
    const other = FLAT.placements.find((p) => p.asset === "flat/chair" && p.slot !== chair)!.slot;
    const placed = part("rooms", [stool, other, bin]);
    const map: MapDef = { ...placed, placements: placed.placements.map((p) => ({ ...p, rooms: ["living"] })) };
    const away = () => {
      const at = new Vector3(4, 1, 3);
      const m = Matrix.LookAtLH(at, new Vector3(4, 9, 3.1), Vector3.Up()).multiply(Matrix.PerspectiveFovLH(0.5, 1, 0.03, 60)).m;
      view.look([at.x, at.y, at.z], m);
    };
    const loading = view.load(map);
    view.show(map);
    away();
    // The bin casts no shadow.
    expect(drawn()).toEqual([`ph-${other}`, `slot-${stool}`].sort());
    go();
    await loading;
    away();
    expect(drawn()).toEqual([]);
    expect([...casters].filter((m) => m.isEnabled()).every((m) => m.name.startsWith("shadows-"))).toBe(true);
  });

  it("shows plain boxes for what is not here yet, and the art when it comes", async () => {
    let go = () => {};
    hold = new Promise((r) => (go = r));
    const loading = view.load(B);
    view.show(B);
    expect(drawn()).toEqual([`ph-${bin}`, `slot-${stool}`].sort());
    expect(view.settled).toBe(false);
    go();
    await loading;
    expect(drawn()).toEqual([`slot-${bin}`, `slot-${stool}`].sort());
    expect(view.settled).toBe(true);
  });

  it("drops a map that was chosen and then changed", async () => {
    let go = () => {};
    hold = new Promise((r) => (go = r));
    const first = view.load(B);
    await Promise.resolve();
    const second = view.load(A);
    go();
    await Promise.all([first, second]);
    expect(scene.transformNodes.some((n) => n.name === `slot-${bin}`)).toBe(false);
    expect(scene.meshes.some((m) => m.name === `ph-${bin}`)).toBe(false);
    expect(drawn()).toEqual([`slot-${chair}`, `slot-${stool}`].sort());
  });

  it("leaves nothing behind after going there and back", async () => {
    const count = () => [scene.meshes.length, scene.materials.length, scene.textures.length, scene.transformNodes.length, casters.size];
    const before = count();
    for (const m of [B, A, C, A, C, A]) {
      await view.load(m);
      view.show(m);
    }
    expect(count()).toEqual(before);
  });
});
