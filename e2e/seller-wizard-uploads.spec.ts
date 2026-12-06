import { expect, test, type Page } from "@playwright/test";

import { BASE, loginBrowser, requireStack } from "./part4-helpers";
import { SELLER_PASSWORD, verificationToken } from "./seller-fixtures";

test.describe.configure({ mode: "serial" });
test.setTimeout(240_000);
requireStack();

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64",
);
const PDF = Buffer.from("%PDF-1.4\n% safe test fixture\n");

function uploadRoot(page: Page, inputId: string) {
  return page.locator(
    `xpath=//input[@id="${inputId}"]/ancestor::div[contains(@class,"grid") and contains(@class,"gap-1.5")][1]`,
  );
}

async function registerAndVerify(
  page: Page,
  playwright: import("@playwright/test").PlaywrightWorkerArgs["playwright"],
) {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const account = {
    email: `uploads_${suffix}@teststack.local`,
    password: SELLER_PASSWORD,
    name: `Upload Seller ${suffix}`,
    contactPhone: "01712345678",
  };
  const api = await playwright.request.newContext({
    baseURL: BASE,
    extraHTTPHeaders: { Origin: BASE },
  });
  const registered = await api.post("/api/v1/auth/register/seller", { data: account });
  expect(registered.ok(), await registered.text()).toBeTruthy();
  await expect.poll(() => verificationToken(account.email), { timeout: 20_000 }).not.toBeNull();
  const verified = await api.post("/api/v1/auth/verify-email", {
    data: { token: verificationToken(account.email) },
  });
  expect(verified.ok(), await verified.text()).toBeTruthy();
  await api.dispose();
  await loginBrowser(
    page.context(),
    { email: account.email, password: account.password },
    "en",
  );
  return account;
}

async function chooseDistrict(page: Page) {
  const district = page.locator("#shopDistrict");
  await expect(district.locator("option")).not.toHaveCount(1, { timeout: 20_000 });
  const options = await district.locator("option").all();
  const value = await options[1]?.getAttribute("value");
  expect(value).toBeTruthy();
  await district.selectOption(value!);
  const thana = page.locator("#shopThana");
  if (await thana.isVisible().catch(() => false)) {
    await expect(thana.locator("option")).not.toHaveCount(1, { timeout: 20_000 });
    const thanaOptions = await thana.locator("option").all();
    const thanaValue = await thanaOptions[1]?.getAttribute("value");
    if (thanaValue) await thana.selectOption(thanaValue);
  }
}

