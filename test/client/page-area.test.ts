// @vitest-environment happy-dom
// Chrome on an iPhone that was turned with the page open (the owner's screenshot of 2027-01-01): the page is 712 x 245 and
// its last 18 px lie under Chrome's bar. 812 x 375 is the screen, the bar takes 68 of it at the side.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { covered, watchPageArea } from "../../src/client/ui/page-area";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ";
const CHROME = `${IPHONE}CriOS/160.0.8195.43 Mobile/15E148 Safari/604.1`;
const SAFARI = `${IPHONE}Version/18.7 Mobile/15E148 Safari/604.1`;
const owner = { ua: CHROME, width: 712, height: 245, screen: [375, 812], turned: 90 } as const;

describe("the strip of the page under a bar of the browser", () => {
  it("is what the bar takes beyond the strip at the notch, and 8 px more, on the side where the bar is", () => {
    expect(covered(owner)).toEqual({ left: 0, right: 26 });
    expect(covered({ ...owner, turned: -90 })).toEqual({ left: 26, right: 0 });
    // A phone without a notch: the whole bar lies on the page.
    expect(covered({ ...owner, width: 667, height: 245, screen: [375, 667] })).toEqual({ left: 0, right: 76 });
  });

  it("is nothing where the browser gives the page its free area", () => {
    const none = { left: 0, right: 0 };
    // Chrome once it has measured again, and Chrome with the repair, which also lets the page under the notch.
    expect(covered({ ...owner, width: 694, height: 313 })).toEqual(none);
    expect(covered({ ...owner, width: 744, height: 313 })).toEqual(none);
    expect(covered({ ...owner, width: 375, height: 635, turned: 0 })).toEqual(none);
    // In the middle of a turn: the side is new, the size is still the old one.
    expect(covered({ ...owner, width: 375, height: 635 })).toEqual(none);
    expect(covered({ ...owner, ua: SAFARI })).toEqual(none);
    expect(covered({ ...owner, ua: "Mozilla/5.0 (iPad; CPU OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/160.0.8195.43 Mobile/15E148 Safari/604.1", width: 1180, height: 700, screen: [820, 1180] })).toEqual(none);
    expect(covered({ ...owner, ua: "Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/160.0.0.0 Mobile Safari/537.36" })).toEqual(none);
  });
});

describe("the page", () => {
  const was = { innerWidth, innerHeight };
  const hold = (w: number, h: number, turned: number) => Object.assign(window, { innerWidth: w, innerHeight: h, orientation: turned });
  const at = () => ["--covered-l", "--covered-r"].map((n) => document.documentElement.style.getPropertyValue(n));
  afterEach(() => {
    vi.restoreAllMocks();
    Object.assign(window, was, { orientation: undefined });
  });

  it("follows every turn, also when the size comes late, and the return to the tab", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(CHROME);
    vi.spyOn(screen, "width", "get").mockReturnValue(375);
    vi.spyOn(screen, "height", "get").mockReturnValue(812);
    hold(375, 635, 0);
    watchPageArea();
    expect(at()).toEqual(["0px", "0px"]);
    hold(375, 635, 90);
    window.dispatchEvent(new Event("orientationchange"));
    expect(at()).toEqual(["0px", "0px"]);
    hold(712, 245, 90);
    window.dispatchEvent(new Event("resize"));
    expect(at()).toEqual(["0px", "26px"]);
    hold(694, 313, 90);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(at()).toEqual(["0px", "0px"]);
    hold(712, 245, -90);
    window.dispatchEvent(new Event("pageshow"));
    expect(at()).toEqual(["26px", "0px"]);
  });

  it("counts the strip into the safe area that every edge keeps to", () => {
    const css = readFileSync("src/client/ui/styles/tokens.css", "utf8");
    expect(css).toMatch(/--safe-l: max\(env\(safe-area-inset-left, 0px\), var\(--covered-l, 0px\)\)/);
    expect(css).toMatch(/--safe-r: max\(env\(safe-area-inset-right, 0px\), var\(--covered-r, 0px\)\)/);
  });
});
