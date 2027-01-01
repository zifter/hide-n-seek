import "./ui/styles/tokens.css";
import "./ui/styles/base.css";
import "./ui/styles/hud.css";
import "./ui/styles/screens.css";
import "./ui/styles/version.css";
import { App } from "./app";
import type { Game } from "./game/game";
import type { LocalRole } from "./game/local-player";
import { DesktopInput, MergedInput, type InputSource } from "./input/input";
import { TouchInput } from "./input/touch";
import { AutoQuality, type QualitySetting } from "./scene/quality";
import { fetchRoomFiles } from "./scene/downloads";
import { createPoster } from "./scene/poster";
import { isTouchDevice, loadSettings, touchForced } from "./settings";
import { initDebug } from "./ui/debug";
import { Feedback } from "./ui/feedback";
import { initLang } from "./ui/i18n";
import { injectSprite } from "./ui/icons";
import { reducedMotion, setReduceMotion } from "./ui/motion";
import { watchPageArea } from "./ui/page-area";
import { Router } from "./ui/router";
import { showViewport } from "./ui/viewport-readout";

initLang();
injectSprite();
watchPageArea();
const debug = initDebug();
const settings = loadSettings();
setReduceMotion(settings.reduceMotion);
// Sound starts with the first press or key: browsers allow audio only from a gesture. Every button
// answers with a tap.
const feedback = new Feedback(() => settings);
for (const type of ["pointerdown", "pointerup", "keydown"] as const) window.addEventListener(type, () => feedback.unlock(), { capture: true, passive: true });
window.addEventListener("click", (e) => (e.target as Element | null)?.closest?.("button:not(.tbtn)") && feedback.cue("tap"), { capture: true, passive: true });
const canvas = document.getElementById("stage") as HTMLCanvasElement;
if (new URLSearchParams(location.search).has("viewport")) showViewport(canvas);
const touch = isTouchDevice();
let graphics = settings.quality;
let auto = new AutoQuality(touch);
const step = () => (graphics === "auto" ? auto.step : { quality: graphics, scale: 1 });
const root = document.getElementById("app")!;
const router = new Router(root);
const poster = createPoster();

let loaded: Game | null = null;
let loading: Promise<Game> | null = null;
/** The engine and the room (improve-rendering D10): one large part that the menus do not wait for. */
function game(): Promise<Game> {
  if (loading) return loading;
  const files = fetchRoomFiles();
  loading = import("./game/game")
    .then((m) => m.createGame(canvas, step().quality, files))
    .then((g) => {
      loaded = g;
      applyGraphics();
      g.world.setCalm(reducedMotion());
      g.stage.scene.onBeforeRenderObservable.add(() => {
        // Before drawing: a new resolution clears the canvas, which must not reach the screen empty.
        // Frames count once the art is in: loading it is slow on any level.
        if (graphics === "auto" && g.world.view.settled && auto.frame(g.stage.engine.getDeltaTime())) applyGraphics();
      });
      if (debug.enabled) g.stats();
      void g.complete.then(() => poster.fade());
      if (import.meta.env.DEV) (window as unknown as { __nooks: unknown }).__nooks = { stage: g.stage, router, world: g.world, app };
      return g;
    })
    .catch((e: unknown) => {
      // The next one who needs it tries again.
      loading = null;
      throw e;
    });
  return loading;
}
function applyGraphics(): void {
  loaded?.world.setQuality(step().quality, step().scale);
}
/** Applies the graphics setting; choosing Auto again starts it afresh. */
function setGraphics(setting: QualitySetting): void {
  if (setting === graphics) return;
  graphics = setting;
  if (setting === "auto") auto = new AutoQuality(touch);
  applyGraphics();
}

interface Features {
  bots?: boolean;
}
/** The practice button is there at once and goes away only if the server says that it has no bots. */
let bots = true;

const walk = new URLSearchParams(location.search).get("walk");
let app: App | null = null;
if (debug.enabled && (walk === "mouse" || walk === "cat" || walk === "ghost")) {
  poster.remove();
  (await game()).walkabout(walk as LocalRole);
} else {
  const desktop = new DesktopInput(canvas, settings.mouseSensitivity, settings.invertY);
  let touchInput: TouchInput | null = null;
  // The touch layer is built by the app inside its session root; input reads both.
  // The touch layer always exists (a tablet may switch to fingers mid-game); it stays hidden until
  // the device is in touch mode.
  const input: InputSource = new MergedInput([desktop, { read: () => touchInput!.read(), dropPresses: () => touchInput?.dropPresses(), reset: () => touchInput?.reset(), dispose: () => touchInput?.dispose() }]);
  app = new App({
    game,
    router,
    root,
    input,
    mouseLook: () => desktop.mouseLook,
    lockMouse: (byItself) => (byItself ? desktop.takeBack() : desktop.lock()),
    settings,
    feedback,
    botsAvailable: () => bots,
    touch,
    touchForced: touchForced(),
    makeTouch: (root) => {
      touchInput = new TouchInput(root);
      touchInput.sensitivity = settings.touchSensitivity;
      touchInput.invertY = settings.invertY;
      return touchInput;
    },
    backdrop: () => {
      let stop: (() => void) | null = null;
      let over = false;
      game().then(
        (g) => over || (stop = g.backdrop(() => poster.shown)),
        () => {}, // the picture stays
      );
      return () => {
        over = true;
        stop?.();
      };
    },
    uncover: () => poster.remove(),
    onSettings: (s) => {
      setGraphics(s.quality);
      loaded?.world.setCalm(reducedMotion());
      desktop.sensitivity = s.mouseSensitivity;
      desktop.invertY = s.invertY;
      if (touchInput) {
        touchInput.sensitivity = s.touchSensitivity;
        touchInput.invertY = s.invertY;
      }
    },
  });
  const shell = app;
  desktop.wanted = () => shell.session?.wantsMouse ?? false;
  void fetch("/api/features")
    .then((r) => (r.ok ? (r.json() as Promise<Features>) : null))
    .catch(() => null)
    .then((f) => {
      // No answer is not a no: the server still refuses a solo room if it has no bots.
      if (!f || f.bots) return;
      bots = false;
      shell.botsGone();
    });
  const first = app.route();
  // A failure shows when somebody starts or joins a round, which asks again.
  game().catch(() => {});
  await first;
}
document.getElementById("boot")?.remove();

