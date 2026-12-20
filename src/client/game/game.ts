// The in-room 3D game: renderer, local player, remote avatars, role cameras, input, HUD and
// per-message effects. The RoomApp feeds it server messages and the current RoomView.
import * as THREE from "three";
import { BODY, NET, PALETTE, PRANK, Posture, type PropKind } from "../../shared/constants";
import { disguiseOverlaps, nearestProp, propAabb } from "../../shared/disguise";
import type { Box, GameMap, Vec3 } from "../../shared/map";
import { DEFAULT_LEVEL, isLevelId, LEVELS, mapFor } from "../../shared/level/levels";
import { loadArt } from "../art/assets";
import { dressLevel, type AvatarKit, type DressedParts } from "../art/dress";
import { Fxaa } from "../art/post";
import { AutoQuality, initialLevel, QUALITY, type QualityLevel } from "../art/quality";
import { gpuMemory, mb } from "../art/stats";
import { SNAP_FLAG, type ClientMsg, type RoomView, type ServerMsg, type SnapPlayer } from "../../shared/protocol";
import { t, tNotice, type MessageKey } from "../i18n";
import { KeyboardInput, prefersTouch } from "../input/keyboard";
import { consume, newInput, type InputState } from "../input/state";
import { TouchInput, type TouchRole } from "../input/touch";
import { moveKey, Uploader } from "../net/upload";
import type { Settings } from "../settings";
import { h } from "../ui/dom";
import { displayName } from "../ui/panels";
import type { PrankAnim } from "../../shared/volatile";
import { SWEEP_END, MISS_HOLD_MS, RECOVERY_MS } from "./net";
import { ViewPaws } from "./view-paws";
import type { CharacterRig } from "../art/characters";
import { Avatar, netSwingPose } from "./avatar";
import { placeCamera } from "./camera";
import { LocalPlayer, type ControlMode } from "./controller";
import { Effects } from "./effects";
import { InterpolationBuffer } from "./interpolation";
import { buildScene, type SceneParts } from "./scene";

// Read before App.route() changes the URL. Roll back the body and camera rig together.
const legacyCharacters = typeof location !== "undefined" && new URLSearchParams(location.search).get("characters") === "legacy";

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
  /** Server time of the snapshot `last` came from. */
  lastAt: number;
}

