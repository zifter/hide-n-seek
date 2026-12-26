// One room on the client (rebuild-on-babylon 5.3, 5.4; spec realtime-sync): the socket, the local
// player predicted with the shared `step()`, remote players interpolated from snapshots, the HUD and
// moments in a round, and the lobby and results screens between rounds. Caught mice fly as ghosts.
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { BODY, BOTS, CAGE, CHEESE, ECONOMY, MOVE, NET, NET_GUN, PALETTE, ROUND } from "../../shared/constants";
import { disguisedCollision, nearestSource, propBox, turnToward, type PropBody } from "../../shared/disguise";
import type { Collision, Vec3 } from "../../shared/geom";
import type { HidingStory } from "../../shared/hiding";
import type { Light, LightsEvent, LightsView } from "../../shared/lights";
import { lineOfSight } from "../../shared/los";
import { cameraBoxes, mapWithCage, type CageEvent, type CageView } from "../../shared/cage";
import { cageOn } from "../../shared/cage-switch";
import { rulesOf } from "../../shared/room-rules";
import { MAPS } from "../../shared/maps/active";
import type { MapDef } from "../../shared/maps/types";
import { bodyBlocked, ghostStart } from "../../shared/physics";
import { finaleMs, inFinale } from "../../shared/finale";
import { netGunOn } from "../../shared/net-gun-switch";
import { netWay, type FlyingNet } from "../../shared/net-gun";
import { pranksOn } from "../../shared/pranks-switch";
import type { PrankedObject } from "../../shared/pranks";
import type { BuyError, Purse } from "../../shared/economy";
import type { CheeseEvent, ClientMsg, JoinError, MaskError, MaskState, PlayerView, Role, RoomView, ServerMsg, SwingAim } from "../../shared/protocol";
import { emptyInput, LOCK_KEPT_MS, type InputSource, type MouseLook } from "../input/input";
import type { TouchInput } from "../input/touch";
import { ServerClock } from "../net/clock";
import { RoomSocket, type ConnState, type JoinInfo } from "../net/socket";
import { createAvatar, hexColor, type Avatar } from "../scene/avatar";
import { CATCH_CLIP_MS } from "../scene/characters";
import { CameraRig, CAT_EYE, placeCamera } from "../scene/camera";
import { DisguiseView } from "../scene/disguise";
import { holeTop } from "../scene/holes";
import { createEffects, type Effects } from "../scene/effects";
import { createFirstPersonNet, type FirstPersonNet } from "../scene/fp-net";
import type { Stage } from "../scene/stage";
import type { World } from "../scene/world";
import { h } from "../ui/dom";
import { reducedMotion } from "../ui/motion";
import type { Cue, CueAt } from "../ui/feedback";
import { Hud } from "../ui/hud/hud";
import { TurnPhone, upright } from "../ui/turn-phone";
import { AroundMarks } from "../ui/hud/around";
import { Marks, type Mark } from "../ui/hud/marks";
import { Moments } from "../ui/hud/moments";
import { clock, echoGauge, hudView, maskGauge, prankGauge, type AimHud, type HandsHud, type MaskHud } from "../ui/hud/view";
import { t, tNotice } from "../ui/i18n";
import type { Without } from "../ui/controls";
import { displayName, renderConn } from "../ui/panels";
import { lacks, saveRoomChoice } from "../ui/room-settings";
import { FinaleMusic } from "../ui/finale-music";
import { RoomTone, type Speaker } from "../ui/room-tone";
import { renderLobby } from "../ui/screens/lobby";
import { firstReveal, helped, startRound } from "../ui/newcomer";
import { renderPause, type PauseView } from "../ui/screens/pause";
import type { HidingView } from "../ui/screens/hiding";
import { outcomeText, renderResults, type ResultsTab } from "../ui/screens/results";
import { ITEM_ICON, keepFocus, shopPanel } from "../ui/shop";
import { RoundItems, SNAPPED_MS } from "./round-items";
import type { ItemEvent } from "../../shared/items";
import { levelsAt } from "./background";
import { CATCH_MOMENT, CATCH_MOMENT_MS, replayView, shotAt, ShotRecorder, type Shot } from "./catch-moment";
import type { CheesePiece } from "../scene/cheese";
import { BotCount } from "./bot-count";
import { CageSide } from "./cage";
import { CheeseHands } from "./cheese";
import { EchoSide } from "./echo";
import { turnedUntil } from "../../shared/infection";
import { HolesAhead, type HoleAhead } from "./holes";
import { landing } from "./hoop";
import { INTERP_DELAY_MS, swingOffset, Track } from "./interp";
import { LampHands } from "./lamps";
import { PrankHands } from "./pranks";
import { LocalPlayer, type LocalRole } from "./local-player";
import { RoundSounds } from "./sounds";
import { Turner } from "./turner";

export interface SessionContext {
  stage: Stage;
  world: World;
  /** Loads a map in the background, in the light of its round; resolves when a round on it can begin, false if this version has no such map. */
  loadMap(id: string, light: Light): Promise<boolean>;
  /** Draws that map from now on; false if this version has no such map. */
  showMap(id: string, light: Light): boolean;
  /** The overlay root for this session's screens. */
  root: HTMLElement;
  input: InputSource;
  /** How the desktop mouse turns the view now, for the controls hint. */
  mouseLook(): MouseLook;
  /** Asks the browser for the pointer (Resume); `byItself`: without a press, so a refusal does not mean that a press gets none. */
  lockMouse(byItself?: boolean): void;
  /** Plays a sound or a vibration (ui/feedback.ts). */
  cue(name: Cue, at?: CueAt): void;
  /** Cuts the world's sounds that are still playing (leaving the room). */
  hush(): void;
  /** Where sound that goes on is played (ui/feedback.ts). */
  speaker(): Speaker | null;
  botsAvailable: boolean;
  touch: boolean;
  /** The touch layer on phones and tablets (it is also part of `input`). */
  touchControls?: TouchInput | null;
  /** Leaves the room (back to the title). */
  leave(): void;
  /** The server refused the join: reopen the form with the reason. */
  joinFailed(code: JoinError, taken?: number[]): void;
  /** Solo rooms: open the solo panel in "change settings" mode. */
  changeSolo?(room: RoomView, send: (m: ClientMsg) => void, closed: () => void): void;
  /** Closes overlays that only make sense on the results screen. */
  closeResultsOverlays(): void;
  /** Whether a menu overlay (settings, solo change) is on top. */
  overlayOpen(): boolean;
  /** Opens the settings sheet. */
  openSettings(): void;
}

interface Remote {
  avatar: Avatar;
  /** Its disguise (mice). */
  disguise: DisguiseView | null;
  track: Track;
  kind: "mouse" | "cat";
  label: HTMLElement | null;
  /** The server start time of a swing that shows from the next frame on. */
  pendingSwing: number | null;
}

const FEED_MS = 4000;
/** The screen is not drawn again under a press, for this long at most, and for this long after it, ms. */
const PRESS_MS = 1000;
const CLICK_MS = 60;
const RELEASE = ["pointerup", "pointercancel"] as const;
/** How much of a disguised friend's own body shows around the object. */
const OUTLINE = 0.22;
/** How often the background of the rooms is adjusted, ms. */
const TONE_MS = 100;
/** The finale is announced up to this long after it has begun, ms. */
const FINALE_NEWS_MS = 2000;
/** How long a refused disguise says why, ms. */
const MASK_ERROR_MS = 1600;
/** The nod of a ghost that pranked: how long, ms, and how far down, rad. */
const NOD = { ms: 320, rad: 0.06 } as const;
/** How often the object nearby is looked up for the prompt, ms. */
const MASK_LOOK_MS = 150;
/** Set once this device has used the disguise: the prompt then gets short. */
const MASK_USED_KEY = "nooks:mask-used";
/** What a player has done or seen once on this device needs no hint any more. */
const FIRST_KEYS = { cage: "nooks:cage-opened", cageCat: "nooks:cage-heard", gun: "nooks:gun-used", swap: "nooks:item-chosen" } as const;
/** How long the first hint about a second item stands, ms. */
const SWAP_HINT_MS = 8000;
/** The empty gun leaves my paw this long after its last shot; another cat shows its own for this long after each, ms. */
const GUN_AWAY_MS = 450;
const GUN_SHOWN_MS = 1500;
/** Another cat has to be this much nearer before its lantern is the one that shines, m. */
const LANTERN_KEPT = 1.5;
/** A tap opens the results only this long after the round's end: a last swing or jump does not. */
const SKIP_AFTER_MS = 400;
/** How far to the right of a mouse in the cage its camera looks from, m. */
const CAGED_SIDE = 0.35;
/** How often a mouse freed from the cage blinks, softly: well under three times a second. */
const BLINK_HZ = 2;
/** A mouse that turns is as large as a cat after this long, ms. */
const GROW_MS = 400;
/** To the eyes of a cat another one is gone this near and all there from the second on, and has its name from the third on, m. */
const CAT_NEAR = { gone: 0.45, full: 0.8, named: 1.3 } as const;

