import { expect, test } from "@playwright/test";

import {
  BASE,
  BUYER,
  SELLER,
  SHOP,
  loginBrowser,
  productFor,
  requireStack,
} from "./part4-helpers";

test.setTimeout(300_000);
requireStack();

test("order details cancel/objection visibility follows status; post-delivery actions appear", async ({
  browser,
  playwright,
}) => {
  const api = await playwright.request.newContext({
    baseURL: BASE,
    extraHTTPHeaders: { Origin: BASE },
  });
  const login = await api.post("/api/v1/auth/login", {
    data: { email: BUYER.email, password: BUYER.password },
  });
  expect(login.ok(), await login.text()).toBeTruthy();

  const addresses = (await (await api.get("/api/v1/addresses")).json()).data as { id: string }[];
  let addressId = addresses[0]?.id;
  if (!addressId) {
    const districts = (await (await api.get("/api/v1/locations/districts")).json()).data as {
      id: number;
      requiresThana?: boolean;
    }[];
    const district = districts.find((entry) => !entry.requiresThana) ?? districts[0];
    const created = await api.post("/api/v1/addresses", {
      data: {
        recipientName: "Test Buyer",
        phone: "01712345678",
        districtId: district.id,
        area: "Test Area",
        addressLine: "House 1",
      },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
    addressId = (await created.json()).data.id as string;
  }

  const product = await productFor(api, SHOP);
  const variant = product.variants.find((entry) => entry.stockQty > 0);
  expect(variant).toBeTruthy();
  await api.delete("/api/v1/cart");
  const added = await api.put("/api/v1/cart/items", {
    data: { variantId: variant!.id, quantity: 1 },
  });
  expect(added.ok(), await added.text()).toBeTruthy();
  const orderResponse = await api.post("/api/v1/checkout", {
    data: { addressId, paymentMethod: "COD" },
    headers: { "Idempotency-Key": crypto.randomUUID() },
  });
  expect(orderResponse.ok(), await orderResponse.text()).toBeTruthy();
  const order = (await orderResponse.json()).data as {
    id: string;
    shopOrders: { id: string }[];
  };
  const shopOrderId = order.shopOrders[0]!.id;

  const buyerContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await loginBrowser(buyerContext, BUYER, "en");
  const page = await buyerContext.newPage();
  const sellerContext = await browser.newContext();
  await loginBrowser(sellerContext, SELLER, "en");

  async function setStatus(status: string) {
    const response = await sellerContext.request.post(
      `${BASE}/api/v1/seller/orders/${shopOrderId}/status`,
      { data: { status }, headers: { origin: BASE } },
    );
    expect(response.ok(), `${status}: ${await response.text()}`).toBeTruthy();
  }
  async function openOrder() {
    await page.goto(`${BASE}/orders/${order.id}`, { waitUntil: "networkidle" });
  }

  // PENDING: cancellable; one summary; no reason/objection.
  await openOrder();
  await expect(page.getByText("Items subtotal")).toHaveCount(1);
  await expect(page.getByText("Delivery total")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Cancel order" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send request" })).toHaveCount(0);
  await expect(page.getByText("Report a problem")).toHaveCount(0);

  // CONFIRMED (before PACKED, within 2h): still cancellable.
  await setStatus("CONFIRMED");
  await openOrder();
  await expect(page.getByRole("button", { name: "Cancel order" })).toBeVisible();

  // PACKED: cancel hidden; no reason/request workflow.
  await setStatus("PACKED");
  await openOrder();
  await expect(page.getByRole("button", { name: "Cancel order" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Send request" })).toHaveCount(0);
  await expect(page.getByText("Request cancellation")).toHaveCount(0);

  // SHIPPED: no customer objection/complaint action before delivery.
  await setStatus("SHIPPED");
  await openOrder();
  await expect(page.getByText("Report a problem")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Cancel order" })).toHaveCount(0);

  // DELIVERED: post-delivery actions appear.
  await setStatus("DELIVERED");
  await openOrder();
  await expect(page.getByText("Report a problem").first()).toBeVisible({ timeout: 20_000 });

  await api.dispose();
  await buyerContext.close();
  await sellerContext.close();
});
