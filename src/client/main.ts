import "./ui/styles/tokens.css";
import "./ui/styles/base.css";
import "./ui/styles/hud.css";
import "./ui/styles/show.css";
import { App } from "./app";
import { defaultPlugins } from "./game/features";
import { shopPanel } from "./ui/shop";
import { initLang } from "./i18n";
import { injectSprite } from "./ui/icons";

initLang();
injectSprite();
const app = new App(document.getElementById("app")!, { plugins: defaultPlugins, resultsExtra: (room, send) => shopPanel(room, send) });
app.route();

// Development-only hook for scripted browser checks (never in production builds).
if (import.meta.env.DEV) (window as unknown as { __nooks: App }).__nooks = app;
