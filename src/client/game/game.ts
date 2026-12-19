// The in-room 3D game: renderer, local player, remote avatars, role cameras, input, HUD and
// per-message effects. The RoomApp feeds it server messages and the current RoomView.
import * as THREE from "three";
import { BODY, NET, PALETTE, Posture, type PropKind } from "../../shared/constants";
import { disguiseOverlaps, nearestProp, propAabb } from "../../shared/disguise";
import { HOUSE, type Box, type GameMap, type Vec3 } from "../../shared/map";
import { LEVELS, mapFor } from "../../shared/level/levels";
import { loadArt } from "../art/assets";
import { dressLevel, type AvatarKit, type DressedParts } from "../art/dress";
import { Fxaa } from "../art/post";
import { AutoQuality, initialLevel, QUALITY, type QualityLevel } from "../art/quality";
import { gpuMemory, mb } from "../art/stats";
import { debugState, FrameProbe } from "../ui/debug";
import { Hud } from "../ui/hud/hud";
import { buildHudView } from "../ui/hud/view";
import { Moments } from "../ui/hud/moments";
import type { Cue } from "../ui/feedback";
import { SNAP_FLAG, type ClientMsg, type RoomView, type ServerMsg, type SnapPlayer } from "../../shared/protocol";
import { t, tNotice, type MessageKey } from "../i18n";
import { KeyboardInput, prefersTouch } from "../input/keyboard";
import { consume, newInput, type InputState } from "../input/state";
import { TouchInput, type TouchRole } from "../input/touch";
import { moveKey, Uploader } from "../net/upload";
import type { Settings } from "../settings";
import { displayName } from "../ui/panels";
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
  /** Sound and haptic cues (redesign-game-ui D6, D9). */
  cue?: (c: Cue) => void;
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
  /** Server time of the snapshot `last` came from. */
  lastAt: number;
}

