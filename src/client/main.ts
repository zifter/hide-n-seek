import "./ui/styles/tokens.css";
import "./ui/styles/base.css";
import "./ui/styles/hud.css";
import "./ui/styles/screens.css";
import "./ui/styles/version.css";
import { createStage } from "./scene/stage";
import { loadSettings } from "./settings";
import { initLang } from "./ui/i18n";
import { injectSprite } from "./ui/icons";
import { Router } from "./ui/router";
import { titleScreen } from "./ui/screens/title";

initLang();
injectSprite();
const settings = loadSettings();
const stage = createStage(document.getElementById("stage") as HTMLCanvasElement, settings.quality);
const router = new Router(document.getElementById("app")!);

interface Features {
  bots?: boolean;
}
const features: Features = await fetch("/api/features")
  .then((r) => (r.ok ? (r.json() as Promise<Features>) : {}))
  .catch(() => ({}));

router.show("title", () =>
  titleScreen({
    friends: () => {},
    solo: features.bots ? () => {} : undefined,
    settings: () => {},
  }),
);
document.getElementById("boot")?.remove();

if (import.meta.env.DEV) (window as unknown as { __nooks: unknown }).__nooks = { stage, router };
