// What an evening round looks like (OpenSpec lights-out): dark rooms, the cat's lantern, the light cords and the fuse
// box. The session tells it what the room server says; the lamps themselves are in room-lamps.ts.
import { LIGHTS } from "../../shared/constants";
import type { Box, Vec3 } from "../../shared/geom";
import type { Light, LightsEvent, LightsView } from "../../shared/lights";
import { segmentBlocked } from "../../shared/los";
import type { MapDef, RoomId } from "../../shared/maps/types";
import type { Role } from "../../shared/protocol";
import { ALL_LIT, type Darkness } from "./room-lamps";
import type { Switches } from "./switches";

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

/** The lantern hangs this far in front of the cat and over its feet, m. */
const LANTERN = { ahead: 0.45, up: 0.75 } as const;
/** Its light ends softly: this much beyond where the cat sees mice, m. */
const SOFT_EDGE = 1.5;

/** In front of the cat, but never in or behind the wall it stands at: the light would be in the next room. */
export function lanternAt({ pos: [x, y, z], yaw }: { pos: Vec3; yaw: number }, boxes: readonly Box[]): Vec3 {
  const at = (d: number): Vec3 => [x + Math.sin(yaw) * d, y + LANTERN.up, z + Math.cos(yaw) * d];
  let d: number = LANTERN.ahead;
  while (d > 0 && segmentBlocked(at(0), at(d + 0.1), boxes)) d -= 0.05;
  return at(Math.max(0, d));
}

export function createEveningView(show: (dark: Darkness) => void, switches: Switches): EveningView {
  let rooms: ReadonlySet<RoomId> = ALL_LIT.rooms;
  let on = false;
  let boxes: readonly Box[] = [];
  return {
    round(map, light) {
      on = !!map && light === "evening";
      boxes = map?.boxes ?? [];
      rooms = ALL_LIT.rooms;
      show(ALL_LIT);
      switches.setMap(on ? map : null);
    },
    set(lights, event) {
      rooms = new Set(lights.dark.map((d) => d.room));
      switches.setFuse(lights.fuse === "ready");
      // A light that came back by itself moved no cord.
      if (event?.kind === "off" || event?.kind === "on") switches.pull(event.id);
    },
    frame({ role, eye, cat }) {
      if (!on) return;
      const viewer: Darkness["viewer"] =
        role === "seeker"
          ? { role: "cat", pos: cat?.pos ?? eye, sight: LIGHTS.lantern }
          : role === "hider" || role === "caged"
            ? { role: "mouse", pos: eye, sight: LIGHTS.mouseSight }
            : null;
      const lantern = cat && { pos: lanternAt(cat, boxes), reach: LIGHTS.lantern + SOFT_EDGE };
      show({ rooms, viewer, lantern });
    },
    dispose: () => switches.dispose(),
  };
}
