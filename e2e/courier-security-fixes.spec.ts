import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";

import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import {
  ADMIN,
  API,
  BASE,
  BUYER,
  SELLER,
  SHOP,
  loginApi,
  loginBrowser,
  payAdvance,
  placeOrder,
  requireStack,
} from "./part4-helpers";

const FAKE = "http://127.0.0.1:5003";
test.describe.configure({ mode: "serial" });
test.setTimeout(600_000);
requireStack();

async function connect(seller: Awaited<ReturnType<typeof loginApi>>) {
  await seller.delete("/api/v1/seller/courier/connection");
  const response = await seller.put("/api/v1/seller/courier/connection", {
    data: { apiKey: "good-key", secretKey: "good-secret" },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const body = await response.json();
  return {
    token: body.data.webhookToken as string,
    publicId: body.data.webhookPublicId as string,
  };
}

async function ensureEnabled(admin: Awaited<ReturnType<typeof loginApi>>) {
  const rows = (await (await admin.get("/api/v1/admin/courier/connections?limit=50")).json())
    .data as { id: string; shopName: string; status: string }[];
  const row = rows.find((item) => item.shopName === SHOP);
  if (row?.status === "DISABLED_BY_ADMIN") {
    const response = await admin.post(`/api/v1/admin/courier/connections/${row.id}/enable`);
    expect(response.ok(), await response.text()).toBeTruthy();
  }
}

async function sendWebhook(
  connection: { token: string; publicId: string },
  body: Record<string, unknown>,
) {
  const raw = JSON.stringify(body);
  const signature = createHmac("sha256", connection.token).update(raw).digest("hex");
  return fetch(`${API}/api/v1/webhooks/steadfast/${connection.publicId}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${connection.token}`,
      "X-Signature": signature,
      "Content-Type": "application/json",
      Origin: BASE,
    },
    body: raw,
  });
}