export class GameSession {
  readonly socket: RoomSocket;
  readonly clock = new ServerClock();
  room: RoomView | null = null;
  me = "";
  private local: LocalPlayer | null = null;
  /** The authoritative start pose of this round arrived: prediction and uploads may run. */
  private poseKnown = false;
  private pendingPose: { pos: Vec3; yaw?: number } | null = null;
  private myAvatar: Avatar | null = null;
  private myDisguise: DisguiseView | null = null;
  /** My disguise and charges, from the server (a mouse in play). */
  private mask: MaskState | null = null;
  /** My coins; null in a room without them. */
  private purse: Purse | null = null;
  private shopError: BuyError | null = null;
  private resultsTab: ResultsTab = "board";
  /** Who hid where in the last round. */
  private story: HidingStory | null = null;
  /** A change asked for and not answered yet, by server time; the object it should give. */
  /** The angle of the object I look like. */
  private readonly turner = new Turner();
  private maskAsked: { at: number; slot: string | null } | null = null;
  private maskNext: { at: number; next: MaskHud["next"] } | null = null;
  private maskError: { code: MaskError; until: number } | null = null;
  private maskUsed = remembered(MASK_USED_KEY);
  private first = { cage: !remembered(FIRST_KEYS.cage), cageCat: !remembered(FIRST_KEYS.cageCat), gun: !remembered(FIRST_KEYS.gun), swap: !remembered(FIRST_KEYS.swap) };
  /** Until when the first hint about a second item stands, performance ms; 0 before it began. */
  private swapHintUntil = 0;
  private readonly rig = new CameraRig();
  private readonly hands: CheeseHands;
  private readonly lamps: LampHands;
  private readonly pranks: PrankHands;
  private readonly echo: EchoSide;
  private readonly ahead = new HolesAhead();
  private readonly cage: CageSide;
  /** The cage stands in the house of this round: not in Infection. */
  private caged = cageOn();
  /** When my last prank worked, for the ghost's nod. */
  private prankedAt = -Infinity;
  /** The line about the cords was said in this evening round. */
  private eveningTold = false;
  private finaleTold = false;
  /** Infection: that one mouse is left was said. */
  private lastTold = false;
  /** What a ghost can do was said in this round. */
  private ghostTold = false;
  private takeFailedUntil = 0;
  /** Mousetraps and poppers, and what the cat has of them. */
  private readonly items = new RoundItems();
  private readonly marks: Marks;
  private readonly around: AroundMarks;
  private readonly turnPhone: TurnPhone;
  /** The map the server was told of last ("" took it back); null on a new connection. */
  private toldReady: string | null = null;
  /** Since when a start waits, performance ms. */
  private startingAt = 0;
  private fpNet: FirstPersonNet | null = null;
  /** When the hoop of my swing is down, server ms; null when none is on its way. */
  private swingDown: number | null = null;
  private remotes = new Map<string, Remote>();
  private readonly sounds: RoundSounds;
  private readonly tone: RoomTone;
  private readonly music: FinaleMusic;
  private toneAt = 0;
  /** Whose lantern lights the dark for my eyes. */
  private lantern: string | null = null;
  private readonly effects: Effects;
  private hud = new Hud();
  private moments = new Moments();
  private labels = h("div", { class: "name-labels", "aria-hidden": "true" });
  private screen = h("div", { class: "panel-layer" });
  private conn = h("div", { class: "conn", hidden: true });
  /** The cat's shop while the mice hide, and what keeps clicks beside it from the game view. */
  private hidingShop = h("div", { class: "hiding-shop", hidden: true });
  /** The pointer was let go for the hiding shop. */
  private pointerForShop = false;
  private hidingBlock = h("div", { class: "hiding-block", hidden: true });
  private pauseRoot = h("div", { class: "pause-layer", hidden: true });
  private pause: PauseView | null = null;
  /** One of the first rounds on this device: more help on the screen. */
  private newcomer = false;
  private stopResults: (() => void) | null = null;
  private feed: { text: string; until: number }[] = [];
  private lastSent = { at: 0, pos: [0, 0, 0] as Vec3, yaw: 0, turn: 0 };
  private forceUpload = false;
  private nextSwingAt = 0;
  /** When the other cat last swung its net, server ms. */
  private catSwungAt = -Infinity;
  private copied = false;
  /** The host's number of bots on its way to the room. */
  private readonly botCount = new BotCount((m) => (m.t === "settings" ? this.socket.send(m) : this.pass(m)), () => !!this.room && !this.inRound(), () => ((this.botsBack = true), this.renderScreen()));
  /** The room did not take the number of bots: said beside the start until the host presses something. */
  private botsBack = false;
  /** Since when a finger or a mouse button is down on the lobby or the results, and whether they are drawn again after it. */
  private pressedAt = -Infinity;
  private drawLater = false;
  /** The rules in the lobby's settings are open. */
  private rulesOpen = false;
  /** I have changed something as the host: what the room has now is remembered for my next one. */
  private chose = false;
  /** The solo sheet with the settings lies over the results. */
  private changing = false;
  /** What I last told the server about reading something on the results. */
  private readingTold = false;
  /** My last change of the settings, if it chose the mode. */
  private modeAsked: ClientMsg | null = null;
  private modeTimer = 0;
  /** The host has pressed Start while the mode waits for its second try. */
  private startAfterMode = false;
  private lastPhase = "";
  private lastRole: Role = "none";
  private lastRound = 0;
  /** The next round's map as last asked for, and whether it is here. */
  private map: { id: string; light: Light; loaded: boolean } = { id: "", light: "day", loaded: false };
  private wasBlocked = false;
  /** What this seat drew lately, for the replay of its own catch. */
  private readonly shots = new ShotRecorder();
  /** The caught player's moment while it plays: the freeze and the replay before the ghost view. */
  private moment: { at: number; by: string; shots: Shot[]; view: { eye: Vec3; yaw: number; pitch: number } | null; swung: boolean; landed: boolean } | null = null;
  /** My own catch ended the round. */
  private lastCatch = false;
  /** The results wait this long behind the round-end line. */
  private resultsTimer = 0;
  /** Over a replay that line waits for the end of the freeze. */
  private lineTimer = 0;
  private roundEndAt = 0;
  /** A tap goes on: from the replay to the ghost view, from the round-end line to the results. */
  private onSkip = (e: Event) => {
    if (e instanceof KeyboardEvent && (e.repeat || (e.code !== "Space" && e.code !== "Enter"))) return;
    const now = performance.now();
    if (this.resultsTimer) {
      if (now - this.roundEndAt > SKIP_AFTER_MS) this.openResults();
    } else if (this.moment && now - this.moment.at > CATCH_MOMENT.freeze) this.endMoment();
  };
  private obs: unknown;
  private onKey = (e: KeyboardEvent) => {
    // Only the top layer takes Escape: an open settings sheet closes itself. An Escape that the
    // browser also used to release pointer lock has already opened the pause sheet.
    if (e.code !== "Escape" || !this.inRound() || this.ctx.overlayOpen()) return;
    if (performance.now() - this.pausedByUnlockAt < 400) return;
    if (this.pauseRoot.hidden) this.togglePause();
    else this.resume(true);
  };
  private pausedByUnlockAt = -Infinity;
  private lockedAt = -Infinity;
  /** The game view holds the pointer: the browser also reports a change when a request came to nothing. */
  private locked = false;
  /**
   * While the game view holds the pointer, the browser itself takes Esc to release it and the page
   * may not see the key: losing the lock in a round opens the pause sheet (spec player-controls).
   */
  private onLockChange = () => {
    if (document.pointerLockElement) {
      this.locked = true;
      this.lockedAt = performance.now();
      // The answer came late: something that needs the pointer has opened since.
      if (!this.inRound() || !this.pauseRoot.hidden || !this.hidingShop.hidden || this.ctx.overlayOpen()) this.releasePointer();
      return;
    }
    if (!this.locked) return;
    this.locked = false;
    // A lock the browser takes back at once (an embedded or unfocused view) is not the player's Esc.
    if (performance.now() - this.lockedAt < LOCK_KEPT_MS) return;
    // Let go for the cat's shop, which came a moment after the round.
    if (!this.hidingShop.hidden) return;
    if (!this.inRound() || !this.pauseRoot.hidden || this.ctx.overlayOpen() || this.ctx.touch) return;
    this.pausedByUnlockAt = performance.now();
    this.togglePause();
  };

  constructor(
    private readonly ctx: SessionContext,
    readonly code: string,
    join: JoinInfo,
  ) {
    this.sounds = new RoundSounds((name, at) => ctx.cue(name, at), this.arena.boxes);
    this.tone = new RoomTone(() => ctx.speaker());
    this.music = new FinaleMusic(() => ctx.speaker());
    document.addEventListener("visibilitychange", this.onHidden);
    this.effects = createEffects(ctx.stage.scene);
    this.hands = new CheeseHands(() => this.arena.boxes, (m) => this.send(m));
    this.lamps = new LampHands(() => this.arena, (m) => this.send(m));
    this.pranks = new PrankHands(() => this.arena, (m) => this.send(m));
    this.echo = new EchoSide((m) => this.send(m));
    this.cage = new CageSide(() => this.arena, (m) => this.send(m));
    this.marks = new Marks(this.labels);
    this.around = new AroundMarks(ctx.root);
    this.turnPhone = new TurnPhone(() => ctx.touchControls?.goFullscreen());
    ctx.root.append(this.screen, this.labels, this.hud.el, this.moments.el, this.turnPhone.full, this.turnPhone.strip, this.hidingBlock, this.hidingShop, this.conn, this.pauseRoot);
    this.socket = new RoomSocket(code, join, (m) => this.onMessage(m), (s) => this.onConn(s));
    this.obs = ctx.stage.scene.onBeforeRenderObservable.add(() => this.frame());
    this.screen.addEventListener("pointerdown", this.onPress);
    for (const type of RELEASE) window.addEventListener(type, this.onRelease);
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keydown", this.onSkip);
    window.addEventListener("pointerdown", this.onSkip);
    document.addEventListener("pointerlockchange", this.onLockChange);
    if (ctx.touchControls) ctx.touchControls.onPause = () => this.inRound() && this.togglePause();
  }

  dispose(): void {
    this.socket.close();
    this.ctx.stage.scene.onBeforeRenderObservable.remove(this.obs as never);
    this.botCount.forget();
    this.pressedAt = -Infinity;
    for (const type of RELEASE) window.removeEventListener(type, this.onRelease);
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keydown", this.onSkip);
    window.removeEventListener("pointerdown", this.onSkip);
    window.clearTimeout(this.resultsTimer);
    window.clearTimeout(this.lineTimer);
    window.clearTimeout(this.modeTimer);
    document.removeEventListener("pointerlockchange", this.onLockChange);
    this.releasePointer();
    this.pause?.close();
    if (this.ctx.touchControls) this.ctx.touchControls.onPause = null;
    this.stopResults?.();
    this.moments.dispose();
    this.clearWorld();
    this.effects.dispose();
    document.removeEventListener("visibilitychange", this.onHidden);
    this.tone.stop();
    this.music.stop();
    this.ctx.hush();
    this.ctx.input.reset();
    this.ctx.touchControls?.setRole("none", false);
    for (const el of [this.screen, this.labels, this.hud.el, this.moments.el, this.turnPhone.full, this.turnPhone.strip, this.hidingBlock, this.hidingShop, this.conn, this.pauseRoot]) el.remove();
  }

  /** Browser Back inside a room: in a round, the pause sheet with the leave confirmation. */
  askLeave(): void {
    if (!this.inRound()) return this.ctx.leave();
    if (this.pauseRoot.hidden) this.togglePause();
    (this.pauseRoot.querySelector(".pause .leave") as HTMLButtonElement | null)?.click();
  }

  private send(m: ClientMsg): void {
    if (m.t === "settings" || m.t === "start" || m.t === "next") this.botsBack = false;
    // The number of bots goes its own way (bot-count.ts), and a round begins with them.
    if (m.t === "settings" && m.bots !== undefined) {
      this.botCount.ask(m.bots);
      return this.renderScreen();
    }
    if ((m.t === "start" || m.t === "next") && this.botCount.hold(m)) return this.renderScreen();
    if (m.t === "soloNext") this.botCount.forget();
    this.pass(m);
  }

  private pass(m: ClientMsg): void {
    if (m.t === "settings") this.chose = true;
    if (m.t === "settings") this.modeAsked = m.mode ? m : null;
    // The round begins in the mode that was chosen: it waits with it for the second try.
    if (m.t === "start" && this.modeTimer) return void (this.startAfterMode = true);
    // Another choice: the one before is not asked for any more.
    if (m.t === "settings" && m.mode && this.modeTimer) return this.sendMode(m);
    this.socket.send(m);
  }

  private sendMode(m: ClientMsg): void {
    window.clearTimeout(this.modeTimer);
    const start = this.startAfterMode;
    this.modeTimer = 0;
    this.startAfterMode = false;
    if (!this.room || this.inRound()) return;
    this.socket.send(m);
    if (start) this.socket.send({ t: "start" });
  }

  /** The room takes only so many changes of its settings in a row: a mode it refused for that is asked for once more, with the rules that came with it. */
  private askModeAgain(): boolean {
    const asked = this.modeAsked;
    this.modeAsked = null;
    if (!asked) return false;
    window.clearTimeout(this.modeTimer);
    this.modeTimer = window.setTimeout(() => this.sendMode(asked), BOTS.settingsIntervalMs);
    return true;
  }

  /** What the round does not have by the rules of the room. */
  private without(): Without {
    return lacks(rulesOf(this.room?.settings.rules), this.room?.mode === "infection");
  }

  /** Alone with bots the next round waits while something but the scores is open; going from one to the other keeps it waiting. */
  private tellReading(): void {
    const reading = this.resultsTab !== "board" || this.changing;
    if (reading === this.readingTold || this.room?.phase !== "results") return;
    this.readingTold = reading;
    this.send({ t: "shop", open: reading });
  }

  private inRound(): boolean {
    return this.room?.phase === "hiding" || this.room?.phase === "seeking";
  }

  /** The map on screen as the round has it: with the cage, once that is switched on. */
  private get arena(): MapDef {
    return mapWithCage(this.ctx.world.map, this.caged);
  }

  /** How many mice are in the cage. */
  private inside(): number {
    return this.room?.players.filter((p) => p.role === "caged").length ?? 0;
  }

  private myView(): PlayerView | undefined {
    return this.room?.players.find((p) => p.id === this.me);
  }

  private myRole(): Role {
    return this.myView()?.role ?? "none";
  }

  /** I am the cat with the echo and the items: in Infection the mice that have turned have only the net. */
  private firstCat(): boolean {
    const p = this.myView();
    return p?.role === "seeker" && !p.turned;
  }

  /** Infection: until when I can neither run nor swing, server ms; null when I am not a mouse that has turned. */
  private turnedUntil(): number | null {
    const at = this.myView()?.turned;
    return at ? turnedUntil(at) : null;
  }

  /** The game view is played with the mouse now: a round is on for me and nothing lies over it. */
  get wantsMouse(): boolean {
    const role = this.myRole();
    if (!this.inRound() || role === "none" || role === "spectator") return false;
    // In the dark the cat needs the pointer for its shop.
    if (role === "seeker" && this.room?.phase === "hiding") return false;
    return !this.ctx.touch && this.pauseRoot.hidden && !this.ctx.overlayOpen() && (this.socket.state === "open" || this.socket.state === "reconnecting");
  }

  /**
   * The mouse goes back to looking around by itself, if the browser is likely to allow that without a
   * press. Else the hint asks for one, and any key of the game brings it too.
   */
  private takePointer(): void {
    if (!this.wantsMouse || document.pointerLockElement) return;
    if (this.lockedAt > -Infinity || navigator.userActivation?.isActive) this.ctx.lockMouse(true);
  }

  private releasePointer(): void {
    if (typeof document !== "undefined" && document.pointerLockElement) document.exitPointerLock();
  }

  // ---- Messages ------------------------------------------------------------------------------

