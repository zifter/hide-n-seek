import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { BODY, NET, Posture } from "../../src/shared/constants";
import { clipFor, makeGhost, makeMouse, makeNet, makeSeeker, type CharacterRig } from "../../src/client/art/characters";
import { stepWalker, type WalkerState } from "../../src/shared/physics";
import { HOUSE, type GameMap } from "../../src/shared/map";
import { InterpolationBuffer } from "../../src/client/game/interpolation";
import { Avatar } from "../../src/client/game/avatar";
import { netTriangles } from "../../src/client/game/net";
import type { AvatarKit } from "../../src/client/art/dress";

const drawCalls = (r: CharacterRig) => (r as unknown as { drawCalls(): number }).drawCalls();
const parts = (r: CharacterRig) => r.root.getObjectByName("body")!.userData.parts as string[];

/** World position of a bone after the rig has advanced to time t of the current clip. */
function boneAt(r: CharacterRig, bone: string): THREE.Vector3 {
  r.root.updateMatrixWorld(true);
  return r.root.getObjectByName(bone)!.getWorldPosition(new THREE.Vector3());
}

describe("characters (rich-house-art D6, living-hall-art D5)", () => {
  it("the mouse has idle, run, jump, carry, caught and disguise clips, no crouch, under 3k triangles", () => {
    const m = makeMouse(0xe6194b);
    expect(m.clipNames.sort()).toEqual(["air", "carry", "caught", "disguise", "emote", "fidget", "idle", "jump", "land", "reveal", "run", "walk"]);
    expect(m.clipNames.some((c) => /crouch/i.test(c))).toBe(false);
    expect(m.triangles()).toBeLessThanOrEqual(3000);
    expect(parts(m)).toContain("scarf");
    expect(parts(m)).toContain("backpack");
    // One skinned mesh plus the blob shadow: two draw calls per mouse.
    expect(drawCalls(m)).toBe(2);
    for (const bone of ["pose", "torso", "head", "tail", "tailTip", "earL", "earR", "armL", "armR", "legL", "legR", "scarfEnd", "backpack"])
      expect(m.root.getObjectByName(bone), bone).toBeDefined();
    expect(m.root.getObjectByName("botMarker")).toBeUndefined();
    expect(makeMouse(0x3cb44b, true).root.getObjectByName("botMarker")).toBeDefined();
  });

  it("the player color is on the scarf and backpack only, not the fur", () => {
    const color = new THREE.Color(0x3cb44b);
    const m = makeMouse(color.getHex());
    const body = m.root.getObjectByName("body") as THREE.SkinnedMesh;
    const col = body.geometry.getAttribute("color");
    let player = 0;
    for (let i = 0; i < col.count; i++)
      if (Math.abs(col.getX(i) - color.r) < 1e-3 && Math.abs(col.getY(i) - color.g) < 1e-3 && Math.abs(col.getZ(i) - color.b) < 1e-3) player++;
    expect(player / col.count).toBeGreaterThan(0.05);
    expect(player / col.count).toBeLessThan(0.35);
  });

  it("the seeker is a cat in a nightcap with a net: idle, run, jump and catch, under 3k triangles", () => {
    const s = makeSeeker(0x4363d8, false, makeNet());
    expect(s.clipNames.sort()).toEqual(["air", "catch", "emote", "fidget", "idle", "jump", "land", "run", "success", "walk"]);
    // The 3k character budget covers the cat with its net.
    expect(s.triangles() + netTriangles(s.net!)).toBeLessThanOrEqual(3000);
    expect(parts(s)).toContain("nightcap");
    expect(s.net).not.toBeNull();
    expect(s.root.getObjectByName("netBag")).toBeDefined();
    // Body + blob shadow + the net's frame and bag: four draw calls for the seeker.
    expect(drawCalls(s)).toBe(4);
    // The catch clip covers the net's wind-up and sweep.
    expect(s.duration("catch")).toBeGreaterThanOrEqual((NET.windUpMs + NET.swingMs) / 1000);
    expect(makeSeeker(0x4363d8, true).root.getObjectByName("botMarker")).toBeDefined();
  });

  it("the ghost is a translucent mouse spirit with the scarf, idle and run, under 3k triangles", () => {
    const g = makeGhost(0xf58231);
    expect(g.clipNames.sort()).toEqual(["arrival", "drift", "float", "idle", "prank", "run"]);
    expect(g.triangles()).toBeLessThanOrEqual(3000);
    expect(parts(g)).toContain("scarf");
    const body = g.root.getObjectByName("body") as THREE.SkinnedMesh;
    expect((body.material as THREE.Material).transparent).toBe(true);
    expect(drawCalls(g)).toBe(1);
  });

  it("selects looping clips from the interpolated state", () => {
    expect(clipFor({ speed: 0, airborne: false })).toBe("idle");
    expect(clipFor({ speed: 2.5, airborne: false })).toBe("run");
    expect(clipFor({ speed: 2.5, airborne: true })).toBe("jump");
    expect(clipFor({ speed: 1, airborne: false, carrying: true })).toBe("carry");
    expect(clipFor({ speed: 0, airborne: true, carrying: true })).toBe("jump");
    expect(clipFor({ speed: 2, airborne: false }, "seeker")).toBe("run");
    expect(clipFor({ speed: 0, airborne: false, carrying: true }, "seeker")).toBe("idle");
    expect(clipFor({ speed: 3, airborne: true }, "ghost")).toBe("run");
    expect(clipFor({ speed: 0, airborne: true }, "ghost")).toBe("idle");
  });

  it("switches clips and advances the gait; the run clip moves the legs", () => {
    const m = makeMouse(0xffe119);
    m.update(0.1, { speed: 3, airborne: false });
    expect(m.current).toBe("run");
    const head0 = boneAt(m, "head").clone();
    m.update(0.17, { speed: 3, airborne: false });
    const legL = m.root.getObjectByName("legL")!;
    expect(Math.abs(legL.quaternion.x)).toBeGreaterThan(0.05);
    // The run leans the mouse forward (-z): the head moves ahead of its idle place.
    expect(boneAt(m, "head").z).toBeLessThan(head0.z + 1e-6);
    m.update(0.1, { speed: 0, airborne: true });
    expect(m.current).toBe("jump");
  });

  it("one-shots: catch returns to the loop, caught and disguise hold until settled", () => {
    const s = makeSeeker(0x4363d8, false, makeNet());
    expect(s.play("catch")).toBe(true);
    s.update(0.05, { speed: 0, airborne: false });
    expect(s.current).toBe("catch");
    for (let t = 0; t < 1; t += 0.05) s.update(0.05, { speed: 0, airborne: false });
    expect(s.current).toBe("idle");
    expect(s.play("caught")).toBe(false);

    const m = makeMouse(0xe6194b);
    expect(m.play("disguise")).toBe(true);
    for (let t = 0; t < 1; t += 0.05) m.update(0.05, { speed: 0, airborne: false });
    expect(m.current).toBe("disguise");
    // Shrunk into the prop's place.
    expect(m.root.getObjectByName("pose")!.scale.x).toBeLessThan(0.2);
    m.settle();
    m.update(0.3, { speed: 0, airborne: false });
    expect(m.current).toBe("idle");
  });
});

