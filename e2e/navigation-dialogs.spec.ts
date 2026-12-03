import { expect, test } from "@playwright/test";

import {
  ADMIN,
  BASE,
  BUYER,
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

test("admin category dialog adds one URL entry and Back closes it", async ({ page, playwright }) => {
  await loginApi(playwright, ADMIN);
  await loginBrowser(page.context(), ADMIN);
  await page.goto(`${BASE}/admin/categories`, { waitUntil: "networkidle" });
  await page.getByTestId("category-add").click();
  await expect(page).toHaveURL(/category=new/);
  const dialog = page.getByTestId("category-dialog");
  await expect(dialog).toBeVisible();
  await page.goBack({ waitUntil: "domcontentloaded" });
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/admin\/categories$/);
  await page.goForward({ waitUntil: "domcontentloaded" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: /cancel/i }).click();
  await expect(page).toHaveURL(/\/admin\/categories$/);
  await expect(dialog).toBeHidden();
});

test("seller product dialog survives reload and old links redirect into it", async ({
  page,
  playwright,
}) => {
  await loginApi(playwright, SELLER);
  await loginBrowser(page.context(), SELLER);
  await page.goto(`${BASE}/seller/products`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /add product/i }).click();
  await expect(page).toHaveURL(/product=new/);
  const dialog = page.getByTestId("product-dialog");
  await expect(dialog).toBeVisible();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(dialog).toBeVisible();
  await page.goBack({ waitUntil: "domcontentloaded" });
  await expect(dialog).toBeHidden();
  await page.goto(`${BASE}/seller/products/new`, { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/product=new/);
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: /cancel/i }).first().click();
  await expect(page).toHaveURL(/\/seller\/products$/);
});

test("list filter changes use replace so Back leaves the list", async ({ page, playwright }) => {
  await loginApi(playwright, ADMIN);
  await loginBrowser(page.context(), ADMIN);
  await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
  await page.goto(`${BASE}/admin/orders`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /shipped/i }).first().click();
  await expect(page).toHaveURL(/status=SHIPPED/);
  await page.goBack({ waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/admin(\?|$)/);
});

test("customer order tabs use replace so Back leaves the list", async ({ page }) => {
  await loginBrowser(page.context(), { email: "buyer1@teststack.local", password: "TestBuyer123!" });
  await page.goto(`${BASE}/products`, { waitUntil: "domcontentloaded" });
  await page.goto(`${BASE}/orders`, { waitUntil: "domcontentloaded" });
  const tab = page.getByRole("tab", { name: /all orders/i }).first();
  await expect(tab).toBeVisible();
  await tab.click();
  await page.waitForTimeout(300);
  await page.goBack({ waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/products/);
});

test("seller wallet tabs use replace so Back leaves the wallet", async ({ page, playwright }) => {
  await loginApi(playwright, SELLER);
  await loginBrowser(page.context(), SELLER);
  await page.goto(`${BASE}/seller/products`, { waitUntil: "domcontentloaded" });
  await page.goto(`${BASE}/seller/earnings`, { waitUntil: "domcontentloaded" });
  await page.getByRole("tab", { name: /transactions/i }).first().click();
  await expect(page).toHaveURL(/wallet=transactions/);
  await page.goBack({ waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/seller\/products(\?|$)/);
});

test("admin add dialogs survive reload, close on Back and clear the URL", async ({
  page,
  playwright,
}) => {
  await loginApi(playwright, ADMIN);
  await loginBrowser(page.context(), ADMIN);

  await page.goto(`${BASE}/admin/announcements`, { waitUntil: "domcontentloaded" });
  await page.getByTestId("announcement-add").click();
  await expect(page).toHaveURL(/announcement=new/);
  await expect(page.locator("#announcementTitle")).toBeVisible();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("#announcementTitle")).toBeVisible();
  await page.goBack({ waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/admin\/announcements$/);

  await page.goto(`${BASE}/admin/banners`, { waitUntil: "domcontentloaded" });
  await page.getByTestId("banner-add").click();
  await expect(page).toHaveURL(/banner=new/);
  await page.getByRole("button", { name: /cancel/i }).click();
  await expect(page).toHaveURL(/\/admin\/banners$/);

  await page.goto(`${BASE}/admin/calendar`, { waitUntil: "domcontentloaded" });
  await page.getByTestId("calendar-add").click();
  await expect(page).toHaveURL(/holiday=new/);
  await page.getByRole("button", { name: /cancel/i }).click();
  await expect(page).toHaveURL(/\/admin\/calendar$/);
});

test("commission edit dialog is URL-backed, reloads and closes on Back", async ({
  page,
  playwright,
}) => {
  const api = await loginApi(playwright, ADMIN);
  await loginBrowser(page.context(), ADMIN);
  const created = await api.post("/api/v1/admin/commission-rules", {
    data: { scope: "GLOBAL", ratePercent: 9.87 },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const rule = (await created.json()).data as { id: string; ratePercent: string };

  await page.goto(`${BASE}/admin/commission-rules`, { waitUntil: "domcontentloaded" });
  const row = page.locator(`[data-rule-id="${rule.id}"]`);
  await expect(row).toBeVisible({ timeout: 30_000 });
  await row.getByTestId("commission-edit").click();
  await expect(page).toHaveURL(new RegExp(`commissionRule=${rule.id}`));
  const dialog = page.getByTestId("commission-dialog");
  await expect(dialog).toBeVisible();
  await expect(page.locator("#editRatePercent")).toHaveValue(String(rule.ratePercent));

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(dialog).toBeVisible();
  await page.goBack({ waitUntil: "domcontentloaded" });
  await expect(dialog).toBeHidden();
  await expect(page).not.toHaveURL(/commissionRule=/);

  await api.delete(`/api/v1/admin/commission-rules/${rule.id}`);
  await api.dispose();
});

test("courier claim notes dialog is URL-backed and reopens on reload", async ({
  page,
  playwright,
}) => {
  const api = await loginApi(playwright, ADMIN);
  const buyer = await loginApi(playwright, BUYER);
  const order = await placeOrder(buyer, "COD", SHOP);
  const created = await api.post("/api/v1/admin/courier/claims", {
    data: {
      shopOrderId: order.shopOrders[0].id,
      type: "OTHER",
      claimedAmount: "10",
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const claim = (await created.json()).data as { id: string };

  await loginBrowser(page.context(), ADMIN);
  await page.goto(`${BASE}/admin/courier?courierClaim=${claim.id}`, {
    waitUntil: "domcontentloaded",
  });
  const dialog = page.getByTestId("courier-claim-dialog");
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#claimSellerNote")).toBeVisible();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await dialog.getByRole("button", { name: /cancel/i }).click();
  await expect(dialog).toBeHidden();
  await expect(page).not.toHaveURL(/courierClaim=/);

  await api.dispose();
  await buyer.dispose();
});

test("login returnTo lands on the page and Back does not trap the form", async ({ page }) => {
  await page.goto(`${BASE}/products`, { waitUntil: "domcontentloaded" });
  await page.goto(`${BASE}/wishlist`, { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/login\?/, { timeout: 30_000 });
  await page.waitForLoadState("networkidle");
  await page.locator('input[name="email"]').fill(BUYER.email);
  await page.locator('input[name="password"]').fill(BUYER.password);
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL(/\/wishlist/, { timeout: 30_000 });
  await page.goBack({ waitUntil: "domcontentloaded" });
  await expect(page).not.toHaveURL(/\/login/);
  await expect(page.locator('input[name="password"]')).toHaveCount(0);
});

