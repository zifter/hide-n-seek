// Dev-only bot debug overlay (add-solo-bots 5.2, design "Risks"): each bot's role, brain state,
// path and what is in its percept, polled from `GET /api/dev/bots/<code>` (DEV_TOOLS only).
// Loaded only from main.ts under `import.meta.env.DEV`, so it is absent from production builds.
// Use from the console: `__nooks.botDebug(true)`.
import * as THREE from "three";

interface BotInfo {
  id: string;
  name: string;
  role: string;
  mode: string;
  pos: [number, number, number];
  goal: [number, number, number] | null;
  path: [number, number, number][];
  seen: { kind: string; pos: [number, number, number] }[];
}

const COLORS: Record<string, number> = { seeker: 0xff3b6b, hider: 0x38d6ff, ghost: 0xb9b9ff };

/** Starts the overlay for the room code; returns a stop function. */
export function startBotDebug(code: () => string | null, scene: () => THREE.Scene | null): () => void {
  const panel = document.createElement("pre");
  panel.style.cssText = "position:fixed;right:8px;top:8px;z-index:50;max-width:46vw;max-height:60vh;overflow:auto;margin:0;padding:6px 8px;font:11px/1.35 ui-monospace,monospace;color:#e8f6ff;background:rgba(10,12,20,.78);border-radius:6px;pointer-events:none;white-space:pre";
  panel.dataset.botDebug = "1";
  document.body.append(panel);
  const group = new THREE.Group();
  group.name = "bot-debug";
  let attached: THREE.Scene | null = null;
  let stopped = false;
  const draw = (bots: BotInfo[]) => {
    for (const c of [...group.children]) {
      group.remove(c);
      (c as THREE.Line).geometry?.dispose();
    }
    for (const b of bots) {
      const color = COLORS[b.role] ?? 0xffffff;
      const pts = [b.pos, ...b.path, ...(b.goal ? [b.goal] : [])].map((p) => new THREE.Vector3(p[0], p[1] + 0.08, p[2]));
      if (pts.length > 1) group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, depthTest: false })));
      for (const o of b.seen) {
        const seg = [new THREE.Vector3(b.pos[0], b.pos[1] + 1.2, b.pos[2]), new THREE.Vector3(o.pos[0], o.pos[1] + 0.2, o.pos[2])];
        group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(seg), new THREE.LineBasicMaterial({ color: o.kind === "mouse" || o.kind === "seeker" ? 0xffe14d : 0x667788, transparent: true, opacity: 0.6, depthTest: false })));
      }
    }
    const s = scene();
    if (s !== attached) {
      attached?.remove(group);
      s?.add(group);
      attached = s;
    }
  };
  const poll = async () => {
    while (!stopped) {
      const c = code();
      if (c) {
        try {
          const res = await fetch(`/api/dev/bots/${c}`);
          if (res.ok) {
            const data = (await res.json()) as { bots: BotInfo[] };
            panel.textContent = data.bots
              .map((b) => `${b.name.padEnd(10)} ${b.role.padEnd(7)} ${b.mode.padEnd(11)} ${b.pos.map((x) => x.toFixed(1)).join(",")}  path ${b.path.length}  sees ${b.seen.map((o) => o.kind[0]).join("") || "-"}`)
              .join("\n") || "no bots";
            draw(data.bots);
          } else panel.textContent = `bot debug: ${res.status} (needs DEV_TOOLS)`;
        } catch {
          panel.textContent = "bot debug: offline";
        }
      }
      await new Promise((r) => setTimeout(r, 500));
    }
  };
  void poll();
  return () => {
    stopped = true;
    attached?.remove(group);
    panel.remove();
  };
}