describe("avatar events drive the one-shots", () => {
  const kit: AvatarKit = {
    mouse: (c, b) => makeMouse(c, b),
    seeker: (c, b, n) => makeSeeker(c, b, n ?? makeNet()),
    ghost: (c, b) => makeGhost(c, b),
    prop: () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshLambertMaterial()));
      return g;
    },
    cheese: () => new THREE.Group(),
  };

  it("a swing plays the seeker's catch clip", () => {
    const av = new Avatar("s1", "Cat", 0, "seeker", kit);
    av.setPose(0, 0, 0, 0);
    av.animate(0.016);
    av.swingStartAt = 1234;
    av.animate(0.016);
    expect(av.rig!.current).toBe("catch");
  });

  it("taking a disguise plays the poof, then hides the mouse; dropping it brings the mouse back", () => {
    const av = new Avatar("h1", "Mouse", 1, "mouse", kit);
    av.setPose(0, 0, 0, 0);
    av.animate(0.016);
    // Seen plain in the previous update: the disguise is a transition this client observed.
    av.setDisguise(null, 0, false);
    av.setDisguise("mug", 0, false, "a");
    expect(av.rig!.current).toBe("disguise");
    const body = av.rig!.root;
    expect(body.visible).toBe(true);
    for (let t = 0; t < 0.5; t += 0.05) {
      av.animate(0.05);
      av.setDisguise("mug", 0, false, "a");
    }
    expect(body.visible).toBe(false);
    expect(av.root.getObjectByName("disguiseModel")!.parent!.scale.x).toBeCloseTo(1, 1);
    av.setDisguise(null, 0, false);
    av.animate(0.3);
    expect(body.visible).toBe(true);
    expect(av.rig!.current).toBe("idle");
  });

  it("a caught mouse plays its caught clip while the ghost appears", () => {
    const scene = new THREE.Scene();
    const av = new Avatar("h2", "Mouse", 2, "mouse", kit);
    scene.add(av.root);
    av.setPose(0, 0, 0, 0);
    av.animate(0.016);
    const mouseBody = av.rig!.root;
    av.setKind("ghost");
    expect(av.rig!.kind).toBe("ghost");
    const holder = mouseBody.parent!;
    expect(holder.parent).toBe(scene);
    for (let t = 0; t < 1.5; t += 0.1) av.animate(0.1);
    expect(holder.parent).toBeNull();
  });
});

