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

test("seller orders is list-only, notifications deep-link, detail pages have back links", async ({
  page,
  playwright,
}) => {
  const buyerApi = await loginApi(playwright, BUYER);
  const sellerApi = await loginApi(playwright, SELLER);
  const order = await placeOrder(buyerApi, "COD", "Test Fern House");
  const shopOrderId = order.shopOrders[0].id as string;

  const notifications = await sellerApi.get("/api/v1/notifications?limit=20");
  const body = (await notifications.json()) as {
    data: { type: string; data?: { orderId?: string; shopOrderId?: string } }[];
  };
  const newOrder = body.data.find(
    (entry) => entry.type === "ORDER_PLACED" && entry.data?.orderId === order.id,
  );
  expect(newOrder?.data?.shopOrderId).toBe(shopOrderId);

  await loginBrowser(page.context(), SELLER);
  await page.goto(`${BASE}/seller/orders`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("button", { name: /pending/i }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /^view$/i }).first()).toBeVisible();
  await expect(page.getByText(/orders by status/i)).toHaveCount(0);

  await page.getByRole("button", { name: /notifications/i }).click();
  await page
    .locator("[data-notification-item]")
    .filter({ hasText: /new order/i })
    .first()
    .click();
  await expect(page).toHaveURL(new RegExp(`/seller/orders/${shopOrderId}$`));

  await page.context().clearCookies();
  await loginBrowser(page.context(), BUYER);
  await page.goto(`${BASE}/orders/${order.id}`, { waitUntil: "domcontentloaded" });
  const buyerBack = page.getByRole("link", { name: /my orders/i });
  await expect(buyerBack).toBeVisible();
  await expect(buyerBack).toHaveAttribute("href", "/orders");

  await page.context().clearCookies();
  await loginBrowser(page.context(), ADMIN);
  await page.goto(`${BASE}/admin/orders/${shopOrderId}`, {
    waitUntil: "domcontentloaded",
  });
  const adminBack = page.getByRole("link", { name: /^orders$/i }).first();
  await expect(adminBack).toBeVisible();
  await expect(adminBack).toHaveAttribute("href", "/admin/orders");
});

test("informational notifications open a detail view instead of navigating", async ({
  page,
  playwright,
}) => {
  const adminApi = await loginApi(playwright, ADMIN);
  const title = `Platform notice ${Date.now()}`;
  const created = await adminApi.post("/api/v1/admin/announcements", {
    data: {
      title,
      body: "Scheduled maintenance tonight at 11 PM.",
      audience: "CUSTOMERS",
    },
  });
  expect(created.ok()).toBeTruthy();

  await loginBrowser(page.context(), BUYER);
  await page.goto(`${BASE}/notifications`, { waitUntil: "domcontentloaded" });
  const urlBefore = page.url();
  await page.getByRole("button", { name: title }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Scheduled maintenance tonight at 11 PM.");
  expect(page.url()).toBe(urlBefore);
});
