import { expect, test } from "@playwright/test";

import { BASE } from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(90_000);

const POPOVER = '[data-radix-popper-content-wrapper]';

async function focusRing(page: import("@playwright/test").Page) {
  return page
    .getByTestId("password-policy-info")
    .first()
    .evaluate((element) => ({
      focusVisible: element.matches(":focus-visible"),
      boxShadow: getComputedStyle(element).boxShadow,
    }));
}

async function openRegister(page: import("@playwright/test").Page, locale: "en" | "bn") {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.context().addCookies([
    { name: "NEXT_LOCALE", value: locale, domain: "localhost", path: "/" },
  ]);
  await page.goto(`${BASE}/register`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => {
    const form = document.querySelector("form");
    return form !== null && !form.hasAttribute("inert");
  });
}

test("desktop password hint opens on hover and keyboard focus, closes on leave, blur and Escape", async ({
  page,
}) => {
  await openRegister(page, "en");
  const trigger = page.getByTestId("password-policy-info").first();
  await expect(trigger).toBeVisible();

  await trigger.hover();
  await expect(page.locator(POPOVER).first()).toBeVisible();
  await page.waitForTimeout(500);

  await page.mouse.move(200, 200);
  await page.waitForTimeout(100);
  await page.mouse.move(10, 10, { steps: 4 });
  await expect(page.locator(POPOVER).first()).toBeHidden();
  const afterLeave = await focusRing(page);
  expect(afterLeave.focusVisible).toBe(false);
  expect(afterLeave.boxShadow).not.toContain("0px 0px 0px 2px");

  await page.locator('input[autocomplete="email"]').focus();
  await trigger.focus();
  await expect(page.locator(POPOVER).first()).toBeVisible();
  const keyboardFocus = await focusRing(page);
  expect(keyboardFocus.focusVisible).toBe(true);
  expect(keyboardFocus.boxShadow).toContain("0px 0px 0px 2px");
  await page.keyboard.press("Escape");
  await expect(page.locator(POPOVER).first()).toBeHidden();

  await page.locator('input[autocomplete="email"]').focus();
  await trigger.focus();
  await expect(page.locator(POPOVER).first()).toBeVisible();
  await page.locator('input[autocomplete="email"]').focus();
  await expect(page.locator(POPOVER).first()).toBeHidden();
});

test("desktop password hint closes on mouse leave in Bangla", async ({ page }) => {
  await openRegister(page, "bn");
  const trigger = page.getByTestId("password-policy-info").first();
  await expect(trigger).toBeVisible();
  await trigger.hover();
  await expect(page.locator(POPOVER).first()).toBeVisible();
  await page.waitForTimeout(500);
  await page.mouse.move(200, 200);
  await page.waitForTimeout(100);
  await page.mouse.move(10, 10, { steps: 4 });
  await expect(page.locator(POPOVER).first()).toBeHidden();
  const afterLeave = await focusRing(page);
  expect(afterLeave.focusVisible).toBe(false);
  expect(afterLeave.boxShadow).not.toContain("0px 0px 0px 2px");
});

for (const locale of ["bn", "en"] as const) {
  test(`touch password hint toggles on tap and closes on an outside tap (${locale})`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 360, height: 900 },
      hasTouch: true,
    });
    const page = await context.newPage();
    await context.addCookies([
      { name: "NEXT_LOCALE", value: locale, domain: "localhost", path: "/" },
    ]);
    await page.goto(`${BASE}/register`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => {
      const form = document.querySelector("form");
      return form !== null && !form.hasAttribute("inert");
    });
    const trigger = page.getByTestId("password-policy-info").first();
    await trigger.tap();
    await expect(page.locator(POPOVER).first()).toBeVisible();
    await page.locator("h1, h2").first().tap();
    await expect(page.locator(POPOVER).first()).toBeHidden();
    await context.close();
  });
}

test("no form-level required legend remains and required fields keep aria-required plus the star", async ({
  page,
}) => {
  await openRegister(page, "en");
  await expect(
    page.locator("p").filter({ hasText: /^\*?\s*required\s*$/i }),
  ).toHaveCount(0);
  await expect(page.locator('input[aria-required="true"]').first()).toBeVisible();
  await expect(page.locator("label .text-destructive").first()).toBeAttached();
  await expect(page.getByText("required", { exact: true }).first()).toBeAttached();
});



