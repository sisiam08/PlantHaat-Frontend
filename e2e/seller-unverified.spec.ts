import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { BASE, loginBrowser, requireStack } from "./part4-helpers";
import { registerCustomer } from "./seller-fixtures";

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);
requireStack();

test("an unverified customer cannot enter the seller panel and sees the email gate on the application", async ({
  page,
  playwright,
}) => {
  const account = await registerCustomer(playwright, {
    prefix: "unverified",
    name: "Unverified Customer",
    verify: false,
  });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  const login = await page.evaluate(async (creds) => {
    const response = await fetch("/api/v1/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(creds),
    });
    return { status: response.status, body: await response.text() };
  }, { email: account.email, password: account.password });
  expect(login.status, login.body).toBe(200);

  const approvedCalls: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (
      url.includes("/api/v1/seller/products") ||
      url.includes("/api/v1/seller/orders") ||
      url.includes("/api/v1/seller/dashboard")
    ) {
      approvedCalls.push(url);
    }
  });

  // A customer account is not a seller yet: the seller panel redirects away
  // instead of mounting approved-only pages or the legacy draft dialog.
  await page.goto(`${BASE}/seller/products`, { waitUntil: "networkidle" });
  await expect(page).not.toHaveURL(/\/seller\/products/);
  await expect(page.getByTestId("seller-unverified-dialog")).toHaveCount(0);

  // The unified application page renders the email verification gate.
  await page.goto(`${BASE}/seller/apply`, { waitUntil: "networkidle" });
  await expect(page).toHaveURL(/\/seller\/apply$/);
  await expect(page.getByText(/verify your email to continue/i).first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.locator("#personalFullName")).toHaveCount(0);

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  expect(approvedCalls, approvedCalls.join("\n")).toEqual([]);
});

test("an approved seller sees the real seller products page", async ({ page }) => {
  await loginBrowser(page.context(), { email: "seller1@teststack.local", password: "TestSeller123!" });
  await page.goto(`${BASE}/seller/products`, { waitUntil: "networkidle" });
  await expect(page.getByTestId("seller-unverified-dialog")).toHaveCount(0);
  await expect(page.locator('nav a[href="/seller/products"]')).toBeVisible();
});
