import { expect, test } from "@playwright/test";

import {
  ADMIN,
  BASE,
  BUYER,
  SELLER,
  loginBrowser,
  loginApi,
  placeOrder,
  requireStack,
} from "./part4-helpers";

test.setTimeout(240_000);
requireStack();

test("review dialog uses five clickable stars and one Comment field", async ({
  page,
  playwright,
}) => {
  const adminApi = await loginApi(playwright, ADMIN);
  await adminApi.patch("/api/v1/admin/settings", {
    data: { values: { "order.deliveryProofRequired": false } },
  });

  const buyerApi = await loginApi(playwright, BUYER);
  const sellerApi = await loginApi(playwright, SELLER);
  const order = await placeOrder(buyerApi, "COD", "Test Fern House");
  const shopOrderId = order.shopOrders[0].id as string;
  for (const status of ["CONFIRMED", "PACKED", "SHIPPED", "DELIVERED"]) {
    const response = await sellerApi.post(
      `/api/v1/seller/orders/${shopOrderId}/status`,
      { data: { status } },
    );
    expect(response.ok(), status).toBe(true);
  }

  await loginBrowser(page.context(), BUYER);
  await page.goto(`${BASE}/orders/${order.id}`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /write a review/i }).first().click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("radio")).toHaveCount(5);
  await expect(dialog.locator("#review-title")).toHaveCount(0);
  await expect(dialog.locator("#comment")).toBeVisible();

  await dialog.getByRole("radio", { name: "Rating 4 / 5" }).click();
  await expect(dialog.getByRole("radio", { name: "Rating 4 / 5" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await dialog.locator("#comment").fill("Healthy plant, careful packing.");
  await dialog.getByRole("button", { name: /submit review/i }).click();
  await expect(page.getByText(/thanks for your review/i)).toBeVisible({ timeout: 30_000 });
});
