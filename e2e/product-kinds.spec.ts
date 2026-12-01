import { expect, test } from "@playwright/test";

import { BASE, SELLER, loginApi, loginBrowser, requireStack } from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);
requireStack();

test("seller form switches fields with the category kind", async ({ page, playwright }) => {
  await loginApi(playwright, SELLER);
  await loginBrowser(page.context(), SELLER);
  await page.goto(`${BASE}/seller/products`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /add product/i }).click();

  const dialog = page.getByTestId("product-dialog");
  await expect(dialog).toBeVisible();
  const category = dialog.getByLabel(/category/i).first();

  await category.selectOption({ label: "Test Plants" });
  await expect(dialog.getByLabel("Plant type")).toBeVisible();
  await expect(dialog.getByLabel(/care instructions/i).first()).toBeVisible();
  await expect(dialog.getByLabel("Container type")).toHaveCount(0);

  await category.selectOption({ label: "Test Pots" });
  await expect(dialog.getByLabel("Container type")).toBeVisible();
  await expect(dialog.getByLabel("Plant type")).toHaveCount(0);

  await dialog.getByRole("button", { name: /cancel/i }).first().click();
});

test("non-plant PDP shows specifications instead of the care guide", async ({ page }) => {
  await page.goto(`${BASE}/products/test-pot-product`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Specifications" }).first()).toBeVisible();
  await expect(page.getByText("Clay or terracotta").first()).toBeVisible();
});
