// What an evening round looks like (OpenSpec lights-out): dusk outside, dark rooms, the cat's lantern, the light
// cords and the fuse box. The session tells it what the room server says; nothing is drawn yet.
import type { Vec3 } from "../../shared/geom";
import type { Light, LightsEvent, LightsView } from "../../shared/lights";
import type { MapDef } from "../../shared/maps/types";
import type { Role } from "../../shared/protocol";

export interface EveningFrame {
  serverNow: number;
  role: Role;
  /** The camera. */
  eye: Vec3;
  /** The cat where it is drawn (its feet), or null while there is none to see. */
  cat: { pos: Vec3; yaw: number } | null;
}

export interface EveningView {
  /** A round begins on `map` in this light; null when it is over. */
  round(map: MapDef | null, light: Light): void;
  /** Which rooms are dark, and what just happened. */
  set(lights: LightsView, event: LightsEvent | undefined, serverNow: number): void;
  /** Every frame of a round. */
  frame(f: EveningFrame): void;
  dispose(): void;
}

export function createEveningView(): EveningView {
  return { round() {}, set() {}, frame() {}, dispose() {} };
}
