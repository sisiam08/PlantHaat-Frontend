import { expect, test, type APIRequestContext } from "@playwright/test";

import {
  ADMIN,
  BASE,
  BUYER,
  SELLER,
  SHOP,
  clearPendingWithdrawals,
  deliver,
  ensurePayoutProfile,
  loginApi,
  loginBrowser,
  payAdvance,
  placeOrder,
  requireStack,
  setPublicReturnWindow,
} from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(300_000);
requireStack();

async function reauthSetting(admin: APIRequestContext, key: string, value: unknown) {
  const token = await admin.post("/api/v1/admin/settings/reauth", {
    data: { keys: [key], password: ADMIN.password },
  });
  expect(token.ok()).toBeTruthy();
  const response = await admin.patch("/api/v1/admin/settings", {
    headers: { "x-settings-reauth": (await token.json()).data.token },
    data: { values: { [key]: value } },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
}

async function clearDues(admin: APIRequestContext, sellerProfileId: string, amount: number) {
  await admin.post(`/api/v1/admin/sellers/${sellerProfileId}/dues-payments`, {
    data: { amount, reference: `PW3-${Date.now()}` },
  });
}

test("dues banner, withdrawal deadline and admin grace controls", async ({
  page,
  playwright,
}, testInfo) => {
  if (testInfo.project.name === "mobile-chromium") {
    await page.setViewportSize({ width: 360, height: 800 });
  }
  const buyerApi = await loginApi(playwright, BUYER);
  const sellerApi = await loginApi(playwright, SELLER);
  const adminApi = await loginApi(playwright, ADMIN);
  await setPublicReturnWindow(adminApi, 2);
  await reauthSetting(adminApi, "payout.cooldownHours", 0);
  await reauthSetting(adminApi, "payout.maxPendingRequests", 3);
  await reauthSetting(adminApi, "wallet.codDuesLimit", 1000);
  await reauthSetting(adminApi, "wallet.codCommissionDeduct", false);
  await clearPendingWithdrawals(adminApi);
  await ensurePayoutProfile(sellerApi);

  const shopInfo = await (await sellerApi.get("/api/v1/seller/shop")).json();
  const shopId = shopInfo.data.id as string;
  const adminShops = await (await adminApi.get("/api/v1/admin/shops?limit=50")).json();
  const resolvedSellerId = (
    adminShops.data as { name: string; sellerProfile: { id: string } }[]
  ).find((row) => row.name === SHOP)?.sellerProfile.id;

  // Re-sync the cached visibility flag with the current (low) dues before the test.
  await adminApi.post(`/api/v1/admin/shops/${shopId}/dues-grace`, {
    data: { days: 1, reason: "Prompt 3 UI pre-test sync" },
  });
  await adminApi.delete(`/api/v1/admin/shops/${shopId}/dues-grace`);

  const advance = await placeOrder(buyerApi, "ADVANCE", SHOP);
  await payAdvance(buyerApi, adminApi, advance);
  await deliver(sellerApi, advance.shopOrders[0].id);
  await buyerApi.post(`/api/v1/orders/shop-orders/${advance.shopOrders[0].id}/confirm-receipt`, {});

  const context = await page.context().browser()!.newContext();
  await loginBrowser(context, SELLER);
  const seller = await context.newPage();
  await seller.goto(`${BASE}/seller/earnings`, { waitUntil: "domcontentloaded" });

  await seller.getByRole("button", { name: "Withdraw" }).first().click();
  await expect(seller.getByText(/Expected by/i).first()).toBeVisible();
  await seller.getByRole("button", { name: "Cancel" }).click();

  const wallet = await (await sellerApi.get("/api/v1/seller/wallet")).json();
  const amount = Math.max(500, Number(wallet.data.balances.available));
  const request = await sellerApi.post("/api/v1/seller/wallet/withdrawals", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    data: { amount: Math.min(amount, Number(wallet.data.balances.available)) },
  });
  expect(request.status()).toBe(201);

  await seller.reload({ waitUntil: "domcontentloaded" });
  await expect(seller.getByText(/Pay by/i).first()).toBeVisible();

  await reauthSetting(adminApi, "wallet.codDuesLimit", 50);
  const cod = await placeOrder(buyerApi, "COD", SHOP);
  await deliver(sellerApi, cod.shopOrders[0].id);
  const duesWallet = await (await sellerApi.get("/api/v1/seller/wallet")).json();
  const codDues = Number(duesWallet.data.balances.codDues);
  expect(codDues).toBeGreaterThan(50);

  await seller.reload({ waitUntil: "domcontentloaded" });
  await expect(seller.getByText(/hidden from buyers/i)).toBeVisible({ timeout: 30_000 });

  await loginBrowser(context, ADMIN);
  const admin = await context.newPage();
  await admin.goto(`${BASE}/admin/withdrawals`, { waitUntil: "domcontentloaded" });
  await expect(admin.getByRole("button", { name: "Due soonest" })).toBeVisible();
  await expect(admin.getByRole("button", { name: "Overdue" })).toBeVisible();
  await expect(admin.getByText(/Pay by/i).first()).toBeVisible();
  await admin.getByRole("button", { name: "Due soonest" }).click();
  await expect(admin.getByText(/Pay by/i).first()).toBeVisible();

  await admin.goto(`${BASE}/admin/shops`, { waitUntil: "domcontentloaded" });
  const card = admin.locator("div.rounded-2xl").filter({ hasText: SHOP }).first();
  await expect(card.getByText("Hidden for COD dues")).toBeVisible({ timeout: 30_000 });
  await card.getByRole("button", { name: "Dues grace" }).click();
  await admin.getByLabel("Days (1-30)").fill("2");
  await admin.getByLabel("Reason").fill("Bank payment confirmed by admin");
  await admin.getByRole("button", { name: "Save grace" }).click();
  await expect(card.getByText(/Grace until/i)).toBeVisible({ timeout: 30_000 });
  await card.getByRole("button", { name: "Clear grace" }).click();
  await expect(card.getByText("Hidden for COD dues")).toBeVisible({ timeout: 30_000 });

  if (resolvedSellerId) {
    await clearDues(adminApi, resolvedSellerId, codDues);
  }
  await adminApi.post(`/api/v1/admin/shops/${shopId}/dues-grace`, {
    data: { days: 1, reason: "Cleanup after Prompt 3 UI test" },
  });
  await adminApi.delete(`/api/v1/admin/shops/${shopId}/dues-grace`);

  await expect(seller.locator("body")).toBeVisible();
  await context.close();
  await buyerApi.dispose();
  await sellerApi.dispose();
  await adminApi.dispose();
});

