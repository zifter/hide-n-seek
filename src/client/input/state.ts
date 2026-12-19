// One InputState per frame, written by the keyboard/mouse and touch layers (design D12).
export interface InputState {
  /** Movement axes in [-1, 1]: x right, z backward (forward is -z). */
  moveX: number;
  moveZ: number;
  /** Look deltas in radians accumulated since the last frame (consumed by the game). */
  lookYaw: number;
  lookPitch: number;
  jump: boolean;
  crouch: boolean;
  up: boolean;
  down: boolean;
  /** Held: the hider cheese control. */
  cheese: boolean;
  /** Edge-triggered actions, consumed once per frame. */
  edges: Set<Edge>;
  /** Item selection change requested (+1 / -1 next/prev, or a 1-based slot as "slot:n"). */
  itemSelect: number | null;
}

export type Edge = "net" | "transform" | "prank" | "pause" | "itemUse" | "cheeseDown" | "cheeseUp";

export function newInput(): InputState {
  return { moveX: 0, moveZ: 0, lookYaw: 0, lookPitch: 0, jump: false, crouch: false, up: false, down: false, cheese: false, edges: new Set(), itemSelect: null };
}

/** Clears everything held (interruptions: blur, hidden page, cancelled touch). */
export function releaseAll(s: InputState): void {
  const hadCheese = s.cheese;
  s.moveX = 0;
  s.moveZ = 0;
  s.jump = false;
  s.crouch = false;
  s.up = false;
  s.down = false;
  s.cheese = false;
  s.edges.clear();
  if (hadCheese) s.edges.add("cheeseUp");
}

/** Reads and clears the per-frame parts. */
export function consume(s: InputState): { lookYaw: number; lookPitch: number; edges: Set<Edge>; itemSelect: number | null } {
  const out = { lookYaw: s.lookYaw, lookPitch: s.lookPitch, edges: s.edges, itemSelect: s.itemSelect };
  s.lookYaw = 0;
  s.lookPitch = 0;
  s.edges = new Set();
  s.itemSelect = null;
  return out;
}
