// Development overlay (rebuild-on-babylon 3.5): frame rate, triangles and draw calls, plus the
// collision boxes toggle (also the B key). Shown in development builds and with ?debug=1.
import type { Engine } from "@babylonjs/core/Engines/engine";
import { SceneInstrumentation } from "@babylonjs/core/Instrumentation/sceneInstrumentation";
import type { Scene } from "@babylonjs/core/scene";
import { h } from "./dom";

export interface StatsOverlay {
  dispose(): void;
}

export function statsOverlay(engine: Engine, scene: Scene, toggleBoxes?: () => boolean): StatsOverlay {
  const inst = new SceneInstrumentation(scene);
  inst.captureFrameTime = false;
  const line = h("span", { class: "num" });
  const boxes = toggleBoxes ? (h("button", { type: "button", class: "quiet", text: "Boxes" }) as HTMLButtonElement) : null;
  const el = h("div", { class: "dev-stats", "aria-hidden": "true" }, line, boxes);
  document.body.append(el);
  const flip = () => {
    const on = toggleBoxes?.();
    boxes?.classList.toggle("on", !!on);
  };
  boxes?.addEventListener("click", flip);
  const onKey = (e: KeyboardEvent) => {
    if (e.code === "KeyB" && !e.repeat && toggleBoxes) flip();
  };
  window.addEventListener("keydown", onKey);
  // Sampled right after a frame is drawn, shown twice a second.
  let tris = 0;
  let draws = 0;
  const obs = scene.onAfterRenderObservable.add(() => {
    tris = Math.round(scene.getActiveIndices() / 3);
    draws = inst.drawCallsCounter.current;
  });
  const timer = setInterval(() => {
    line.textContent = `${engine.getFps().toFixed(0)} fps · ${tris.toLocaleString("en")} tris · ${draws} draws`;
  }, 500);
  return {
    dispose() {
      clearInterval(timer);
      scene.onAfterRenderObservable.remove(obs);
      window.removeEventListener("keydown", onKey);
      inst.dispose();
      el.remove();
    },
  };
}
