import "./ui/styles/tokens.css";
import "./ui/styles/base.css";
import "./ui/styles/hud.css";
import "./ui/styles/screens.css";
import "./ui/styles/version.css";
import { MAP } from "../shared/maps/active";
import { App } from "./app";
import { startWalkabout } from "./game/walkabout";
import type { LocalRole } from "./game/local-player";
import { DesktopInput, MergedInput, type InputSource } from "./input/input";
import { TouchInput } from "./input/touch";
import { AutoQuality, type QualitySetting } from "./scene/quality";
import { createStage } from "./scene/stage";
import { createPoster } from "./scene/poster";
import { backdropCamera, createWorld } from "./scene/world";
import { isTouchDevice, loadSettings } from "./settings";
import { initDebug } from "./ui/debug";
import { Feedback } from "./ui/feedback";
import { initLang } from "./ui/i18n";
import { injectSprite } from "./ui/icons";
import { reducedMotion, setReduceMotion } from "./ui/motion";
import { Router } from "./ui/router";
import { statsOverlay } from "./ui/stats";

initLang();
injectSprite();
const debug = initDebug();
const settings = loadSettings();
setReduceMotion(settings.reduceMotion);
// Sound starts with the first press or key: browsers allow audio only from a gesture. Every button
// answers with a tap.
const feedback = new Feedback(() => settings);
for (const type of ["pointerdown", "pointerup", "keydown"] as const) window.addEventListener(type, () => feedback.unlock(), { capture: true, passive: true });
window.addEventListener("click", (e) => (e.target as Element | null)?.closest?.("button:not(.tbtn)") && feedback.cue("tap"), { capture: true, passive: true });
const canvas = document.getElementById("stage") as HTMLCanvasElement;
const touch = isTouchDevice();
let graphics = settings.quality;
let auto = new AutoQuality(touch);
const firstQuality = graphics === "auto" ? auto.step.quality : graphics;
const stage = createStage(canvas, firstQuality);
const root = document.getElementById("app")!;
const router = new Router(root);
const featuresAnswer = loadFeatures();
const world = await createWorld(stage, MAP, firstQuality);
world.setCalm(reducedMotion());
/** Applies the graphics setting; choosing Auto again starts it afresh. */
function setGraphics(setting: QualitySetting): void {
  if (setting === graphics) return;
  graphics = setting;
  if (setting === "auto") auto = new AutoQuality(touch);
  const step = setting === "auto" ? auto.step : { quality: setting, scale: 1 };
  world.setQuality(step.quality, step.scale);
}
stage.scene.onBeforeRenderObservable.add(() => {
  // Before drawing: a new resolution clears the canvas, which must not reach the screen empty.
  // Frames count once the art is in: loading it is slow on any level.
  if (graphics !== "auto" || !world.view.settled) return;
  const step = auto.frame(stage.engine.getDeltaTime());
  if (step) world.setQuality(step.quality, step.scale);
});
if (debug.enabled) statsOverlay(stage.engine, stage.scene, () => (world.view.setBoxesVisible(!world.view.boxesVisible), world.view.boxesVisible));

interface Features {
  bots?: boolean;
}
/** Asked while the world loads. */
function loadFeatures(): Promise<Features> {
  return fetch("/api/features")
    .then((r) => (r.ok ? (r.json() as Promise<Features>) : {}))
    .catch(() => ({}));
}
const features = await featuresAnswer;
// Only now, so that it does not fade before the menu has placed the camera.
const poster = createPoster(stage, world.view);

const walk = new URLSearchParams(location.search).get("walk");
let app: App | null = null;
if (debug.enabled && (walk === "mouse" || walk === "cat" || walk === "ghost")) {
  poster.remove();
  startWalkabout(stage, world, walk as LocalRole);
} else {
  const desktop = new DesktopInput(canvas, settings.mouseSensitivity, settings.invertY);
  let touchInput: TouchInput | null = null;
  // The touch layer is built by the app inside its session root; input reads both.
  // The touch layer always exists (a tablet may switch to fingers mid-game); it stays hidden until
  // the device is in touch mode.
  const input: InputSource = new MergedInput([desktop, { read: () => touchInput!.read(), reset: () => touchInput?.reset(), dispose: () => touchInput?.dispose() }]);
  app = new App({
    stage,
    world,
    router,
    root,
    input,
    mouseLook: () => desktop.mouseLook,
    lockMouse: () => desktop.lock(),
    settings,
    feedback,
    botsAvailable: features.bots === true,
    touch,
    makeTouch: (root) => {
      touchInput = new TouchInput(root);
      touchInput.sensitivity = settings.touchSensitivity;
      touchInput.invertY = settings.invertY;
      return touchInput;
    },
    backdrop: () => backdropCamera(stage, () => poster.shown),
    uncover: () => poster.remove(),
    onSettings: (s) => {
      setGraphics(s.quality);
      world.setCalm(reducedMotion());
      desktop.sensitivity = s.mouseSensitivity;
      desktop.invertY = s.invertY;
      if (touchInput) {
        touchInput.sensitivity = s.touchSensitivity;
        touchInput.invertY = s.invertY;
      }
    },
  });
  await app.route();
}
document.getElementById("boot")?.remove();

if (import.meta.env.DEV) (window as unknown as { __nooks: unknown }).__nooks = { stage, router, world, app };