  private onMessage(m: ServerMsg): void {
    switch (m.t) {
      case "welcome": {
        this.me = m.you;
        this.hands.forget();
        this.cage.forget();
        this.shots.clear();
        this.clock.sample(m.now);
        // A solo start sends the start position and the mask before the welcome: entering the round must
        // not drop them.
        const start = this.pendingPose;
        const mask = this.mask;
        // A seat that comes back is where the server says, not in the replay it left.
        this.lastCatch = false;
        if (this.moment) {
          this.clearWorld();
          // Still the same round for `applyRoom`, which does not enter it again: its light stays.
          if (phaseInRound(m.room) && m.room.round === this.lastRound) this.ctx.world.evening.round(this.arena, m.room.light);
        }
        // What is pranked now follows, if anything is.
        this.pranks.reset();
        this.ctx.world.pranks.set([]);
        this.applyRoom(m.room);
        // The server does not know what this connection has, also after a short drop.
        this.toldReady = null;
        this.tellReady();
        this.readingTold = false;
        this.tellReading();
        if (start && !this.poseKnown) {
          this.pendingPose = start;
          this.mask = mask;
          this.applyPose();
        }
        for (const s of m.states) this.remote(s.id)?.track.reset(m.now, s.pos, s.yaw, s.prop ?? null);
        return;
      }
      case "room":
        // Before the welcome this client does not know which player it is: the welcome brings the room.
        if (!this.me) return;
        this.clock.sample(m.now);
        this.applyRoom(m.room);
        return;
      case "snap": {
        this.clock.sample(m.now);
        for (const s of m.states) this.remote(s.id)?.track.push(m.now, s.pos, s.yaw, s.air, s.prop ?? null);
        for (const [id, r] of this.remotes) if (!m.states.some((s) => s.id === id)) r.track.lost();
        return;
      }
      case "swing": {
        // Played from the next frame on (below).
        const r = this.remotes.get(m.id);
        if (m.id !== this.me && r) r.pendingSwing = m.at;
        return;
      }
      case "catch": {
        const names = m.ids.map((id) => (id === this.me ? t("lobby.you") : displayName(this.room?.players.find((p) => p.id === id))));
        if (m.by === this.me) {
          this.nextSwingAt = this.clock.now() + NET.swingMs;
          this.moments.hit();
          this.fpNet?.hit();
        }
        this.catchEffects(m.ids, m.pos);
        this.items.hide(m.ids);
        // A caught mouse leaves the living players' view at once; ghosts see it react.
        // One that goes into the cage is drawn there from the next snapshot on, for everybody.
        for (const id of m.ids)
          if (this.myRole() !== "ghost" || m.caged?.includes(id)) this.dropRemote(id);
          else this.remotes.get(id)?.avatar.caught();
        // A restricted spectator gets no notice of a catch at all (spec game-ui).
        const spectator = this.myRole() === "spectator" || this.myRole() === "none";
        const other = m.ids.find((id) => id !== this.me);
        if (!spectator) this.moments.caught(names, m.left, m.ids.includes(this.me), other ? displayName(this.room?.players.find((p) => p.id === other)) : null, m.cheese, m.caged?.length ? (m.caged.includes(this.me) ? "me" : "other") : null, m.turned);
        if (m.ids.includes(this.me)) {
          this.lastCatch = m.left === 0;
          this.startMoment(m.by);
        }
        return;
      }
      case "correct":
        if (m.turn !== undefined) this.turner.set(m.turn);
        this.pendingPose = { pos: m.pos, ...(m.yaw !== undefined ? { yaw: m.yaw } : {}) };
        this.applyPose();
        return;
      case "mask":
        // A new object starts as the server says; after that the angle is mine to turn.
        if (m.mask.prop && m.mask.prop.seed !== this.mask?.prop?.seed) this.turner.set(m.mask.prop.turn);
        this.mask = m.mask;
        this.maskAsked = null;
        this.maskNext = null;
        if (m.error) this.maskError = { code: m.error, until: performance.now() + MASK_ERROR_MS };
        else if (m.mask.prop && !this.maskUsed) {
          this.maskUsed = true;
          remember(MASK_USED_KEY);
        }
        return;
      case "cheese":
        this.hands.set(m.cheese, this.me);
        if (m.event) this.cheeseNews(m.event, m.cheese.delivered);
        return;
      case "lights":
        // Before the welcome this page is not in the round yet: the welcome brings them again.
        if (this.me && this.inRound()) this.lightsNews(m.lights, m.event);
        return;
      case "pranks":
        if (this.me && this.inRound()) this.setPranks(m.objects);
        return;
      case "prank":
        if (this.pranks.answer(m, this.clock.now())) this.prankedAt = performance.now();
        return;
      case "echo":
        if (!this.me || !this.inRound()) return;
        if (this.echo.news(m) && m.wave) {
          this.ctx.world.echo.call(m.wave);
          this.sounds.at("echo", m.wave.pos);
        }
        return;
      case "echoed":
        if (!this.inRound() || this.myRole() !== "seeker") return;
        if (!m.mice.length && !m.spots.length) return this.say(t("notice.echoNone"));
        if (!this.echo.show(m)) return;
        this.ctx.world.echo.show(m);
        for (const pos of [...m.mice.map((x) => x.pos), ...m.spots]) this.sounds.at("echoFound", pos);
        return;
      case "echoHit":
        if (!this.inRound() || this.myRole() !== "hider") return;
        if (this.local) this.sounds.at("echoPass", this.local.body.pos);
        this.say(t(m.spot ? "notice.echoBlurred" : "notice.echoSeen"));
        return;
      case "cage":
        if (this.me && this.inRound()) this.cageNews(m.cage, m.event);
        return;
      case "purse":
        this.purse = m.purse;
        this.items.setHave(m.purse.items);
        // Only a room with coins has these.
        void this.ctx.world.items.preload();
        if (netGunOn()) void this.ctx.world.netGun.preload();
        this.shopError = m.error ?? null;
        if (this.room && !this.inRound()) this.renderScreen();
        this.renderHidingShop();
        return;
      case "hiding":
        this.story = m.story;
        if (this.room?.phase === "results") this.renderScreen();
        return;
      case "items":
        if (m.error) this.say(t(`item.err.${m.error}`));
        this.items.set(m.items, m.event, this.clock.now());
        if (m.event) this.itemNews(m.event);
        return;
      case "takeOff":
        if (this.hands.refused(this.clock.now())) this.takeFailedUntil = performance.now() + MASK_ERROR_MS;
        return;
      case "resync":
        this.hands.forget();
        this.cage.restart();
        this.forceUpload = true;
        return;
      case "notice": {
        const text = tNotice(m.code, m.params);
        if (text) this.say(text);
        return;
      }
      case "error":
        if (this.socket.state !== "open" && (m.code === "full" || m.code === "color_taken" || m.code === "bad_name" || m.code === "bad_color" || m.code === "expired")) {
          this.ctx.joinFailed(m.code, m.taken);
          return;
        }
        // It does not say what was refused: whatever is asked for again changes nothing if the room has it already.
        if (m.code === "rate_limited" && [this.botCount.refused(), this.askModeAgain()].some(Boolean)) return;
        if (m.code === "rate_limited") this.say(t("bots.rateLimited"));
        else if (m.code === "not_allowed") this.say(t("hint.notAllowed"));
        return;
    }
  }

  /** What happened to a piece: the mice hear of their friends' luck, everyone of a delivery. */
  private cheeseNews(e: CheeseEvent, delivered: number): void {
    const name = e.by === this.me ? t("lobby.you") : displayName(this.room?.players.find((p) => p.id === e.by));
    const mine = e.by === this.me;
    if (e.kind === "delivered") {
      this.ctx.cue("delivered");
      const line = t(e.by ? "notice.delivered" : "notice.deliveredAnon", { name, n: delivered, of: CHEESE.pieces });
      this.say(this.purse && e.finale ? t("notice.deliveredFinale", { line }) : line);
      return;
    }
    if (mine && e.kind === "taken") this.ctx.cue("cheese");
    // The cat has to see for itself.
    const role = this.myRole();
    if (mine || (role !== "hider" && role !== "ghost")) return;
    if (e.kind === "taken") this.say(t("notice.pickup", { name }));
    if (e.kind === "dropped") this.say(t("notice.cheeseDropped"));
  }

  /** Somebody is at the cage, or it is open. */
  private cageNews(view: CageView, event?: CageEvent): void {
    const site = this.arena.cage;
    const cut = this.cage.news(view, event, this.me);
    if (!event || !site) return;
    const at: Vec3 = [site.pos[0], site.pos[1] + 0.7, site.pos[2]];
    if (cut) this.say(t("notice.cageStopped"));
    if (event.kind === "in") this.sounds.at("cageShut", at);
    // The cat has heard it now.
    if (event.kind !== "in" && this.myRole() === "seeker") this.done("cageCat");
    if (event.kind !== "opened") return;
    if (event.by === this.me) this.done("cage");
    this.sounds.at("cageOpen", at);
    const name = event.by === this.me ? t("lobby.you") : displayName(this.room?.players.find((p) => p.id === event.by));
    const free = event.ids?.includes(this.me);
    // The cat is not told who it was.
    this.say(t(!event.by ? "notice.cageOpenedCat" : event.by === this.me ? "notice.cageOpenedYou" : "notice.cageOpened", { name, n: event.ids?.length ?? 0 }));
    if (!free) return;
    // Nobody watches the replay of a catch that is undone.
    if (this.moment) this.endMoment();
    this.ctx.cue("go");
    this.moments.free();
  }

  /** From now on this player knows it. */
  private done(what: keyof typeof FIRST_KEYS): void {
    if (!this.first[what]) return;
    this.first[what] = false;
    remember(FIRST_KEYS[what]);
  }

  private setPranks(objects: readonly PrankedObject[]): void {
    this.pranks.set(objects);
    this.ctx.world.pranks.set(objects);
  }

  /** Which rooms are dark, and what just happened to a lamp. */
  private lightsNews(lights: LightsView, event?: LightsEvent): void {
    this.lamps.set(lights);
    this.ctx.world.evening.set(lights, event, this.clock.now());
    if (!event) return;
    const { cords, fuseBox } = this.ctx.world.map;
    if (event.id === fuseBox?.id) {
      const out = event.kind === "fuse";
      this.sounds.at(out ? "fuse" : "cord", [fuseBox.pos[0], fuseBox.pos[1] + 1, fuseBox.pos[2]], out ? 1 : 0.25);
      this.say(t(out ? "notice.fuse" : "notice.fuseBack"));
      return;
    }
    const cord = cords.find((c) => c.id === event.id);
    if (!cord) return;
    // One that comes back by itself only ticks.
    this.sounds.at("cord", [cord.pos[0], cord.pos[1] + 0.8, cord.pos[2]], event.kind === "back" ? 0.25 : 1);
    if (event.kind !== "back") this.say(t(event.kind === "off" ? "notice.lightOff" : "notice.lightOn", { room: t(`room.${cord.room}`) }));
  }

  /** What a trap or a popper just did, as far as I was told. */
  private itemNews(e: ItemEvent): void {
    if (!this.inRound()) return;
    const cat = this.myRole() === "seeker";
    const sound = ({ placed: "set", snapped: "snap", disarmed: "snap", thrown: "toss", popped: "pop", fired: "netShot", netted: "netHit" } as const)[e.kind];
    // My own shot I have heard when I pressed.
    if (e.kind !== "fired" || !cat) this.sounds.at(sound, e.pos);
    if (e.kind === "snapped") {
      this.sounds.at("squeak", e.pos, 0.7);
      if (cat) this.say(t("notice.trapHit"));
    }
    if (e.kind === "netted") {
      this.sounds.at("squeak", e.pos, 0.7);
      if (cat) this.say(t("notice.netHit"));
    }
    if (e.kind === "popped" && this.firstCat() && !e.ids?.length) this.say(t("notice.popperNone"));
  }

  /** The puff, the thump and the squeak where a mouse went into the net. */
  private catchEffects(ids: string[], pos: Vec3 | undefined): void {
    const mine = ids.includes(this.me);
    if (mine) this.ctx.cue("caught");
    // A restricted spectator gets no position, so nothing happens in the world for them.
    if (!pos) return;
    const color = this.room?.players.find((p) => p.id === ids[0])?.color ?? 0;
    this.effects.poof(pos, hexColor(paletteOf(color)));
    this.sounds.at("catch", pos);
    this.sounds.at("squeak", pos, mine ? 0.7 : 1);
    this.sounds.at("poof", pos);
  }

