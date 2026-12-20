// Canvas textures for the halt's structure kit (add-halt-art): brick, plaster with a dado, painted
// brick, white tiles, a plank canopy, stone flags, quarry tiles, the night backdrop on the
// platform's track side, and the parcel belt surface. Texture space is metres (the architecture
// panels carry UVs in metres); each texture states its tile size and sets its own repeat.
import * as THREE from "three";
import type { CeilingKind, FloorKind, WallKind } from "./moods";

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Bricks in running bond on a mortar ground, `rows` courses per tile. */
function bricks(ctx: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number, rows: number, cols: number, tones: string[], mortar: string): void {
  ctx.fillStyle = mortar;
  ctx.fillRect(x0, y0, w, h);
  const bh = h / rows;
  const bw = w / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = -1; c <= cols; c++) {
      const x = x0 + c * bw + (r % 2 ? bw / 2 : 0);
      ctx.fillStyle = tones[(r * 7 + c * 3 + 11) % tones.length]!;
      ctx.fillRect(Math.max(x0, x + 2), y0 + r * bh + 2, Math.min(bw - 4, x0 + w - x - 2), bh - 4);
    }
  }
}

/** 1 m x 1 m of red brick. */
function brick(): THREE.Texture {
  const t = canvasTexture(256, 256, (ctx) => bricks(ctx, 0, 0, 256, 256, 13, 4, ["#9a4b38", "#a5543e", "#8d4433", "#a95b45", "#93503b"], "#cdbfa8"));
  t.repeat.set(1, 1);
  return t;
}

/** 1 m x 3 m: cream plaster over a dark-green dado to 1 m with a wooden rail and a skirting board. */
function plaster(): THREE.Texture {
  const H = 384;
  const y = (m: number) => H - (m / 3) * H;
  const t = canvasTexture(128, H, (ctx) => {
    ctx.fillStyle = "#efe2c4";
    ctx.fillRect(0, 0, 128, H);
    ctx.fillStyle = "rgba(160,130,90,0.08)";
    for (let i = 0; i < 40; i++) ctx.fillRect((i * 37) % 128, (i * 53) % H, 14, 3);
    ctx.fillStyle = "#3f6a54";
    ctx.fillRect(0, y(1), 128, H - y(1));
    ctx.fillStyle = "rgba(20,40,30,0.3)";
    for (let c = 0; c < 4; c++) ctx.fillRect(c * 32, y(1), 2, H - y(1));
    ctx.fillStyle = "#7a5232";
    ctx.fillRect(0, y(1.05), 128, y(1) - y(1.05));
    ctx.fillRect(0, y(0.15), 128, H - y(0.15));
    ctx.fillStyle = "#a07850";
    ctx.fillRect(0, y(2.85), 128, y(2.8) - y(2.85));
  });
  t.repeat.set(1, 1 / 3);
  return t;
}

/** 1 m x 3 m: brick painted cream above, railway green below 1.2 m, a black line between. */
function paintedBrick(): THREE.Texture {
  const H = 384;
  const y = (m: number) => H - (m / 3) * H;
  const t = canvasTexture(128, H, (ctx) => {
    bricks(ctx, 0, 0, 128, y(1.2), 22, 2, ["#e6dcc2", "#ece3cb", "#e0d6bb"], "#cfc4a8");
    bricks(ctx, 0, y(1.2), 128, H - y(1.2), 10, 2, ["#3f6a54", "#456f59", "#3a634e"], "#2f5240");
    ctx.fillStyle = "#1e1e1e";
    ctx.fillRect(0, y(1.22), 128, y(1.2) - y(1.22));
  });
  t.repeat.set(1, 1 / 3);
  return t;
}

/** 1 m x 3 m: white glazed tiles to 1.5 m with a blue band, plaster above. */
function tiles(): THREE.Texture {
  const H = 384;
  const y = (m: number) => H - (m / 3) * H;
  const t = canvasTexture(128, H, (ctx) => {
    ctx.fillStyle = "#efe6d2";
    ctx.fillRect(0, 0, 128, H);
    ctx.fillStyle = "#c9cfcd";
    ctx.fillRect(0, y(1.5), 128, H - y(1.5));
    const s = 128 / 6;
    for (let r = 0; r * s < H - y(1.5); r++) for (let c = 0; c < 6; c++) {
      ctx.fillStyle = (r + c) % 5 ? "#f4f5f1" : "#e9ecea";
      ctx.fillRect(c * s + 1, y(1.5) + r * s + 1, s - 2, s - 2);
    }
    ctx.fillStyle = "#2f5d8a";
    ctx.fillRect(0, y(1.5), 128, s * 0.6);
    ctx.fillRect(0, y(0.15), 128, H - y(0.15));
  });
  t.repeat.set(1, 1 / 3);
  return t;
}

/** 2 m x 2 m: dark painted canopy boards with a cross beam (the platform's ceiling). */
function canopy(): THREE.Texture {
  const t = canvasTexture(256, 256, (ctx) => {
    const tones = ["#4a5048", "#535a50", "#474d45", "#50574d"];
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = tones[i % 4]!;
      ctx.fillRect(i * 25.6, 0, 25.6, 256);
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(i * 25.6, 0, 2, 256);
    }
    ctx.fillStyle = "#2f5d4a";
    ctx.fillRect(0, 112, 256, 32);
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.fillRect(0, 142, 256, 4);
  });
  t.repeat.set(0.5, 0.5);
  return t;
}

