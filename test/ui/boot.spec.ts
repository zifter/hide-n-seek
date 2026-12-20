// The production build's loading screen (build-version-refresh, the boot watchdog in index.html):
// served from dist/client through request interception, so it is the built HTML and bundle, not the
// UI harness. CI builds before this job; locally run `npx vite build` first (the spec skips without it).
import { existsSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { expect, test, type Page, type Route } from "@playwright/test";

const DIST = join(process.cwd(), "dist/client");
const ORIGIN = "http://boot.local";
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".woff2": "font/woff2", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".bin": "application/octet-stream" };

test.skip(!existsSync(join(DIST, "index.html")), "needs a production build (npx vite build)");

/** Serves the build; `fail(path)` says which requests fail (aborted, like a dropped or 404 response). */
async function serve(page: Page, fail: (path: string) => boolean = () => false): Promise<{ navigations: () => number }> {
  let navigations = 0;
  page.on("framenavigated", (f) => f === page.mainFrame() && navigations++);
  await page.route(`${ORIGIN}/**`, async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    if (fail(path)) return route.abort("failed");
    if (path.startsWith("/api/")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ bots: false, build: "dev" }) });
    const file = join(DIST, path === "/" ? "index.html" : path);
    if (!existsSync(file)) return route.fulfill({ status: 404, body: "" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  return { navigations: () => navigations };
}

const appJs = (p: string) => /^\/assets\/index-[^/]+\.js$/.test(p);
const appCss = (p: string) => /^\/assets\/[^/]+\.css$/.test(p);

test("a failed stylesheet never reloads: the app starts once and stays", async ({ page }) => {
  const s = await serve(page, appCss);
  await page.goto(`${ORIGIN}/`);
  await expect(page.locator("#boot")).toHaveCount(0);
  await page.waitForTimeout(3_000);
  expect(s.navigations()).toBe(1);
  await expect(page.locator("#app")).not.toBeEmpty();
});

test("a failed app script retries once by itself, then offers a reload button", async ({ page }) => {
  const s = await serve(page, appJs);
  await page.goto(`${ORIGIN}/`);
  await expect(page.locator("#boot button")).toBeVisible({ timeout: 10_000 });
  await expect(page.locator("#boot")).toContainText("Failed to load");
  await page.waitForTimeout(2_500);
  expect(s.navigations()).toBe(2);
});

test("storage that drops writes: a failed app script offers the button without any reload", async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = function () {};
  });
  const s = await serve(page, appJs);
  await page.goto(`${ORIGIN}/`);
  await expect(page.locator("#boot button")).toBeVisible({ timeout: 5_000 });
  await page.waitForTimeout(2_500);
  expect(s.navigations()).toBe(1);
});

test("a startup error when the first screen mounts shows the reload button", async ({ page }) => {
  await page.addInitScript(() => {
    const append = Element.prototype.append;
    let thrown = false;
    Element.prototype.append = function (this: Element, ...nodes: (Node | string)[]) {
      if (!thrown && this.id === "app") {
        thrown = true;
        throw new Error("mount failed (test)");
      }
      return append.apply(this, nodes);
    };
  });
  const s = await serve(page);
  await page.goto(`${ORIGIN}/`);
  await expect(page.locator("#boot button")).toBeVisible({ timeout: 5_000 });
  await expect(page.locator("#boot")).toContainText("Something went wrong");
  await page.waitForTimeout(16_000 - 5_000);
  expect(s.navigations()).toBe(1);
});