  /** Puts the local player at the server's pose once both exist. */
  private applyPose(): void {
    if (!this.local || !this.pendingPose) return;
    this.local.teleport(this.pendingPose.pos, this.pendingPose.yaw);
    this.rig.reset();
    this.lastSent = { at: 0, pos: [...this.pendingPose.pos] as Vec3, yaw: this.pendingPose.yaw ?? this.local.yaw, turn: this.turner.turn };
    this.pendingPose = null;
    this.poseKnown = true;
  }

  private say(text: string): void {
    this.feed.push({ text, until: performance.now() + FEED_MS });
    if (this.feed.length > 4) this.feed.shift();
  }

  private onConn(s: ConnState): void {
    if (s === "reconnecting" || s === "connecting") {
      // A new connection: wait for its own server pose before predicting again.
      this.poseKnown = false;
      this.pendingPose = null;
    }
    if (s !== "open" && s !== "connecting" && s !== "reconnecting") this.releasePointer();
    renderConn(this.conn, s, {
      playHere: () => this.socket.takeOver(),
      reload: () => location.reload(),
      toStart: () => this.ctx.leave(),
    });
  }

  // ---- Room state ----------------------------------------------------------------------------

  /** Loads the next round's map early and tells the server, which starts the round when everybody has it. */
  private prepareMap(id: string, light: Light): void {
    if (this.map.id === id && this.map.light === light) return;
    const map = { id, light, loaded: false };
    this.map = map;
    void this.ctx.loadMap(id, light).then((known) => {
      map.loaded = known;
      if (known && this.map === map) this.tellReady();
    });
  }

  /** Nobody else plays with me but bots: a round may wait for my phone. */
  private alone(room: RoomView): boolean {
    return room.players.filter((p) => !p.bot && p.connected).length <= 1;
  }

  /**
   * Tells the server that I have the map of the next round, which starts one that waits. Alone with bots I am ready only once
   * the phone is turned: the time to hide does not run behind the message. With friends nobody waits for it.
   */
  private tellReady(): void {
    const { room, map } = this;
    const waits = !!room && this.alone(room) && upright(this.ctx.touch);
    // A map that does not come does not hold up a person alone longer than it does friends.
    const late = !!room?.starting && this.alone(room) && performance.now() - this.startingAt > ROUND.loadWaitMs;
    const ready = waits ? "" : map.loaded || late ? map.id : null;
    if (ready === null || ready === this.toldReady || (ready === "" && (this.toldReady === null || this.inRound()))) return;
    this.toldReady = ready;
    this.send({ t: "ready", map: ready });
  }

  /** The message to turn the phone, and what waits for that. */
  private askToTurn(room: RoomView | null): void {
    if (!room?.starting) this.startingAt = performance.now();
    if (room && this.me) this.tellReady();
    if (!room || !upright(this.ctx.touch)) this.turnPhone.update({ at: "off" });
    else if (this.inRound()) this.turnPhone.update({ at: "round", time: clock(room.deadline ? this.clock.secondsTo(room.deadline) : 0) });
    else this.turnPhone.update(room.starting ? { at: "starting", waits: this.alone(room) } : { at: "line" });
  }

  /** Draws the map of the round that begins; false if this page does not have it and must be reloaded. */
  private showMap(id: string, light: Light): boolean {
    if (this.ctx.showMap(id, light)) {
      this.sounds.boxes = this.arena.boxes;
      return true;
    }
    // Nothing more is sent or taken: a body moved on the old map's walls would be wrong.
    this.socket.close();
    this.clearWorld();
    this.room = null;
    this.onConn("reload");
    return false;
  }

  private applyRoom(room: RoomView): void {
    this.prepareMap(room.nextMap, room.nextLight);
    const rules = rulesOf(room.settings.rules);
    if (!room.players.find((p) => p.id === this.me)?.host) this.botCount.forget();
    if (phaseInRound(room)) this.caged = !lacks(rules, room.mode === "infection").cage;
    // Switched on again, the server tells me my coins anew.
    if (!rules.shop) this.purse = null;
    if (this.chose && !room.settings.solo && room.players.find((p) => p.id === this.me)?.host) saveRoomChoice(room.settings);
    const prevPhase = this.lastPhase;
    let wasInRound = prevPhase === "hiding" || prevPhase === "seeking";
    if (wasInRound && room.round !== this.lastRound) {
      // This seat was taken over elsewhere meanwhile: it comes back into another round.
      this.closePause();
      wasInRound = false;
    }
    this.lastRound = room.round;
    // The round is over with my catch: its results are on the way, there is no ghost view before them.
    if (this.lastCatch && phaseInRound(room) && wasInRound) return;
    this.lastCatch = false;
    if (phaseInRound(room) && !wasInRound && !this.showMap(room.map, room.light)) return;
    this.room = room;
    this.botCount.room(room.settings.bots);
    const role = this.myRole();
    // What comes after a catch waits for the replay of it (a final catch has none). The next round does not wait: its cat may be me.
    if (this.moment && (role === "ghost" || role === "caged" || (role === "seeker" && wasInRound)) && phaseInRound(room)) return;
    const roleChanged = role !== this.lastRole;
    const phase = room.phase;
    if (phase === "hiding" || phase === "seeking") {
      if (!wasInRound) this.enterRound(role);
      if (role !== this.lastRole) this.setLocalRole(role);
      if (prevPhase === "hiding" && phase === "seeking") {
        this.moments.seek(role === "seeker" ? "seeker" : role === "hider" ? "hider" : "other");
        this.ctx.cue("go");
        // Held movement goes on: a mouse on the run does not stop, a cat ready to go goes. A click
        // or a jump pressed before is dropped (spec game-ui).
        this.ctx.input.dropPresses();
        this.local?.dropJump();
      }
      if (this.local) this.local.frozen = role === "seeker" && (phase === "hiding" || this.clock.now() < (this.turnedUntil() ?? 0));
      this.leaveResults();
      this.screen.hidden = true;
    } else {
      // The host may leave the results while the last catch still plays under the round-end line.
      const early = this.resultsTimer !== 0 && phase !== "results";
      if (early) this.moments.clear();
      if (wasInRound || early) {
        // The replay of the own catch plays on under the round-end line; so does the cat's net.
        if (phase !== "results") this.clearWorld();
        else if (!this.moment) {
          const net = this.fpNet;
          this.fpNet = null;
          this.clearWorld();
          this.fpNet = net;
        }
        // The puff of the catch that ended the round plays on under the round-end line.
        if (phase !== "results") this.effects.clear();
        this.ctx.input.reset();
        this.releasePointer();
      }
      if (phase !== "results") this.leaveResults();
      this.closePause();
      if (wasInRound && phase === "results" && room.results) {
        // The round-end line over the scene for a moment, then the results (at most 1.6 s).
        const line = outcomeText(room.results);
        if (this.moment) this.lineTimer = window.setTimeout(() => this.moments.roundEnd(line, true), CATCH_MOMENT.freeze);
        else this.moments.roundEnd(line);
        const end = endCue(room, this.me);
        if (end) this.ctx.cue(end);
        this.screen.hidden = true;
        this.roundEndAt = performance.now();
        window.clearTimeout(this.resultsTimer);
        this.resultsTimer = window.setTimeout(() => this.openResults(), this.moment ? CATCH_MOMENT_MS : 1200);
      } else if (!this.resultsTimer) this.screen.hidden = false;
      this.renderScreen();
    }
    // Remote avatars follow the roles: ghosts only for ghosts, nobody out of the round.
    const iAmGhost = role === "ghost";
    if (!this.moment) for (const id of [...this.remotes.keys()]) {
      const p = room.players.find((x) => x.id === id);
      if (!p || p.role === "none" || p.role === "spectator" || (p.role === "ghost" && !iAmGhost)) this.dropRemote(id);
      else this.remotes.get(id)!.avatar.setGhost(p.role === "ghost");
    }
    this.lastPhase = phase;
    this.lastRole = role;
    this.renderHidingShop();
    // The results let go of the pointer, and so did the cat's shop.
    if (phaseInRound(room) && (!wasInRound || (prevPhase === "hiding" && phase === "seeking"))) this.takePointer();
    if (!this.pauseRoot.hidden && roleChanged) this.refreshPause();
  }

  /** The round-end line goes and the results show. */
  private openResults(): void {
    window.clearTimeout(this.resultsTimer);
    window.clearTimeout(this.lineTimer);
    this.resultsTimer = 0;
    if (this.room?.phase !== "results") return;
    this.clearWorld();
    this.moments.clear();
    this.screen.hidden = false;
  }

  // ---- The own catch ---------------------------------------------------------------------------

  /** Freezes the picture of the catch; the replay follows (not with reduced motion, nor in pause). */
  private startMoment(by: string): void {
    const shots = this.shots.take();
    if (!this.myAvatar || shots.length < 2 || reducedMotion() || !this.pauseRoot.hidden) return;
    this.moment = { at: performance.now(), by, shots, view: null, swung: false, landed: false };
    this.ctx.stage.scene.animationsEnabled = false;
  }

  private endMoment(): void {
    const m = this.moment;
    this.moment = null;
    this.ctx.stage.scene.animationsEnabled = true;
    this.ctx.input.reset();
    if (this.room) this.applyRoom(this.room);
    // After the whole replay the ghost starts where the replay was seen from, not inside the cat. A
    // ghost that skipped it has not had the time to get there by the server's count.
    if (m?.view && m.landed && this.local?.role === "ghost") {
      this.local.teleport(m.view.eye, m.view.yaw);
      this.local.pitch = m.view.pitch;
    }
  }

  private playMoment(m: NonNullable<GameSession["moment"]>): void {
    const t = performance.now() - m.at;
    if (t < CATCH_MOMENT.freeze) {
      // Whoever this seat may see only now (other ghosts) does not pop up in the frozen picture.
      const last = m.shots[m.shots.length - 1]!;
      for (const [id, r] of this.remotes) r.avatar.setVisible(last.others.some((o) => o.id === id && o.kind === r.kind));
      return;
    }
    if (t >= CATCH_MOMENT_MS) {
      // After the last catch the final picture stays until the results open.
      if (this.inRound()) this.endMoment();
      return;
    }
    const into = t - CATCH_MOMENT.freeze;
    const shot = shotAt(m.shots, into);
    const last = m.shots[m.shots.length - 1]!;
    const cat = [...this.remotes].find(([id, r]) => id === m.by && r.kind === "cat");
    if (!m.view) {
      this.ctx.stage.scene.animationsEnabled = true;
      this.effects.clear();
      const v = (m.view = replayView(last.me.pos, last.others.find((o) => o.id === cat?.[0])?.pos ?? null, this.arena.boxes));
      placeCamera(this.ctx.stage.camera, v.eye, v.yaw, v.pitch);
      this.marks.update([], this.ctx.stage.camera, 0, 0);
      this.ctx.world.holes.update([], v.eye, 0, true);
    }
    const over = into >= CATCH_MOMENT.replay;
    this.ctx.world.cheese.update(shot.cheese, performance.now(), true);
    const carries = (id: string) => shot.cheese.some((c) => c.carrier?.id === id);
    this.myAvatar?.setCarrying(carries(this.me));
    this.myAvatar?.setVisible(true);
    this.myAvatar?.setPose(shot.me.pos, shot.me.yaw, over ? 0 : shot.me.speed, shot.me.air);
    // Whoever was an object then is one here.
    if (shot.me.look) this.myDisguise?.show(shot.me.look, { pos: shot.me.pos, now: shot.now, visible: true, outline: 0 });
    for (const [id, r] of this.remotes) {
      // Another mouse of the same catch may be a cat by now: here it is still a mouse.
      const o = shot.others.find((x) => x.id === id && x.kind === r.kind);
      r.avatar.setVisible(!!o);
      r.avatar.setCarrying(carries(id));
      if (o) r.avatar.setPose(o.pos, o.yaw, over ? 0 : o.speed, o.air);
      if (o?.look) r.disguise?.show(o.look, { pos: o.pos, now: shot.now, visible: true, outline: OUTLINE });
      else r.disguise?.show({ prop: null, on: false, k: 1 }, { pos: [0, 0, 0], now: shot.now, visible: false, outline: OUTLINE });
    }
    // The net comes down as the replay reaches the catch.
    if (!m.swung && into >= CATCH_MOMENT.replay - NET.windUpMs) {
      m.swung = true;
      cat?.[1].avatar.swing(0);
    }
    if (!m.landed && over) {
      m.landed = true;
      this.myAvatar?.caught();
      this.effects.poof(last.me.pos, hexColor(paletteOf(this.myView()?.color ?? 0)));
    }
  }

