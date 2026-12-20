// M4 gameplay features on the client as Game plugins: cheese (cheese-heist), prank animations
// (ghost-spectators) and seeker items (room-economy).
import * as THREE from "three";
import { CHEESE, ECONOMY, ITEM_KINDS, PRANK, type ItemKind } from "../../shared/constants";
import { doorArt } from "../../shared/art/placement";
import { HOUSE, type Vec3 } from "../../shared/map";
import { SNAP_FLAG, type CheeseView, type RoomView, type ServerMsg } from "../../shared/protocol";
import type { PrankAnim } from "../../shared/volatile";
import { t, type MessageKey } from "../i18n";
import { CheeseHold } from "../input/cheese";
import type { Game, GamePlugin } from "./game";
import { cheeseMesh } from "./scene";
import { shopPanel } from "../ui/shop";
import { clear as clearEl, h as hEl } from "../ui/dom";

// ---- Cheese ------------------------------------------------------------------------------------

interface Crumb {
  mesh: THREE.Mesh;
  born: number;
}

export class CheesePlugin implements GamePlugin {
  private g!: Game;
  private pieces = new Map<string, CheeseView>();
  private meshes = new Map<string, THREE.Mesh>();
  private hold = new CheeseHold();
  private holdStart: Vec3 | null = null;
  private crumbs: Crumb[] = [];
  private lastCrumb = new Map<string, number>();
  private crumbGeo = new THREE.SphereGeometry(0.025, 5, 4);
  private crumbMat = new THREE.MeshBasicMaterial({ color: 0xf2c43c, transparent: true });

  attach(game: Game): void {
    this.g = game;
  }

  private setPieces(list: CheeseView[]): void {
    const seen = new Set<string>();
    for (const c of list) {
      seen.add(c.id);
      this.pieces.set(c.id, c);
    }
    for (const id of [...this.pieces.keys()]) if (!seen.has(id)) this.pieces.delete(id);
    this.sync();
  }

  private sync(): void {
    const me = this.g.room?.self.id;
    for (const [id, c] of this.pieces) {
      let m = this.meshes.get(id);
      const show = (c.state === "home" || c.state === "dropped") && !!c.pos;
      if (show && !m) {
        m = (this.g.kit()?.cheese() as THREE.Mesh | undefined) ?? cheeseMesh();
        this.g.parts.scene.add(m);
        this.meshes.set(id, m);
      }
      if (m) {
        m.visible = show;
        if (show) m.position.set(c.pos![0], c.pos![1], c.pos![2]);
      }
    }
    for (const [id, m] of this.meshes) {
      if (!this.pieces.has(id)) {
        m.removeFromParent();
        this.meshes.delete(id);
      }
    }
    this.g.carrying = [...this.pieces.values()].some((c) => c.state === "carried" && c.carrier === me);
  }

  message(msg: ServerMsg): void {
    switch (msg.t) {
      case "welcome":
        this.setPieces(msg.cheese);
        break;
      case "snapshot":
        this.setPieces(msg.cheese);
        break;
      case "cheeseEvent": {
        const c = this.pieces.get(msg.piece);
        if (c) {
          if (msg.kind === "pickup") Object.assign(c, { state: "carried", carrier: msg.by, pos: null });
          if (msg.kind === "drop") Object.assign(c, { state: "dropped", carrier: null, pos: msg.pos });
          if (msg.kind === "return") Object.assign(c, { state: "home", carrier: null, pos: msg.pos ?? c.pos });
          if (msg.kind === "deliver") Object.assign(c, { state: "delivered", carrier: null, pos: null });
          this.sync();
        }
        if (msg.kind === "drop" && msg.pos) this.g.effects.poof(msg.pos, 10, 300);
        break;
      }
      default:
        break;
    }
  }

  room(room: RoomView): void {
    if (room.phase !== "seeking") {
      this.pieces.clear();
      this.sync();
      for (const c of this.crumbs) c.mesh.removeFromParent();
      this.crumbs = [];
      this.hold.release();
    }
  }

