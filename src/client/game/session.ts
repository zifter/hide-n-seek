// One room on the client (rebuild-on-babylon 5.3, 5.4; spec realtime-sync): the socket, the local
// player predicted with the shared `step()`, remote players interpolated from snapshots, the HUD in
// a round, and the lobby and results screens between rounds. Caught mice fly as ghosts.
import { MOVE, NET, PALETTE } from "../../shared/constants";
import type { Vec3 } from "../../shared/geom";
import type { ClientMsg, PlayerView, Role, RoomView, ServerMsg } from "../../shared/protocol";
import type { InputSource } from "../input/input";
import { ServerClock } from "../net/clock";
import { RoomSocket, type ConnState, type JoinInfo } from "../net/socket";
import { createAvatar, type Avatar } from "../scene/avatar";
import { placeCamera } from "../scene/camera";
import { createFirstPersonNet, type FirstPersonNet } from "../scene/fp-net";
import type { Stage } from "../scene/stage";
import type { World } from "../scene/world";
import { h } from "../ui/dom";
import { Hud } from "../ui/hud/hud";
import { hudView } from "../ui/hud/view";
import { t, tNotice } from "../ui/i18n";
import { displayName, renderConn } from "../ui/panels";
import { renderLobby } from "../ui/screens/lobby";
import { renderPause } from "../ui/screens/pause";
import { renderResults } from "../ui/screens/results";
import { INTERP_DELAY_MS, Track } from "./interp";
import { LocalPlayer, type LocalRole } from "./local-player";

export interface SessionContext {
  stage: Stage;
  world: World;
  /** The overlay root for this session's screens. */
  root: HTMLElement;
  input: InputSource;
  botsAvailable: boolean;
  touch: boolean;
  /** Leaves the room (back to the title). */
  leave(): void;
  /** Solo rooms: open the solo panel in "change settings" mode. */
  changeSolo?(room: RoomView, send: (m: ClientMsg) => void): void;
  /** Opens the settings sheet. */
  openSettings(): void;
}

interface Remote {
  avatar: Avatar;
  track: Track;
  kind: "mouse" | "cat";
}

const FEED_MS = 4000;

export class GameSession {
  readonly socket: RoomSocket;
  readonly clock = new ServerClock();
  room: RoomView | null = null;
  me = "";
  private local: LocalPlayer | null = null;
  private myAvatar: Avatar | null = null;
  private fpNet: FirstPersonNet | null = null;
  private remotes = new Map<string, Remote>();
  private hud = new Hud();
  private screen = h("div", { class: "panel-layer" });
  private conn = h("div", { class: "conn", hidden: true });
  private pauseRoot = h("div", { class: "pause-layer", hidden: true });
  private stopPause: (() => void) | null = null;
  private stopResults: (() => void) | null = null;
  private feed: { text: string; until: number }[] = [];
  private lastSent = { at: 0, pos: [0, 0, 0] as Vec3, yaw: 0 };
  private forceUpload = false;
  private nextSwingAt = 0;
  private copied = false;
  private lastPhase = "";
  private lastRole: Role = "none";
  private obs: unknown;
  private onKey = (e: KeyboardEvent) => {
    if (e.code === "Escape" && this.inRound()) this.togglePause();
  };

  constructor(
    private readonly ctx: SessionContext,
    readonly code: string,
    join: JoinInfo,
  ) {
    ctx.root.append(this.screen, this.hud.el, this.conn, this.pauseRoot);
    this.socket = new RoomSocket(code, join, (m) => this.onMessage(m), (s) => this.onConn(s));
    this.obs = ctx.stage.scene.onBeforeRenderObservable.add(() => this.frame());
    window.addEventListener("keydown", this.onKey);
  }

  dispose(): void {
    this.socket.close();
    this.ctx.stage.scene.onBeforeRenderObservable.remove(this.obs as never);
    window.removeEventListener("keydown", this.onKey);
    this.stopPause?.();
    this.stopResults?.();
    this.clearWorld();
    this.screen.remove();
    this.hud.el.remove();
    this.conn.remove();
    this.pauseRoot.remove();
  }

