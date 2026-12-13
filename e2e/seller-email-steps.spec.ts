import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { ADMIN, BASE, requireStack } from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(240_000);
requireStack();

const LOG_PATH = join(tmpdir(), "opencode", "ph-test-api.log");

function verificationToken(email: string): string | null {
  try {
    const text = readFileSync(LOG_PATH, "utf8");
    const at = text.lastIndexOf(`to=${email}`);
    const segment = at >= 0 ? text.slice(at) : text;
    const matches = [...segment.matchAll(/verify-email\?token=([A-Za-z0-9_-]+)/g)];
    return matches[0]?.[1] ?? null;
  } catch {
    return null;
  }
}

async function registerSeller(playwright: import("@playwright/test").PlaywrightWorkerArgs["playwright"]) {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const account = {
    email: `steps_${suffix}@teststack.local`,
    password: "Str0ngPass1!",
    name: `Steps Seller ${suffix}`,
    contactPhone: "01712345678",
  };
  const api = await playwright.request.newContext({
    baseURL: BASE,
    extraHTTPHeaders: { Origin: BASE },
  });
  const response = await api.post("/api/v1/auth/register/seller", { data: account });
  expect(response.ok(), await response.text()).toBeTruthy();
  await api.dispose();
  return account;
}

async function verifyFromLog(
  playwright: import("@playwright/test").PlaywrightWorkerArgs["playwright"],
  email: string,
) {
  await expect.poll(() => verificationToken(email), { timeout: 20_000 }).not.toBeNull();
  const token = verificationToken(email);
  expect(token).toBeTruthy();
  const api = await playwright.request.newContext({
    baseURL: BASE,
    extraHTTPHeaders: { Origin: BASE },
  });
  const response = await api.post("/api/v1/auth/verify-email", { data: { token } });
  expect(response.ok(), await response.text()).toBeTruthy();
  await api.dispose();
}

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

async function uploadDocument(page: Page, type: "NID_FRONT" | "NID_BACK") {
  await page.locator("#docType").selectOption(type);
  await page.locator("#docFile").setInputFiles({
    name: `${type}.pdf`,
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n% test document\n"),
  });
  const upload = page.locator('button[data-variant="cta"]').first();
  await expect(upload).toBeEnabled({ timeout: 20_000 });
  await upload.click();
  await expect(page.locator("[data-sonner-toast]").last()).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(`[data-doc-type="${type}"]`)).toBeVisible({
    timeout: 30_000,
  });
}

async function runWizard(page: Page, payout: "skip" | "add" = "skip") {
  await page.goto(`${BASE}/seller/apply`, { waitUntil: "networkidle" });
  await expect(page.locator("#fullName")).toBeVisible({ timeout: 30_000 });
  await page.locator("#fullName").fill("Rahim Uddin");
  await page.locator("#contactPhone").fill("01712345678");
  await page.locator("#personalAddress").fill("Mirpur, Dhaka");
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(/step=shop/, { timeout: 30_000 });

  await page.locator("#shopName").fill("Steps Test Shop");
  await page.locator("#shopPhone").fill("01812345678");
  await page.locator("#shopAbout").fill("Seasonal plants.");
  await chooseFirstDistrict(page);
  await page.locator("#shopAddress").fill("Zindabazar, Sylhet");
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(/step=documents/, { timeout: 30_000 });

  await uploadDocument(page, "NID_FRONT");
  await page.reload({ waitUntil: "networkidle" });
  await uploadDocument(page, "NID_BACK");
  await page.getByRole("button", { name: /save and continue|সংরক্ষণ করে এগিয়ে যান/i }).click();
  await expect(page).toHaveURL(/step=payout/, { timeout: 30_000 });
  if (payout === "add") {
    await page.getByRole("button", { name: /add account|অ্যাকাউন্ট যোগ করুন/i }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    // Let the wizard's step-normalization effect run; the dialog must survive it.
    await page.waitForTimeout(1_000);
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(/step=payout/);
    await expect(page).toHaveURL(/payout=new/);
    await page.getByLabel(/account holder name|অ্যাকাউন্টধারীর নাম/i).fill("Wizard Payout");
    await page.getByLabel(/account number|অ্যাকাউন্ট নম্বর/i).fill("01712345678");
    await page.getByRole("button", { name: /save account|অ্যাকাউন্ট সংরক্ষণ/i }).click();
    await expect(dialog).toBeHidden({ timeout: 30_000 });
    await expect(page.getByText("Wizard Payout").first()).toBeVisible({ timeout: 30_000 });
  }
  await page.getByRole("button", { name: /skip for now|এখন বাদ দিন/i }).click();
  await expect(page).toHaveURL(/step=review/, { timeout: 30_000 });
  await page.getByRole("button", { name: /submit application|আবেদন জমা দিন/i }).click();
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
  const account = await registerSeller(playwright);
  await page.setViewportSize({ width, height: 900 });
  await page.context().addCookies([
    { name: "NEXT_LOCALE", value: locale, domain: "localhost", path: "/" },
  ]);
  const login = await page.context().request.post(`${BASE}/api/v1/auth/login`, {
    data: { email: account.email, password: account.password },
    headers: { origin: BASE },
  });
  expect(login.ok(), await login.text()).toBeTruthy();

  await page.goto(`${BASE}/seller/apply`, { waitUntil: "networkidle" });
  await expect(page.getByText(/verify your email to continue|ইমেইল যাচাই করুন/i).first()).toBeVisible({
    timeout: 30_000,
  });
  await verifyFromLog(playwright, account.email);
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
    test(`email-gated ordered seller wizard ${locale} ${width}`, async ({ page, playwright }) => {
      await runEmailGatedScenario(page, playwright, locale, width);
    });
  }
}

for (const width of [360, 1280]) {
  test(`payout account dialog stays open in the wizard ${width}`, async ({ page, playwright }) => {
    await runEmailGatedScenario(page, playwright, "en", width, "add");
  });
}
