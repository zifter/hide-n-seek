// The in-room 3D game: renderer, local player, remote avatars, role cameras, input, HUD and
// per-message effects. The RoomApp feeds it server messages and the current RoomView.
import * as THREE from "three";
import { BODY, NET, PALETTE, Posture, type PropKind } from "../../shared/constants";
import { disguiseOverlaps, nearestProp, propAabb } from "../../shared/disguise";
import { HOUSE, type Box, type Vec3 } from "../../shared/map";
import { SNAP_FLAG, type ClientMsg, type RoomView, type ServerMsg, type SnapPlayer } from "../../shared/protocol";
import { t, tNotice, type MessageKey } from "../i18n";
import { KeyboardInput, prefersTouch } from "../input/keyboard";
import { consume, newInput, type InputState } from "../input/state";
import { TouchInput, type TouchRole } from "../input/touch";
import { moveKey, Uploader } from "../net/upload";
import type { Settings } from "../settings";
import { h } from "../ui/dom";
import { Avatar, netModel, netSwingPose } from "./avatar";
import { placeCamera } from "./camera";
import { LocalPlayer, type ControlMode } from "./controller";
import { Effects } from "./effects";
import { InterpolationBuffer } from "./interpolation";
import { buildScene, type SceneParts } from "./scene";

export interface GameDeps {
  send(msg: ClientMsg): void;
  serverNow(): number;
  settings(): Settings;
  /** Called when the player asks for the pause overlay (Esc, pause button, lost pointer lock). */
  pause(): void;
  /** Extension point for M4 features (cheese, pranks, items): per-frame hook and message hook. */
  plugins?: GamePlugin[];
}

export interface GamePlugin {
  attach(game: Game): void;
  message?(msg: ServerMsg): void;
  frame?(dt: number, edges: Set<string>, itemSelect: number | null): void;
  room?(room: RoomView): void;
}

interface Remote {
  avatar: Avatar;
  buf: InterpolationBuffer;
  last: SnapPlayer;
}