  private send(m: ClientMsg): void {
    this.socket.send(m);
  }

  private inRound(): boolean {
    return this.room?.phase === "hiding" || this.room?.phase === "seeking";
  }

  private myView(): PlayerView | undefined {
    return this.room?.players.find((p) => p.id === this.me);
  }

  private myRole(): Role {
    return this.myView()?.role ?? "none";
  }

  // ---- Messages ------------------------------------------------------------------------------

  private onMessage(m: ServerMsg): void {
    switch (m.t) {
      case "welcome":
        this.me = m.you;
        this.clock.sample(m.now);
        this.applyRoom(m.room);
        for (const s of m.states) this.remote(s.id)?.track.reset(m.now, s.pos, s.yaw);
        return;
      case "room":
        this.clock.sample(m.now);
        this.applyRoom(m.room);
        return;
      case "snap": {
        this.clock.sample(m.now);
        for (const s of m.states) this.remote(s.id)?.track.push(m.now, s.pos, s.yaw, s.air);
        return;
      }
      case "swing":
        if (m.id !== this.me) this.remotes.get(m.id)?.avatar.swing();
        return;
      case "catch": {
        const names = m.ids.map((id) => displayName(this.room?.players.find((p) => p.id === id))).join(", ");
        this.say(m.ids.includes(this.me) ? t("notice.caughtYou") : tNotice("caught", { names, n: m.left }));
        if (m.by === this.me) this.nextSwingAt = this.clock.now() + NET.swingMs;
        return;
      }
      case "correct":
        this.local?.teleport(m.pos, m.yaw);
        this.lastSent = { at: 0, pos: m.pos, yaw: m.yaw ?? this.local?.yaw ?? 0 };
        return;
      case "resync":
        this.forceUpload = true;
        return;
      case "notice": {
        const text = tNotice(m.code, m.params);
        if (text) this.say(text);
        return;
      }
      case "error":
        if (m.code === "rate_limited") this.say(t("bots.rateLimited"));
        else if (m.code === "not_allowed") this.say(t("hint.notAllowed"));
        return;
    }
  }

  private say(text: string): void {
    this.feed.push({ text, until: performance.now() + FEED_MS });
    if (this.feed.length > 4) this.feed.shift();
  }

  private onConn(s: ConnState): void {
    renderConn(this.conn, s, {
      playHere: () => this.socket.takeOver(),
      reload: () => location.reload(),
      toStart: () => this.ctx.leave(),
    });
  }

  // ---- Room state ----------------------------------------------------------------------------

  private applyRoom(room: RoomView): void {
    const prevPhase = this.lastPhase;
    this.room = room;
    const role = this.myRole();
    const phase = room.phase;
    if (phase === "hiding" || phase === "seeking") {
      if (prevPhase !== "hiding" && prevPhase !== "seeking") this.enterRound();
      if (role !== this.lastRole) this.setLocalRole(role);
      if (this.local) this.local.frozen = role === "seeker" && phase === "hiding";
      this.screen.hidden = true;
    } else {
      if (prevPhase === "hiding" || prevPhase === "seeking") this.clearWorld();
      this.closePause();
      this.screen.hidden = false;
      this.renderScreen();
    }
    // Remote avatars follow the roles (a caught mouse becomes a ghost).
    for (const [id, r] of this.remotes) {
      const p = room.players.find((x) => x.id === id);
      if (!p || p.role === "none" || p.role === "spectator") {
        r.avatar.dispose();
        this.remotes.delete(id);
      } else r.avatar.setGhost(p.role === "ghost");
    }
    this.lastPhase = phase;
    this.lastRole = role;
  }

