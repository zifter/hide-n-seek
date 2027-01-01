// How much of the page lies under a bar of the browser. A page normally gets only the area that is free, and the whole
// interface follows its size. Chrome on an iPhone breaks that when the phone is turned with the page open: its bar moves
// from under the page to the side, but the page is cut as if the bar were still at the bottom. It comes out 68 px too short,
// which no page can change, and its edge lies under the bar at the side, which no size tells. Chromium repaired this in
// 3e829dfb0f95, after the branch of Chrome 161. Until then the interface keeps clear of that strip, like of a notch.

/** Chrome's bar with the five buttons: as wide at the side as it is high at the bottom (kAppBarHeight), px. */
const BAR = 68;
/** The screen is this much higher than the page only if the bar at the bottom is still counted: the address bar takes 62. */
const COUNTED_BELOW = 100;
/** Between that bar and a button, px. */
const AIR = 8;

export interface PageArea {
  ua: string;
  width: number;
  height: number;
  /** In either order: an iPhone gives the upright one, however it is held. */
  screen: readonly [number, number];
  /** window.orientation: 90 with the top of the phone at the left, -90 with the top at the right. */
  turned: number;
}

/** The strips at the left and the right to keep clear of a bar of the browser, px. */
export function covered({ ua, width, height, screen, turned }: PageArea): { left: number; right: number } {
  const none = { left: 0, right: 0 };
  if (!/iPhone.* CriOS\//.test(ua) || Math.abs(turned) !== 90 || width <= height) return none;
  const [short, long] = [Math.min(...screen), Math.max(...screen)];
  if (short - height < COUNTED_BELOW) return none;
  // The page stands in the middle of the screen, between two strips as wide as the notch.
  const over = BAR - Math.max(0, long - width) / 2;
  if (over <= 0) return none;
  const under = over + AIR;
  // The bar stays at the lower end of the phone.
  return turned > 0 ? { left: 0, right: under } : { left: under, right: 0 };
}

/** Keeps --covered-l and --covered-r right, which the safe area in tokens.css counts in. */
export function watchPageArea(): void {
  const look = () => {
    const c = covered({ ua: navigator.userAgent, width: innerWidth, height: innerHeight, screen: [screen.width, screen.height], turned: window.orientation ?? 0 });
    document.documentElement.style.setProperty("--covered-l", `${c.left}px`);
    document.documentElement.style.setProperty("--covered-r", `${c.right}px`);
  };
  look();
  // The size and the side change one after the other, and a page that comes back may have missed both.
  for (const type of ["resize", "orientationchange", "pageshow"]) window.addEventListener(type, look);
  document.addEventListener("visibilitychange", look);
}
