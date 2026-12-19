const TAU = Math.PI * 2;

/** Wraps any finite angle into [-PI, PI) in constant time; non-finite input becomes 0. */
export function wrapAngle(a: number): number {
  if (!Number.isFinite(a)) return 0;
  const r = (((a + Math.PI) % TAU) + TAU) % TAU;
  return r - Math.PI;
}

/** Pitch is clamped to straight up and down. */
export function clampPitch(p: number): number {
  return Number.isFinite(p) ? Math.max(-Math.PI / 2, Math.min(Math.PI / 2, p)) : 0;
}
