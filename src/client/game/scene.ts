// Builds the three.js scene from the shared map data (design D7, D12). Static boxes are merged
// into one mesh per material to keep draw calls low on phones; interactive objects (props,
// doors, lamps) are separate meshes so pranks can animate them.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { doorArt } from "../../shared/art/placement";
import { PROP_SIZE, type PropKind } from "../../shared/constants";
import type { BoxTag, GameMap } from "../../shared/map";

export const TAG_COLOR: Record<BoxTag, number> = {
  ground: 0x7d9b68,
  floor: 0xc2b29a,
  wall: 0xe2dccf,
  furniture: 0x9a7a5a,
  stairs: 0xb39a78,
  bush: 0x4b8a45,
  fence: 0x8a7a63,
  ceiling: 0xefe8da,
  door: 0x7b5b3e,
};

const matCache = new Map<number, THREE.MeshLambertMaterial>();
export function lambert(color: number): THREE.MeshLambertMaterial {
  let m = matCache.get(color);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color });
    matCache.set(color, m);
  }
  return m;
}

/** A gray-box mesh for a disguise prop kind, with its bottom at y = 0. */
export function propMesh(kind: PropKind, color?: number): THREE.Mesh {
  const [sx, sy, sz] = PROP_SIZE[kind];
  let geo: THREE.BufferGeometry;
  let c = color;
  switch (kind) {
    case "mug":
      geo = new THREE.CylinderGeometry(sx / 2, sx / 2.2, sy, 12);
      c ??= 0xd9d4c7;
      break;
    case "jar":
      geo = new THREE.CylinderGeometry(sx / 2, sx / 2, sy, 12);
      c ??= 0x9fc4c8;
      break;
    case "cactus":
      geo = new THREE.CylinderGeometry(sx / 2, sx / 2.6, sy, 10);
      c ??= 0x5f9c55;
      break;
    case "book":
      geo = new THREE.BoxGeometry(sx, sy, sz);
      c ??= 0xa8443b;
      break;
    case "slipper":
      geo = new THREE.BoxGeometry(sx, sy, sz);
      c ??= 0x6c7fb0;
      break;
  }
  geo.translate(0, sy / 2, 0);
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: c }));
}

export interface SceneParts {
  scene: THREE.Scene;
  props: Map<string, THREE.Object3D>;
  doors: Map<string, THREE.Object3D>;
  /** `level` is the prank's light level (1 lit, 0 off): the dressed scene's point lights follow it. */
  lamps: Map<string, { mesh: THREE.Mesh; light: THREE.Object3D | null; level?: number }>;
  holes: THREE.Object3D[];
  dispose(): void;
}

export function buildScene(map: GameMap): SceneParts {
  const parts = buildGrayBox(map);
  parts.scene.traverse((o) => (o.userData.levelPart = true));
  return parts;
}

function buildGrayBox(map: GameMap): SceneParts {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xa9c6e3);
  scene.fog = new THREE.Fog(0xa9c6e3, 25, 60);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6b5e4a, 2.0));
  const sun = new THREE.DirectionalLight(0xffffff, 1.2);
  sun.position.set(8, 20, 6);
  scene.add(sun);

  // Merge static boxes per tag.
  const byTag = new Map<BoxTag, THREE.BufferGeometry[]>();
  for (const b of map.boxes) {
    const g = new THREE.BoxGeometry(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]);
    g.translate((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
    (byTag.get(b.tag) ?? byTag.set(b.tag, []).get(b.tag)!).push(g);
  }
  const statics: THREE.Mesh[] = [];
  for (const [tag, geos] of byTag) {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, lambert(TAG_COLOR[tag]));
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    scene.add(mesh);
    statics.push(mesh);
  }

  const props = new Map<string, THREE.Object3D>();
  for (const p of map.props) {
    const pivot = new THREE.Group();
    pivot.position.set(p.pos[0], p.pos[1], p.pos[2]);
    pivot.rotation.y = p.yaw;
    pivot.add(propMesh(p.kind));
    scene.add(pivot);
    props.set(p.id, pivot);
  }

  const doors = new Map<string, THREE.Object3D>();
  const doorMat = lambert(0x7b5b3e);
  for (const d of map.doors) {
    const hinge = new THREE.Group();
    // Open doors fold flat against the wall (doorArt), as in the dressed scene.
    const pose = doorArt(d);
    hinge.position.set(pose.pos[0], pose.pos[1], pose.pos[2]);
    hinge.rotation.y = pose.yaw;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(d.width, d.height, 0.04), doorMat);
    panel.position.set(d.width / 2, d.height / 2, 0);
    hinge.add(panel);
    scene.add(hinge);
    doors.set(d.id, hinge);
  }

  const lamps = new Map<string, { mesh: THREE.Mesh; light: THREE.Object3D | null }>();
  for (const l of map.lamps) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff2c0 }));
    mesh.position.set(l.pos[0], l.pos[1], l.pos[2]);
    scene.add(mesh);
    lamps.set(l.id, { mesh, light: null });
  }

  const holes: THREE.Object3D[] = [];
  for (const h of map.mouseHoles) {
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0x1a1410, side: THREE.DoubleSide }));
    // Arch on the nearest wall plane (holes sit next to walls facing -x in the gray box).
    hole.position.set(h.pos[0] + 0.28, h.pos[1] + 0.001, h.pos[2]);
    hole.rotation.y = -Math.PI / 2;
    scene.add(hole);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 24), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.35 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(h.pos[0], h.pos[1] + 0.01, h.pos[2]);
    scene.add(ring);
    holes.push(hole, ring);
  }

  return {
    scene,
    props,
    doors,
    lamps,
    holes,
    dispose() {
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    },
  };
}

export function cheeseMesh(): THREE.Mesh {
  const g = new THREE.CylinderGeometry(0.12, 0.12, 0.08, 3, 1, false, 0, Math.PI * 2);
  g.translate(0, 0.04, 0);
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xf2c43c, emissive: 0x3a2a00 }));
}
