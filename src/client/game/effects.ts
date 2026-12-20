// Short visual effects: the disguise/catch "poof" (a puff of particles). Pooled, cheap on phones.
import * as THREE from "three";
import type { Vec3 } from "../../shared/map";

interface Puff {
  points: THREE.Points;
  vel: Float32Array;
  start: number;
  life: number;
}

export class Effects {
  private puffs: Puff[] = [];
  private material = new THREE.PointsMaterial({ color: 0xffffff, size: 0.06, transparent: true, depthWrite: false });

  constructor(private scene: THREE.Scene) {}

  setScene(scene: THREE.Scene): void {
    this.scene = scene;
  }

  poof(at: Vec3, count = 24, life = 450): void {
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = at[0];
      pos[i * 3 + 1] = at[1] + 0.15;
      pos[i * 3 + 2] = at[2];
      const a = Math.random() * Math.PI * 2;
      const up = Math.random() * 0.8 + 0.3;
      vel[i * 3] = Math.cos(a) * 0.9;
      vel[i * 3 + 1] = up;
      vel[i * 3 + 2] = Math.sin(a) * 0.9;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const points = new THREE.Points(g, this.material.clone());
    this.scene.add(points);
    this.puffs.push({ points, vel, start: performance.now(), life });
  }

  clear(): void {
    for (const p of this.puffs) this.release(p);
    this.puffs.length = 0;
  }

  private release(p: Puff): void {
    p.points.removeFromParent();
    p.points.geometry.dispose();
    (p.points.material as THREE.Material).dispose();
  }

  update(now: number, dt: number): void {
    for (const p of [...this.puffs]) {
      const k = (now - p.start) / p.life;
      if (k >= 1) {
        this.release(p);
        this.puffs.splice(this.puffs.indexOf(p), 1);
        continue;
      }
      const attr = p.points.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < p.vel.length; i++) (attr.array as Float32Array)[i]! += p.vel[i]! * dt;
      attr.needsUpdate = true;
      (p.points.material as THREE.PointsMaterial).opacity = 1 - k;
    }
  }
}
