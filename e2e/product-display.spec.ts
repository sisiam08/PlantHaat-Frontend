import { expect, test } from "@playwright/test";

import { BASE, requireStack } from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);
requireStack();

test("PDP shows the struck price and discount badge only with a real discount", async ({
  page,
}) => {
  await page.goto(`${BASE}/products/test-monstera`, { waitUntil: "networkidle" });
  await expect(page.getByText("−20%").first()).toBeVisible();
  await expect(page.locator(".line-through").first()).toBeVisible();
});

test("a product without a discount shows no badge or struck price", async ({ page }) => {
  await page.goto(`${BASE}/products/test-pot-product`, { waitUntil: "networkidle" });
  await expect(page.getByText(/−\d+%/)).toHaveCount(0);
  await expect(page.locator(".line-through")).toHaveCount(0);
});

test("a product without an image serves the static placeholder and no Cloudinary request", async ({
  page,
}) => {
  const cloudinaryRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("res.cloudinary.com")) {
      cloudinaryRequests.push(request.url());
    }
  });

  await page.goto(`${BASE}/products/test-pot-product`, { waitUntil: "networkidle" });
  await expect(
    page.locator('img[src="/placeholders/plant-placeholder.webp"]').first(),
  ).toBeVisible();
  expect(cloudinaryRequests).toEqual([]);
});
