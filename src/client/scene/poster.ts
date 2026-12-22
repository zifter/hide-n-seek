// The still picture of the room behind the first screen (improve-rendering D9). index.html shows it
// before any script runs; it fades once the live room is complete and looks the same.
// Made with `backdropCamera` at its first moment: see scripts/bake-poster.md.
import type { MapView } from "./map-view";
import type { Stage } from "./stage";

/** The live room is shown after this long even if something is still missing. */
const LONGEST_MS = 30_000;
const CHECK_MS = 100;

export interface Poster {
  /** The picture still covers the live room. */
  readonly shown: boolean;
  /** Takes the picture away now, for when a round begins before the room is complete. */
  remove(): void;
}

export function createPoster(stage: Pick<Stage, "scene">, view: Pick<MapView, "settled">, el = document.getElementById("poster")): Poster {
  let shown = !!el;
  const since = performance.now();
  const timer = setInterval(() => {
    if ((view.settled && stage.scene.isReady()) || performance.now() - since > LONGEST_MS) hide();
  }, CHECK_MS);
  const hide = () => {
    clearInterval(timer);
    if (!shown) return;
    shown = false;
    el!.addEventListener("transitionend", () => el!.remove(), { once: true });
    el!.classList.add("gone");
  };
  if (!el) clearInterval(timer);
  return {
    get shown() {
      return shown;
    },
    remove() {
      clearInterval(timer);
      shown = false;
      el?.remove();
    },
  };
}