describe("review fixes: disguise reveal, caught body, airborne (living-hall-art)", () => {
  const kit: AvatarKit = {
    mouse: (c, b) => makeMouse(c, b),
    seeker: (c, b, n) => makeSeeker(c, b, n ?? makeNet()),
    ghost: (c, b) => makeGhost(c, b),
    prop: () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshLambertMaterial()));
      return g;
    },
    cheese: () => new THREE.Group(),
  };
  const scene = () => new THREE.Scene();

  it("a disguise that already exists on the first snapshot is shown silently: no mouse, full-size prop", () => {
    const s = scene();
    const av = new Avatar("h9", "Mouse", 3, "mouse", kit);
    s.add(av.root);
    av.setPose(0, 0, 0, 0);
    av.setDisguise("mug", 0, false, "a");
    expect(av.rig!.root.visible).toBe(false);
    expect(av.rig!.current).not.toBe("disguise");
    expect(av.root.getObjectByName("disguiseModel")!.parent!.scale.x).toBe(1);
    for (let t = 0; t < 0.4; t += 0.05) {
      av.animate(0.05);
      av.setDisguise("mug", 0, false, "a");
      expect(av.rig!.root.visible).toBe(false);
    }
  });

  it("a disguise seen long after the mouse was last seen plain is also silent (hidden in between)", () => {
    let now = 0;
    const av = new Avatar("h10", "Mouse", 3, "mouse", kit);
    av.clock = () => now;
    av.setDisguise(null, 0, false);
    now = 5000;
    av.setDisguise("jar", 0, false, "a");
    expect(av.rig!.root.visible).toBe(false);
  });

  it("a rebuilt body under an existing disguise stays hidden", () => {
    const av = new Avatar("h11", "Mouse", 3, "mouse", kit);
    av.setDisguise("book", 0, false, "a");
    av.setKind("seeker");
    av.setKind("mouse");
    expect(av.rig!.root.visible).toBe(false);
  });

  it("a caught disguised mouse is revealed for an observer who could see it, outside the avatar", () => {
    const s = scene();
    const av = new Avatar("h12", "Mouse", 3, "mouse", kit);
    s.add(av.root);
    av.setDisguise("mug", 0, false, "a");
    const mouse = av.rig!.root;
    av.setKind("ghost");
    // The caught body plays in the scene, visible, the prop gone, even if the ghost is hidden.
    const holder = mouse.parent!;
    expect(holder.parent).toBe(s);
    expect(mouse.visible).toBe(true);
    expect(av.root.getObjectByName("disguiseModel")).toBeUndefined();
    av.setVisible(false);
    expect(holder.visible).toBe(true);
    for (let t = 0; t < 1.5; t += 0.1) av.animate(0.1);
    expect(holder.parent).toBeNull();
  });

  it("a mouse caught right after an observed disguise is shown at full size", () => {
    const s = scene();
    const av = new Avatar("h15", "Mouse", 3, "mouse", kit);
    s.add(av.root);
    av.setDisguise(null, 0, false);
    av.setDisguise("mug", 0, false, "a");
    for (let t = 0; t < 0.5; t += 0.05) av.animate(0.05);
    const mouse = av.rig!.root;
    expect(mouse.getObjectByName("pose")!.scale.x).toBeLessThan(0.2);
    av.setKind("ghost");
    for (let t = 0; t < 0.3; t += 0.05) av.animate(0.05);
    expect(mouse.getObjectByName("pose")!.scale.x).toBeGreaterThan(0.95);
  });

  it("a stale plain snapshot replayed every frame does not make a later disguise look observed", () => {
    let now = 0;
    const av = new Avatar("h16", "Mouse", 3, "mouse", kit);
    av.clock = () => now;
    // The game replays the last snapshot (server time 1000) every render frame for five seconds.
    for (let f = 0; f < 300; f++) {
      now += 16.7;
      av.setDisguise(null, 0, false, "a", 1000);
      av.animate(0.0167);
    }
    // The next snapshot (server time 6000) shows the mouse disguised: not an observed transition.
    now += 16.7;
    av.setDisguise("mug", 0, false, "a", 6000);
    expect(av.rig!.current).not.toBe("disguise");
    expect(av.rig!.root.visible).toBe(false);
    expect(av.root.getObjectByName("disguiseModel")!.parent!.scale.x).toBe(1);
  });

  it("consecutive snapshots 100 ms apart (plain, then disguised) animate the disguise", () => {
    const av = new Avatar("h17", "Mouse", 3, "mouse", kit);
    av.setDisguise(null, 0, false, "a", 1000);
    av.setDisguise("mug", 0, false, "a", 1100);
    expect(av.rig!.current).toBe("disguise");
  });

  it("a rebuild in the middle of the poof ends it: the new body stays hidden, the prop is full size", () => {
    const av = new Avatar("h18", "Mouse", 3, "mouse", kit);
    av.setDisguise(null, 0, false, "a", 1000);
    av.setDisguise("mug", 0, false, "a", 1100);
    av.animate(0.1);
    av.setKind("seeker");
    av.setKind("mouse");
    av.animate(0.016);
    expect(av.rig!.root.visible).toBe(false);
    expect(av.root.getObjectByName("disguiseModel")!.parent!.scale.x).toBe(1);
    av.setDisguise("mug", 0, false, "a", 1200);
    av.animate(0.016);
    expect(av.rig!.root.visible).toBe(false);
  });

  it("an observer who could not see the mouse gets no caught body", () => {
    const s = scene();
    const av = new Avatar("h13", "Mouse", 3, "mouse", kit);
    s.add(av.root);
    av.setVisible(false);
    const mouse = av.rig!.root;
    av.setKind("ghost");
    expect(mouse.parent).toBeNull();
    expect(s.children.length).toBe(1);
  });

  it.each([
    [30, 1],
    [30, 2],
    [30, 3],
    [60, 1],
    [60, 2],
    [60, 3],
  ] as const)("lands once with 100 ms snapshots at %i Hz, jump at tick %i", (hz, jumpTick) => {
    const av = new Avatar("h19", "Mouse", 3, "mouse", kit);
    const map: GameMap = { ...HOUSE, boxes: [{ tag: "furniture", min: [-2, -0.1, -2], max: [2, 0, 2] }] };
    let walker: WalkerState = { pos: [0, 0, 0], vy: 0, onGround: true, posture: Posture.standing };
    const buffer = new InterpolationBuffer();
    const clips: string[] = [];
    for (let i = 0; i < 1.5 * hz; i++) {
      if (i % (hz / 30) === 0 && i > 0) walker = stepWalker(map, BODY.hider, walker, { vx: 0, vz: 0, jump: i === (jumpTick * hz) / 30 }, 1 / 30);
      const now = (i * 1000) / hz;
      if (i % (hz / 10) === 0) buffer.push({ at: now, x: 0, y: Math.round(walker.pos[1] * 100) / 100, z: 0, yaw: 0 });
      const { y } = buffer.sample(now)!;
      av.setPose(0, y, 0, 0);
      av.animate(1 / hz);
      const clip = av.rig!.current;
      if (clips.at(-1) !== clip) clips.push(clip);
      if (clip === "land") expect(y).toBeCloseTo(0);
    }
    expect(clips).toEqual(["idle", "jump", "air", "land", "idle"]);
    av.dispose();
  });

  it("plays the jump clip from vertical motion, without a posture argument", () => {
    const av = new Avatar("h14", "Mouse", 3, "mouse", kit);
    av.setPose(0, 0, 0, 0);
    av.animate(0.016);
    for (let i = 1; i <= 5; i++) {
      av.setPose(0, i * 0.06, 0, 0);
      av.animate(0.016);
    }
    expect(av.rig!.current).toBe("jump");
    for (let i = 0; i < 20; i++) {
      av.setPose(0, 0.3, 0, 0);
      av.animate(0.016);
    }
    expect(av.rig!.current).toBe("idle");
  });
});
