import { expect, test } from "@playwright/test";

import { ADMIN, BASE, loginApi, loginBrowser, requireStack } from "./part4-helpers";
import { verificationToken } from "./seller-fixtures";

test.describe.configure({ mode: "serial" });
test.setTimeout(300_000);
requireStack();

function customerAccount() {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  return {
    email: `customer_transition_${suffix}@teststack.local`,
    password: "Str0ngPass1!",
    name: `Transition Customer ${suffix}`,
    shopName: `Transition Shop ${suffix}`,
  };
}

test("an existing customer gains immediate seller access after approval without re-login", async ({
  browser,
  playwright,
}) => {
  const account = customerAccount();
  const api = await playwright.request.newContext({
    baseURL: BASE,
    extraHTTPHeaders: { Origin: BASE },
  });
  const registered = await api.post("/api/v1/auth/register", {
    data: { email: account.email, password: account.password, name: account.name },
  });
  expect(registered.ok(), await registered.text()).toBeTruthy();
  await expect.poll(() => verificationToken(account.email), { timeout: 20_000 }).not.toBeNull();
  const token = verificationToken(account.email);
  expect(token).toBeTruthy();
  const verified = await api.post("/api/v1/auth/verify-email", {
    data: { token },
  });
  expect(verified.ok(), await verified.text()).toBeTruthy();
  await api.dispose();

  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await loginBrowser(context, { email: account.email, password: account.password }, "en");
  const page = await context.newPage();
  const request = context.request;
  const headers = { Origin: BASE };

  const started = await request.post(`${BASE}/api/v1/seller/application/start`, { headers });
  expect(started.ok(), await started.text()).toBeTruthy();
  const profileId = (await started.json()).data.id as string;

  const personal = await request.patch(`${BASE}/api/v1/seller/application/personal`, {
    headers,
    data: {
      fullName: account.name,
      contactPhone: "01712345678",
      businessAddress: "House 1, Mirpur, Dhaka",
    },
  });
  expect(personal.ok(), await personal.text()).toBeTruthy();

  const districtsResponse = await request.get(`${BASE}/api/v1/locations/districts`);
  const districts = (await districtsResponse.json()).data as {
    id: number;
    requiresThana?: boolean;
  }[];
  const district = districts.find((entry) => !entry.requiresThana) ?? districts[0];
  expect(district).toBeTruthy();
  let thanaId: string | undefined;
  if (district.requiresThana) {
    const thanasResponse = await request.get(
      `${BASE}/api/v1/locations/thanas?districtId=${district.id}`,
    );
    const thanas = (await thanasResponse.json()).data as {
      id: string;
      selectableByCustomer: boolean;
    }[];
    thanaId = thanas.find((entry) => entry.selectableByCustomer !== false)?.id;
    expect(thanaId).toBeTruthy();
  }

  const shop = await request.patch(`${BASE}/api/v1/seller/application/shop`, {
    headers,
    data: {
      shopName: account.shopName,
      shopPhone: "01812345678",
      shopDescription: "Safe customer-to-seller browser test shop.",
      pickupDistrictId: district.id,
      ...(thanaId ? { pickupThanaId: thanaId } : {}),
      shopAddress: "Test pickup address",
    },
  });
  expect(shop.ok(), await shop.text()).toBeTruthy();

  for (const type of ["NID_FRONT", "NID_BACK"] as const) {
    const upload = await request.post(`${BASE}/api/v1/uploads/documents`, {
      headers,
      multipart: {
        file: {
          name: `${type}.pdf`,
          mimeType: "application/pdf",
          buffer: Buffer.from("%PDF-1.4\n% customer transition test\n"),
        },
      },
    });
    expect(upload.ok(), await upload.text()).toBeTruthy();
    const fileKey = (await upload.json()).data.key as string;
    const attached = await request.post(`${BASE}/api/v1/seller/application/documents`, {
      headers,
      data: { type, fileKey },
    });
    expect(attached.ok(), await attached.text()).toBeTruthy();
  }

  const payout = await request.post(`${BASE}/api/v1/seller/application/payout/acknowledge`, {
    headers,
  });
  expect(payout.ok(), await payout.text()).toBeTruthy();
  const submitted = await request.post(`${BASE}/api/v1/seller/application/submit`, { headers });
  expect(submitted.ok(), await submitted.text()).toBeTruthy();

  // Still a customer: seller operations are forbidden and the seller dashboard
  // redirects away (the proxy may rotate the customer session).
  const pendingOrders = await request.get(`${BASE}/api/v1/seller/orders`, { headers });
  expect(pendingOrders.status()).toBe(403);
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
