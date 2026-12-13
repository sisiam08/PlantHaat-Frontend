import { expect, test } from "@playwright/test";

import { ADMIN, BASE, loginBrowser, requireStack } from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(240_000);
requireStack();

const widths = [1440, 1280, 768, 390, 360];

async function logoState(page: import("@playwright/test").Page) {
  const logo = page.locator('header a[href="/"] img:visible').first();
  await expect(logo).toBeVisible();
  const src = await logo.getAttribute("src");
  const naturalWidth = await logo.evaluate((node) => (node as HTMLImageElement).naturalWidth);
  expect(src).toBeTruthy();
  expect(naturalWidth).toBeGreaterThan(0);
  return src!;
}

test("customer and auth branding renders at the required widths", async ({ page }) => {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    const header = await logoState(page);
    expect(header).toContain(width >= 640 ? "logo-primary(horizontal).svg" : "logo-symbol.svg");

    const footerLogo = page.locator('footer a[href="/"] img').first();
    await expect(footerLogo).toBeVisible();
    expect(await footerLogo.getAttribute("src")).toContain("logo-primary(horizontal).svg");

    await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
    const authLogo = page.locator('main a[href="/"] img').first();
    await expect(authLogo).toBeVisible();
    expect(await authLogo.getAttribute("src")).toContain("logo-primary(vertical).svg");
    expect(
      await authLogo.evaluate((node) => (node as HTMLImageElement).naturalWidth),
    ).toBeGreaterThan(0);
  }
});

test("seller/admin sidebar uses horizontal and symbol logos", async ({ browser }) => {
  const context = await browser.newContext();
  await loginBrowser(context, ADMIN, "en");
  const page = await context.newPage();

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${BASE}/admin`, { waitUntil: "networkidle" });
  const expanded = page.locator('aside a[href="/"] img:visible').first();
  await expect(expanded).toBeVisible();
  expect(await expanded.getAttribute("src")).toContain("logo-primary(horizontal).svg");

  await page.setViewportSize({ width: 768, height: 900 });
  await page.reload({ waitUntil: "networkidle" });
  const collapsed = page.locator('aside a[href="/"] img:visible').first();
  await expect(collapsed).toBeVisible();
  expect(await collapsed.getAttribute("src")).toContain("logo-symbol.svg");

  await page.setViewportSize({ width: 390, height: 900 });
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: /menu/i }).first().click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toBeVisible();
  expect(await drawer.locator('img[alt="PlantHaat"]').first().getAttribute("src")).toContain(
    "logo-primary(horizontal).svg",
  );

  await context.close();
});

test("manifest, favicon and Apple icon use the supplied branding assets", async ({ page }) => {
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  const manifestLink = page.locator('link[rel="manifest"]');
  await expect(manifestLink).toHaveAttribute("href", /manifest\.webmanifest/);

  const manifest = await page.request.get(`${BASE}/manifest.webmanifest`);
  expect(manifest.ok()).toBeTruthy();
  const body = await manifest.json();
  const sources = (body.icons as { src: string }[]).map((icon) => icon.src);
  expect(sources).toContain("/branding/pwa-192.png");
  expect(sources).toContain("/branding/pwa-512.png");
  expect(sources).toContain("/branding/favicon-32.png");
  expect(sources).toContain("/branding/favicon-48.png");
  expect(sources).toContain("/branding/apple-touch-icon.png");

  const favicon = await page.request.get(`${BASE}/favicon.ico`, { maxRedirects: 0 });
  expect(favicon.status()).toBe(200);
  expect(favicon.headers()["content-type"] ?? "").toMatch(/icon|image/i);

  const apple = await page.request.get(`${BASE}/apple-touch-icon.png`, { maxRedirects: 0 });
  expect(apple.status()).toBe(307);
  expect(apple.headers().location).toBe("/branding/apple-touch-icon.png");
});
