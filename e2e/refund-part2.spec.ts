import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

import {
  ADMIN,
  BASE,
  BUYER,
  SELLER,
  SHOP,
  deliver,
  loginApi,
  loginBrowser,
  payAdvance,
  placeOrder,
  requireStack,
} from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(600_000);
requireStack();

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

async function adminCall(
  admin: APIRequestContext,
  caseId: string,
  outcome: "CONFIRMED",
  note?: string,
) {
  const call = await admin.post(`/api/v1/admin/refund-cases/${caseId}/calls`, {
    data: { outcome, ...(note ? { note } : {}) },
  });
  expect(call.ok(), await call.text()).toBeTruthy();
}

for (const [locale, width] of [
  ["en", 1280],
  ["bn", 1280],
  ["en", 360],
  ["bn", 360],
] as const) {
  test(`customer refund request, OTP notice and courier claim (${locale}, ${width}px)`, async ({
    page,
    playwright,
  }, testInfo) => {
    if (testInfo.project.name === "mobile-chromium") test.skip();
    await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
    const errors = await attachConsoleGuard(page);
    const admin = await loginApi(playwright, ADMIN);
    const seller = await loginApi(playwright, SELLER);
    const buyer = await loginApi(playwright, BUYER);
    const order = await placeOrder(buyer, "COD", SHOP);
    await deliver(seller, order.shopOrders[0].id);
    await loginBrowser(page.context(), BUYER, locale);
    await page.goto(`${BASE}/orders/${order.id}`);

    await page.getByTestId("refund-open").click();
    await page.getByTestId("refund-reason").selectOption("DAMAGED");
    await page.getByTestId("refund-details").fill("The plant arrived damaged.");
    await page.getByTestId("refund-submit").click();
    await expect(page.locator("[data-refund-case]")).toBeVisible({ timeout: 60_000 });
    await expect(page.locator("[data-refund-case]")).toHaveAttribute(
      "data-refund-case",
      "CALL_PENDING",
    );

    const list = await admin.get(
      `/api/v1/admin/refund-cases?tab=call&limit=50`,
    );
    const rows = (await list.json()).data as { id: string; shopOrderId: string }[];
    const caseId = rows.find((row) => row.shopOrderId === order.shopOrders[0].id)?.id;
    expect(caseId).toBeTruthy();
    await adminCall(admin, caseId!, "CONFIRMED", "Courier damaged the parcel");
    const confirm = await admin.post(`/api/v1/admin/refund-cases/${caseId}/confirm`, {
      data: {
        cause: "COURIER",
        note: "Courier damaged the parcel",
      },
    });
    expect(confirm.ok(), await confirm.text()).toBeTruthy();
    await page.reload();
    await expect(page.locator("[data-refund-case]")).toHaveAttribute(
      "data-refund-case",
      "PAYABLE",
    );
    await expect(page.getByText(/Refund amount|রিফান্ডের পরিমাণ/)).toBeVisible();

    const claimList = await admin.get("/api/v1/admin/courier/claims?limit=50");
    const claimRows = (await claimList.json()).data as {
      id: string;
      shopOrder: { id: string };
    }[];
    const claim = claimRows.find((row) => row.shopOrder.id === order.shopOrders[0].id);
    expect(claim).toBeTruthy();

    await loginBrowser(page.context(), SELLER, locale);
    await page.goto(`${BASE}/seller/courier`);
    await expect(
      page.locator("[data-seller-courier-claim]").filter({ hasText: order.orderNumber }),
    ).toBeVisible({ timeout: 30_000 });
    await assertPage(page, errors);

    await loginBrowser(page.context(), ADMIN, "en");
    await page.goto(`${BASE}/admin/courier`);
    await page.getByRole("tab", { name: "Courier claims" }).click();
    await page.getByText(order.orderNumber).first().click();
    await expect(page.getByText("Claim packet")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/Subject: Courier claim/)).toBeVisible();
    const packetAudit = await admin.get(
      "/api/v1/admin/audit-logs?action=courier.claim.packet.viewed&limit=50",
    );
    expect(packetAudit.ok(), await packetAudit.text()).toBeTruthy();
    expect(
      ((await packetAudit.json()).data as { entityId: string }[]).some(
        (row) => row.entityId === claim!.id,
      ),
    ).toBe(true);
    await assertPage(page, errors);

    const lossOrder = await placeOrder(buyer, "COD", SHOP);
    for (const status of ["CONFIRMED", "PACKED", "SHIPPED"]) {
      const response = await seller.post(
        `/api/v1/seller/orders/${lossOrder.shopOrders[0].id}/status`,
        { data: { status } },
      );
      expect(response.ok(), await response.text()).toBeTruthy();
    }
    const cancelled = await admin.post(
      `/api/v1/admin/orders/${lossOrder.shopOrders[0].id}/status`,
      { data: { status: "CANCELLED", note: "Browser return-loss fixture" } },
    );
    expect(cancelled.ok(), await cancelled.text()).toBeTruthy();
    await loginBrowser(page.context(), SELLER, locale);
    await page.goto(`${BASE}/seller/earnings-report`);
    await expect(
      page.getByRole("heading", { name: locale === "bn" ? "ফেরত ক্ষতি" : "Return loss" }).last(),
    ).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(lossOrder.orderNumber).last()).toBeVisible();
    await assertPage(page, errors);

    const advanceOrder = await placeOrder(buyer, "ADVANCE", SHOP);
    await payAdvance(buyer, admin, advanceOrder);
    for (const status of ["CONFIRMED", "PACKED"]) {
      const response = await seller.post(
        `/api/v1/seller/orders/${advanceOrder.shopOrders[0].id}/status`,
        { data: { status } },
      );
      expect(response.ok(), await response.text()).toBeTruthy();
    }
    await loginBrowser(page.context(), BUYER, locale);
    await page.goto(`${BASE}/orders/${advanceOrder.id}`);
    await expect(page.locator('[data-payment-notice="ADVANCE"]')).toContainText(
      locale === "bn" ? "OTP" : "OTP",
    );
    await assertPage(page, errors);
  });
}

test("double-clicking customer refund submit creates exactly one case", async ({
  page,
  playwright,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const errors = await attachConsoleGuard(page);
  const admin = await loginApi(playwright, ADMIN);
  const seller = await loginApi(playwright, SELLER);
  const buyer = await loginApi(playwright, BUYER);
  const order = await placeOrder(buyer, "COD", SHOP);
  await deliver(seller, order.shopOrders[0].id);
  await loginBrowser(page.context(), BUYER, "en");
  await page.goto(`${BASE}/orders/${order.id}`);
  await page.getByTestId("refund-open").click();
  await page.getByTestId("refund-reason").selectOption("DAMAGED");
  await page.getByTestId("refund-details").fill("Double-click refund request.");
  await page.getByTestId("refund-submit").dblclick();
  await expect(page.locator("[data-refund-case]")).toHaveAttribute(
    "data-refund-case",
    "CALL_PENDING",
    { timeout: 60_000 },
  );
  const list = await admin.get("/api/v1/admin/refund-cases?tab=call&limit=50");
  expect(list.ok(), await list.text()).toBeTruthy();
  const rows = (await list.json()).data as { shopOrderId: string }[];
  expect(rows.filter((row) => row.shopOrderId === order.shopOrders[0].id)).toHaveLength(1);
  await assertPage(page, errors);
  await seller.dispose();
  await buyer.dispose();
  await admin.dispose();
});
