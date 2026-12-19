import "./ui/styles/tokens.css";
import "./ui/styles/base.css";
import "./ui/styles/hud.css";
import "./ui/styles/show.css";
import "./ui/styles/screens.css";
import { App } from "./app";
import { defaultPlugins } from "./game/features";
import { shopPanel } from "./ui/shop";
import { initLang } from "./i18n";
import { injectSprite } from "./ui/icons";
import { initDebug } from "./ui/debug";
import { setReduceMotion } from "./ui/motion";

initLang();
const debug = initDebug();
injectSprite();
const app = new App(document.getElementById("app")!, { plugins: defaultPlugins, resultsExtra: (room, send) => shopPanel(room, send) });
setReduceMotion(app.settings.reduceMotion);
app.route();

// Development-only hook for scripted browser checks (never in production builds).
if (import.meta.env.DEV) (window as unknown as { __nooks: App }).__nooks = app;
// Read-only measurement probe, only with the debug flag, also in production (redesign-game-ui D14).
if (debug.enabled) {
  (window as unknown as { __nooksDebug: object }).__nooksDebug = Object.freeze({
    hudStats: () => app.current?.game?.probe.report() ?? {},
    stats: () => app.current?.game?.stats() ?? {},
  });
}
