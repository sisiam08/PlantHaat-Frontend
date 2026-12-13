import { expect, test } from "@playwright/test";

import { BASE, requireStack } from "./part4-helpers";

test.setTimeout(180_000);
requireStack();

test("unverified customer registers, logs in, browses and uses the cart without verification", async ({
  page,
  context,
}) => {
  await context.addCookies([
    { name: "NEXT_LOCALE", value: "en", domain: "localhost", path: "/" },
  ]);
  const suffix = `${Date.now()}`;
  const email = `ui_unverified_${suffix}@teststack.local`;
  const password = "Str0ngPass1!";

  await page.goto(`${BASE}/register`, { waitUntil: "networkidle" });
  await page.locator("#name").fill("UI Unverified Customer");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("#confirmPassword").fill(password);
  await page.locator('form button[type="submit"]').click();

  await expect(page).toHaveURL(`${BASE}/`, { timeout: 30_000 });
  await expect(page.locator('header a[href="/cart"]')).toBeVisible();

  await page.goto(`${BASE}/cart`, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Cart", level: 1 })).toBeVisible();
  await page.goto(`${BASE}/account`, { waitUntil: "networkidle" });
  await expect(page.locator("main").first()).toBeVisible();

  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  const logout = await context.request.post(`${BASE}/api/v1/auth/logout`, {
    headers: { origin: BASE },
  });
  expect(logout.ok()).toBeTruthy();

  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(`${BASE}/`, { timeout: 30_000 });
  await expect(page.locator('header a[href="/cart"]')).toBeVisible();
});
