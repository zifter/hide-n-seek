// My side of the light cords (spec lights-out): what the room said about the lamps, and what the control does
// with the cord in reach. The room server has the last word.
import type { Vec3 } from "../../shared/geom";
import { cordAt, type LightsView } from "../../shared/lights";
import type { LightSwitch, MapDef } from "../../shared/maps/types";
import type { ClientMsg } from "../../shared/protocol";

/** An answer that never came is not waited for longer than this, ms. */
const ANSWER_MS = 1000;

export interface LampsFrame {
  /** The control went down since the last frame. */
  pressed: boolean;
  /** Who may pull now: a mouse with free paws, the cat while it seeks, or nobody. */
  as: "mouse" | "cat" | null;
  pos: Vec3;
  /** Server time, ms. */
  now: number;
}

export class LampHands {
  /** Null in a round by day. */
  view: LightsView | null = null;
  /** The cord a press would pull now. */
  near: LightSwitch | null = null;
  private askedAt = -Infinity;

  constructor(
    private readonly map: () => MapDef,
    private readonly send: (m: ClientMsg) => void,
  ) {}

  set(view: LightsView): void {
    this.view = view;
    this.askedAt = -Infinity;
  }

  /** One frame of the control; true when a press was for a cord. `beforePull` tells the server where I stand. */
  update(f: LampsFrame, beforePull: () => void): boolean {
    this.near = this.cord(f);
    if (!f.pressed || !this.near) return false;
    // Pulled already, and the answer is on its way.
    if (f.now - this.askedAt < ANSWER_MS) return true;
    beforePull();
    this.askedAt = f.now;
    this.send({ t: "pull", id: this.near.id });
    return true;
  }

  private cord(f: LampsFrame): LightSwitch | null {
    const v = this.view;
    const cord = v && f.as ? cordAt(this.map(), f.pos) : null;
    if (!v || !cord) return null;
    const dark = v.dark.some((d) => d.room === cord.room);
    if (f.as === "cat") return dark ? cord : null;
    return dark || v.resting.some((r) => r.id === cord.id && r.until > f.now) ? null : cord;
  }

  reset(): void {
    this.view = this.near = null;
    this.askedAt = -Infinity;
  }
}