  /** Leaving the results screen: its timer and its overlays go. */
  private leaveResults(): void {
    this.resultsTab = "board";
    this.changing = this.readingTold = false;
    window.clearTimeout(this.resultsTimer);
    window.clearTimeout(this.lineTimer);
    this.resultsTimer = 0;
    this.stopResults?.();
    this.stopResults = null;
    this.ctx.closeResultsOverlays();
  }

  private renderScreen(): void {
    // A button that is replaced between the press and the release would never hear of the click.
    this.drawLater = performance.now() - this.pressedAt < PRESS_MS;
    if (!this.drawLater) keepFocus(this.screen, () => this.drawScreen());
  }

  private onPress = () => void (this.pressedAt = performance.now());
  private onRelease = () => {
    const at = this.pressedAt;
    if (at === -Infinity) return;
    // The click comes after this, on a touch screen as an event of its own.
    window.setTimeout(() => {
      // Pressed again already: that press has a release of its own.
      if (this.pressedAt !== at) return;
      this.pressedAt = -Infinity;
      if (this.drawLater && this.room) this.renderScreen();
    }, CLICK_MS);
  };

  private drawScreen(): void {
    const room = this.room;
    if (!room) return;
    this.stopResults?.();
    this.stopResults = null;
    if (room.phase === "lobby") {
      renderLobby(
        this.screen,
        room,
        this.me,
        this.ctx.botsAvailable,
        {
          start: () => this.send({ t: "start" }),
          copyLink: async () => {
            try {
              await navigator.clipboard.writeText(`${location.origin}/${room.code}`);
              this.copied = true;
              this.renderScreen();
              return true;
            } catch {
              return false;
            }
          },
          share: typeof navigator.share === "function" ? () => void navigator.share({ title: t("app.title"), url: `${location.origin}/${room.code}` }).catch(() => {}) : undefined,
          send: (m) => this.send(m),
          bots: () => this.botCount.now,
          waits: this.botCount.waits,
        botsBack: this.botsBack,
          fold: {
            open: this.rulesOpen,
            toggle: () => {
              this.rulesOpen = !this.rulesOpen;
              this.renderScreen();
            },
          },
        },
        this.copied,
      );
    } else if (room.phase === "results") {
      this.stopResults = renderResults(this.screen, room, this.me, this.ctx.botsAvailable, {
        next: () => this.send({ t: "next" }),
        lobby: () => this.send({ t: "toLobby" }),
        send: (m) => this.send(m),
        bots: () => this.botCount.now,
        waits: this.botCount.waits,
        botsBack: this.botsBack,
        changeSettings: room.settings.solo && this.ctx.changeSolo ? () => this.changeSolo(room) : undefined,
        purse: this.purse,
        shopError: this.shopError,
        hiding: this.hidingView(room),
        tab: this.resultsTab,
        onTab: (tab) => {
          if (tab === this.resultsTab) return;
          this.resultsTab = tab;
          this.shopError = null;
          this.tellReading();
          this.renderScreen();
        },
        shown: (tab) => {
          this.resultsTab = tab;
          this.tellReading();
        },
        autoNextIn: () => (this.room?.results?.autoNextAt ? this.clock.secondsTo(this.room.results.autoNextAt) : null),
      });
    }
  }

  private changeSolo(room: RoomView): void {
    const told = (open: boolean) => () => {
      this.changing = open;
      this.tellReading();
    };
    this.ctx.changeSolo!(room, (m) => this.send(m), told(false));
    told(true)();
  }

  /** The hiding places on the map of the round that is over. */
  private hidingView(room: RoomView): HidingView | null {
    const map = this.story && MAPS.byId(room.map);
    return map ? { story: this.story!, map } : null;
  }

  /** The cat buys for this round while the mice hide. */
  private renderHidingShop(): void {
    const open = this.room?.phase === "hiding" && this.myRole() === "seeker";
    const shop = open && this.purse ? shopPanel(this.purse, true, (m) => this.send(m), this.shopError) : null;
    keepFocus(this.hidingShop, () => this.hidingShop.replaceChildren(...(shop ? [shop] : [])));
    this.hidingShop.hidden = !shop;
    this.touchChanged();
    if (shop && !this.pointerForShop) this.releasePointer();
    if (shop) this.pointerForShop = true;
    // Coins and the room come one after the other: the shop may close a moment before the round is on.
    if (!shop && this.room?.phase !== "hiding") this.pointerForShop = false;
  }

  /** Touch mode began or ended: with a mouse, clicks beside the shop are kept from the game view. */
  touchChanged(): void {
    this.hidingBlock.hidden = this.hidingShop.hidden || this.ctx.touch;
  }

  private enterRound(role: Role): void {
    this.clearWorld();
    this.effects.clear();
    this.feed = [];
    this.eveningTold = this.ghostTold = this.finaleTold = this.lastTold = false;
    this.nextSwingAt = 0;
    this.poseKnown = false;
    this.ctx.input.reset();
    this.ctx.touchControls?.newRound();
    this.maskAsked = this.maskNext = this.maskError = null;
    void this.ctx.world.props.preload();
    void this.ctx.world.cheese.preload();
    if (this.caged) void this.ctx.world.cage.preload();
    this.ctx.world.evening.round(this.arena, this.room!.light);
    if (role !== "seeker" && role !== "hider") return;
    const first = firstReveal(this.code, this.room!.round);
    this.newcomer = first ? startRound(this.code, this.room!.round) : helped(this.code, this.room!.round);
    // A reload during a round comes back to the round, without the reveal.
    if (first && this.room!.phase === "hiding") this.moments.reveal(role, { touch: this.ctx.touch, newcomer: this.newcomer, infection: this.room!.mode === "infection", without: this.without() });
  }

  /** The local body for my role in this round. */
  private setLocalRole(role: Role): void {
    const map = this.arena;
    const lr: LocalRole | null = role === "seeker" ? "cat" : role === "hider" || role === "caged" ? "mouse" : role === "ghost" ? "ghost" : null;
    this.dropMyBody();
    if (role !== "hider") this.mask = null;
    this.ctx.input.reset();
    if (!lr) {
      this.local = null;
      return;
    }
    if (!this.local) {
      const start = lr === "cat" ? map.catSpawn : map.mouseSpawns[0]!;
      this.local = new LocalPlayer(lr, start.pos, start.yaw);
      this.applyPose();
    } else {
      const from = this.local.body.pos;
      this.local.setRole(lr);
      // A caught mouse rises a little as a ghost where it was caught; its pose is already known.
      if (lr === "ghost") this.local.teleport(ghostStart(from, map));
    }
    const color = this.myView()?.color ?? 0;
    if (lr === "mouse") {
      this.myAvatar = createAvatar(this.ctx.stage.scene, "mouse", paletteOf(color), this.ctx.world.lighting, "me");
      this.myAvatar.setMine();
      this.myDisguise = this.disguiseOf(this.myAvatar);
    }
    if (lr === "cat") {
      this.fpNet = createFirstPersonNet(this.ctx.stage.scene, this.ctx.stage.camera);
      this.fpNet.setLantern(this.room!.light === "evening");
      const until = this.turnedUntil();
      this.local.turned = until !== null;
      if (until !== null) {
        this.nextSwingAt = until;
        if (this.clock.now() < until) this.moments.turned(this.ctx.touch);
      }
    }
    this.forceUpload = true;
    this.lastRole = role;
  }

  private dropMyBody(): void {
    this.myDisguise?.dispose();
    this.myDisguise = null;
    this.myAvatar?.dispose();
    this.myAvatar = null;
    this.fpNet?.dispose();
    this.fpNet = null;
  }

  private disguiseOf(avatar: Avatar): DisguiseView {
    return new DisguiseView(this.ctx.world.props, avatar, (pos) => {
      this.effects.poof(pos, MASK_SPARKS, true);
      this.sounds.at("mask", pos);
    });
  }

  private remote(id: string): Remote | null {
    if (id === this.me) return null;
    const p = this.room?.players.find((x) => x.id === id);
    if (!p) return null;
    const kind = p.role === "seeker" ? "cat" : "mouse";
    let r = this.remotes.get(id);
    if (r && r.kind !== kind) {
      this.dropRemote(id);
      r = undefined;
    }
    if (!r) {
      const avatar = createAvatar(this.ctx.stage.scene, kind, paletteOf(p.color), this.ctx.world.lighting, `p-${id}`);
      r = { avatar, disguise: kind === "mouse" ? this.disguiseOf(avatar) : null, track: new Track(), kind, label: null, pendingSwing: null };
      r.avatar.setGhost(p.role === "ghost");
      if (kind === "cat") avatar.setLantern(this.room!.light === "evening");
      this.ctx.world.bodies.add(avatar);
      this.remotes.set(id, r);
    }
    return r;
  }

  private dropRemote(id: string): void {
    const r = this.remotes.get(id);
    if (!r) return;
    r.disguise?.dispose();
    this.ctx.world.bodies.delete(r.avatar);
    r.avatar.dispose();
    r.label?.remove();
    this.remotes.delete(id);
    this.sounds.forget(id);
  }

  private clearWorld(): void {
    for (const id of [...this.remotes.keys()]) this.dropRemote(id);
    this.dropMyBody();
    this.local = null;
    this.mask = null;
    this.hands.reset();
    this.lamps.reset();
    this.pranks.reset();
    this.echo.reset();
    this.cage.reset();
    this.ctx.world.cage.update(null, 0, null);
    this.ctx.world.echo.clear();
    this.prankedAt = -Infinity;
    this.ctx.world.pranks.clear();
    this.ctx.world.evening.round(null, "day");
    this.marks.update([], this.ctx.stage.camera, 0, 0);
    this.ctx.world.cheese.clear();
    this.ctx.world.holes.update([], [0, 0, 0], 0, true);
    this.items.reset();
    this.catSwungAt = -Infinity;
    this.ctx.world.items.clear();
    this.ctx.world.netGun.clear();
    this.poseKnown = false;
    this.pendingPose = null;
    this.swingDown = null;
    this.lastRole = "none";
    this.shots.clear();
    if (this.moment) this.ctx.stage.scene.animationsEnabled = true;
    this.moment = null;
    this.sounds.reset();
  }

  // ---- Pause ---------------------------------------------------------------------------------

  private togglePause(): void {
    if (!this.pauseRoot.hidden) return this.closePause();
    this.pauseRoot.hidden = false;
    this.releasePointer();
    this.ctx.input.reset();
    this.refreshPause();
  }

  private refreshPause(): void {
    if (this.pause) return this.pause.refresh();
    this.pause = renderPause(this.pauseRoot, {
      resume: () => this.resume(),
      settings: () => this.ctx.openSettings(),
      leave: () => {
        this.socket.leave();
        this.ctx.leave();
      },
      secondsLeft: () => (this.room?.deadline ? this.clock.secondsTo(this.room.deadline) : null),
      role: () => this.myRole(),
      infection: () => (this.room?.mode === "infection" ? { first: this.firstCat() } : null),
      without: () => this.without(),
      touch: this.ctx.touch,
    });
  }

  /** The player resumes (the button or Esc, which is no gesture to the browser): the game view takes the pointer back on desktop. */
  private resume(byKey = false): void {
    this.closePause();
    if (this.wantsMouse) this.ctx.lockMouse(byKey);
  }

  private closePause(): void {
    this.pause?.close();
    this.pause = null;
    this.pauseRoot.hidden = true;
    this.pauseRoot.replaceChildren();
    this.ctx.input.reset();
  }

  // ---- Frame ---------------------------------------------------------------------------------

