import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { BASE, API, loginBrowser, requireStack } from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);
requireStack();

async function registerDraftSeller(playwright: {
  request: {
    newContext: (options?: {
      baseURL?: string;
      extraHTTPHeaders?: Record<string, string>;
    }) => Promise<import("@playwright/test").APIRequestContext>;
  };
}) {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const account = {
    email: `draft_${suffix}@teststack.local`,
    password: "Str0ngPass1!",
    name: `Draft Seller ${suffix}`,
    contactPhone: "01712345678",
  };
  const api = await playwright.request.newContext({
    baseURL: API,
    extraHTTPHeaders: { Origin: BASE },
  });
  const response = await api.post("/api/v1/auth/register/seller", { data: account });
  expect(response.ok(), await response.text()).toBeTruthy();
  await api.dispose();
  return account;
}

test("an unverified seller sees the blurred panel, cannot dismiss the status dialog and makes no approved-only calls", async ({
  page,
  playwright,
}) => {
  const account = await registerDraftSeller(playwright);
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

  await page.goto(`${BASE}/seller/products`, { waitUntil: "networkidle" });
  const dialog = page.getByTestId("seller-unverified-dialog");
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await expect(page).toHaveURL(/\/seller\/products$/);
  await expect(dialog.locator('a[href="/seller/apply"]')).toBeVisible();
  await expect(page.locator('nav a[href="/seller/products"]')).toHaveCount(0);
  await expect(page.locator('nav a[href="/seller/apply"]')).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  await expect
    .poll(() =>
      page.evaluate(() =>
        Boolean(document.activeElement?.closest('[data-testid="seller-unverified-dialog"]')),
      ),
    )
    .toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();

  expect(approvedCalls, approvedCalls.join("\n")).toEqual([]);

  await dialog.locator('a[href="/"]').click();
  await expect(page).toHaveURL(/\/$/);
});

test("an approved seller sees the real seller products page", async ({ page, playwright }) => {
  await loginBrowser(page.context(), { email: "seller1@teststack.local", password: "TestSeller123!" });
  await page.goto(`${BASE}/seller/products`, { waitUntil: "networkidle" });
  await expect(page.getByTestId("seller-unverified-dialog")).toHaveCount(0);
  await expect(page.locator('nav a[href="/seller/products"]')).toBeVisible();
});