  /** Nearest free piece within pickup range of the local player. */
  private pieceInRange(): string | null {
    const p = this.g.me.state.pos;
    let best: string | null = null;
    let bestD: number = CHEESE.pickupRange;
    for (const c of this.pieces.values()) {
      if ((c.state !== "home" && c.state !== "dropped") || !c.pos) continue;
      const d = Math.hypot(c.pos[0] - p[0], c.pos[1] - p[1], c.pos[2] - p[2]);
      if (d <= bestD) {
        bestD = d;
        best = c.id;
      }
    }
    return best;
  }

  frame(dt: number, edges: Set<string>): void {
    const g = this.g;
    const now = performance.now();
    const hider = g.role === "hider" && g.room?.phase === "seeking";
    if (hider && !g.paused) {
      if (edges.has("cheeseDown")) {
        const a = this.hold.press(now, g.carrying, g.myDisguise() ? null : this.pieceInRange());
        if (a) {
          g.send({ v: 2, ...a } as never);
          if (a.t === "takeStart") this.holdStart = [...g.me.state.pos] as Vec3;
        }
      }
      if (edges.has("cheeseUp")) {
        const a = this.hold.release();
        if (a) g.send({ v: 2, ...a } as never);
      }
      const moved = this.holdStart ? Math.hypot(g.me.state.pos[0] - this.holdStart[0], g.me.state.pos[2] - this.holdStart[2]) > CHEESE.stillness : false;
      const a = this.hold.update(now, g.input.cheese, moved);
      if (a) g.send({ v: 2, ...a } as never);
      g.touch.setButtonLabel("cheese", g.carrying ? t("touch.drop") : t("touch.cheese"));
      g.touch.setButtonState("cheese", { progress: this.hold.progress(now), disabled: !g.carrying && !this.pieceInRange() });
      g.hudCheese = { carrying: g.carrying, inRange: !!this.pieceInRange(), progress: this.hold.progress(now) };
      if (!g.touchMode) {
        if (g.carrying) g.contextHint = t("hint.drop");
        else if (this.pieceInRange() && !g.myDisguise()) g.contextHint = t("hint.take");
      }
    } else if (this.hold.taking) {
      const a = this.hold.release();
      if (a) g.send({ v: 2, ...a } as never);
    }
    if (!hider) g.hudCheese = undefined;
    // Spin the pieces a little so they catch the eye.
    for (const m of this.meshes.values()) m.rotation.y += dt * 0.8;
    this.updateCrumbs(now);
  }

  /** Crumb trail: spawned every 0.4 s behind every carrier this client can see, fading in 8 s. */
  private updateCrumbs(now: number): void {
    const g = this.g;
    const carriers: [string, Vec3][] = [];
    for (const [id, r] of g.remoteStates()) if (r.last[9]) carriers.push([id, r.avatar.root.position.toArray() as Vec3]);
    if (g.carrying) carriers.push([g.room?.self.id ?? "me", g.me.state.pos]);
    for (const [id, pos] of carriers) {
      if (now - (this.lastCrumb.get(id) ?? 0) < CHEESE.crumbIntervalMs) continue;
      this.lastCrumb.set(id, now);
      const mesh = new THREE.Mesh(this.crumbGeo, this.crumbMat.clone());
      mesh.position.set(pos[0] + (Math.random() - 0.5) * 0.1, pos[1] + 0.02, pos[2] + (Math.random() - 0.5) * 0.1);
      g.parts.scene.add(mesh);
      this.crumbs.push({ mesh, born: now });
    }
    this.crumbs = this.crumbs.filter((c) => {
      const k = (now - c.born) / CHEESE.crumbLifeMs;
      if (k >= 1) {
        c.mesh.removeFromParent();
        (c.mesh.material as THREE.Material).dispose();
        return false;
      }
      (c.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - k;
      return true;
    });
  }
}

// ---- Prank animations ------------------------------------------------------------------------------

interface ObjAnim {
  anim: PrankAnim;
  startAt: number; // server time
}

/** Pose of an animated object at time `ms` since the animation start. Pure (tested). */
export function prankPose(anim: PrankAnim, ms: number): { tilt: number; swing: number; light: number; fallen: boolean } {
  const none = { tilt: 0, swing: 0, light: 1, fallen: false };
  if (ms < 0) return none;
  switch (anim) {
    case "wobble": {
      if (ms > PRANK.propWobbleMs) return none;
      const k = ms / PRANK.propWobbleMs;
      return { ...none, tilt: Math.sin(k * Math.PI * 6) * ((PRANK.wobbleDeg * Math.PI) / 180) * (1 - k) };
    }
    case "fall": {
      const up = PRANK.propFallMs + PRANK.fallenResetMs;
      if (ms >= up) return none;
      if (ms <= PRANK.propFallMs) {
        const k = ms / PRANK.propFallMs;
        const bounce = k > 0.8 ? Math.sin(((k - 0.8) / 0.2) * Math.PI) * 0.12 : 0;
        return { ...none, tilt: (Math.PI / 2) * Math.min(1, k * 1.15) - bounce, fallen: true };
      }
      return { ...none, tilt: Math.PI / 2, fallen: true };
    }
    case "swing": {
      if (ms > PRANK.doorSwingMs) return none;
      const k = ms / PRANK.doorSwingMs;
      return { ...none, swing: Math.sin(k * Math.PI) * ((PRANK.doorSwingDeg * Math.PI) / 180) };
    }
    case "flicker": {
      if (ms > PRANK.lampFlickerMs) return none;
      const pattern = [1, 0, 1, 0, 0, 1, 0.3, 1, 0, 1];
      return { ...none, light: pattern[Math.floor((ms / PRANK.lampFlickerMs) * pattern.length)] ?? 1 };
    }
    case "snap":
      return none;
  }
}

export class PrankPlugin implements GamePlugin {
  private g!: Game;
  private anims = new Map<string, ObjAnim>();

