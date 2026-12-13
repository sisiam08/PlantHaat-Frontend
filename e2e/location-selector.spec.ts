import { expect, test, type BrowserContext } from "@playwright/test";

import { BASE, BUYER, loginBrowser, requireStack } from "./part4-helpers";

test.setTimeout(240_000);
requireStack();

async function ensureCart(context: BrowserContext) {
  const products = (await (await context.request.get(`${BASE}/api/v1/products?limit=10`)).json())
    .data as { slug: string }[];
  let variantId = "";
  for (const product of products) {
    const detail = (
      await (await context.request.get(`${BASE}/api/v1/products/${product.slug}`)).json()
    ).data as { variants: { id: string; stockQty: number }[] };
    const variant = detail.variants.find((entry) => entry.stockQty > 0);
    if (variant) {
      variantId = variant.id;
      break;
    }
  }
  expect(variantId).toBeTruthy();
  await context.request.delete(`${BASE}/api/v1/cart`, { headers: { origin: BASE } });
  await context.request.put(`${BASE}/api/v1/cart/items`, {
    data: { variantId, quantity: 1 },
    headers: { origin: BASE },
  });
}

for (const width of [1280, 390]) {
  test(`district and thana are single searchable comboboxes at ${width}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    await loginBrowser(context, BUYER, "en");
    await ensureCart(context);
    const page = await context.newPage();
    await page.goto(`${BASE}/checkout`, { waitUntil: "networkidle" });
    await page
      .getByRole("button", { name: /add new address|add delivery address/i })
      .first()
      .click();

    // One input per field; no separate search input or native select.
    const district = page.getByRole("combobox", { name: /^District$/ });
    await expect(district).toHaveCount(1);
    expect(await page.getByRole("searchbox").count()).toBe(0);

    // Empty + focus shows all districts.
    await district.click();
    const districtList = page.getByRole("listbox", { name: /^District$/ });
    expect(await districtList.getByRole("option").count()).toBeGreaterThan(1);

    // Partial typing filters the same control.
    await district.fill("dha");
    await expect(districtList.getByRole("option", { name: "Dhaka", exact: true })).toBeVisible();
    await districtList.getByRole("option", { name: "Dhaka", exact: true }).click();
    await expect(district).toHaveValue("Dhaka");

    // Bangla search text also matches.
    await district.click();
    await district.fill("ঢাকা");
    await expect(districtList.getByRole("option", { name: "Dhaka", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");

    // Thana depends on the selected district: empty focus shows all thanas.
    const thana = page.getByRole("combobox", { name: /^Thana$/ });
    await expect(thana).toBeVisible();
    await thana.click();
    const thanaList = page.getByRole("listbox", { name: /^Thana$/ });
    expect(await thanaList.getByRole("option").count()).toBeGreaterThan(1);
    await thana.fill("mir");
    await expect(thanaList.getByRole("option", { name: /Mirpur/i }).first()).toBeVisible();
    await thanaList.getByRole("option", { name: /Mirpur/i }).first().click();
    await expect(thana).toHaveValue(/Mirpur/i);

    // Changing district clears the thana.
    await district.click();
    await district.fill("syl");
    await districtList.getByRole("option", { name: "Sylhet", exact: true }).click();
    await expect(page.getByRole("combobox", { name: /^Thana$/ })).toHaveCount(0);

    await page.screenshot({ path: test.info().outputPath(`location-${width}.png`) });
    await context.close();
  });
}
