// What the room keeps about the lamps of an evening round (spec lights-out). The rules of who may pull what are
// in the engine; this only keeps the times.
import { LIGHTS } from "../shared/constants";
import type { DarkRoom, LightsView } from "../shared/lights";
import type { LightSwitch } from "../shared/maps/types";

export interface Lamps {
  /** Rooms made dark by their cord. */
  dark: DarkRoom[];
  /** Cords that do nothing until their time, by id. */
  resting: { id: string; until: number }[];
}

export const newLamps = (): Lamps => ({ dark: [], resting: [] });

export function lampsView(l: Lamps): LightsView {
  return { dark: l.dark.map((d) => ({ ...d })), resting: l.resting.map((r) => ({ ...r })), fuse: null };
}

export function isResting(l: Lamps, id: string, now: number): boolean {
  return l.resting.some((r) => r.id === id && r.until > now);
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
