// Turning the object a disguised mouse looks like (spec hider-disguise): by a held control at a steady
// speed, or by the wheel, eased. The camera has no part in it. The angle stays until turned again.
import { DISGUISE } from "../../shared/constants";
import { wrapAngle } from "../../shared/geom";

/** How quickly the object catches up with the wheel, 1/s. */
const WHEEL_EASE = 16;
/** The most the wheel may be ahead of the object, rad. */
const WHEEL_AHEAD = Math.PI;

export class Turner {
  /** The angle now, as in PropState. */
  turn = 0;
  /** What the wheel asked for and the object has not turned yet, rad. */
  private ahead = 0;

  /** A new disguise, or the server's word. */
  set(turn: number): void {
    this.turn = turn;
    this.ahead = 0;
  }

  /** One frame: `held` in -1..1, `by` from the wheel in radians; `reach` says how far a turn gets. */
  update(dt: number, held: number, by: number, reach: (to: number) => number): void {
    this.ahead = Math.max(-WHEEL_AHEAD, Math.min(WHEEL_AHEAD, this.ahead + by));
    const eased = Math.abs(this.ahead) < 0.002 ? this.ahead : this.ahead * (1 - Math.exp(-WHEEL_EASE * dt));
    const d = held * DISGUISE.turnSpeed * Math.min(dt, 0.1) + eased;
    if (!d) return;
    const to = this.turn + d;
    const got = reach(to);
    this.turn = wrapAngle(got);
    // Stopped by something: what the wheel still asked for is void.
    this.ahead = got === to ? this.ahead - eased : 0;
  }
}
