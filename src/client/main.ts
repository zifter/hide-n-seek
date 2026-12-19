import "./style.css";
import { App } from "./app";
import { initLang } from "./i18n";

initLang();
const app = new App(document.getElementById("app")!);
app.route();

// Development-only hook for scripted browser checks (never in production builds).
if (import.meta.env.DEV) (window as unknown as { __nooks: App }).__nooks = app;
