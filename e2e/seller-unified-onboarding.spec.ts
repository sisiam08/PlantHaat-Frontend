import {
  expect,
  test,
  type APIRequestContext,
  type APIResponse,
  type Page,
  type PlaywrightWorkerArgs,
} from "@playwright/test";

import { ADMIN, BASE, loginBrowser, requireStack } from "./part4-helpers";
import {
  SELLER_PASSWORD,
  createSubmittedSeller,
  prepareSubmissionPayload,
  registerCustomer,
  sellerApiContext,
  testPdf,
  uploadDocument,
  verifyEmailFromLog,
} from "./seller-fixtures";

/**
 * Consolidated browser coverage for the unified seller onboarding wizard.
 *
 * Flow/security scenarios 1-17 plus payable-account scenarios P1-P6 are
 * numbered in the test titles and comments below. Each scenario creates its
 * own uniquely named accounts/shops so the suite never depends on prior data.
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(300_000);
requireStack();

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name === "mobile-chromium",
    "Viewports are set explicitly by each scenario",
  );
  await page.setViewportSize({ width: 1280, height: 900 });
});

const WIDTHS = [1440, 1280, 768, 390, 360] as const;
const PDF = testPdf();

interface MeData {
  id: string;
  role: string;
  email: string;
  name: string;
  emailVerifiedAt: string | null;
}

interface DistrictInfo {
  id: number;
  name: string;
  requiresThana?: boolean;
}

interface ApplicationData {
  id: string;
  status: string;
  rejectionReason: string | null;
  submittedAt: string | null;
  payoutAcknowledgedAt?: string | null;
  fullName?: string;
  email?: string;
  personalPhone?: string;
  personalAddress?: string;
  steps?: { personal: boolean; shop: boolean; documents: boolean; payout: boolean };
  currentStep?: string;
  documents?: { id: string; type: string; fileKey: string }[];
  shop?: {
    id: string;
    name: string;
    slug: string;
    status: string;
    phone?: string | null;
    pickupDistrictId?: number | null;
    pickupThanaId?: string | null;
    address?: string | null;
  } | null;
}

interface AdminSellerRow {
  id: string;
  businessName: string;
  status: string;
  rejectionReason?: string | null;
  user?: { email?: string };
}

interface AdminSellerDetail extends AdminSellerRow {
  payoutAcknowledgedAt: string | null;
  payoutAccounts: {
    id: string;
    method: string;
    accountName: string;
    accountMasked: string;
    isDefault?: boolean;
  }[];
  shops: { id: string; name: string; slug: string }[];
}

interface NotificationRow {
  title?: string;
  body?: string;
}

interface PageLocation {
  districtId: number;
  thanaId?: string;
  dhakaId: number;
  dhakaThanaId: string;
}

let districtCache: DistrictInfo[] | undefined;

function suffix(): string {
  return `${Date.now()}${Math.floor(Math.random() * 10000)}`;
}

async function gotoApply(page: Page) {
  await page.goto(`${BASE}/seller/apply`, { waitUntil: "networkidle" });
}

async function adminApi(
  playwright: PlaywrightWorkerArgs["playwright"],
): Promise<APIRequestContext> {
  const api = await sellerApiContext(playwright);
  const login = await api.post("/api/v1/auth/login", { data: ADMIN });
  expect(login.ok(), await login.text()).toBeTruthy();
  return api;
}

async function userApi(
  playwright: PlaywrightWorkerArgs["playwright"],
  account: { email: string; password: string },
): Promise<APIRequestContext> {
  const api = await sellerApiContext(playwright);
  const login = await api.post("/api/v1/auth/login", {
    data: { email: account.email, password: account.password },
  });
  expect(login.ok(), await login.text()).toBeTruthy();
  return api;
}

async function readApi<T>(response: APIResponse): Promise<T> {
  const text = await response.text();
  expect(response.ok(), text).toBeTruthy();
  return JSON.parse(text) as T;
}

async function expectApiError(
  response: APIResponse,
  status: number,
  codes: string | string[],
) {
  const text = await response.text();
  expect(response.status(), text).toBe(status);
  const body = JSON.parse(text) as { error?: { code?: string } };
  const allowed = Array.isArray(codes) ? codes : [codes];
  expect(allowed, text).toContain(body.error?.code);
}

async function browserMe(page: Page): Promise<MeData> {
  const response = await page.request.get(`${BASE}/api/v1/auth/me`);
  return (await readApi<{ data: MeData }>(response)).data;
}

async function apiMe(api: APIRequestContext): Promise<MeData> {
  const response = await api.get("/api/v1/auth/me");
  return (await readApi<{ data: MeData }>(response)).data;
}

async function apiApplication(
  api: APIRequestContext,
): Promise<{ status: number; data?: ApplicationData; code?: string }> {
  const response = await api.get("/api/v1/seller/application");
  const text = await response.text();
  const body = JSON.parse(text) as { data?: ApplicationData; error?: { code?: string } };
  return { status: response.status(), data: body.data, code: body.error?.code };
}

async function loadDistricts(api: APIRequestContext): Promise<DistrictInfo[]> {
  if (!districtCache) {
    const response = await api.get("/api/v1/locations/districts");
    districtCache = (await readApi<{ data: DistrictInfo[] }>(response)).data;
  }
  return districtCache;
}

async function firstThana(api: APIRequestContext, districtId: number): Promise<string> {
  const response = await api.get(`/api/v1/locations/thanas?districtId=${districtId}`);
  const thanas = (await readApi<{ data: { id: string; selectableByCustomer?: boolean }[] }>(
    response,
  )).data;
  const selectable = thanas.find((entry) => entry.selectableByCustomer !== false);
  expect(selectable, `selectable thana for district ${districtId}`).toBeTruthy();
  return selectable!.id;
}

async function locationPicks(api: APIRequestContext): Promise<PageLocation> {
  const districts = await loadDistricts(api);
  const district = districts.find(
    (entry) => !entry.requiresThana && entry.name !== "Dhaka",
  );
  expect(district, "non-Dhaka pickup district").toBeTruthy();
  const dhaka = districts.find((entry) => entry.name === "Dhaka");
  expect(dhaka, "Dhaka district").toBeTruthy();
  return {
    districtId: district!.id,
    ...(district!.requiresThana ? { thanaId: await firstThana(api, district!.id) } : {}),
    dhakaId: dhaka!.id,
    dhakaThanaId: await firstThana(api, dhaka!.id),
  };
}

async function fillPersonal(
  page: Page,
  input: { name: string; phone?: string; address?: string; tradeLicenseNo?: string },
) {
  await expect(page.locator("#personalFullName")).toBeVisible({ timeout: 30_000 });
  await page.locator("#personalFullName").fill(input.name);
  await page.locator("#personalPhone").fill(input.phone ?? "01712345678");
  await page.locator("#personalAddress").fill(input.address ?? "Mirpur, Dhaka");
  if (input.tradeLicenseNo !== undefined) {
    await page.locator("#personalTradeLicenseNo").fill(input.tradeLicenseNo);
  }
}

async function fillShop(
  page: Page,
  input: {
    shopName: string;
    shopPhone?: string;
    about?: string;
    districtId: number;
    thanaId?: string;
    address?: string;
  },
) {
  await expect(page.locator("#shopName")).toBeVisible({ timeout: 30_000 });
  await page.locator("#shopName").fill(input.shopName);
  await page.locator("#shopPhone").fill(input.shopPhone ?? "01812345678");
  await page.locator("#shopAbout").fill(input.about ?? "Safe browser test shop.");
  const district = page.locator("#shopDistrict");
  await expect(district.locator("option")).not.toHaveCount(1, { timeout: 20_000 });
  await district.selectOption(String(input.districtId));
  if (input.thanaId) {
    const thana = page.locator("#shopThana");
    await expect(thana).toBeVisible({ timeout: 20_000 });
    await expect(thana.locator("option")).not.toHaveCount(1, { timeout: 20_000 });
    await thana.selectOption(input.thanaId);
  }
  await page.locator("#shopAddress").fill(input.address ?? "Test pickup address");
}

async function uploadDocumentViaUi(page: Page, type: string) {
  await page.locator("#docType").selectOption(type);
  await page.locator("#docFile").setInputFiles({
    name: `${type.toLowerCase()}.pdf`,
    mimeType: "application/pdf",
    buffer: PDF,
  });
  const upload = page.getByRole("button", { name: /^Upload$/ });
  await expect(upload).toBeEnabled({ timeout: 20_000 });
  await upload.click();
  await expect(page.locator(`[data-doc-type="${type}"]`).first()).toBeVisible({
    timeout: 30_000,
  });
}

async function next(page: Page) {
  await page.getByRole("button", { name: /^Next$/ }).click();
}

async function back(page: Page) {
  await page.getByRole("button", { name: /^Back$/ }).click();
}

/** Walks a verified customer from a blank step 1 to the payout step. */
async function fillWizardToPayout(
  page: Page,
  api: APIRequestContext,
  input: { fullName: string; shopName: string; phone?: string; address?: string },
) {
  const picks = await locationPicks(api);
  await fillPersonal(page, {
    name: input.fullName,
    phone: input.phone,
    address: input.address,
  });
  await next(page);
  await fillShop(page, {
    shopName: input.shopName,
    districtId: picks.districtId,
    ...(picks.thanaId ? { thanaId: picks.thanaId } : {}),
  });
  await next(page);
  await expect(page.locator("#docType")).toBeVisible({ timeout: 30_000 });
  await uploadDocumentViaUi(page, "NID_FRONT");
  await uploadDocumentViaUi(page, "NID_BACK");
  await next(page);
  await expect(page.locator("#payoutMethod")).toBeVisible({ timeout: 30_000 });
}

