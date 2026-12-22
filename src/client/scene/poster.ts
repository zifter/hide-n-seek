// The still picture of the room behind the first screen (improve-rendering D9). index.html shows it
// before any script runs; it fades once the live room is complete and looks the same.
// Made with `backdropCamera` at its first moment: see scripts/bake-poster.md.
export interface Poster {
  /** The picture still covers the live room. */
  readonly shown: boolean;
  /** The live room looks the same now. */
  fade(): void;
  /** Takes the picture away now, for when a round begins before the room is complete. */
  remove(): void;
}

export function createPoster(el = document.getElementById("poster")): Poster {
  let shown = !!el;
  return {
    get shown() {
      return shown;
    },
    fade() {
      if (!shown) return;
      shown = false;
      el!.addEventListener("transitionend", () => el!.remove(), { once: true });
      el!.classList.add("gone");
    },
    remove() {
      shown = false;
      el?.remove();
    },
  };
}
