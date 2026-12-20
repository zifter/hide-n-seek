import * as T from "three";
import * as cast from "../../../../src/client/art/characters";
import { makeNet } from "../../../../src/client/game/net";
import { ViewPaws } from "../../../../src/client/game/view-paws";
import { cheeseMesh } from "../../../../src/client/game/scene";
// Virtual module from review/server.mjs, never included in the game bundle.
const baseline = "/src/client/art/baseline.ts";
const old = await import(/* @vite-ignore */ baseline);
const netPath = "/src/client/game/baseline-net.ts";
const { netSwingPose } = await import(/* @vite-ignore */ netPath);
const canvas = document.querySelector("canvas")!,
  c = canvas.getContext("2d")!;
const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(560, 522);
const scene = new T.Scene();
const floor = new T.Mesh(new T.PlaneGeometry(60, 60), new T.MeshStandardMaterial({ color: 0xe1d1c5 }));
floor.rotation.x = -Math.PI / 2;
const sun = new T.DirectionalLight(0xfff4e3, 1.93);
sun.position.set(-2, 4, -3);
const rim = new T.DirectionalLight(0xffe6c6, 1.9);
rim.position.set(1, 2, 2);
scene.add(floor, sun, rim, new T.HemisphereLight(0xfffaff, 0xffccb9, 1.55));
const grid = new T.GridHelper(40, 100, 0xc0adab, 0xc0adab);
grid.position.y = 0.001;
scene.add(grid);
function text(t: string, x: number, y: number, n: number, color = "#fff4e2") {
  c.fillStyle = color;
  c.font = "bold " + n + "px Helvetica Neue, Arial";
  c.fillText(t, x, y);
}
function setup(role: string, clip: string) {
  const ghost = role === "ghost",
    cat = role === "cat",
    prankPov = role === "gesture",
    fp = role === "pov" || prankPov;
  const running = clip === "run" || clip === "walk" || clip === "carry" || clip === "drift";
  const attack = clip === "catch" || clip === "success";
  const jump = clip === "jump" || clip === "air" || clip === "land";
  const rigs = [old, cast].map((m) => (cat ? m.makeSeeker(0xd72551, false, m.makeNet()) : ghost ? m.makeGhost(0x12a780) : m.makeMouse(0xd72551)));
  const extent = cat ? (attack ? 1.32 : 1.215) : clip === "carry" ? 0.385 : 0.348;
  const cam = fp
    ? new T.PerspectiveCamera(70, 560 / 522, 0.03, 50)
    : new T.OrthographicCamera(-extent, extent, (extent * 522) / 560, (-extent * 522) / 560, 0.01, 40);
  if (fp) {
    cam.position.set(0, 0.92, 0);
    scene.background = new T.Color(0xaca4c5);
  } else {
    const target = new T.Vector3(cat ? 0.241 : 0, cat ? (attack ? 0.68 : 0.564) : 0.239, cat ? -0.5 : 0.013);
    cam.position.copy(target).add(new T.Vector3(running ? -4 : -2.36, attack ? 1.87 : 1.04, -3.6));
    cam.lookAt(target);
  }
  scene.add(cam);
  const hands = new ViewPaws(),
    before = old.makeNet();
  before.position.set(0.28, -0.32, -0.1);
  before.scale.setScalar(0.8);
  if (fp) cam.add(hands.root, before);
  const wedge = cheeseMesh();
  if (clip === "carry") scene.add(wedge);
  const mug = new T.Group();
  const enamel = new T.MeshStandardMaterial({ color: 0x4168c9 });
  const cup = new T.Mesh(new T.CylinderGeometry(0.098, 0.085, 0.202, 14), enamel);
  cup.position.y = 0.101;
  const handle = new T.Mesh(new T.TorusGeometry(0.056, 0.013, 5, 14), enamel);
  handle.position.set(-0.102, 0.115, 0);
  mug.add(cup, handle);
  if (clip === "disguise" || clip === "reveal") scene.add(mug);
  if (!fp) for (const r of rigs) scene.add(r.root);
  const speed = clip === "walk" ? (cat ? 0.9 : 0.6) : clip === "carry" ? 2.25 : running ? 3 : 0;
  const newOnly = prankPov || ["fidget", "emote", "prank", "arrival", "reveal"].includes(clip);
  return function frame(f: number) {
    c.fillStyle = "#201d35";
    c.fillRect(0, 0, 1120, 624);
    const elapsed = ((f - 6) * 1000) / 30;
    grid.position.z = ((speed * f) / 30) % 0.4;
    for (const i of [0, 1]) {
      const r = rigs[i]!;
      if (fp) {
        before.visible = !i && !prankPov;
        hands.root.visible = !!i && (!prankPov || (elapsed >= 0 && elapsed < 600));
        if (prankPov) hands.gesture = clip as typeof hands.gesture;
        if (i) hands.update(1000 + elapsed, elapsed, clip === "success", false, cam.aspect, prankPov ? elapsed : -1);
        else netSwingPose(before, elapsed, 1000 + elapsed);
      } else {
        rigs[0]!.root.visible = !i;
        rigs[1]!.root.visible = !!i;
        if (f === -12 && clip === "reveal") r.play("disguise");
        if (f === 6) {
          if (attack) r.play("catch");
          else if (clip === "caught" || clip === "disguise" || (i && newOnly)) r.play(clip);
          else if (clip === "reveal") r.settle();
        }
        if (i && f === 18 && clip === "success") r.play("success");
        const j = clip === "land" ? f + 11 : clip === "air" ? f + 2 : f - 4;
        if (jump) {
          const height = (cat ? 0.19 : 0.071) * Math.max(0, 1 - ((j - 9) / 9) ** 2);
          r.root.position.y = height;
          r.root.getObjectByName("blob")!.position.y = 0.006 - height;
        }
        r.update(1 / 30, {
          speed,
          carrying: clip === "carry",
          airborne: jump && j >= 0 && j < 18,
          vertical: jump ? 4.6 - 0.5 * j : 0,
          swingMs: attack ? elapsed : undefined,
        });
        if (!i && r.net) netSwingPose(r.net, attack ? elapsed : -1, 1000 + elapsed);
        if (clip === "carry") {
          if (i) r.root.getObjectByName("load")!.getWorldPosition(wedge.position);
          else wedge.position.set(0, 0.44, 0);
        }
        if (clip === "reveal" || clip === "disguise") {
          const inProp = clip === "reveal" ? f < 6 : f >= 17;
          r.root.visible = !inProp;
          mug.scale.setScalar(clip === "reveal" ? (f < 6 ? 1 : 0) : T.MathUtils.clamp((f - 6) / 10.5, 0, 1));
        }
      }
      renderer.render(scene, cam);
      c.drawImage(renderer.domElement, i * 560, 59);
      text(i ? "02    /    PRIME TIME" : "01    /    PR 12" + (newOnly ? "    •    NO CLIP" : ""), 23 + i * 560, 610, 18, i ? "#91f9dd" : "#e6dde7");
    }
    c.fillStyle = "#201d35";
    c.fillRect(558, 59, 4, 522);
    text("NOOKS", 23, 39, 29, "#ffbe56");
    text(role.toUpperCase() + "    /    " + clip.toUpperCase(), 193, 39, 23);
    text("30 FPS    •    F " + String(f).padStart(3, "0"), 897, 39, 19);
  };
}
Object.assign(window, { setup });
