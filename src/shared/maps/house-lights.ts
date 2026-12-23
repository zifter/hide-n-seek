// Where the light cords and the fuse box hang (OpenSpec lights-out), all beside a door or the head of a stair.
// They have no boxes, so nobody walks against them and a round by day plays the same without them.
// test/shared/lights.test.ts checks every place in every variant.
import type { Vec3 } from "../geom";
import type { LightSwitch, RoomId } from "./types";

const [G, U, A, C] = [0, 2.88, 5.76, -2.88];
const [NORTH, EAST, SOUTH, WEST] = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

const cord = (room: RoomId, pos: Vec3, yaw: number, near: string): LightSwitch => ({ id: `cord-${room}`, room, pos, yaw, near });

export const HOUSE_CORDS: readonly LightSwitch[] = [
  cord("living", [4.3, G, 5.95], SOUTH, "L-door"),
  cord("kitchen", [13.95, G, 5.7], WEST, "K-e"),
  cord("hall", [7.7, G, 9.95], SOUTH, "H-arch"),
  cord("garden", [-0.05, G, 8.9], WEST, "G-hall"),
  cord("pantry", [14.05, G, 8.5], EAST, "P-hall"),
  cord("stairs", [10.3, G, 10.05], NORTH, "S-arch"),
  cord("boiler", [11.6, C, 6.95], SOUTH, "B-boiler-n"),
  cord("vault", [11.3, C, 10.05], NORTH, "V-door"),
  cord("landing", [9.8, U, 9.95], SOUTH, "Y-landing-w"),
  cord("bedroom", [1.3, U, 5.95], SOUTH, "R-library"),
  cord("nursery", [10.7, U, 5.95], SOUTH, "N-door"),
  cord("bathroom", [15.2, U, 5.95], SOUTH, "T-door"),
  cord("library", [6.95, U, 8.55], WEST, "I-landing"),
  cord("attic", [18, A, 8.3], WEST, "A-east"),
];

/** The box is in the first of these rooms that is open; every variant has one of them. */
export const HOUSE_FUSE_BOXES: readonly LightSwitch[] = [
  { id: "fuse-box", room: "hall", pos: [13.95, G, 8.95], yaw: WEST, near: "H-east" },
  { id: "fuse-box", room: "landing", pos: [7.05, U, 9.05], yaw: EAST, near: "Y-landing-w" },
];