  attach(game: Game): void {
    this.g = game;
  }

  message(msg: ServerMsg): void {
    if (msg.t === "welcome") {
      this.anims.clear();
      for (const o of msg.objects) this.anims.set(o.id, { anim: o.anim, startAt: o.startAt });
    }
    if (msg.t === "objectEvent") this.anims.set(msg.id, { anim: msg.anim, startAt: msg.startAt });
    if (msg.t === "phase" && msg.phase === "hiding") this.reset();
  }

  private reset(): void {
    this.anims.clear();
    this.apply(this.g.serverNow(), true);
  }

  frame(): void {
    this.apply(this.g.serverNow(), false);
    const g = this.g;
    if (g.role === "ghost" && g.room) {
      const wait = Math.ceil((g.room.self.prankReadyAt - g.serverNow()) / 1000);
      if (wait > 0 && !g.contextHint) g.contextHint = t("hud.prankIn", { s: wait });
    }
  }

  private apply(serverNow: number, all: boolean): void {
    const parts = this.g.parts;
    const ids = all ? [...parts.props.keys(), ...parts.doors.keys(), ...parts.lamps.keys()] : [...this.anims.keys()];
    for (const id of ids) {
      const a = this.anims.get(id);
      const pose = a ? prankPose(a.anim, serverNow - a.startAt) : prankPose("wobble", -1);
      const prop = parts.props.get(id);
      if (prop) {
        const child = prop.children[0];
        if (child) child.rotation.z = pose.tilt;
      }
      const door = parts.doors.get(id);
      if (door) {
        const d = this.g.map.doors.find((x) => x.id === id);
        // A closed door (gate) only rattles in its frame; an open one swings.
        if (d) door.rotation.y = d.closed ? (d.closedYaw ?? 0) + d.swingSign * pose.swing * 0.08 : doorArt(d).yaw + d.swingSign * pose.swing;
      }
      const lamp = parts.lamps.get(id);
      if (lamp) {
        (lamp.mesh.material as THREE.MeshBasicMaterial).color?.setHex(pose.light > 0.5 ? 0xfff2c0 : 0x4a4636);
        const pool = lamp.light as THREE.Mesh | null;
        if (pool && (pool as THREE.Mesh).isMesh) (pool.material as THREE.MeshBasicMaterial).opacity = pose.light > 0.5 ? 1 : 0.15;
      }
      if (a && !pose.fallen && serverNow - a.startAt > PRANK.lampFlickerMs + PRANK.propFallMs + PRANK.fallenResetMs) this.anims.delete(id);
    }
  }
}

// ---- Seeker items, traps, poppers, reveals ------------------------------------------------------------

interface Flight {
  mesh: THREE.Mesh;
  from: Vec3;
  to: Vec3;
  start: number;
  land: number;
}

export class ItemsPlugin implements GamePlugin {
  private g!: Game;
  private traps = new Map<string, THREE.Object3D>();
  private flights = new Map<string, Flight>();
  /** Reveal silhouettes keyed by hider id: a newer reveal of the same hider replaces the old one. */
  private reveals = new Map<string, { mesh: THREE.Object3D; until: number }>();
  private markers = new Map<string, THREE.Sprite>();
  selected: ItemKind = "mousetrap";