  private frame(): void {
    this.playTone();
    const stage = this.ctx.stage;
    const dt = Math.min(0.1, stage.engine.getDeltaTime() / 1000);
    const paused = !this.pauseRoot.hidden;
    const room = this.room;
    this.askToTurn(room);
    // Gameplay input (keyboard and touch alike) waits while the view is not playable: paused, the
    // cat's blackout, or a phone held upright behind the rotate hint. Entering that state lets go of
    // everything; Pause itself stays reachable.
    if (this.moment) {
      this.ctx.input.read();
      this.effects.update(dt);
      this.ctx.touchControls?.setRole("none", false);
      this.playMoment(this.moment);
      // Still a mouse on screen: the ghost's panel comes with the ghost view.
      if (this.moment && room && this.inRound() && !this.lastCatch) this.drawHud(room, "hider", this.clock.now(), true);
      else if (this.moment) this.hideHud();
      return;
    }
    const portraitNow = upright(this.ctx.touch);
    const blocked = paused || portraitNow || (this.myRole() === "seeker" && room?.phase === "hiding");
    if (blocked && !this.wasBlocked) this.ctx.input.reset();
    this.wasBlocked = blocked;
    const raw = this.ctx.input.read();
    const input = blocked ? emptyInput() : raw;
    const now = this.clock.now();
    const map = this.arena;
    // Touch: pause stays reachable in every round state; the gameplay controls only while the view
    // is playable (not the cat's blackout, not a phone held upright behind the rotate hint).
    const portrait = portraitNow;
    const blackout = this.myRole() === "seeker" && room?.phase === "hiding";
    if (this.ctx.touchControls) this.ctx.touchControls.noEcho = !!this.myView()?.turned || !!this.without().echo;
    this.ctx.touchControls?.setRole(this.myRole(), this.ctx.touch && !!room && this.inRound() && !paused, !blackout && !portrait);
    this.ctx.touchControls?.setNetCooldown(Math.max(0, this.nextSwingAt - now) / NET.missCooldownMs);
    this.effects.update(dt);
    if (!room || !this.inRound()) {
      this.fpNet?.update(dt);
      this.hideHud();
      return;
    }
    const local = this.local;
    if (local && this.poseKnown) {
      const role = this.myRole();
      if (input.mask && role === "hider") this.askMask(local, now);
      // Slow from the moment the change is asked for: the server counts the disguised speed as soon
      // as it accepts, and on the way back until it has let go.
      const slot = role === "hider" ? (this.mask?.prop?.slot ?? this.maskAsked?.slot ?? null) : null;
      local.disguised = slot !== null;
      const pos = local.body.pos;
      if (role === "hider") {
        const was = local.frozen;
        local.frozen = this.items.holds(this.me, pos, now, slot === null && !this.cage.isSafe(this.me, now) ? this.arena.boxes : null);
        // The server has to see the step onto the trap.
        if (local.frozen && !was) this.forceUpload = true;
      }
      const until = this.turnedUntil();
      if (until !== null) {
        const still = now < until;
        if (local.frozen && !still) this.ctx.cue("go");
        local.frozen = still;
      }
      if (this.firstCat() && room.phase === "seeking") {
        const before = this.items.selected;
        this.items.choose(input.pick, input.cycle);
        const item = this.items.selected;
        if (item !== before) this.done("swap");
        if (input.item && item && !(item === "netgun" && this.items.loading(now))) {
          if (item === "netgun") {
            this.items.shot(now);
            this.done("gun");
            this.ctx.cue("netShot");
          }
          this.forceUpload = true;
          this.upload(local, now);
          this.send({ t: "use", item, yaw: local.yaw, pitch: -local.pitch });
        }
      }
      if (input.echo && this.firstCat() && room.phase === "seeking" && !this.without().echo)
        this.echo.press(now, () => {
          this.forceUpload = true;
          this.upload(local, now);
        });
      const mouse = role === "hider" && room.phase === "seeking";
      const upload = () => {
        // The server judges by where it last saw me.
        this.forceUpload = true;
        this.upload(local, now);
      };
      local.caged = role === "caged";
      if (local.caged) this.cage.wait(input.take, now);
      else this.cage.update({ held: input.take, free: mouse, masked: !!this.mask?.prop || !!this.maskAsked, carrying: this.hands.carrying(this.me), stuck: local.frozen, pos, onGround: local.body.onGround, speed: local.speed, inside: this.inside(), now }, upload);
      this.hands.update({ held: input.take && !this.cage.takes, able: role === "hider" && room.phase === "seeking" && !this.mask?.prop && !this.maskAsked, pos, onGround: local.body.onGround, speed: local.speed, now }, this.me, upload);
      local.carrying = role === "hider" && this.hands.loaded(this.me, now);
      local.finale = room.phase === "seeking" && inFinale(room.finaleAt, now);
      const prop = this.mask?.prop ?? null;
      if (prop && slot) {
        const me = { slot, pos: local.body.pos, turn: this.turner.turn };
        this.turner.update(dt, input.turn, input.turnBy, (to) => turnToward(map, me, to, this.others()));
      }
      local.update(dt, input, slot === null ? map : this.disguisedMap(slot, prop ? this.turner.turn : 0));
      this.hands.look(local.body.pos);
      const free = role === "hider" && !this.mask?.prop && !this.maskAsked && !this.hands.near && !this.cage.takes && this.hands.progress(now) === null && !this.hands.carrying(this.me);
      // From where this frame's step ended: that is the place the server is told.
      const pulled = this.lamps.update({ pressed: input.use, as: room.phase !== "seeking" ? null : role === "seeker" ? "cat" : free ? "mouse" : null, pos: local.body.pos, now }, () => {
        this.forceUpload = true;
        this.upload(local, now);
      });
      if (role === "ghost" && pranksOn())
        this.pranks.update({ pressed: input.action, pos: local.body.pos, dark: this.lamps.view?.dark ?? null, traps: this.items.traps, now }, () => {
          this.forceUpload = true;
          this.upload(local, now);
        });
      // E is also the net: at a cord it pulls that.
      if (input.action && !pulled && role === "seeker" && room.phase === "seeking" && now >= this.nextSwingAt) {
        this.send({ t: "swing", yaw: local.yaw, pitch: -local.pitch });
        this.swingDown = now + NET.windUpMs;
        this.fpNet?.swing();
        this.ctx.cue("swing", { gain: 1 });
        this.nextSwingAt = now + NET.missCooldownMs;
      }
      if (this.swingDown !== null) this.hoop(local, now);
      this.fpNet?.update(dt);
      const p = local.drawPos();
      this.myAvatar?.setCarrying(this.hands.carrying(this.me));
      this.myAvatar?.setPose(p, local.yaw, local.speed, !local.body.onGround);
      // In the cage the pole in its middle would be right behind me: the view goes past it.
      const side = local.caged ? CAGED_SIDE : 0;
      const feet: Vec3 = [p[0] + Math.cos(local.yaw) * side, p[1], p[2] - Math.sin(local.yaw) * side];
      this.rig.update(stage.camera, local.role, { feet, yaw: local.yaw, pitch: local.pitch + this.nod(), stepped: local.stepped, landed: local.landed }, local.caged ? map.boxes : cameraBoxes(map), dt, reducedMotion());
      this.myAvatar?.setVisible(this.rig.showsBody);
      // The server has to see every landing: the next jump may start before the next regular upload.
      if (local.landed !== null) this.forceUpload = true;
      this.myDisguise?.update({ prop: prop && { ...prop, turn: this.turner.turn }, pos: p, air: !local.body.onGround, now, visible: true, tooNear: !this.rig.showsObject, outline: 0 });
      if (role === "hider" && !prop) this.blink(this.me, this.myAvatar, now);
      this.listen();
      if (local.role !== "ghost") this.sounds.body(this.me, local.disguised ? "object" : local.role, p, local.speed, !local.body.onGround, true);
      this.upload(local, now);
    } else if (!local) {
      // Watching: follow the cat from above its shoulder.
      const cat = [...this.remotes.values()].find((r) => r.kind === "cat");
      const pose = cat?.track.at(now - INTERP_DELAY_MS);
      if (pose) this.rig.update(stage.camera, "mouse", { feet: [pose.pos[0], pose.pos[1] + 0.6, pose.pos[2]], yaw: pose.yaw, pitch: 0.35 }, map.boxes, dt);
      this.listen();
    }
    const ghostView = this.myRole() === "ghost";
    const hiderView = this.myRole() === "hider" || this.myRole() === "caged";
    const eye = stage.camera.position;
    const shown = now - INTERP_DELAY_MS;
    for (const [id, r] of this.remotes) {
      if (r.pendingSwing !== null) {
        // At once, though the cat itself is drawn on the delayed clock.
        const offset = swingOffset(r.pendingSwing, now, CATCH_CLIP_MS);
        if (offset !== null) {
          r.avatar.swing(offset);
          this.catSwungAt = r.pendingSwing;
          const from = r.track.at(shown);
          if (from) this.sounds.at("swing", from.pos);
        }
        r.pendingSwing = null;
      }
      const pose = r.track.at(shown);
      const visible = !!pose && !r.track.stale(now);
      r.avatar.setVisible(visible);
      if (pose && visible) {
        r.avatar.setCarrying(this.hands.carrying(id));
        r.avatar.setPose(pose.pos, pose.yaw, pose.speed, pose.air);
        // Ghosts float: only bodies in play have feet.
        if (room.players.find((p) => p.id === id)?.role !== "ghost") this.sounds.body(id, pose.prop ? "object" : r.kind, pose.pos, pose.speed, pose.air);
      } else this.sounds.forget(id);
      r.disguise?.update({ prop: pose?.prop ?? null, pos: pose?.pos ?? [0, 0, 0], air: pose?.air ?? false, now, visible, outline: ghostView || hiderView ? OUTLINE : 0 });
      if (!pose?.prop) this.blink(id, r.avatar, now);
      // Another cat that stands where I stand would fill my view from within.
      const near = r.kind === "cat" && local?.role === "cat" && pose ? Math.hypot(pose.pos[0] - eye.x, pose.pos[2] - eye.z) : Infinity;
      if (r.kind === "cat") this.turning(id, r.avatar, now, Math.max(0, Math.min(1, (near - CAT_NEAR.gone) / (CAT_NEAR.full - CAT_NEAR.gone))));
      // Mice know a disguised friend by name, but not through walls.
      const friend = hiderView && visible && !!pose?.prop && lineOfSight([eye.x, eye.y, eye.z], [pose.pos[0], pose.pos[1] + 0.3, pose.pos[2]], map.boxes);
      // In Infection everybody reads who has just turned, and cats know each other.
      const cat = r.kind === "cat" && visible && !!pose && near > CAT_NEAR.named && this.namesCat(id, now) && lineOfSight([eye.x, eye.y, eye.z], [pose.pos[0], pose.pos[1] + 0.9, pose.pos[2]], map.boxes);
      this.placeLabel(id, r, pose && visible && (ghostView || friend || cat) ? pose.pos : null);
    }
    if (room.light === "evening" && !this.eveningTold && (this.myRole() === "hider" || (this.myRole() === "seeker" && room.phase === "seeking"))) {
      this.eveningTold = true;
      this.say(t(this.myRole() === "hider" ? "notice.eveningMouse" : "notice.eveningCat"));
    }
    if (room.last && !this.lastTold && room.phase === "seeking") {
      // Its hunt is the finale; that is not said twice.
      this.lastTold = true;
      this.ctx.cue(this.finaleTold ? "go" : "finale");
      this.finaleTold = true;
      this.moments.lastMouse(room.last === this.me ? null : displayName(room.players.find((p) => p.id === room.last)));
    }
    if (!this.finaleTold && room.phase === "seeking" && inFinale(room.finaleAt, now)) {
      this.finaleTold = true;
      // Not for somebody who comes back in the middle of it: the line under the timer says it too.
      if (now - room.finaleAt! < FINALE_NEWS_MS) {
        this.ctx.cue("finale");
        this.moments.finale(finaleMs(room.seekingMs) / 1000);
      }
    }
    if (this.myRole() === "ghost" && !this.ghostTold && pranksOn()) {
      this.ghostTold = true;
      this.say(t("hud.ghost"));
    }
    const cheese = this.drawCheese(shown);
    this.ctx.world.pranks.frame(now, reducedMotion());
    this.ctx.world.echo.frame(now, reducedMotion());
    this.drawItems(shown, now);
    this.drawCage(now);
    if (room.light === "evening") this.ctx.world.evening.frame({ serverNow: now, role: this.myRole(), eye: [eye.x, eye.y, eye.z], cat: this.catPose(shown, now) });
    if (local && this.poseKnown && this.myRole() === "hider" && room.phase === "seeking") this.shoot(local, shown, now, cheese);
    this.sounds.countdown(room.phase, this.myRole(), room.deadline ? this.clock.secondsTo(room.deadline) : 0);
    this.drawHud(room, this.myRole(), now);
  }

  private drawCage(now: number): void {
    const site = this.arena.cage ?? null;
    this.ctx.world.cage.update(site, this.cage.progress(now) ?? 0, this.cage.opened(now));
    if (site && this.cage.creaks(now)) this.sounds.at("creak", [site.pos[0], site.pos[1] + 0.7, site.pos[2]]);
  }

  /** A mouse freed a moment ago blinks: the net does not get it. */
  private blink(id: string, avatar: Avatar | null, now: number): void {
    if (this.cage.isSafe(id, now)) avatar?.setShape(1, reducedMotion() ? 0.6 : 0.65 + 0.3 * Math.sin((now / 1000) * 2 * Math.PI * BLINK_HZ));
  }

