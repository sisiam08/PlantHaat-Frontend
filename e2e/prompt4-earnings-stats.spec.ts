
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext } from "@playwright/test";

import {
  ADMIN,
  BUYER,
  BASE,
  SELLER,
  SHOP,
  loginApi,
  loginBrowser,
  placeOrder,
  requireStack,
} from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(300_000);
requireStack();

async function connect(seller: APIRequestContext) {
  await seller.delete("/api/v1/seller/courier/connection");
  const response = await seller.put("/api/v1/seller/courier/connection", {
    data: { apiKey: "good-key", secretKey: "good-secret" },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const shop = await (await seller.get("/api/v1/seller/shop")).json();
  const thanas = await (
    await seller.get(`/api/v1/locations/thanas?districtId=${shop.data.pickupDistrictId ?? 1}`)
  ).json();
  const mirpur = (thanas.data as { id: string; name: string }[]).find(
    (row) => row.name === "Mirpur",
  );
  expect(mirpur).toBeTruthy();
  await seller
    .put("/api/v1/seller/courier/pickup", {
      data: {
        pickupAddressId: `addr-prompt4-${Date.now()}`,
        pickupContactNumber: "+8801712345678",
        pickupAddressText: "Prompt 4 browser pickup",
        pickupThanaId: mirpur!.id,
      },
    })
    .then((result) => expect(result.ok()).toBeTruthy());
}

async function deliverOrder(seller: APIRequestContext, buyer: APIRequestContext) {
  const order = await placeOrder(buyer, "COD", SHOP);
  const shopOrderId = order.shopOrders[0].id;
  for (const status of ["CONFIRMED", "PACKED", "SHIPPED", "DELIVERED"]) {
    const response = await seller.post(`/api/v1/seller/orders/${shopOrderId}/status`, {
      data: { status },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
  }
  return order;
}

test("earnings report, stats card and disconnect count", async ({ page, playwright }, testInfo) => {
  if (testInfo.project.name === "mobile-chromium") {
    await page.setViewportSize({ width: 360, height: 800 });
  }
  const seller = await loginApi(playwright, SELLER);
  const buyer = await loginApi(playwright, BUYER);
  const admin = await loginApi(playwright, ADMIN);
  await seller.delete("/api/v1/seller/courier/connection");
  const deliveredOrder = await deliverOrder(seller, buyer);

  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await loginBrowser(page.context(), SELLER);
  await page.goto(`${BASE}/seller/earnings-report`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Earnings report" })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByRole("heading", { name: "Per-order breakdown" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Export CSV" }).first()).toBeEnabled();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).first().click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^earnings-.*\.csv$/);
  const stream = await download.createReadStream();
  let csv = "";
  for await (const chunk of stream) csv += chunk.toString();
  expect(csv).toContain("grossProductSales");
  expect(csv).toContain(deliveredOrder.orderNumber);

  await connect(seller);
  let statsReady = false;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const response = await seller.get("/api/v1/seller/courier/stats");
    statsReady = Boolean((await response.json()).data.available);
    if (statsReady) break;
    await page.waitForTimeout(100);
  }
  expect(statsReady).toBe(true);
  await page.goto(`${BASE}/seller/courier`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText("Steadfast parcel stats").first()).toBeVisible();
  await expect(page.getByText("83%").first()).toBeVisible();
  const adminConnections = await admin.get("/api/v1/admin/courier/connections");
  const adminBody = await adminConnections.json();
  const connection = (adminBody.data as { shopName: string; stats: { stats: { successRate: number } | null } }[]).find(
    (row) => row.shopName === SHOP,
  );
  expect(connection?.stats.stats?.successRate).toBe(83);

  const booked = await placeOrder(buyer, "COD", SHOP);
  const shopOrderId = booked.shopOrders[0].id;
  for (const status of ["CONFIRMED", "PACKED", "SHIPPED"]) {
    await seller
      .post(`/api/v1/seller/orders/${shopOrderId}/status`, { data: { status } })
      .then((response) => expect(response.ok(), status).toBeTruthy());
  }
  await page.goto(`${BASE}/seller/courier`, { waitUntil: "domcontentloaded" });
  let dialogMessage = "";
  page.once("dialog", async (dialog) => {
    dialogMessage = dialog.message();
    await dialog.dismiss();
  });
  await page.getByRole("button", { name: "Disconnect" }).click();
  await page.waitForTimeout(500);
  expect(dialogMessage).toMatch(/[1-9]\d* booked parcel/);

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