  attach(game: Game): void {
    this.g = game;
  }

  private trapMesh(pos: Vec3): THREE.Object3D {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.12), new THREE.MeshLambertMaterial({ color: 0xa27a4a }));
    base.position.y = 0.01;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.012), new THREE.MeshLambertMaterial({ color: 0xbbbbbb }));
    bar.position.set(0, 0.03, 0.04);
    g.add(base, bar);
    g.position.set(pos[0], pos[1], pos[2]);
    this.g.parts.scene.add(g);
    return g;
  }

  message(msg: ServerMsg): void {
    const g = this.g;
    switch (msg.t) {
      case "welcome":
        // A (re)join may have missed pops, triggers and reveal ends: drop every transient effect
        // and rebuild traps from the authoritative list.
        this.clear();
        for (const tr of msg.traps) this.traps.set(tr.id, this.trapMesh(tr.pos));
        break;
      case "itemEvent":
        if (msg.kind === "trapPlaced" && msg.pos) this.traps.set(msg.id, this.trapMesh(msg.pos));
        if (msg.kind === "trapTriggered" || msg.kind === "trapDisarmed" || msg.kind === "trapGone") {
          this.traps.get(msg.id)?.removeFromParent();
          this.traps.delete(msg.id);
          if (msg.pos) g.effects.poof(msg.pos, 8, 250);
        }
        if (msg.kind === "popperThrown" && msg.pos && msg.to) {
          const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshLambertMaterial({ color: 0xe04f8a }));
          g.parts.scene.add(mesh);
          this.flights.set(msg.id, { mesh, from: msg.pos, to: msg.to, start: msg.at, land: msg.landAt ?? msg.at + ECONOMY.popperFlightMs });
        }
        if (msg.kind === "popperPopped") {
          const f = this.flights.get(msg.id);
          f?.mesh.removeFromParent();
          this.flights.delete(msg.id);
          if (msg.pos) g.effects.poof(msg.pos, 40, 600);
        }
        break;
      case "reveal": {
        msg.ids.forEach((id, i) => {
          const p = msg.pos[i];
          if (!p) return;
          this.reveals.get(id)?.mesh.removeFromParent();
          const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.05, 3, 8), new THREE.MeshBasicMaterial({ color: 0xff4d4d, transparent: true, opacity: 0.7, depthTest: false }));
          m.renderOrder = 20;
          m.position.set(p[0], p[1] + 0.18, p[2]);
          g.parts.scene.add(m);
          this.reveals.set(id, { mesh: m, until: msg.until });
        });
        break;
      }
      case "phase":
        if (msg.phase !== "seeking") this.clear();
        break;
      case "error":
        if (msg.code === "item_failed") g.showHint(t(`item.err.${String(msg.params?.reason ?? "not_allowed")}` as MessageKey));
        break;
      default:
        break;
    }
  }

  private clear(): void {
    for (const tr of this.traps.values()) tr.removeFromParent();
    this.traps.clear();
    for (const f of this.flights.values()) f.mesh.removeFromParent();
    this.flights.clear();
    for (const r of this.reveals.values()) r.mesh.removeFromParent();
    this.reveals.clear();
    for (const m of this.markers.values()) m.removeFromParent();
    this.markers.clear();
  }

  /** Items the seeker still has this round. */
  available(room: RoomView | null): ItemKind[] {
    const it = room?.self.items;
    if (!it) return [];
    return (["mousetrap", "popper"] as const).filter((k) => it[k] - it.used[k] > 0);
  }

  frame(_dt: number, edges: Set<string>, itemSelect: number | null): void {
    const g = this.g;
    const room = g.room;
    const serverNow = g.serverNow();
    const avail = this.available(room);
    const seeker = g.role === "seeker" && g.isPlaying();
    if (avail.length && !avail.includes(this.selected)) this.selected = avail[0]!;
    if (seeker && itemSelect !== null && avail.length) {
      if (itemSelect > 100) {
        const k = ITEM_KINDS[itemSelect - 101];
        if (k && avail.includes(k)) this.selected = k;
      } else {
        const i = avail.indexOf(this.selected);
        this.selected = avail[(i + itemSelect + avail.length) % avail.length]!;
      }
    }
    if (seeker && edges.has("itemUse") && avail.length && !g.paused) {
      g.send({ v: 2, t: "useItem", item: this.selected, yaw: g.me.yaw, pitch: g.me.pitch });
    }
    g.touch.setItemVisible(seeker && avail.length > 0);
    if (!seeker || !avail.length) g.hudItem = null;
    if (seeker && avail.length) {
      const left = room!.self.items![this.selected as "mousetrap" | "popper"] - room!.self.items!.used[this.selected as "mousetrap" | "popper"];
      const label = t("item.hud", { item: t(`item.${this.selected}` as MessageKey), n: left });
      g.touch.setButtonLabel("item", label);
      g.hudItem = { kind: this.selected, left };
      if (!g.touchMode && !g.contextHint && room?.phase === "seeking") g.contextHint = t("hint.useItem", { item: label });
    }
    // Popper flights (a flight whose pop we never heard about expires on its own)
    for (const [id, f] of this.flights) {
      if (serverNow > f.land + ECONOMY.popperFuseMs + 2000) {
        f.mesh.removeFromParent();
        this.flights.delete(id);
        continue;
      }
      const k = Math.min(1, Math.max(0, (serverNow - f.start) / (f.land - f.start)));
      const arc = Math.sin(k * Math.PI) * 1.2;
      f.mesh.position.set(f.from[0] + (f.to[0] - f.from[0]) * k, f.from[1] + (f.to[1] - f.from[1]) * k + arc, f.from[2] + (f.to[2] - f.from[2]) * k);
    }
    // Reveal silhouettes expire
    for (const [id, r] of this.reveals) {
      if (serverNow >= r.until) {
        r.mesh.removeFromParent();
        this.reveals.delete(id);
        continue;
      }
      // Follow the hider for the reveal duration (the seeker receives their snapshots while seeking).
      const remote = g.remoteStates().get(id);
      if (remote) {
        const p = remote.avatar.root.position;
        r.mesh.position.set(p.x, p.y + 0.18, p.z);
      }
    }
    // Trap markers above held hiders (sent only to those who may see them; the seeker sees them)
    for (const [id, r] of g.remoteStates()) {
      const held = (r.last[10] & SNAP_FLAG.held) !== 0;
      let m = this.markers.get(id);
      if (held && !m) {
        m = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff3b30, depthTest: false }));
        m.scale.set(0.12, 0.12, 1);
        m.position.y = 0.7;
        r.avatar.root.add(m);
        this.markers.set(id, m);
      } else if (!held && m) {
        m.removeFromParent();
        this.markers.delete(id);
      }
    }
  }
}