  /** Infection: a mouse that has just turned grows into a cat, and blinks while it is not a danger yet. `shown`: how much of it, 0 to 1. */
  private turning(id: string, avatar: Avatar, now: number, shown: number): void {
    if (this.room?.mode !== "infection") return;
    const at = this.room.players.find((p) => p.id === id)?.turned ?? -Infinity;
    const k = reducedMotion() ? 1 : Math.max(0, Math.min(1, (now - at - INTERP_DELAY_MS) / GROW_MS));
    const still = now < turnedUntil(at);
    avatar.setShape(0.4 + 0.6 * k * (2 - k), shown * (!still ? 1 : reducedMotion() ? 0.6 : 0.65 + 0.3 * Math.sin((now / 1000) * 2 * Math.PI * BLINK_HZ)));
  }

  /** Whether a cat in sight has its name over it. */
  private namesCat(id: string, now: number): boolean {
    if (this.room?.mode !== "infection") return false;
    const at = this.room.players.find((p) => p.id === id)?.turned;
    return this.myRole() === "seeker" || (!!at && now < turnedUntil(at));
  }

  /** A ghost sees through its own eyes: its prank is a short nod of the view. */
  private nod(): number {
    const k = (performance.now() - this.prankedAt) / NOD.ms;
    return k >= 0 && k < 1 && !reducedMotion() ? Math.sin(k * Math.PI) * NOD.rad : 0;
  }

  /** Where the cat is drawn: my own body, or the remote one; of several the one nearest to my eyes, and a little beyond that. */
  private catPose(shown: number, now: number): { id: string; pos: Vec3; yaw: number } | null {
    if (this.local?.role === "cat") return this.poseKnown ? { id: this.me, pos: this.local.drawPos(), yaw: this.local.yaw } : null;
    const { x, y, z } = this.ctx.stage.camera.position;
    let best: { id: string; pos: Vec3; yaw: number } | null = null;
    let near = Infinity;
    for (const [id, r] of this.remotes) {
      const pose = r.kind === "cat" && !r.track.stale(now) ? r.track.at(shown) : null;
      if (!pose) continue;
      const d = Math.hypot(pose.pos[0] - x, pose.pos[1] - y, pose.pos[2] - z) - (id === this.lantern ? LANTERN_KEPT : 0);
      if (d < near) [near, best] = [d, { id, pos: pose.pos, yaw: pose.yaw }];
    }
    this.lantern = best?.id ?? null;
    return best;
  }

  private hideHud(): void {
    this.hud.update(hudView({ room: emptyRoom(), role: "none", secondsLeft: 0, now: this.clock.now(), nextSwingAt: 0, feed: [], touch: this.ctx.touch, portrait: false, mouseLook: "locked" }));
  }

  private drawHud(room: RoomView, role: Role, now: number, replay = false): void {
    const secondsLeft = room.deadline ? this.clock.secondsTo(room.deadline) : 0;
    const tnow = performance.now();
    const mask = this.maskHud(now, tnow);
    if (mask) {
      const g = maskGauge(mask, now);
      this.ctx.touchControls?.setMask(mask.disguised, 1 - g.ring, g.ready, g.left);
    }
    const hands = this.handsHud(now, tnow);
    const lamp = !this.lamps.near ? null : role === "seeker" ? "on" : role === "hider" ? (this.lamps.near === this.arena.fuseBox ? "fuse" : "off") : null;
    const cage = this.caged && !replay && (role === "seeker" || role === "hider" || role === "caged") && room.phase === "seeking" ? this.cage.hud(now, this.inside(), role === "caged") : null;
    this.ctx.touchControls?.setToGhost(role === "caged" && cage?.ghostIn === 0, cage?.ghostHold ?? 0);
    const atDoor = role === "hider" && !!cage && (cage.mine || (cage.near && !cage.no));
    this.ctx.touchControls?.setCheese(hands?.carrying ?? false, atDoor ? (cage.mine ? (cage.progress ?? 0) : 0) : (hands?.progress ?? 0), !!hands && (hands.carrying || hands.near), atDoor ? "cage" : lamp);
    const prank = role === "ghost" && pranksOn() ? this.pranks.hud(now) : null;
    if (prank) this.ctx.touchControls?.setPrank(prankGauge(prank));
    const first = this.firstCat();
    const echo = first && !this.without().echo ? this.echo.hud(now) : null;
    if (echo) {
      const g = echoGauge(echo);
      this.ctx.touchControls?.setEcho(g.ring, g.left);
    }
    const kinds = first ? this.items.kinds : [];
    const inHand = this.items.selected;
    const other = inHand && kinds.length > 1 ? kinds[(kinds.indexOf(inHand) + 1) % kinds.length]! : null;
    if (other && this.first.swap && room.phase === "seeking" && !this.moments.card) {
      this.swapHintUntil ||= tnow + SWAP_HINT_MS;
      if (tnow > this.swapHintUntil) this.done("swap");
    }
    this.ctx.touchControls?.setItem(first && inHand ? { icon: ITEM_ICON[inHand], label: `item.${inHand}`, left: this.items.have[inHand]!, other: other && ITEM_ICON[other] } : null);
    this.ctx.touchControls?.setItemCooldown(inHand === "netgun" ? this.items.loading(now) : 0);
    const net = role === "hider" ? this.items.netted(now).find((h) => h.id === this.me) : undefined;
    const heldUntil = net?.until ?? (role === "hider" ? this.items.heldUntil(this.me, now) : null);
    // What is said while a card is up is read after it: they would lie on each other.
    if (mask?.disguised) this.moments.endCard();
    const card = this.moments.card;
    if (card) for (const f of this.feed) f.until = tnow + FEED_MS;
    this.feed = this.feed.filter((f) => f.until > tnow);
    this.hud.update(
      hudView({
        room,
        role,
        secondsLeft,
        now,
        nextSwingAt: this.nextSwingAt,
        feed: card ? [] : this.feed.map((f) => f.text),
        card,
        touch: this.ctx.touch,
        portrait: upright(this.ctx.touch),
        mouseLook: this.ctx.mouseLook(),
        newcomer: this.newcomer && !replay,
        first: this.first,
        other,
        mask,
        replay,
        cheese: this.hands.view?.delivered ?? null,
        hands,
        lamp,
        prank,
        echo,
        cage: cage && { ...cage, by: cage.by && displayName(room.players.find((p) => p.id === cage.by)) },
        items: kinds.map((kind) => ({ kind, left: this.items.have[kind]!, selected: kind === inHand, wait: kind === "netgun" ? this.items.loading(now) : 0 })),
        aim: this.aim(now),
        heldMs: heldUntil && heldUntil - now,
        heldByNet: net !== undefined,
        turningMs: Math.max(0, (this.turnedUntil() ?? 0) - now),
        last: !room.last || replay ? null : room.last === this.me ? "me" : "other",
        coins: this.purse?.coins ?? null,
      }),
    );
  }

  // ---- Disguise (spec hider-disguise) ----------------------------------------------------------

  /** Asks the server to turn me into the object nearby, or back. It decides; this only asks what could work, once. */
  private askMask(local: LocalPlayer, now: number): void {
    if (!this.mask || (this.maskAsked && now - this.maskAsked.at < 1000)) return;
    const on = !this.mask.prop;
    if (on && this.hands.loaded(this.me, now)) {
      this.maskError = { code: "carrying", until: performance.now() + MASK_ERROR_MS };
      return;
    }
    const next = on ? this.nearby(local.body.pos) : null;
    const no: MaskError | null = !on ? null : next === "nothingNear" ? next : this.mask.charges < 1 ? "noCharge" : next === "noRoom" ? next : null;
    if (no) {
      this.maskError = { code: no, until: performance.now() + MASK_ERROR_MS };
      return;
    }
    // The server judges by where it last saw me.
    this.forceUpload = true;
    this.upload(local, now);
    this.maskAsked = { at: now, slot: on ? (nearestSource(this.arena, local.body.pos)?.placement.slot ?? null) : null };
    this.send({ t: "mask", on });
  }

  private others(): PropBody[] {
    const out: PropBody[] = [];
    for (const r of this.remotes.values()) {
      const s = r.track.latest();
      if (s?.prop) out.push({ slot: s.prop.slot, pos: s.pos, turn: s.prop.turn });
    }
    return out;
  }

  private disguisedMap(slot: string, turn = 0): Collision {
    return disguisedCollision(this.arena, { slot, turn }, this.others());
  }

  /** What a disguise at `pos` would give. */
  private nearby(pos: Vec3): MaskHud["next"] {
    const s = nearestSource(this.arena, pos);
    if (!s) return "nothingNear";
    return bodyBlocked(this.disguisedMap(s.placement.slot).boxes, pos, BODY.mouse) ? "noRoom" : s.kind;
  }

  private maskHud(now: number, tnow: number): MaskHud | null {
    if (!this.mask || !this.local || this.myRole() !== "hider") return null;
    if (!this.maskNext || tnow - this.maskNext.at > MASK_LOOK_MS) this.maskNext = { at: tnow, next: this.nearby(this.local.body.pos) };
    if (this.maskError && tnow > this.maskError.until) this.maskError = null;
    // Up to the server's word a disguise that has run out still counts as one.
    return { charges: this.mask.charges, nextAt: this.mask.nextAt, disguised: this.mask.prop !== null, since: this.mask.since, next: this.maskNext.next, error: this.maskError?.code ?? null, first: !this.maskUsed };
  }

  // ---- Cheese (spec cheese-heist) --------------------------------------------------------------

  /** The pieces, the crumbs and the marks for this frame; remote carriers as they are drawn, at `shown`. */
  private drawCheese(shown: number): CheesePiece[] {
    const view = this.hands.view;
    const items: CheesePiece[] = [];
    const local = this.local;
    for (const p of view?.pieces ?? []) {
      if (p.by === undefined) items.push({ id: p.id, pos: p.pos, yaw: 0.5 + p.pos[0], carrier: null });
      else if (p.by === this.me) {
        // With the camera pressed against me I am not drawn, nor is what I hold: it would fill the view.
        if (local) items.push({ id: p.id, pos: local.drawPos(), yaw: local.yaw, carrier: { id: p.by, ground: local.body.onGround }, ...(this.rig.showsBody ? {} : { hidden: true }) });
      } else {
        const r = this.remotes.get(p.by);
        const pose = r && !r.track.stale(this.clock.now()) ? r.track.at(shown) : null;
        if (pose) items.push({ id: p.id, pos: pose.pos, yaw: pose.yaw, carrier: { id: p.by, ground: !pose.air } });
      }
    }
    this.ctx.world.cheese.update(items, performance.now());
    const holes = this.holesAhead();
    const eye = this.ctx.stage.camera.position;
    this.ctx.world.holes.update(holes, [eye.x, eye.y, eye.z], performance.now(), reducedMotion());
    const { engine, camera } = this.ctx.stage;
    const scale = engine.getHardwareScalingLevel();
    const marks = this.myRole() === "seeker" ? [...this.trapMarks(shown, this.clock.now()), ...this.echoMarks(this.clock.now()), ...this.cageMarks()] : [...this.cageMarks(), ...this.cheeseMarks(), ...this.holeMarks(holes)];
    const [width, height] = [engine.getRenderWidth() * scale, engine.getRenderHeight() * scale];
    this.marks.update(marks, camera, width, height, this.ctx.touch, holes.length && this.rig.showsBody ? local!.drawPos() : null, marks.length ? this.around.look(performance.now(), width, height) : undefined);
    return items;
  }

  /** With a piece in its paws a mouse sees where it can bring it. */
  private holesAhead(): readonly HoleAhead[] {
    if (this.local && this.myRole() === "hider" && this.hands.carrying(this.me)) return this.ahead.look(this.arena, this.local.body.pos, performance.now());
    this.ahead.reset();
    return [];
  }

  /** On top of the light at each hole, or at the edge of the screen. */
  private holeMarks(holes: readonly HoleAhead[]): Mark[] {
    const eye = this.ctx.stage.camera.position;
    const feet = this.local?.body.pos[1] ?? 0;
    return holes.map(({ id, pos: [x, y, z], way, nearest }) => ({ id, kind: "hole", at: [x, y + holeTop(Math.hypot(x - eye.x, y - eye.y, z - eye.z)), z], distance: way, keep: true, strong: nearest, rise: y - feet }));
  }