function payoutCard(page: Page) {
  return page.locator('[data-slot="card"]').filter({ has: page.locator("#payoutMethod") });
}

function reviewCard(page: Page) {
  return page.locator('[data-slot="card"]').filter({
    has: page.getByRole("button", { name: /^Submit application$/ }),
  });
}

async function expectPayoutStepStatus(page: Page, status: "Complete" | "Pending") {
  const card = payoutCard(page);
  await expect(card.getByText("Payout status")).toBeVisible();
  await expect(card.getByText(status, { exact: true })).toBeVisible();
  if (status === "Complete") {
    await expect(card.getByRole("button", { name: /^Continue$/ })).toBeVisible();
  } else {
    await expect(card.getByRole("button", { name: /^Skip for now$/ })).toBeVisible();
  }
}

async function expectReviewPayout(page: Page, completed: boolean) {
  const card = reviewCard(page);
  await expect(card.getByRole("button", { name: /^Submit application$/ })).toBeVisible({
    timeout: 30_000,
  });
  const row = card.locator("dl > div").filter({ hasText: "Payout step" });
  await expect(row).toBeVisible();
  await expect(row).toContainText(completed ? "Completed" : "Pending");
  if (completed) {
    await expect(card.getByText("Payout accounts", { exact: true })).toBeVisible();
  } else {
    await expect(card.getByText(/No payout account saved/)).toBeVisible();
  }
}

async function addPayoutAccount(
  page: Page,
  input: {
    method: "BKASH" | "NAGAD" | "ROCKET" | "UPAY";
    name: string;
    number: string;
    makeDefault?: boolean;
  },
) {
  await page.locator("#payoutMethod").selectOption(input.method);
  await page.locator("#payoutAccountName").fill(input.name);
  await page.locator("#payoutAccountNumber").fill(input.number);
  const checkbox = page.locator("#payoutDefault");
  const checked = (await checkbox.getAttribute("aria-checked")) === "true";
  if (Boolean(input.makeDefault) !== checked) {
    await checkbox.click();
  }
  await page.getByRole("button", { name: /^Add account$/ }).click();
  const row = page
    .locator(`[data-payout-method="${input.method}"]`)
    .filter({ hasText: input.name });
  await expect(row).toBeVisible({ timeout: 10_000 });
  return row;
}

async function waitForUnderReview(page: Page) {
  await expect(page.getByText("Under review", { exact: true }).first()).toBeVisible({
    timeout: 30_000,
  });
}

async function checkWidths(page: Page, label: string) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        }),
    );
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(scrollWidth, `${label} @ ${width}px`).toBeLessThanOrEqual(clientWidth + 1);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

async function adminListAll(admin: APIRequestContext): Promise<AdminSellerRow[]> {
  const response = await admin.get("/api/v1/admin/sellers?limit=50");
  return (await readApi<{ data: AdminSellerRow[] }>(response)).data;
}

async function adminDetail(
  admin: APIRequestContext,
  profileId: string,
): Promise<AdminSellerDetail> {
  const response = await admin.get(`/api/v1/admin/sellers/${profileId}`);
  return (await readApi<{ data: AdminSellerDetail }>(response)).data;
}

async function adminPendingContains(
  admin: APIRequestContext,
  predicate: (row: AdminSellerRow) => boolean,
): Promise<boolean> {
  const response = await admin.get("/api/v1/admin/sellers?status=PENDING&limit=50");
  const rows = (await readApi<{ data: AdminSellerRow[] }>(response)).data;
  return rows.some(predicate);
}

async function adminNotifications(
  admin: APIRequestContext,
): Promise<NotificationRow[]> {
  const response = await admin.get("/api/v1/notifications?limit=50");
  return (await readApi<{ data: NotificationRow[] }>(response)).data;
}

