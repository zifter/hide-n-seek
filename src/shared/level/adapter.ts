// LevelAdapter: the only way bots read level data (add-solo-bots D4). It exposes the level as
// compiled for the round's tier: zones whose class the tier does not open, and moves whose gate
// names such a class, do not exist.
import type { Vec3 } from "../map";
import { openZones, tierDef } from "./compile";
import type { Body, LevelDef, NavMove, NavNode, SpotDef, SpotKind, TierId, ZoneDef } from "./types";

/** S 2-5, M 6-8, and L (attic) / LG (garden) alternating by round number for 9-10 players. */
export function tierForRound(players: number, roundNumber: number): TierId {
  if (players <= 5) return "S";
  if (players <= 8) return "M";
  return roundNumber % 2 === 1 ? "L" : "LG";
}

export class LevelAdapter {
  readonly tier: TierId;
  readonly zones: ReadonlyMap<string, ZoneDef>;
  readonly nodes: ReadonlyMap<string, NavNode>;
  private outMoves = new Map<string, NavMove[]>();
  readonly spots: readonly SpotDef[];

  constructor(
    readonly def: LevelDef,
    tier: TierId,
  ) {
    tierDef(def, tier);
    this.tier = tier;
    const open = openZones(def, tier);
    const opens = new Set(def.tiers.find((t) => t.id === tier)!.opens);
    this.zones = new Map(open.map((z) => [z.id, z]));
    this.nodes = new Map(def.nav.nodes.filter((n) => this.zones.has(n.zone)).map((n) => [n.id, n]));
    for (const m of def.nav.moves) {
      if (!this.nodes.has(m.from) || !this.nodes.has(m.to)) continue;
      if (m.gate && !opens.has(m.gate)) continue;
      (this.outMoves.get(m.from) ?? this.outMoves.set(m.from, []).get(m.from)!).push(m);
    }
    this.spots = def.spots.filter((s) => this.zones.has(s.zone));
  }

  /** Directed moves out of a node usable by the body (and by a carrier if asked). */
  movesFrom(node: string, body: Body, carrier = false): NavMove[] {
    return (this.outMoves.get(node) ?? []).filter((m) => m.bodies.includes(body) && (!carrier || m.carrierOk));
  }

  allMoves(): NavMove[] {
    return [...this.outMoves.values()].flat();
  }

  spotsOf(kind: SpotKind): SpotDef[] {
    return this.spots.filter((s) => s.kind === kind);
  }

  zoneOf(p: Vec3): ZoneDef | null {
    for (const z of this.zones.values()) {
      if (z.bounds.some((b) => p[0] >= b.min[0] && p[0] <= b.max[0] && p[1] >= b.min[1] - 0.05 && p[1] <= b.max[1] && p[2] >= b.min[2] && p[2] <= b.max[2])) return z;
    }
    return null;
  }

  /** Zone mood ("dark" moods halve bot view range). */
  isDark(p: Vec3): boolean {
    return this.zoneOf(p)?.mood.includes("dark") ?? false;
  }

  /** Nearest node usable by the body (has a move for it), preferring nodes at the same height. */
  nearestNode(p: Vec3, body: Body): NavNode | null {
    let best: NavNode | null = null;
    let bestD = Infinity;
    for (const n of this.nodes.values()) {
      if (!this.movesFrom(n.id, body).length) continue;
      const d = Math.hypot(n.pos[0] - p[0], n.pos[2] - p[2]) + Math.abs(n.pos[1] - p[1]) * 3;
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }
}
