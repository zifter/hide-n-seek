// The still picture of the room behind the first screen (improve-rendering D9). index.html shows it
// before any script runs; it fades once the live room is complete and looks the same.
// Made with `backdropCamera` at its first moment: see scripts/bake-poster.md.
export interface Poster {
  /** The picture is still seen, fading included: until then the live camera must not move, or everything shows twice. */
  readonly shown: boolean;
  /** The live room looks the same now. */
  fade(): void;
  /** Takes the picture away now, for when a round begins before the room is complete. */
  remove(): void;
}

/** The fade in index.html lasts 0.5 s; its end may go unreported, for one in a hidden tab. */
const GONE_MS = 800;

export function createPoster(el = document.getElementById("poster")): Poster {
  let shown = !!el;
  const remove = () => {
    shown = false;
    el?.remove();
  };
  return {
    get shown() {
      return shown;
    },
    fade() {
      if (!shown) return;
      el!.addEventListener("transitionend", remove, { once: true });
      setTimeout(remove, GONE_MS);
      el!.classList.add("gone");
    },
    remove,
  };
}
