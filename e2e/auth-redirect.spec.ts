import { expect, test } from "@playwright/test";

import { ADMIN, BASE, BUYER, SELLER, loginBrowser, requireStack } from "./part4-helpers";

test.setTimeout(120_000);
requireStack();

async function loginViaFetch(
  page: import("@playwright/test").Page,
  account: { email: string; password: string },
) {
  const status = await page.evaluate(async (creds) => {
    const response = await fetch("/api/v1/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(creds),
    });
    return response.status;
  }, account);
  expect(status).toBe(200);
}

for (const locale of ["en", "bn"] as const) {
  test(`logged-in ${locale} customers cannot open login or register`, async ({
    page,
    context,
  }) => {
    await context.addCookies([{ name: "NEXT_LOCALE", value: locale, domain: "localhost", path: "/" }]);
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await loginViaFetch(page, BUYER);

    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/$|\/products|\/orders/);
    await expect(page.locator('input[name="password"]')).toHaveCount(0);

    await page.goto(`${BASE}/register`, { waitUntil: "domcontentloaded" });
    await expect(page.locator('input[name="password"]')).toHaveCount(0);

    await page.goto(`${BASE}/login?next=/orders`, { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/orders$/);

    await page.goto(`${BASE}/login?next=https://evil.example/steal`, {
      waitUntil: "domcontentloaded",
    });
    await expect(page).toHaveURL(/\/$|\/products|\/orders/);
  });
}

test("seller is redirected to the seller panel and cannot returnTo customer pages", async ({
  page,
}) => {
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await loginViaFetch(page, SELLER);
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/seller\/dashboard$/, { timeout: 30_000 });

  await page.goto(`${BASE}/login?next=/checkout`, { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/seller\/dashboard$/, { timeout: 30_000 });

  await page.goto(`${BASE}/login?next=/seller/products`, { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/seller\/products$/, { timeout: 30_000 });
});

test("admin is redirected to the admin panel and cannot returnTo store pages", async ({
  page,
}) => {
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await loginViaFetch(page, ADMIN);
  await page.goto(`${BASE}/register`, { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/admin$/, { timeout: 30_000 });

  await page.goto(`${BASE}/login?next=/wishlist`, { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/admin$/, { timeout: 30_000 });

  await page.goto(`${BASE}/login?next=/admin/orders`, { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/admin\/orders$/, { timeout: 30_000 });
});

test("stale cookies render login and are cleared", async ({ page, context }) => {
  await context.addCookies([
    { name: "ph_web_at", value: "stale-invalid-token", domain: "localhost", path: "/" },
    { name: "ph_web_rt", value: "stale-invalid-refresh", domain: "localhost", path: "/" },
    { name: "ph_rt", value: "stale-api-duplicate", domain: "localhost", path: "/api/v1/auth" },
  ]);
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await expect(page.locator('input[name="email"]')).toBeVisible({ timeout: 30_000 });
  const cookies = await context.cookies();
  for (const name of ["ph_web_at", "ph_web_rt", "ph_at", "ph_rt"]) {
    expect(cookies.find((cookie) => cookie.name === name), name).toBeUndefined();
  }
});

test("Back after login does not show the form", async ({ page }) => {
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await loginViaFetch(page, BUYER);
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.goBack({ waitUntil: "domcontentloaded" });
  await expect(page).not.toHaveURL(/\/login/);
  await expect(page.locator('input[name="password"]')).toHaveCount(0);
});
