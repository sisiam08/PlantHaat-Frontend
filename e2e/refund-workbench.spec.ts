import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

import {
  ADMIN,
  BASE,
  BUYER,
  SELLER,
  SHOP,
  loginApi,
  loginBrowser,
  payAdvance,
  placeOrder,
  requireStack,
} from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(600_000);
requireStack();

const ADMIN_PASSWORD = "TestAdmin123!";

async function attachConsoleGuard(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}

async function assertPage(page: Page, errors: string[]) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(overflow, "horizontal overflow").toBe(false);
  expect(errors).toEqual([]);
}

async function createRefundCase(playwright: {
  request: { newContext: (options?: { baseURL?: string; extraHTTPHeaders?: Record<string, string> }) => Promise<APIRequestContext> };
}) {
  const seller = await loginApi(playwright, SELLER);
  const buyer = await loginApi(playwright, BUYER);
  const admin = await loginApi(playwright, ADMIN);
  const browserAdmin = {
    email: `browser_admin_${Date.now()}_${Math.floor(Math.random() * 10000)}@example.com`,
    password: ADMIN_PASSWORD,
  };
  const createdAdmin = await admin.post("/api/v1/admin/users", {
    data: { email: browserAdmin.email, password: browserAdmin.password, name: "Browser Admin" },
  });
  expect(createdAdmin.ok(), await createdAdmin.text()).toBeTruthy();
  const order = await placeOrder(buyer, "ADVANCE", SHOP);
  await payAdvance(buyer, admin, order);
  const cancel = await buyer.post(
    `/api/v1/orders/shop-orders/${order.shopOrders[0].id}/cancel`,
    { data: { reason: "Browser refund case" } },
  );
  expect(cancel.ok(), await cancel.text()).toBeTruthy();
  let caseId = "";
  await expect
    .poll(
      async () => {
        const response = await admin.get("/api/v1/admin/refund-cases?tab=call&limit=50");
        const rows = (await response.json()).data as {
          id: string;
          shopOrderId: string;
        }[];
        caseId =
          rows.find((row) => row.shopOrderId === order.shopOrders[0].id)?.id ?? "";
        return Boolean(caseId);
      },
      { timeout: 60_000, intervals: [1000] },
    )
    .toBe(true);
  return { order, caseId, admin, seller, buyer, browserAdmin };
}

for (const [locale, width] of [
  ["en", 1280],
  ["bn", 1280],
  ["en", 360],
  ["bn", 360],
] as const) {
  test(`refund workbench and calendar (${locale}, ${width}px)`, async ({
    page,
    playwright,
  }, testInfo) => {
    if (testInfo.project.name === "mobile-chromium") {
      test.skip();
    }
    await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
    const errors = await attachConsoleGuard(page);
    const { order, caseId, admin, seller, buyer, browserAdmin } =
      await createRefundCase(playwright);

    await loginBrowser(page.context(), browserAdmin, locale);
    await page.goto(`${BASE}/admin/refund-cases`, { waitUntil: "domcontentloaded" });
    await expect(
      page
        .getByTestId("refund-case-row")
        .filter({ hasText: order.orderNumber })
        .first(),
    ).toBeVisible({ timeout: 30_000 });

    await page.goto(`${BASE}/admin/refund-cases?case=${caseId}`, {
      waitUntil: "domcontentloaded",
    });
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    await page.locator("#call-outcome").selectOption("CONFIRMED");
    await page.locator("#refund-call-note").fill("Customer confirmed the return");
    await page.getByTestId("refund-call-save").click();
    await expect(page.getByTestId("refund-confirm")).toBeEnabled({ timeout: 30_000 });
    await page.locator("#refund-override").fill("120");
    await page.locator("#confirm-note").fill("Browser refund reason");
    await page.locator("#refund-password").fill(ADMIN_PASSWORD);
    await page.getByTestId("refund-confirm").click();
    await expect(page.locator("#refund-trx")).toBeVisible({ timeout: 30_000 });
    await page.locator("#refund-trx").fill("BROWSER123");
    await page.locator("#refund-pay-password").fill(ADMIN_PASSWORD);
    await page.getByTestId("refund-pay").click();
    await expect.poll(async () => {
      const response = await admin.get(`/api/v1/admin/refund-cases/${caseId}`);
      return (await response.json()).data.status;
    }, { timeout: 30_000 }).toBe("PAID");
    await assertPage(page, errors);

    await page.goto(`${BASE}/admin/calendar`, { waitUntil: "domcontentloaded" });
    await expect(page.locator("#holiday-date")).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(1500);
    const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
    const holidayDate = new Date(Date.now() + (30 + Math.floor(Math.random() * 1000)) * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const importDate = new Date(Date.now() + (2000 + Math.floor(Math.random() * 1000)) * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const name = `Browser holiday ${suffix}`;
    const edited = `${name} edited`;
    await page.locator("#holiday-date").fill(holidayDate);
    await page.locator("#holiday-name").fill(name);
    await page.locator("#holiday-note").fill("Created by Playwright");
    await page.getByTestId("calendar-save").click();
    let row = page.getByTestId("calendar-row").filter({ hasText: name });
    await expect(row).toBeVisible({ timeout: 30_000 });
    await row.getByTestId("calendar-edit").click();
    await page.locator("#holiday-name").fill(edited);
    await page.getByTestId("calendar-save").click();
    await expect(page.getByTestId("calendar-row").filter({ hasText: edited })).toBeVisible({
      timeout: 30_000,
    });
    await page.locator("#holiday-csv").fill(`${importDate},CSV ${suffix},imported`);
    await page.getByTestId("calendar-preview").click();
    await expect(page.getByText(/1 valid row|১টি বৈধ সারি/)).toBeVisible({
      timeout: 30_000,
    });
    await page.getByTestId("calendar-import").click();
    const imported = page.getByTestId("calendar-row").filter({ hasText: `CSV ${suffix}` });
    await expect(imported).toBeVisible({ timeout: 30_000 });
    row = page.getByTestId("calendar-row").filter({ hasText: edited });
    await row.getByTestId("calendar-delete").click();
    await expect(page.getByTestId("calendar-row").filter({ hasText: edited })).toHaveCount(0);
    await assertPage(page, errors);

    await seller.dispose();
    await buyer.dispose();
    await admin.dispose();
  });
}







