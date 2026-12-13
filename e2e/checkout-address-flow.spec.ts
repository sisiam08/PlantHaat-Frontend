import { expect, test } from "@playwright/test";

import { BASE, BUYER, loginApi, loginBrowser, requireStack, SHOP } from "./part4-helpers";

test.setTimeout(300_000);
requireStack();

async function productForCheckout(
  api: import("@playwright/test").APIRequestContext,
) {
  const list = await api.get("/api/v1/products?q=Test&limit=50");
  const rows = (await list.json()).data as { slug: string; shop?: { name: string } }[];
  for (const row of rows) {
    if (row.shop?.name !== SHOP) continue;
    const detail = await api.get(`/api/v1/products/${row.slug}`);
    const data = (await detail.json()).data;
    const variant = (data.variants as { id: string; stockQty: number }[]).find(
      (entry) => entry.stockQty > 0,
    );
    if (variant) return { data, variant };
  }
  throw new Error(`No in-stock ${SHOP} product found`);
}

test("unverified customer can checkout with account name/phone, searchable address fields and preserved failures", async ({
  page,
  context,
  playwright,
}) => {
  await context.addCookies([
    { name: "NEXT_LOCALE", value: "en", domain: "localhost", path: "/" },
  ]);
  const buyerApi = await loginApi(playwright, BUYER);
  const buyerAddresses = (await (await buyerApi.get("/api/v1/addresses")).json()).data as {
    districtId: number;
    thanaId: string | null;
    district: { name: string; requiresThana?: boolean };
  }[];
  const buyerAddress = buyerAddresses[0];
  expect(buyerAddress).toBeTruthy();
  const product = await productForCheckout(buyerApi);

  const account = {
    email: `checkout_${Date.now()}@teststack.local`,
    password: "Str0ngPass1!",
    name: "Checkout Customer",
  };
  const customerApi = await playwright.request.newContext({
    baseURL: BASE,
    extraHTTPHeaders: { Origin: BASE },
  });
  const registered = await customerApi.post("/api/v1/auth/register", { data: account });
  expect(registered.ok(), await registered.text()).toBeTruthy();
  const me = await (await customerApi.get("/api/v1/auth/me")).json();
  expect(me.data.emailVerifiedAt).toBeNull();

  await loginBrowser(context, account, "en");
  await page.goto(`${BASE}/products/${product.data.slug}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /add to cart/i }).click();
  const badge = page.locator('header a[href="/cart"] span').last();
  await expect(badge).toHaveText("1");

  await page.goto(`${BASE}/checkout`, { waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: /add delivery address/i })).toBeVisible();
  await expect(page.locator("#districtId")).toHaveCount(0);
  await page.getByRole("button", { name: /add delivery address/i }).click();
  await expect(page.locator("#districtId")).toBeVisible();
  await expect(page.locator("#recipientName")).toHaveCount(0);
  await expect(page.locator("#phone")).toBeVisible();

  const districtBox = page.locator("#districtId");
  await districtBox.click();
  await districtBox.fill("zzzz");
  await expect(page.getByText(/No matching .*district found/i)).toBeVisible();
  await districtBox.fill(buyerAddress.district.name.slice(0, 3));
  await page.getByRole("option", { name: buyerAddress.district.name, exact: true }).click();
  await expect(districtBox).toHaveValue(buyerAddress.district.name);
  if (buyerAddress.thanaId) {
    const thanaBox = page.locator("#thanaId");
    await expect(thanaBox).toBeVisible({ timeout: 10_000 });
    const thana = (
      await (
        await customerApi.get(
          `${BASE}/api/v1/locations/thanas?districtId=${buyerAddress.districtId}`,
        )
      ).json()
    ).data.find((entry: { id: string }) => entry.id === buyerAddress.thanaId);
    await thanaBox.click();
    await thanaBox.fill(thana.name.slice(0, 2));
    await page.getByRole("option", { name: thana.name, exact: true }).click();
    await expect(thanaBox).toHaveValue(thana.name);
  }

  const phone = `019${Date.now().toString().slice(-8)}`;
  await page.locator("#phone").fill(phone);
  await page.locator("#area").fill("Mirpur");
  await page.locator("#addressLine").fill("House 9, Road 2");

  let failProfile = true;
  await page.route("**/api/v1/users/me", async (route) => {
    if (route.request().method() === "PATCH" && failProfile) {
      failProfile = false;
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "INTERNAL_ERROR", message: "failed" } }),
      });
      return;
    }
    await route.continue();
  });
  await page.getByRole("button", { name: /save address/i }).click();
  await expect(page.locator("#phone")).toHaveValue(phone);
  await expect(page.getByRole("alert").filter({ hasText: /temporary|save your changes/i })).toBeVisible();

  let failAddress = true;
  await page.route("**/api/v1/addresses", async (route) => {
    if (route.request().method() === "POST" && failAddress) {
      failAddress = false;
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "INTERNAL_ERROR", message: "failed" } }),
      });
      return;
    }
    await route.continue();
  });
  await page.getByRole("button", { name: /save address/i }).click();
  await expect(page.locator("#area")).toHaveValue("Mirpur");
  await expect(page.locator("#addressLine")).toHaveValue("House 9, Road 2");
  await expect(page.getByRole("alert").filter({ hasText: /temporary|save your changes/i })).toBeVisible();

  await page.getByRole("button", { name: /save address/i }).click();
  await expect(page.getByText("Checkout Customer").first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByRole("button", { name: /^edit$/i }).first()).toBeVisible();

  await page.getByRole("button", { name: /add new address/i }).click();
  await expect(page.locator("#phone")).toHaveCount(0);
  await expect(page.getByText(/Using your account phone/i)).toBeVisible();
  await page.getByRole("button", { name: /cancel/i }).click();

  const summary = page.locator("[data-checkout-summary]");
  await expect(summary).toContainText(product.data.name);
  await expect(summary).not.toContainText("Standard");
  await expect(summary).toContainText(/delivery/i);
  await expect(summary).not.toContainText(/choose a district/i);

  await page.getByRole("button", { name: /place order/i }).click();
  await expect(page).toHaveURL(/\/orders\//, { timeout: 30_000 });
  await expect(page.locator('header a[href="/cart"] span')).toHaveCount(0);

  await customerApi.dispose();
  await buyerApi.dispose();
});
