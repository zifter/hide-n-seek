// Local player controller: own movement simulated with the shared physics (design D5).
import { BODY, CHEESE, DISGUISE, MOVE, Posture } from "../../shared/constants";
import { wrapAngle } from "../../shared/angle";
import { DISGUISED_DIMS } from "../../shared/disguise";
import type { Box, GameMap, Vec3 } from "../../shared/map";
import { stepGhost, stepWalker, type WalkerState } from "../../shared/physics";

export type ControlMode = "walker" | "ghost" | "frozen" | "none";

export interface ControlFlags {
  seekerBody: boolean;
  disguised: boolean;
  carrying: boolean;
  held: boolean;
}

export interface FrameInput {
  moveX: number;
  moveZ: number;
  jump: boolean;
  crouch: boolean;
  up: boolean;
  down: boolean;
}

export class LocalPlayer {
  state: WalkerState = { pos: [0, 0, 0], vy: 0, posture: Posture.standing, onGround: false };
  yaw = 0;
  pitch = 0;

  teleport(p: Vec3, posture: Posture = Posture.standing): void {
    this.state = { pos: [p[0], p[1], p[2]], vy: 0, posture, onGround: false };
  }

  look(dYaw: number, dPitch: number): void {
    // Keep yaw in [-PI, PI): the server rejects |yaw| > 1000 rad, which endless turning would reach.
    this.yaw = wrapAngle(this.yaw + dYaw);
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch + dPitch));
  }

  step(map: Pick<GameMap, "boxes" | "bounds">, mode: ControlMode, flags: ControlFlags, input: FrameInput, dt: number, extra: readonly Box[] = []): void {
    if (mode === "none" || mode === "frozen") return;
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    const len = Math.max(1, Math.hypot(input.moveX, input.moveZ));
    const mx = input.moveX / len;
    const mz = input.moveZ / len;
    // forward is -z in camera space
    const dirX = mx * c + mz * s;
    const dirZ = -mx * s + mz * c;
    if (mode === "ghost") {
      const vy = ((input.up ? 1 : 0) - (input.down ? 1 : 0)) * MOVE.ghostSpeed * 0.7;
      this.state = { ...this.state, pos: stepGhost(map, this.state.pos, [dirX * MOVE.ghostSpeed, vy, dirZ * MOVE.ghostSpeed], dt) };
      return;
    }
    if (flags.held) return;
    const dims = flags.disguised ? DISGUISED_DIMS : flags.seekerBody ? BODY.seeker : BODY.hider;
    const crouching = !flags.disguised && input.crouch;
    let speed = crouching ? MOVE.crouchSpeed : MOVE.walkSpeed;
    if (flags.disguised) speed = MOVE.walkSpeed * DISGUISE.speedFactor;
    else if (flags.carrying) speed *= CHEESE.carrySpeedFactor;
    this.state = stepWalker(map, dims, this.state, { vx: dirX * speed, vz: dirZ * speed, jump: input.jump, crouch: crouching }, dt, {
      extra,
      noJump: flags.disguised || flags.carrying,
      forceCrouch: flags.disguised,
    });
    if (flags.disguised) this.state.posture = Posture.standing;
  }
}
