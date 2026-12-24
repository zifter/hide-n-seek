// The local player's body, moved by the shared `step()` at a fixed 60 Hz (rebuild-on-babylon D3),
// with the drawn pose interpolated between the last two steps so motion is smooth at any frame rate.
import { catSpeed } from "../../shared/finale";
import { BODY, DISGUISE, INFECTION, MOVE } from "../../shared/constants";
import type { Collision, Vec3 } from "../../shared/geom";
import { step, stepGhost, type Body } from "../../shared/physics";
import type { InputState } from "../input/input";

export type LocalRole = "mouse" | "cat" | "ghost";

/** Pitch limits (radians): the cat and ghosts look almost straight up and down, mice a bit less. */
const PITCH = { mouse: [-1.0, 1.2], cat: [-1.4, 1.4], ghost: [-1.5, 1.5] } as const;
/** Ghost vertical speed when holding up or down, m/s. */
const GHOST_VERTICAL = 4;

/**
 * How fast a walker's speed changes, m/s²: from rest to full speed in about 0.1 s, to a stop a little
 * sooner, and with less grip in the air. The speed itself never goes over the shared limit.
 */
export const ACCEL = { start: 32, stop: 45, air: 16 } as const;
/** A jump pressed this shortly before landing still counts, s. */
export const JUMP_BUFFER_S = 0.13;

export class LocalPlayer {
  body: Body;
  prev: Vec3;
  yaw: number;
  pitch = 0.25;
  /** Movement frozen (the cat during hiding). */
  frozen = false;
  /** In the cage: it only looks around. */
  caged = false;
  /** The finale is on: the cat runs faster (spec finale). */
  finale = false;
  /** Infection: a cat that was a mouse has a speed of its own. */
  turned = false;
  /** A mouse looking like an object: slow on the ground, a little faster in a jump (spec hider-disguise). */
  disguised = false;
  /** Height of the ground it last stood on. */
  private ground = 0;
  /** A mouse with cheese: slower, and it does not jump (spec cheese-heist). */
  carrying = false;
  private acc = 0;
  /** A pressed jump waits this long for the ground, s; at least until the next fixed step. */
  private jumpWait = 0;
  /** Horizontal velocity, m/s. */
  private vel: [number, number] = [0, 0];
  /** The speed (m/s) at which the body came down in the last update, or null: it did not land. */
  landed: number | null = null;
  /** How much the drawn feet went up (or down) on ledges since the last update, m: the camera eases it. */
  stepped = 0;
  /** Heights of ledges taken: up to the step before the last one, in the last one, and as drawn. */
  private ledges = { before: 0, last: 0, drawn: 0 };
  /** Horizontal speed of the last step, m/s. */
  speed = 0;

  constructor(
    public role: LocalRole,
    spawn: Vec3,
    yaw: number,
  ) {
    this.body = { pos: [...spawn] as Vec3, vy: 0, onGround: true };
    this.prev = [...spawn] as Vec3;
    this.ground = spawn[1];
    this.yaw = yaw;
    if (role === "cat") this.pitch = 0.1;
  }

  /** Puts the player at a position (spawn, server correction, ghost start). */
  teleport(pos: Vec3, yaw?: number): void {
    this.body = { pos: [...pos] as Vec3, vy: 0, onGround: this.role !== "ghost" };
    this.prev = [...pos] as Vec3;
    this.ground = pos[1];
    if (yaw !== undefined) this.yaw = yaw;
    this.acc = 0;
    this.vel = [0, 0];
    this.jumpWait = 0;
    this.ledges = { before: 0, last: 0, drawn: 0 };
  }

  /** Forgets a jump that was pressed and has not begun. */
  dropJump(): void {
    this.jumpWait = 0;
  }

  setRole(role: LocalRole): void {
    this.role = role;
    this.body = { ...this.body, vy: 0 };
  }

  update(dt: number, input: InputState, map: Collision): void {
    this.yaw += input.lookYaw;
    const [lo, hi] = PITCH[this.role];
    this.pitch = Math.max(lo, Math.min(hi, this.pitch + input.lookPitch));
    if (input.jump) this.jumpWait = JUMP_BUFFER_S;
    this.landed = null;
    this.acc = Math.min(this.acc + dt, 0.25);
    while (this.acc >= MOVE.dt) {
      this.acc -= MOVE.dt;
      this.prev = [...this.body.pos] as Vec3;
      this.fixedStep(input, map);
      // A jump that has reached the ground is only held back for the upload: it does not run out.
      if (this.landed === null) this.jumpWait = Math.max(0, this.jumpWait - MOVE.dt);
    }
    // In step with the drawn feet, which are still on their way up the last ledge.
    const drawn = this.ledges.before + (this.ledges.last * this.acc) / MOVE.dt;
    this.stepped = drawn - this.ledges.drawn;
    this.ledges.drawn = drawn;
  }

  private fixedStep(input: InputState, map: Collision): void {
    if (this.caged) {
      this.speed = this.jumpWait = 0;
      return;
    }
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
    const dims = this.role === "cat" ? BODY.cat : BODY.mouse;
    const was = this.body;
    // A jump right after landing waits for the next update: the server has to hear of the ground first.
    const jump = this.jumpWait > 0 && was.onGround && !this.frozen && !this.carrying && this.landed === null;
    if (was.onGround) this.ground = was.pos[1];
    const slow = !this.disguised ? 1 : Math.abs(was.pos[1] - this.ground) < DISGUISE.airFrom ? DISGUISE.speedFactor : DISGUISE.airFactor;
    const speed = this.frozen ? 0 : this.role === "cat" ? catSpeed(this.finale) * (this.turned ? INFECTION.newCatSpeed : 1) : this.carrying ? MOVE.carrierSpeed : MOVE.mouseSpeed * slow;
    const vx = dirX * speed;
    const vz = dirZ * speed;
    this.accelerate(vx, vz, !was.onGround ? ACCEL.air : vx || vz ? ACCEL.start : ACCEL.stop);
    // Never over the limit of the moment: a disguise or the blackout slows the body at once.
    const v = Math.hypot(this.vel[0], this.vel[1]);
    if (v > speed) this.vel = [(this.vel[0] * speed) / v, (this.vel[1] * speed) / v];
    if (jump || this.frozen || this.carrying) this.jumpWait = 0;
    this.body = step(was, { vx: this.vel[0], vz: this.vel[1], jump }, MOVE.dt, map, dims);
    this.ledges.before += this.ledges.last;
    this.ledges.last = this.body.onGround && was.onGround ? this.body.pos[1] - was.pos[1] : 0;
    if (this.body.onGround && !was.onGround) this.landed = Math.max(0, -was.vy);
    this.speed = Math.hypot(this.body.pos[0] - was.pos[0], this.body.pos[2] - was.pos[2]) / MOVE.dt;
  }

  /** Moves the velocity toward the wanted one, in a straight line: it stays within the speed limit. */
  private accelerate(vx: number, vz: number, rate: number): void {
    const dx = vx - this.vel[0];
    const dz = vz - this.vel[1];
    const d = Math.hypot(dx, dz);
    const k = d <= rate * MOVE.dt ? 1 : (rate * MOVE.dt) / d;
    this.vel = [this.vel[0] + dx * k, this.vel[1] + dz * k];
  }

  /** The drawn position, between the last two fixed steps. */
  drawPos(): Vec3 {
    const a = this.acc / MOVE.dt;
    const p = this.prev;
    const c = this.body.pos;
    return [p[0] + (c[0] - p[0]) * a, p[1] + (c[1] - p[1]) * a, p[2] + (c[2] - p[2]) * a];
  }
}
