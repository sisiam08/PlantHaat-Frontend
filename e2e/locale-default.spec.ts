import { expect, test, type Page } from "@playwright/test";

import { ADMIN, BASE, BUYER, SELLER, loginBrowser, requireStack } from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);
requireStack();

const BANGLA_TEXT = /[\u0980-\u09FF]/;

async function htmlLang(page: Page) {
  return page.locator("html").getAttribute("lang");
}

async function bodyHasBangla(page: Page) {
  return BANGLA_TEXT.test(await page.locator("body").innerText());
}

async function expectBangla(page: Page) {
  await expect.poll(() => htmlLang(page)).toBe("bn");
  await expect.poll(() => bodyHasBangla(page)).toBe(true);
}

test("a fresh visitor gets English and the toggle persists both languages", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  expect(await htmlLang(page)).toBe("en");
  await expect(
    page.getByRole("heading", { name: /Fill your home with green/i }),
  ).toBeVisible();
  const toggle = page.locator("[data-language-toggle]").first();
  await expect(toggle).toHaveAttribute("aria-label", /switch language to bangla/i);

  await toggle.click();
  await expectBangla(page);
  expect(
    (await page.context().cookies()).find((cookie) => cookie.name === "NEXT_LOCALE")?.value,
  ).toBe("bn");

  await page.reload({ waitUntil: "networkidle" });
  await expectBangla(page);

  await page.locator("[data-language-toggle]").first().click();
  await expect.poll(() => htmlLang(page)).toBe("en");
  await expect(
    page.getByRole("heading", { name: /Fill your home with green/i }),
  ).toBeVisible();
  await page.reload({ waitUntil: "networkidle" });
  expect(await htmlLang(page)).toBe("en");
  expect(
    (await page.context().cookies()).find((cookie) => cookie.name === "NEXT_LOCALE")?.value,
  ).toBe("en");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("fresh direct auth routes also default to English", async ({ page }) => {
  for (const path of ["/register", "/login"]) {
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    expect(await htmlLang(page)).toBe("en");
    expect(await bodyHasBangla(page)).toBe(false);
  }
});

test("direct routes and auth redirects preserve a Bangla preference", async ({ page }) => {
  await page.context().addCookies([
    { name: "NEXT_LOCALE", value: "bn", domain: "localhost", path: "/" },
  ]);

  for (const path of ["/register", "/login"]) {
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    await expectBangla(page);
  }

  for (const path of ["/admin", "/seller/dashboard", "/checkout"]) {
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/login/);
    await expectBangla(page);
  }

  // The seller application is public for guests, so it stays on its own URL
  // behind the inline auth gate and keeps the Bangla preference.
  await page.goto(`${BASE}/seller/apply`, { waitUntil: "networkidle" });
  await expect(page).toHaveURL(/\/seller\/apply$/);
  await expect(page.getByText(/লগ ইন করুন বা অ্যাকাউন্ট খুলুন/).first()).toBeVisible({
    timeout: 30_000,
  });
  await expectBangla(page);
});

test("an authenticated visitor without a preference opens in English", async ({ browser }) => {
  const context = await browser.newContext();
  const login = await context.request.post(`${BASE}/api/v1/auth/login`, {
    data: ADMIN,
    headers: { origin: BASE },
  });
  expect(login.ok(), await login.text()).toBeTruthy();
  const page = await context.newPage();
  await page.goto(`${BASE}/admin`, { waitUntil: "networkidle" });
  expect(await htmlLang(page)).toBe("en");
  await expect(page.locator("[data-language-toggle]").first()).toHaveAttribute(
    "aria-label",
    /switch language to bangla/i,
  );
  await context.close();
});

test("authenticated admin, seller and checkout views keep Bangla", async ({ browser }) => {
  const cases = [
    { account: ADMIN, path: "/admin" },
    { account: SELLER, path: "/seller/dashboard" },
    { account: SELLER, path: "/seller/apply" },
    { account: BUYER, path: "/checkout" },
  ];

  for (const entry of cases) {
    const context = await browser.newContext();
    await context.addCookies([
      { name: "NEXT_LOCALE", value: "bn", domain: "localhost", path: "/" },
    ]);
    await loginBrowser(context, entry.account, "bn");
    const page = await context.newPage();
    await page.goto(`${BASE}${entry.path}`, { waitUntil: "networkidle" });
    await expect(page).not.toHaveURL(/\/login/);
    await expectBangla(page);
    await context.close();
  }
});
