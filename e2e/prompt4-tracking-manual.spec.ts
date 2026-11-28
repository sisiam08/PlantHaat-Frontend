import { createHmac } from "node:crypto";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext } from "@playwright/test";

import {
  API,
  BUYER,
  BASE,
  SELLER2,
  SELLER3,
  SHOP2,
  SHOP3,
  loginApi,
  loginBrowser,
  placeOrder,
  requireStack,
} from "./part4-helpers";

const FAKE = "http://127.0.0.1:5003";
test.describe.configure({ mode: "serial" });
test.setTimeout(420_000);
requireStack();

async function connect(seller: APIRequestContext) {
  await seller.delete("/api/v1/seller/courier/connection");
  const response = await seller.put("/api/v1/seller/courier/connection", {
    data: { apiKey: "good-key", secretKey: "good-secret" },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const body = await response.json();
  const rotated = await seller.post("/api/v1/seller/courier/webhook/rotate-token");
  const tokenBody = await rotated.json();
  const shop = await (await seller.get("/api/v1/seller/shop")).json();
  const thanas = await (
    await seller.get(`/api/v1/locations/thanas?districtId=${shop.data.pickupDistrictId ?? 1}`)
  ).json();
  const thana = (thanas.data as { id: string; name: string }[]).find(
    (row) => row.name === "Mirpur",
  );
  expect(thana).toBeTruthy();
  await seller
    .put("/api/v1/seller/courier/pickup", {
      data: {
        pickupThanaId: thana!.id,
        defaultNote: "Tracking browser rider note",
      },
    })
    .then((result) => expect(result.ok()).toBeTruthy());
  return {
    token: tokenBody.data.webhookToken as string,
    publicId: body.data.webhookPublicId as string,
  };
}

async function sendWebhook(
  connection: { token: string; publicId: string },
  body: Record<string, unknown>,
) {
  const raw = JSON.stringify(body);
  const signature = createHmac("sha256", connection.token).update(raw).digest("hex");
  const response = await fetch(`${API}/api/v1/webhooks/steadfast/${connection.publicId}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${connection.token}`,
      "X-Signature": signature,
      "Idempotency-Key": crypto.randomUUID(),
      "Content-Type": "application/json",
      Origin: BASE,
    },
    body: raw,
  });
  expect(response.ok, await response.text()).toBeTruthy();
}

