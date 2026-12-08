import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

import { BASE, SELLER, loginApi, loginBrowser, requireStack } from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(300_000);
requireStack();

const PLACEHOLDER = "public/placeholders/plant-placeholder.webp";

type SellerProduct = {
  id: string;
  name: string;
  slug: string;
  status: string;
  variants: { id: string; name: string; price: string; stockQty: number }[];
};

async function sellerProducts(api: APIRequestContext): Promise<SellerProduct[]> {
  const response = await api.get("/api/v1/seller/products");
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()).data as SellerProduct[];
}

async function productByName(api: APIRequestContext, name: string): Promise<SellerProduct> {
  const match = (await sellerProducts(api)).find((product) => product.name === name);
  if (!match) throw new Error(`Product not found: ${name}`);
  return match;
}

async function boot(page: Page) {
  await loginBrowser(page.context(), SELLER);
  await page.goto(`${BASE}/seller/products`, { waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("product-dialog")).toHaveCount(0);
}

async function openNew(page: Page) {
  await page.getByRole("button", { name: "Add product" }).first().click();
  await expect(page.getByTestId("product-dialog")).toBeVisible();
  await expect(page.locator("#categoryId")).toBeVisible();
}

async function openEdit(page: Page, id: string) {
  await page.goto(`${BASE}/seller/products?product=${encodeURIComponent(id)}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.getByTestId("product-dialog")).toBeVisible();
  await expect(page.locator("#name")).toBeVisible();
}

async function uploadPlaceholder(page: Page) {
  await page.locator("#image-upload").setInputFiles(PLACEHOLDER);
  await expect(page.locator("#product-images li img").first()).toBeVisible({
    timeout: 30_000,
  });
}

async function assertSectionNavigation(page: Page, productId: string) {
  await page.goto(`${BASE}/seller/products?product=${encodeURIComponent(productId)}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.getByTestId("product-dialog")).toBeVisible();
  await expect(page.getByTestId("product-form-scroll")).toBeVisible();
  await expect(page.getByTestId("product-form-footer")).toBeVisible();

  const footer = page.getByTestId("product-form-footer");
  const scroll = page.getByTestId("product-form-scroll");
  const initialFooter = (await footer.boundingBox())!.y;

  for (const id of [
    "product-details",
    "product-pricing",
    "product-images",
    "product-basics",
  ]) {
    const button = page.locator(`[aria-controls="${id}"]`);
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");

    const sectionBox = (await page.locator(`#${id}`).boundingBox())!;
    const scrollBox = (await scroll.boundingBox())!;
    const atBottom = await scroll.evaluate(
      (el) => el.scrollTop + el.clientHeight >= el.scrollHeight - 1,
    );
    if (atBottom) {
      expect(sectionBox.y).toBeGreaterThanOrEqual(scrollBox.y - 1);
      expect(sectionBox.y).toBeLessThanOrEqual(scrollBox.y + scrollBox.height - 1);
    } else {
      expect(sectionBox.y - scrollBox.y).toBeGreaterThanOrEqual(-1);
      expect(sectionBox.y - scrollBox.y).toBeLessThanOrEqual(16);
    }

    const footerBox = (await footer.boundingBox())!;
    expect(Math.abs(footerBox.y - initialFooter)).toBeLessThanOrEqual(1);
    expect(scrollBox.y + scrollBox.height).toBeLessThanOrEqual(footerBox.y + 1);
  }

  await scroll.hover();
  await page.mouse.wheel(0, 5000);
  await expect(page.locator('[aria-controls="product-images"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("#product-images")).toBeInViewport();

  await page.mouse.wheel(0, -5000);
  await expect(page.locator('[aria-controls="product-basics"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("#product-basics")).toBeInViewport();

  const footerAfter = (await footer.boundingBox())!;
  expect(Math.abs(footerAfter.y - initialFooter)).toBeLessThanOrEqual(1);
  await expect(footer).toBeVisible();
}

test("a simple plant is created with one image in one Save and appears on the storefront", async ({
  page,
}) => {
  const name = `E2E Simple Monstera ${Date.now()}`;
  await boot(page);
  await openNew(page);

  await page.locator("#categoryId").selectOption({ label: "Test Plants" });
  await page.locator("#name").fill(name);
  await page.locator("#description").fill("A simple browser-created plant.");
  await page.locator("#attr-plantType").selectOption({ label: "Foliage" });
  await page.locator("#attr-light").selectOption({ label: "Bright indirect light" });
  await page.locator("#attr-watering").selectOption({ label: "Weekly" });
  await page.locator("#attr-difficulty").selectOption({ label: "Easy" });
  await page.locator("#attr-careInstructions").fill("Water weekly and keep in bright indirect light.");
  await page.locator("#attr-petSafe").selectOption({ label: "Not sure" });

  await page.locator("#simple-price").fill("450");
  await page.locator("#simple-stock").fill("6");
  await uploadPlaceholder(page);

  await page.getByRole("button", { name: "Create product" }).click();
  await expect(page.getByText("Product published")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("product-dialog")).toHaveCount(0);

  await page.goto(`${BASE}/products?q=${encodeURIComponent(name)}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.getByText(name).first()).toBeVisible({ timeout: 30_000 });
});

test("the checklist appears when the image is missing, and cancel discards draft uploads", async ({
  page,
}) => {
  await boot(page);
  await openNew(page);
  await page.locator("#categoryId").selectOption({ label: "Test Generic" });
  await page.locator("#name").fill(`E2E checklist ${Date.now()}`);
  await page.locator("#description").fill("Checklist test.");
  await page.locator("#simple-price").fill("100");
  await page.locator("#simple-stock").fill("1");

  await page.getByRole("button", { name: "Create product" }).click();
  await expect(page.getByTestId("product-checklist")).toContainText("Add at least one image");
  await expect(page.getByTestId("product-checklist")).toBeVisible();
  await expect(page.getByTestId("product-dialog")).toBeVisible();

  await uploadPlaceholder(page);
  const discard = page.waitForRequest(
    (request) =>
      request.method() === "POST" &&
      request.url().includes("/uploads/drafts/discard"),
    { timeout: 30_000 },
  );
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByText("Discard unsaved changes?")).toBeVisible();
  await page.getByRole("button", { name: "Discard changes" }).click();
  await discard;
  await expect(page.getByTestId("product-dialog")).toHaveCount(0);
});

test("Escape asks before discarding an unsaved edit", async ({ page, playwright }) => {
  await boot(page);
  const products = await sellerProducts(await loginApi(playwright, SELLER));
  const target = products[0];
  await openEdit(page, target.id);

  await page.locator("#name").fill(`${target.name} edited`);
  await page.keyboard.press("Escape");
  await expect(page.getByText("Discard unsaved changes?")).toBeVisible();
  await page.getByRole("button", { name: "Keep editing" }).click();
  await expect(page.getByTestId("product-dialog")).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Discard changes" }).click();
});

test("browser Back asks before discarding an unsaved edit", async ({ page, playwright }) => {
  await boot(page);
  const products = await sellerProducts(await loginApi(playwright, SELLER));
  const target = products[0];
  await page.getByText(target.name, { exact: true }).first().click();
  await expect(page.getByTestId("product-dialog")).toBeVisible();
  await expect(page).toHaveURL(/product=/);

  await page.locator("#name").fill(`${target.name} back-edited`);
  await page.waitForTimeout(300);
  await page.evaluate(() => window.history.back());
  await expect(page.getByText("Discard unsaved changes?")).toBeVisible();
  await expect(page).toHaveURL(/product=/);
  await page.getByRole("button", { name: "Discard changes" }).click();
  await expect(page.getByTestId("product-dialog")).toHaveCount(0);
});

test("deactivate and activate from the list asks for confirmation", async ({ page }) => {
  await boot(page);
  await page.getByRole("button", { name: "Deactivate", exact: true }).first().click();
  await expect(page.getByText("Deactivate this product?")).toBeVisible();
  await page.getByRole("button", { name: "Deactivate product" }).click();
  await expect(page.getByText("Product status updated")).toBeVisible({ timeout: 20_000 });

  await page.getByRole("button", { name: "Activate", exact: true }).first().click();
  await expect(page.getByText("Activate this product?")).toBeVisible();
  await page.getByRole("button", { name: "Activate product" }).click();
  await expect(page.getByText("Product status updated")).toBeVisible({ timeout: 20_000 });
});

test("old product routes open the dialog at the list URL", async ({ page }) => {
  await boot(page);
  await page.goto(`${BASE}/seller/products/new`, { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/product=new/);
  await expect(page.getByTestId("product-dialog")).toBeVisible();
  await page.keyboard.press("Escape");
});

test("the editor is axe clean with no overflow at 360 in Bangla", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    const text = message.text();
    if (
      message.type() === "error" &&
      !text.includes("cdn.test") &&
      !text.includes("status of 403")
    ) {
      errors.push(text);
    }
  });
  page.on("pageerror", (error) => errors.push(error.message));

  await page.setViewportSize({ width: 360, height: 800 });
  await page.context().addCookies([
    { name: "NEXT_LOCALE", value: "bn", domain: "localhost", path: "/" },
  ]);
  await loginBrowser(page.context(), SELLER, "bn");
  await page.goto(`${BASE}/seller/products?product=new`, { waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("product-dialog")).toBeVisible();
  await expect(page.locator("#categoryId")).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);

  const results = await new AxeBuilder({ page })
    .include('[data-testid="product-dialog"]')
    .analyze();
  expect(
    results.violations.map((violation) => ({
      id: violation.id,
      nodes: violation.nodes.length,
    })),
  ).toEqual([]);
  expect(errors).toEqual([]);
});

test("a pot with colour options is created and edited inline with one Save", async ({
  page,
  playwright,
}) => {
  const name = `E2E Terracotta Pot ${Date.now()}`;
  await boot(page);
  await openNew(page);

  await page.locator("#categoryId").selectOption({ label: "Test Pots" });
  await page.locator("#name").fill(name);
  await page.locator("#description").fill("A pot with colour options.");
  await page.locator("#attr-containerType").selectOption({ label: "Pot" });
  await page.locator("#attr-shape").selectOption({ label: "Round" });

  const optionsSwitch = page.locator("#has-options");
  await optionsSwitch.click();
  await expect(optionsSwitch).toHaveAttribute("aria-checked", "true");

  const rows = page.locator("#product-pricing tbody tr");
  await expect(rows).toHaveCount(1);
  await page.locator("#variant-0-material").selectOption({ label: "Clay or terracotta" });
  await page.locator("#variant-0-colour").fill("Terracotta");
  await page.locator("#variant-price-0").fill("500");
  await page.locator("#variant-stock-0").fill("3");

  await page.getByRole("button", { name: "Add option" }).click();
  await expect(rows).toHaveCount(2);
  await page.locator("#variant-1-material").selectOption({ label: "Plastic" });
  await page.locator("#variant-1-colour").fill("White");
  await page.locator("#variant-price-1").fill("700");
  await page.locator("#variant-stock-1").fill("4");

  await uploadPlaceholder(page);
  await page.getByRole("button", { name: "Create product" }).click();
  await expect(page.getByText("Product published")).toBeVisible({ timeout: 30_000 });

  const created = await productByName(await loginApi(playwright, SELLER), name);
  expect(created.variants).toHaveLength(2);

  await openEdit(page, created.id);
  await expect(page.locator("#product-pricing tbody tr")).toHaveCount(2);
  await page.locator("#variant-price-1").fill("777");
  await page.locator("#variant-stock-1").fill("9");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Product saved")).toBeVisible({ timeout: 30_000 });

  const refreshed = await productByName(await loginApi(playwright, SELLER), name);
  const edited = refreshed.variants.find((variant) => variant.price === "777");
  expect(edited?.stockQty).toBe(9);
});

test("section navigation keeps one scroll container and a stable footer at every viewport", async ({
  page,
  playwright,
}) => {
  await boot(page);
  const products = await sellerProducts(await loginApi(playwright, SELLER));
  const target = products[0];
  expect(target).toBeTruthy();

  for (const width of [1440, 1280, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await assertSectionNavigation(page, target.id);
  }
});

test("section navigation and footer stay stable in Bangla at 360", async ({ page, playwright }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await loginBrowser(page.context(), SELLER, "bn");
  const products = await sellerProducts(await loginApi(playwright, SELLER));
  const target = products[0];
  expect(target).toBeTruthy();

  await assertSectionNavigation(page, target.id);
  await expect(page.getByTestId("product-section-nav")).toHaveAttribute(
    "aria-label",
    "পণ্যের বিভাগসমূহ",
  );
});

test("validation errors stay visible and the footer does not move", async ({ page }) => {
  await boot(page);
  await openNew(page);

  const footer = page.getByTestId("product-form-footer");
  const initialFooter = (await footer.boundingBox())!.y;

  await page.getByRole("button", { name: "Create product" }).click();
  await expect(page.getByTestId("product-checklist")).toBeVisible();

  const category = page.locator("#categoryId");
  await expect(category).toBeFocused();
  await expect(category).toBeInViewport();

  const footerAfter = (await footer.boundingBox())!;
  expect(Math.abs(footerAfter.y - initialFooter)).toBeLessThanOrEqual(1);
  await expect(footer).toBeVisible();
});

