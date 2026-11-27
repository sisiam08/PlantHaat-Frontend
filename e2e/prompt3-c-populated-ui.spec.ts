import { createHmac } from "node:crypto";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext } from "@playwright/test";

import {
  ADMIN,
  API,
  BASE,
  BUYER,
  SELLER2,
  SHOP2,
  loginApi,
  loginBrowser,
  placeOrder,
  requireStack,
} from "./part4-helpers";

const FAKE = "http://127.0.0.1:5003";

test.describe.configure({ mode: "serial" });
test.setTimeout(360_000);
requireStack();

async function connectCourier(seller: APIRequestContext) {
  await seller.delete("/api/v1/seller/courier/connection");
  const response = await seller.put("/api/v1/seller/courier/connection", {
    data: { apiKey: "good-key", secretKey: "good-secret" },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const body = await response.json();
  const rotated = await seller.post("/api/v1/seller/courier/webhook/rotate-token");
  expect(rotated.ok(), await rotated.text()).toBeTruthy();
  const rotatedBody = await rotated.json();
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
        pickupAddressId: `addr-${Date.now()}`,
        pickupContactNumber: "01712345678",
        pickupAddressText: "Populated browser pickup",
        pickupThanaId: thana!.id,
      },
    })
    .then((result) => expect(result.ok()).toBeTruthy());
  return {
    token: rotatedBody.data.webhookToken as string,
    publicId: body.data.webhookPublicId as string,
  };
}

async function packOrder(
  seller: APIRequestContext,
  buyer: APIRequestContext,
) {
  const order = await placeOrder(buyer, "COD", SHOP2);
  const shopOrderId = order.shopOrders[0].id;
  let packed: {
    data: { courierInvoice?: string | null; shopOrderNumber?: string };
  } | null = null;
  for (const status of ["CONFIRMED", "PACKED"]) {
    const response = await seller.post(`/api/v1/seller/orders/${shopOrderId}/status`, {
      data: { status },
    });
    expect(response.ok(), status).toBeTruthy();
    if (status === "PACKED") packed = await response.json();
  }
  return {
    ...order,
    shopOrderId,
    invoice: packed?.data.courierInvoice ?? "",
    shopOrderNumber: packed?.data.shopOrderNumber ?? "",
  };
}

async function sendPartial(
  connection: { token: string; publicId: string },
  invoice: string,
  codAmount: number,
) {
  const body = {
    notification_type: "delivery_status",
    consignment_id: 1,
    invoice,
    cod_amount: codAmount,
    status: "partial_delivered",
    updated_at: new Date().toISOString(),
  };
  const raw = JSON.stringify(body);
  const signature = createHmac("sha256", connection.token).update(raw).digest("hex");
  const response = await fetch(
    `${API}/api/v1/webhooks/steadfast/${connection.publicId}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${connection.token}`,
        "X-Signature": signature,
        "Idempotency-Key": crypto.randomUUID(),
        "Content-Type": "application/json",
        Origin: BASE,
      },
      body: raw,
    },
  );
  expect(response.ok, await response.text()).toBeTruthy();
}

