import "./ui/styles/tokens.css";
import "./ui/styles/base.css";
import "./ui/styles/hud.css";
import "./ui/styles/screens.css";
import "./ui/styles/version.css";
import { FLAT } from "../shared/maps/flat";
import { startWalkabout } from "./game/walkabout";
import type { LocalRole } from "./game/local-player";
import { createStage } from "./scene/stage";
import { backdropCamera, createWorld } from "./scene/world";
import { loadSettings } from "./settings";
import { initDebug } from "./ui/debug";
import { initLang } from "./ui/i18n";
import { injectSprite } from "./ui/icons";
import { Router } from "./ui/router";
import { titleScreen } from "./ui/screens/title";
import { statsOverlay } from "./ui/stats";

initLang();
injectSprite();
const debug = initDebug();
const settings = loadSettings();
const stage = createStage(document.getElementById("stage") as HTMLCanvasElement, settings.quality);
const router = new Router(document.getElementById("app")!);
const world = await createWorld(stage, FLAT, settings.quality);
if (debug.enabled) statsOverlay(stage.engine, stage.scene, () => (world.view.setBoxesVisible(!world.view.boxesVisible), world.view.boxesVisible));

interface Features {
  bots?: boolean;
}
const features: Features = await fetch("/api/features")
  .then((r) => (r.ok ? (r.json() as Promise<Features>) : {}))
  .catch(() => ({}));

const walk = new URLSearchParams(location.search).get("walk");
if (debug.enabled && (walk === "mouse" || walk === "cat" || walk === "ghost")) {
  startWalkabout(stage, world, walk as LocalRole);
} else {
  backdropCamera(stage);
  router.show("title", () =>
    titleScreen({
      friends: () => {},
      solo: features.bots ? () => {} : undefined,
      settings: () => {},
    }),
  );
}
document.getElementById("boot")?.remove();

if (import.meta.env.DEV) (window as unknown as { __nooks: unknown }).__nooks = { stage, router, world };