test("connected parcel shows live customer tracking and refresh floor", async ({
  page,
  playwright,
}, testInfo) => {
  if (testInfo.project.name === "mobile-chromium") {
    await page.setViewportSize({ width: 360, height: 800 });
  }
  const buyer = await loginApi(playwright, BUYER);
  const seller = await loginApi(playwright, SELLER2);
  const fake = await playwright.request.newContext({ baseURL: FAKE });
  const connection = await connect(seller);
  const order = await placeOrder(buyer, "COD", SHOP2);
  const shopOrderId = order.shopOrders[0].id;
  let packed: { data: { courierInvoice?: string; courierConsignmentId?: string; courierTrackingCode?: string } } | null = null;
  for (const status of ["CONFIRMED", "PACKED"]) {
    const response = await seller.post(`/api/v1/seller/orders/${shopOrderId}/status`, {
      data: { status },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    if (status === "PACKED") packed = await response.json();
  }
  const invoice = packed?.data.courierInvoice ?? "";
  const trackingCode = packed?.data.courierTrackingCode ?? "";
  expect(invoice).toBeTruthy();
  expect(trackingCode).toBeTruthy();

  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await loginBrowser(page.context(), BUYER);
  await page.goto(`${BASE}/orders/${order.id}`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText("Order progress").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Courier updates").first()).toBeVisible();
  await expect(page.getByText(trackingCode).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Refresh in/ })).toBeVisible();

  await fake
    .post("/__test/parcel/status", {
      data: {
        invoice,
        status: "in_review",
        tracking_text: "Parcel received at the sorting hub.",
      },
    })
    .then((response) => expect(response.ok()).toBeTruthy());
  await sendWebhook(connection, {
    notification_type: "delivery_status",
    consignment_id: Number(packed?.data.courierConsignmentId),
    invoice,
    status: "delivered",
    updated_at: new Date().toISOString(),
    tracking: [
      {
        consignment_id: Number(packed?.data.courierConsignmentId),
        text: "Seller-forged delivered webhook.",
        created_at: new Date(Date.now() + 1_000).toISOString(),
      },
    ],
  });
  await page.waitForTimeout(65_000);
  await expect(page.getByText("Shipped").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Parcel received at the sorting hub.").first()).toBeVisible();
  await expect(page.getByText("Seller-forged delivered webhook.").first()).toHaveCount(0);

  await fake
    .post("/__test/parcel/status", {
      data: {
        invoice,
        status: "delivered",
        tracking_text: "Parcel delivered to the customer.",
      },
    })
    .then((response) => expect(response.ok()).toBeTruthy());
  await sendWebhook(connection, {
    notification_type: "delivery_status",
    consignment_id: Number(packed?.data.courierConsignmentId),
    invoice,
    status: "delivered",
    updated_at: new Date().toISOString(),
    tracking: [
      {
        consignment_id: Number(packed?.data.courierConsignmentId),
        text: "Seller-forged delivered webhook again.",
        created_at: new Date(Date.now() + 2_000).toISOString(),
      },
    ],
  });
  await page.waitForTimeout(65_000);
  await expect(page.getByText("Delivered").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Parcel delivered to the customer.").first()).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(overflow).toBe(false);
  await seller.dispose();
  await buyer.dispose();
  await fake.dispose();
});

test("manual seller form validates and customer sees seller courier fields", async ({
  page,
  playwright,
}, testInfo) => {
  if (testInfo.project.name === "mobile-chromium") {
    await page.setViewportSize({ width: 360, height: 800 });
  }
  const seller = await loginApi(playwright, SELLER3);
  const buyer = await loginApi(playwright, BUYER);
  await seller.delete("/api/v1/seller/courier/connection");
  const order = await placeOrder(buyer, "COD", SHOP3);
  const shopOrderId = order.shopOrders[0].id;
  for (const status of ["CONFIRMED", "PACKED"]) {
    const response = await seller.post(
      `/api/v1/seller/orders/${shopOrderId}/status`,
      { data: { status } },
    );
    expect(response.ok(), await response.text()).toBeTruthy();
  }

  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await loginBrowser(page.context(), SELLER3);
  await page.goto(`${BASE}/seller/orders/${shopOrderId}`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Mark shipped" }).click();
  await page.getByRole("combobox", { name: "Courier" }).click();
  await page.getByRole("option", { name: "Pathao" }).click();
  await page.getByLabel("Tracking code").fill("PATH-UI-1");
  await page.getByLabel("Tracking link").fill("javascript:alert(1)");
  await page.getByLabel("Expected delivery date").fill(
    new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10),
  );
  await page.getByRole("button", { name: "Confirm: Shipped" }).click();
  await expect(page.getByLabel("Tracking code")).toBeVisible();

  await page.getByLabel("Tracking link").fill("https://pathao.example/t/PATH-UI-1");
  await page.getByRole("button", { name: "Confirm: Shipped" }).click();
  await expect(page.getByText("Shipped").first()).toBeVisible({ timeout: 30_000 });

  await page.getByRole("button", { name: "Edit courier details" }).click();
  await expect(page.getByLabel("Tracking link")).toHaveValue(
    "https://pathao.example/t/PATH-UI-1",
  );

  await page.context().clearCookies();
  await loginBrowser(page.context(), BUYER);
  await page.goto(`${BASE}/orders/${order.id}`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText("Pathao").first()).toBeVisible();
  await expect(page.getByText("PATH-UI-1").first()).toBeVisible();
  await expect(page.getByText("No courier updates yet.").first()).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(overflow).toBe(false);
  await seller.dispose();
  await buyer.dispose();
});



