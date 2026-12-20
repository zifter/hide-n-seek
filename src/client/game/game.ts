// The in-room 3D game: renderer, local player, remote avatars, role cameras, input, HUD and
// per-message effects. The RoomApp feeds it server messages and the current RoomView.
import * as THREE from "three";
import { BODY, NET, PALETTE, PRANK, Posture, type PropKind } from "../../shared/constants";
import { disguiseOverlaps, nearestProp, propAabb } from "../../shared/disguise";
import type { Box, GameMap, Vec3 } from "../../shared/map";
import { DEFAULT_LEVEL, isLevelId, LEVELS, mapFor } from "../../shared/level/levels";
import type { TierId } from "../../shared/level/types";
import { overviewShot } from "./overview";
import { artLoaded, loadArt } from "../art/assets";
import { dressLevel, type AvatarKit, type DressedParts } from "../art/dress";
import { Fxaa } from "../art/post";
import { AutoQuality, initialLevel, QUALITY, type QualityLevel } from "../art/quality";
import { gpuMemory, mb } from "../art/stats";
import { debugState, FrameProbe } from "../ui/debug";
import { Hud } from "../ui/hud/hud";
import { buildHudView } from "../ui/hud/view";
import { Moments } from "../ui/hud/moments";
import type { Cue } from "../ui/feedback";
import { catchCamera, continuousTail, deliveryCamera, poseAt, ReplayBuffer, type EntitySample, type ReplayFrame } from "./replay";
import { finalReplayMs } from "../ui/hud/moments";
import { reducedMotion } from "../ui/motion";
import { SNAP_FLAG, type ClientMsg, type RoomView, type ServerMsg, type SnapPlayer } from "../../shared/protocol";
import { hasMessage, t, tNotice, type MessageKey } from "../i18n";
import { KeyboardInput, prefersTouch } from "../input/keyboard";
import { consume, newInput, type InputState } from "../input/state";
import { TouchInput, type TouchRole } from "../input/touch";
import { moveKey, Uploader } from "../net/upload";
import type { Settings } from "../settings";
import { displayName, mapName, offersMapChoice } from "../ui/panels";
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
  private statsLine = "";
  private lastTick = 0;
  /** What this client drew in the last 2.5 s, for the catch replay (D17). */
  readonly replay = new ReplayBuffer();
  private playback: { tail: ReplayFrame[]; t0: number; from: number; to: number; cam: "catch" | "delivery"; cat: string; mouse: string; hole: [number, number, number] | null; end: () => void } | null = null;
  private lastDecisive: { kind: "catch" | "delivery"; at: number; ids: string[] } | null = null;
  private keepAvatars = false;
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
  /** Interface cost per frame, tagged by phase moment (redesign-game-ui D14; read via __nooksDebug). */
  readonly probe = new FrameProbe();
  private hudView: Hud;
  /** Phase moments: reveal, banners, catch line, caught, round end (redesign-game-ui D4). */
  readonly moments: Moments;
  /** Filled each frame by the cheese and item plugins for the desktop action bar (redesign-game-ui D5). */
  hudCheese: { carrying: boolean; inRange: boolean; progress: number } | undefined;
  hudItem: { kind: string; left: number } | null = null;
  /** Art load for the HUD notice: 0..1 while loading, "failed" after the retries, null when done. */
  artStatus: number | "failed" | null = null;
  private running = false;
  private hasPosition = false;
  /** The walker was carried by a belt at the last upload check (boarding flushes an upload). */
  private wasCarried = false;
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

  /**
   * The art may be fetched: the room's map is resolved for the round in play (add-map-choice D4).
   * Otherwise (the lobby, results) the level is dressed only from a pack already loaded, and drawn as
   * its collision boxes until then.
   */
  private artAllowed = false;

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
    this.artState = "none";
    this.dress();
  }

  /** Dresses the current level with its art pack, when the level has art and fetching it is allowed (or it is loaded). */
  private dress(): void {
    const levelId = this.levelId;
    const entry = levelId ? LEVELS[levelId] : undefined;
    // Gray-box levels keep the collision boxes as placeholders (no art pack for their rooms yet).
    if (!levelId || !entry?.dressed) return;
    if (!this.artAllowed && !artLoaded()) return;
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
    this.moments.destroy();
  }

  // ---- Catch replay (D17) ---------------------------------------------------------------------

  /** Plays `ms` of buffer at half speed from `frames`; false when there is no continuous data. */
  private startPlayback(frames: ReplayFrame[], ms: number, endT: number, kind: "catch" | "delivery", ids: string[], onEnd: () => void = () => {}): boolean {
    if (reducedMotion()) return false;
    const tail = continuousTail(frames, ms, endT);
    if (!tail) return false;
    const room = this.room;
    const seeker = room?.seekerId ?? "";
    let mouse = ids[0] ?? "";
    let hole: [number, number, number] | null = null;
    if (kind === "delivery") {
      const last = tail[tail.length - 1]!;
      const courier = [...tail].reverse().flatMap((f) => f.ents).find((e) => e.carrying);
      if (!courier) return false;
      mouse = courier.id;
      const c: [number, number, number] = [courier.x, courier.y, courier.z];
      hole = this.map.mouseHoles.reduce<[number, number, number] | null>((best, h) => (!best || Math.hypot(h.pos[0] - c[0], h.pos[2] - c[2]) < Math.hypot(best[0] - c[0], best[2] - c[2]) ? (h.pos as [number, number, number]) : best), null);
      if (!last.ents.some((e) => e.id === mouse) && !tail[0]!.ents.some((e) => e.id === mouse)) return false;
    } else if (!tail.some((f) => f.ents.some((e) => e.id === mouse))) return false;
    this.playback = { tail, t0: performance.now(), from: tail[0]!.t, to: tail[tail.length - 1]!.t, cam: kind, cat: seeker, mouse, hole, end: onEnd };
    return true;
  }

  stopPlayback(): void {
    const p = this.playback;
    this.playback = null;
    if (p) this.syncMyAvatar();
    p?.end();
  }

  get replaying(): boolean {
    return this.playback !== null;
  }

  private applyPlayback(now: number): void {
    const p = this.playback;
    if (!p) return;
    const t = p.from + (now - p.t0) * 0.5;
    if (t > p.to) return this.stopPlayback();
    for (const [id, r] of this.remotes) {
      const e = poseAt(p.tail, id, t);
      if (!e) continue;
      r.avatar.setPose(e.x, e.y, e.z, e.yaw);
      r.avatar.setDisguise((e.prop || null) as never, e.propYaw, false, e.variant, 0);
      r.avatar.setCarrying(e.carrying);
    }
    const mine = this.room ? poseAt(p.tail, this.room.self.id, t) : null;
    if (mine && this.myAvatar) {
      this.myAvatar.setKind("mouse");
      this.myAvatar.setVisible(true);
      this.myAvatar.setPose(mine.x, mine.y, mine.z, mine.yaw);
    }
    const pt = (id: string): [number, number, number] | null => {
      const e = poseAt(p.tail, id, t);
      if (e) return [e.x, e.y, e.z];
      if (id === this.room?.self.id) {
        const f = p.tail.find((x) => x.t >= t) ?? p.tail[p.tail.length - 1]!;
        return [f.cam.x, f.cam.y - 1, f.cam.z];
      }
      return null;
    };
    const mouse = pt(p.mouse);
    if (!mouse) return;
    const view = p.cam === "delivery" && p.hole ? deliveryCamera(mouse, p.hole) : catchCamera(pt(p.cat) ?? mouse, mouse, (now - p.t0) / 4000);
    this.camera.position.set(...view.pos);
    this.camera.lookAt(...view.target);
    this.hands.root.visible = false;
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
    this.artAllowed = room.phase === "hiding" || room.phase === "seeking";
    if ((room.level ?? DEFAULT_LEVEL) !== this.levelId || (room.tier ?? "S") !== this.levelTier) this.setLevel(room.level ?? null, room.tier);
    else if (this.artState === "none" && (this.artAllowed || artLoaded())) this.dress();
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
    if ((prevPhase === "lobby" || prevPhase === "results") && room.phase === "hiding" && (role === "seeker" || role === "hider")) this.moments.reveal(role, this.touchMode, offersMapChoice(room) ? mapName(room.level) : undefined);
    // A direct arrival into a running round (a solo welcome already in hiding, a late spectator, a
    // reconnect) has no intro: the map is named in the feed (pause keeps it too; review of PR #23).
    else if (prevPhase === undefined && (room.phase === "hiding" || room.phase === "seeking") && offersMapChoice(room)) this.addNotice(t("reveal.map", { map: mapName(room.level) }));
    if (prevPhase === "hiding" && room.phase === "seeking") {
      if (role === "hider") this.moments.banner("moment.catAwake", "cyan");
      else if (role === "seeker") this.moments.banner("moment.seek", "magenta", true);
      this.deps.cue?.("go");
    }
    this.touch.setVisible(this.touchMode && this.isPlaying());
    if (role !== prevRole || room.phase !== prevPhase) {
      this.uploader.force();
      if (!newRound && role === "ghost" && prevRole === "hider") this.addNotice(t("notice.caughtYou"));
    }
    // Replay buffer: one seat and round; cleared when the role ends (D17).
    if (this.isPlaying() && role !== "spectator" && role !== "none") this.replay.begin(room.self.id, room.roundId);
    // Final moment (D4.16): freeze the buffer before avatars go, and play the deciding catch or
    // delivery under the round-end banner when this client has the data (never for spectators).
    if ((prevPhase === "hiding" || prevPhase === "seeking") && room.phase === "results") {
      const frames = this.replay.freeze();
      const d = this.lastDecisive;
      const freezeLeft = this.moments.tag === "caught" ? 300 : 0;
      const { replayMs } = finalReplayMs(freezeLeft);
      if (d && performance.now() - d.at < 1500 && prevRole !== "spectator" && prevRole !== "none") {
        this.stopPlayback();
        this.keepAvatars = this.startPlayback(frames, replayMs, d.at, d.kind, d.ids, () => {
          this.keepAvatars = false;
          this.disposeRemotesIfIdle();
        });
      }
      this.lastDecisive = null;
    }
    if (!this.isPlaying()) {
      if (role === "none") this.replay.clear();
      this.disposeRemotesIfIdle();
    }
    if (!this.isPlaying()) this.hasPosition = false;
    this.syncMyAvatar();
    for (const p of this.deps.plugins ?? []) p.room?.(room);
  }

  private disposeRemotesIfIdle(): void {
    if (this.isPlaying() || this.keepAvatars) return;
    for (const r of this.remotes.values()) r.avatar.dispose();
    this.remotes.clear();
    this.hasPosition = false;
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
        // The server carried this walker on a belt while it was silent: answer at once, so the
        // server stops ignoring uploads that were already on their way (add-halt-s-tier D6).
        if (msg.reason === "belt") this.sendMove(performance.now(), true, msg.ack);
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
        const names = msg.ids.map((id, i) => displayName(this.room?.players.find((p) => p.id === id), msg.names[i]));
        const me = this.room?.self.id ?? "";
        this.lastDecisive = { kind: "catch", at: performance.now(), ids: msg.ids };
        if (msg.ids.includes(me)) {
          const frames = this.replay.snapshot();
          const at = performance.now();
          const tl = this.moments.caught(() => {
            this.stopPlayback();
            this.resetInput();
          }, !reducedMotion() && continuousTail(frames, 600, at) !== null);
          if (tl.replay) window.setTimeout(() => this.startPlayback(frames, 600, at, "catch", [me]), 300);
          this.deps.cue?.("caught");
        } else if (this.role === "seeker" || this.role === "hider" || this.role === "ghost") {
          this.moments.catchLine(names, !!msg.carrier, msg.remaining, this.role === "seeker");
          this.deps.cue?.("catch");
        }
        if (!msg.ids.includes(me)) this.addNotice(tNotice("caught", { names: names.join(", "), n: msg.remaining }));
        break;
      }
      case "poof":
        this.effects.poof(msg.pos);
        break;
      case "notice": {
        if (msg.code === "delivered" || msg.code === "deliveredAnon") {
          this.deps.cue?.("delivered");
          this.lastDecisive = { kind: "delivery", at: performance.now(), ids: [] };
        }
        if (msg.code === "pickup") this.deps.cue?.("cheese");
        const why = `map.reason.${String(msg.params?.reason ?? "")}`;
        const text =
          msg.code === "map_fallback"
            ? t("notice.map_fallback", { map: mapName(String(msg.params?.level ?? "")), why: hasMessage(why) ? t(why) : t("map.reason.unknown") })
            : tNotice(msg.code, msg.params);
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
    // Map choice (add-map-choice D2, D5): why a choice or a start was refused.
    const reason = typeof params?.reason === "string" ? params.reason : "";
    if (code === "level_refused" && hasMessage(`map.reason.${reason}`)) return this.showHint(t(`map.reason.${reason}` as MessageKey), 3500);
    if (code === "no_map" && hasMessage(`map.none.${reason}`)) return this.showHint(t(`map.none.${reason}` as MessageKey), 4500);
    if (code === "client_update") return this.showHint(t("map.update"), 6000);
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

  private sendMove(now: number, force = false, ack?: number): void {
    const s = this.me.state;
    const key = moveKey(s.pos, this.me.yaw, this.me.pitch, s.posture);
    if (force) this.uploader.force();
    // Boarding a belt: upload this position now, so the server sees the walker on the belt before
    // a jump can carry it on unseen (add-halt-s-tier D6, review of PR #24).
    const carried = !!s.carry;
    if (carried && !this.wasCarried) this.uploader.force();
    this.wasCarried = carried;
    if (!this.hasPosition && !force) return;
    if (this.uploader.shouldSend(now, key)) {
      this.deps.send({ v: 2, t: "move", p: [s.pos[0], s.pos[1], s.pos[2]], yaw: this.me.yaw, pitch: this.me.pitch, posture: s.posture, ...(force ? { resync: true } : {}), ...(ack !== undefined ? { ack } : {}) });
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

    // The cutaway only for the lobby and results backdrop, never under the round's final playback
    // (its clipping would hide an upper-floor replay).
    const overview = !this.photo && !this.playback && role !== "spectator" && mode === "none" && !this.isPlaying();
    if (!overview) this.endOverview();
    if (this.photo) {
      // Dev-only fixed camera for style screenshots (window.__nooks; never set in production).
      this.camera.position.set(...this.photo.pos);
      this.camera.lookAt(...this.photo.target);
    } else if (role === "spectator") this.spectatorCamera();
    else if (overview) this.overviewCamera(now);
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
    const ents: EntitySample[] = [];
    for (const [id, r] of this.remotes) {
      const st = r.buf.sample(serverNow);
      if (!st) continue;
      const sp = r.last;
      r.avatar.setPose(st.x, st.y, st.z, st.yaw);
      ents.push({ id, x: st.x, y: st.y, z: st.z, yaw: st.yaw, posture: 0 as Posture, prop: sp[7] || "", propYaw: sp[8], variant: sp[11] || "a", carrying: !!sp[9], srcA: st.srcA, srcB: st.srcB, held: st.held || st.stale });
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
    const room = this.room;
    if (this.isPlaying() && room) {
      if (this.myAvatar) ents.push({ id: room.self.id, x: pos[0], y: pos[1], z: pos[2], yaw: this.me.yaw, posture: this.me.state.posture, prop: this.myDisguise() ?? "", propYaw: this.me.yaw, variant: this.myVariant ?? "a", carrying, srcA: serverNow - 50, srcB: serverNow, held: false });
      this.replay.record({ t: now, role, phase: room.phase, cam: { x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z, yaw: this.me.yaw, pitch: this.me.pitch }, ents, events: now - this.lastSwingAt < 60 ? ["swing"] : [] });
    }
    this.applyPlayback(now);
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

  /** The shot's clipping plane (keeps geometry below the shown floor's ceiling) and the scene fog it set aside. */
  private overviewClip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  private overviewFog: { scene: THREE.Scene; fog: THREE.Fog | THREE.FogExp2 | null } | null = null;

  /** Lobby and results: the dollhouse cutaway of the room's level (default-grandma-house D5). */
  private overviewCamera(now: number): void {
    const def = this.levelId ? LEVELS[this.levelId]?.def : undefined;
    if (!def) {
      const { min, max } = this.map.bounds;
      const a = now / 20000;
      const cx = (min[0] + max[0]) / 2;
      const cz = (min[2] + max[2]) / 2;
      this.camera.position.set(cx + Math.cos(a) * 18, 14, cz + Math.sin(a) * 18);
      this.camera.lookAt(cx, 0, cz);
      return;
    }
    const shot = overviewShot(def, (this.levelTier as TierId) ?? "S", now, this.camera.fov, this.camera.aspect);
    this.camera.position.set(...shot.pos);
    this.camera.lookAt(...shot.target);
    // The shot is 10-20 m out: the room fog would grey it out, so it is set aside while it runs
    // (a new scene, after a re-dress, sets its own aside; the clipping is set after that).
    const scene = this.parts.scene;
    if (this.overviewFog?.scene !== scene) {
      this.endOverview();
      this.overviewFog = { scene, fog: scene.fog };
      scene.fog = null;
    }
    this.overviewClip.constant = shot.cutY;
    this.renderer.clippingPlanes = [this.overviewClip];
  }

  /** Leaves the establishing view: no clipping, the room fog back. */
  private endOverview(): void {
    this.renderer.clippingPlanes = [];
    if (this.overviewFog) {
      this.overviewFog.scene.fog = this.overviewFog.fog;
      this.overviewFog = null;
    }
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
