import { execFileSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { resolve } from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext } from "@playwright/test";

import {
  ADMIN,
  API,
  BASE,
  BUYER,
  SELLER,
  SELLER3,
  SHOP,
  SHOP3,
  loginApi,
  loginBrowser,
  placeOrder,
  requireStack,
} from "./part4-helpers";

const FAKE = "http://127.0.0.1:5003";
test.describe.configure({ mode: "serial" });
test.setTimeout(600_000);
requireStack();

async function connect(seller: APIRequestContext) {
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

async function setStatus(
  seller: APIRequestContext,
  shopOrderId: string,
  status: string,
  extra: Record<string, unknown> = {},
) {
  const response = await seller.post(`/api/v1/seller/orders/${shopOrderId}/status`, {
    data: { status, ...extra },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
}

test("Bengali tracking, wizard, earnings, stats and fallback", async ({ page, playwright }, testInfo) => {
  if (testInfo.project.name === "mobile-chromium") {
    await page.setViewportSize({ width: 360, height: 800 });
  }
  const manualSeller = await loginApi(playwright, SELLER3);
  const connectedSeller = await loginApi(playwright, SELLER);
  const buyer = await loginApi(playwright, BUYER);
  const admin = await loginApi(playwright, ADMIN);
  const fake = await playwright.request.newContext({ baseURL: FAKE });

  const manualOrder = await placeOrder(buyer, "COD", SHOP3);
  const manualShopOrderId = manualOrder.shopOrders[0].id;
  for (const status of ["CONFIRMED", "PACKED"]) {
    await setStatus(manualSeller, manualShopOrderId, status);
  }

  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await loginBrowser(page.context(), BUYER, "bn");
  await page.goto(`${BASE}/orders/${manualOrder.id}`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText("অর্ডারের অগ্রগতি").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("কুরিয়ার আপডেট").first()).toBeVisible();
  await expect(page.getByText("এখনও কোনো কুরিয়ার আপডেট নেই।").first()).toBeVisible();

  await page.context().clearCookies();
  await loginBrowser(page.context(), SELLER3, "bn");
  await page.goto(`${BASE}/seller/orders/${manualShopOrderId}`, {
    waitUntil: "domcontentloaded",
  });
  await page.getByRole("button", { name: "পাঠানো হয়েছে" }).click();
  await page.locator("#ship-courier-courier").click();
  await page.getByRole("option", { name: "Pathao" }).click();
  await page.locator("#ship-courier-tracking-code").fill("BN-PATH-1");
  await page.locator("#ship-courier-tracking-url").fill("https://pathao.example/t/BN-PATH-1");
  await page.locator("#ship-courier-expected-date").fill(
    new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10),
  );
  await page.getByRole("button", { name: /নিশ্চিত করুন/ }).click();
  await expect(page.getByText("পাঠানো হয়েছে").first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "কুরিয়ারের তথ্য সম্পাদনা" }).click();
  await expect(page.locator("#edit-courier-tracking-code")).toHaveValue("BN-PATH-1");

  await setStatus(manualSeller, manualShopOrderId, "DELIVERED");
  await page.context().clearCookies();
  await loginBrowser(page.context(), BUYER, "bn");
  await page.goto(`${BASE}/orders/${manualOrder.id}`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText("Pathao").first()).toBeVisible();
  await expect(page.getByText("BN-PATH-1").first()).toBeVisible();

  await page.context().clearCookies();
  await loginBrowser(page.context(), SELLER3, "bn");
  await page.goto(`${BASE}/seller/earnings-report`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "আয়ের রিপোর্ট" })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText("প্রতি-অর্ডার হিসাব").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "CSV ডাউনলোড" }).first()).toBeEnabled();

  const connection = await connect(connectedSeller);
  await connectedSeller
    .put("/api/v1/seller/courier/pickup", {
      data: {},
    })
    .then((response) => expect(response.ok()).toBeTruthy());
  let statsReady = false;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const response = await connectedSeller.get("/api/v1/seller/courier/stats");
    statsReady = Boolean((await response.json()).data.available);
    if (statsReady) break;
    await page.waitForTimeout(100);
  }
  expect(statsReady).toBe(true);
  await page.context().clearCookies();
  await loginBrowser(page.context(), SELLER, "bn");
  await page.goto(`${BASE}/seller/courier`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText("স্টেডফাস্ট পার্সেল পরিসংখ্যান").first()).toBeVisible();
  await expect(page.getByText("স্টেডফাস্ট আপনার নিজের").first()).toBeVisible();
  await expect(page.locator("#pickupAddressId")).toHaveCount(0);

  let dialogMessage = "";
  page.once("dialog", async (dialog) => {
    dialogMessage = dialog.message();
    await dialog.dismiss();
  });
  await page.getByRole("button", { name: "সংযোগ বিচ্ছিন্ন" }).click();
  await page.waitForTimeout(500);
  expect(dialogMessage).toMatch(/সংযোগ বিচ্ছিন্ন করবেন/);

  const fallbackOrder = await placeOrder(buyer, "COD", SHOP);
  const fallbackShopOrderId = fallbackOrder.shopOrders[0].id;
  for (const status of ["CONFIRMED", "PACKED", "SHIPPED"]) {
    await setStatus(connectedSeller, fallbackShopOrderId, status);
  }
  execFileSync(
    process.execPath,
    ["--import", "tsx", "scripts/age-courier-connection-test.ts", SELLER.email, "25"],
    { cwd: "../backend", stdio: "ignore" },
  );
  await page.goto(`${BASE}/seller/orders/${fallbackShopOrderId}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.getByText(/স্টেডফাস্ট সক্রিয় নেই/)).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "ডেলিভার হয়েছে" }).click();
  await page
    .locator("#deliveryProof")
    .setInputFiles(resolve("public/placeholders/plant-placeholder.webp"));
  await expect(page.locator("#deliveryProof + div img").first()).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole("button", { name: /নিশ্চিত করুন/ }).click();
  await expect(page.getByText("ডেলিভার হয়েছে").first()).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(
      async () => {
        const response = await admin.get(
          `/api/v1/admin/courier/issues?status=OPEN&type=COURIER_FALLBACK_USED&limit=50`,
        );
        return (await response.json()).data.length;
      },
      { timeout: 30_000, intervals: [500] },
    )
    .toBeGreaterThan(0);

  const order = await admin.get(`/api/v1/admin/orders/${fallbackShopOrderId}`);
  const adminOrder = await order.json();
  const connections = await admin.get("/api/v1/admin/courier/connections?limit=50");
  const connectionRow = (await connections.json()).data.find(
    (row: { shopName: string }) => row.shopName === SHOP,
  ) as { id: string } | undefined;
  expect(connectionRow).toBeTruthy();
  await admin
    .post(`/api/v1/admin/courier/connections/${connectionRow!.id}/enable`)
    .then((response) => expect(response.ok()).toBeTruthy());
  await fake
    .post("/__test/parcel/status", {
      data: { invoice: adminOrder.data.courierInvoice, status: "cancelled" },
    })
    .then((response) => expect(response.ok()).toBeTruthy());
  const body = {
    notification_type: "delivery_status",
    consignment_id: Number(adminOrder.data.courierConsignmentId),
    invoice: adminOrder.data.courierInvoice,
    status: "cancelled",
    updated_at: new Date().toISOString(),
  };
  const raw = JSON.stringify(body);
  const signature = createHmac("sha256", connection.token).update(raw).digest("hex");
  const webhookResponse = await fetch(`${API}/api/v1/webhooks/steadfast/${connection.publicId}`, {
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
  expect(webhookResponse.ok, await webhookResponse.text()).toBeTruthy();

  await page.context().clearCookies();
  await loginBrowser(page.context(), ADMIN, "bn");
  await page.goto(`${BASE}/admin/courier`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText("সমস্যার সারি").first()).toBeVisible({
    timeout: 30_000,
  });
  await expect
    .poll(
      async () => {
        const response = await admin.get(
          `/api/v1/admin/courier/issues?status=OPEN&type=COURIER_CONFLICT&limit=50`,
        );
        return (await response.json()).data.length;
      },
      { timeout: 150_000, intervals: [1000] },
    )
    .toBeGreaterThan(0);
  await page.goto(`${BASE}/admin/orders/${manualShopOrderId}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.getByText("কুরিয়ার আপডেট").first()).toBeVisible();
  await expect(page.getByText("BN-PATH-1").first()).toBeVisible();

  await page.context().clearCookies();
  await loginBrowser(page.context(), BUYER, "bn");
  for (const status of [404, 500]) {
    await page.unrouteAll();
    await page.route(`**/api/v1/orders/${manualOrder.id}/shop-orders/*/tracking*`, (route) =>
      route.fulfill({ status, body: "{}" }),
    );
    await page.goto(`${BASE}/orders/${manualOrder.id}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByText("ট্র্যাকিং লোড করা যায়নি।").first()).toBeVisible({
      timeout: 30_000,
    });
  }

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(overflow).toBe(false);
  await page.unrouteAll();
  await manualSeller.dispose();
  await connectedSeller.dispose();
  await buyer.dispose();
  await admin.dispose();
  await fake.dispose();
});


