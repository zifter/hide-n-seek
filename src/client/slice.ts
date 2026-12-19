// Early vertical slice client (task 2.1): flat floor, capsule moved with WASD, remote players
// interpolated from 10 Hz snapshots. Replaced by the real client in group 5.
import * as THREE from "three";
import { InterpolationBuffer } from "./game/interpolation";
import type { SliceClientMsg, SliceServerMsg } from "../shared/slice";

const SPEED = 3.2;
const UPLOAD_MS = 100;

export function startSlice(root: HTMLElement): void {
  const code = (/^\/([A-Za-z]{4})$/.exec(location.pathname)?.[1] ?? "TEST").toUpperCase();
  const name = new URLSearchParams(location.search).get("name") ?? `p${Math.floor(Math.random() * 1000)}`;

  const renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  root.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9bb7d4);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2.5));
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 200);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(30, 0.2, 30), new THREE.MeshLambertMaterial({ color: 0x888888 }));
  floor.position.y = -0.1;
  scene.add(floor);
  scene.add(new THREE.GridHelper(30, 30, 0x555555, 0x777777));

  const capsule = () => new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.3, 4, 8), new THREE.MeshLambertMaterial({ color: Math.random() * 0xffffff }));
  const me = capsule();
  me.position.set((Math.random() - 0.5) * 6, 0.35, (Math.random() - 0.5) * 6);
  scene.add(me);
  let yaw = 0;

  const hud = document.createElement("div");
  hud.className = "slice-hud";
  document.body.appendChild(hud);

  const keys = new Set<string>();
  addEventListener("keydown", (e) => keys.add(e.code));
  addEventListener("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());
  renderer.domElement.addEventListener("click", () => renderer.domElement.requestPointerLock?.());
  addEventListener("mousemove", (e) => {
    if (document.pointerLockElement === renderer.domElement) yaw -= e.movementX * 0.003;
  });
  // Touch: left half drag = move, right half drag = turn.
  let touchMove: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  let touchLook: { id: number; x: number } | null = null;
  renderer.domElement.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch") return;
    if (e.clientX < innerWidth / 2) touchMove = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    else touchLook = { id: e.pointerId, x: e.clientX };
  });
  renderer.domElement.addEventListener("pointermove", (e) => {
    if (touchMove?.id === e.pointerId) {
      touchMove.dx = (e.clientX - touchMove.x) / 50;
      touchMove.dy = (e.clientY - touchMove.y) / 50;
    } else if (touchLook?.id === e.pointerId) {
      yaw -= (e.clientX - touchLook.x) * 0.006;
      touchLook.x = e.clientX;
    }
  });
  const endTouch = (e: PointerEvent) => {
    if (touchMove?.id === e.pointerId) touchMove = null;
    if (touchLook?.id === e.pointerId) touchLook = null;
  };
  renderer.domElement.addEventListener("pointerup", endTouch);
  renderer.domElement.addEventListener("pointercancel", endTouch);

  const remotes = new Map<string, { mesh: THREE.Mesh; buf: InterpolationBuffer }>();
  let myId = "";
  let names: Record<string, string> = {};
  let clockOffset = 0; // serverTime - localTime, smoothed
  let snapshots = 0;
  let lastSnapAt = 0;
  let maxGap = 0;

  const proto = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(`${proto}://${location.host}/ws/${code}`);
  const send = (m: SliceClientMsg) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m));
  ws.onopen = () => send({ v: 1, t: "join", name });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data as string) as SliceServerMsg;
    if (msg.t === "welcome") {
      myId = msg.id;
      names = msg.names;
    } else if (msg.t === "names") {
      names = msg.names;
    } else if (msg.t === "snapshot") {
      const now = performance.now();
      if (lastSnapAt) maxGap = Math.max(maxGap, now - lastSnapAt);
      lastSnapAt = now;
      snapshots++;
      const offset = msg.at - Date.now();
      clockOffset = snapshots === 1 ? offset : clockOffset * 0.9 + offset * 0.1;
      const seen = new Set<string>();
      for (const [id, x, y, z, ryaw] of msg.players) {
        if (id === myId) continue;
        seen.add(id);
        let r = remotes.get(id);
        if (!r) {
          r = { mesh: capsule(), buf: new InterpolationBuffer() };
          scene.add(r.mesh);
          remotes.set(id, r);
        }
        r.buf.push({ at: msg.at, x, y, z, yaw: ryaw });
      }
      for (const [id, r] of remotes) {
        if (!seen.has(id)) {
          scene.remove(r.mesh);
          remotes.delete(id);
        }
      }
    }
  };
  ws.onclose = () => (hud.textContent = "disconnected — reload");

  let lastUpload = 0;
  let lastSent = "";
  let prev = performance.now();
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener("resize", resize);
  resize();

  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - prev) / 1000);
    prev = now;
    let fx = 0;
    let fz = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) fz -= 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) fz += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) fx -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) fx += 1;
    if (touchMove) {
      fx += Math.max(-1, Math.min(1, touchMove.dx));
      fz += Math.max(-1, Math.min(1, touchMove.dy));
    }
    const len = Math.hypot(fx, fz);
    if (len > 0) {
      const k = (SPEED * dt) / Math.max(1, len);
      const s = Math.sin(yaw);
      const c = Math.cos(yaw);
      me.position.x += (fx * c + fz * s) * k;
      me.position.z += (-fx * s + fz * c) * k;
      me.position.x = Math.max(-15, Math.min(15, me.position.x));
      me.position.z = Math.max(-15, Math.min(15, me.position.z));
    }
    me.rotation.y = yaw;
    camera.position.set(me.position.x + Math.sin(yaw) * 3, 2, me.position.z + Math.cos(yaw) * 3);
    camera.lookAt(me.position.x, 0.6, me.position.z);

    const state = JSON.stringify([me.position.x.toFixed(2), me.position.z.toFixed(2), yaw.toFixed(2)]);
    if (now - lastUpload >= UPLOAD_MS && state !== lastSent && myId) {
      lastUpload = now;
      lastSent = state;
      send({ v: 1, t: "move", p: [me.position.x, me.position.y, me.position.z], yaw, posture: 0 });
    }

    const serverNow = Date.now() + clockOffset;
    for (const r of remotes.values()) {
      const s = r.buf.sample(serverNow);
      if (s) {
        r.mesh.position.set(s.x, s.y, s.z);
        r.mesh.rotation.y = s.yaw;
      }
    }
    hud.textContent = `room ${code}  me ${names[myId] ?? "…"}\nplayers ${Object.values(names).join(", ")}\nsnapshots ${snapshots}  max gap ${maxGap.toFixed(0)} ms`;
    renderer.render(scene, camera);
  });
}
