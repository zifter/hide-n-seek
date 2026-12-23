// What the room keeps about the lamps of an evening round (spec lights-out). The rules of who may pull what are
// in the engine; this only keeps the times.
import { LIGHTS } from "../shared/constants";
import type { DarkRoom, LightsView } from "../shared/lights";
import type { LightSwitch, MapDef } from "../shared/maps/types";

export interface Lamps {
  /** Rooms made dark by their cord. */
  dark: DarkRoom[];
  /** Cords that do nothing until their time, by id. */
  resting: { id: string; until: number }[];
  /** The fuse box: when it was used and until when the house is out by it; null where there is none. */
  fuse: { since: number | null; until: number | null } | null;
}

export const newLamps = (map: Pick<MapDef, "fuseBox">): Lamps => ({ dark: [], resting: [], fuse: map.fuseBox && { since: null, until: null } });

export function lampsView(l: Lamps, map: Pick<MapDef, "rooms">): LightsView {
  const f = l.fuse;
  const dark = l.dark.map((d) => ({ ...d }));
  if (f?.since != null && f.until !== null)
    for (const { id } of map.rooms) {
      const own = dark.find((d) => d.room === id);
      if (own) own.until = Math.max(own.until, f.until);
      else dark.push({ room: id, since: f.since, until: f.until });
    }
  return { dark, resting: l.resting.map((r) => ({ ...r })), fuse: f && (f.until !== null ? "out" : f.since === null ? "ready" : "used") };
}

/** Whether the fuse box keeps the whole house dark now. */
export const houseOut = (l: Lamps): boolean => !!l.fuse && l.fuse.until !== null;

/** The fuse box puts out every light at `now`. */
export function fuseOut(l: Lamps, now: number): void {
  l.fuse = { since: now, until: now + LIGHTS.fuseMs };
}

/** The light in the cord's room goes out at `now`. */
export function lightOut(l: Lamps, cord: LightSwitch, now: number): void {
  l.dark.push({ room: cord.room, since: now, until: now + LIGHTS.darkMs });
}

/** It comes back at `now`, by the cord or by itself, and the cord rests. */
export function lightBack(l: Lamps, cord: LightSwitch, now: number): void {
  l.dark = l.dark.filter((d) => d.room !== cord.room);
  l.resting = [...l.resting.filter((r) => r.until > now && r.id !== cord.id), { id: cord.id, until: now + LIGHTS.restMs }];
}
