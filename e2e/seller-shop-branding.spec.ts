import { expect, test } from "@playwright/test";
import sharp from "sharp";

import { BASE, loginBrowser, requireStack } from "./part4-helpers";
import { approveSeller, createSubmittedSeller, SELLER_PASSWORD } from "./seller-fixtures";

test.describe.configure({ mode: "serial" });
test.setTimeout(900_000);
requireStack();

const widths = [1440, 1280, 768, 390, 360];

async function squareLogo(alpha: boolean): Promise<Buffer> {
  return sharp({
    create: {
      width: 512,
      height: 512,
      channels: 4,
      background: { r: 46, g: 75, b: 43, alpha: alpha ? 0.35 : 1 },
    },
  })
    .png()
    .toBuffer();
}

async function banner(kind: "edge" | "center"): Promise<Buffer> {
  const marker = Buffer.from(
    `<svg width="1920" height="640" xmlns="http://www.w3.org/2000/svg">
      <rect width="1920" height="640" fill="#e8f0e2"/>
      ${
        kind === "edge"
          ? `<rect x="0" y="0" width="80" height="640" fill="#d33"/><rect x="1840" y="0" width="80" height="640" fill="#33d"/><rect x="0" y="0" width="1920" height="40" fill="#3a3"/><rect x="0" y="600" width="1920" height="40" fill="#a3a"/>`
          : `<circle cx="960" cy="320" r="180" fill="#2e4b2b"/><text x="960" y="340" text-anchor="middle" font-size="52" fill="#fff">PLANTHAAT</text>`
      }
    </svg>`,
  );
  return sharp(marker).png().toBuffer();
}

async function uploadViaApi(
  context: import("@playwright/test").BrowserContext,
  name: string,
  buffer: Buffer,
  purpose: "shop-logo" | "shop-banner",
): Promise<string> {
  const response = await context.request.post(`${BASE}/api/v1/uploads/images`, {
    multipart: {
      file: { name, mimeType: "image/png", buffer },
      purpose,
    },
    headers: { origin: BASE },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()).data.url as string;
}

async function setBranding(
  context: import("@playwright/test").BrowserContext,
  logo: Buffer,
  bannerImage: Buffer,
) {
  const logoUrl = await uploadViaApi(context, "logo.png", logo, "shop-logo");
  const bannerUrl = await uploadViaApi(context, "banner.png", bannerImage, "shop-banner");
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const saved = await context.request.patch(`${BASE}/api/v1/seller/shop`, {
      data: { logoUrl, bannerUrl },
      headers: { origin: BASE },
    });
    if (saved.ok()) {
      return { logoUrl, bannerUrl };
    }
    if (attempt === 2) {
      expect(saved.ok(), await saved.text()).toBeTruthy();
    }
    await new Promise((resolve) => setTimeout(resolve, 1_500));
  }
  throw new Error("Seller shop branding save failed");
}

test("seller branding guidance, previews, persistence and public responsive display", async ({
  browser,
  playwright,
}) => {
  const seller = await createSubmittedSeller(playwright, "branding");
  await approveSeller(playwright, seller.profileId);
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await loginBrowser(context, { ...seller.account, password: SELLER_PASSWORD }, "en");
  const page = await context.newPage();

  await setBranding(context, await squareLogo(true), await banner("edge"));
  await page.goto(`${BASE}/seller/shop`, { waitUntil: "networkidle" });
  await expect(page.getByText(/Recommended 512 × 512/)).toBeVisible();
  await expect(page.getByText(/Recommended 1920 × 640/)).toBeVisible();
  await expect(page.locator('input[type="file"]')).toHaveCount(2);
  await expect(page.locator('img[src*="/uploads/"]')).toHaveCount(2);
  const previewBanner = page.locator('img[src*="/uploads/"]').nth(1);
  expect(await previewBanner.evaluate((node) => getComputedStyle(node).objectFit)).toBe(
    "contain",
  );
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator('img[src*="/uploads/"]')).toHaveCount(2);
  const logoUrl = await page.locator('img[src*="/uploads/"]').first().getAttribute("src");
  const bannerUrl = await page.locator('img[src*="/uploads/"]').nth(1).getAttribute("src");

  await page.goto(`${BASE}/shops/${seller.shopSlug}`, { waitUntil: "networkidle" });
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await page.reload({ waitUntil: "networkidle" });
    const bannerImage = page.getByRole("img", {
      name: new RegExp(`${seller.shopName} banner`, "i"),
    });
    const logoImage = page.getByRole("img", {
      name: new RegExp(`${seller.shopName} logo`, "i"),
    });
    await expect(bannerImage).toBeVisible();
    await expect(logoImage).toBeVisible();
    expect(await bannerImage.evaluate((node) => getComputedStyle(node).objectFit)).toBe(
      "contain",
    );
    expect(await logoImage.evaluate((node) => getComputedStyle(node).objectFit)).toBe(
      "contain",
    );
    const geometry = await bannerImage.evaluate((node) => {
      const image = node as HTMLImageElement;
      const parent = image.parentElement!;
      const box = parent.getBoundingClientRect();
      return {
        ratio: box.width / box.height,
        naturalRatio: image.naturalWidth / image.naturalHeight,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    expect(geometry.ratio).toBeCloseTo(3, 1);
    expect(geometry.naturalRatio).toBeCloseTo(3, 1);
    expect(geometry.overflow).toBeLessThanOrEqual(1);
    await page.screenshot({
      path: test.info().outputPath(`shop-${seller.shopSlug}-${width}.png`),
      fullPage: false,
    });
  }

  await page.setViewportSize({ width: 1280, height: 900 });
  await setBranding(context, await squareLogo(false), await banner("center"));
  await page.goto(`${BASE}/shops/${seller.shopSlug}`, { waitUntil: "networkidle" });
  await expect(
    page.getByRole("img", { name: new RegExp(`${seller.shopName} banner`, "i") }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: new RegExp(`${seller.shopName} logo`, "i") }),
  ).toBeVisible();
  for (const width of [360, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.reload({ waitUntil: "networkidle" });
    await page.screenshot({
      path: test.info().outputPath(`shop-solid-center-${seller.shopSlug}-${width}.png`),
      fullPage: false,
    });
  }
  expect(logoUrl).toBeTruthy();
  expect(bannerUrl).toBeTruthy();

  await context.close();
});

test("shop without logo/banner uses a sensible public fallback", async ({
  browser,
  playwright,
}) => {
  const seller = await createSubmittedSeller(playwright, "branding-fallback");
  await approveSeller(playwright, seller.profileId);
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/shops/${seller.shopSlug}`, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: seller.shopName })).toBeVisible();
  await expect(page.getByRole("img", { name: /banner|logo/i })).toHaveCount(0);
  await expect(page.locator("section").first()).toBeVisible();
  await context.close();
});
