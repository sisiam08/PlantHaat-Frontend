import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { ADMIN, BASE, BUYER, SELLER, loginBrowser, requireStack } from "./part4-helpers";
import { approveSeller, createSubmittedSeller } from "./seller-fixtures";

test.describe.configure({ mode: "serial" });
test.setTimeout(300_000);
requireStack();

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const root = document.documentElement;
    return root.scrollWidth - root.clientWidth;
  });
  expect(overflow).toBeLessThanOrEqual(1);
}

async function collectConsoleErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

test("admin seller review shows every personal, shop, document and payout field at 360/1280 in bn/en", async ({
  browser,
  playwright,
}) => {
  const seller = await createSubmittedSeller(playwright, "review", {
    withImages: true,
    extraDocuments: ["TRADE_LICENSE", "OTHER"],
  });

  for (const locale of ["en", "bn"] as const) {
    for (const width of [360, 1280]) {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      const page = await context.newPage();
      const consoleErrors = await collectConsoleErrors(page);
      await loginBrowser(context, ADMIN, locale);
      await page.goto(`${BASE}/admin/sellers/${seller.profileId}`, { waitUntil: "networkidle" });

      await expect(
        page.getByRole("heading", { name: new RegExp(seller.shopName) }),
      ).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText(seller.account.name).first()).toBeVisible();
      await expect(page.getByText("House 12, Mirpur, Dhaka").first()).toBeVisible();
      await expect(page.getByText(/Safe browser test shop\./).first()).toBeVisible();
      await expect(page.getByText(/01812345678/).first()).toBeVisible();
      await expect(page.getByText(/Test pickup address/).first()).toBeVisible();

      await expect(page.getByTestId("seller-shop-logo").locator("img")).toBeVisible();
      await expect(page.getByTestId("seller-shop-banner").locator("img")).toBeVisible();
      await expect(page.getByTestId("seller-payout-ack")).toBeVisible();
      await expect(page.getByTestId("seller-approve")).toBeVisible();
      await expect(page.getByTestId("seller-reject")).toBeVisible();
      await expect(page.getByTestId("seller-suspend")).toBeVisible();

      await page.getByRole("tab").nth(1).click();
      await expect(page.locator('[data-doc-type="NID_FRONT"]').first()).toBeVisible();
      await expect(page.locator('[data-doc-type="NID_BACK"]').first()).toBeVisible();
      await expect(page.locator('[data-doc-type="TRADE_LICENSE"]').first()).toBeVisible();
      await expect(page.locator('[data-doc-type="OTHER"]').first()).toBeVisible();

      const axe = await new AxeBuilder({ page }).analyze();
      expect(axe.violations).toEqual([]);
      await assertNoHorizontalOverflow(page);
      expect(consoleErrors, consoleErrors.join("\n")).toEqual([]);
      await context.close();
    }
  }

  await approveSeller(playwright, seller.profileId);
});

test("missing optional seller details do not break the admin review page", async ({
  browser,
  playwright,
}) => {
  const seller = await createSubmittedSeller(playwright, "minimal");
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await loginBrowser(context, ADMIN, "en");
  await page.goto(`${BASE}/admin/sellers/${seller.profileId}`, { waitUntil: "networkidle" });
  await expect(
    page.getByRole("heading", { name: new RegExp(seller.shopName) }),
  ).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("seller-payout-ack")).toBeVisible();
  await expect(page.getByTestId("seller-shop-logo")).toContainText("-");
  await expect(page.getByTestId("seller-shop-banner")).toContainText("-");
  await page.getByRole("tab").nth(1).click();
  await expect(page.locator('[data-doc-type="NID_FRONT"]').first()).toBeVisible();
  await expect(page.locator('[data-doc-type="NID_BACK"]').first()).toBeVisible();
  await expect(page.locator('[data-doc-type="OTHER"]')).toHaveCount(0);
  await context.close();
});

test("seller documents and personal data are not exposed to other roles", async ({ playwright }) => {
  const seller = await createSubmittedSeller(playwright, "private");
  const admin = await playwright.request.newContext({
    baseURL: BASE,
    extraHTTPHeaders: { Origin: BASE },
  });
  await admin.post("/api/v1/auth/login", { data: ADMIN });
  const detail = await (await admin.get(`/api/v1/admin/sellers/${seller.profileId}`)).json();
  const docId = (detail.data.documents as { id: string }[])[0]?.id as string;
  expect(docId).toBeTruthy();

  for (const account of [BUYER, SELLER]) {
    const context = await playwright.request.newContext({
      baseURL: BASE,
      extraHTTPHeaders: { Origin: BASE },
    });
    await context.post("/api/v1/auth/login", { data: account });
    const forbidden = await context.get(`/api/v1/admin/sellers/${seller.profileId}`);
    expect(forbidden.status()).toBe(403);
    const document = await context.get(
      `/api/v1/admin/sellers/${seller.profileId}/documents/${docId}`,
    );
    expect(document.status()).toBe(403);
    await context.dispose();
  }
  await admin.dispose();
});
