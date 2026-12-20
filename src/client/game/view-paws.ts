import type { PrankAnim } from "../../shared/volatile";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { attack, makeNet, MISS_HOLD_MS, netSwingPose, SWEEP_END } from "./net";

function mitt(s: number, ghost = false) {
  const pieces = [
    new T.CylinderGeometry(0.065, 0.083, 0.415, 9, 1, true).rotateX(-1.06).translate(0, -0.106, 0.198),
    new T.SphereGeometry(0.082, 10, 7).scale(1, 1.04, 1.13),
    new T.SphereGeometry(0.039, 7, 5).translate(-s * 0.056, 0.03, -0.013),
    new T.CylinderGeometry(0.071, 0.077, 0.046, 9, 1, true).rotateX(-1.06).translate(0, -0.043, 0.08),
  ];
  for (const [i, g] of pieces.entries()) {
    const rgb = new T.Color(ghost ? 0xcbdfff : [0xff8a30, 0xffedc4, 0xffedc4, 0xb44120][i]);
    const colors = new Float32Array(g.getAttribute("position").count * 3);
    for (let j = 0; j < colors.length; j += 3) rgb.toArray(colors, j);
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
  }
  const m = new T.Mesh(
    mergeGeometries(pieces)!,
    new T.MeshLambertMaterial({ vertexColors: true, transparent: ghost, opacity: ghost ? 0.63 : 1, depthWrite: !ghost }),
  );
  m.rotation.y = 0.62 * s;
  return m;
}
/** Camera-local cosmetics only. The server and HUD retain their original clocks. */
export class ViewPaws {
  readonly root = new T.Group();
  readonly net = makeNet();
  readonly right = mitt(1);
  readonly left = mitt(-1);
  readonly ghost = mitt(1, true);
  gesture: PrankAnim = "wobble";
  private released = Infinity;
  private previous = -1;
  constructor(private readonly legacy = false) {
    this.root.add(this.net, this.left, this.right, this.ghost);
    this.net.scale.setScalar(0.8);
    if (legacy) {
      this.net.position.set(0.28, -0.32, -0.1);
      this.left.visible = this.right.visible = this.ghost.visible = false;
    }
    this.root.visible = false;
  }
  update(now: number, elapsed: number, confirmed: boolean, input: boolean, aspect: number, prankMs = -1) {
    const prank = prankMs >= 0 && prankMs < 600;
    if (this.legacy) {
      this.net.visible = !prank;
      if (!prank) netSwingPose(this.net, elapsed, now);
      return;
    }
    this.ghost.visible = prank;
    this.net.visible = this.left.visible = this.right.visible = !prank;
    if (prank) {
      const f = prankMs / 600;
      const pinch = Math.sin(Math.PI * Math.pow(f, 0.54));
      this.ghost.position.set(0.287 - 0.12 * pinch, -0.47 + 0.314 * pinch, -0.437);
      const flick = this.gesture === "flicker" ? Math.sin(4 * Math.PI * f) * 0.48 : 0;
      const flinch = this.gesture === "snap" ? -0.16 * Math.sin(Math.PI * f) : 0;
      this.ghost.position.x += this.gesture === "swing" ? 0.19 * Math.sin(2 * Math.PI * f) : 0;
      this.ghost.position.y += flinch;
      this.ghost.rotation.z = pinch * (this.gesture === "fall" ? 1.55 : 1.14) + flick;
      return;
    }
    if (elapsed < this.previous) this.released = Infinity;
    this.previous = elapsed;
    if (input && elapsed >= SWEEP_END && !confirmed) this.released = Math.min(this.released, elapsed);
    const ms = confirmed ? elapsed : elapsed + Math.max(0, SWEEP_END + MISS_HOLD_MS - this.released);
    const motion = attack(ms, confirmed);
    const { coil, reach, lift } = motion;
    const width = Math.min(1, aspect / 1.53);
    this.right.position.set(
      width * (0.299 + 0.101 * coil - 0.385 * reach),
      -0.255 + 0.148 * coil + 0.048 * reach + 0.055 * lift + 0.004 * Math.sin(now * 0.004),
      -0.474 - 0.08 * reach,
    );
    this.left.position.set(-width * (0.325 + 0.06 * reach), -0.41 + 0.152 * coil + 0.058 * reach, -0.464);
    motion.angles[0] -= 0.186 * (1 - coil) * (1 - reach);
    this.net.position
      .set(0, 0, 0.105 * 0.8)
      .applyEuler(new T.Euler(...motion.angles, "YXZ"))
      .add(this.right.position);
    netSwingPose(this.net, ms, now, motion);
  }
  dispose() {
    this.root.traverse((o) => {
      if (o instanceof T.SkinnedMesh) o.skeleton.dispose();
      if (o instanceof T.Mesh) {
        o.material.dispose();
        o.geometry.dispose();
      }
    });
    this.root.removeFromParent();
  }
}