test("populated payouts, variance, CSV and partial dialog", async ({ page, playwright }, testInfo) => {
  const locale = testInfo.project.name === "mobile-chromium" ? "bn" : "en";
  const labels =
    locale === "bn"
      ? {
          payouts: "স্টেডফাস্ট পেআউট",
          variance: "ডেলিভারি ভ্যারিয়েন্স",
          export: "CSV এক্সপোর্ট",
          delivered: "সম্পূর্ণ ডেলিভারি",
          failed: "ব্যর্থ হিসেবে গণ্য",
          note: "রাইডার যা নিশ্চিত করেছে",
          password: "অ্যাডমিন পাসওয়ার্ড",
          confirm: "সিদ্ধান্ত নিশ্চিত",
        }
      : {
          payouts: "Steadfast payouts",
          variance: "Delivery variance",
          export: "Export CSV",
          delivered: "Fully delivered",
          failed: "Treat as failed",
          note: "What the rider confirmed",
          password: "Admin password",
          confirm: "Confirm outcome",
        };
  if (testInfo.project.name === "mobile-chromium") {
    await page.setViewportSize({ width: 360, height: 800 });
  }
  const buyer = await loginApi(playwright, BUYER);
  const seller = await loginApi(playwright, SELLER2);
  const adminApi = await loginApi(playwright, ADMIN);
  const fake = await playwright.request.newContext({ baseURL: FAKE });
  const connection = await connectCourier(seller);
  const webhookApi = await playwright.request.newContext({ baseURL: BASE });

  const delivered = await packOrder(seller, buyer);
  await seller
    .post(`/api/v1/seller/orders/${delivered.shopOrderId}/status`, { data: { status: "SHIPPED" } })
    .then((result) => expect(result.ok()).toBeTruthy());
  await seller
    .post(`/api/v1/seller/orders/${delivered.shopOrderId}/status`, { data: { status: "DELIVERED" } })
    .then((result) => expect(result.ok()).toBeTruthy());
  const deliveredRow = await (
    await adminApi.get(`/api/v1/admin/orders/${delivered.shopOrderId}`)
  ).json();
  const invoice = deliveredRow.data.courierInvoice as string;
  const paymentId = Number(String(Date.now()).slice(-8));
  const payment = await fake.post("/__test/payments", {
    data: {
      payment: {
        payment_id: paymentId,
        amount: Number(delivered.grandTotal),
        method: "BKASH",
        due_bills: 1,
        paid_bills: 1,
        charges: 10,
        total: Number(delivered.grandTotal),
        status_label: "paid",
        created_at: "2026-11-20T11:64:22",
        ready_at: "not-a-time",
        paid_at: null,
        bills: [{ invoice, cod_amount: deliveredRow.data.total, delivery_charge: 100 }],
      },
    },
  });
  expect(payment.ok()).toBeTruthy();

  const partialA = await packOrder(seller, buyer);
  await sendPartial(connection, partialA.invoice, 0);
  const partialB = await packOrder(seller, buyer);
  await sendPartial(connection, partialB.invoice, 0);

  await adminApi.post("/api/v1/admin/courier/payouts/sync").then((result) =>
    expect(result.ok()).toBeTruthy(),
  );
  await expect
    .poll(
      async () => {
        const response = await adminApi.get(
          `/api/v1/admin/courier/payouts?limit=20`,
        );
        const body = await response.json();
        return (body.data as { externalId: string; syncComplete: boolean }[]).some(
          (row) => row.externalId === String(paymentId) && row.syncComplete,
        );
      },
      { timeout: 120_000, intervals: [2_000] },
    )
    .toBe(true);
  await expect
    .poll(
      async () => {
        const response = await adminApi.get(
          `/api/v1/admin/courier/issues?status=OPEN&type=PARTIAL_DELIVERY&limit=50`,
        );
        const body = await response.json();
        return (body.data as unknown[]).length;
      },
      { timeout: 120_000, intervals: [2_000] },
    )
    .toBeGreaterThanOrEqual(2);

  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await loginBrowser(page.context(), ADMIN, locale);
  await page.goto(`${BASE}/admin/courier`, { waitUntil: "domcontentloaded" });
  await page.getByRole("tab", { name: labels.payouts }).click();
  await expect(page.getByText(String(paymentId)).first()).toBeVisible();
  await expect(page.getByText(invoice, { exact: true }).first()).toBeVisible();
  await page.getByRole("tab", { name: labels.variance }).click();
  await expect(page.getByText(delivered.orderNumber).first()).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: labels.export }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("delivery-variance.csv");
  const csv = await download.createReadStream();
  expect(csv).toBeTruthy();

  await page.getByRole("tab", { name: labels.payouts }).click();
  const issueA = page.getByRole("row").filter({ hasText: partialA.shopOrderNumber }).first();
  await expect(issueA).toBeVisible({ timeout: 30_000 });
  await issueA.getByRole("button", { name: labels.delivered }).click();
  await page.getByLabel(labels.note).fill("Customer took the full parcel");
  await page.getByLabel(labels.password).fill(ADMIN.password);
  await page.getByRole("button", { name: labels.confirm }).click();
  await expect(issueA).toBeHidden({ timeout: 30_000 });

  const issueB = page.getByRole("row").filter({ hasText: partialB.shopOrderNumber }).first();
  await expect(issueB).toBeVisible({ timeout: 30_000 });
  await issueB.getByRole("button", { name: labels.failed }).click();
  await page.getByLabel(labels.note).fill("Customer refused the parcel");
  await page.getByLabel(labels.password).fill(ADMIN.password);
  await page.getByRole("button", { name: labels.confirm }).click();
  await expect(issueB).toBeHidden({ timeout: 30_000 });

  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 15_000 });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(overflow, "horizontal overflow").toBe(false);
  await fake.dispose();
  await webhookApi.dispose();
  await buyer.dispose();
  await seller.dispose();
  await adminApi.dispose();
});