  private renderScreen(): void {
    const room = this.room;
    if (!room) return;
    this.stopResults?.();
    this.stopResults = null;
    if (room.phase === "lobby") {
      renderLobby(this.screen, room, this.me, this.ctx.botsAvailable, {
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
      }, this.copied);
    } else if (room.phase === "results") {
      this.stopResults = renderResults(this.screen, room, this.me, this.ctx.botsAvailable, {
        next: () => this.send({ t: "start" }),
        lobby: () => this.send({ t: "toLobby" }),
        send: (m) => this.send(m),
        changeSettings: room.settings.solo && this.ctx.changeSolo ? () => this.ctx.changeSolo!(room, (m) => this.send(m)) : undefined,
        autoNextIn: () => (this.room?.results?.autoNextAt ? this.clock.secondsTo(this.room.results.autoNextAt) : null),
      });
    }
  }

  private enterRound(): void {
    this.clearWorld();
    this.feed = [];
    this.nextSwingAt = 0;
  }

  /** The local body for my role in this round. */
  private setLocalRole(role: Role): void {
    const map = this.ctx.world.map;
    const lr: LocalRole | null = role === "seeker" ? "cat" : role === "hider" ? "mouse" : role === "ghost" ? "ghost" : null;
    this.myAvatar?.dispose();
    this.myAvatar = null;
    this.fpNet?.dispose();
    this.fpNet = null;
    if (!lr) {
      this.local = null;
      return;
    }
    const from = this.local?.body.pos ?? (lr === "cat" ? map.catSpawn.pos : map.mouseSpawns[0]!);
    if (!this.local) this.local = new LocalPlayer(lr, from, lr === "cat" ? map.catSpawn.yaw : 0);
    else {
      this.local.setRole(lr);
      // A caught mouse rises a little as a ghost where it was caught.
      if (lr === "ghost") this.local.teleport([from[0], from[1] + 0.4, from[2]]);
    }
    const color = this.myView()?.color ?? 0;
    if (lr === "mouse") this.myAvatar = createAvatar(this.ctx.stage.scene, "mouse", paletteOf(color), this.ctx.world.lighting, "me");
    if (lr === "cat") this.fpNet = createFirstPersonNet(this.ctx.stage.scene, this.ctx.stage.camera);
    this.forceUpload = true;
    this.lastRole = role;
  }

  private remote(id: string): Remote | null {
    if (id === this.me) return null;
    const p = this.room?.players.find((x) => x.id === id);
    if (!p) return null;
    const kind = p.role === "seeker" ? "cat" : "mouse";
    let r = this.remotes.get(id);
    if (r && r.kind !== kind) {
      r.avatar.dispose();
      this.remotes.delete(id);
      r = undefined;
    }
    if (!r) {
      r = { avatar: createAvatar(this.ctx.stage.scene, kind, paletteOf(p.color), this.ctx.world.lighting, `p-${id}`), track: new Track(), kind };
      r.avatar.setGhost(p.role === "ghost");
      this.remotes.set(id, r);
    }
    return r;
  }

  private clearWorld(): void {
    for (const r of this.remotes.values()) r.avatar.dispose();
    this.remotes.clear();
    this.myAvatar?.dispose();
    this.myAvatar = null;
    this.fpNet?.dispose();
    this.fpNet = null;
    this.local = null;
    this.lastRole = "none";
  }

  // ---- Pause ---------------------------------------------------------------------------------

  private togglePause(): void {
    if (!this.pauseRoot.hidden) return this.closePause();
    this.pauseRoot.hidden = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.stopPause = renderPause(this.pauseRoot, {
      resume: () => this.closePause(),
      settings: () => this.ctx.openSettings(),
      leave: () => this.ctx.leave(),
      secondsLeft: () => (this.room?.deadline ? this.clock.secondsTo(this.room.deadline) : null),
      role: () => this.myRole(),
      touch: this.ctx.touch,
    });
  }

  private closePause(): void {
    this.stopPause?.();
    this.stopPause = null;
    this.pauseRoot.hidden = true;
    this.pauseRoot.replaceChildren();
  }

  // ---- Frame ---------------------------------------------------------------------------------