  /** A mouse knows where the cheese lies, until it has a piece in its paws. */
  private cheeseMarks(): Mark[] {
    const view = this.hands.view;
    const local = this.local;
    if (!view || !local || this.myRole() !== "hider" || this.hands.carrying(this.me)) return [];
    const at = local.body.pos;
    const far = (p: Vec3) => Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]);
    // The one my paws reach has the prompt instead. The nearest one shows which way to go also out of view.
    const free = view.pieces.filter((p) => p.by === undefined).sort((a, b) => far(a.pos) - far(b.pos));
    return free.filter((p) => p.id !== this.hands.near?.id).map((p, i) => ({ id: p.id, kind: "cheese", at: [p.pos[0], p.pos[1] + 0.3, p.pos[2]], distance: far(p.pos), keep: i === 0, rise: p.pos[1] - at[1] }));
  }

  /** Where the cage is: to a free mouse while a friend is in it, to the cat while the door creaks. */
  private cageMarks(): Mark[] {
    const site = this.arena.cage;
    const at = this.local?.body.pos;
    const role = this.myRole();
    if (!site || !at || this.room?.phase !== "seeking") return [];
    if (role === "seeker" ? this.cage.progress(this.clock.now()) === null : role !== "hider" || !this.inside() || this.cage.takes) return [];
    const [x, y, z] = site.pos;
    return [{ id: "cage", kind: "cage", at: [x, y + CAGE.height + 0.15, z], distance: Math.hypot(x - at[0], y - at[1], z - at[2]), keep: true, rise: y - at[1] }];
  }

  /** The traps and poppers for this frame, and the mice a popper shows me through the walls. */
  private drawItems(shown: number, now: number): void {
    const { traps, poppers, nets } = this.items.drawn(now);
    this.drawNets(nets, shown, now);
    this.ctx.world.items.update(traps, poppers, now, SNAPPED_MS);
    const seen = this.items.revealed(now);
    const mice = (seen?.ids ?? []).flatMap((id) => {
      const track = this.remotes.get(id)?.track;
      const pose = track && !track.stale(now) ? track.at(shown) : null;
      return pose ? [{ id, pos: pose.pos, yaw: pose.yaw }] : [];
    });
    this.ctx.world.items.reveal(mice, seen?.left ?? 0, ECONOMY.revealMs);
  }

  /** The nets, the mice under one, and the gun: before my eyes while it is in hand, or for a moment in the paw of the cat that shot. */
  private drawNets(nets: readonly FlyingNet[], shown: number, now: number): void {
    const view = this.ctx.world.netGun;
    const under = this.items.netted(now).flatMap(({ id, until }) => {
      if (id === this.me) return this.local && this.poseKnown ? [{ id, pos: this.local.drawPos(), yaw: this.local.yaw, left: until - now }] : [];
      const track = this.remotes.get(id)?.track;
      const pose = track && !track.stale(now) ? track.at(shown) : null;
      return pose ? [{ id, pos: pose.pos, yaw: pose.yaw, left: until - now }] : [];
    });
    view.update(this.arena, nets, under, now, this.myRole() === "hider" ? 0 : INTERP_DELAY_MS);
    const late = this.room?.light === "evening";
    // The last net has left the gun: it stays in the paw until the kick is over.
    const ago = now - this.items.shotAt;
    const inHand = this.items.selected === "netgun" ? this.items.have.netgun! : ago < GUN_AWAY_MS ? (this.items.have.netgun ?? 0) : null;
    const mine = this.myRole() === "seeker" && this.room?.phase === "seeking" && !this.fpNet?.busy ? inHand : null;
    view.hand(this.ctx.stage.camera, mine === null ? null : Math.min(mine, NET_GUN.shots), ago, late);
    this.fpNet?.setVisible(mine === null);
    const cat = this.myRole() === "seeker" ? undefined : [...this.remotes.values()].find((r) => r.kind === "cat");
    // From the shot on, like the net that leaves it; a swing needs the net.
    const since = now - this.items.shotAt;
    if (cat && since < GUN_SHOWN_MS && !(this.catSwungAt > this.items.shotAt)) view.paw(cat.avatar, Math.max(0, NET_GUN.shots - this.items.shots), late);
    else view.paw(null, 0, false);
  }

  /** What the net in my hand is aimed at: null without one. */
  private aim(now: number): AimHud | null {
    const local = this.local;
    if (!local || this.myRole() !== "seeker" || this.room?.phase !== "seeking") return null;
    if (this.items.selected !== "netgun") return "hoop";
    if (this.items.loading(now)) return "loading";
    const [x, y, z] = local.body.pos;
    const { ms } = netWay(this.arena, [x, y + CAT_EYE, z], local.yaw, -local.pitch);
    return ms >= (NET_GUN.range / NET_GUN.speed) * 1000 - 5 ? "far" : "ready";
  }

  /** What the echo shows the cat out of its view waits at the edge of the screen. */
  private echoMarks(now: number): Mark[] {
    const at = this.local?.body.pos;
    if (!at) return [];
    return this.echo.shown(now).map(({ id, pos, strength }) => ({ id, kind: "echo", at: pos, strength, distance: Math.hypot(pos[0] - at[0], pos[1] - at[1], pos[2] - at[2]), keep: true, edge: true, rise: pos[1] - at[1] }));
  }

  /** Over every mouse in a trap or under a net that the cat may know of. */
  private trapMarks(shown: number, now: number): Mark[] {
    const at = this.local?.body.pos;
    if (!at) return [];
    return this.items.held(now).flatMap(({ id, net }): Mark[] => {
      const p = this.remotes.get(id)?.track.at(shown)?.pos;
      return p ? [{ id: `held-${id}`, kind: net && net > now ? "tangled" : "trap", at: [p[0], p[1] + 0.65, p[2]], distance: Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]), keep: true }] : [];
    });
  }

  private handsHud(now: number, tnow: number): HandsHud | null {
    if (!this.hands.view || this.myRole() !== "hider") return null;
    return { carrying: this.hands.carrying(this.me), near: this.hands.near !== null, progress: this.hands.progress(now), failed: tnow < this.takeFailedUntil };
  }

  /** The player hears from where the camera is. */
  private listen(): void {
    const c = this.ctx.stage.camera;
    this.sounds.ear = { pos: [c.position.x, c.position.y, c.position.z], yaw: c.rotation.y };
  }

  /** The background of the rooms, from where the player listens; it ends with the round. */
  private playTone(): void {
    const t = performance.now();
    if (t - this.toneAt < TONE_MS) return;
    this.toneAt = t;
    const { ear } = this.sounds;
    this.tone.update(ear && this.inRound() ? levelsAt(this.arena, ear.pos) : {});
    const { room } = this;
    const now = this.clock.now();
    // Without a connection nobody says that the round is over: the music ends with its time, or with a page that is out for good.
    const { state } = this.socket;
    const live = state === "open" || state === "connecting" || state === "reconnecting";
    const k = live && room?.phase === "seeking" && inFinale(room.finaleAt, now) ? (now - room.finaleAt!) / finaleMs(room.seekingMs) : null;
    this.music.update(k !== null && k < 1 ? k : null);
  }

  /** No frames are drawn out of sight, so nothing would turn the sound down there or let go of the cage. */
  private readonly onHidden = (): void => {
    if (!document.hidden) return;
    this.tone.stop();
    this.music.stop();
    this.cage.letGo();
  };

  /** Ghosts see every player's name above the avatar, through walls (spec ghost-spectators). */
  private placeLabel(id: string, r: Remote, at: Vec3 | null): void {
    if (!at) {
      if (r.label) r.label.hidden = true;
      return;
    }
    const stage = this.ctx.stage;
    const engine = stage.engine;
    const head = new Vector3(at[0], at[1] + (r.kind === "cat" ? 1.15 : 0.5), at[2]);
    const p = Vector3.Project(head, Matrix.IdentityReadOnly, stage.scene.getTransformMatrix(), stage.camera.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight()));
    if (p.z < 0 || p.z > 1) {
      if (r.label) r.label.hidden = true;
      return;
    }
    if (!r.label) {
      r.label = h("span", { class: "name-label", text: displayName(this.room?.players.find((x) => x.id === id)) });
      this.labels.append(r.label);
    }
    const scale = engine.getHardwareScalingLevel();
    r.label.hidden = false;
    r.label.style.transform = `translate(${(p.x * scale).toFixed(1)}px, ${(p.y * scale).toFixed(1)}px) translate(-50%, -100%)`;
  }

  /** Remembers this frame as it was drawn. */
  private shoot(local: LocalPlayer, shown: number, now: number, cheese: CheesePiece[]): void {
    const others: Shot["others"] = [];
    for (const [id, r] of this.remotes) {
      const p = r.track.at(shown);
      if (p && !r.track.stale(now)) others.push({ id, kind: r.kind, pos: [...p.pos] as Vec3, yaw: p.yaw, speed: p.speed, air: p.air, look: r.disguise?.look ?? null });
    }
    this.shots.add({ t: performance.now(), now, me: { pos: local.drawPos(), yaw: local.yaw, speed: local.speed, air: !local.body.onGround, look: this.myDisguise?.look ?? null }, others, cheese });
  }

  /** My hoop is on its way to where I look; when it is down, the room hears where that was. */
  private hoop(local: LocalPlayer, now: number): void {
    if (this.myRole() !== "seeker" || this.room?.phase !== "seeking") return void (this.swingDown = null);
    const seen = now - INTERP_DELAY_MS;
    const mice = [...this.remotes.values()].flatMap((r) => {
      const pose = r.kind === "mouse" && !r.track.stale(now) ? r.track.at(seen) : null;
      return pose ? [(pose.prop && propBox(this.arena, { slot: pose.prop.slot, pos: pose.pos, turn: pose.prop.turn })) ?? pose.pos] : [];
    });
    const { far, meets, ground } = landing(this.arena, local.body.pos, local.yaw, -local.pitch, mice);
    this.fpNet?.aim(far);
    if (now < this.swingDown!) return;
    this.swingDown = null;
    this.forceUpload = true;
    this.upload(local, now, { pitch: -local.pitch, seen });
    if (meets || !ground) return;
    this.effects.dust(ground);
    this.sounds.at("land", ground, 0.7);
  }

  /** Sends my movement state when it changed, at most 10 times a second (spec realtime-sync). */
  private upload(local: LocalPlayer, now: number, aim?: SwingAim): void {
    const role = this.myRole();
    if (role !== "seeker" && role !== "hider" && role !== "caged" && role !== "ghost") return;
    const pos = local.body.pos;
    const last = this.lastSent;
    const turn = this.mask?.prop ? this.turner.turn : null;
    const moved = Math.hypot(pos[0] - last.pos[0], pos[1] - last.pos[1], pos[2] - last.pos[2]) > 1e-3 || Math.abs(local.yaw - last.yaw) > 0.01 || (turn !== null && Math.abs(turn - last.turn) > 1e-3);
    if (!this.forceUpload && (!moved || now - last.at < MOVE.uploadIntervalMs)) return;
    this.forceUpload = false;
    this.lastSent = { at: now, pos: [pos[0], pos[1], pos[2]], yaw: local.yaw, turn: turn ?? 0 };
    this.send({ t: "move", pos: [pos[0], pos[1], pos[2]], yaw: local.yaw, air: !local.body.onGround, ...(turn === null ? {} : { turn }), ...(aim ? { aim } : {}) });
  }
}

function phaseInRound(room: RoomView): boolean {
  return room.phase === "hiding" || room.phase === "seeking";
}

/** The sound of the round's end for this player: won, lost, or nothing for a watcher or a cut round. */
export function endCue(room: RoomView, me: string): "win" | "lose" | null {
  const r = room.results;
  const mine = r?.lines.find((l) => l.id === me);
  if (r?.mode === "infection" && mine && (r.outcome === "last" || r.outcome === "hiders")) return mine.won ? "win" : "lose";
  if (!r || !mine || (r.outcome !== "seeker" && r.outcome !== "hiders" && r.outcome !== "cheese")) return null;
  const won = mine.role === "seeker" ? r.outcome === "seeker" : r.outcome !== "seeker" && mine.caughtAt === null && !mine.forfeited;
  return won ? "win" : "lose";
}

/** The sparks of a change of shape: warm paper, not a player's colour. */
const MASK_SPARKS = new Color3(0.9, 0.62, 0.2);

function remembered(key: string): boolean {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function remember(key: string): void {
  try {
    localStorage.setItem(key, "1");
  } catch {
    // No storage: the longer prompt shows again next time.
  }
}

function paletteOf(color: number): number {
  return (PALETTE as readonly number[])[color] ?? 0xffffff;
}

function emptyRoom(): RoomView {
  return { code: "", phase: "lobby", round: 0, deadline: null, seekingMs: 0, players: [], settings: { bots: 0, difficulty: "normal", botsSeek: false, seekerMode: "turns", solo: false }, results: null, map: "", nextMap: "", light: "day", nextLight: "day", starting: false };
}
