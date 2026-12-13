import { expect, test, type Page } from "@playwright/test";

import { BASE, BUYER, loginBrowser, requireStack } from "./part4-helpers";

test.setTimeout(300_000);
requireStack();

async function chooseLocation(page: Page, name: RegExp, typed: string | null, option: string | null) {
  const box = page.getByRole("combobox", { name });
  await box.click();
  if (typed) {
    await box.fill(typed);
    await page.getByRole("option", { name: option! , exact: true }).click();
  }
}

test("checkout Edit opens the same address prefilled and updates it without duplicating", async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await loginBrowser(context, BUYER, "en");

  // Ensure the cart has a line so checkout renders.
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

  const page = await context.newPage();
  await page.goto(`${BASE}/checkout`, { waitUntil: "networkidle" });
  const countAddresses = () => page.locator('input[name="address"]').count();
  const before = await countAddresses();

  // Add a new address in a district that does not require a thana.
  await page.getByRole("button", { name: /add new address|add delivery address/i }).first().click();
  const phoneField = page.getByRole("textbox", { name: /^Mobile number/ });
  if ((await phoneField.count()) > 0) await phoneField.fill("01712345678");
  await chooseLocation(page, /^District$/, "syl", "Sylhet");
  const uniqueArea = `Area ${Date.now()}`;
  await page.getByRole("textbox", { name: /^Area/ }).fill(uniqueArea);
  await page.getByRole("textbox", { name: /^Address line/ }).fill("House 42, Test Road");
  await page.getByRole("button", { name: /save address/i }).click();
  await expect(page.getByText(uniqueArea)).toBeVisible({ timeout: 20_000 });
  const afterAdd = await countAddresses();
  expect(afterAdd).toBe(before + 1);

  // Edit the address we just added: the form must be prefilled.
  const card = page.locator("[data-section-card]", { hasText: uniqueArea }).first();
  await card.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("combobox", { name: /^District$/ })).toHaveValue("Sylhet");
  await expect(page.getByRole("textbox", { name: /^Area/ })).toHaveValue(uniqueArea);
  await expect(page.getByRole("textbox", { name: /^Address line/ })).toHaveValue(
    "House 42, Test Road",
  );

  // Changing district clears the previous thana; Dhaka requires a new thana.
  await chooseLocation(page, /^District$/, "dha", "Dhaka");
  const thana = page.getByRole("combobox", { name: /^Thana$/ });
  await expect(thana).toBeVisible({ timeout: 20_000 });
  await expect(thana).toHaveValue("");
  await thana.click();
  const thanaList = page.getByRole("listbox", { name: /^Thana$/ });
  await expect(thanaList.getByRole("option").first()).toBeVisible({ timeout: 20_000 });
  await thanaList.getByRole("option").first().click();

  const editedArea = `${uniqueArea} edited`;
  await page.getByRole("textbox", { name: /^Area/ }).fill(editedArea);
  await page.getByRole("button", { name: /save address/i }).click();
  await expect(page.getByText(editedArea)).toBeVisible({ timeout: 20_000 });

  // Update, not create: the address count is unchanged.
  const afterEdit = await countAddresses();
  expect(afterEdit).toBe(afterAdd);
  const editedCard = page.locator("[data-section-card]", { hasText: editedArea }).first();
  await expect(editedCard.locator('input[name="address"]')).toBeChecked();

  // Persistence after reload.
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByText(editedArea)).toBeVisible({ timeout: 20_000 });
  expect(await countAddresses()).toBe(afterEdit);
  await expect(
    page.locator("[data-section-card]", { hasText: editedArea }).first().locator('input[name="address"]'),
  ).toBeChecked();

  await context.close();
});
