import { expect, test } from "@playwright/test";

import { BASE, requireStack } from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);
requireStack();

async function productWithStock(
  request: import("@playwright/test").APIRequestContext,
  skip = 0,
) {
  const list = await request.get(`${BASE}/api/v1/products?limit=40`);
  const rows = (await list.json()).data as { slug: string }[];
  let found = 0;
  for (const row of rows) {
    const detail = await request.get(`${BASE}/api/v1/products/${row.slug}`);
    const data = (await detail.json()).data;
    const variant = (data.variants as { id: string; stockQty: number; name: string; sizeLabel?: string; price: string }[])
      .find((entry) => entry.stockQty > 0);
    if (!variant) continue;
    if (found < skip) {
      found += 1;
      continue;
    }
    return { product: data, variant };
  }
  throw new Error("No in-stock product found");
}

function guestLine(
  data: { name: string; slug: string; imageUrl?: string | null; shop?: { id: string; name: string }; shopId?: string },
  variant: { id: string; name: string; sizeLabel?: string; price: string },
  quantity: number,
) {
  return {
    variantId: variant.id,
    quantity,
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

test("guest cart badge counts distinct lines through add, quantity and remove; district search updates quote", async ({
  page,
  context,
  request,
}) => {
  await context.addCookies([
    { name: "NEXT_LOCALE", value: "en", domain: "localhost", path: "/" },
  ]);
  const first = await productWithStock(request);
  const second = await productWithStock(request, 1);
  await page.addInitScript(
    (seed) => localStorage.setItem("ph_guest_cart_v1", JSON.stringify(seed)),
    [guestLine(first.product, first.variant, 3), guestLine(second.product, second.variant, 5)],
  );

  await page.goto(`${BASE}/cart`, { waitUntil: "networkidle" });
  const badge = page.locator('header a[href="/cart"] span').last();
  await expect(badge).toHaveText("2");

  const plus = page.locator('button[aria-label*="ncrease"]').first();
  await plus.click();
  await expect(badge).toHaveText("2");

  await page.getByRole("button", { name: "Remove" }).first().click();
  await expect(badge).toHaveText("1");

  const districts = await (await request.get(`${BASE}/api/v1/locations/districts`)).json();
  const district = (districts.data as { id: number; name: string; requiresThana?: boolean }[])[0];
  expect(district).toBeTruthy();

  const districtBox = page.locator("#guest-district");
  await expect(districtBox).toBeVisible();
  await districtBox.click();
  await districtBox.fill("zzzz");
  await expect(page.getByText(/No matching delivery district found/i)).toBeVisible();
  await districtBox.fill(district.name.slice(0, 3));
  await page.getByRole("option", { name: district.name, exact: true }).click();
  await expect(districtBox).toHaveValue(district.name);

  if (district.requiresThana) {
    const thanas = await (
      await request.get(`${BASE}/api/v1/locations/thanas?districtId=${district.id}`)
    ).json();
    const thana = (thanas.data as { id: string; name: string }[])[0];
    const thanaBox = page.locator("#guest-thana");
    await expect(thanaBox).toBeVisible({ timeout: 10_000 });
    await thanaBox.click();
    await thanaBox.fill(thana.name.slice(0, 2));
    await page.getByRole("option", { name: thana.name, exact: true }).click();
    await expect(thanaBox).toHaveValue(thana.name);
  }

  await expect(page.getByText("Delivery", { exact: true }).first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(
    page.locator("p").filter({ hasText: /select a district/i }),
  ).toHaveCount(0);

  await page.getByRole("button", { name: "Remove" }).first().click();
  await expect(page.locator('header a[href="/cart"] span')).toHaveCount(0);
});
