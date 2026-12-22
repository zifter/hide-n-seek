import { readFileSync } from "node:fs";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Scene } from "@babylonjs/core/scene";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Avatar } from "../../src/client/scene/avatar";
import { createPropModels, DisguiseView, type PropModels } from "../../src/client/scene/disguise";
import type { Manifest } from "../../src/client/scene/assets";
import { DISGUISE, PROP_KINDS } from "../../src/shared/constants";
import { propSources } from "../../src/shared/disguise";
import type { Vec3 } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";

const manifest = JSON.parse(readFileSync("public/assets/manifest.json", "utf8")) as Manifest;
afterEach(() => vi.unstubAllGlobals());

describe("disguise models", () => {
  it("copies the real GLB of every kind, tinted, without touching the original, and leaves nothing behind", async () => {
    vi.stubGlobal("fetch", async (url: string) => new Response(new Uint8Array(readFileSync(`public${url}`))));
    const scene = new Scene(new NullEngine());
    const models = createPropModels(scene, FLAT, manifest);
    await models.preload();
    const kinds = new Map([...propSources(FLAT)].map(([slot, s]) => [s.kind, slot]));
    expect([...kinds.keys()].sort()).toEqual([...PROP_KINDS].sort());
    // Warm up what is made once (the tail's material).
    models.create({ slot: "floor-mug", seed: 1, tail: 0 }).dispose();
    const before = [scene.meshes.length, scene.materials.length, scene.textures.length, scene.transformNodes.length];
    for (const slot of kinds.values()) {
      const m = models.create({ slot, seed: 1, tail: 0 });
      expect(scene.meshes.some((x) => x.name === "disguise-box"), slot).toBe(false);
      const fresh = scene.materials.slice(before[1]) as PBRMaterial[];
      expect(fresh.length, slot).toBeGreaterThan(0);
      for (const f of fresh) expect(f.albedoColor.b, slot).toBeLessThan(f.albedoColor.r + 1e-6);
      m.dispose();
      expect([scene.meshes.length, scene.materials.length, scene.textures.length, scene.transformNodes.length], slot).toEqual(before);
    }
  });
});

describe("an object seen before its model is here", () => {
  it("is a box only until the model arrives", async () => {
    let go = () => {};
    const gate = new Promise<void>((res) => (go = res));
    vi.stubGlobal("fetch", async (url: string) => (await gate, new Response(new Uint8Array(readFileSync(`public${url}`)))));
    const scene = new Scene(new NullEngine());
    const models = createPropModels(scene, FLAT, manifest);
    const loading = models.preload();
    const boxes = () => scene.meshes.filter((x) => x.name === "disguise-box").length;
    const m = models.create({ slot: "floor-mug", seed: 1, tail: 0 });
    const gone = models.create({ slot: "floor-mug", seed: 2, tail: 0 });
    gone.dispose();
    expect(boxes()).toBe(1);
    go();
    await loading;
    expect(boxes()).toBe(0);
    expect(scene.meshes.length).toBeGreaterThan(1);
    m.dispose();
    expect(scene.meshes).toHaveLength(0);
  });
});

describe("the change of shape", () => {
  function setup(clips: boolean) {
    let t = 0;
    const log: string[] = [];
    const shape = { size: 1, opacity: 1 };
    const model = { size: 1, alive: false };
    const models = { create: () => ((model.alive = true), { setPose() {}, setVisible() {}, setSize: (k: number) => void (model.size = k), dispose: () => void (model.alive = false) }) } as unknown as PropModels;
    const avatar = { setShape: (size: number, opacity: number) => Object.assign(shape, { size, opacity }), change: (on: boolean) => clips && (log.push(on ? "transform" : "revert"), true) } as unknown as Avatar;
    const v = new DisguiseView(models, avatar, (_p, on) => log.push(on ? "on" : "off"), () => t);
    const pos: Vec3 = [0, 0, 0];
    const step = (at: number, on: boolean, outline = 0, visible = true) => ((t = at), v.update({ prop: on ? { slot: "floor-mug", seed: 1, tail: 0 } : null, pos, now: at, visible, outline }));
    return { step, log, shape, model };
  }

  it("an object first seen as one is just there; no effect plays", () => {
    const { step, log, shape, model } = setup(false);
    step(0, true, 0.22);
    expect(log).toEqual([]);
    expect(model).toEqual({ size: 1, alive: true });
    expect(shape).toEqual({ size: 1, opacity: 0.22 });
  });

  it("the mouse shrinks away, the object pops up, and back; without clips and with them", () => {
    for (const clips of [false, true]) {
      const { step, log, shape, model } = setup(clips);
      step(0, false);
      step(10, true);
      step(100, true);
      if (!clips) expect(shape.size).toBeLessThan(0.7);
      step(10 + DISGUISE.changeMs, true);
      expect(shape.opacity).toBe(0);
      expect(model).toEqual({ size: 1, alive: true });
      step(1000, false);
      step(1000 + DISGUISE.changeMs, false);
      expect(shape).toEqual({ size: 1, opacity: 1 });
      expect(model.alive).toBe(false);
      expect(log.filter((x) => x === "on" || x === "off")).toEqual(["on", "off"]);
      expect(log.includes("transform")).toBe(clips);
    }
  });

  it("a change cut short goes back from where it was, with one object at most", () => {
    const { step, shape, model } = setup(false);
    step(0, false);
    step(10, true);
    step(70, true);
    const size = shape.size;
    step(80, false);
    expect(Math.abs(shape.size - size)).toBeLessThan(0.25);
    step(150, false);
    expect(model.alive).toBe(false);
    expect(shape).toEqual({ size: 1, opacity: 1 });
  });
});
