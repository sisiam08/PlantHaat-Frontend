import { expect, test } from "@playwright/test";

import { ADMIN, BASE, BUYER, loginBrowser, requireStack, productFor } from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);
requireStack();

async function loggedIn(
  playwright: import("@playwright/test").PlaywrightWorkerArgs["playwright"],
  account: { email: string; password: string },
) {
  const api = await playwright.request.newContext({
    baseURL: BASE,
    extraHTTPHeaders: { Origin: BASE },
  });
  const login = await api.post("/api/v1/auth/login", { data: account });
  expect(login.ok(), await login.text()).toBeTruthy();
  return api;
}

test("admin write attempts are rejected server-side and the UI never reports success", async ({
  page,
  playwright,
}) => {
  const admin = await loggedIn(playwright, ADMIN);
  const product = await productFor(admin);
  const variantId = product.variants[0].id;

  const cartPut = await admin.put("/api/v1/cart/items", {
    data: { variantId, quantity: 1 },
  });
  expect(cartPut.status()).toBe(403);
  expect((await cartPut.json()).error.code).toBe("ADMIN_CANNOT_PURCHASE");

  for (const response of [
    await admin.delete(`/api/v1/cart/items/${variantId}`),
    await admin.delete("/api/v1/cart"),
    await admin.post("/api/v1/checkout", {
      headers: { "Idempotency-Key": crypto.randomUUID() },
      data: { addressId: "00000000-0000-0000-0000-000000000000", paymentMethod: "COD" },
    }),
    await admin.post("/api/v1/advance-payments/orders/00000000-0000-0000-0000-000000000000/submissions", {
      data: { provider: "BKASH", trxId: "ADMINTEST", senderNumber: "01712345678" },
    }),
    await admin.post("/api/v1/refunds/cases", {
      data: {
        shopOrderId: "00000000-0000-0000-0000-000000000000",
        reasonCode: "DAMAGED",
        reasonText: "Admin preview write attempt",
      },
    }),
  ]) {
    expect(response.status()).toBe(403);
    expect((await response.json()).error.code).toBe("ADMIN_CANNOT_PURCHASE");
  }

  await loginBrowser(page.context(), ADMIN, "en");
  await page.goto(`${BASE}/checkout`, { waitUntil: "networkidle" });
  await expect(page).not.toHaveURL(/\/orders\//);
  const placeOrder = page.getByRole("button", { name: /place order/i });
  if ((await placeOrder.count()) > 0) {
    await expect(placeOrder.first()).toBeDisabled();
  }
  await expect(page.getByText(/thank you|order placed successfully/i)).toHaveCount(0);

  await page.goto(`${BASE}/cart`, { waitUntil: "networkidle" });
  const checkoutLink = page.locator("[data-cart-checkout]");
  if ((await checkoutLink.count()) > 0) {
    await expect(checkoutLink.first()).toBeDisabled();
  }
  await expect(page.getByText(/order placed successfully/i)).toHaveCount(0);

  await admin.dispose();
});

test("normal customer cart writes still work", async ({ playwright }) => {
  const buyer = await loggedIn(playwright, BUYER);
  const product = await productFor(buyer);
  const variantId = product.variants[0].id;
  const put = await buyer.put("/api/v1/cart/items", { data: { variantId, quantity: 1 } });
  expect(put.ok(), await put.text()).toBeTruthy();
  const removed = await buyer.delete(`/api/v1/cart/items/${variantId}`);
  expect(removed.ok(), await removed.text()).toBeTruthy();
  await buyer.dispose();
});
