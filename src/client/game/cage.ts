// My side of the cage (OpenSpec cage-rescue): what the room said about it, the hold that opens it, and the wait inside.
// The room server counts the hold too and has the last word; this only shows it and lets go when I do.
import { atCage, openedPart, type CageEvent, type CageView } from "../../shared/cage";
import { stillAt } from "../../shared/cheese";
import { CAGE } from "../../shared/constants";
import type { Vec3 } from "../../shared/geom";
import type { MapDef } from "../../shared/maps/types";
import type { ClientMsg } from "../../shared/protocol";

/** An answer that never came is not waited for longer than this, ms. */
const ANSWER_MS = 1500;
/** After a refusal a control still held tries again this much later, ms. */
const RETRY_MS = 700;
/** The door creaks again this often while somebody opens it, ms. */
export const CREAK_MS = 800;

/** What the HUD shows of the cage. */
export interface CageHud {
  /** Mice in it now. */
  inside: number;
  /** I stand at it with somebody inside; and what keeps me from opening it. */
  near: boolean;
  no: "masked" | "carrying" | null;
  /** How far it is opened, 0..1; null while nobody does. */
  progress: number | null;
  /** I am the one who opens it. */
  mine: boolean;
  /** Who opens it, as far as I may know. */
  by: string | null;
  /** In the cage: ms until I may become a ghost, and how much of the hold for that is done. */
  ghostIn: number | null;
  ghostHold: number;
}

export interface CageFrame {
  held: boolean;
  /** A mouse in play during seeking. */
  free: boolean;
  masked: boolean;
  carrying: boolean;
  /** In a mousetrap or under a net. */
  stuck: boolean;
  pos: Vec3;
  onGround: boolean;
  speed: number;
  inside: number;
  /** Server time, ms. */
  now: number;
}

export class CageSide {
  private view: CageView | null = null;
  /** When it was last opened, server ms; null once somebody is put in again. */
  private openedAt: number | null = null;
  private mine: { at: number; from: Vec3 } | null = null;
  private failedAt = -Infinity;
  private safe = new Map<string, number>();
  private near = false;
  private no: CageHud["no"] = null;
  private creakedAt = -Infinity;
  private wasHeld = false;
  private ghostSince: number | null = null;
  private ghostAsked = -Infinity;

  constructor(
    private readonly map: () => MapDef,
    private readonly send: (m: ClientMsg) => void,
  ) {}

  /** What the room says. True when it has just refused or cut short my own opening. */
  news(view: CageView, event: CageEvent | undefined, me: string): boolean {
    this.view = view;
    for (const { id, until } of view.safe ?? []) this.safe.set(id, until);
    if (event?.kind === "in") this.openedAt = null;
    if (event?.kind === "opened") {
      this.openedAt = event.at;
      this.mine = null;
      for (const id of event.ids ?? []) this.safe.set(id, event.at + CAGE.safeMs);
    }
    if (event?.kind !== "stop" || event.by !== me || !this.mine) return false;
    this.mine = null;
    this.failedAt = event.at;
    return true;
  }

  /** A new connection or a restarted room: the server knows of no opening any more. */
  forget(): void {
    this.mine = null;
    this.view = null;
  }

  /** The room has restarted: my opening is gone there. A control still held begins again. */
  restart(): void {
    this.mine = null;
  }

  /** The page goes out of sight, where no frame would notice that I let go. */
  letGo(): void {
    if (!this.mine) return;
    this.mine = null;
    this.wasHeld = false;
    this.send({ t: "letGo" });
  }

  /** Freed a moment ago: the net does not get it. */
  isSafe(id: string, now: number): boolean {
    return (this.safe.get(id) ?? 0) > now;
  }

  /** The control for the cheese and the cords is the cage's while I stand at it. */
  get takes(): boolean {
    return (this.near && this.no !== "carrying") || this.mine !== null;
  }

  /** One frame of a mouse in play. `before` tells the server where I stand. */
  update(f: CageFrame, before: () => void): void {
    const pressed = f.held && !this.wasHeld;
    this.wasHeld = f.held;
    this.near = f.free && f.inside > 0 && atCage(this.map(), f.pos);
    this.no = f.masked ? "masked" : f.carrying ? "carrying" : null;
    const able = this.near && !this.no && !f.stuck && f.onGround;
    const m = this.mine;
    if (m) {
      const over = f.now - m.at - CAGE.openMs;
      // Once the time is up the server decides; until then I can let go.
      if (over >= 0 ? over > ANSWER_MS : !f.held || !able || !stillAt(m.from, f.pos)) {
        this.mine = null;
        this.send({ t: "letGo" });
      }
      return;
    }
    // A hold that was meant for the cheese goes on here only with a new press.
    if (!f.held || !able || f.speed > 0.1 || (!pressed && f.now - this.failedAt < RETRY_MS)) return;
    before();
    this.mine = { at: f.now, from: [...f.pos] as Vec3 };
    this.send({ t: "open" });
  }

  /** One frame inside: holding the control for a moment gives up the wait, once that is allowed. */
  wait(held: boolean, now: number): void {
    this.near = false;
    this.mine = null;
    const may = this.view?.ghostAt !== undefined && now >= this.view.ghostAt;
    // Whoever holds it already when the time comes has to press again.
    if (!held) this.ghostSince = null;
    else if (!this.wasHeld && may) this.ghostSince = now;
    this.wasHeld = held;
    if (this.ghostSince === null || now - this.ghostSince < CAGE.ghostHoldMs || now - this.ghostAsked < ANSWER_MS) return;
    this.ghostAsked = now;
    this.send({ t: "toGhost" });
  }

  /** How far it is opened, for the fish on the door. */
  progress(now: number): number | null {
    const at = this.mine?.at ?? this.view?.opening?.at;
    return at === undefined ? null : openedPart(at, now);
  }

  /** Seconds since it was opened; null while it is shut. */
  opened(now: number): number | null {
    return this.openedAt === null ? null : (now - this.openedAt) / 1000;
  }

  /** True each time the door creaks again. */
  creaks(now: number): boolean {
    if (this.progress(now) === null) {
      this.creakedAt = -Infinity;
      return false;
    }
    if (now - this.creakedAt < CREAK_MS) return false;
    this.creakedAt = now;
    return true;
  }

  hud(now: number, inside: number, caged: boolean): CageHud {
    const ghostAt = caged ? this.view?.ghostAt : undefined;
    return {
      inside,
      near: this.near,
      no: this.no,
      progress: this.progress(now),
      mine: this.mine !== null,
      by: this.view?.opening?.by ?? null,
      ghostIn: ghostAt === undefined ? null : Math.max(0, ghostAt - now),
      ghostHold: this.ghostSince === null ? 0 : Math.min(1, (now - this.ghostSince) / CAGE.ghostHoldMs),
    };
  }

  reset(): void {
    this.view = this.mine = this.openedAt = this.ghostSince = this.no = null;
    this.near = this.wasHeld = false;
    this.safe.clear();
    this.failedAt = this.creakedAt = this.ghostAsked = -Infinity;
  }
}
