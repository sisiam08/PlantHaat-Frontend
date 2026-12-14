import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

import {
  ADMIN,
  BASE,
  BUYER,
  SELLER,
  loginBrowser,
  loginApi,
  requireStack,
} from "./part4-helpers";

test.setTimeout(240_000);
requireStack();

async function ensureStock(
  playwright: Parameters<typeof loginApi>[0],
  sellerAccount: { email: string; password: string },
  shopName: string,
) {
  const seller = await loginApi(playwright, sellerAccount);
  // The public catalogue hides sold-out products, so restock through the
  // seller's own catalogue instead of the storefront list.
  const list = await seller.get("/api/v1/seller/products");
  expect(list.ok(), await list.text()).toBe(true);
  const rows = (await list.json()).data as { id: string; name: string }[];
  const candidate =
    rows.find((row) => row.name === "Test Monstera") ??
    rows.find((row) => row.name.startsWith("Test")) ??
    rows[0];
  expect(candidate, `missing product for ${shopName}`).toBeTruthy();
  const detail = await seller.get(`/api/v1/seller/products/${candidate!.id}`);
  expect(detail.ok(), await detail.text()).toBe(true);
  const product = (await detail.json()).data as { variants: { id: string }[] };
  const variantId = product.variants[0].id;
  const restocked = await seller.post(`/api/v1/seller/variants/${variantId}/stock`, {
    data: { set: 20 },
  });
  expect(restocked.ok(), await restocked.text()).toBe(true);

  const sellerShop = await seller.get("/api/v1/seller/shop");
  expect(sellerShop.ok(), await sellerShop.text()).toBe(true);
  const shopId = ((await sellerShop.json()).data as { id: string }).id;
  const admin = await loginApi(playwright, ADMIN);
  const grace = await admin.post(`/api/v1/admin/shops/${shopId}/dues-grace`, {
    data: { days: 1, reason: "E2E complaint decision fixture" },
  });
  expect(grace.ok(), await grace.text()).toBe(true);
  return variantId;
}

async function placeOrderForVariant(
  playwright: Parameters<typeof loginApi>[0],
  variantId: string,
): Promise<{ id: string; shopOrders: { id: string }[] }> {
  const buyer = await loginApi(playwright, BUYER);
  await buyer.delete("/api/v1/cart");
  const added = await buyer.put("/api/v1/cart/items", {
    data: { variantId, quantity: 1 },
  });
  expect(added.ok(), await added.text()).toBe(true);
  const addresses = await buyer.get("/api/v1/addresses");
  expect(addresses.ok(), await addresses.text()).toBe(true);
  const addressId = ((await addresses.json()).data as { id: string }[])[0].id;
  const order = await buyer.post("/api/v1/checkout", {
    headers: { "Idempotency-Key": randomUUID() },
    data: { addressId, paymentMethod: "COD" },
  });
  expect(order.ok(), await order.text()).toBe(true);
  return (await order.json()).data as { id: string; shopOrders: { id: string }[] };
}

async function createDeliveredComplaint(playwright: Parameters<typeof loginApi>[0]) {
  const variantId = await ensureStock(playwright, SELLER, "Test Fern House");
  const adminApi = await loginApi(playwright, ADMIN);
  const settings = await adminApi.patch("/api/v1/admin/settings", {
    data: {
      values: {
        "order.deliveryProofRequired": false,
        "return.photoRequired": false,
      },
    },
  });
  expect(settings.ok(), await settings.text()).toBe(true);

  const order = await placeOrderForVariant(playwright, variantId);
  const shopOrderId = order.shopOrders[0].id as string;
  const sellerApi = await loginApi(playwright, SELLER);
  for (const status of ["CONFIRMED", "PACKED", "SHIPPED", "DELIVERED"]) {
    const response = await sellerApi.post(
      `/api/v1/seller/orders/${shopOrderId}/status`,
      { data: { status } },
    );
    expect(response.ok(), status).toBe(true);
  }

  // Fresh session after the long setup (the test stack uses a 10s access TTL).
  const buyerReport = await loginApi(playwright, BUYER);
  const created = await buyerReport.post("/api/v1/complaints", {
    data: {
      shopOrderId,
      type: "WRONG_ITEM",
      description: "The wrong variety arrived.",
    },
  });
  expect(created.ok(), await created.text()).toBe(true);
  const complaintId = ((await created.json()).data as { id: string }).id;
  return { complaintId };
}

test("admin dispute decision updates the admin UI and is visible to buyer and seller", async ({
  page,
  playwright,
}) => {
  const { complaintId } = await createDeliveredComplaint(playwright);

  let openBadgeRequests = 0;
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (
      url.pathname.endsWith("/api/v1/admin/complaints") &&
      url.searchParams.get("status") === "OPEN" &&
      url.searchParams.get("limit") === "1"
    ) {
      openBadgeRequests += 1;
    }
  });

  await loginBrowser(page.context(), ADMIN);
  await page.goto(`${BASE}/admin/complaints/${complaintId}`, {
    waitUntil: "domcontentloaded",
  });
  await expect.poll(() => openBadgeRequests).toBeGreaterThan(0);
  const initialOpenBadgeRequests = openBadgeRequests;
  await page.locator("#decisionReason").fill("The photos show the ordered variety.");
  await page.getByRole("button", { name: /confirm decision/i }).click();
  await expect(page.getByText(/dispute decision saved/i)).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(() => openBadgeRequests)
    .toBeGreaterThan(initialOpenBadgeRequests);
  await expect(page.getByText(/already decided: reject the dispute/i)).toBeVisible();
  await expect(page.getByRole("button", { name: /confirm decision/i })).toBeDisabled();

  await page.context().clearCookies();
  await loginBrowser(page.context(), BUYER);
  await page.goto(`${BASE}/complaints/${complaintId}`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText(/reject the dispute/i)).toBeVisible();
  await expect(page.getByText(/no further action is needed/i)).toBeVisible();

  await page.context().clearCookies();
  await loginBrowser(page.context(), SELLER);
  await page.goto(`${BASE}/seller/complaints/${complaintId}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.getByText(/reject the dispute/i)).toBeVisible();
});

test("RETURN_TO_SELLER closes the dispute without pretending a return shipment was arranged", async ({
  page,
  playwright,
}) => {
  const { complaintId } = await createDeliveredComplaint(playwright);

  await loginBrowser(page.context(), ADMIN);
  await page.goto(`${BASE}/admin/complaints/${complaintId}`, {
    waitUntil: "domcontentloaded",
  });
  await page.locator("#decision").selectOption("RETURN_TO_SELLER");
  await expect(
    page.getByText(/does not book a courier return or create a return shipment/i),
  ).toBeVisible();
  await page.locator("#decisionReason").fill("The item belongs back with the seller.");
  await page.getByRole("button", { name: /confirm decision/i }).click();
  await expect(page.getByText(/dispute decision saved/i)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/already decided: return to seller/i)).toBeVisible();

  await page.context().clearCookies();
  await loginBrowser(page.context(), BUYER);
  await page.goto(`${BASE}/complaints/${complaintId}`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText(/return to seller/i)).toBeVisible();
  await expect(
    page.getByText(/no courier return or return shipment has been arranged/i),
  ).toBeVisible();

  await page.context().clearCookies();
  await loginBrowser(page.context(), SELLER);
  await page.goto(`${BASE}/seller/complaints/${complaintId}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.getByText(/no return shipment has been arranged/i)).toBeVisible();
});
