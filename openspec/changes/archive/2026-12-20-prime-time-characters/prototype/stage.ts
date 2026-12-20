import * as T from "three";
import { makeSeeker, makeNet } from "../../../../src/client/art/characters";
import { netSwingPose } from "../../../../src/client/game/net";
import { maquette } from "./cat";

const canvas = document.querySelector("canvas")!,
  c = canvas.getContext("2d")!;
const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(700, 628);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const now = maquette(),
  old = makeSeeker(0xf58231, false, makeNet());
const scene = new T.Scene();
scene.add(now.root, old.root);
old.root.getObjectByName("blob")!.visible = false;
const floor = new T.Mesh(new T.PlaneGeometry(60, 60), new T.MeshStandardMaterial({ color: 0xe1d1c5 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.traverse((o) => {
  if (o instanceof T.Mesh) o.castShadow = true;
});
scene.add(floor, new T.HemisphereLight(0xfffaff, 0xffccb9, 1.64));
const grid = new T.GridHelper(40, 100, 0xc0adab, 0xc0adab);
grid.position.y = 0.001;
scene.add(grid);
const key = new T.DirectionalLight(0xfff4e3, 2.14);
key.position.set(-2, 4, -3);
key.castShadow = true;
Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.1, far: 12 });
key.shadow.mapSize.set(1024, 1024);
key.shadow.normalBias = 0.008;
const rim = new T.DirectionalLight(0xffe6c6, 2.45);
rim.position.set(1, 2, 2);
scene.add(key, rim);
function label(text: string, x: number, y: number, size: number, color = "#fff4e2") {
  c.fillStyle = color;
  c.font = "bold " + size + "px Helvetica Neue, Arial";
  c.fillText(text, x, y);
}
function frame(clip: string, f: number) {
  const running = clip === "run",
    swing = clip === "swing";
  const extent = swing ? 1.33 : running ? 1.24 : 1.079;
  const cam = new T.OrthographicCamera(-extent, extent, (extent * 628) / 700, (-extent * 628) / 700, 0.01, 40);
  const target = new T.Vector3(0.245, swing ? 0.685 : 0.57, running ? -0.43 : -0.56);
  cam.position.copy(target).add(new T.Vector3(running ? -4 : -2.36, swing ? 1.87 : 1.04, -3.6));
  cam.lookAt(target);
  grid.position.z = running ? (f * 0.1) % 0.4 : 0;
  if (swing && f === 9) old.play("catch");
  old.update(swing && f === 9 ? 0 : 1 / 30, { speed: running ? 3 : 0, airborne: false });
  netSwingPose(old.net!, swing ? ((f - 9) * 1000) / 30 : -1, ((f + 30) * 1000) / 30);
  now.pose(clip, f);
  c.fillStyle = "#201d35";
  c.fillRect(0, 0, 1400, 760);
  for (const i of [0, 1]) {
    old.root.visible = i === 0;
    now.root.visible = i === 1;
    renderer.render(scene, cam);
    c.drawImage(renderer.domElement, i * 700, 77);
    label(i ? "02    /    PRIME TIME" : "01    /    PR 12", 28 + i * 700, 742, 21, i ? "#91f9dd" : "#e6dde7");
  }
  c.fillStyle = "#201d35";
  c.fillRect(698, 77, 4, 628);
  label("NOOKS", 27, 51, 35, "#ffbe56");
  label("SEEKER     /     " + clip.toUpperCase(), 232, 49, 26);
  label("30 FPS     •     F " + String(f).padStart(3, "0"), 1147, 49, 22);
}
Object.assign(window, { frame });
let tris = 0;
now.root.traverse((o) => {
  if (o instanceof T.Mesh) tris += (o.geometry.index?.count ?? o.geometry.attributes.position!.count) / 3;
});
console.log("Study triangles including net and trail", tris);
if (!new URLSearchParams(location.search).has("capture")) {
  const clip = new URLSearchParams(location.search).get("clip") ?? "idle";
  let f = 0,
    next = performance.now();
  const loop = () => {
    if (performance.now() >= next) {
      frame(clip, f);
      f = (f + 1) % (clip === "idle" ? 90 : clip === "run" ? 210 : 45);
      next += 1000 / 30;
    }
    requestAnimationFrame(loop);
  };
  loop();
}
