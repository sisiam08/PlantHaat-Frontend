import { expect, test } from "@playwright/test";

import { ADMIN, BASE, BUYER, loginBrowser, requireStack } from "./part4-helpers";
import { approveSeller, createSubmittedSeller } from "./seller-fixtures";

test.setTimeout(300_000);
requireStack();

test.describe.configure({ mode: "serial" });

test("root routes authenticated admins and approved sellers to their dashboard while keeping the public homepage reachable", async ({
  browser,
  playwright,
}) => {
  // Guests and customers stay on the public homepage.
  const guestContext = await browser.newContext();
  const guestPage = await guestContext.newPage();
  await guestPage.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await expect(guestPage).toHaveURL(`${BASE}/`);
  await expect(guestPage.locator("main h1").first()).toBeVisible({ timeout: 30_000 });
  await guestContext.close();

  const buyerContext = await browser.newContext();
  await loginBrowser(buyerContext, BUYER, "en");
  const buyerPage = await buyerContext.newPage();
  await buyerPage.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await expect(buyerPage).toHaveURL(`${BASE}/`);
  await expect(buyerPage.locator("main h1").first()).toBeVisible({ timeout: 30_000 });
  await buyerContext.close();

  const adminContext = await browser.newContext();
  await loginBrowser(adminContext, ADMIN, "en");
  const adminPage = await adminContext.newPage();
  await adminPage.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await expect(adminPage).toHaveURL(`${BASE}/admin`, { timeout: 30_000 });
  await expect(adminPage.locator("main h1").first()).toBeVisible({ timeout: 30_000 });

  // Reloading keeps the dashboard routing without flashing the homepage.
  await adminPage.reload({ waitUntil: "domcontentloaded" });
  await expect(adminPage).toHaveURL(`${BASE}/admin`, { timeout: 30_000 });
  await expect(adminPage.locator('a[href="/?stay=1"]:visible').first()).toBeVisible({
    timeout: 30_000,
  });

  // Manual storefront navigation opts out of the role redirect.
  await adminPage.goto(`${BASE}/?stay=1`, { waitUntil: "domcontentloaded" });
  await expect(adminPage).toHaveURL(`${BASE}/?stay=1`);
  await expect(adminPage.locator("main h1").first()).toBeVisible({ timeout: 30_000 });
  await expect(adminPage.locator("[data-admin-shell]")).toHaveCount(0);

  // Logout returns / to the public homepage and protects the dashboard again.
  const logout = await adminContext.request.post(`${BASE}/api/v1/auth/logout`, {
    headers: { origin: BASE },
  });
  expect(logout.ok(), await logout.text()).toBeTruthy();
  await adminPage.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await expect(adminPage).toHaveURL(`${BASE}/`);
  await adminPage.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
  await expect(adminPage).toHaveURL(/\/login\?returnTo=%2Fadmin/, { timeout: 30_000 });
  await adminContext.close();

  // A pending applicant stays on the public homepage, then the same browser
  // session routes by the database-backed approved seller account.
  const applicant = await createSubmittedSeller(playwright, "root");
  const sellerContext = await browser.newContext();
  await loginBrowser(sellerContext, applicant.account, "en");
  const sellerPage = await sellerContext.newPage();
  await sellerPage.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await expect(sellerPage).toHaveURL(`${BASE}/`);
  await expect(sellerPage.locator("main h1").first()).toBeVisible({ timeout: 30_000 });

  await approveSeller(playwright, applicant.profileId);
  await sellerPage.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await expect(sellerPage).toHaveURL(`${BASE}/seller/dashboard`, { timeout: 30_000 });
  await expect(sellerPage.locator("main h1").first()).toBeVisible({ timeout: 30_000 });

  await sellerPage.goto(`${BASE}/?stay=1`, { waitUntil: "domcontentloaded" });
  await expect(sellerPage).toHaveURL(`${BASE}/?stay=1`);
  await expect(sellerPage.locator("main h1").first()).toBeVisible({ timeout: 30_000 });
  await sellerContext.close();
});

