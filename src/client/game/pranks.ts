// My side of the ghosts' pranks (spec ghost-spectators): what the room said, and what the control does where I float. The room
// server picks the object and has the last word.
import { PRANK } from "../../shared/constants";
import type { Vec3 } from "../../shared/geom";
import type { DarkRoom } from "../../shared/lights";
import type { MapDef } from "../../shared/maps/types";
import type { Trap } from "../../shared/items";
import { freeTargets, inReach, trapTargets, type PrankedObject, type PrankError } from "../../shared/pranks";
import type { ClientMsg } from "../../shared/protocol";

/** An answer that never came is not waited for longer than this, ms. */
const ANSWER_MS = 1000;
/** How long a refusal says why, ms. */
const ERROR_MS = 1600;
/** How often the objects nearby are looked up, ms. */
const LOOK_MS = 100;

/** What the HUD shows of the control. */
export interface PrankHud {
  /** ms until my next prank, 0 when it is allowed. */
  left: number;
  /** Something is in reach. */
  near: boolean;
  error: PrankError | null;
}

export class PrankHands {
  objects: readonly PrankedObject[] = [];
  private readyAt = 0;
  private near = false;
  private lookedAt = -Infinity;
  private askedAt = -Infinity;
  /** I have disarmed a trap in this round: no other one is for me. */
  private disarmed = false;
  private error: { code: PrankError; at: number } | null = null;

  constructor(
    private readonly map: () => MapDef,
    private readonly send: (m: ClientMsg) => void,
  ) {}

  set(objects: readonly PrankedObject[]): void {
    this.objects = objects;
    this.lookedAt = -Infinity;
  }

  /** The answer to me; true when I have just pranked something. */
  answer(m: { readyAt: number; error?: PrankError; trap?: true }, now: number): boolean {
    const asked = this.askedAt > -Infinity;
    this.askedAt = -Infinity;
    this.readyAt = m.readyAt;
    this.disarmed ||= !!m.trap;
    this.error = m.error ? { code: m.error, at: now } : null;
    return asked && !m.error;
  }

  /** One frame of a ghost at `pos`. `dark`: the rooms without light, null by day; `traps`: the armed ones. `before` tells the server where I am. */
  update(f: { pressed: boolean; pos: Vec3; dark: readonly DarkRoom[] | null; traps: readonly Trap[]; now: number }, before: () => void): void {
    if (Math.abs(f.now - this.lookedAt) >= LOOK_MS || f.pressed) {
      this.lookedAt = f.now;
      this.near = inReach([...freeTargets(this.map(), f.dark, this.objects, f.now), ...(this.disarmed ? [] : trapTargets(f.traps))], f.pos).length > 0;
    }
    if (!f.pressed || f.now - this.askedAt < ANSWER_MS) return;
    // What could not work is not asked for, only said.
    const no: PrankError | null = f.now < this.readyAt ? "cooldown" : this.near ? null : "nothing";
    if (no) {
      this.error = { code: no, at: f.now };
      return;
    }
    before();
    this.error = null;
    this.askedAt = f.now;
    this.send({ t: "prank" });
  }

  hud(now: number): PrankHud {
    return { left: Math.min(PRANK.ghostMs, Math.max(0, this.readyAt - now)), near: this.near, error: this.error && now - this.error.at < ERROR_MS ? this.error.code : null };
  }

  reset(): void {
    this.objects = [];
    this.readyAt = 0;
    this.near = this.disarmed = false;
    this.error = null;
    this.lookedAt = this.askedAt = -Infinity;
  }
}