export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(70, 1, 0.03, 120);
  parts: SceneParts;
  readonly effects: Effects;
  /** The room's map: the compiled level (the default house until the room view names one). */
  map: GameMap = mapFor(DEFAULT_LEVEL);
  levelId: string | null = null;
  /** Tier the current map was compiled for (the round's tier; tier S before a round). */
  levelTier = "S";
  quality: QualityLevel;
  private auto: AutoQuality;
  private fxaa: Fxaa | null = null;
  private artState: "none" | "loading" | "ready" | "failed" = "none";
  private statsAt = 0;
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
  private hands = new ViewPaws(legacyCharacters);
  private confirmed = false;
  // Keep the server clock independent of any particular avatar or art kit.
  private remoteSwing: { seeker: string; startAt: number; confirmed: boolean } | null = null;
  private prankAt = -Infinity;
  private prankPending = false;
  private prankEvent: { at: number; anim: PrankAnim } | null = null;
  private celebration: CharacterRig | null = null;
  private retiring = new Map<Avatar, number>();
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
    this.parts = buildScene(this.map);
    this.effects = new Effects(this.parts.scene);
    this.camera.add(this.hands.root);
    this.parts.scene.add(this.camera);

    this.hud = h("div", { class: "hud" });
    for (const k of ["top", "role", "timer", "status", "notices", "hint", "fps", "stats", "blackout", "rotate", "center"]) {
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
    // The default house, dressed, from the first frame (no gray-box MVP map; default-grandma-house).
    this.setLevel(DEFAULT_LEVEL);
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
  setLevel(requested: string | null, tier?: string): void {
    // A room view without a known level (a room stored before default-grandma-house) shows the default house.
    const levelId = requested && isLevelId(requested) ? requested : DEFAULT_LEVEL;
    // The map depends on the round's tier too (redesign-house-level 5.2): tier M opens the upper floor.
    if (levelId === this.levelId && (tier ?? "S") === this.levelTier) return;
    this.levelId = levelId;
    this.levelTier = tier ?? "S";
    this.map = mapFor(levelId ?? undefined, tier);
    this.swapParts(buildScene(this.map));
    this.applyQuality();
    const entry = levelId ? LEVELS[levelId] : undefined;
    // Gray-box levels keep the collision boxes as placeholders (no art pack for their rooms yet).
    if (!entry?.dressed) return;
    const def = entry.def;
    this.artState = "loading";
    void loadArt()
      .then((pack) => {
        if (this.levelId !== levelId) return;
        this.swapParts(dressLevel(def, this.map, pack, QUALITY[this.quality], legacyCharacters));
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
    this.hands.dispose();
    this.celebration?.dispose();
    this.myAvatar?.dispose();
    this.clearViewerState();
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

  /** A snapshot is only authorized for the recipient and round that received it.
   * Invalidate both visible actors and detached caught bodies before the next draw. */
  private clearViewerState(): void {
    for (const remote of this.remotes.values()) remote.avatar.dispose();
    this.remotes.clear();
    for (const avatar of this.retiring.keys()) avatar.dispose();
    this.retiring.clear();
    this.effects.clear();
    this.remoteSwing = null;
    this.lastSwingAt = -1e9;
    this.confirmed = false;
    this.prankPending = false;
    this.prankEvent = null;
    this.prankAt = -Infinity;
    this.hands.root.visible = false;
  }

  private clearRound(): void {
    this.clearViewerState();
    this.myAvatar?.dispose();
    this.myAvatar = null;
    this.myVariant = null;
  }

  setRoom(room: RoomView): void {
    const prevRole = this.role;
    const prevPhase = this.room?.phase;
    const newRound = room.roundId !== this.room?.roundId || room.code !== this.room?.code || room.self.id !== this.room?.self.id;
    if (newRound || (this.isPlaying() && room.phase !== "hiding" && room.phase !== "seeking")) this.clearRound();
    else if (prevRole !== room.self.role || (prevPhase === "seeking" && room.phase === "hiding")) this.clearViewerState();
    if (this.prankPending && prevRole === "ghost" && room.self.role === "ghost" && room.self.prankReadyAt > (this.room?.self.prankReadyAt ?? 0)) {
      this.prankAt = performance.now();
      // No actor identifier is broadcast. Only pair an effect with our own confirmed cooldown.
      this.hands.gesture = this.prankEvent?.at === room.self.prankReadyAt - PRANK.ghostCooldownMs ? this.prankEvent.anim : "wobble";
      this.myAvatar?.rig?.play("prank");
      this.prankPending = false;
    }
    if (room.phase !== "results" && this.celebration) {
      this.celebration.dispose();
      this.celebration = null;
    }
    this.room = room;
    if ((room.level ?? DEFAULT_LEVEL) !== this.levelId || (room.tier ?? "S") !== this.levelTier) this.setLevel(room.level ?? null, room.tier);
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
      if (!newRound && role === "ghost" && prevRole === "hider") this.addNotice(t("notice.caughtYou"));
    }
    if (!this.isPlaying()) this.hasPosition = false;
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
        // RoomApp has already applied the room. Even a same-role, same-round
        // reconnect has no current snapshot until the server supplies a fresh one.
        this.clearRound();
        this.syncMyAvatar();
        this.pendingSeed = msg.seed;
        break;
      case "phase":
        if (msg.roundId !== this.room?.roundId || msg.phase === "results" || msg.phase === "lobby") this.clearRound();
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
        this.remoteSwing = { seeker: msg.seeker, startAt: msg.startAt, confirmed: false };
        const r = this.remotes.get(msg.seeker);
        if (r) this.resumeSwing(r.avatar);
        break;
      }
      case "objectEvent":
        if (this.prankPending) this.prankEvent = { at: msg.startAt, anim: msg.anim };
        break;
      case "itemEvent":
        if (this.prankPending && msg.kind === "trapDisarmed") this.prankEvent = { at: msg.at, anim: "snap" };
        break;
      case "results": {
        const kit = this.kit();
        if (legacyCharacters || !kit || !["seeker", "hiders", "cheese"].includes(msg.outcome)) break;
        this.celebration?.dispose();
        // Generic winning mascot, unrelated to any hidden player's location or identity.
        const cat = msg.outcome === "seeker";
        const actor = cat ? kit.seeker(0xd72551, false, null) : kit.mouse(0xd72551, false);
        actor.play("emote");
        actor.root.getObjectByName("blob")!.visible = false;
        actor.root.position.set(-0.48, -0.51, -1);
        actor.root.rotation.y = Math.PI - 0.38;
        actor.root.scale.setScalar(cat ? 0.42 : 1.04);
        this.camera.add(actor.root);
        this.celebration = actor;
        break;
      }
      case "caught": {
        this.confirmed = true;
        if (this.remoteSwing) {
          this.remoteSwing.confirmed = true;
          this.remotes.get(this.remoteSwing.seeker)?.avatar.rig?.play("success");
        }
        // Active observers no longer receive this mouse in the next snapshot. Retain
        // only its departing body at the last visible transform, never a visible ghost.
        if (this.role !== "ghost")
          for (const id of msg.ids) {
            const remote = this.remotes.get(id);
            if (remote?.avatar.kind !== "mouse") continue;
            remote.avatar.setKind("ghost");
            remote.avatar.setVisible(false);
            this.remotes.delete(id);
            this.retiring.set(remote.avatar, performance.now() + 1050);
          }
        for (const p of msg.pos ?? []) this.effects.poof(p);
        if (!msg.ids.includes(this.room?.self.id ?? ""))
          this.addNotice(
            tNotice("caught", {
              names: msg.ids
                .map((id, i) =>
                  displayName(
                    this.room?.players.find((p) => p.id === id),
                    msg.names[i],
                  ),
                )
                .join(", "),
              n: msg.remaining,
            }),
          );
        break;
      }
      case "poof":
        this.effects.poof(msg.pos);
        break;
      case "notice": {
        const text = tNotice(msg.code, msg.params);
        if (text) this.addNotice(text);
        break;
      }
      case "error":
        if (msg.code.startsWith("prank_")) this.prankPending = false;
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
      rate_limited: "bots.rateLimited",
      bots_unavailable: "bots.unavailable",
      bots_reserved: "bots.reserved",
      settings_invalid: "bots.invalid",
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

  private resumeSwing(avatar: Avatar): void {
    const swing = this.remoteSwing;
    if (!swing || avatar.id !== swing.seeker || avatar.kind !== "seeker" || avatar.swingStartAt === swing.startAt) return;
    const recovery = swing.confirmed ? (avatar.rig?.duration("success") ?? 0) * 1000 : MISS_HOLD_MS + RECOVERY_MS;
    if (this.serverNow() - swing.startAt >= SWEEP_END + recovery) {
      this.remoteSwing = null;
      return;
    }
    avatar.startSwing(swing.startAt);
    if (swing.confirmed) avatar.rig?.play("success");
  }

  private onSnapshot(msg: Extract<ServerMsg, { t: "snapshot" }>): void {
    const room = this.room;
    if (!room || !this.isPlaying()) return;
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
      this.resumeSwing(r.avatar);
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
      this.deps.send({ v: 2, t: "move", p: [s.pos[0], s.pos[1], s.pos[2]], yaw: this.me.yaw, pitch: this.me.pitch, posture: s.posture, ...(force ? { resync: true } : {}) });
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
        { moveX: this.input.moveX, moveZ: this.input.moveZ, jump: this.input.jump, up: this.input.up, down: this.input.down },
        dt,
        disguised ? this.disguiseObstacles() : [],
      );
      if (mode === "walker" || mode === "ghost" || mode === "frozen") this.sendMove(now);
    }

    // Role actions
    if (!this.paused && this.isPlaying()) {
      if (edges.has("net") && role === "seeker" && this.room?.phase === "seeking" && now - this.lastSwingAt > 300 && serverNow >= (self?.swingReadyAt ?? 0)) {
        this.lastSwingAt = now;
        this.confirmed = false;
        this.deps.send({ v: 2, t: "swingStart", yaw: this.me.yaw });
      }
      if (edges.has("transform") && role === "hider") {
        if (disguised) this.deps.send({ v: 2, t: "undisguise" });
        else {
          const prop = nearestProp(this.map, this.me.state.pos);
          if (!prop) this.showHint(t("hint.nothingNear"));
          else if (carrying) this.showHint(t("hint.carrying"));
          else if (disguiseOverlaps(this.map, prop.kind, this.me.state.pos, this.me.yaw, [])) this.showHint(t("hint.noRoom"));
          else this.deps.send({ v: 2, t: "disguise" });
        }
      }
      if (edges.has("prank") && role === "ghost") {
        this.prankPending = true;
        this.deps.send({ v: 2, t: "prank" });
      }
    }
    this.contextHint = "";
    for (const p of this.deps.plugins ?? []) p.frame?.(dt, edges as Set<string>, itemSelect);

    // Local avatar and camera
    const pos = this.me.state.pos;
    if (this.myAvatar) {
      this.myAvatar.setPose(pos[0], pos[1], pos[2], this.me.yaw);
      const mine = this.map.props.find((p) => p.kind === this.myDisguise() && Math.hypot(p.pos[0] - pos[0], p.pos[2] - pos[2]) < 3.2);
      this.myAvatar.setDisguise(this.myDisguise(), this.me.yaw, true, this.myVariant ?? mine?.variant ?? "a");
      this.myAvatar.setCarrying(carrying);
      this.myAvatar.animate(dt, 0, now, this.me.state.posture === Posture.airborne);
      this.myAvatar.animateFlaw(serverNow);
    }

    if (this.photo) {
      // Dev-only fixed camera for style screenshots (window.__nooks; never set in production).
      this.camera.position.set(...this.photo.pos);
      this.camera.lookAt(...this.photo.target);
    } else if (role === "spectator") this.spectatorCamera();
    else if (mode === "none" && !this.isPlaying()) this.overviewCamera(now);
    else placeCamera(this.camera, role === "hider" ? "third" : role === "ghost" ? "free" : "first", pos, this.me.yaw, this.me.pitch, role === "seeker", this.map.boxes);

    const prankMs = role === "ghost" ? now - this.prankAt : -1;
    this.hands.root.visible = this.isPlaying() && (role === "seeker" || (prankMs >= 0 && prankMs < 600));
    if (this.hands.root.visible)
      this.hands.update(
        now,
        now - this.lastSwingAt,
        this.confirmed,
        edges.size > 0 || !!this.input.moveX || !!this.input.moveZ || this.input.jump || !!lookYaw || !!lookPitch,
        this.camera.aspect,
        prankMs,
      );
    this.celebration?.update(dt, { speed: 0, airborne: false });
    for (const [avatar, until] of this.retiring) {
      avatar.animate(dt);
      if (now >= until) {
        avatar.dispose();
        this.retiring.delete(avatar);
      }
    }
    // Remote avatars
    for (const r of this.remotes.values()) {
      const st = r.buf.sample(serverNow);
      if (!st) continue;
      const sp = r.last;
      r.avatar.setPose(st.x, st.y, st.z, st.yaw);
      const outline = (sp[10] & SNAP_FLAG.outline) !== 0;
      r.avatar.flaw = sp[12] ?? 0;
      r.avatar.setDisguise(sp[7] || null, sp[8], outline, sp[11] || "a", r.lastAt);
      r.avatar.animateFlaw(serverNow);
      r.avatar.setCarrying(!!sp[9]);
      r.avatar.animate(dt, r.avatar.root.position.distanceTo(this.camera.position), serverNow);
      const disguisedRemote = !!sp[7];
      r.avatar.setLabelVisible(!disguisedRemote || outline, role === "ghost");
      if (r.avatar.net && !r.avatar.rig) netSwingPose(r.avatar.net, r.avatar.swingStartAt === null ? -1 : serverNow - r.avatar.swingStartAt);
    }
    this.effects.update(now, dt);
    this.updateHud(now, serverNow);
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

    this.renderer.info.reset();
    if (this.fxaa) this.fxaa.draw();
    else this.renderer.render(this.parts.scene, this.camera);
  }

  /** Dev-only photo camera (screenshots for the art gate). */
  photo: { pos: Vec3; target: Vec3 } | null = null;
  /** Variant of the prop this player copied (from the snapshot of a disguised self, if any). */
  myVariant: string | null = null;

  /** Numbers for the stats overlay and the measurement scripts (window.__nooks.stats()). */
  stats(): Record<string, number | string> {
    const info = this.renderer.info;
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const q = QUALITY[this.quality];
    const mem = gpuMemory(this.parts.scene, {
      width: size.x,
      height: size.y,
      samples: q.aa === "msaa" ? 4 : 1,
      extraTargets: this.fxaa ? 2 : 0,
      shadowMapSize: this.renderer.shadowMap.enabled ? q.shadowMapSize : 0,
    });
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
    placeCamera(this.camera, "third", [p[0], p[1] + 0.6, p[2]], yaw + this.me.yaw, 0.35 + this.me.pitch * 0.3, false, this.map.boxes);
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
      const prop = nearestProp(this.map, this.me.state.pos);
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
    if (this.deps.settings().showStats && now - this.statsAt > 500) {
      this.statsAt = now;
      const st = this.stats();
      set(
        "stats",
        `${st.quality} · ${st.art} · ${st.drawCalls} calls · ${Math.round(Number(st.triangles) / 1000)}k tris · tex ${mb(Number(st.gpuTextures))} · geo ${mb(Number(st.gpuGeometry))} · rt ${mb(Number(st.gpuRenderTargets))} · shadow ${mb(Number(st.gpuShadow))}`,
      );
    } else if (!this.deps.settings().showStats) set("stats", "");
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