  private frame(): void {
    const stage = this.ctx.stage;
    const dt = Math.min(0.1, stage.engine.getDeltaTime() / 1000);
    const input = this.ctx.input.read();
    const room = this.room;
    const now = this.clock.now();
    const map = this.ctx.world.map;
    if (!room || !this.inRound()) {
      this.hud.update(hudView({ room: room ?? emptyRoom(), role: "none", secondsLeft: 0, now, nextSwingAt: 0, feed: [], touch: this.ctx.touch, portrait: false }));
      return;
    }
    const paused = !this.pauseRoot.hidden;
    const local = this.local;
    if (local) {
      if (paused) local.update(dt, { moveX: 0, moveZ: 0, lookYaw: 0, lookPitch: 0, jump: false, action: false, up: false, down: false }, map);
      else local.update(dt, input, map);
      const role = this.myRole();
      if (!paused && input.action && role === "seeker" && room.phase === "seeking" && now >= this.nextSwingAt) {
        this.send({ t: "swing", yaw: local.yaw });
        this.fpNet?.swing();
        this.nextSwingAt = now + NET.missCooldownMs;
      }
      this.fpNet?.update(dt);
      const p = local.drawPos();
      this.myAvatar?.setPose(p, local.yaw, local.speed, !local.body.onGround);
      placeCamera(stage.camera, local.role, p, local.yaw, local.pitch, map.boxes);
      this.upload(local, now);
    } else {
      // Watching: follow the cat from above its shoulder.
      const cat = [...this.remotes.values()].find((r) => r.kind === "cat");
      const pose = cat?.track.at(now - INTERP_DELAY_MS);
      if (pose) placeCamera(stage.camera, "mouse", [pose.pos[0], pose.pos[1] + 0.6, pose.pos[2]], pose.yaw, 0.35, map.boxes);
    }
    for (const [, r] of this.remotes) {
      const pose = r.track.at(now - INTERP_DELAY_MS);
      const visible = !!pose && !r.track.stale(now);
      r.avatar.setVisible(visible);
      if (pose && visible) r.avatar.setPose(pose.pos, pose.yaw, pose.speed, pose.air);
    }
    const tnow = performance.now();
    this.feed = this.feed.filter((f) => f.until > tnow);
    this.hud.update(
      hudView({
        room,
        role: this.myRole(),
        secondsLeft: room.deadline ? this.clock.secondsTo(room.deadline) : 0,
        now,
        nextSwingAt: this.nextSwingAt,
        feed: this.feed.map((f) => f.text),
        touch: this.ctx.touch,
        portrait: this.ctx.touch && innerHeight > innerWidth,
      }),
    );
  }

  /** Sends my movement state when it changed, at most 10 times a second (spec realtime-sync). */
  private upload(local: LocalPlayer, now: number): void {
    const role = this.myRole();
    if (role !== "seeker" && role !== "hider" && role !== "ghost") return;
    const pos = local.body.pos;
    const last = this.lastSent;
    const moved = Math.hypot(pos[0] - last.pos[0], pos[1] - last.pos[1], pos[2] - last.pos[2]) > 1e-3 || Math.abs(local.yaw - last.yaw) > 0.01;
    if (!this.forceUpload && (!moved || now - last.at < MOVE.uploadIntervalMs)) return;
    this.forceUpload = false;
    this.lastSent = { at: now, pos: [pos[0], pos[1], pos[2]], yaw: local.yaw };
    this.send({ t: "move", pos: [pos[0], pos[1], pos[2]], yaw: local.yaw, air: !local.body.onGround });
  }
}

function paletteOf(color: number): number {
  return (PALETTE as readonly number[])[color] ?? 0xffffff;
}

function emptyRoom(): RoomView {
  return { code: "", phase: "lobby", round: 0, deadline: null, seekingMs: 0, players: [], settings: { bots: 0, difficulty: "normal", botsSeek: false, seekerMode: "turns", solo: false }, results: null };
}