export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(70, 1, 0.03, 120);
  readonly parts: SceneParts;
  readonly effects: Effects;
  readonly me = new LocalPlayer();
  readonly input: InputState = newInput();
  readonly keyboard: KeyboardInput;
  readonly touch: TouchInput;
  readonly hud: HTMLElement;
  room: RoomView | null = null;
  touchMode: boolean;
  paused = false;
  private remotes = new Map<string, Remote>();
  private myAvatar: Avatar | null = null;
  private fpNet: THREE.Group;
  private uploader = new Uploader();
  private notices: { text: string; until: number }[] = [];
  private hint = "";
  private hintUntil = 0;
  private lastSwingAt = -1e9;
  private lastFrame = performance.now();
  private frameTimes: number[] = [];
  private els: Record<string, HTMLElement> = {};
  private running = false;
  private hasPosition = false;
  /** Seeded rejoin position applied before answering a resync (realtime-sync). */
  pendingSeed: { p: Vec3; yaw: number; pitch: number; posture: Posture } | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly deps: GameDeps,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = false;
    this.renderer.domElement.className = "game-canvas";
    root.appendChild(this.renderer.domElement);
    this.parts = buildScene(HOUSE);
    this.effects = new Effects(this.parts.scene);
    this.fpNet = netModel();
    this.fpNet.position.set(0.28, -0.32, -0.1);
    this.fpNet.scale.setScalar(0.8);
    this.camera.add(this.fpNet);
    this.parts.scene.add(this.camera);

    this.hud = h("div", { class: "hud" });
    for (const k of ["top", "role", "timer", "status", "notices", "hint", "fps", "blackout", "rotate", "center"]) {
      this.els[k] = h("div", { class: `hud-${k}` });
      this.hud.append(this.els[k]!);
    }
    root.appendChild(this.hud);

    this.keyboard = new KeyboardInput(this.renderer.domElement, this.input, deps.settings);
    this.keyboard.onPointerLockLost = () => {
      if (this.running && !this.touchMode) this.deps.pause();
    };
    this.touch = new TouchInput(root, this.input, deps.settings);
    this.touchMode = prefersTouch();
    this.touch.setVisible(this.touchMode);
    window.addEventListener("touchstart", this.onFirstTouch, { passive: true });
    window.addEventListener("touchend", this.onTouchEnd, { passive: true });
    this.renderer.domElement.addEventListener("click", () => {
      if (!this.touchMode && !this.paused && this.isPlaying()) this.keyboard.requestLock();
    });
    window.addEventListener("resize", this.resize);
    this.resize();
    for (const p of deps.plugins ?? []) p.attach(this);
  }

  /** Set at round start; the next touch (a user gesture) requests fullscreen and landscape. */
  wantImmersive = false;

  /** touchend counts as a user gesture for fullscreen; touchstart does not in every browser. */
  private onTouchEnd = () => {
    if (this.wantImmersive && this.isPlaying() && this.touchMode) {
      this.wantImmersive = false;
      requestImmersive();
    }
  };

  private onFirstTouch = () => {
    if (this.touchMode) return;
    this.touchMode = true;
    this.touch.setVisible(this.isPlaying());
  };

  private resize = () => {
    const w = this.root.clientWidth || window.innerWidth;
    const hgt = this.root.clientHeight || window.innerHeight;
    this.renderer.setSize(w, hgt);
    this.camera.aspect = w / hgt;
    this.camera.updateProjectionMatrix();
  };

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastFrame = performance.now();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  stop(): void {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  destroy(): void {
    this.stop();
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("touchstart", this.onFirstTouch);
    window.removeEventListener("touchend", this.onTouchEnd);
    this.keyboard.destroy();
    this.touch.destroy();
    this.parts.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.hud.remove();
  }

  // ---- State ----------------------------------------------------------------------------------

  get role(): RoomView["self"]["role"] {
    return this.room?.self.role ?? "none";
  }

  isPlaying(): boolean {
    return this.room?.phase === "hiding" || this.room?.phase === "seeking";
  }

  controlMode(): ControlMode {
    if (!this.isPlaying()) return "none";
    const r = this.role;
    if (r === "ghost") return "ghost";
    if (r === "seeker" && this.room?.phase === "hiding") return "frozen";
    if (r === "seeker" || r === "hider") return "walker";
    return "none";
  }

  setRoom(room: RoomView): void {
    const prevRole = this.role;
    const prevPhase = this.room?.phase;
    this.room = room;
    const role = room.self.role;
    const touchRole: TouchRole = role;
    // Room updates arrive often (scores, timers, other players). Input is reset only when this
    // player's role changes, never on an unrelated update, so held keys and touches survive.
    if (role !== prevRole) {
      this.keyboard.setRole(touchRole);
      this.touch.setRole(touchRole);
    }
    this.touch.setVisible(this.touchMode && this.isPlaying());
    if (role !== prevRole || room.phase !== prevPhase) {
      this.uploader.force();
      if (role === "ghost" && prevRole === "hider") this.addNotice(t("notice.caughtYou"));
    }
    if (!this.isPlaying()) {
      for (const r of this.remotes.values()) r.avatar.dispose();
      this.remotes.clear();
      this.hasPosition = false;
    }
    this.syncMyAvatar();
    for (const p of this.deps.plugins ?? []) p.room?.(room);
  }

  private syncMyAvatar(): void {
    const role = this.role;
    const room = this.room;
    const meInfo = room?.players.find((p) => p.id === room.self.id);
    const want = this.isPlaying() && meInfo && (role === "hider" || role === "ghost");
    if (!want) {
      this.myAvatar?.dispose();
      this.myAvatar = null;
      return;
    }
    const kind = role === "ghost" ? "ghost" : "mouse";
    if (!this.myAvatar) {
      this.myAvatar = new Avatar(meInfo.id, meInfo.name, meInfo.color, kind);
      this.myAvatar.setLabelVisible(false);
      this.parts.scene.add(this.myAvatar.root);
    }
    this.myAvatar.setKind(kind);
    this.myAvatar.setVisible(role === "hider");
  }

  // ---- Messages -------------------------------------------------------------------------------

  message(msg: ServerMsg): void {
    switch (msg.t) {
      case "welcome":
        if (msg.seed) this.pendingSeed = msg.seed;
        break;
      case "correction":
        this.me.teleport(msg.p, msg.posture);
        if (msg.reason === "spawn") {
          this.me.yaw = msg.yaw;
          this.me.pitch = 0;
        }
        this.hasPosition = true;
        break;
      case "resync":
        if (this.pendingSeed) {
          this.me.teleport(this.pendingSeed.p, this.pendingSeed.posture);
          this.me.yaw = this.pendingSeed.yaw;
          this.me.pitch = this.pendingSeed.pitch;
          this.pendingSeed = null;
          this.hasPosition = true;
        }
        this.sendMove(performance.now(), true);
        break;
      case "snapshot":
        this.onSnapshot(msg);
        break;
      case "swing": {
        if (msg.seeker === this.room?.self.id) break;
        const r = this.remotes.get(msg.seeker);
        if (r) r.avatar.swingStartAt = performance.now(); // play at once, outside the interpolation delay
        break;
      }
      case "caught":
        for (const p of msg.pos ?? []) this.effects.poof(p);
        if (!msg.ids.includes(this.room?.self.id ?? "")) this.addNotice(tNotice("caught", { names: msg.names.join(", "), n: msg.remaining }));
        break;
      case "poof":
        this.effects.poof(msg.pos);
        break;
      case "notice": {
        const text = tNotice(msg.code, msg.params);
        if (text) this.addNotice(text);
        break;
      }
      case "error":
        this.onError(msg.code, msg.params);
        break;
      default:
        break;
    }
    for (const p of this.deps.plugins ?? []) p.message?.(msg);
  }

  private onError(code: string, params?: Record<string, unknown>): void {
    const map: Record<string, MessageKey> = {
      disguise_no_charge: "hint.noCharge",
      disguise_nothing_near: "hint.nothingNear",
      disguise_no_room: "hint.noRoom",
      disguise_busy: "hint.busy",
      disguise_carrying: "hint.carrying",
      prank_room_cooldown: "hint.prankRoom",
      prank_nothing_near: "hint.prankNothing",
      take_failed: "hint.takeFailed",
      not_allowed: "hint.notAllowed",
    };
    if (code === "prank_cooldown") {
      const at = Number(params?.retryAt ?? 0);
      this.showHint(t("hint.prankCooldown", { s: Math.max(1, Math.ceil((at - this.deps.serverNow()) / 1000)) }));
      return;
    }
    const key = map[code];
    if (key) this.showHint(t(key));
  }

  showHint(text: string, ms = 2200): void {
    this.hint = text;
    this.hintUntil = performance.now() + ms;
  }

  addNotice(text: string): void {
    this.notices.push({ text, until: performance.now() + 4000 });
    if (this.notices.length > 4) this.notices.shift();
  }

  private onSnapshot(msg: Extract<ServerMsg, { t: "snapshot" }>): void {
    const room = this.room;
    if (!room) return;
    const meId = room.self.id;
    const seen = new Set<string>();
    for (const sp of msg.players) {
      const [id, x, y, z, yaw] = sp;
      if (id === meId) continue;
      seen.add(id);
      let r = this.remotes.get(id);
      const info = room.players.find((p) => p.id === id);
      const kind = sp[10] & SNAP_FLAG.ghost ? "ghost" : id === room.seekerId ? "seeker" : "mouse";
      if (!r) {
        const avatar = new Avatar(id, info?.name ?? "?", info?.color ?? 0, kind);
        this.parts.scene.add(avatar.root);
        r = { avatar, buf: new InterpolationBuffer(), last: sp };
        this.remotes.set(id, r);
      }
      r.avatar.setKind(kind);
      r.buf.push({ at: msg.at, x, y, z, yaw });
      r.last = sp;
    }
    for (const [id, r] of this.remotes) {
      if (!seen.has(id)) {
        r.avatar.dispose();
        this.remotes.delete(id);
      }
    }
  }

  /** Remote players currently known (for plugins). */
  remoteStates(): Map<string, Remote> {
    return this.remotes;
  }

  // ---- Frame ----------------------------------------------------------------------------------

  private sendMove(now: number, force = false): void {
    const s = this.me.state;
    const key = moveKey(s.pos, this.me.yaw, this.me.pitch, s.posture);
    if (force) this.uploader.force();
    if (!this.hasPosition && !force) return;
    if (this.uploader.shouldSend(now, key)) {
      this.deps.send({ v: 1, t: "move", p: [s.pos[0], s.pos[1], s.pos[2]], yaw: this.me.yaw, pitch: this.me.pitch, posture: s.posture, ...(force ? { resync: true } : {}) });
    }
  }

  /** Boxes a disguised local hider collides with: real props and other disguises. */
  private disguiseObstacles(): Box[] {
    const out: Box[] = HOUSE.props.map((p) => propAabb(p.kind, p.pos, p.yaw));
    for (const r of this.remotes.values()) {
      const prop = r.last[7];
      if (prop) out.push(propAabb(prop, [r.last[1], r.last[2], r.last[3]], r.last[8]));
    }
    return out;
  }

  myDisguise(): PropKind | null {
    return this.room?.self.charges?.prop ?? null;
  }

  private frame(): void {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.frameTimes.push(now - this.lastFrame);
    if (this.frameTimes.length > 120) this.frameTimes.shift();
    this.lastFrame = now;
    const serverNow = this.deps.serverNow();
    const { lookYaw, lookPitch, edges, itemSelect } = consume(this.input);
    if (!this.paused) this.me.look(lookYaw, lookPitch);
    if (edges.has("pause")) this.deps.pause();

    const mode = this.controlMode();
    const role = this.role;
    const self = this.room?.self;
    const disguised = !!this.myDisguise();
    const held = (self?.heldUntil ?? 0) > serverNow;
    const carrying = this.isCarrying();
    if (this.hasPosition && !this.paused) {
      this.me.step(
        HOUSE,
        mode,
        { seekerBody: role === "seeker", disguised, carrying, held },
        { moveX: this.input.moveX, moveZ: this.input.moveZ, jump: this.input.jump, crouch: this.input.crouch, up: this.input.up, down: this.input.down },
        dt,
        disguised ? this.disguiseObstacles() : [],
      );
      if (mode === "walker" || mode === "ghost" || mode === "frozen") this.sendMove(now);
    }

    // Role actions
    if (!this.paused && this.isPlaying()) {
      if (edges.has("net") && role === "seeker" && this.room?.phase === "seeking" && now - this.lastSwingAt > 300 && serverNow >= (self?.swingReadyAt ?? 0)) {
        this.lastSwingAt = now;
        this.deps.send({ v: 1, t: "swingStart", yaw: this.me.yaw });
      }
      if (edges.has("transform") && role === "hider") {
        if (disguised) this.deps.send({ v: 1, t: "undisguise" });
        else {
          const prop = nearestProp(HOUSE, this.me.state.pos);
          if (!prop) this.showHint(t("hint.nothingNear"));
          else if (carrying) this.showHint(t("hint.carrying"));
          else if (disguiseOverlaps(HOUSE, prop.kind, this.me.state.pos, this.me.yaw, [])) this.showHint(t("hint.noRoom"));
          else this.deps.send({ v: 1, t: "disguise" });
        }
      }
      if (edges.has("prank") && role === "ghost") this.deps.send({ v: 1, t: "prank" });
    }
    this.contextHint = "";
    for (const p of this.deps.plugins ?? []) p.frame?.(dt, edges as Set<string>, itemSelect);

    // Local avatar and camera
    const pos = this.me.state.pos;
    if (this.myAvatar) {
      this.myAvatar.setPose(pos[0], pos[1], pos[2], this.me.yaw, this.me.state.posture);
      this.myAvatar.setDisguise(this.myDisguise(), this.me.yaw, true);
      this.myAvatar.setCarrying(carrying);
      this.myAvatar.animateFlaw(serverNow);
    }
    this.fpNet.visible = role === "seeker" && this.isPlaying();
    netSwingPose(this.fpNet, now - this.lastSwingAt);
    if (role === "spectator") this.spectatorCamera();
    else if (mode === "none" && !this.isPlaying()) this.overviewCamera(now);
    else placeCamera(this.camera, role === "hider" ? "third" : role === "ghost" ? "free" : "first", pos, this.me.yaw, this.me.pitch, this.me.state.posture, role === "seeker", HOUSE.boxes);

    // Remote avatars
    for (const r of this.remotes.values()) {
      const st = r.buf.sample(serverNow);
      if (!st) continue;
      const sp = r.last;
      r.avatar.setPose(st.x, st.y, st.z, st.yaw, sp[6]);
      const outline = (sp[10] & SNAP_FLAG.outline) !== 0;
      r.avatar.setDisguise(sp[7] || null, sp[8], outline);
      r.avatar.animateFlaw(serverNow);
      r.avatar.setCarrying(!!sp[9]);
      const disguisedRemote = !!sp[7];
      r.avatar.setLabelVisible(!disguisedRemote || outline, role === "ghost");
      if (r.avatar.net) netSwingPose(r.avatar.net, r.avatar.swingStartAt === null ? -1 : now - r.avatar.swingStartAt);
    }
    this.effects.update(now, dt);
    this.updateHud(now, serverNow);
    this.renderer.render(this.parts.scene, this.camera);
  }

  /** Set by the cheese plugin from cheese views. */
  carrying = false;
  /** Contextual hint set by plugins each frame (shown when no transient hint is active). */
  contextHint = "";

  isCarrying(): boolean {
    return this.carrying;
  }

  send(msg: ClientMsg): void {
    this.deps.send(msg);
  }

  serverNow(): number {
    return this.deps.serverNow();
  }

  private spectatorCamera(): void {
    const seekerId = this.room?.seekerId;
    const r = seekerId ? this.remotes.get(seekerId) : undefined;
    const st = r?.buf.sample(this.deps.serverNow());
    const p: Vec3 = st ? [st.x, st.y, st.z] : HOUSE.seekerSpawn.pos;
    const yaw = st?.yaw ?? HOUSE.seekerSpawn.yaw;
    placeCamera(this.camera, "third", [p[0], p[1] + 0.6, p[2]], yaw + this.me.yaw, 0.35 + this.me.pitch * 0.3, Posture.standing, false, HOUSE.boxes);
  }

  private overviewCamera(now: number): void {
    const a = now / 20000;
    this.camera.position.set(Math.cos(a) * 18, 14, Math.sin(a) * 18 - 2);
    this.camera.lookAt(0, 0, -2);
  }

  // ---- HUD ------------------------------------------------------------------------------------

  private updateHud(now: number, serverNow: number): void {
    const room = this.room;
    const e = this.els;
    const set = (k: string, text: string) => {
      if (e[k]!.textContent !== text) e[k]!.textContent = text;
    };
    if (!room || !this.isPlaying()) {
      this.hud.hidden = true;
      return;
    }
    this.hud.hidden = false;
    const role = this.role;
    set("role", role === "none" ? "" : t(`role.${role}` as MessageKey));
    const left = room.phaseEndsAt ? Math.max(0, Math.ceil((room.phaseEndsAt - serverNow) / 1000)) : 0;
    set("timer", `${t(`phase.${room.phase}` as MessageKey)} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`);
    const status: string[] = [t("hud.hidersLeft", { n: room.hidersLeft, total: room.hidersTotal })];
    if (room.phase === "seeking") status.push(t("hud.cheese", { n: room.delivered, of: 3 }));
    if (role === "seeker") {
      const cd = Math.max((room.self.swingReadyAt - serverNow) / 1000, this.lastSwingAt + NET.windUpMs + NET.swingMs > now ? 0.1 : 0);
      status.push(cd > 0.05 ? t("hud.netCooldown", { s: cd.toFixed(1) }) : t("hud.net"));
      this.touch.setButtonState("net", { disabled: cd > 0.05 || room.phase !== "seeking", progress: cd > 0 ? 1 - cd : 1 });
    }
    if (role === "hider" && room.self.charges) {
      const c = room.self.charges;
      if (c.prop && c.disguisedSince) status.push(t("hud.disguised", { s: Math.max(0, Math.ceil((c.disguisedSince + 45_000 - serverNow) / 1000)) }));
      else if (c.charges > 0) status.push(`${t("hud.charge")} ×${c.charges}`);
      else if (c.nextChargeAt) status.push(t("hud.chargeIn", { s: Math.max(0, Math.ceil((c.nextChargeAt - serverNow) / 1000)) }));
      const ready = c.charges > 0 || !!c.prop;
      this.touch.setButtonLabel("transform", c.prop ? t("touch.back") : t("touch.transform"));
      const pct = c.nextChargeAt ? 1 - Math.max(0, c.nextChargeAt - serverNow) / 60_000 : 1;
      this.touch.setButtonState("transform", { disabled: !ready, progress: c.charges > 0 ? 1 : pct, active: !!c.prop });
    }
    if (role === "ghost") {
      const wait = Math.ceil((room.self.prankReadyAt - serverNow) / 1000);
      if (wait > 0) status.push(t("hud.prankIn", { s: wait }));
      this.touch.setButtonState("prank", { disabled: wait > 0 });
    }
    if ((room.self.heldUntil ?? 0) > serverNow) status.push(t("hud.held", { s: Math.ceil((room.self.heldUntil - serverNow) / 1000) }));
    set("status", status.join("  ·  "));
    this.notices = this.notices.filter((n) => n.until > now);
    set("notices", this.notices.map((n) => n.text).join("\n"));
    // Hints: transient messages, otherwise context hints.
    let hint = this.hintUntil > now ? this.hint : this.contextHint;
    if (!hint && role === "hider" && !this.myDisguise() && !this.touchMode) {
      const prop = nearestProp(HOUSE, this.me.state.pos);
      if (prop && (room.self.charges?.charges ?? 0) > 0) hint = t("hint.transform", { prop: t(`prop.${prop.kind}` as MessageKey) });
    }
    if (!hint && role === "spectator") hint = t("hud.spectator");
    if (!hint && role === "ghost") hint = t("hud.ghost");
    set("hint", hint);
    const blind = role === "seeker" && room.phase === "hiding";
    e.blackout!.hidden = !blind;
    if (blind) e.blackout!.textContent = `${t("hud.seekerBlind")}\n${left}\n${t("hud.seekerBlindHint")}`;
    const portrait = this.touchMode && window.innerHeight > window.innerWidth;
    e.rotate!.hidden = !portrait;
    if (portrait) set("rotate", t("hint.rotate"));
    const needLock = !this.touchMode && !this.keyboard.locked && !this.paused && (role === "seeker" || role === "hider" || role === "ghost");
    set("center", needLock ? t("hud.clickToPlay") : "");
    e.center!.hidden = !needLock;
    if (this.deps.settings().showFps && this.frameTimes.length > 10) {
      const sorted = [...this.frameTimes].sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)]!;
      const slow = this.frameTimes.filter((f) => f > 50).length / this.frameTimes.length;
      set("fps", `${t("hud.fps", { fps: Math.round(1000 / median) })} · ${median.toFixed(1)} ms · >50 ms ${(slow * 100).toFixed(0)}%`);
    } else set("fps", "");
  }
}

/** Best effort: fullscreen and landscape on phones (iOS Safari supports neither). */
export function requestImmersive(): void {
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  try {
    if (document.fullscreenElement) return;
    const p = el.requestFullscreen?.({ navigationUI: "hide" }) ?? el.webkitRequestFullscreen?.();
    Promise.resolve(p)
      .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> })?.lock?.("landscape"))
      .catch(() => {});
  } catch {
    // not supported
  }
}