// ---- Seeker shop during the hiding blackout ---------------------------------------------------------


export class HidingShopPlugin implements GamePlugin {
  private g!: Game;
  private el = hEl("div", { class: "hiding-shop" });
  private lastKey = "";

  attach(game: Game): void {
    this.g = game;
    game.hud.parentElement?.append(this.el);
    this.el.hidden = true;
  }

  room(room: RoomView): void {
    const show = room.phase === "hiding" && room.self.role === "seeker" && room.self.shop === "seeker";
    this.el.hidden = !show;
    if (!show) return;
    const key = JSON.stringify([room.self.wallet, room.self.items, room.self.prices]);
    if (key === this.lastKey) return;
    this.lastKey = key;
    clearEl(this.el);
    const panel = shopPanel(room, (m) => this.g.send(m), t("shop.duringHiding"));
    if (panel) this.el.append(panel);
  }

  message(msg: ServerMsg): void {
    if (msg.t === "error" && msg.code === "buy_failed") this.g.showHint(t(`shop.err.${String(msg.params?.reason ?? "shop_closed")}` as MessageKey));
  }
}

export function defaultPlugins(): GamePlugin[] {
  return [new CheesePlugin(), new PrankPlugin(), new ItemsPlugin(), new HidingShopPlugin()];
}
