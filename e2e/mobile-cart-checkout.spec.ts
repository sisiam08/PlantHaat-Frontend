import { expect, test } from "@playwright/test";

import { BASE, BUYER, loginApi, loginBrowser, productFor, requireStack, SHOP } from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(300_000);
requireStack();

const widths = [360, 390] as const;

type TestProduct = {
  name: string;
  slug: string;
  imageUrl?: string | null;
  shop?: { id: string; name: string };
  shopId?: string;
  variants: { id: string; stockQty: number; name: string; sizeLabel?: string; price: string }[];
};

async function testProduct(api: import("@playwright/test").APIRequestContext) {
  const product = (await productFor(api, SHOP)) as unknown as TestProduct;
  const variant = product.variants.find((entry) => entry.stockQty > 0);
  if (!variant) throw new Error("No in-stock test product");
  return { product, variant };
}

function guestLine(
  data: { name: string; slug: string; imageUrl?: string | null; shop?: { id: string; name: string }; shopId?: string },
  variant: { id: string; name: string; sizeLabel?: string; price: string },
) {
  return {
    variantId: variant.id,
    quantity: 2,
    snapshot: {
      productName: data.name,
      variantName: variant.sizeLabel || variant.name,
      slug: data.slug,
      priceDisplay: `?${variant.price}`,
      unitPrice: variant.price,
      imageUrl: data.imageUrl ?? null,
      shopName: data.shop?.name ?? null,
      shopId: data.shop?.id ?? data.shopId ?? null,
    },
  };
}

for (const width of widths) {
  test(`mobile ${width}: cart search, manual selection, delivery quote and badge`, async ({
    page,
    context,
    playwright,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await context.addCookies([
      { name: "NEXT_LOCALE", value: "en", domain: "localhost", path: "/" },
    ]);
    const buyerApi = await loginApi(playwright, BUYER);
    const { product, variant } = await testProduct(buyerApi);
    await page.addInitScript(
      (seed) => localStorage.setItem("ph_guest_cart_v1", JSON.stringify(seed)),
      [guestLine(product, variant)],
    );
    await page.goto(`${BASE}/cart`, { waitUntil: "networkidle" });

    const badge = page.locator('header a[href="/cart"] span').last();
    await expect(badge).toHaveText("1");
    const districtBox = page.locator("#guest-district");
    await expect(districtBox).toBeVisible();
    await districtBox.click();
    await districtBox.fill("zzzz");
    await expect(page.getByText(/No matching delivery district found/i)).toBeVisible();

    const districts = await (await buyerApi.get("/api/v1/locations/districts")).json();
    const district = (districts.data as { id: number; name: string; requiresThana?: boolean }[])[0];
    await districtBox.fill(district.name.slice(0, 3));
    await page.getByRole("option", { name: district.name, exact: true }).click();
    await expect(districtBox).toHaveValue(district.name);
    if (district.requiresThana) {
      const thanaBox = page.locator("#guest-thana");
      await expect(thanaBox).toBeVisible({ timeout: 10_000 });
      const thanas = await (
        await buyerApi.get(`/api/v1/locations/thanas?districtId=${district.id}`)
      ).json();
      const thana = (thanas.data as { id: string; name: string }[])[0];
      await thanaBox.click();
      await thanaBox.fill(thana.name.slice(0, 2));
      await page.getByRole("option", { name: thana.name, exact: true }).click();
      await expect(thanaBox).toHaveValue(thana.name);
    }
    await expect(page.getByText("Delivery", { exact: true }).first()).toBeVisible({
      timeout: 30_000,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);

    await page.locator('button[aria-label*="ncrease"]').first().click();
    await expect(badge).toHaveText("1");
    await page.getByRole("button", { name: "Remove" }).first().click();
    await expect(page.locator('header a[href="/cart"] span')).toHaveCount(0);
    await buyerApi.dispose();
  });
}

for (const width of widths) {
  test(`mobile ${width}: no-address checkout reveal, validation, search, quote and order summary`, async ({
    browser,
    playwright,
  }) => {
    const buyerApi = await loginApi(playwright, BUYER);
    const buyerAddresses = (await (await buyerApi.get("/api/v1/addresses")).json()).data as {
      districtId: number;
      thanaId: string | null;
      district: { name: string };
    }[];
    const buyerAddress = buyerAddresses[0];
    const { product, variant } = await testProduct(buyerApi);

    const account = {
      email: `mobile_${width}_${Date.now()}@teststack.local`,
      password: "Str0ngPass1!",
      name: "Mobile Checkout",
    };
    const customerApi = await playwright.request.newContext({
      baseURL: BASE,
      extraHTTPHeaders: { Origin: BASE },
    });
    const registered = await customerApi.post("/api/v1/auth/register", { data: account });
    expect(registered.ok(), await registered.text()).toBeTruthy();

    const context = await browser.newContext({ viewport: { width, height: 900 } });
    await loginBrowser(context, account, "en");
    const page = await context.newPage();
    const cartAdd = await context.request.put(`${BASE}/api/v1/cart/items`, {
      data: { variantId: variant.id, quantity: 1 },
      headers: { origin: BASE },
    });
    expect(cartAdd.ok(), await cartAdd.text()).toBeTruthy();

    await page.goto(`${BASE}/checkout`, { waitUntil: "networkidle" });
    const add = page.getByRole("button", { name: /add delivery address/i });
    await expect(add).toBeVisible();
    await expect(page.locator("#districtId")).toHaveCount(0);
    await add.click();
    await expect(page.locator("#districtId")).toBeVisible();
    await expect(page.locator("#recipientName")).toHaveCount(0);
    await page.getByRole("button", { name: /cancel/i }).click();
    await expect(page.locator("#districtId")).toHaveCount(0);
    await add.click();

    await page.getByRole("button", { name: /save address/i }).click();
    await expect(page.getByText(/enter|required|choose/i).first()).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.locator("#districtId")).toBeVisible();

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
      const thanas = await (
        await customerApi.get(
          `${BASE}/api/v1/locations/thanas?districtId=${buyerAddress.districtId}`,
        )
      ).json();
      const thana = thanas.data.find(
        (entry: { id: string }) => entry.id === buyerAddress.thanaId,
      );
      await thanaBox.click();
      await thanaBox.fill(thana.name.slice(0, 2));
      await page.getByRole("option", { name: thana.name, exact: true }).click();
      await expect(thanaBox).toHaveValue(thana.name);
    }
    await page.locator("#phone").fill(`019${Date.now().toString().slice(-8)}`);
    await page.locator("#area").fill("Mirpur");
    await page.locator("#addressLine").fill("House 4, Road 3");
    await page.getByRole("button", { name: /save address/i }).click();
    await expect(page.getByText("Mobile Checkout").first()).toBeVisible({ timeout: 30_000 });

    const summary = page.locator("[data-checkout-summary]");
    await expect(summary).toContainText(product.name);
    await expect(summary).not.toContainText("Standard");
    await expect(summary).toContainText(/delivery/i);
    await expect(summary).not.toContainText(/choose a district/i);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);

    await page.getByRole("button", { name: /place order/i }).first().click();
    await expect(page).toHaveURL(/\/orders\//, { timeout: 30_000 });
    await expect(page.locator('header a[href="/cart"] span')).toHaveCount(0);

    await context.close();
    await customerApi.dispose();
    await buyerApi.dispose();
  });
}
