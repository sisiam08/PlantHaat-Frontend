import { expect, test } from "@playwright/test";

import { ADMIN, BASE, loginApi, loginBrowser, requireStack } from "./part4-helpers";
import {
  prepareSubmissionPayload,
  registerCustomer,
  sellerApiContext,
} from "./seller-fixtures";

test.describe.configure({ mode: "serial" });
test.setTimeout(300_000);
requireStack();

test("an existing customer gains immediate seller access after approval without re-login", async ({
  browser,
  playwright,
}) => {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const account = await registerCustomer(playwright, {
    prefix: "customer_transition",
    name: `Transition Customer ${suffix}`,
  });
  const shopName = `Transition Shop ${suffix}`;

  const api = await sellerApiContext(playwright);
  const login = await api.post("/api/v1/auth/login", {
    data: { email: account.email, password: account.password },
  });
  expect(login.ok(), await login.text()).toBeTruthy();
  const payload = await prepareSubmissionPayload(api, account, {
    shopName,
    shopDescription: "Safe customer-to-seller browser test shop.",
    businessAddress: "House 1, Mirpur, Dhaka",
  });
  const submitted = await api.post("/api/v1/seller/application/submit", { data: payload });
  expect(submitted.ok(), await submitted.text()).toBeTruthy();
  const profileId = (await submitted.json()).data.id as string;
  expect(profileId).toBeTruthy();

  // Still a customer: seller operations are forbidden.
  const pendingOrders = await api.get("/api/v1/seller/orders");
  expect(pendingOrders.status()).toBe(403);
  await api.dispose();

  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await loginBrowser(context, { email: account.email, password: account.password }, "en");
  const page = await context.newPage();
  await page.goto(`${BASE}/seller/dashboard`, { waitUntil: "domcontentloaded" });
  await expect(page).not.toHaveURL(/\/seller\/dashboard/);

  const admin = await loginApi(playwright, ADMIN);
  const approved = await admin.post(`/api/v1/admin/sellers/${profileId}/approve`, {
    headers: { Origin: BASE },
  });
  expect(approved.ok(), await approved.text()).toBeTruthy();
  await admin.dispose();

  // The same browser session must reach the seller dashboard without a re-login.
  await page.goto(`${BASE}/seller/dashboard`, { waitUntil: "networkidle" });
  await expect(page).toHaveURL(/\/seller\/dashboard/);
  await expect(
    page.getByRole("heading", { name: /seller dashboard/i }),
  ).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("seller-unverified-dialog")).toHaveCount(0);
  await expect(page.locator('nav a[href="/seller/products"]')).toBeVisible();

  await context.close();
});
