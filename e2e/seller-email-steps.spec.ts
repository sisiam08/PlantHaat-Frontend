import { expect, test, type Page } from "@playwright/test";

import { ADMIN, BASE, loginBrowser, requireStack } from "./part4-helpers";
import { registerCustomer, verifyEmailFromLog } from "./seller-fixtures";

test.describe.configure({ mode: "serial" });
test.setTimeout(240_000);
requireStack();

async function chooseFirstDistrict(page: Page) {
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

async function nextStep(page: Page) {
  await page.getByRole("button", { name: /^(Next|পরবর্তী)$/i }).click();
}

async function uploadDocument(page: Page, type: "NID_FRONT" | "NID_BACK") {
  await page.locator("#docType").selectOption(type);
  await page.locator("#docFile").setInputFiles({
    name: `${type}.pdf`,
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n% test document\n"),
  });
  const upload = page.getByRole("button", { name: /^(Upload|আপলোড)$/i });
  await expect(upload).toBeEnabled({ timeout: 20_000 });
  await upload.click();
  await expect(page.locator(`[data-doc-type="${type}"]`)).toBeVisible({
    timeout: 30_000,
  });
}

async function runWizard(page: Page, payout: "skip" | "add" = "skip") {
  await page.goto(`${BASE}/seller/apply`, { waitUntil: "networkidle" });
  await expect(page.locator("#personalFullName")).toBeVisible({ timeout: 30_000 });
  await page.locator("#personalFullName").fill("Rahim Uddin");
  await page.locator("#personalPhone").fill("01712345678");
  await page.locator("#personalAddress").fill("Mirpur, Dhaka");
  await nextStep(page);

  await expect(page.locator("#shopName")).toBeVisible({ timeout: 30_000 });
  await page.locator("#shopName").fill("Steps Test Shop");
  await page.locator("#shopPhone").fill("01812345678");
  await page.locator("#shopAbout").fill("Seasonal plants.");
  await chooseFirstDistrict(page);
  await page.locator("#shopAddress").fill("Zindabazar, Sylhet");
  await nextStep(page);

  await expect(page.locator("#docType")).toBeVisible({ timeout: 30_000 });
  await uploadDocument(page, "NID_FRONT");
  await uploadDocument(page, "NID_BACK");
  await nextStep(page);

  await expect(page.locator("#payoutMethod")).toBeVisible({ timeout: 30_000 });
  if (payout === "add") {
    await page.locator("#payoutAccountName").fill("Wizard Payout");
    await page.locator("#payoutAccountNumber").fill("01712345678");
    await page.getByRole("button", { name: /^(Add account|অ্যাকাউন্ট যোগ করুন)$/i }).click();
    const row = page.locator('[data-payout-method="BKASH"]');
    await expect(row).toBeVisible({ timeout: 30_000 });
    await expect(row).toContainText("Wizard Payout");
    await expect(row).toContainText("****5678");
    await expect(page.getByText(/^(Complete|সম্পন্ন)$/).first()).toBeVisible();
    await page.getByRole("button", { name: /^(Continue|এগিয়ে যান)$/i }).click();
  } else {
    await expect(page.getByText(/^(Pending|পেন্ডিং)$/).first()).toBeVisible();
    await page.getByRole("button", { name: /^(Skip for now|এখন বাদ দিন)$/i }).click();
  }

  const submit = page.getByRole("button", { name: /^(Submit application|আবেদন জমা দিন)$/i });
  await expect(submit).toBeVisible({ timeout: 30_000 });
  if (payout === "add") {
    await expect(page.getByText("Wizard Payout").first()).toBeVisible();
  }
  await submit.click();
  await expect(page.getByText(/under review|পর্যালোচনাধীন/i).first()).toBeVisible({
    timeout: 30_000,
  });
}

async function runEmailGatedScenario(
  page: Page,
  playwright: import("@playwright/test").PlaywrightWorkerArgs["playwright"],
  locale: "en" | "bn",
  width: number,
  payout: "skip" | "add" = "skip",
) {
  const account = await registerCustomer(playwright, {
    prefix: "steps",
    name: `Steps Seller ${Date.now()}`,
    verify: false,
  });
  await page.setViewportSize({ width, height: 900 });
  await loginBrowser(page.context(), account, locale);

  await page.goto(`${BASE}/seller/apply`, { waitUntil: "networkidle" });
  await expect(page.getByText(/verify your email|ইমেইল যাচাই করুন/i).first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.locator("#personalFullName")).toHaveCount(0);
  await verifyEmailFromLog(playwright, account.email);
  await page.reload({ waitUntil: "networkidle" });
  await runWizard(page, payout);

  const admin = await playwright.request.newContext({
    baseURL: BASE,
    extraHTTPHeaders: { Origin: BASE },
  });
  await admin.post("/api/v1/auth/login", { data: ADMIN });
  const queue = await (await admin.get("/api/v1/admin/sellers?status=PENDING")).json();
  const profile = (queue.data as { id: string; user: { email: string } }[]).find(
    (entry) => entry.user.email === account.email,
  );
  expect(profile).toBeTruthy();
  const approved = await admin.post(`/api/v1/admin/sellers/${profile!.id}/approve`, {
    headers: { Origin: BASE },
  });
  expect(approved.ok(), await approved.text()).toBeTruthy();
  await admin.dispose();

  await page.goto(`${BASE}/seller/products`, { waitUntil: "networkidle" });
  await expect(page.getByTestId("seller-unverified-dialog")).toHaveCount(0, {
    timeout: 30_000,
  });
  if (width >= 1024) {
    await expect(page.locator('nav a[href="/seller/products"]')).toBeVisible();
  }
}

for (const locale of ["en", "bn"] as const) {
  for (const width of [360, 1280]) {
    test(`email-gated unified seller wizard ${locale} ${width}`, async ({ page, playwright }) => {
      await runEmailGatedScenario(page, playwright, locale, width);
    });
  }
}

for (const width of [360, 1280]) {
  test(`inline payout account in the wizard completes the step ${width}`, async ({
    page,
    playwright,
  }) => {
    await runEmailGatedScenario(page, playwright, "en", width, "add");
  });
}