test("admin disable is effective and enable re-verifies", async ({ page, playwright }) => {
  const seller = await loginApi(playwright, SELLER);
  const buyer = await loginApi(playwright, BUYER);
  const admin = await loginApi(playwright, ADMIN);
  await ensureEnabled(admin);
  const connection = await connect(seller);
  const order = await placeOrder(buyer, "COD", SHOP);
  for (const status of ["CONFIRMED", "PACKED"]) {
    await seller
      .post(`/api/v1/seller/orders/${order.shopOrders[0].id}/status`, { data: { status } })
      .then((response) => expect(response.ok()).toBeTruthy());
  }
  const packed = (await (await seller.get(`/api/v1/seller/orders/${order.shopOrders[0].id}`)).json())
    .data as { courierConsignmentId: string; courierInvoice: string };

  await page.goto(`${BASE}/admin/courier`, { waitUntil: "domcontentloaded" });
  await loginBrowser(page.context(), ADMIN, "en");
  await page.goto(`${BASE}/admin/courier`, { waitUntil: "domcontentloaded" });
  const row = page.getByRole("row", { name: new RegExp(SHOP) });
  await expect(row).toBeVisible({ timeout: 30_000 });
  await row.getByRole("button", { name: "Disable" }).click();
  await expect(row.getByText("DISABLED_BY_ADMIN")).toBeVisible({ timeout: 30_000 });

  const webhook = await sendWebhook(connection, {
    notification_type: "delivery_status",
    consignment_id: Number(packed.courierConsignmentId),
    invoice: packed.courierInvoice,
    status: "delivered",
    updated_at: new Date().toISOString(),
  });
  expect(webhook.status).toBe(404);
  const unchanged = (await (await seller.get(`/api/v1/seller/orders/${order.shopOrders[0].id}`)).json())
    .data as { status: string };
  expect(unchanged.status).toBe("PACKED");

  const reconnect = await seller.put("/api/v1/seller/courier/connection", {
    data: { apiKey: "good-key", secretKey: "good-secret" },
  });
  expect(reconnect.status()).toBe(403);
  expect((await reconnect.json()).error.code).toBe("COURIER_DISABLED");

  await row.getByRole("button", { name: "Enable" }).click();
  await expect(row.getByText("ACTIVE")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Courier health")).toBeVisible();
  await expect(page.getByText("Signature failures").first()).toBeVisible();

  await page.waitForTimeout(5000);
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(overflow).toBe(false);
  await seller.dispose();
  await buyer.dispose();
  await admin.dispose();
});

test("admin sees COURIER_CONFLICT after a verified poll contradicts a seller fallback", async ({
  page,
  playwright,
}) => {
  const seller = await loginApi(playwright, SELLER);
  const buyer = await loginApi(playwright, BUYER);
  const admin = await loginApi(playwright, ADMIN);
  await ensureEnabled(admin);
  await connect(seller);
  const fake = await playwright.request.newContext({ baseURL: FAKE });
  const order = await placeOrder(buyer, "COD", SHOP);
  for (const status of ["CONFIRMED", "PACKED", "SHIPPED"]) {
    await seller
      .post(`/api/v1/seller/orders/${order.shopOrders[0].id}/status`, { data: { status } })
      .then((response) => expect(response.ok()).toBeTruthy());
  }
  const packed = (await (await seller.get(`/api/v1/seller/orders/${order.shopOrders[0].id}`)).json())
    .data as { courierInvoice: string };

  const settings = await admin.patch("/api/v1/admin/settings", {
    data: {
      values: {
        "courier.lostFallbackHours": 1,
        "order.deliveryProofRequired": false,
      },
    },
  });
  expect(settings.ok(), await settings.text()).toBeTruthy();
  execFileSync(
    process.execPath,
    ["--import", "tsx", "scripts/age-courier-connection-test.ts", SELLER.email, "25"],
    { cwd: "../backend", stdio: "ignore" },
  );
  const delivered = await seller.post(
    `/api/v1/seller/orders/${order.shopOrders[0].id}/status`,
    { data: { status: "DELIVERED", deliveryProofUrls: [] } },
  );
  expect(delivered.ok(), await delivered.text()).toBeTruthy();

  const connections = (await (await admin.get("/api/v1/admin/courier/connections?limit=50")).json())
    .data as { id: string; shopName: string; status: string }[];
  const row = connections.find((item) => item.shopName === SHOP);
  expect(row).toBeTruthy();
  const enabled = await admin.post(`/api/v1/admin/courier/connections/${row!.id}/enable`);
  expect(enabled.ok(), await enabled.text()).toBeTruthy();

  await fake
    .post("/__test/parcel/status", {
      data: { invoice: packed.courierInvoice, status: "cancelled" },
    })
    .then((response) => expect(response.ok()).toBeTruthy());
  execFileSync(
    process.execPath,
    ["--import", "tsx", "scripts/force-courier-poll-test.ts", packed.courierInvoice],
    { cwd: "../backend", stdio: "ignore" },
  );
  await expect
    .poll(
      async () => {
        const response = await admin.get(
          "/api/v1/admin/courier/issues?status=OPEN&type=COURIER_CONFLICT&limit=50",
        );
        const rows = (await response.json()).data as {
          shopOrder?: { id: string } | null;
        }[];
        return rows.some((item) => item.shopOrder?.id === order.shopOrders[0].id);
      },
      { timeout: 90_000, intervals: [1000] },
    )
    .toBe(true);

  await page.goto(`${BASE}/admin/courier`, { waitUntil: "domcontentloaded" });
  await loginBrowser(page.context(), ADMIN, "en");
  await page.goto(`${BASE}/admin/courier`, { waitUntil: "domcontentloaded" });
  const conflictRow = page
    .getByRole("row")
    .filter({ hasText: order.orderNumber })
    .filter({ hasText: /COURIER CONFLICT/i });
  await expect(conflictRow).toHaveCount(1, { timeout: 30_000 });
  await expect(conflictRow).toBeVisible();
  await page.waitForTimeout(5000);
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(overflow).toBe(false);

  await seller.dispose();
  await buyer.dispose();
  await admin.dispose();
  await fake.dispose();
});

test("courier-failed advance refund appears and is processed in the admin queue", async ({
  page,
  playwright,
}) => {
  const seller = await loginApi(playwright, SELLER);
  const buyer = await loginApi(playwright, BUYER);
  const admin = await loginApi(playwright, ADMIN);
  await ensureEnabled(admin);
  const fake = await playwright.request.newContext({ baseURL: FAKE });
  const connection = await connect(seller);
  const order = await placeOrder(buyer, "ADVANCE", SHOP);
  await payAdvance(buyer, admin, order);
  for (const status of ["CONFIRMED", "PACKED", "SHIPPED"]) {
    await seller
      .post(`/api/v1/seller/orders/${order.shopOrders[0].id}/status`, { data: { status } })
      .then((response) => expect(response.ok(), status).toBeTruthy());
  }
  const packed = (await (await seller.get(`/api/v1/seller/orders/${order.shopOrders[0].id}`)).json())
    .data as { courierConsignmentId: string; courierInvoice: string };
  await fake
    .post("/__test/parcel/status", {
      data: { invoice: packed.courierInvoice, status: "cancelled" },
    })
    .then((response) => expect(response.ok()).toBeTruthy());
  await sendWebhook(connection, {
    notification_type: "delivery_status",
    consignment_id: Number(packed.courierConsignmentId),
    invoice: packed.courierInvoice,
    status: "cancelled",
    updated_at: new Date().toISOString(),
  });

  let obligation: { id: string; courierFailed?: boolean; reason: string } | undefined;
  await expect
    .poll(
      async () => {
        const rows = (await (await admin.get("/api/v1/admin/advance-refunds")).json())
          .data as { id: string; shopOrderId: string; courierFailed?: boolean; reason: string }[];
        obligation = rows.find((row) => row.shopOrderId === order.shopOrders[0].id);
        return Boolean(obligation);
      },
      { timeout: 150_000, intervals: [1000] },
    )
    .toBe(true);
  expect(obligation?.courierFailed).toBe(true);
  expect(obligation?.reason).toMatch(/awaiting return/i);

  await page.goto(`${BASE}/admin/advance-refunds`, { waitUntil: "domcontentloaded" });
  await loginBrowser(page.context(), ADMIN, "en");
  await page.goto(`${BASE}/admin/advance-refunds`, { waitUntil: "domcontentloaded" });
  const card = page
    .locator("div.rounded-2xl")
    .filter({ hasText: order.orderNumber })
    .first();
  await expect(card.getByText(/Courier failed/).first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(card.getByText(/awaiting return/i).last()).toBeVisible();
  await card.getByRole("button", { name: "Complete refund" }).click();
  await page.locator("#refundTrxId").fill("COURIER123");
  await page.getByRole("button", { name: "Record refund" }).click();
  await expect(page.getByText("Refund recorded.")).toBeVisible({ timeout: 30_000 });

  await page.waitForTimeout(5000);
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(overflow).toBe(false);
  await seller.dispose();
  await buyer.dispose();
  await admin.dispose();
  await fake.dispose();
});





