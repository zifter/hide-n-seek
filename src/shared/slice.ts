// Minimal protocol for the early vertical slice (tasks group 2). Replaced by protocol v1
// (task 3.13); kept small on purpose so the slice can validate transport and interpolation.

export const PROTOCOL_VERSION = 1;

export type Posture = 0 | 1 | 2; // standing, crouching, airborne

export type SliceClientMsg =
  | { v: 1; t: "join"; name: string }
  | { v: 1; t: "move"; p: [number, number, number]; yaw: number; posture: Posture };

export type SlicePlayer = [id: string, x: number, y: number, z: number, yaw: number, posture: Posture];

export type SliceServerMsg =
  | { v: 1; t: "welcome"; id: string; names: Record<string, string> }
  | { v: 1; t: "names"; names: Record<string, string> }
  | { v: 1; t: "snapshot"; at: number; players: SlicePlayer[] };

const round2 = (n: number) => Math.round(n * 100) / 100;

export function encodePlayer(id: string, p: readonly [number, number, number], yaw: number, posture: Posture): SlicePlayer {
  return [id, round2(p[0]), round2(p[1]), round2(p[2]), round2(yaw), posture];
}

function isFiniteNum(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= 1e4;
}

export function parseSliceClientMsg(raw: unknown): SliceClientMsg | null {
  if (typeof raw !== "string" || raw.length > 2048) return null;
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || typeof m !== "object") return null;
  const o = m as Record<string, unknown>;
  if (o.v !== PROTOCOL_VERSION) return null;
  if (o.t === "join" && typeof o.name === "string") {
    return { v: 1, t: "join", name: o.name.slice(0, 16) };
  }
  if (o.t === "move" && Array.isArray(o.p) && o.p.length === 3 && o.p.every(isFiniteNum) && isFiniteNum(o.yaw)) {
    const posture = o.posture === 1 || o.posture === 2 ? o.posture : 0;
    return { v: 1, t: "move", p: [o.p[0], o.p[1], o.p[2]] as [number, number, number], yaw: o.yaw, posture };
  }
  return null;
}
