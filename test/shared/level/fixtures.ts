// Small LevelDef fixtures for the validator tests: one 8 x 8 m room with a seeker spawn, a hider
// spawn, a hide spot, a cheese spot and a hole, all joined by walk moves.
import { TIERS } from "../../../src/shared/level/grandma-house";
import type { InstanceDef, LevelDef, NavMove } from "../../../src/shared/level/types";
import type { LevelLimits } from "../../../src/shared/level/validate";

export const OPEN_LIMITS: LevelLimits = { carryRoute: [0, 100], propFromSeekerSpawn: 0 };

const both: NavMove["bodies"] = ["mouse", "seeker"];

export function block(id: string, rect: [number, number, number, number], y: [number, number], shape: InstanceDef["shape"] = "block"): InstanceDef {
  return {
    id,
    zone: "room",
    artId: `fixture/${id}`,
    variant: "a",
    transform: { pos: [(rect[0] + rect[2]) / 2, y[0], (rect[1] + rect[3]) / 2], yaw: 0, size: [rect[2] - rect[0], y[1] - y[0], rect[3] - rect[1]] },
    solid: true,
    colliders: "auto",
    shape,
    rect,
    y,
  };
}

export function baseLevel(): LevelDef {
  const pairs: [string, string][] = [
    ["n_s", "n_h"],
    ["n_h", "n_h1"],
    ["n_h1", "n_c"],
    ["n_c", "n_hole"],
    ["n_s", "n_c"],
    ["n_s", "n_hole"],
  ];
  return {
    id: "fixture",
    version: 1,
    formatVersion: 1,
    floors: [{ id: "ground", y: 0, ceiling: 2.8 }],
    tiers: TIERS,
    zones: [{ id: "room", floor: "ground", tier: "core", name: { en: "Room", ru: "Комната" }, rect: [0, 0, 8, 8], bounds: [{ min: [0, 0, 0], max: [8, 3, 8] }], neighbours: [], mood: "warm" }],
    instances: [],
    openings: [],
    stairs: [],
    props: [],
    lamps: [],
    spots: [
      { id: "seeker", kind: "seekerSpawn", zone: "room", pos: [6, 0, 7], yaw: 0, node: "n_s" },
      { id: "spawn", kind: "hiderSpawn", zone: "room", pos: [6, 0, 1], node: "n_h" },
      { id: "h1", kind: "hide", zone: "room", pos: [7, 0, 4], node: "n_h1", quality: "obvious", exposure: 0.5, capacity: 1, tags: ["behind"], cover: [] },
      { id: "c1", kind: "cheese", zone: "room", pos: [5, 0, 6], node: "n_c" },
      { id: "hole", kind: "hole", zone: "room", pos: [7.5, 0, 7.5], node: "n_hole" },
    ],
    nav: {
      nodes: [
        { id: "n_s", pos: [6, 0, 7], zone: "room" },
        { id: "n_h", pos: [6, 0, 1], zone: "room" },
        { id: "n_h1", pos: [7, 0, 4], zone: "room" },
        { id: "n_c", pos: [5, 0, 6], zone: "room" },
        { id: "n_hole", pos: [7.4, 0, 7.4], zone: "room" },
      ],
      moves: pairs.flatMap(([a, b]): NavMove[] => [
        { from: a, to: b, move: "walk", bodies: both, carrierOk: true },
        { from: b, to: a, move: "walk", bodies: both, carrierOk: true },
      ]),
    },
  };
}
