import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

import { BASE, BUYER, SELLER, loginApi, loginBrowser, requireStack } from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);
requireStack();

async function useLocale(context: BrowserContext, locale: "en" | "bn") {
  await context.addCookies([
    { name: "NEXT_LOCALE", value: locale, domain: "localhost", path: "/" },
  ]);
}

async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

async function expectNoDiscount(page: Page, selector?: string) {
  const scope = selector ? page.locator(selector) : page;
  await expect(scope.locator(".line-through")).toHaveCount(0);
  await expect(scope.getByText(/−\d+%/)).toHaveCount(0);
}

test("PDP and card show the struck price and badge only with a real discount", async ({
  page,
  context,
}) => {
  await useLocale(context, "en");
  await page.goto(`${BASE}/products/test-monstera`, { waitUntil: "networkidle" });
  await expect(page.getByText("−20%").first()).toBeVisible();
  await expect(page.locator(".line-through").first()).toBeVisible();

  await page.goto(`${BASE}/products?category=test-plants`, { waitUntil: "domcontentloaded" });
  const card = page.locator("[data-product-card]").filter({ hasText: "Test Monstera" }).first();
  await expect(card.getByText("−20%")).toBeVisible();
  await expect(card.locator(".line-through")).toBeVisible();
});

test("a product without a discount shows no badge or struck price", async ({ page, context }) => {
  await useLocale(context, "en");
  await page.goto(`${BASE}/products/test-pot-product`, { waitUntil: "networkidle" });
  await expectNoDiscount(page, '[data-testid="pdp-price"]');
});

test("cart and checkout show only the selling price", async ({ page, context, playwright }) => {
  await useLocale(context, "en");
  await page.goto(`${BASE}/products/test-monstera`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /add to cart/i }).first().click();
  await page.goto(`${BASE}/cart`, { waitUntil: "domcontentloaded" });
  await expectNoDiscount(page, "main");

  const buyer = await loginApi(playwright, BUYER);
  const detail = await (await buyer.get("/api/v1/products/test-monstera")).json();
  const variantId = detail.data.variants[0].id as string;
  const added = await buyer.put("/api/v1/cart/items", {
    data: { variantId, quantity: 1 },
  });
  expect(added.ok(), await added.text()).toBeTruthy();
  await loginBrowser(page.context(), BUYER);
  await page.goto(`${BASE}/checkout`, { waitUntil: "domcontentloaded" });
  await expectNoDiscount(page, "main");
});

test("equal or lower compare-at values are rejected", async ({ playwright }) => {
  const api = await loginApi(playwright, SELLER);
  const list = await (await api.get("/api/v1/seller/products")).json();
  const plant = (list.data as { id: string; name: string }[]).find(
    (product) => product.name === "Test Peace Lily",
  );
  expect(plant).toBeTruthy();

  for (const compareAtPrice of [500, 400]) {
    const response = await api.post(`/api/v1/seller/products/${plant!.id}/variants`, {
      data: { name: `Invalid ${compareAtPrice}`, price: 500, compareAtPrice, stockQty: 1 },
    });
    expect(response.status()).toBe(400);
    expect(await response.text()).toContain("greater than the selling price");
  }
});

test("a product without an image serves the static placeholder and no Cloudinary request", async ({
  page,
  context,
}) => {
  await useLocale(context, "en");
  const cloudinaryRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("res.cloudinary.com")) {
      cloudinaryRequests.push(request.url());
    }
  });

  await page.goto(`${BASE}/products/test-pot-product`, { waitUntil: "networkidle" });
  await expect(
    page.locator('img[src$="/placeholders/plant-placeholder.webp"]').first(),
  ).toBeVisible();
  await page.goto(`${BASE}/products?category=test-pots`, { waitUntil: "networkidle" });
  await expect(
    page.locator('img[src$="/placeholders/plant-placeholder.webp"]').first(),
  ).toBeVisible();
  expect(cloudinaryRequests).toEqual([]);
});

test("PDP and card grid are axe clean with no overflow at 360", async ({ page, context }) => {
  await useLocale(context, "en");
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(`${BASE}/products/test-monstera`, { waitUntil: "networkidle" });
  await expectNoOverflow(page);
  const pdp = await new AxeBuilder({ page }).analyze();
  expect(pdp.violations.map((violation) => violation.id)).toEqual([]);

  await page.goto(`${BASE}/products?category=test-plants`, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await expectNoOverflow(page);
  const grid = await new AxeBuilder({ page }).analyze();
  expect(grid.violations.map((violation) => violation.id)).toEqual([]);
});
