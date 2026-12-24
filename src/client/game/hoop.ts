// Where the hoop of my own swing comes down (spec seeker-tagging), by the rule of the server and the mice as they are drawn.
import { NET } from "../../shared/constants";
import type { Vec3 } from "../../shared/geom";
import type { MapDef } from "../../shared/maps/types";
import { hoopWay, netMeets, type Catchable } from "../../shared/net-check";
import { netWay } from "../../shared/net-gun";
import { supportBelow } from "../../shared/physics";

/** The hoop comes down to a mouse's middle, not to its skin, m. */
const DEEPER = 0.1;
/** Higher over what is below it than this a hoop only whirls through the air, m. */
const NEAR_GROUND = 0.75;

export interface Landing {
  /** How far from my eye, m. */
  far: number;
  /** It comes over one of the bodies. */
  meets: boolean;
  /** Where dust rises if it comes over nobody; null in the air. */
  ground: Vec3 | null;
}

/** The hoop goes to the first thing in the middle of the view, be it a body or the room, or as far as it can. */
export function landing(map: Pick<MapDef, "boxes" | "bounds">, cat: Vec3, yaw: number, pitch: number, bodies: readonly Catchable[]): Landing {
  const [from, to] = hoopWay(cat, yaw, pitch);
  let end = netWay(map, from, yaw, pitch, NET.reach).to;
  let far = Math.hypot(...end.map((v, i) => v - from[i]!));
  let meets = false;
  for (const b of bodies) {
    const d = netMeets(from, to, NET.hoop, b, map.boxes);
    if (d === null) continue;
    far = meets ? Math.min(far, d + DEEPER) : d + DEEPER;
    meets = true;
  }
  far = Math.min(NET.reach, far);
  end = from.map((v, i) => v + ((to[i]! - v) * far) / NET.reach) as Vec3;
  const floor = supportBelow(map.boxes, end[0], end[2], 0.02, end[1] + 0.05) ?? map.bounds.min[1];
  return { far, meets, ground: !meets && end[1] - floor < NEAR_GROUND ? [end[0], floor, end[2]] : null };
}
