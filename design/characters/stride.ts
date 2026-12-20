import * as T from "three";
import { side } from "./cast";
export const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const wave = (phase: number) => Math.sin(2 * Math.PI * phase);
const { lerp, smoothstep: ease } = T.MathUtils;
const down = v(0, -1);
export type Bones = Record<string, T.Bone>;
function link(bone: T.Bone, a: T.Vector3, b: T.Vector3) {
  const axis = b.clone().sub(a);
  bone.position.copy(a);
  bone.scale.y = axis.length() / 0.2;
  bone.quaternion.setFromUnitVectors(down, axis.normalize());
}
/** Two segments, with a knee/elbow pole projected onto the plane normal to the reach. */
export function solve(b: Bones, s: number, leg: boolean, start: T.Vector3, end: T.Vector3, pole: T.Vector3, length: number) {
  const axis = end.clone().sub(start),
    distance = axis.length();
  axis.normalize();
  pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  const middle = start
    .clone()
    .lerp(end, 0.5)
    .addScaledVector(pole, Math.sqrt(Math.max(0.0005, length * length - distance * distance * 0.25)));
  const id = side(s);
  link(b[(leg ? "leg" : "arm") + id]!, start, middle);
  link(b[(leg ? "shin" : "forearm") + id]!, middle, end);
  b[(leg ? "foot" : "paw") + id]!.position.copy(end);
}
export class Stride {
  phase = 0;
  speed = 0;
  moving = false;
  blend = 0;
  run = 0;
  jump = 0;
  landing = 0;
  airborne = false;
  private direction = v(0, 0, -1);
  private anchors = new Map<number, T.Vector3>();
  private inverse = new T.Matrix4();
  private previous: T.Vector3 | null = null;
  private stride = 0;
  constructor(
    private cat: boolean,
    private height: number,
  ) {}
  advance(dt: number, speed: number, air: boolean, loaded: boolean, world?: T.Matrix4) {
    const delta = v(0, 0, -speed * dt);
    if (world) {
      const p = v().setFromMatrixPosition(world);
      this.inverse.copy(world).invert();
      if (this.previous) delta.subVectors(p, this.previous);
      this.previous = p;
      delta.y = 0;
      if (delta.length() > Math.max(this.height * 0.55, 4 * dt)) {
        this.anchors.clear();
        delta.setScalar(0);
      }
      if (delta.lengthSq() > 1e-10) this.direction.copy(delta).transformDirection(this.inverse);
    }
    this.speed = lerp(this.speed, speed, 1 - Math.exp(-dt / 0.08));
    this.moving = this.speed > (this.moving ? 0.1 : 0.18);
    this.blend = lerp(this.blend, this.moving ? 1 : 0, 1 - Math.exp(-dt / 0.055));
    this.run = ease(this.speed, this.cat ? 1.1 : 0.65, this.cat ? 2.1 : 1.35);
    const walk = (this.cat ? 0.72 : 0.36) * T.MathUtils.clamp(this.speed / (this.cat ? 0.9 : 0.6), 0.42, 1);
    this.stride = lerp(walk, this.cat ? 1.4 : loaded ? 0.9 : 1, this.run);
    if (!air) this.phase = (this.phase + delta.length() / this.stride) % 1;
    if (this.airborne && !air) this.landing = 1;
    else this.landing = Math.max(0, this.landing - (dt * 30) / (this.cat ? 8 : 6));
    this.jump = air ? Math.min(1, this.jump + (dt * 30) / (this.cat ? 4 : 3)) : 0;
    this.airborne = air;
    if (air || !this.moving) this.anchors.clear();
  }
  feet(b: Bones, hip: T.Vector3, world?: T.Matrix4, vertical = 0) {
    const stance = lerp(0.55, this.cat ? 4 / 14 : 0.185, this.run);
    for (const s of [-1, 1]) {
      const p = (this.phase + (s < 0 ? 0.5 : 0)) % 1;
      const q = Math.max(0, (p - stance) / (1 - stance));
      const travel = this.stride / this.height;
      const reach = travel * stance * 0.5;
      const swing = wave(q * 0.5);
      const z = p <= stance ? travel * p - reach : reach * (1 - 2 * ease(q, 0.18, 0.89)) + 0.092 * wave(q);
      const foot = v(s * lerp(0.145, 0.112, this.blend), 0.05 + (0.079 + 0.118 * this.run) * swing * this.blend, 0.048 * s * (1 - this.blend));
      foot.addScaledVector(this.direction, -z * this.blend);
      if (this.airborne) {
        foot.lerp(v(s * 0.12, 0.16 + 0.1 * s - 0.013 * vertical, s * 0.155), this.jump);
      }
      if (world && p <= stance && this.moving && !this.airborne) {
        let point = this.anchors.get(s);
        if (!point) {
          point = foot.clone().applyMatrix4(world);
          this.anchors.set(s, point);
        }
        const lock = point.clone().applyMatrix4(this.inverse);
        if (Math.abs(lock.y - 0.05) < 0.035 && lock.distanceTo(hip) < 0.52) foot.copy(lock);
        else this.anchors.delete(s);
      } else this.anchors.delete(s);
      const ankle = b["foot" + side(s)]!;
      ankle.rotation.x = this.airborne ? -0.41 * this.jump : -0.86 * swing * (1 - ease(q, 0.42, 0.9)) * this.run;
      solve(b, s, true, hip.clone().add(v(0.098 * s)), foot, v(s * 0.24, 0, -1), 0.192);
    }
  }
}