test("wizard upload controls cover required, optional, progress, failure, retry, replace, remove and step state", async ({
  page,
  playwright,
}) => {
  const account = await registerAndVerify(page, playwright);
  await page.goto(`${BASE}/seller/apply`, { waitUntil: "networkidle" });
  await expect(page.locator("#fullName")).toBeVisible({ timeout: 30_000 });

  await page.locator("#fullName").fill(account.name);
  await page.locator("#contactPhone").fill(account.contactPhone);
  await page.locator("#personalAddress").fill("Mirpur, Dhaka");
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(/step=shop/, { timeout: 30_000 });

  await page.locator("#shopName").fill("Upload Test Shop");
  await page.locator("#shopPhone").fill("01812345678");
  await page.locator("#shopAbout").fill("Upload coverage shop.");
  await chooseDistrict(page);
  await page.locator("#shopAddress").fill("Test pickup address");

  const logoRoot = uploadRoot(page, "shopLogo");
  await page.route("**/api/v1/uploads/images", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });
  await page.setInputFiles("#shopLogo", { name: "logo.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByText(/uploading/i).first()).toBeVisible();
  await expect(logoRoot.locator("img")).toBeVisible({ timeout: 30_000 });
  await page.unroute("**/api/v1/uploads/images");

  await logoRoot.getByRole("button", { name: /remove/i }).click();
  await expect(logoRoot.locator("img")).toHaveCount(0);

  await page.route("**/api/v1/uploads/images", (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ success: false, error: { code: "UPLOAD_FAILED", message: "fail" } }),
    }),
  );
  await page.setInputFiles("#shopLogo", { name: "logo-fail.png", mimeType: "image/png", buffer: PNG });
  await expect(page.locator("[data-sonner-toast]").last()).toBeVisible({ timeout: 20_000 });
  await page.unroute("**/api/v1/uploads/images");
  await page.setInputFiles("#shopLogo", { name: "logo-retry.png", mimeType: "image/png", buffer: PNG });
  await expect(logoRoot.locator("img")).toBeVisible({ timeout: 30_000 });

  const bannerRoot = uploadRoot(page, "shopBanner");
  await page.setInputFiles("#shopBanner", { name: "banner.png", mimeType: "image/png", buffer: PNG });
  await expect(bannerRoot.locator("img")).toBeVisible({ timeout: 30_000 });
  const chooserPromise = page.waitForEvent("filechooser");
  await bannerRoot.getByRole("button", { name: /replace/i }).click();
  const chooser = await chooserPromise;
  await chooser.setFiles({ name: "banner-2.png", mimeType: "image/png", buffer: PNG });
  await expect(bannerRoot.locator("img")).toBeVisible({ timeout: 30_000 });

  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(/step=documents/, { timeout: 30_000 });

  await expect(page.getByText(/Attach both NID front/i)).toBeVisible();
  const saveAndContinue = page.getByRole("button", { name: /save and continue/i });
  await expect(saveAndContinue).toBeDisabled();

  await page.route("**/api/v1/uploads/documents", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });
  await page.locator("#docType").selectOption("NID_FRONT");
  await page.setInputFiles("#docFile", { name: "nid-front.pdf", mimeType: "application/pdf", buffer: PDF });
  await page.locator('button[data-variant="cta"]').first().click();
  await expect(page.getByText(/uploading/i).first()).toBeVisible();
  await expect(page.locator("div.rounded-2xl.border").filter({ hasText: /NID \(front\)/i }).first()).toBeVisible({ timeout: 30_000 });
  await page.unroute("**/api/v1/uploads/documents");

  await page.locator("#docType").selectOption("NID_BACK");
  await page.setInputFiles("#docFile", { name: "nid-back.pdf", mimeType: "application/pdf", buffer: PDF });
  await page.locator('button[data-variant="cta"]').first().click();
  await expect(page.locator("div.rounded-2xl.border").filter({ hasText: /NID \(back\)/i }).first()).toBeVisible({ timeout: 30_000 });

  await page.route("**/api/v1/uploads/documents", (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ success: false, error: { code: "UPLOAD_FAILED", message: "fail" } }),
    }),
  );
  await page.locator("#docType").selectOption("TRADE_LICENSE");
  await page.setInputFiles("#docFile", { name: "trade.pdf", mimeType: "application/pdf", buffer: PDF });
  await page.locator('button[data-variant="cta"]').first().click();
  await expect(page.locator("[data-sonner-toast]").last()).toBeVisible({ timeout: 20_000 });
  await page.unroute("**/api/v1/uploads/documents");
  await page.locator('button[data-variant="cta"]').first().click();
  await expect(page.locator("div.rounded-2xl.border").filter({ hasText: /Trade license/i }).first()).toBeVisible({ timeout: 30_000 });

  await page.locator("#docType").selectOption("OTHER");
  await page.setInputFiles("#docFile", { name: "other.pdf", mimeType: "application/pdf", buffer: PDF });
  await page.locator('button[data-variant="cta"]').first().click();
  await expect(page.locator("div.rounded-2xl.border").filter({ hasText: /Other/ }).first()).toBeVisible({ timeout: 30_000 });

  const otherRow = page
    .locator("div.rounded-2xl.border")
    .filter({ hasText: /Other/ })
    .first();
  await otherRow.getByRole("button", { name: /remove/i }).click();
  await expect(page.locator("div.rounded-2xl.border").filter({ hasText: /Other/ })).toHaveCount(0);

  await expect(saveAndContinue).toBeEnabled();
  await saveAndContinue.click();
  await expect(page).toHaveURL(/step=payout/, { timeout: 30_000 });
  await page.getByRole("button", { name: /skip for now/i }).click();
  await expect(page).toHaveURL(/step=review/, { timeout: 30_000 });

  await page.locator("ol button").first().click();
  await expect(page.locator("#fullName")).toHaveValue(account.name);
  await page.locator("ol button").nth(1).click();
  await expect(page.locator("#shopName")).toHaveValue("Upload Test Shop");
  await expect(uploadRoot(page, "shopBanner").locator("img")).toBeVisible();
  await page.locator("ol button").last().click();
  await page.getByRole("button", { name: /submit application/i }).click();
  await expect(page.getByText(/under review/i).first()).toBeVisible({ timeout: 30_000 });
});



