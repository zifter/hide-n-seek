// The local player's body, moved by the shared `step()` at a fixed 60 Hz (rebuild-on-babylon D3),
// with the drawn pose interpolated between the last two steps so motion is smooth at any frame rate.
import { BODY, DISGUISE, MOVE } from "../../shared/constants";
import type { Collision, Vec3 } from "../../shared/geom";
import { step, stepGhost, type Body } from "../../shared/physics";
import type { InputState } from "../input/input";

export type LocalRole = "mouse" | "cat" | "ghost";

/** Pitch limits (radians): the cat and ghosts look almost straight up and down, mice a bit less. */
const PITCH = { mouse: [-1.0, 1.2], cat: [-1.4, 1.4], ghost: [-1.5, 1.5] } as const;
/** Ghost vertical speed when holding up or down, m/s. */
const GHOST_VERTICAL = 4;

export class LocalPlayer {
  body: Body;
  prev: Vec3;
  yaw: number;
  pitch = 0.25;
  /** Movement frozen (the cat during hiding). */
  frozen = false;
  /** A mouse looking like an object: slow, and it does not jump (spec hider-disguise). */
  disguised = false;
  private acc = 0;
  /** A jump pressed on a frame without a fixed step waits for the next step. */
  private jumpLatch = false;
  /** Horizontal speed of the last step, m/s. */
  speed = 0;

  constructor(
    public role: LocalRole,
    spawn: Vec3,
    yaw: number,
  ) {
    this.body = { pos: [...spawn] as Vec3, vy: 0, onGround: true };
    this.prev = [...spawn] as Vec3;
    this.yaw = yaw;
    if (role === "cat") this.pitch = 0.1;
  }

  /** Puts the player at a position (spawn, server correction, ghost start). */
  teleport(pos: Vec3, yaw?: number): void {
    this.body = { pos: [...pos] as Vec3, vy: 0, onGround: this.role !== "ghost" };
    this.prev = [...pos] as Vec3;
    if (yaw !== undefined) this.yaw = yaw;
    this.acc = 0;
  }

  setRole(role: LocalRole): void {
    this.role = role;
    this.body = { ...this.body, vy: 0 };
  }

  update(dt: number, input: InputState, map: Collision): void {
    this.yaw += input.lookYaw;
    const [lo, hi] = PITCH[this.role];
    this.pitch = Math.max(lo, Math.min(hi, this.pitch + input.lookPitch));
    this.jumpLatch ||= input.jump;
    this.acc = Math.min(this.acc + dt, 0.25);
    while (this.acc >= MOVE.dt) {
      this.acc -= MOVE.dt;
      this.prev = [...this.body.pos] as Vec3;
      this.fixedStep(input, this.jumpLatch, map);
      this.jumpLatch = false;
    }
  }

  private fixedStep(input: InputState, jump: boolean, map: Collision): void {
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    // Right of the view: (cos yaw, -sin yaw).
    const dirX = fx * input.moveZ + fz * input.moveX;
    const dirZ = fz * input.moveZ - fx * input.moveX;
    if (this.role === "ghost") {
      const s = MOVE.ghostSpeed;
      const vy = (input.up ? GHOST_VERTICAL : 0) - (input.down ? GHOST_VERTICAL : 0);
      this.body = { pos: stepGhost(this.body.pos, [dirX * s, vy, dirZ * s], MOVE.dt, map), vy: 0, onGround: false };
      this.speed = Math.hypot(dirX, dirZ) * s;
      return;
    }
    const speed = this.frozen ? 0 : this.role === "cat" ? MOVE.catSpeed : MOVE.mouseSpeed * (this.disguised ? DISGUISE.speedFactor : 1);
    const dims = this.role === "cat" ? BODY.cat : BODY.mouse;
    const before = this.body.pos;
    this.body = step(this.body, { vx: dirX * speed, vz: dirZ * speed, jump: jump && !this.frozen && !this.disguised }, MOVE.dt, map, dims);
    this.speed = Math.hypot(this.body.pos[0] - before[0], this.body.pos[2] - before[2]) / MOVE.dt;
  }

  /** The drawn position, between the last two fixed steps. */
  drawPos(): Vec3 {
    const a = this.acc / MOVE.dt;
    const p = this.prev;
    const c = this.body.pos;
    return [p[0] + (c[0] - p[0]) * a, p[1] + (c[1] - p[1]) * a, p[2] + (c[2] - p[2]) * a];
  }
}