test("admin audit logs load by default, narrow on filter and restore on clear; canonical stats match the API", async ({
  browser,
  playwright,
}) => {
  await createSubmittedSeller(playwright, "audit");

  const adminContext = await browser.newContext();
  await loginBrowser(adminContext, ADMIN, "en");
  const adminPage = await adminContext.newPage();

  await adminPage.goto(`${BASE}/admin/audit-logs`, { waitUntil: "domcontentloaded" });
  await expect(adminPage.getByText("seller.application.submit").first()).toBeVisible({
    timeout: 30_000,
  });
  expect(new URL(adminPage.url()).search).toBe("");
  await expect(adminPage.getByRole("button", { name: "Clear filters" })).toBeDisabled();

  await adminPage.getByLabel("Action").fill("seller.application.submit");
  await adminPage.getByRole("button", { name: "Filter", exact: true }).click();
  await expect(adminPage).toHaveURL(/\/admin\/audit-logs\?action=seller\.application\.submit$/);
  await expect(adminPage.getByText("seller.application.submit").first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(adminPage.getByText("seller.approve")).toHaveCount(0);
  await expect(adminPage.getByRole("button", { name: "Clear filters" })).toBeEnabled();

  await adminPage.getByRole("button", { name: "Clear filters" }).click();
  await expect(adminPage).toHaveURL(`${BASE}/admin/audit-logs`);
  await expect(adminPage.getByLabel("Action")).toHaveValue("");
  await expect(adminPage.getByText("seller.application.submit").first()).toBeVisible({
    timeout: 30_000,
  });

  const statsResponse = await adminContext.request.get(`${BASE}/api/v1/admin/users/stats`);
  expect(statsResponse.ok(), await statsResponse.text()).toBeTruthy();
  const stats = (await statsResponse.json()).data as Record<string, number>;

  await adminPage.goto(`${BASE}/admin/users`, { waitUntil: "domcontentloaded" });
  const keys = [
    "allUsers",
    "customers",
    "approvedSellers",
    "admins",
    "pendingApplications",
    "rejectedApplications",
    "suspendedSellers",
  ] as const;
  for (const key of keys) {
    const stat = adminPage.getByTestId(`user-stat-${key}`);
    await expect(stat).toBeVisible({ timeout: 30_000 });
    await expect
      .poll(async () => Number((await stat.innerText()).replace(/[^0-9]/g, "")))
      .toBe(stats[key]);
  }
  await adminContext.close();
});

for (const locale of ["en", "bn"] as const) {
  test(`changed admin views fit ${locale} at 1440/1280/768/390/360 without horizontal overflow`, async ({
    browser,
  }) => {
    const context = await browser.newContext();
    await loginBrowser(context, ADMIN, locale);
    const page = await context.newPage();

    for (const [width, height] of [
      [1440, 900],
      [1280, 800],
      [768, 1024],
      [390, 844],
      [360, 800],
    ] as const) {
      await page.setViewportSize({ width, height });

      await page.goto(`${BASE}/admin/users`, { waitUntil: "domcontentloaded" });
      await expect(page.getByTestId("user-stat-allUsers")).toBeVisible({ timeout: 30_000 });
      const usersOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(usersOverflow, `/admin/users overflow at ${width} (${locale})`).toBeLessThanOrEqual(1);

      await page.goto(`${BASE}/admin/audit-logs`, { waitUntil: "domcontentloaded" });
      await expect(page.locator("#auditAction")).toBeVisible({ timeout: 30_000 });
      await expect(page.locator("main").getByText(/seller\./).first()).toBeVisible({
        timeout: 30_000,
      });
      const auditOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(auditOverflow, `/admin/audit-logs overflow at ${width} (${locale})`).toBeLessThanOrEqual(
        1,
      );
    }
    await context.close();
  });
}