async function rejectViaAdmin(
  admin: APIRequestContext,
  profileId: string,
  reason: string,
) {
  const response = await admin.post(`/api/v1/admin/sellers/${profileId}/reject`, {
    data: { reason },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
}

async function approveViaAdmin(admin: APIRequestContext, profileId: string) {
  const response = await admin.post(`/api/v1/admin/sellers/${profileId}/approve`);
  expect(response.ok(), await response.text()).toBeTruthy();
}

async function suspendViaAdmin(
  admin: APIRequestContext,
  profileId: string,
  reason: string,
) {
  const response = await admin.post(`/api/v1/admin/sellers/${profileId}/suspend`, {
    data: { reason },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
}

test("1/3. guest registers inline as CUSTOMER, sees the verification gate, then verification opens a blank step 1", async ({
  browser,
  playwright,
}) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const email = `ui_guest_${suffix()}@teststack.local`;

  await gotoApply(page);
  await expect(page.getByText("Sign in or create an account", { exact: true })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.locator('ol[aria-label="Application progress"]')).toBeVisible();
  await expect(
    page.locator('ol[aria-label="Application progress"] li[aria-current="step"]'),
  ).toContainText("Personal information");
  await expect(page.locator("#personalFullName")).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Log in", exact: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Register", exact: true })).toBeVisible();

  // Inline registration never asks for seller fields or a phone and creates a CUSTOMER.
  await page.getByRole("tab", { name: "Register", exact: true }).click();
  await expect(page.locator("#phone")).toHaveCount(0);
  await page.locator("#name").fill("Guest Wizard Seller");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(SELLER_PASSWORD);
  await page.locator("#confirmPassword").fill(SELLER_PASSWORD);
  await page.locator('form button[type="submit"]').click();

  await expect(page.getByText("Verify your email to continue", { exact: true })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.locator("#personalFullName")).toHaveCount(0);
  await expect(page.getByText(email, { exact: false }).first()).toBeVisible();

  const unverifiedMe = await browserMe(page);
  expect(unverifiedMe.role).toBe("CUSTOMER");
  expect(unverifiedMe.email).toBe(email);
  expect(unverifiedMe.emailVerifiedAt).toBeFalsy();

  // No seller application was created by registration.
  const account = { email, password: SELLER_PASSWORD };
  const api = await userApi(playwright, account);
  try {
    const beforeVerify = await apiApplication(api);
    expect(beforeVerify.status).toBe(403);
    expect(beforeVerify.code).toBe("SELLER_PROFILE_MISSING");
  } finally {
    await api.dispose();
  }

  await verifyEmailFromLog(playwright, email);
  await page.getByRole("button", { name: "Reload status" }).click();
  await expect(page.locator("#personalFullName")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#personalFullName")).toHaveValue("Guest Wizard Seller");
  await expect(
    page.locator('ol[aria-label="Application progress"] li[aria-current="step"]'),
  ).toContainText("Personal information");

  const verifiedMe = await browserMe(page);
  expect(verifiedMe.id).toBe(unverifiedMe.id);
  expect(verifiedMe.role).toBe("CUSTOMER");
  expect(verifiedMe.emailVerifiedAt).toBeTruthy();
  await context.close();
});

test("2. existing customer sees the duplicate-email error in inline Register, then logs in without a duplicate account", async ({
  browser,
  playwright,
}) => {
  const existing = await registerCustomer(playwright, {
    prefix: "dup",
    name: "Existing Customer",
  });
  const existingApi = await userApi(playwright, existing);
  const existingId = (await apiMe(existingApi)).id;

  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await gotoApply(page);
  await page.getByRole("tab", { name: "Register", exact: true }).click();
  await page.locator("#name").fill("Duplicate Attempt");
  await page.locator("#email").fill(existing.email);
  await page.locator("#password").fill(SELLER_PASSWORD);
  await page.locator("#confirmPassword").fill(SELLER_PASSWORD);
  await page.locator('form button[type="submit"]').click();

  await expect(
    page.locator('form p[role="alert"]', {
      hasText: "An account with this email already exists.",
    }),
  ).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#personalFullName")).toHaveCount(0);

  await page.getByRole("tab", { name: "Log in", exact: true }).click();
  await page.locator("#email").fill(existing.email);
  await page.locator("#password").fill(existing.password);
  await page.locator('form button[type="submit"]').click();

  await expect(page.locator("#personalFullName")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#personalFullName")).toHaveValue("Existing Customer");
  const me = await browserMe(page);
  expect(me.id).toBe(existingId);
  expect(me.role).toBe("CUSTOMER");

  // The duplicate registration attempt did not create a second account.
  const admin = await adminApi(playwright);
  try {
    const response = await admin.get("/api/v1/admin/users?limit=50");
    const users = (await readApi<{ data: { email: string; role: string }[] }>(response)).data;
    const matching = users.filter((user) => user.email === existing.email);
    expect(matching).toHaveLength(1);
    expect(matching[0].role).toBe("CUSTOMER");
    const noProfile = await apiApplication(existingApi);
    expect(noProfile.status).toBe(403);
    expect(noProfile.code).toBe("SELLER_PROFILE_MISSING");
  } finally {
    await admin.dispose();
    await existingApi.dispose();
  }
  await context.close();
});

test("3. unverified account is gated in the UI and rejected by the submit API until verified", async ({
  browser,
  playwright,
}) => {
  const account = await registerCustomer(playwright, {
    prefix: "unverified",
    name: "Unverified Applicant",
    verify: false,
  });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await loginBrowser(context, account, "en");
  await gotoApply(page);

  await expect(page.getByText("Verify your email to continue", { exact: true })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText(account.email, { exact: false }).first()).toBeVisible();
  await expect(page.locator("#personalFullName")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Next$/ })).toHaveCount(0);

  // A crafted valid payload is still rejected server-side while unverified.
  const api = await userApi(playwright, account);
  const shopName = `Unverified Shop ${suffix()}`;
  try {
    const payload = await prepareSubmissionPayload(
      api,
      { name: account.name, contactPhone: account.contactPhone },
      { shopName },
    );
    const blocked = await api.post("/api/v1/seller/application/submit", { data: payload });
    await expectApiError(blocked, 403, "EMAIL_NOT_VERIFIED");
    const application = await apiApplication(api);
    expect(application.status).toBe(403);
    expect(application.code).toBe("SELLER_PROFILE_MISSING");
  } finally {
    await api.dispose();
  }

  await verifyEmailFromLog(playwright, account.email);
  await page.getByRole("button", { name: "Reload status" }).click();
  await expect(page.locator("#personalFullName")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#personalFullName")).toHaveValue(account.name);
  await expect(
    page.locator('ol[aria-label="Application progress"] li[aria-current="step"]'),
  ).toContainText("Personal information");
  await context.close();
});

test("9. per-step validation blocks Next on personal, shop (including Dhaka thana) and documents", async ({
  page,
  playwright,
}) => {
  const account = await registerCustomer(playwright, {
    prefix: "validation",
    name: "Validation Seller",
  });
  const api = await userApi(playwright, account);
  const picks = await locationPicks(api);
  await loginBrowser(page.context(), account, "en");
  await gotoApply(page);

  // Personal validation. The account name is prefilled; missing phone/address
  // show inline errors without a duplicate summary alert.
  await expect(page.locator("#personalFullName")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#personalFullName")).toHaveValue("Validation Seller");
  await next(page);
  await expect(page.getByText("Check the highlighted details")).toHaveCount(0);
  await expect(page.locator("#personalFullName")).not.toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#personalPhone")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#personalAddress")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Enter a valid Bangladeshi mobile number").first()).toBeVisible();
  await expect(page.getByText("This field is required").first()).toBeVisible();

  await page.locator("#personalFullName").fill("A");
  await page.locator("#personalPhone").fill("12345");
  await next(page);
  await expect(page.locator("#personalFullName")).toBeVisible();
  await expect(page.locator("#personalFullName")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Enter at least 2 characters").first()).toBeVisible();
  await expect(page.getByText("Check the highlighted details")).toHaveCount(0);

  await fillPersonal(page, { name: "Validation Seller", phone: "01712345678" });
  await next(page);

  // Shop validation.
  await expect(page.locator("#shopName")).toBeVisible({ timeout: 30_000 });
  await next(page);
  await expect(page.locator("#shopName")).toBeVisible();
  await expect(page.locator("#shopName")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#shopPhone")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#shopDistrict")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#shopAddress")).toHaveAttribute("aria-invalid", "true");

  await page.locator("#shopName").fill(`Validation Shop ${suffix()}`);
  await page.locator("#shopPhone").fill("01812345678");
  await page.locator("#shopAbout").fill("Validation shop description.");
  await page.locator("#shopAddress").fill("Zindabazar, Sylhet");
  const district = page.locator("#shopDistrict");
  await expect(district.locator("option")).not.toHaveCount(1, { timeout: 20_000 });
  await district.selectOption(String(picks.dhakaId));
  await expect(page.locator("#shopThana")).toBeVisible({ timeout: 20_000 });
  await next(page);
  await expect(page.locator("#shopThana")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#shopName")).toBeVisible();
  await expect(page.locator("#shopThana option")).not.toHaveCount(1, { timeout: 20_000 });
  await page.locator("#shopThana").selectOption(picks.dhakaThanaId);
  await next(page);

  // Documents validation: both NID sides are required.
  await expect(page.locator("#docType")).toBeVisible({ timeout: 30_000 });
  await next(page);
  await expect(page.getByText("Attach both NID front and NID back to continue.").first()).toBeVisible();
  await expect(page.locator("#docType")).toBeVisible();

  await uploadDocumentViaUi(page, "NID_FRONT");
  await next(page);
  await expect(page.getByText("Attach both NID front and NID back to continue.").first()).toBeVisible();
  await expect(page.locator("#docType")).toBeVisible();

  await uploadDocumentViaUi(page, "NID_BACK");
  await next(page);
  await expect(page.locator("#payoutMethod")).toBeVisible({ timeout: 30_000 });
  await api.dispose();
});

test("10/11/12. wizard progress is memory-only, survives Back/Next, leaves no server draft, and resets on reload, navigation or tab close", async ({
  browser,
  playwright,
}) => {
  const account = await registerCustomer(playwright, {
    prefix: "memory",
    name: "Memory Seller",
  });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  let page = await context.newPage();
  await loginBrowser(context, account, "en");
  const api = await userApi(playwright, account);
  const accountId = (await apiMe(api)).id;
  const admin = await adminApi(playwright);
  const publicApi = await sellerApiContext(playwright);
  const picks = await locationPicks(api);

  const unique = suffix();
  const uniqueName = `Memory Seller ${unique}`;
  const uniqueAddress = `House ${unique}, Mirpur, Dhaka`;
  const uniqueShop = `Memory Shop ${unique}`;
  const uniqueShopAddress = `Pickup Lane ${unique}, Sylhet`;
  const uniqueTrade = `TRAD-${unique}`;

  try {
    await gotoApply(page);
    await expect(page.locator("#personalFullName")).toBeVisible({ timeout: 30_000 });
    expect(new URL(page.url()).search).toBe("");
    expect(new URL(page.url()).hash).toBe("");
    await expect(
      page.locator('ol[aria-label="Application progress"] li[aria-current="step"]'),
    ).toContainText("Personal information");

    await fillPersonal(page, {
      name: uniqueName,
      address: uniqueAddress,
      tradeLicenseNo: uniqueTrade,
    });
    await next(page);

    await expect(page.locator("#shopName")).toBeVisible({ timeout: 30_000 });
    await expect(
      page.locator('ol[aria-label="Application progress"] li[aria-current="step"]'),
    ).toContainText("Shop information");
    await fillShop(page, {
      shopName: uniqueShop,
      about: "Memory-only progress shop.",
      districtId: picks.districtId,
      ...(picks.thanaId ? { thanaId: picks.thanaId } : {}),
      address: uniqueShopAddress,
    });
    await next(page);

    await expect(page.locator("#docType")).toBeVisible({ timeout: 30_000 });
    await expect(
      page.locator('ol[aria-label="Application progress"] li[aria-current="step"]'),
    ).toContainText("Documents");
    await uploadDocumentViaUi(page, "NID_FRONT");
    await uploadDocumentViaUi(page, "NID_BACK");
    await next(page);

    await expect(page.locator("#payoutMethod")).toBeVisible({ timeout: 30_000 });
    await expect(
      page.locator('ol[aria-label="Application progress"] li[aria-current="step"]'),
    ).toContainText("Payout account");
    const payoutRow = await addPayoutAccount(page, {
      method: "BKASH",
      name: "Memory Payout",
      number: "01812344321",
      makeDefault: true,
    });
    await expect(payoutRow).toContainText("****4321");
    await expectPayoutStepStatus(page, "Complete");

    // Walking backward preserves all in-memory values, not URL/hash state.
    await back(page);
    await expect(page.locator("#docType")).toBeVisible();
    await expect(page.locator('[data-doc-type="NID_FRONT"]')).toBeVisible();
    await back(page);
    await expect(page.locator("#shopName")).toHaveValue(uniqueShop);
    await back(page);
    await expect(page.locator("#personalFullName")).toHaveValue(uniqueName);
    await expect(page.locator("#personalAddress")).toHaveValue(uniqueAddress);
    await expect(page.locator("#personalTradeLicenseNo")).toHaveValue(uniqueTrade);
    expect(new URL(page.url()).search).toBe("");

    await next(page);
    await expect(page.locator("#shopName")).toHaveValue(uniqueShop);
    await next(page);
    await expect(page.locator("#docType")).toBeVisible();
    await next(page);
    await expect(page.locator("#payoutMethod")).toBeVisible();
    await expect(
      page.locator('[data-payout-method="BKASH"]').filter({ hasText: "Memory Payout" }),
    ).toBeVisible();
    await page.getByRole("button", { name: /^Continue$/ }).click();

    // Review shows the in-memory values and Completed payout step.
    await expectReviewPayout(page, true);
    const review = reviewCard(page);
    await expect(review).toContainText(uniqueName);
    await expect(review).toContainText(uniqueShop);
    await expect(review).toContainText("Memory Payout");

    // No browser storage or URL carries progress.
    const stored = await page.evaluate(() => ({
      href: location.href,
      local: JSON.stringify(localStorage),
      session: JSON.stringify(sessionStorage),
      cookie: document.cookie,
    }));
    expect(stored.href).not.toContain("?");
    expect(stored.href).not.toContain("#");
    for (const value of [uniqueName, uniqueAddress, uniqueShop, uniqueShopAddress, "Memory Payout"]) {
      expect(stored.local).not.toContain(value);
      expect(stored.session).not.toContain(value);
      expect(stored.cookie).not.toContain(value);
    }

    // No profile, shop, admin visibility or notification before final submit.
    const beforeSubmit = await apiApplication(api);
    expect(beforeSubmit.status).toBe(403);
    expect(beforeSubmit.code).toBe("SELLER_PROFILE_MISSING");
    expect(
      await adminPendingContains(admin, (row) => row.businessName === uniqueShop),
    ).toBe(false);
    expect((await adminListAll(admin)).some((row) => row.businessName === uniqueShop)).toBe(
      false,
    );
    expect(JSON.stringify(await adminNotifications(admin))).not.toContain(uniqueShop);
    const publicShops = await publicApi.get("/api/v1/shops?limit=50");
    expect(JSON.stringify((await readApi<{ data: unknown[] }>(publicShops)).data)).not.toContain(
      uniqueShop,
    );
    const publicSearch = await publicApi.get(
      `/api/v1/products?q=${encodeURIComponent(uniqueShop)}&limit=10`,
    );
    expect((await readApi<{ data: unknown[] }>(publicSearch)).data).toEqual([]);

    // Reload abandons the in-tab progress and resets step 1 to the account name.
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("#personalFullName")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("#personalFullName")).toHaveValue(account.name);
    await expect(page.locator("#personalAddress")).toHaveValue("");
    await expect(
      page.locator('ol[aria-label="Application progress"] li[aria-current="step"]'),
    ).toContainText("Personal information");
    await expect(page.locator('[data-doc-type]')).toHaveCount(0);
    expect(page.url()).not.toContain("Memory");

    // Navigating away and back also starts blank step 1.
    await fillPersonal(page, { name: "Transient Person" });
    await next(page);
    await fillShop(page, {
      shopName: "Transient Shop",
      districtId: picks.districtId,
      ...(picks.thanaId ? { thanaId: picks.thanaId } : {}),
    });
    await page.goto(`${BASE}/about`, { waitUntil: "domcontentloaded" });
    await gotoApply(page);
    await expect(page.locator("#personalFullName")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("#personalFullName")).toHaveValue(account.name);
    await expect(
      page.locator('ol[aria-label="Application progress"] li[aria-current="step"]'),
    ).toContainText("Personal information");

    // Closing the tab and reopening in the same authenticated context resets step 1.
    await page.locator("#personalFullName").fill("Closed Tab Person");
    await page.close();
    page = await context.newPage();
    await page.goto(`${BASE}/seller/apply`, { waitUntil: "networkidle" });
    await expect(page.locator("#personalFullName")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("#personalFullName")).toHaveValue(account.name);
    await expect(
      page.locator('ol[aria-label="Application progress"] li[aria-current="step"]'),
    ).toContainText("Personal information");
    expect((await browserMe(page)).id).toBe(accountId);
    const afterAbandon = await apiApplication(api);
    expect(afterAbandon.status).toBe(403);
    expect(afterAbandon.code).toBe("SELLER_PROFILE_MISSING");
  } finally {
    await publicApi.dispose();
    await admin.dispose();
    await api.dispose();
    await context.close();
  }
});

test("4/13/15. explicit submission creates a PENDING application visible only to admins, notifies admins, and admin approval unlocks the seller panel in the same session", async ({
  browser,
  playwright,
}) => {
  const account = await registerCustomer(playwright, {
    prefix: "submit",
    name: "Submit Seller",
  });
  const suffixValue = suffix();
  const fullName = `Submit Seller ${suffixValue}`;
  const shopName = `Submit Shop ${suffixValue}`;
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await loginBrowser(context, account, "en");
  const api = await userApi(playwright, account);
  const admin = await adminApi(playwright);
  const publicApi = await sellerApiContext(playwright);

  try {
    await gotoApply(page);
    await fillWizardToPayout(page, api, { fullName, shopName });

    // Not yet submitted: nothing exists on the server or in admin visibility.
    const beforeSubmit = await apiApplication(api);
    expect(beforeSubmit.status).toBe(403);
    expect(beforeSubmit.code).toBe("SELLER_PROFILE_MISSING");
    expect(
      await adminPendingContains(admin, (row) => row.businessName === shopName),
    ).toBe(false);
    expect(JSON.stringify(await adminNotifications(admin))).not.toContain(shopName);

    await page.getByRole("button", { name: /^Skip for now$/ }).click();
    await expectReviewPayout(page, false);
    await page.getByRole("button", { name: /^Submit application$/ }).click();
    await waitForUnderReview(page);

    // Server-side state after explicit submit.
    const submitted = await apiApplication(api);
    expect(submitted.status).toBe(200);
    expect(submitted.data?.status).toBe("PENDING");
    expect(submitted.data?.fullName).toBe(fullName);
    expect(submitted.data?.personalPhone).toBe("+8801712345678");
    expect(submitted.data?.rejectionReason).toBeNull();
    expect(submitted.data?.submittedAt).toBeTruthy();
    expect(submitted.data?.steps).toEqual({
      personal: true,
      shop: true,
      documents: true,
      payout: false,
    });
    expect(submitted.data?.shop?.status).toBe("PENDING");
    const profileId = submitted.data!.id;
    const shopSlug = submitted.data!.shop!.slug;
    expect(profileId).toBeTruthy();
    expect(shopSlug).toBeTruthy();
    const meAfterSubmit = await apiMe(api);
    expect(meAfterSubmit.role).toBe("CUSTOMER");
    expect(meAfterSubmit.name).toBe(fullName);

    // Admin visibility + notification begin only after submission.
    expect(await adminPendingContains(admin, (row) => row.id === profileId)).toBe(true);
    await expect
      .poll(
        async () =>
          (await adminNotifications(admin)).some((row) =>
            `${row.title ?? ""} ${row.body ?? ""}`.includes(shopName),
          ),
        { timeout: 15_000 },
      )
      .toBe(true);
    const detail = await adminDetail(admin, profileId);
    expect(detail.status).toBe("PENDING");

    // Pending shop is not public and the pending applicant has no seller access.
    expect((await publicApi.get(`/api/v1/shops/${shopSlug}`)).status()).toBe(404);
    const publicShops = await publicApi.get("/api/v1/shops?limit=50");
    expect(JSON.stringify((await readApi<{ data: unknown[] }>(publicShops)).data)).not.toContain(
      shopSlug,
    );
    await page.goto(`${BASE}/seller/products`, { waitUntil: "networkidle" });
    await expect(page).not.toHaveURL(/\/seller\/products/);
    await expect(page.getByTestId("seller-unverified-dialog")).toHaveCount(0);

    // PENDING status view has no editable fields and blocks duplicate submission.
    await gotoApply(page);
    await waitForUnderReview(page);
    await expect(page.locator("#personalFullName")).toHaveCount(0);
    const duplicatePayload = await prepareSubmissionPayload(
      api,
      { name: fullName, contactPhone: "01712345678" },
      { shopName },
    );
    const duplicate = await api.post("/api/v1/seller/application/submit", {
      data: duplicatePayload,
    });
    await expectApiError(duplicate, 409, "SELLER_APPLICATION_ALREADY_SUBMITTED");

    // Admin sees the pending application and approves through the admin UI.
    const adminContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const adminPage = await adminContext.newPage();
    await loginBrowser(adminContext, ADMIN, "en");
    await adminPage.goto(`${BASE}/admin/sellers/${profileId}`, { waitUntil: "networkidle" });
    await expect(adminPage.getByText(shopName).first()).toBeVisible({ timeout: 30_000 });
    const approve = adminPage.getByRole("button", { name: /^Approve$/ });
    await expect(approve).toBeVisible({ timeout: 30_000 });
    await approve.click();
    await expect(adminPage.getByText(/Seller updated/i).first()).toBeVisible({
      timeout: 30_000,
    });

    // The same seller browser session unlocks without logging in again.
    await page.goto(`${BASE}/seller/products`, { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/seller\/products/, { timeout: 30_000 });
    await expect(page.getByTestId("seller-unverified-dialog")).toHaveCount(0, {
      timeout: 30_000,
    });
    await expect(page.locator('nav a[href="/seller/products"]')).toBeVisible();
    expect((await browserMe(page)).role).toBe("SELLER");

    await gotoApply(page);
    await expect(page.getByText("Approved", { exact: true }).first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.locator("#personalFullName")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Go to dashboard" })).toBeVisible();
    expect((await publicApi.get(`/api/v1/shops/${shopSlug}`)).status()).toBe(200);
    await adminContext.close();
  } finally {
    await publicApi.dispose();
    await admin.dispose();
    await api.dispose();
    await context.close();
  }
});

test("5. approved seller sees the approved state, reaches the panel and can manage payout accounts", async ({
  browser,
  playwright,
}) => {
  const seller = await createSubmittedSeller(playwright, "approved-view");
  const admin = await adminApi(playwright);
  try {
    await approveViaAdmin(admin, seller.profileId);
    const api = await userApi(playwright, seller.account);
    try {
      expect((await apiMe(api)).role).toBe("SELLER");
    } finally {
      await api.dispose();
    }

    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await loginBrowser(context, seller.account, "en");
    await gotoApply(page);
    await expect(page.getByText("Approved", { exact: true }).first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText("Your shop is live.")).toBeVisible();
    await expect(page.locator("#personalFullName")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Go to dashboard" })).toHaveAttribute(
      "href",
      "/seller/dashboard",
    );

    await page.goto(`${BASE}/seller/products`, { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/seller\/products/, { timeout: 30_000 });
    await expect(page.getByTestId("seller-unverified-dialog")).toHaveCount(0);
    await expect(page.locator('nav a[href="/seller/products"]')).toBeVisible();

    // The approved-only payout wallet page is reachable.
    await page.goto(`${BASE}/seller/payout-accounts`, { waitUntil: "networkidle" });
    await expect(page.getByRole("button", { name: /^Add account$/ })).toBeVisible({
      timeout: 30_000,
    });
    await context.close();
  } finally {
    await admin.dispose();
  }
});

test("6. suspended seller sees the suspended state and the seller panel gate", async ({
  browser,
  playwright,
}) => {
  const seller = await createSubmittedSeller(playwright, "suspended-view");
  const admin = await adminApi(playwright);
  try {
    await approveViaAdmin(admin, seller.profileId);
    await suspendViaAdmin(admin, seller.profileId, "Browser test suspension");

    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await loginBrowser(context, seller.account, "en");
    await gotoApply(page);
    await expect(page.getByText("Suspended", { exact: true }).first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(/Your seller account is suspended/)).toBeVisible();
    await expect(page.locator("#personalFullName")).toHaveCount(0);

    await page.goto(`${BASE}/seller/products`, { waitUntil: "networkidle" });
    const dialog = page.getByTestId("seller-unverified-dialog");
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    await expect(dialog).toContainText(/suspended/i);

    const publicApi = await sellerApiContext(playwright);
    try {
      expect((await publicApi.get(`/api/v1/shops/${seller.shopSlug}`)).status()).toBe(404);
    } finally {
      await publicApi.dispose();
    }

    const sellerApi = await userApi(playwright, seller.account);
    try {
      const blocked = await sellerApi.post("/api/v1/seller/payout-accounts", {
        data: {
          method: "BKASH",
          accountName: "Suspended Seller",
          accountNumber: "01712345678",
        },
      });
      expect([403, 409]).toContain(blocked.status());
    } finally {
      await sellerApi.dispose();
    }
    await context.close();
  } finally {
    await admin.dispose();
  }
});

test("7. rejected applicant sees the reason and prefilled data, then resubmits the same profile and shop", async ({
  browser,
  playwright,
}) => {
  const seller = await createSubmittedSeller(playwright, "rejected-resubmit");
  const admin = await adminApi(playwright);
  try {
    const before = await adminDetail(admin, seller.profileId);
    const originalShopId = before.shops[0]?.id;
    expect(originalShopId).toBeTruthy();
    const reason = "NID photo is blurry";
    await rejectViaAdmin(admin, seller.profileId, reason);

    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await loginBrowser(context, seller.account, "en");
    await gotoApply(page);

    await expect(page.getByText("Application rejected", { exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(new RegExp(reason))).toBeVisible();
    await expect(page.locator("#personalFullName")).toHaveValue(seller.account.name);
    await expect(page.locator("#personalPhone")).toHaveValue(/01712345678$/);
    await expect(page.locator("#personalAddress")).toHaveValue("House 12, Mirpur, Dhaka");
    await expect(page.locator("#personalTradeLicenseNo")).toHaveValue("");

    await next(page);
    await expect(page.locator("#shopName")).toHaveValue(seller.shopName, { timeout: 30_000 });
    await expect(page.locator("#shopPhone")).toHaveValue(/01812345678$/);
    await expect(page.locator("#shopAbout")).toHaveValue("Safe browser test shop.");
    await expect(page.locator("#shopAddress")).toHaveValue("Test pickup address");
    await expect(page.locator("#shopDistrict")).not.toHaveValue("");
    await back(page);
    await expect(page.locator("#personalFullName")).toHaveValue(seller.account.name);
    await next(page);
    await expect(page.locator("#shopName")).toHaveValue(seller.shopName);
    await next(page);

    // Previously submitted documents are prefilled and satisfy the step.
    await expect(page.locator('[data-doc-type="NID_FRONT"]').first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.locator('[data-doc-type="NID_BACK"]')).toBeVisible();
    await next(page);

    // Payout accounts are not prefetched from masked server values.
    await expect(page.locator("#payoutMethod")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("[data-payout-method]")).toHaveCount(0);
    await expectPayoutStepStatus(page, "Pending");
    await page.getByRole("button", { name: /^Skip for now$/ }).click();
    await expectReviewPayout(page, false);
    await page.getByRole("button", { name: /^Submit application$/ }).click();
    await waitForUnderReview(page);

    const api = await userApi(playwright, seller.account);
    try {
      const resubmitted = await apiApplication(api);
      expect(resubmitted.status).toBe(200);
      expect(resubmitted.data?.id).toBe(seller.profileId);
      expect(resubmitted.data?.status).toBe("PENDING");
      expect(resubmitted.data?.rejectionReason).toBeNull();
      expect(resubmitted.data?.submittedAt).toBeTruthy();
      expect(resubmitted.data?.shop?.id).toBe(originalShopId);
      expect(resubmitted.data?.shop?.name).toBe(seller.shopName);
      expect(resubmitted.data?.shop?.status).toBe("PENDING");
    } finally {
      await api.dispose();
    }

    const after = await adminDetail(admin, seller.profileId);
    expect(after.status).toBe("PENDING");
    expect(after.rejectionReason).toBeNull();
    expect(after.shops[0]?.id).toBe(originalShopId);
    await expect(page.locator("#personalFullName")).toHaveCount(0);
    await context.close();
  } finally {
    await admin.dispose();
  }
});

test("14/16. ownership, document, role, duplicate and payout-wallet boundaries are enforced by the API", async ({
  playwright,
}) => {
  const verified = await registerCustomer(playwright, { prefix: "sec" });
  const api = await userApi(playwright, verified);
  const admin = await adminApi(playwright);
  const anon = await sellerApiContext(playwright);
  const other = await registerCustomer(playwright, { prefix: "sec-other" });
  const otherApi = await userApi(playwright, other);
  const suffixValue = suffix();
  const shopName = `Security Shop ${suffixValue}`;

  try {
    // Unauthenticated submit is rejected.
    await expectApiError(
      await anon.post("/api/v1/seller/application/submit", { data: {} }),
      401,
      "UNAUTHENTICATED",
    );

    // Legacy draft write endpoints are permanently neutralized.
    const legacyCalls: (() => Promise<APIResponse>)[] = [
      () => api.post("/api/v1/seller/application/start", { data: {} }),
      () =>
        api.patch("/api/v1/seller/application", {
          data: { contactPhone: "01712345678" },
        }),
      () =>
        api.patch("/api/v1/seller/application/personal", {
          data: {
            fullName: "Draft",
            contactPhone: "01712345678",
            businessAddress: "Dhaka",
          },
        }),
      () =>
        api.patch("/api/v1/seller/application/shop", {
          data: { shopName: "Draft Shop", shopPhone: "01812345678" },
        }),
      () =>
        api.patch("/api/v1/seller/application/you", {
          data: { contactPhone: "01712345678", shopName: "Draft Shop" },
        }),
      () => api.post("/api/v1/seller/application/payout/acknowledge", { data: {} }),
      () =>
        api.post("/api/v1/seller/application/documents", {
          data: { type: "NID_FRONT", fileKey: "documents/draft.pdf" },
        }),
      () =>
        api.delete(
          "/api/v1/seller/application/documents/00000000-0000-0000-0000-000000000000",
        ),
    ];
    for (const call of legacyCalls) {
      await expectApiError(await call(), 409, "CONFLICT");
    }
    const legacySignup = await anon.post("/api/v1/auth/register/seller", {
      data: {
        email: `legacy_${suffixValue}@teststack.local`,
        password: SELLER_PASSWORD,
        name: "Legacy Seller",
        contactPhone: "01712345678",
      },
    });
    await expectApiError(legacySignup, 409, "CONFLICT");
    const legacyLogin = await anon.post("/api/v1/auth/login", {
      data: {
        email: `legacy_${suffixValue}@teststack.local`,
        password: SELLER_PASSWORD,
      },
    });
    expect(legacyLogin.status()).toBe(401);

    const afterLegacy = await apiApplication(api);
    expect(afterLegacy.status).toBe(403);
    expect(afterLegacy.code).toBe("SELLER_PROFILE_MISSING");

    // Invalid payload shapes.
    await expectApiError(
      await api.post("/api/v1/seller/application/submit", { data: {} }),
      400,
      "VALIDATION_FAILED",
    );

    const picks = await locationPicks(api);
    const payload = await prepareSubmissionPayload(
      api,
      { name: verified.name, contactPhone: verified.contactPhone },
      { shopName },
    );

    // Both NID sides are mandatory server-side (two fronts still miss the back).
    const frontOnly = payload.documents.filter((document) => document.type === "NID_FRONT");
    const missingNid = await api.post("/api/v1/seller/application/submit", {
      data: {
        ...payload,
        documents: [...frontOnly, ...frontOnly],
      },
    });
    await expectApiError(missingNid, 422, "SELLER_APPLICATION_INCOMPLETE");

    // Dhaka pickup requires a thana.
    const dhakaWithoutThana = await api.post("/api/v1/seller/application/submit", {
      data: {
        ...payload,
        shop: {
          ...payload.shop,
          pickupDistrictId: picks.dhakaId,
        },
      },
    });
    await expectApiError(dhakaWithoutThana, 400, "ADDRESS_THANA_REQUIRED");

    // Invalid or unsupported payout methods.
    const invalidPayout = await api.post("/api/v1/seller/application/submit", {
      data: {
        ...payload,
        payoutAccounts: [
          { method: "BKASH", accountName: "Seller", accountNumber: "12345" },
        ],
      },
    });
    await expectApiError(invalidPayout, 400, "VALIDATION_FAILED");
    const bankPayout = await api.post("/api/v1/seller/application/submit", {
      data: {
        ...payload,
        payoutAccounts: [
          { method: "BANK", accountName: "Seller", accountNumber: "01712345678" },
        ],
      },
    });
    await expectApiError(bankPayout, 400, "VALIDATION_FAILED");

    // Documents uploaded by another account and forged keys are rejected.
    const attackerBackKey = await uploadDocument(otherApi, "NID_BACK");
    const crossedDocuments = await api.post("/api/v1/seller/application/submit", {
      data: {
        ...payload,
        documents: payload.documents.map((document) =>
          document.type === "NID_BACK" ? { ...document, fileKey: attackerBackKey } : document,
        ),
      },
    });
    await expectApiError(crossedDocuments, 400, "VALIDATION_FAILED");
    const forgedDocuments = await api.post("/api/v1/seller/application/submit", {
      data: {
        ...payload,
        documents: payload.documents.map((document) =>
          document.type === "NID_BACK"
            ? { ...document, fileKey: "00000000-0000-0000-0000-000000000000.pdf" }
            : document,
        ),
      },
    });
    await expectApiError(forgedDocuments, 400, "VALIDATION_FAILED");
    expect((await apiApplication(api)).code).toBe("SELLER_PROFILE_MISSING");

    // Valid atomic submission.
    const submitted = await api.post("/api/v1/seller/application/submit", {
      data: payload,
    });
    const submittedBody = await readApi<{ data: ApplicationData }>(submitted);
    const profileId = submittedBody.data.id;
    expect(submittedBody.data.status).toBe("PENDING");
    expect((await apiMe(api)).role).toBe("CUSTOMER");

    // Duplicate pending submission is rejected and reuses nothing new.
    await expectApiError(
      await api.post("/api/v1/seller/application/submit", { data: payload }),
      409,
      "SELLER_APPLICATION_ALREADY_SUBMITTED",
    );
    const pendingResponse = await admin.get(
      "/api/v1/admin/sellers?status=PENDING&limit=50",
    );
    const pendingRows = (await readApi<{ data: AdminSellerRow[] }>(pendingResponse)).data;
    expect(pendingRows.filter((row) => row.user?.email === verified.email)).toHaveLength(1);
    expect(pendingRows.find((row) => row.id === profileId)?.businessName).toBe(shopName);

    // Other accounts cannot read the profile.
    const otherView = await apiApplication(otherApi);
    expect(otherView.status).toBe(403);
    expect(otherView.code).toBe("SELLER_PROFILE_MISSING");

    // Wallet mutations stay locked until approval.
    const pendingCreate = await api.post("/api/v1/seller/payout-accounts", {
      data: { method: "BKASH", accountName: "Pending Seller", accountNumber: "01712345678" },
    });
    await expectApiError(pendingCreate, 409, "CONFLICT");
    const pendingDelete = await api.delete(
      "/api/v1/seller/payout-accounts/00000000-0000-0000-0000-000000000000",
    );
    await expectApiError(pendingDelete, 409, "CONFLICT");

    await approveViaAdmin(admin, profileId);
    const createdResponse = await api.post("/api/v1/seller/payout-accounts", {
      data: { method: "BKASH", accountName: "Approved Seller", accountNumber: "01812344321" },
    });
    const createdText = await createdResponse.text();
    expect(createdResponse.status(), createdText).toBe(201);
    const created = JSON.parse(createdText) as {
      data: { id: string; accountMasked: string };
    };
    expect(created.data.accountMasked).toBe("****4321");
    expect(createdText).not.toContain("01812344321");

    // Approved resubmission is a conflict even with a fresh payload.
    const freshDocs = await prepareSubmissionPayload(
      api,
      { name: verified.name, contactPhone: verified.contactPhone },
      { shopName: `${shopName} Again` },
    );
    await expectApiError(
      await api.post("/api/v1/seller/application/submit", { data: freshDocs }),
      409,
      "CONFLICT",
    );

    // Another account cannot delete the wallet account; the owner can.
    const foreignDelete = await otherApi.delete(
      `/api/v1/seller/payout-accounts/${created.data.id}`,
    );
    await expectApiError(foreignDelete, 403, ["FORBIDDEN_ROLE", "SELLER_PROFILE_MISSING"]);
    const ownDelete = await api.delete(`/api/v1/seller/payout-accounts/${created.data.id}`);
    expect(ownDelete.status()).toBe(204);

    // Unverified accounts cannot submit even with a valid payload.
    const unverified = await registerCustomer(playwright, {
      prefix: "sec-unverified",
      verify: false,
    });
    const unverifiedApi = await userApi(playwright, unverified);
    try {
      const unverifiedPayload = await prepareSubmissionPayload(
        unverifiedApi,
        { name: unverified.name, contactPhone: unverified.contactPhone },
        { shopName: `Unverified ${suffix()}` },
      );
      await expectApiError(
        await unverifiedApi.post("/api/v1/seller/application/submit", {
          data: unverifiedPayload,
        }),
        403,
        "EMAIL_NOT_VERIFIED",
      );
      expect((await apiApplication(unverifiedApi)).code).toBe(
        "SELLER_PROFILE_MISSING",
      );
    } finally {
      await unverifiedApi.dispose();
    }
  } finally {
    await otherApi.dispose();
    await anon.dispose();
    await admin.dispose();
    await api.dispose();
  }
});

test("16. normal customer registration still works and the legacy seller signup URL redirects to /seller/apply", async ({
  browser,
  playwright,
}) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const email = `normal_${suffix()}@teststack.local`;

  await page.goto(`${BASE}/register`, { waitUntil: "networkidle" });
  await expect(page.locator('input[name="name"]')).toBeVisible({ timeout: 30_000 });
  await page.locator('input[name="name"]').fill("Normal Customer");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(SELLER_PASSWORD);
  await page.locator('input[name="confirmPassword"]').fill(SELLER_PASSWORD);
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(`${BASE}/`, { timeout: 30_000 });

  const me = await browserMe(page);
  expect(me.email).toBe(email);
  expect(me.role).toBe("CUSTOMER");

  await verifyEmailFromLog(playwright, email);
  await page.goto(`${BASE}/register/seller`, { waitUntil: "networkidle" });
  await expect(page).toHaveURL(`${BASE}/seller/apply`, { timeout: 30_000 });
  await expect(page.locator("#personalFullName")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#personalFullName")).toHaveValue("Normal Customer");
  await context.close();
});

test("17. guest auth, validation errors, wizard steps and status states fit widths 1440/1280/768/390/360", async ({
  browser,
  playwright,
}) => {
  // Guest authentication screen.
  const guestContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const guestPage = await guestContext.newPage();
  await gotoApply(guestPage);
  await expect(guestPage.getByText("Sign in or create an account", { exact: true })).toBeVisible(
    { timeout: 30_000 },
  );
  await checkWidths(guestPage, "guest auth");
  await guestContext.close();

  // Error state and each wizard step.
  const account = await registerCustomer(playwright, {
    prefix: "responsive",
    name: "Responsive Seller",
  });
  const api = await userApi(playwright, account);
  const picks = await locationPicks(api);
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await loginBrowser(context, account, "en");
  await gotoApply(page);
  await expect(page.locator("#personalFullName")).toBeVisible({ timeout: 30_000 });
  await checkWidths(page, "personal step");

  await next(page);
  await expect(page.locator("#personalFullName")).not.toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#personalPhone")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Check the highlighted details")).toHaveCount(0);
  await checkWidths(page, "personal validation errors");

  const shopName = `Responsive Shop ${suffix()}`;
  await fillPersonal(page, { name: "Responsive Seller" });
  await next(page);
  await expect(page.locator("#shopName")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#shopDistrict option")).not.toHaveCount(1, {
    timeout: 20_000,
  });
  await checkWidths(page, "shop step");

  await fillShop(page, {
    shopName,
    districtId: picks.districtId,
    ...(picks.thanaId ? { thanaId: picks.thanaId } : {}),
  });
  await next(page);
  await expect(page.locator("#docType")).toBeVisible({ timeout: 30_000 });
  await uploadDocumentViaUi(page, "NID_FRONT");
  await uploadDocumentViaUi(page, "NID_BACK");
  await checkWidths(page, "documents step");

  await next(page);
  await expect(page.locator("#payoutMethod")).toBeVisible({ timeout: 30_000 });
  await checkWidths(page, "payout step pending");

  await addPayoutAccount(page, {
    method: "BKASH",
    name: "Responsive Payout Account",
    number: "01812344321",
    makeDefault: true,
  });
  await expectPayoutStepStatus(page, "Complete");
  await checkWidths(page, "payout step complete");
  await page.getByRole("button", { name: /^Continue$/ }).click();
  await expectReviewPayout(page, true);
  await checkWidths(page, "review step");

  await page.getByRole("button", { name: /^Submit application$/ }).click();
  await waitForUnderReview(page);
  await checkWidths(page, "PENDING status");
  await context.close();

  // Status cards: rejected, approved, suspended.
  const admin = await adminApi(playwright);
  try {
    const rejected = await createSubmittedSeller(playwright, "responsive-rejected");
    await rejectViaAdmin(admin, rejected.profileId, "Responsive rejection reason");
    const rejectedContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const rejectedPage = await rejectedContext.newPage();
    await loginBrowser(rejectedContext, rejected.account, "en");
    await gotoApply(rejectedPage);
    await expect(rejectedPage.getByText("Application rejected", { exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await checkWidths(rejectedPage, "REJECTED status");
    await rejectedContext.close();

    const approved = await createSubmittedSeller(playwright, "responsive-approved");
    await approveViaAdmin(admin, approved.profileId);
    const approvedContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const approvedPage = await approvedContext.newPage();
    await loginBrowser(approvedContext, approved.account, "en");
    await gotoApply(approvedPage);
    await expect(approvedPage.getByText("Approved", { exact: true }).first()).toBeVisible({
      timeout: 30_000,
    });
    await checkWidths(approvedPage, "APPROVED status");
    await approvedContext.close();

    const suspended = await createSubmittedSeller(playwright, "responsive-suspended");
    await approveViaAdmin(admin, suspended.profileId);
    await suspendViaAdmin(admin, suspended.profileId, "Responsive suspending");
    const suspendedContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const suspendedPage = await suspendedContext.newPage();
    await loginBrowser(suspendedContext, suspended.account, "en");
    await gotoApply(suspendedPage);
    await expect(suspendedPage.getByText("Suspended", { exact: true }).first()).toBeVisible({
      timeout: 30_000,
    });
    await checkWidths(suspendedPage, "SUSPENDED status");
    await suspendedContext.close();
  } finally {
    await admin.dispose();
    await api.dispose();
  }
});

test("P1. skipping payout stays Pending, does not block submission or create placeholder payout data", async ({
  page,
  playwright,
}) => {
  const account = await registerCustomer(playwright, { prefix: "p1" });
  const api = await userApi(playwright, account);
  const admin = await adminApi(playwright);
  try {
    await loginBrowser(page.context(), account, "en");
    await gotoApply(page);
    await fillWizardToPayout(page, api, {
      fullName: account.name,
      shopName: `P1 Shop ${suffix()}`,
    });

    await expectPayoutStepStatus(page, "Pending");
    await expect(page.locator("[data-payout-method]")).toHaveCount(0);
    await expect(page.getByText("No payout accounts yet.")).toBeVisible();

    await page.getByRole("button", { name: /^Skip for now$/ }).click();
    await expectReviewPayout(page, false);
    await page.getByRole("button", { name: /^Submit application$/ }).click();
    await waitForUnderReview(page);

    const submitted = await apiApplication(api);
    expect(submitted.status).toBe(200);
    expect(submitted.data?.status).toBe("PENDING");
    expect(submitted.data?.steps?.payout).toBe(false);
    expect(submitted.data?.currentStep).toBe("payout");
    const profileId = submitted.data!.id;
    const detail = await adminDetail(admin, profileId);
    expect(detail.payoutAccounts).toEqual([]);
    expect(detail.payoutAcknowledgedAt).toBeNull();

    // Admin review UI shows no placeholder payout rows.
    const adminContext = await page.context().browser()!.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const adminPage = await adminContext.newPage();
    await loginBrowser(adminContext, ADMIN, "en");
    await adminPage.goto(`${BASE}/admin/sellers/${profileId}`, {
      waitUntil: "networkidle",
    });
    await expect(adminPage.getByText("No payout accounts.", { exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await adminContext.close();
  } finally {
    await admin.dispose();
    await api.dispose();
  }
});

test("P2. a saved payout account marks the step Complete, is masked in wizard/review/admin and never exposes the raw number", async ({
  page,
  playwright,
}) => {
  const account = await registerCustomer(playwright, { prefix: "p2" });
  const api = await userApi(playwright, account);
  const admin = await adminApi(playwright);
  const rawNumber = "01812344321";
  try {
    await loginBrowser(page.context(), account, "en");
    await gotoApply(page);
    await fillWizardToPayout(page, api, {
      fullName: account.name,
      shopName: `P2 Shop ${suffix()}`,
    });

    const row = await addPayoutAccount(page, {
      method: "BKASH",
      name: "Primary Payout",
      number: rawNumber,
      makeDefault: true,
    });
    await expect(row).toContainText("****4321");
    await expect(row).toContainText("Default");
    await expect(page.locator("#payoutAccountNumber")).toHaveValue("");
    await expectPayoutStepStatus(page, "Complete");
    await expect(payoutCard(page)).not.toContainText(rawNumber);

    await page.getByRole("button", { name: /^Continue$/ }).click();
    await expectReviewPayout(page, true);
    const review = reviewCard(page);
    await expect(review).toContainText(/bKash .*Primary Payout .*\*\*\*\*4321/);
    await expect(review).not.toContainText(rawNumber);

    await page.getByRole("button", { name: /^Submit application$/ }).click();
    await waitForUnderReview(page);

    const submitted = await apiApplication(api);
    expect(submitted.status).toBe(200);
    expect(submitted.data?.steps?.payout).toBe(true);
    expect(submitted.data?.currentStep).toBe("review");
    expect(JSON.stringify(submitted.data)).not.toContain(rawNumber);
    const profileId = submitted.data!.id;

    const detail = await adminDetail(admin, profileId);
    expect(detail.payoutAccounts).toHaveLength(1);
    expect(detail.payoutAccounts[0]).toMatchObject({
      method: "BKASH",
      accountName: "Primary Payout",
      accountMasked: "****4321",
      isDefault: true,
    });
    expect(JSON.stringify(detail)).not.toContain(rawNumber);

    const adminContext = await page.context().browser()!.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const adminPage = await adminContext.newPage();
    await loginBrowser(adminContext, ADMIN, "en");
    await adminPage.goto(`${BASE}/admin/sellers/${profileId}`, {
      waitUntil: "networkidle",
    });
    await expect(adminPage.getByText(/bKash .*Primary Payout/).first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(adminPage.getByText("****4321").first()).toBeVisible();
    const adminText = await adminPage.locator("body").innerText();
    expect(adminText).not.toContain(rawNumber);
    await adminContext.close();
  } finally {
    await admin.dispose();
    await api.dispose();
  }
});

test("P3. going Back from Review and saving an account changes Pending to Complete", async ({
  page,
  playwright,
}) => {
  const account = await registerCustomer(playwright, { prefix: "p3" });
  const api = await userApi(playwright, account);
  try {
    await loginBrowser(page.context(), account, "en");
    await gotoApply(page);
    await fillWizardToPayout(page, api, {
      fullName: account.name,
      shopName: `P3 Shop ${suffix()}`,
    });

    await expectPayoutStepStatus(page, "Pending");
    await page.getByRole("button", { name: /^Skip for now$/ }).click();
    await expectReviewPayout(page, false);

    // Back returns to the payout step still Pending, then saving makes it Complete.
    await back(page);
    await expect(page.locator("#payoutMethod")).toBeVisible({ timeout: 30_000 });
    await expectPayoutStepStatus(page, "Pending");
    const row = await addPayoutAccount(page, {
      method: "NAGAD",
      name: "Back Added",
      number: "01912345678",
      makeDefault: true,
    });
    await expect(row).toContainText("****5678");
    await expectPayoutStepStatus(page, "Complete");

    await page.getByRole("button", { name: /^Continue$/ }).click();
    await expectReviewPayout(page, true);
    await expect(reviewCard(page)).toContainText(/Nagad .*Back Added .*\*\*\*\*5678/);
  } finally {
    await api.dispose();
  }
});

test("P4. removing the saved account changes Complete back to Pending and submits without payout data", async ({
  page,
  playwright,
}) => {
  const account = await registerCustomer(playwright, { prefix: "p4" });
  const api = await userApi(playwright, account);
  const admin = await adminApi(playwright);
  try {
    await loginBrowser(page.context(), account, "en");
    await gotoApply(page);
    await fillWizardToPayout(page, api, {
      fullName: account.name,
      shopName: `P4 Shop ${suffix()}`,
    });

    const row = await addPayoutAccount(page, {
      method: "BKASH",
      name: "Removed Later",
      number: "01812349999",
      makeDefault: true,
    });
    await expect(row).toContainText("****9999");
    await expectPayoutStepStatus(page, "Complete");
    await page.getByRole("button", { name: /^Continue$/ }).click();
    await expectReviewPayout(page, true);

    await back(page);
    await expect(page.locator("#payoutMethod")).toBeVisible({ timeout: 30_000 });
    const savedRow = page
      .locator('[data-payout-method="BKASH"]')
      .filter({ hasText: "Removed Later" });
    await savedRow.getByRole("button", { name: /^Delete$/ }).click();
    await expect(page.locator("[data-payout-method]")).toHaveCount(0);
    await expectPayoutStepStatus(page, "Pending");
    await expect(page.getByText("No payout accounts yet.")).toBeVisible();

    await page.getByRole("button", { name: /^Skip for now$/ }).click();
    await expectReviewPayout(page, false);
    await page.getByRole("button", { name: /^Submit application$/ }).click();
    await waitForUnderReview(page);

    const submitted = await apiApplication(api);
    expect(submitted.status).toBe(200);
    expect(submitted.data?.status).toBe("PENDING");
    expect(submitted.data?.steps?.payout).toBe(false);
    expect(submitted.data?.currentStep).toBe("payout");
    const detail = await adminDetail(admin, submitted.data!.id);
    expect(detail.payoutAccounts).toEqual([]);
    expect(detail.payoutAcknowledgedAt).toBeNull();
  } finally {
    await admin.dispose();
    await api.dispose();
  }
});

test("P5. Review derives payout status from the actual saved accounts, with validation and multi-account updates", async ({
  page,
  playwright,
}) => {
  const account = await registerCustomer(playwright, { prefix: "p5" });
  const api = await userApi(playwright, account);
  try {
    await loginBrowser(page.context(), account, "en");
    await gotoApply(page);
    await fillWizardToPayout(page, api, {
      fullName: account.name,
      shopName: `P5 Shop ${suffix()}`,
    });

    // Empty add shows field validation and creates no row.
    await page.getByRole("button", { name: /^Add account$/ }).click();
    await expect(page.getByText("Enter the account holder name")).toBeVisible();
    await expect(page.getByText("Enter the account number")).toBeVisible();
    await expect(page.locator("[data-payout-method]")).toHaveCount(0);
    await expectPayoutStepStatus(page, "Pending");

    // Invalid mobile number for a mobile-wallet method.
    await page.locator("#payoutMethod").selectOption("BKASH");
    await page.locator("#payoutAccountName").fill("Bad BKASH");
    await page.locator("#payoutAccountNumber").fill("12345");
    await page.getByRole("button", { name: /^Add account$/ }).click();
    await expect(
      page.getByText("Enter a valid Bangladeshi mobile number (01XXXXXXXXX)."),
    ).toBeVisible();
    await expect(page.locator("[data-payout-method]")).toHaveCount(0);

    // Rocket requires an 11-or-12-digit number.
    await page.locator("#payoutMethod").selectOption("ROCKET");
    await page.locator("#payoutAccountName").fill("Bad Rocket");
    await page.locator("#payoutAccountNumber").fill("0171234567");
    await page.getByRole("button", { name: /^Add account$/ }).click();
    await expect(
      page.getByText("Enter a Rocket number with 11 or 12 digits"),
    ).toBeVisible();
    await expect(page.locator("[data-payout-method]")).toHaveCount(0);

    // Two valid accounts: only the explicitly chosen default is default.
    const firstRow = await addPayoutAccount(page, {
      method: "BKASH",
      name: "Primary Account",
      number: "01798765432",
      makeDefault: true,
    });
    await expect(firstRow).toContainText("Default");
    await expect(firstRow).toContainText("****5432");
    await expectPayoutStepStatus(page, "Complete");

    const secondRow = await addPayoutAccount(page, {
      method: "NAGAD",
      name: "Backup Account",
      number: "01812344321",
      makeDefault: false,
    });
    await expect(secondRow).toContainText("****4321");
    await expect(secondRow.getByText("Default", { exact: true })).toHaveCount(0);
    await expect(firstRow.getByText("Default", { exact: true })).toBeVisible();
    await expect(page.locator("[data-payout-method]")).toHaveCount(2);
    await expect(payoutCard(page)).not.toContainText("01798765432");
    await expect(payoutCard(page)).not.toContainText("01812344321");

    await page.getByRole("button", { name: /^Continue$/ }).click();
    await expectReviewPayout(page, true);
    const review = reviewCard(page);
    await expect(review).toContainText(/bKash .*Primary Account .*\*\*\*\*5432/);
    await expect(review).toContainText(/Nagad .*Backup Account .*\*\*\*\*4321/);
    await expect(review).not.toContainText("01798765432");
    await expect(review).not.toContainText("01812344321");

    // Removing one of two accounts keeps the step Complete and updates Review.
    await back(page);
    await expect(page.locator("#payoutMethod")).toBeVisible({ timeout: 30_000 });
    await page
      .locator('[data-payout-method="BKASH"]')
      .filter({ hasText: "Primary Account" })
      .getByRole("button", { name: /^Delete$/ })
      .click();
    await expect(page.locator("[data-payout-method]")).toHaveCount(1);
    await expectPayoutStepStatus(page, "Complete");
    await page.getByRole("button", { name: /^Continue$/ }).click();
    await expectReviewPayout(page, true);
    const updatedReview = reviewCard(page);
    await expect(updatedReview).toContainText(/Nagad .*Backup Account .*\*\*\*\*4321/);
    await expect(updatedReview).not.toContainText("Primary Account");
    await expect(updatedReview).not.toContainText("bKash");
  } finally {
    await api.dispose();
  }
});

test("P6. rejected resubmission replaces saved payout accounts and removing them returns to Pending", async ({
  page,
  playwright,
}) => {
  const seller = await createSubmittedSeller(playwright, "payout-resubmit", {
    payoutAccounts: [
      {
        method: "BKASH",
        accountName: "Old Account",
        accountNumber: "01712345678",
        isDefault: true,
      },
    ],
  });
  const admin = await adminApi(playwright);
  const api = await userApi(playwright, seller.account);
  const oldShopStep = async () => {
    await next(page);
    await expect(page.locator("#shopName")).toHaveValue(seller.shopName, {
      timeout: 30_000,
    });
    await next(page);
    await expect(page.locator('[data-doc-type="NID_FRONT"]').first()).toBeVisible({
      timeout: 30_000,
    });
    await next(page);
    await expect(page.locator("#payoutMethod")).toBeVisible({ timeout: 30_000 });
  };

  try {
    const initial = await adminDetail(admin, seller.profileId);
    expect(initial.payoutAccounts).toHaveLength(1);
    expect(initial.payoutAccounts[0]).toMatchObject({
      method: "BKASH",
      accountName: "Old Account",
      accountMasked: "****5678",
    });

    // First cycle: remove the saved account -> resubmission has Pending payout.
    await rejectViaAdmin(admin, seller.profileId, "Update payout accounts");
    await loginBrowser(page.context(), seller.account, "en");
    await gotoApply(page);
    await expect(page.getByText("Application rejected", { exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await next(page);
    await expect(page.locator("#shopName")).toHaveValue(seller.shopName, {
      timeout: 30_000,
    });
    await next(page);
    await expect(page.locator('[data-doc-type="NID_FRONT"]').first()).toBeVisible({
      timeout: 30_000,
    });
    await next(page);
    await expect(page.locator("#payoutMethod")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("[data-payout-method]")).toHaveCount(0);
    await expectPayoutStepStatus(page, "Pending");

    await page.getByRole("button", { name: /^Skip for now$/ }).click();
    await expectReviewPayout(page, false);
    await page.getByRole("button", { name: /^Submit application$/ }).click();
    await waitForUnderReview(page);

    const withoutPayout = await apiApplication(api);
    expect(withoutPayout.status).toBe(200);
    expect(withoutPayout.data?.id).toBe(seller.profileId);
    expect(withoutPayout.data?.steps?.payout).toBe(false);
    const detailAfterRemoval = await adminDetail(admin, seller.profileId);
    expect(detailAfterRemoval.payoutAccounts).toEqual([]);

    // Second cycle: replace with a new account -> Complete with only the new row.
    await rejectViaAdmin(admin, seller.profileId, "Add a new payout account");
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText("Application rejected", { exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await oldShopStep();
    await expect(page.locator("[data-payout-method]")).toHaveCount(0);
    await expectPayoutStepStatus(page, "Pending");

    const newRow = await addPayoutAccount(page, {
      method: "NAGAD",
      name: "New Account",
      number: "01912345678",
      makeDefault: true,
    });
    await expect(newRow).toContainText("****5678");
    await expectPayoutStepStatus(page, "Complete");
    await page.getByRole("button", { name: /^Continue$/ }).click();
    await expectReviewPayout(page, true);
    await expect(reviewCard(page)).toContainText(/Nagad .*New Account .*\*\*\*\*5678/);
    await page.getByRole("button", { name: /^Submit application$/ }).click();
    await waitForUnderReview(page);

    const withNewPayout = await apiApplication(api);
    expect(withNewPayout.status).toBe(200);
    expect(withNewPayout.data?.id).toBe(seller.profileId);
    expect(withNewPayout.data?.steps?.payout).toBe(true);
    expect(withNewPayout.data?.currentStep).toBe("review");

    const replaced = await adminDetail(admin, seller.profileId);
    expect(replaced.id).toBe(seller.profileId);
    expect(replaced.status).toBe("PENDING");
    expect(replaced.payoutAccounts).toHaveLength(1);
    expect(replaced.payoutAccounts[0]).toMatchObject({
      method: "NAGAD",
      accountName: "New Account",
      accountMasked: "****5678",
      isDefault: true,
    });
    expect(JSON.stringify(replaced.payoutAccounts)).not.toContain("Old Account");
    expect(JSON.stringify(replaced.payoutAccounts)).not.toContain("BKASH");
    expect(JSON.stringify(replaced.payoutAccounts)).not.toContain("01912345678");
  } finally {
    await admin.dispose();
    await api.dispose();
  }
});

test("8. admin account sees the admin card and cannot open or submit the application", async ({
  browser,
  playwright,
}) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await loginBrowser(context, ADMIN, "en");
  await gotoApply(page);

  await expect(page.getByText("Admin accounts cannot apply", { exact: true })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText(/Seller applications belong to customer accounts/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Open admin panel" })).toHaveAttribute(
    "href",
    "/admin",
  );
  await expect(page.locator("#personalFullName")).toHaveCount(0);
  await expect(page.getByRole("tablist", { name: "Account access" })).toHaveCount(0);

  // The API also rejects admin submissions. Documents are uploaded as a
  // customer because admins are blocked from the upload endpoints too; the
  // role guard rejects the submit itself before any document handling.
  const admin = await adminApi(playwright);
  const customerAccount = await registerCustomer(playwright, { prefix: "admin-payload" });
  const customerApi = await userApi(playwright, customerAccount);
  const shopName = `Admin Shop ${suffix()}`;
  try {
    const payload = await prepareSubmissionPayload(
      customerApi,
      { name: "Admin Attempt", contactPhone: "01712345678" },
      { shopName },
    );
    const blocked = await admin.post("/api/v1/seller/application/submit", {
      data: payload,
    });
    await expectApiError(blocked, 403, ["ADMIN_CANNOT_PURCHASE", "FORBIDDEN_ROLE"]);
    const pending = await admin.get("/api/v1/admin/sellers?status=PENDING&limit=50");
    const rows = (await readApi<{ data: AdminSellerRow[] }>(pending)).data;
    expect(rows.some((row) => row.businessName === shopName)).toBe(false);
  } finally {
    await customerApi.dispose();
    await admin.dispose();
    await context.close();
  }
});
