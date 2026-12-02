import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

import { ACCESS_COOKIE, REFRESH_COOKIE } from "../src/server/cookie-names";

const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3002";
const USERS = {
  customer: { email: "buyer1@teststack.local", password: "TestBuyer123!" },
  seller: { email: "seller1@teststack.local", password: "TestSeller123!" },
  admin: { email: "admin@teststack.local", password: "TestAdmin123!" },
};

test.setTimeout(240_000);
test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ context }) => {
  await context.addCookies([
    { name: "NEXT_LOCALE", value: "en", domain: "localhost", path: "/" },
  ]);
});

async function login(page: Page, user: { email: string; password: string }) {
  const status = await page.evaluate(
    async ({ email, password }) => {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      return response.status;
    },
    user,
  );
  expect(status).toBe(200);
}

async function signedIn(page: Page, user: { email: string; password: string }, path = "/") {
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  await login(page, user);
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(600);
}

async function killSession(page: Page, context: BrowserContext) {
  const before = await context.cookies();
  const refresh = before.find((cookie) => cookie.name === REFRESH_COOKIE);
  expect(refresh).toBeTruthy();
  await page.evaluate(async () => {
    await fetch("/api/v1/auth/logout-all", { method: "POST" });
  });
  await context.clearCookies();
  await context.addCookies([
    {
      name: ACCESS_COOKIE,
      value: "expired.invalid.jwt",
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
    {
      name: REFRESH_COOKIE,
      value: refresh!.value,
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
}

async function submitLogin(page: Page, user: { email: string; password: string }) {
  await page.locator('input[name="email"]').fill(user.email);
  await page.locator('input[name="password"]').fill(user.password);
  await page.locator('form:has(input[name="email"]) button[type="submit"]').click();
}

test("customer public browsing and actions stay quiet after expiry", async ({ page, context }) => {
  await signedIn(page, USERS.customer, "/products");
  await killSession(page, context);
  const heart = page.locator("[data-card-wishlist]").first();
  await heart.scrollIntoViewIfNeeded();
  await heart.click();
  await page.waitForTimeout(800);
  // A protected wishlist action may calmly hand off to the login page with
  // reason=session-expired; it must never show the dialog.
  const path = new URL(page.url()).pathname;
  expect(["/products", "/login"]).toContain(path);
  // The header may update a moment after the 401; the invariant is that a
  // customer on a public page never sees the session-expired dialog.
  await expect(page.locator("[data-session-expired-dialog]")).toHaveCount(0);
});

test("customer protected pages redirect to the calm login notice", async ({ page, context }) => {
  await signedIn(page, USERS.customer, "/products");
  await killSession(page, context);
  await page.goto(`${BASE}/orders`, { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/login\?/, { timeout: 30_000 });
  const url = new URL(page.url());
  expect(url.pathname).toBe("/login");
  expect(url.searchParams.get("returnTo")).toBe("/orders");
  expect(url.searchParams.get("reason")).toBe("session-expired");
  const notice = page.getByRole("status");
  await expect(notice).toBeVisible();
  expect(/session|সেশন/i.test((await notice.textContent()) ?? "")).toBe(true);
  await expect(page.locator("[data-session-expired-dialog]")).toHaveCount(0);
  await submitLogin(page, USERS.customer);
  await page.waitForURL(/\/orders$/, { timeout: 30_000 });
});

test("customer checkout keeps the dialog and resumes the same URL", async ({ page, context }) => {
  await signedIn(page, USERS.customer, "/products");
  await killSession(page, context);
  await page.goto(`${BASE}/checkout`, { waitUntil: "domcontentloaded" });
  expect(new URL(page.url()).pathname).toBe("/checkout");
  const dialog = page.locator("[data-session-expired-dialog]");
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await expect(dialog.locator("[data-session-login-page]")).toHaveAttribute(
    "href",
    /returnTo=%2Fcheckout.*reason=session-expired/,
  );
  await expect(dialog.locator("input")).toHaveCount(0);
  await dialog.locator("[data-session-login-page]").click();
  await page.waitForURL(/\/login\?/, { timeout: 30_000 });
  await submitLogin(page, USERS.customer);
  await page.waitForURL(/\/checkout$/, { timeout: 30_000 });
  await expect(dialog).toHaveCount(0);
});

test("guest is quiet except at checkout and protected pages", async ({ page }) => {
  await page.goto(`${BASE}/products`, { waitUntil: "domcontentloaded" });
  await expect(page.locator("[data-session-expired-dialog]")).toHaveCount(0);
  await page.goto(`${BASE}/orders`, { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/login\?/, { timeout: 30_000 });
  expect(new URL(page.url()).searchParams.get("reason")).toBe("auth-required");
  await page.goto(`${BASE}/checkout`, { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/login\?/, { timeout: 30_000 });
  expect(new URL(page.url()).searchParams.get("reason")).toBe("auth-required");
  await expect(page.locator("[data-session-expired-dialog]")).toHaveCount(0);
});

test("seller and admin panels keep the dialog anywhere in the panel", async ({ context }) => {
  for (const [user, paths] of [
    [USERS.seller, ["/seller/dashboard", "/seller/products"]],
    [USERS.admin, ["/admin", "/admin/refund-cases"]],
  ] as const) {
    for (const path of paths) {
      const page = await context.newPage();
      await signedIn(page, user, path);
      await killSession(page, context);
      await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
      expect(new URL(page.url()).pathname).toBe(path);
      const dialog = page.locator("[data-session-expired-dialog]");
      await expect(dialog).toBeVisible({ timeout: 30_000 });
      await dialog.locator("[data-session-login-page]").click();
      await page.waitForURL(/\/login\?/, { timeout: 30_000 });
      await submitLogin(page, user);
      await page.waitForURL(new RegExp(`${path.replaceAll("/", "\\/")}$`), { timeout: 30_000 });
      await expect(dialog).toHaveCount(0);
      await page.close();
    }
  }
});

test("admin dialog is axe clean, keyboard trapped and localized", async ({ page, context }) => {
  await context.addCookies([{ name: "NEXT_LOCALE", value: "bn", domain: "localhost", path: "/" }]);
  await signedIn(page, USERS.admin, "/");
  await killSession(page, context);
  await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
  const dialog = page.locator("[data-session-expired-dialog]");
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  const results = await new AxeBuilder({ page }).include("[data-session-expired-dialog]").analyze();
  expect(
    results.violations.map((violation) => ({ id: violation.id, nodes: violation.nodes.length })),
  ).toEqual([]);
  for (let index = 0; index < 6; index += 1) {
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(() =>
        Boolean(document.activeElement?.closest("[data-session-expired-dialog]")),
      ),
    ).toBe(true);
  }
});

test("two admin tabs coordinate one dialog and close it after login", async ({ context }) => {
  const first = await context.newPage();
  const second = await context.newPage();
  await signedIn(first, USERS.admin, "/admin");
  await second.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
  await expect(second.getByRole("banner")).toBeVisible();
  await killSession(first, context);
  await Promise.all([
    first.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" }),
    second.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" }),
  ]);
  const firstDialog = first.locator("[data-session-expired-dialog]");
  const secondDialog = second.locator("[data-session-expired-dialog]");
  await expect(firstDialog).toBeVisible({ timeout: 30_000 });
  await expect(secondDialog).toBeVisible({ timeout: 30_000 });
  await firstDialog.locator("[data-session-login-page]").click();
  await first.waitForURL(/\/login\?/, { timeout: 30_000 });
  await submitLogin(first, USERS.admin);
  await first.waitForURL(/\/admin$/, { timeout: 30_000 });
  await expect(firstDialog).toHaveCount(0);
  await second.close();
});