export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(70, 1, 0.03, 120);
  parts: SceneParts;
  readonly effects: Effects;
  /** The room's map (compiled level or the MVP house). */
  map: GameMap = HOUSE;
  levelId: string | null = null;
  quality: QualityLevel;
  private auto: AutoQuality;
  private fxaa: Fxaa | null = null;
  private artState: "none" | "loading" | "ready" | "failed" = "none";
  private statsAt = 0;
  private statsLine = "";
  private lastTick = 0;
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
  /** Interface cost per frame, tagged by phase moment (redesign-game-ui D14; read via __nooksDebug). */
  readonly probe = new FrameProbe();
  private hudView: Hud;
  /** Phase moments: reveal, banners, catch starburst, caught, round end (redesign-game-ui D4). */
  readonly moments: Moments;
  /** Filled each frame by the cheese and item plugins for the desktop action bar (redesign-game-ui D5). */
  hudCheese: { carrying: boolean; inRange: boolean; progress: number } | undefined;
  hudItem: { kind: string; left: number } | null = null;
  /** Art load for the HUD notice: 0..1 while loading, "failed" after the retries, null when done. */
  artStatus: number | "failed" | null = null;
  private running = false;
  private hasPosition = false;
  /** Seeded rejoin position applied before answering a resync (realtime-sync). */
  pendingSeed: { p: Vec3; yaw: number; pitch: number; posture: Posture } | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly deps: GameDeps,
  ) {
    const phone = prefersTouch();
    this.quality = initialLevel(deps.settings().quality, phone);
    this.auto = new AutoQuality(this.quality, performance.now(), deps.settings().quality === "auto");
    this.renderer = new THREE.WebGLRenderer({ antialias: QUALITY[this.quality].aa === "msaa", powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Count every pass of a frame (FXAA renders the scene, then a full-screen pass).
    this.renderer.info.autoReset = false;
    this.renderer.domElement.className = "game-canvas";
    root.appendChild(this.renderer.domElement);
    this.parts = buildScene(HOUSE);
    this.effects = new Effects(this.parts.scene);
    this.fpNet = netModel();
    this.fpNet.position.set(0.28, -0.32, -0.1);
    this.fpNet.scale.setScalar(0.8);
    this.camera.add(this.fpNet);
    this.parts.scene.add(this.camera);

    this.hudView = new Hud(() => this.probe.write());
    this.hud = this.hudView.el;
    root.appendChild(this.hud);
    this.moments = new Moments();
    root.appendChild(this.moments.el);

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
    const q = QUALITY[this.quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.maxDpr) * q.renderScale);
    this.renderer.setSize(w, hgt);
    this.camera.aspect = w / hgt;
    this.camera.updateProjectionMatrix();
    this.fxaa?.resize();
  };

  // ---- Level and art (redesign-house-level D10, rich-house-art D4, D10) ----------------------------

  /** The avatar kit of the dressed level, or null on the gray-box fallback. */
  kit(): AvatarKit | null {
    return (this.parts as Partial<DressedParts>).kit ?? null;
  }

  /** Switches to the room's level: gray-box boxes at once, the dressed art when it has loaded. */
  setLevel(levelId: string | null, tier?: string): void {
    if (levelId === this.levelId) return;
    this.levelId = levelId;
    this.map = mapFor(levelId ?? undefined, tier);
    this.swapParts(buildScene(this.map));
    this.applyQuality();
    const def = levelId ? LEVELS[levelId]?.def : undefined;
    if (!def) return;
    this.artState = "loading";
    void loadArt()
      .then((pack) => {
        if (this.levelId !== levelId) return;
        this.swapParts(dressLevel(def, this.map, pack, QUALITY[this.quality]));
        this.artState = "ready";
        this.applyQuality();
        this.auto.reset(performance.now());
      })
      .catch((e: unknown) => {
        console.warn("art load failed; keeping the collision-box fallback", e);
        this.artState = "failed";
      });
  }

  /** Moves dynamic objects (avatars, cheese, traps, effects) to the new scene and disposes the old one. */
  private swapParts(next: SceneParts): void {
    const old = this.parts;
    for (const child of [...old.scene.children]) {
      if (child.userData.levelPart || child instanceof THREE.Light || child === this.camera) continue;
      next.scene.add(child);
    }
    next.scene.add(this.camera);
    old.dispose();
    this.parts = next;
    this.effects.setScene(next.scene);
    this.fxaa?.setScene(next.scene);
    // Avatars are rebuilt with the new kit on the next snapshot.
    for (const r of this.remotes.values()) r.avatar.dispose();
    this.remotes.clear();
    this.myAvatar?.dispose();
    this.myAvatar = null;
    this.syncMyAvatar();
  }

  private applyQuality(): void {
    const q = QUALITY[this.quality];
    const dressed = !!this.kit();
    this.renderer.toneMapping = dressed ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = dressed && q.shadows !== "none";
    this.renderer.shadowMap.autoUpdate = q.shadows === "dynamic";
    this.renderer.shadowMap.needsUpdate = true;
    const sun = (this.parts as Partial<DressedParts>).sun;
    if (sun) sun.castShadow = q.shadows !== "none";
    this.parts.scene.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material) (o.material as THREE.Material).needsUpdate = true;
    });
    if (q.aa === "fxaa" && dressed) this.fxaa ??= new Fxaa(this.renderer, this.parts.scene, this.camera);
    else if (q.aa !== "fxaa" && this.fxaa) {
      this.fxaa.dispose();
      this.fxaa = null;
    }
    this.resize();
  }

  setQuality(level: QualityLevel, manual: boolean): void {
    this.quality = level;
    this.auto.reset(performance.now(), level, !manual);
    if (this.levelId && this.kit()) {
      // Re-dress with the new material and light settings.
      const id = this.levelId;
      this.levelId = null;
      this.setLevel(id, this.room?.tier);
    } else this.applyQuality();
  }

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
    this.moments.destroy();
  }

  /** Clears every held key, touch and button (phase change while paused, caught → ghost). */
  resetInput(): void {
    this.keyboard.reset();
    this.touch.resetAll();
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
    if ((room.level ?? null) !== this.levelId) this.setLevel(room.level ?? null, room.tier);
    const role = room.self.role;
    const touchRole: TouchRole = role;
    // Room updates arrive often (scores, timers, other players). Input is reset only when this
    // player's role changes, never on an unrelated update, so held keys and touches survive.
    if (role !== prevRole) {
      this.keyboard.setRole(touchRole);
      this.touch.setRole(touchRole);
    } else if (this.paused && prevPhase !== undefined && room.phase !== prevPhase) {
      // A phase change while paused clears held input, so nothing moves on resume (D4.20).
      this.resetInput();
    }
    // Phase moments, only for transitions seen live (a rejoin mid-round replays nothing).
    if ((prevPhase === "lobby" || prevPhase === "results") && room.phase === "hiding" && (role === "seeker" || role === "hider")) this.moments.reveal(role, this.touchMode);
    if (prevPhase === "hiding" && room.phase === "seeking") {
      if (role === "hider") this.moments.banner("moment.catAwake", "cyan");
      else if (role === "seeker") this.moments.banner("moment.seek", "magenta", true);
      this.deps.cue?.("go");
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
      this.myAvatar = new Avatar(meInfo.id, displayName(meInfo), meInfo.color, kind, this.kit(), !!meInfo.bot);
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
      case "caught": {
        for (const p of msg.pos ?? []) this.effects.poof(p);
        const names = msg.ids.map((id, i) => displayName(this.room?.players.find((p) => p.id === id), msg.names[i]));
        const me = this.room?.self.id ?? "";
        if (msg.ids.includes(me)) {
          this.moments.caught(() => this.resetInput());
          this.deps.cue?.("caught");
        } else if (this.role === "seeker" || this.role === "hider" || this.role === "ghost") {
          this.moments.starburst(names, !!msg.carrier);
          this.deps.cue?.("catch");
        }
        if (!msg.ids.includes(me)) this.addNotice(tNotice("caught", { names: names.join(", "), n: msg.remaining }));
        break;
      }
      case "poof":
        this.effects.poof(msg.pos);
        break;
      case "notice": {
        if (msg.code === "delivered" || msg.code === "deliveredAnon") this.deps.cue?.("delivered");
        if (msg.code === "pickup") this.deps.cue?.("cheese");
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
        const avatar = new Avatar(id, displayName(info), info?.color ?? 0, kind, this.kit(), !!info?.bot);
        this.parts.scene.add(avatar.root);
        r = { avatar, buf: new InterpolationBuffer(), last: sp, lastAt: msg.at };
        this.remotes.set(id, r);
      }
      r.avatar.setKind(kind);
      r.buf.push({ at: msg.at, x, y, z, yaw });
      r.last = sp;
      r.lastAt = msg.at;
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
    const out: Box[] = this.map.props.map((p) => propAabb(p.kind, p.pos, p.yaw));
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
    const step = this.auto.frame(now, now - this.lastFrame);
    if (step) {
      this.addNotice(t("notice.qualityDown", { q: t(`settings.quality.${step}` as MessageKey) }));
      this.setQuality(step, false);
    }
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
        this.map,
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
          const prop = nearestProp(this.map, this.me.state.pos);
          if (!prop) this.showHint(t("hint.nothingNear"));
          else if (carrying) this.showHint(t("hint.carrying"));
          else if (disguiseOverlaps(this.map, prop.kind, this.me.state.pos, this.me.yaw, [])) this.showHint(t("hint.noRoom"));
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
      this.myAvatar.animate(dt);
      const mine = this.map.props.find((p) => p.kind === this.myDisguise() && Math.hypot(p.pos[0] - pos[0], p.pos[2] - pos[2]) < 3.2);
      this.myAvatar.setDisguise(this.myDisguise(), this.me.yaw, true, this.myVariant ?? mine?.variant ?? "a");
      this.myAvatar.setCarrying(carrying);
      this.myAvatar.animateFlaw(serverNow);
    }
    this.fpNet.visible = role === "seeker" && this.isPlaying();
    netSwingPose(this.fpNet, now - this.lastSwingAt);
    if (this.photo) {
      // Dev-only fixed camera for style screenshots (window.__nooks; never set in production).
      this.camera.position.set(...this.photo.pos);
      this.camera.lookAt(...this.photo.target);
    } else if (role === "spectator") this.spectatorCamera();
    else if (mode === "none" && !this.isPlaying()) this.overviewCamera(now);
    else placeCamera(this.camera, role === "hider" ? "third" : role === "ghost" ? "free" : "first", pos, this.me.yaw, this.me.pitch, this.me.state.posture, role === "seeker", this.map.boxes);

    // Remote avatars
    for (const r of this.remotes.values()) {
      const st = r.buf.sample(serverNow);
      if (!st) continue;
      const sp = r.last;
      r.avatar.setPose(st.x, st.y, st.z, st.yaw, sp[6]);
      // Remote characters beyond 15 m animate at half rate (D6).
      const far = Math.hypot(st.x - this.camera.position.x, st.z - this.camera.position.z) > 15;
      if (!far || (this.frameNo & 1) === 0) r.avatar.animate(far ? dt * 2 : dt);
      const outline = (sp[10] & SNAP_FLAG.outline) !== 0;
      r.avatar.flaw = sp[12] ?? 0;
      r.avatar.setDisguise(sp[7] || null, sp[8], outline, sp[11] || "a", r.lastAt);
      r.avatar.animateFlaw(serverNow);
      r.avatar.setCarrying(!!sp[9]);
      const disguisedRemote = !!sp[7];
      r.avatar.setLabelVisible(!disguisedRemote || outline, role === "ghost");
      if (r.avatar.net) netSwingPose(r.avatar.net, r.avatar.swingStartAt === null ? -1 : now - r.avatar.swingStartAt);
    }
    this.effects.update(now, dt);
    const hudStart = performance.now();
    this.updateHud(now, serverNow);
    this.probe.frame(this.moments.tag, performance.now() - hudStart, this.frameTimes[this.frameTimes.length - 1] ?? 0);
    // Clutter draw distance per quality (decor only; cover and solid items are never culled).
    const decor = (this.parts as Partial<DressedParts>).decor;
    if (decor) {
      const lim = QUALITY[this.quality].clutterDistance;
      for (const d of decor) {
        const b = d.children[0]?.matrix ?? d.matrix;
        const px = b.elements[12]!;
        const pz = b.elements[14]!;
        d.visible = Math.hypot(px - this.camera.position.x, pz - this.camera.position.z) <= lim;
      }
    }
    this.frameNo++;
    this.renderer.info.reset();
    if (this.fxaa) this.fxaa.draw();
    else this.renderer.render(this.parts.scene, this.camera);
  }

  private frameNo = 0;
  /** Dev-only photo camera (screenshots for the art gate). */
  photo: { pos: Vec3; target: Vec3 } | null = null;
  /** Variant of the prop this player copied (from the snapshot of a disguised self, if any). */
  myVariant: string | null = null;

  /** Numbers for the stats overlay and the measurement scripts (window.__nooks.stats()). */
  stats(): Record<string, number | string> {
    const info = this.renderer.info;
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const q = QUALITY[this.quality];
    const mem = gpuMemory(this.parts.scene, { width: size.x, height: size.y, samples: q.aa === "msaa" ? 4 : 1, extraTargets: this.fxaa ? 2 : 0, shadowMapSize: this.renderer.shadowMap.enabled ? q.shadowMapSize : 0 });
    const ft = [...this.frameTimes].sort((a, b) => a - b);
    return {
      quality: this.quality,
      art: this.artState,
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      frameMedianMs: ft.length ? +ft[Math.floor(ft.length / 2)]!.toFixed(2) : 0,
      gpuTextures: mem.textures,
      gpuGeometry: mem.geometry,
      gpuRenderTargets: mem.renderTargets,
      gpuShadow: mem.shadow,
      gpuTotal: mem.total,
      drawingBuffer: `${size.x}x${size.y}`,
    };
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
    const p: Vec3 = st ? [st.x, st.y, st.z] : this.map.seekerSpawn.pos;
    const yaw = st?.yaw ?? this.map.seekerSpawn.yaw;
    placeCamera(this.camera, "third", [p[0], p[1] + 0.6, p[2]], yaw + this.me.yaw, 0.35 + this.me.pitch * 0.3, Posture.standing, false, this.map.boxes);
  }

  private overviewCamera(now: number): void {
    const a = now / 20000;
    const { min, max } = this.map.bounds;
    const cx = (min[0] + max[0]) / 2;
    const cz = (min[2] + max[2]) / 2;
    if (this.levelId) {
      // Inside a room: slowly turn from the middle at seeker eye height.
      this.camera.position.set(cx, 1.4, cz);
      this.camera.rotation.set(-0.25, a * 2, 0, "YXZ");
      return;
    }
    this.camera.position.set(cx + Math.cos(a) * 18, 14, cz + Math.sin(a) * 18);
    this.camera.lookAt(cx, 0, cz);
  }

  // ---- HUD ------------------------------------------------------------------------------------

  private updateHud(now: number, serverNow: number): void {
    const room = this.room;
    const role = this.role;
    // Touch buttons keep their own state until the touch redesign (task 3.2).
    if (room && this.isPlaying()) {
      if (role === "seeker") {
        const cd = Math.max((room.self.swingReadyAt - serverNow) / 1000, this.lastSwingAt + NET.windUpMs + NET.swingMs > now ? 0.1 : 0);
        this.touch.setButtonState("net", { disabled: cd > 0.05 || room.phase !== "seeking", progress: cd > 0 ? 1 - cd : 1 });
      }
      if (role === "hider" && room.self.charges) {
        const c = room.self.charges;
        const ready = c.charges > 0 || !!c.prop;
        this.touch.setButtonLabel("transform", c.prop ? t("touch.back") : t("touch.transform"));
        const pct = c.nextChargeAt ? 1 - Math.max(0, c.nextChargeAt - serverNow) / 60_000 : 1;
        this.touch.setButtonState("transform", { disabled: !ready, progress: c.charges > 0 ? 1 : pct, active: !!c.prop });
      }
      if (role === "ghost") this.touch.setButtonState("prank", { disabled: room.self.prankReadyAt > serverNow });
    }
    if (room?.phase === "hiding" && room.phaseEndsAt) {
      const secs = Math.ceil((room.phaseEndsAt - serverNow) / 1000);
      if (secs !== this.lastTick && secs >= 1 && secs <= 5) this.deps.cue?.("tick");
      this.lastTick = secs;
    }
    this.notices = this.notices.filter((n) => n.until > now);
    let hint = this.hintUntil > now ? this.hint : this.contextHint;
    if (!hint && room && role === "hider" && !this.myDisguise() && !this.touchMode) {
      const prop = nearestProp(this.map, this.me.state.pos);
      if (prop && (room.self.charges?.charges ?? 0) > 0) hint = t("hint.transform", { prop: t(`prop.${prop.kind}` as MessageKey) });
    }
    const dbg = debugState();
    let fps = "";
    if (dbg.fps && this.frameTimes.length > 10) {
      const sorted = [...this.frameTimes].sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)]!;
      const slow = this.frameTimes.filter((f) => f > 50).length / this.frameTimes.length;
      fps = `${t("hud.fps", { fps: Math.round(1000 / median) })} · ${median.toFixed(1)} ms · >50 ms ${(slow * 100).toFixed(0)}%`;
    }
    if (dbg.stats && now - this.statsAt > 500) {
      this.statsAt = now;
      const st = this.stats();
      this.statsLine = `${st.quality} · ${st.art} · ${st.drawCalls} calls · ${Math.round(Number(st.triangles) / 1000)}k tris · tex ${mb(Number(st.gpuTextures))} · geo ${mb(Number(st.gpuGeometry))} · rt ${mb(Number(st.gpuRenderTargets))} · shadow ${mb(Number(st.gpuShadow))}`;
    } else if (!dbg.stats) this.statsLine = "";
    this.hudView.update(
      buildHudView({
        room,
        serverNow,
        now,
        touchMode: this.touchMode,
        needLock: !this.touchMode && !this.keyboard.locked && !this.paused,
        portrait: this.touchMode && window.innerHeight > window.innerWidth,
        lastSwingAt: this.lastSwingAt,
        hint,
        feed: this.notices.map((n) => n.text),
        ...(this.hudCheese ? { cheese: this.hudCheese } : {}),
        item: this.hudItem,
        fps,
        stats: this.statsLine,
        art: this.artStatus,
      }),
    );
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