/** 1 m x 1 m: worn stone flags. */
function flags(): THREE.Texture {
  const t = canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = "#6a6860";
    ctx.fillRect(0, 0, 256, 256);
    const tones = ["#9d998c", "#a6a294", "#958f82", "#aaa598"];
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
      ctx.fillStyle = tones[r * 2 + c]!;
      ctx.fillRect(c * 128 + (r ? 40 : 0) - (r && c ? 0 : 0) + 3, r * 128 + 3, 122, 122);
    }
    ctx.fillStyle = "rgba(60,60,55,0.15)";
    for (let i = 0; i < 30; i++) ctx.fillRect((i * 71) % 256, (i * 43) % 256, 9, 2);
  });
  t.repeat.set(1, 1);
  return t;
}

/** 1 m x 1 m: red and buff quarry tiles in a checker (corridor and kitchen). */
function quarry(): THREE.Texture {
  const t = canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = "#5a4436";
    ctx.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      ctx.fillStyle = (r + c) % 2 ? "#a4553c" : "#c49a6c";
      ctx.fillRect(c * 64 + 2, r * 64 + 2, 60, 60);
    }
  });
  t.repeat.set(1, 1);
  return t;
}

/**
 * 4 m x 3 m: the platform's track side at night, painted on its north wall (the collision is a
 * solid wall there, so the art shows a solid backdrop): the platform lip, a picket fence, the
 * track bed in shadow, dark hills, a deep-blue sky with stars and a distant signal light.
 */
function nightBackdrop(): THREE.Texture {
  const W = 512;
  const H = 384;
  const y = (m: number) => H - (m / 3) * H;
  const t = canvasTexture(W, H, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, y(0.9));
    sky.addColorStop(0, "#0b1430");
    sky.addColorStop(1, "#2c3c66");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#f2f0d8";
    for (let i = 0; i < 40; i++) ctx.fillRect((i * 97) % W, (i * 61) % (y(1.4) | 0), i % 5 ? 1 : 2, i % 5 ? 1 : 2);
    ctx.fillStyle = "#18223a";
    ctx.beginPath();
    ctx.moveTo(0, y(1.0));
    for (let x = 0; x <= W; x += 32) ctx.lineTo(x, y(1.0 + 0.25 * Math.sin(x / 70) + 0.12 * Math.sin(x / 23)));
    ctx.lineTo(W, y(0.6));
    ctx.lineTo(0, y(0.6));
    ctx.fill();
    // A signal post with a green light.
    ctx.fillStyle = "#11151d";
    ctx.fillRect(400, y(1.9), 6, y(0.6) - y(1.9));
    ctx.fillStyle = "#7dff9a";
    ctx.fillRect(397, y(1.9), 12, 10);
    // Track bed and rails in shadow.
    ctx.fillStyle = "#151820";
    ctx.fillRect(0, y(0.6), W, y(0.3) - y(0.6));
    ctx.fillStyle = "#525a66";
    ctx.fillRect(0, y(0.48), W, 3);
    ctx.fillRect(0, y(0.38), W, 3);
    // Picket fence along the platform edge.
    ctx.fillStyle = "#cfc8b4";
    for (let x = 4; x < W; x += 24) {
      ctx.fillRect(x, y(1.05), 10, y(0.3) - y(1.05));
      ctx.fillRect(x + 2, y(1.1), 6, 6);
    }
    ctx.fillRect(0, y(0.95), W, 8);
    ctx.fillRect(0, y(0.55), W, 8);
    // The platform lip: white-edged stone.
    ctx.fillStyle = "#8f8b80";
    ctx.fillRect(0, y(0.3), W, H - y(0.3));
    ctx.fillStyle = "#e8e4d6";
    ctx.fillRect(0, y(0.3), W, 10);
  });
  t.repeat.set(1 / 4, 1 / 3);
  return t;
}

const cache = new Map<string, THREE.Texture>();
const once = (k: string, f: () => THREE.Texture) => cache.get(k) ?? cache.set(k, f()).get(k)!;

export function wallTextureFor(kind: Exclude<WallKind, "house">): THREE.Texture {
  return once(`wall:${kind}`, { brick, plaster, "painted-brick": paintedBrick, tiles, "night-backdrop": nightBackdrop }[kind]);
}
export function floorTextureFor(kind: Exclude<FloorKind, "wood">): THREE.Texture {
  return once(`floor:${kind}`, { flags, quarry }[kind]);
}
export function ceilingTextureFor(kind: Exclude<CeilingKind, "plaster">): THREE.Texture {
  return once(`ceiling:${kind}`, { canopy }[kind]);
}

/**
 * The belt surface, one 0.5 m tile along +x: dark rubber slats with a yellow chevron pointing in
 * the direction of travel (`dir` -1 west, +1 east).
 */
export function beltTexture(dir: number): THREE.Texture {
  return once(`belt:${dir}`, () =>
    canvasTexture(128, 128, (ctx) => {
      ctx.fillStyle = "#2a2a2c";
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = "#3a3a3d";
      for (let i = 0; i < 4; i++) ctx.fillRect(i * 32, 0, 24, 128);
      ctx.fillStyle = "#e2b83a";
      ctx.beginPath();
      const tip = dir < 0 ? 28 : 100;
      const back = dir < 0 ? 84 : 44;
      ctx.moveTo(tip, 64);
      ctx.lineTo(back, 24);
      ctx.lineTo(back + (dir < 0 ? 18 : -18), 24);
      ctx.lineTo(tip + (dir < 0 ? 18 : -18), 64);
      ctx.lineTo(back + (dir < 0 ? 18 : -18), 104);
      ctx.lineTo(back, 104);
      ctx.closePath();
      ctx.fill();
    }),
  );
}
