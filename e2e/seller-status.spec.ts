import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { ADMIN, BASE, loginBrowser, requireStack } from "./part4-helpers";
import { createSubmittedSeller, type SellerAccount } from "./seller-fixtures";

test.describe.configure({ mode: "serial" });
test.setTimeout(300_000);
requireStack();

async function openSellerPage(page: Page, account: SellerAccount) {
  await loginBrowser(page.context(), { email: account.email, password: account.password }, "en");
  await page.goto(`${BASE}/seller/products`, { waitUntil: "networkidle" });
  return page.getByTestId("seller-unverified-dialog");
}

async function assertNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

test("pending seller is gated, admin approval unlocks the panel, suspension locks it again", async ({
  browser,
  playwright,
}) => {
  const seller = await createSubmittedSeller(playwright, "pending");

  const sellerContext = await browser.newContext();
  const sellerPage = await sellerContext.newPage();
  const pendingDialog = await openSellerPage(sellerPage, seller.account);
  await expect(pendingDialog).toBeVisible({ timeout: 30_000 });
  await expect(pendingDialog).toContainText(/under review/i);
  await expect(pendingDialog.locator('a[href="/seller/apply"]')).toBeVisible();
  await assertNoAxeViolations(sellerPage);

  await sellerPage.goto(`${BASE}/seller/apply`, { waitUntil: "networkidle" });
  await expect(sellerPage.getByText(/under review/i).first()).toBeVisible({ timeout: 30_000 });
  await expect(sellerPage.locator("#fullName")).toHaveCount(0);

  const adminContext = await browser.newContext();
  await loginBrowser(adminContext, ADMIN, "en");
  const adminPage = await adminContext.newPage();
  await adminPage.goto(`${BASE}/admin/sellers/${seller.profileId}`, { waitUntil: "networkidle" });
  const approve = adminPage.getByRole("button", { name: /^approve$/i });
  await expect(approve).toBeVisible({ timeout: 30_000 });
  await approve.click();
  await expect(adminPage.getByText(/seller updated|approved/i).first()).toBeVisible({
    timeout: 30_000,
  });

  const unlockedContext = await browser.newContext();
  const unlockedPage = await unlockedContext.newPage();
  await loginBrowser(unlockedContext, { email: seller.account.email, password: seller.account.password }, "en");
  await unlockedPage.goto(`${BASE}/seller/products`, { waitUntil: "networkidle" });
  await expect(unlockedPage.getByTestId("seller-unverified-dialog")).toHaveCount(0, {
    timeout: 30_000,
  });
  await expect(unlockedPage.locator('nav a[href="/seller/products"]')).toBeVisible();

  await adminPage.reload({ waitUntil: "networkidle" });
  await adminPage.getByRole("button", { name: /^suspend$/i }).first().click();
  const suspendDialog = adminPage.getByRole("dialog");
  await expect(suspendDialog).toBeVisible();
  await suspendDialog.locator("#suspendReason").fill("Test suspension");
  await suspendDialog.getByRole("button", { name: /^suspend$/i }).click();
  await expect(adminPage.getByText(/seller updated|suspended/i).first()).toBeVisible({
    timeout: 30_000,
  });

  const suspendedContext = await browser.newContext();
  const suspendedPage = await suspendedContext.newPage();
  const suspendedDialog = await openSellerPage(suspendedPage, seller.account);
  await expect(suspendedDialog).toBeVisible({ timeout: 30_000 });
  await expect(suspendedDialog).toContainText(/suspended/i);
  await assertNoAxeViolations(suspendedPage);

  const publicApi = await playwright.request.newContext({ baseURL: BASE });
  const publicShop = await publicApi.get(`/api/v1/shops/${seller.shopSlug}`);
  expect(publicShop.status()).toBe(404);
  await publicApi.dispose();

  const sellerApi = await playwright.request.newContext({
    baseURL: BASE,
    extraHTTPHeaders: { Origin: BASE },
  });
  const blockedProduct = await sellerApi.post("/api/v1/seller/products", {
    data: { name: "Blocked product" },
  });
  expect([401, 403]).toContain(blockedProduct.status());
  await sellerApi.dispose();

  await sellerContext.close();
  await unlockedContext.close();
  await suspendedContext.close();
  await adminContext.close();
});

test("rejected seller sees the reason, keeps submitted data and can resubmit", async ({
  browser,
  playwright,
}) => {
  const seller = await createSubmittedSeller(playwright, "rejected");

  const adminContext = await browser.newContext();
  await loginBrowser(adminContext, ADMIN, "en");
  const adminPage = await adminContext.newPage();
  await adminPage.goto(`${BASE}/admin/sellers/${seller.profileId}`, { waitUntil: "networkidle" });
  await adminPage.getByRole("button", { name: /^reject$/i }).click();
  await adminPage.locator("#rejectReason").fill("NID photo is blurry");
  await adminPage.getByRole("button", { name: /confirm rejection/i }).click();
  await expect(adminPage.getByText(/seller updated/i).first()).toBeVisible({ timeout: 30_000 });
  await adminContext.close();

  const sellerContext = await browser.newContext();
  const sellerPage = await sellerContext.newPage();
  const rejectedDialog = await openSellerPage(sellerPage, seller.account);
  await expect(rejectedDialog).toBeVisible({ timeout: 30_000 });
  await expect(rejectedDialog).toContainText(/needs changes/i);
  await expect(rejectedDialog).toContainText("NID photo is blurry");
  await expect(rejectedDialog.locator('a[href="/seller/apply"]')).toBeVisible();
  await assertNoAxeViolations(sellerPage);

  await sellerPage.goto(`${BASE}/seller/apply?step=personal`, { waitUntil: "networkidle" });
  await expect(sellerPage.getByText(/application rejected/i).first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(sellerPage.locator("#fullName")).toHaveValue(seller.account.name);
  await expect(sellerPage.locator("#personalAddress")).toHaveValue("House 12, Mirpur, Dhaka");

  await sellerPage.goto(`${BASE}/seller/apply?step=documents`, { waitUntil: "networkidle" });
  await expect(
    sellerPage.locator("div.rounded-2xl").filter({ hasText: /NID \(front\)/i }).first(),
  ).toBeVisible({ timeout: 30_000 });
  await expect(
    sellerPage.locator("div.rounded-2xl").filter({ hasText: /NID \(back\)/i }).first(),
  ).toBeVisible();

  await sellerPage.goto(`${BASE}/seller/apply?step=review`, { waitUntil: "networkidle" });
  await sellerPage.getByRole("button", { name: /submit application/i }).click();
  await expect(sellerPage.getByText(/under review/i).first()).toBeVisible({ timeout: 30_000 });

  await sellerContext.close();
});

