import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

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
  const browserAdmin = ADMIN;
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
    await expect(page.getByTestId("refund-confirm")).toBeDisabled();
    await page.locator("#call-outcome").selectOption("CONFIRMED");
    await page.locator("#refund-call-note").fill("Customer confirmed the return");
    await page.getByTestId("refund-call-save").click();
    await expect(page.getByTestId("refund-confirm")).toBeEnabled({ timeout: 30_000 });
    await page.locator("#refund-override").fill("120");
    await page.locator("#confirm-note").fill("Browser refund reason");
    await page.locator("#refund-password").fill(ADMIN_PASSWORD);
    await page.getByTestId("refund-confirm").click();
    const paidTrx = `BROWSER${Date.now()}`;
    await expect(page.locator("#refund-trx")).toBeVisible({ timeout: 30_000 });
    await page.locator("#refund-trx").fill(paidTrx);
    await page.locator("#refund-pay-password").fill(ADMIN_PASSWORD);
    await page.getByTestId("refund-pay").click();
    await expect.poll(async () => {
      const response = await admin.get(`/api/v1/admin/refund-cases/${caseId}`);
      return (await response.json()).data.status;
    }, { timeout: 30_000 }).toBe("PAID");
    await assertPage(page, errors);

    const duplicateCase = await createRefundCase(playwright);
    const dupCall = await duplicateCase.admin.post(
      `/api/v1/admin/refund-cases/${duplicateCase.caseId}/calls`,
      {
        headers: { Origin: BASE },
        data: { outcome: "CONFIRMED", note: "Duplicate fixture" },
      },
    );
    expect(dupCall.ok(), await dupCall.text()).toBeTruthy();
    const dupConfirm = await duplicateCase.admin.post(
      `/api/v1/admin/refund-cases/${duplicateCase.caseId}/confirm`,
      {
        headers: { Origin: BASE },
        data: { cause: "CUSTOMER", note: "Duplicate fixture confirmed" },
      },
    );
    expect(dupConfirm.ok(), await dupConfirm.text()).toBeTruthy();
    await loginBrowser(page.context(), browserAdmin, locale);
    await page.goto(`${BASE}/admin/refund-cases?case=${duplicateCase.caseId}`, {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByTestId("refund-pay")).toBeVisible({ timeout: 30_000 });
    await page.locator("#refund-trx").fill(paidTrx);
    await page.locator("#refund-pay-password").fill(ADMIN_PASSWORD);
    const duplicateResponsePromise = page.waitForResponse(
      (response) =>
        response.url().includes(`/admin/refund-cases/${duplicateCase.caseId}/pay`) &&
        response.request().method() === "POST",
    );
    await page.getByTestId("refund-pay").click();
    expect((await duplicateResponsePromise).status()).toBe(409);
    await page.locator("#refund-pay-note").fill("Bank reused the reference");
    await page.getByRole("checkbox", { name: /Override|ওভাররাইড/ }).check();
    await loginBrowser(page.context(), browserAdmin, locale);
    await page.locator("#refund-pay-password").fill(ADMIN_PASSWORD);
    const overrideResponsePromise = page.waitForResponse(
      (response) =>
        response.url().includes(`/admin/refund-cases/${duplicateCase.caseId}/pay`) &&
        response.request().method() === "POST",
    );
    await page.getByTestId("refund-pay").click();
    expect((await overrideResponsePromise).status()).toBe(200);
    await expect.poll(async () => {
      const response = await duplicateCase.admin.get(
        `/api/v1/admin/refund-cases/${duplicateCase.caseId}`,
      );
      return (await response.json()).data.status;
    }, { timeout: 30_000 }).toBe("PAID");
    const audit = await duplicateCase.admin.get(
      "/api/v1/admin/audit-logs?action=refund.case.paid&limit=50",
    );
    expect(audit.ok(), await audit.text()).toBeTruthy();
    const auditRows = (await audit.json()).data as {
      entityId: string;
      after: { trxOverride?: boolean };
    }[];
    expect(
      auditRows.some(
        (row) => row.entityId === duplicateCase.caseId && row.after.trxOverride === true,
      ),
    ).toBe(true);
    for (let index = errors.length - 1; index >= 0; index -= 1) {
      if (errors[index].includes("409 (Conflict)")) errors.splice(index, 1);
    }

    const issueCase = await createRefundCase(playwright);
    execFileSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "scripts/test-create-refund-deadline-issue.ts",
        issueCase.caseId,
        "REFUND_CALL_OVERDUE",
      ],
      { cwd: join("..", "backend"), stdio: "ignore" },
    );
    await loginBrowser(page.context(), browserAdmin, locale);
    await page.goto(`${BASE}/admin/refund-cases?case=${issueCase.caseId}`, {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByTestId("refund-deadline-issues")).toBeVisible({
      timeout: 30_000,
    });
    await page.locator("#refund-cancel-reason").fill("Browser cancel check");
    await page.getByTestId("refund-cancel").click();
    await expect.poll(async () => {
      const response = await issueCase.admin.get(
        `/api/v1/admin/refund-cases/${issueCase.caseId}`,
      );
      return (await response.json()).data.status;
    }, { timeout: 30_000 }).toBe("CANCELLED");
    await expect(page.getByTestId("refund-deadline-issues")).toHaveCount(0);
    await assertPage(page, errors);

    await loginBrowser(page.context(), browserAdmin, locale);
    await page.goto(`${BASE}/admin/calendar`, { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("calendar-add")).toBeVisible({ timeout: 30_000 });
    await page.getByTestId("calendar-add").click();
    await expect(page.locator("#holiday-date").last()).toBeVisible({ timeout: 30_000 });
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
    await page.locator("#holiday-date").last().fill(holidayDate);
    await page.locator("#holiday-name").last().fill(name);
    await page.locator("#holiday-note").last().fill("Created by Playwright");
    await page.getByTestId("calendar-save").last().click();
    let row = page.getByTestId("calendar-row").filter({ hasText: name });
    await expect(row).toBeVisible({ timeout: 30_000 });
    const calendar = await admin.get("/api/v1/admin/calendar/settings");
    expect(calendar.ok(), await calendar.text()).toBeTruthy();
    const storedHoliday = (
      (await calendar.json()).data.holidays as { date: string; name: string }[]
    ).find((holiday) => holiday.name === name);
    expect(storedHoliday?.date.slice(0, 10)).toBe(holidayDate);
    await row.getByTestId("calendar-edit").click();
    await expect(page.locator("#holiday-name").last()).toBeVisible({ timeout: 30_000 });
    await page.locator("#holiday-name").last().fill(edited);
    await page.getByTestId("calendar-save").last().click();
    await expect(page.getByTestId("calendar-row").filter({ hasText: edited })).toBeVisible({
      timeout: 30_000,
    });
    const changedName = `CSV changed ${suffix}`;
    await page.locator("#holiday-csv").last().fill(`${holidayDate},"${changedName}","changed, note"`);
    await page.getByTestId("calendar-preview").last().click();
    await expect(page.getByTestId("calendar-preview-rows")).toContainText(changedName, {
      timeout: 30_000,
    });
    await expect(page.getByTestId("calendar-preview-rows")).toContainText(
      locale === "bn" ? "হালনাগাদ" : "Update",
    );
    await expect(page.getByTestId("calendar-preview-rows")).toContainText(
      locale === "bn" ? `ছিল ${edited}` : `was ${edited}`,
    );
    await page.locator("#holiday-csv").last().fill(`${importDate},"CSV ${suffix}","imported, note"`);
    await page.getByTestId("calendar-preview").last().click();
    await expect(page.getByText(/1 valid row|১টি বৈধ সারি/)).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByTestId("calendar-preview-rows")).toContainText(
      locale === "bn" ? "নতুন" : "New",
    );
    await page.getByTestId("calendar-import").last().click();
    const imported = page.getByTestId("calendar-row").filter({ hasText: `CSV ${suffix}` });
    await expect(imported).toBeVisible({ timeout: 30_000 });
    row = page.getByTestId("calendar-row").filter({ hasText: edited });
    await row.getByTestId("calendar-delete").click();
    await expect(page.getByTestId("calendar-row").filter({ hasText: edited })).toHaveCount(0);
    await assertPage(page, errors);

    for (const extra of [duplicateCase, issueCase]) {
      await extra.seller.dispose();
      await extra.buyer.dispose();
      await extra.admin.dispose();
    }
    await seller.dispose();
    await buyer.dispose();
    await admin.dispose();
  });
}
