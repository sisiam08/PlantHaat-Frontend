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

test("pending seller is gated from the panel, approval unlocks it and suspension locks it again", async ({
  browser,
  playwright,
}) => {
  const seller = await createSubmittedSeller(playwright, "pending");

  const sellerContext = await browser.newContext();
  const sellerPage = await sellerContext.newPage();
  await loginBrowser(sellerContext, seller.account, "en");

  // A pending applicant is still a CUSTOMER: the panel redirects away instead
  // of mounting approved-only pages or the legacy draft dialog.
  await sellerPage.goto(`${BASE}/seller/products`, { waitUntil: "networkidle" });
  await expect(sellerPage).not.toHaveURL(/\/seller\/products/);
  await expect(sellerPage.getByTestId("seller-unverified-dialog")).toHaveCount(0);

  await sellerPage.goto(`${BASE}/seller/apply`, { waitUntil: "networkidle" });
  await expect(sellerPage.getByText(/under review/i).first()).toBeVisible({ timeout: 30_000 });
  await expect(sellerPage.locator("#personalFullName")).toHaveCount(0);
  await assertNoAxeViolations(sellerPage);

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

  // The same browser session must reach the seller panel after approval
  // without logging in again.
  await sellerPage.goto(`${BASE}/seller/products`, { waitUntil: "networkidle" });
  await expect(sellerPage).toHaveURL(/\/seller\/products/);
  await expect(sellerPage.getByTestId("seller-unverified-dialog")).toHaveCount(0, {
    timeout: 30_000,
  });
  await expect(sellerPage.locator('nav a[href="/seller/products"]')).toBeVisible();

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

  await suspendedPage.goto(`${BASE}/seller/apply`, { waitUntil: "networkidle" });
  await expect(suspendedPage.getByText(/^Suspended$/).first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(suspendedPage.locator("#personalFullName")).toHaveCount(0);

  const publicApi = await playwright.request.newContext({ baseURL: BASE });
  const publicShop = await publicApi.get(`/api/v1/shops/${seller.shopSlug}`);
  expect(publicShop.status()).toBe(404);
  const suspendedRetry = await publicApi.post("/api/v1/auth/login", {
    data: { email: seller.account.email, password: seller.account.password },
    headers: { Origin: BASE },
  });
  expect(suspendedRetry.ok(), await suspendedRetry.text()).toBeTruthy();
  const blockedPayout = await publicApi.post("/api/v1/seller/payout-accounts", {
    headers: { Origin: BASE },
    data: {
      method: "BKASH",
      accountName: "Suspended Seller",
      accountNumber: "01712345678",
    },
  });
  expect([403, 409]).toContain(blockedPayout.status());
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
  await suspendedContext.close();
  await adminContext.close();
});

test("rejected seller sees the reason and prefilled data, stays out of the panel and can resubmit", async ({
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
  await loginBrowser(sellerContext, seller.account, "en");

  // Rejection keeps the applicant a customer: the seller panel stays closed.
  await sellerPage.goto(`${BASE}/seller/products`, { waitUntil: "networkidle" });
  await expect(sellerPage).not.toHaveURL(/\/seller\/products/);
  await expect(sellerPage.getByTestId("seller-unverified-dialog")).toHaveCount(0);

  await sellerPage.goto(`${BASE}/seller/apply`, { waitUntil: "networkidle" });
  await expect(sellerPage.getByText(/application rejected/i).first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(sellerPage.getByText(/NID photo is blurry/i).first()).toBeVisible();
  await expect(sellerPage.locator("#personalFullName")).toHaveValue(seller.account.name);
  await expect(sellerPage.locator("#personalAddress")).toHaveValue("House 12, Mirpur, Dhaka");

  await sellerPage.getByRole("button", { name: /^Next$/i }).click();
  await expect(sellerPage.locator("#shopName")).toHaveValue(seller.shopName, { timeout: 30_000 });
  await sellerPage.getByRole("button", { name: /^Next$/i }).click();

  await expect(
    sellerPage.locator('[data-doc-type="NID_FRONT"]').first(),
  ).toBeVisible({ timeout: 30_000 });
  await expect(sellerPage.locator('[data-doc-type="NID_BACK"]').first()).toBeVisible();
  await sellerPage.getByRole("button", { name: /^Next$/i }).click();

  await expect(sellerPage.locator("#payoutMethod")).toBeVisible({ timeout: 30_000 });
  await sellerPage.getByRole("button", { name: /^Skip for now$/i }).click();
  await sellerPage.getByRole("button", { name: /^Submit application$/i }).click();
  await expect(sellerPage.getByText(/under review/i).first()).toBeVisible({ timeout: 30_000 });

  // Resubmission reused the same profile and shop.
  await sellerPage.goto(`${BASE}/seller/apply`, { waitUntil: "networkidle" });
  await expect(sellerPage.getByText(/under review/i).first()).toBeVisible({ timeout: 30_000 });
  await expect(sellerPage.locator("#personalFullName")).toHaveCount(0);

  await sellerContext.close();
});
