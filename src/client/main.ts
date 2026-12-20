import "./ui/styles/tokens.css";
import "./ui/styles/base.css";
import "./ui/styles/hud.css";
import "./ui/styles/screens.css";
import "./ui/styles/version.css";
import { FLAT } from "../shared/maps/flat";
import { App } from "./app";
import { startWalkabout } from "./game/walkabout";
import type { LocalRole } from "./game/local-player";
import { DesktopInput } from "./input/input";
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
  const input = new DesktopInput(canvas, settings.mouseSensitivity, settings.invertY);
  app = new App({
    stage,
    world,
    router,
    root,
    input,
    settings,
    botsAvailable: features.bots === true,
    touch: isTouchDevice(),
    backdrop: () => backdropCamera(stage),
    onSettings: (s) => {
      input.sensitivity = s.mouseSensitivity;
      input.invertY = s.invertY;
    },
  });
  await app.route();
}
document.getElementById("boot")?.remove();

if (import.meta.env.DEV) (window as unknown as { __nooks: unknown }).__nooks = { stage, router, world, app };
