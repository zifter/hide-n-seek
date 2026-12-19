// Debug client for M2 (protocol v1): renders the gray-box house, walks with the shared physics,
// shows remote players from snapshots. Replaced by the real client (groups 5-7).
// Keys: WASD move, mouse look (click to lock), Space jump, Shift crouch, Enter start/next round,
// E swing (seeker). No UI text beyond a debug HUD.
import * as THREE from "three";
import { BODY, MOVE, PALETTE, Posture } from "../shared/constants";
import { HOUSE, type Vec3 } from "../shared/map";
import { stepWalker, type WalkerState } from "../shared/physics";
import type { ClientMsg, RoomView, ServerMsg } from "../shared/protocol";
import { InterpolationBuffer } from "./game/interpolation";
import { wrapAngle } from "../shared/angle";

export async function startDebug(root: HTMLElement): Promise<void> {
  let code = (/^\/([A-Za-z]{4})$/.exec(location.pathname)?.[1] ?? "").toUpperCase();
  let ticket: string | null = null;
  if (!code) {
    const r = await fetch("/api/rooms", { method: "POST" });
    const j = (await r.json()) as { code: string; hostTicket: string };
    code = j.code;
    ticket = j.hostTicket;
    history.replaceState(null, "", `/${code}`);
  }
  const look = (await (await fetch("/api/rooms/lookup", { method: "POST", body: JSON.stringify({ code }) })).json()) as { exists: boolean; takenColors: number[] };
  if (!look.exists) {
    root.textContent = `room ${code} not found`;
    return;
  }
  const name = new URLSearchParams(location.search).get("name") ?? `p${Math.floor(Math.random() * 1000)}`;
  let color = PALETTE.findIndex((_, i) => !look.takenColors.includes(i));

  const renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  root.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9bb7d4);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x555555, 2.2));
  const camera = new THREE.PerspectiveCamera(70, 1, 0.03, 200);
  const mat = (c: number) => new THREE.MeshLambertMaterial({ color: c });
  const tagColor: Record<string, number> = { ground: 0x6d8f5a, floor: 0xb9a98f, wall: 0xd8d2c4, furniture: 0x8a6e52, stairs: 0xa58c6c, bush: 0x3f7a3a, fence: 0x7a6a55 };
  for (const b of HOUSE.boxes) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]), mat(tagColor[b.tag] ?? 0x888888));
    m.position.set((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
    scene.add(m);
  }
  const avatar = (c: number, seeker: boolean) => {
    const d = seeker ? BODY.seeker : BODY.hider;
    const g = new THREE.CapsuleGeometry(d.radius, d.height - 2 * d.radius, 4, 8);
    g.translate(0, d.height / 2, 0);
    return new THREE.Mesh(g, mat(c));
  };

  const hud = document.createElement("div");
  hud.className = "slice-hud";
  document.body.appendChild(hud);
  const keys = new Set<string>();
  addEventListener("keydown", (e) => {
    keys.add(e.code);
    if (e.code === "Enter") send({ v: 1, t: room?.phase === "results" ? "nextRound" : "start" });
    if (e.code === "KeyE") send({ v: 1, t: "swingStart", yaw });
  });
  addEventListener("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());
  renderer.domElement.addEventListener("click", () => renderer.domElement.requestPointerLock?.());
  let yaw = 0;
  let pitch = -0.2;
  addEventListener("mousemove", (e) => {
    if (document.pointerLockElement !== renderer.domElement) return;
    yaw = wrapAngle(yaw - e.movementX * 0.003); // the server rejects |yaw| > 1000, so never let it grow
    pitch = Math.max(-1.4, Math.min(1.4, pitch - e.movementY * 0.003));
  });

  let me = "";
  let room: RoomView | null = null;
  let local: WalkerState = { pos: [0, 0, 0], vy: 0, posture: Posture.standing, onGround: false };
  let myMesh: THREE.Mesh | null = null;
  const remotes = new Map<string, { mesh: THREE.Mesh; buf: InterpolationBuffer }>();
  let clockOffset = 0;
  let lastSent = "";
  let lastUpload = 0;

  const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws/${code}`);
  const send = (m: ClientMsg) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m));
  ws.onopen = () => send({ v: 1, t: "join", name, color, ...(ticket ? { ticket } : {}) });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data as string) as ServerMsg;
    switch (msg.t) {
      case "welcome":
        me = msg.you.id;
        room = msg.room;
        clockOffset = msg.now - Date.now();
        break;
      case "roomState":
        room = msg.room;
        break;
      case "correction":
        local = { pos: [...msg.p] as Vec3, vy: 0, posture: msg.posture, onGround: false };
        if (msg.reason === "spawn") yaw = msg.yaw;
        break;
      case "resync":
        send({ v: 1, t: "move", p: local.pos, yaw, pitch, posture: local.posture, resync: true });
        break;
      case "error":
        if (msg.code === "color_taken") {
          color = (color + 1) % PALETTE.length;
          send({ v: 1, t: "join", name, color });
        }
        break;
      case "snapshot": {
        clockOffset = clockOffset * 0.95 + (msg.at - Date.now()) * 0.05;
        const seen = new Set<string>();
        for (const [id, x, y, z, ryaw] of msg.players) {
          if (id === me) continue;
          seen.add(id);
          let r = remotes.get(id);
          if (!r) {
            const p = room?.players.find((q) => q.id === id);
            r = { mesh: avatar(PALETTE[p?.color ?? 0] ?? 0xffffff, room?.seekerId === id), buf: new InterpolationBuffer() };
            scene.add(r.mesh);
            remotes.set(id, r);
          }
          r.buf.push({ at: msg.at, x, y, z, yaw: ryaw });
        }
        for (const [id, r] of remotes) if (!seen.has(id)) (scene.remove(r.mesh), remotes.delete(id));
        break;
      }
      default:
        break;
    }
  };

  const resize = () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener("resize", resize);
  resize();
  let prev = performance.now();
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    const role = room?.self.role ?? "none";
    const seeker = role === "seeker";
    const dims = seeker ? BODY.seeker : BODY.hider;
    let fx = 0;
    let fz = 0;
    if (keys.has("KeyW")) fz -= 1;
    if (keys.has("KeyS")) fz += 1;
    if (keys.has("KeyA")) fx -= 1;
    if (keys.has("KeyD")) fx += 1;
    const len = Math.hypot(fx, fz) || 1;
    const crouch = keys.has("ShiftLeft");
    const speed = crouch ? MOVE.crouchSpeed : MOVE.walkSpeed;
    const s = Math.sin(yaw);
    const c = Math.cos(yaw);
    const vx = ((fx * c + fz * s) / len) * speed;
    const vz = ((-fx * s + fz * c) / len) * speed;
    const active = room?.phase === "hiding" || room?.phase === "seeking";
    if (active && role !== "spectator" && !(seeker && room?.phase === "hiding")) {
      if (role === "ghost") {
        local = { ...local, pos: [local.pos[0] + vx * dt, local.pos[1] + ((keys.has("Space") ? 1 : 0) - (crouch ? 1 : 0)) * 3 * dt, local.pos[2] + vz * dt] };
      } else {
        local = stepWalker(HOUSE, dims, local, { vx, vz, jump: keys.has("Space"), crouch }, dt);
      }
      const key = `${local.pos.map((x) => x.toFixed(2))}|${yaw.toFixed(2)}|${local.posture}`;
      if (key !== lastSent && now - lastUpload >= MOVE.uploadIntervalMs) {
        lastSent = key;
        lastUpload = now;
        send({ v: 1, t: "move", p: local.pos, yaw, pitch, posture: local.posture });
      }
    }
    if (!myMesh && me && room) {
      const p = room.players.find((q) => q.id === me);
      myMesh = avatar(PALETTE[p?.color ?? 0] ?? 0xffffff, false);
      scene.add(myMesh);
    }
    if (myMesh) {
      myMesh.position.set(local.pos[0], local.pos[1], local.pos[2]);
      myMesh.rotation.y = yaw;
    }
    const eye = seeker ? 0.9 : 0.3;
    const back = seeker || role === "ghost" ? 0 : 1.2;
    camera.position.set(local.pos[0] + Math.sin(yaw) * back, local.pos[1] + eye + back * 0.4, local.pos[2] + Math.cos(yaw) * back);
    camera.rotation.set(pitch, yaw, 0, "YXZ");
    const serverNow = Date.now() + clockOffset;
    for (const r of remotes.values()) {
      const st = r.buf.sample(serverNow);
      if (st) {
        r.mesh.position.set(st.x, st.y, st.z);
        r.mesh.rotation.y = st.yaw;
      }
    }
    const left = room?.phaseEndsAt ? Math.max(0, Math.ceil((room.phaseEndsAt - serverNow) / 1000)) : 0;
    hud.textContent = `room ${code}  ${name}  role ${role}  phase ${room?.phase ?? "…"} ${left ? `${left}s` : ""}\nplayers ${room?.players.map((p) => `${p.name}${p.host ? "*" : ""}:${p.score}`).join(", ") ?? ""}\nEnter: start/next  E: swing  Space/Shift: jump/crouch`;
    if (seeker && room?.phase === "hiding") renderer.setClearColor(0x000000);
    renderer.render(scene, camera);
  });
}
