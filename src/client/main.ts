import "./ui/styles/tokens.css";
import "./ui/styles/base.css";
import "./ui/styles/hud.css";
import "./ui/styles/screens.css";
import "./ui/styles/version.css";
import { App } from "./app";
import { defaultPlugins } from "./game/features";
import { shopPanel } from "./ui/shop";
import { initLang } from "./i18n";
import { injectSprite } from "./ui/icons";
import { initDebug } from "./ui/debug";
import { setReduceMotion } from "./ui/motion";

let app: App;
let debug: ReturnType<typeof initDebug>;
try {
  initLang();
  debug = initDebug();
  injectSprite();
  app = new App(document.getElementById("app")!, { plugins: defaultPlugins, resultsExtra: (room, send) => shopPanel(room, send) });
  setReduceMotion(app.settings.reduceMotion);
  // The first screen is mounted (a room link: after its lookup): only now the splash goes, and the
  // watchdog stands down for good (it never reloads a started app; its one automatic retry is
  // available again next time). Until then a stall leaves the splash, whose 15 s timer offers a reload.
  app.route().then(
    () => {
      document.getElementById("boot")?.remove();
      (window as unknown as { __nooksStarted?: () => void }).__nooksStarted?.();
    },
    (e: unknown) => {
      bootFail();
      console.error(e);
    },
  );
} catch (e) {
  bootFail();
  throw e;
}

/** Never leave the page without a way out: the watchdog shows (or recreates) the splash with a reload button. */
function bootFail(): void {
  (window as unknown as { __nooksBootFail?: () => void }).__nooksBootFail?.();
}

// Development-only hook for scripted browser checks (never in production builds).
if (import.meta.env.DEV) {
  const w = window as unknown as { __nooks: App & { botDebug?: (on: boolean) => Promise<void> } };
  w.__nooks = app;
  // Bot debug overlay (add-solo-bots 5.2): paths, percepts and brain state per bot.
  let stop: (() => void) | null = null;
  w.__nooks.botDebug = async (on: boolean) => {
    stop?.();
    stop = null;
    if (!on) return;
    const { startBotDebug } = await import("./dev/bot-debug");
    // The room session's private room view and game (dev-only access).
    const cur = () => app.current as unknown as { room: { code: string } | null; game: { parts: { scene: import("three").Scene } } | null } | null;
    stop = startBotDebug(() => cur()?.room?.code ?? null, () => cur()?.game?.parts.scene ?? null);
  };
}
// Read-only measurement probe, only with the debug flag, also in production (redesign-game-ui D14).
if (debug.enabled) {
  (window as unknown as { __nooksDebug: object }).__nooksDebug = Object.freeze({
    hudStats: () => app.current?.game?.probe.report() ?? {},
    stats: () => app.current?.game?.stats() ?? {},
  });
}
