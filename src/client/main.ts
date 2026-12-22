import "./ui/styles/tokens.css";
import "./ui/styles/base.css";
import "./ui/styles/hud.css";
import "./ui/styles/screens.css";
import "./ui/styles/version.css";
import { FLAT } from "../shared/maps/flat";
import { App } from "./app";
import { startWalkabout } from "./game/walkabout";
import type { LocalRole } from "./game/local-player";
import { DesktopInput, MergedInput, type InputSource } from "./input/input";
import { TouchInput } from "./input/touch";
import { createStage } from "./scene/stage";
import { backdropCamera, createWorld } from "./scene/world";
import { isTouchDevice, loadSettings } from "./settings";
import { initDebug } from "./ui/debug";
import { initLang } from "./ui/i18n";
import { injectSprite } from "./ui/icons";
import { setReduceMotion } from "./ui/motion";
import { Router } from "./ui/router";
import { statsOverlay } from "./ui/stats";

initLang();
injectSprite();
const debug = initDebug();
const settings = loadSettings();
setReduceMotion(settings.reduceMotion);
const canvas = document.getElementById("stage") as HTMLCanvasElement;
const stage = createStage(canvas, settings.quality);
const root = document.getElementById("app")!;
const router = new Router(root);
const world = await createWorld(stage, FLAT, settings.quality);
if (debug.enabled) statsOverlay(stage.engine, stage.scene, () => (world.view.setBoxesVisible(!world.view.boxesVisible), world.view.boxesVisible));

interface Features {
  bots?: boolean;
}
const features: Features = await fetch("/api/features")
  .then((r) => (r.ok ? (r.json() as Promise<Features>) : {}))
  .catch(() => ({}));

const walk = new URLSearchParams(location.search).get("walk");
let app: App | null = null;
if (debug.enabled && (walk === "mouse" || walk === "cat" || walk === "ghost")) {
  startWalkabout(stage, world, walk as LocalRole);
} else {
  const desktop = new DesktopInput(canvas, settings.mouseSensitivity, settings.invertY);
  const touch = isTouchDevice();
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
    botsAvailable: features.bots === true,
    touch,
    makeTouch: (root) => {
      touchInput = new TouchInput(root);
      touchInput.sensitivity = settings.touchSensitivity;
      touchInput.invertY = settings.invertY;
      return touchInput;
    },
    backdrop: () => backdropCamera(stage),
    onSettings: (s) => {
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
