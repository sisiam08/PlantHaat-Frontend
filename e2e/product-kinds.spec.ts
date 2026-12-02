import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { ADMIN, BASE, API, SELLER, loginApi, loginBrowser, requireStack } from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(240_000);
requireStack();

type SellerProduct = { id: string; name: string; slug: string; category: { id: string } };

async function useLocale(context: import("@playwright/test").BrowserContext, locale: "en" | "bn") {
  await context.addCookies([
    { name: "NEXT_LOCALE", value: locale, domain: "localhost", path: "/" },
  ]);
}

function watchConsole(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    // Test fixtures may use cdn.test URLs (CSP-blocked by design) and the
    // seller header is allowed to probe customer-only endpoints, which return
    // 403; neither is an application error.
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
  return errors;
}

async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

async function expectAxeClean(page: Page, selector?: string) {
  const builder = new AxeBuilder({ page });
  if (selector) builder.include(selector);
  const results = await builder.analyze();
  expect(
    results.violations.map((violation) => ({
      id: violation.id,
      nodes: violation.nodes.length,
    })),
  ).toEqual([]);
}

async function loginSeller(page: Page, playwright: Parameters<typeof loginApi>[0]) {
  const api = await loginApi(playwright, SELLER);
  await loginBrowser(page.context(), SELLER);
  return api;
}

async function sellerProducts(api: Awaited<ReturnType<typeof loginApi>>): Promise<SellerProduct[]> {
  const response = await api.get("/api/v1/seller/products");
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()).data as SellerProduct[];
}

async function sellerProduct(api: Awaited<ReturnType<typeof loginApi>>, name: string) {
  const row = (await sellerProducts(api)).find((product) => product.name === name);
  if (!row) throw new Error(`seller product not found: ${name}`);
  return row;
}

async function categoryId(api: Awaited<ReturnType<typeof loginApi>>, slug: string) {
  const response = await api.get("/api/v1/categories");
  const tree = (await response.json()).data as {
    slug: string;
    id: string;
    children: { slug: string; id: string }[];
  }[];
  for (const category of tree) {
    if (category.slug === slug) return category.id;
    const child = category.children.find((entry) => entry.slug === slug);
    if (child) return child.id;
  }
  throw new Error(`category not found: ${slug}`);
}

async function openEdit(page: Page, id: string) {
  await page.goto(`${BASE}/seller/products?product=${encodeURIComponent(id)}`, {
    waitUntil: "domcontentloaded",
  });
  const dialog = page.getByTestId("product-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel(/category/i).first()).not.toHaveValue("");
  return dialog;
}

async function saveProduct(page: Page, dialog: ReturnType<Page["getByTestId"]>) {
  await dialog.getByRole("button", { name: /save changes|^create product$/i }).first().click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
}

async function openVariantForm(page: Page, dialog: ReturnType<Page["getByTestId"]>) {
  await dialog.getByTestId("variant-add").click();
  const form = page.getByTestId("variant-form");
  await expect(form).toBeVisible();
  return form;
}

async function expectSpec(page: Page, slug: string, entries: [string, string][]) {
  await page.goto(`${BASE}/products/${slug}`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Specifications" }).first()).toBeVisible();
  for (const [label, value] of entries) {
    await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
    await expect(page.getByText(value, { exact: true }).first()).toBeVisible();
  }
}

test("plant form: care fields, sold-with-pot reveals pot variant fields", async ({
  page,
  playwright,
}) => {
  const api = await loginSeller(page, playwright);
  const plant = await sellerProduct(api, "Test Peace Lily");

  let dialog = await openEdit(page, plant.id);
  await expect(dialog.getByLabel(/plant type/i)).toBeVisible();
  await expect(dialog.getByLabel(/care instructions/i).first()).toBeVisible();
  await expect(dialog.getByLabel(/container type/i)).toHaveCount(0);

  const potSwitch = dialog.locator("#attr-soldWithPot");
  if ((await potSwitch.getAttribute("aria-checked")) === "true") {
    await potSwitch.click();
    await saveProduct(page, dialog);
    dialog = await openEdit(page, plant.id);
  }
  let variant = await openVariantForm(page, dialog);
  await expect(variant.getByLabel(/pot material/i)).toHaveCount(0);
  await variant.getByRole("button", { name: /cancel/i }).click();

  await dialog.locator("#attr-soldWithPot").click();
  await saveProduct(page, dialog);
  dialog = await openEdit(page, plant.id);
  variant = await openVariantForm(page, dialog);
  await expect(variant.getByLabel(/pot material/i)).toBeVisible();
  await expect(variant.getByLabel(/pot colour/i)).toBeVisible();
  await variant.getByRole("button", { name: /cancel/i }).click();

  // Restore the seed state.
  await dialog.locator("#attr-soldWithPot").click();
  await saveProduct(page, dialog);
});

test("container form: round uses top diameter; rectangular uses length/width; cm and inch units", async ({
  page,
  playwright,
}) => {
  const api = await loginSeller(page, playwright);
  const pot = await sellerProduct(api, "Test Terracotta Pot");
  let dialog = await openEdit(page, pot.id);

  await dialog.getByLabel(/shape/i).selectOption({ label: "Rectangular" });
  await saveProduct(page, dialog);
  dialog = await openEdit(page, pot.id);
  let variant = await openVariantForm(page, dialog);
  await expect(variant.getByLabel(/length/i).first()).toBeVisible();
  await expect(variant.getByLabel(/width/i).first()).toBeVisible();
  await expect(variant.getByLabel(/top diameter/i)).toHaveCount(0);
  await variant.getByLabel(/height unit/i).selectOption("inch");
  await expect(variant.getByLabel(/height unit/i)).toHaveValue("inch");
  await variant.getByLabel(/material/i).selectOption("CERAMIC");
  await variant.getByLabel(/colour/i).first().fill("White");
  await variant.getByRole("button", { name: /cancel/i }).click();

  await dialog.getByLabel(/shape/i).selectOption({ label: "Round" });
  await saveProduct(page, dialog);
  dialog = await openEdit(page, pot.id);
  variant = await openVariantForm(page, dialog);
  await expect(variant.getByLabel(/top diameter/i).first()).toBeVisible();
  await expect(variant.getByLabel(/length/i)).toHaveCount(0);
  await variant.getByRole("button", { name: /cancel/i }).click();
  await dialog.getByRole("button", { name: /cancel/i }).click();
});

test("soil, fertilizer, tool and seed forms show their own fields", async ({ page, playwright }) => {
  const api = await loginSeller(page, playwright);

  let dialog = await openEdit(page, (await sellerProduct(api, "Test Potting Mix")).id);
  let variant = await openVariantForm(page, dialog);
  await expect(variant.getByLabel(/net weight or volume/i).first()).toBeVisible();
  await expect(variant.getByLabel(/net weight or volume unit/i)).toBeVisible();
  await variant.getByRole("button", { name: /cancel/i }).click();
  await dialog.getByRole("button", { name: /cancel/i }).click();

  dialog = await openEdit(page, (await sellerProduct(api, "Test NPK Fertilizer")).id);
  variant = await openVariantForm(page, dialog);
  await expect(variant.getByLabel(/net weight or volume/i).first()).toBeVisible();
  await variant.getByRole("button", { name: /cancel/i }).click();
  await dialog.getByRole("button", { name: /cancel/i }).click();

  dialog = await openEdit(page, (await sellerProduct(api, "Test Hand Trowel")).id);
  variant = await openVariantForm(page, dialog);
  await expect(variant.getByLabel(/length/i).first()).toBeVisible();
  await expect(variant.getByLabel(/height/i).first()).toBeVisible();
  await expect(variant.getByLabel(/colour/i).first()).toBeVisible();
  await variant.getByRole("button", { name: /cancel/i }).click();
  await dialog.getByRole("button", { name: /cancel/i }).click();

  dialog = await openEdit(page, (await sellerProduct(api, "Test Basil Seed")).id);
  variant = await openVariantForm(page, dialog);
  await expect(variant.getByLabel(/pack size/i).first()).toBeVisible();
  await expect(variant.getByLabel(/pack size unit/i)).toBeVisible();
  await variant.getByRole("button", { name: /cancel/i }).click();
  await dialog.getByRole("button", { name: /cancel/i }).click();
});

test("category kind change shows the warning", async ({ page, playwright }) => {
  const api = await loginSeller(page, playwright);
  const plant = await sellerProduct(api, "Test Peace Lily");
  const dialog = await openEdit(page, plant.id);
  const warning = page.getByTestId("kind-change-warning");

  await dialog.getByLabel(/category/i).first().selectOption({ label: "Test Pots" });
  await expect(warning).toBeVisible();
  await dialog.getByLabel(/category/i).first().selectOption({ label: "Test Plants" });
  await expect(warning).toHaveCount(0);
  await dialog.getByRole("button", { name: /cancel/i }).click();
});

test("activation is blocked while required kind fields are missing", async ({
  page,
  playwright,
}) => {
  const api = await loginSeller(page, playwright);
  const plants = await categoryId(api, "test-plants");
  const created = await api.post("/api/v1/seller/products", {
    data: {
      categoryId: plants,
      name: `Draft Plant ${Date.now()}`,
      description: "Missing kind fields on purpose.",
    },
  });
  expect(created.status()).toBe(201);
  const productId = (await created.json()).data.id as string;
  try {
    await api.post(`/api/v1/seller/products/${productId}/variants`, {
      data: { name: "Standard", price: 100, stockQty: 1 },
    });
    await api.post(`/api/v1/seller/products/${productId}/images`, {
      data: { url: "/placeholders/plant-placeholder.webp", isPrimary: true },
    });

    const dialog = await openEdit(page, productId);
    await dialog.getByRole("button", { name: /^activate$/i }).click();
    await expect(
      page.getByText("Please check the details and try again.").first(),
    ).toBeVisible({ timeout: 15_000 });
    const after = await (await api.get(`/api/v1/seller/products/${productId}`)).json();
    expect(after.data.status).toBe("DRAFT");
  } finally {
    await api.delete(`/api/v1/seller/products/${productId}`);
  }
});

test("admin categories warn about unset kinds and apply a suggestion", async ({
  page,
  playwright,
}) => {
  const admin = await loginApi(playwright, ADMIN);
  const stamp = Date.now();
  const created = await admin.post("/api/v1/admin/categories", {
    data: { name: `Soil Test ${stamp}`, slug: `soil-test-${stamp}` },
  });
  expect(created.status()).toBe(201);
  const categoryId = (await created.json()).data.id as string;

  try {
    await loginBrowser(page.context(), ADMIN);
    await page.goto(`${BASE}/admin/categories`, { waitUntil: "networkidle" });
    await expect(page.getByTestId("category-suggest-kinds")).toBeVisible();
    await expect(page.getByText("No product type").first()).toBeVisible();
    await page.getByTestId("category-suggest-kinds").click();
    const dialog = page.getByTestId("suggest-kinds-dialog");
    await expect(dialog).toBeVisible();
    const select = dialog.getByLabel(`Soil Test ${stamp} — Product kind`);
    await expect(select).toHaveValue("SOIL");
    await dialog.getByRole("button", { name: /apply kinds/i }).click();
    await expect(dialog).toBeHidden({ timeout: 30_000 });
    const list = await (await admin.get("/api/v1/admin/categories")).json();
    const updated = (list.data as { id: string; productKind: string | null }[]).find(
      (entry) => entry.id === categoryId,
    );
    expect(updated?.productKind).toBe("SOIL");
  } finally {
    await admin.delete(`/api/v1/admin/categories/${categoryId}`);
  }
});

test("required markers and the legend render on the product form", async ({
  page,
  playwright,
}) => {
  await loginSeller(page, playwright);
  await page.goto(`${BASE}/seller/products?product=new`, { waitUntil: "domcontentloaded" });
  const dialog = page.getByTestId("product-dialog");
  await expect(dialog).toBeVisible();
  await dialog.locator("#categoryId").selectOption({ label: "Test Plants" });
  await expect(dialog.locator("#categoryId")).toHaveAttribute("aria-required", "true");
  await expect(dialog.locator("#attr-plantType")).toHaveAttribute("aria-required", "true");
  await expect(dialog.getByText(/required/i).first()).toBeVisible();
  await dialog.getByRole("button", { name: /cancel/i }).click();
});

test("unset category shows the notice; explicit GENERIC shows generic fields", async ({
  page,
  playwright,
}) => {
  const admin = await loginApi(playwright, ADMIN);
  const stamp = Date.now();
  const unset = await admin.post("/api/v1/admin/categories", {
    data: { name: `Unset ${stamp}`, slug: `unset-${stamp}` },
  });
  expect(unset.status()).toBe(201);
  const unsetId = (await unset.json()).data.id as string;
  const generic = await admin.post("/api/v1/admin/categories", {
    data: { name: `Generic ${stamp}`, slug: `generic-${stamp}`, productKind: "GENERIC" },
  });
  expect(generic.status()).toBe(201);
  const genericId = (await generic.json()).data.id as string;

  try {
    await loginSeller(page, playwright);
    await page.goto(`${BASE}/seller/products?product=new`, { waitUntil: "domcontentloaded" });
    const dialog = page.getByTestId("product-dialog");
    await expect(dialog).toBeVisible();
    const category = dialog.locator("#categoryId");

    await category.selectOption({ label: `Unset ${stamp}` });
    await expect(dialog.getByTestId("category-kind-missing")).toBeVisible();
    await expect(dialog.getByLabel(/plant type/i)).toHaveCount(0);
    await expect(dialog.getByLabel(/^material$/i)).toHaveCount(0);
    await expect(dialog.getByLabel(/usage notes/i)).toHaveCount(0);

    await category.selectOption({ label: `Generic ${stamp}` });
    await expect(dialog.getByLabel(/^material$/i)).toBeVisible();
    await expect(dialog.getByLabel(/usage notes/i)).toBeVisible();
    await dialog.getByRole("button", { name: /cancel/i }).click();
  } finally {
    await admin.delete(`/api/v1/admin/categories/${unsetId}`);
    await admin.delete(`/api/v1/admin/categories/${genericId}`);
  }
});

test("PDP: plants show the care guide, other kinds show Specifications", async ({
  page,
  context,
}) => {
  await useLocale(context, "en");
  await page.goto(`${BASE}/products/test-monstera`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: /care/i }).first()).toBeVisible();
  await expect(page.getByText("Watering", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Light", { exact: true }).first()).toBeVisible();

  await expectSpec(page, "test-pot-product", [
    ["Container type", "Pot"],
    ["Shape", "Round"],
    ["Drainage holes", "Yes"],
  ]);
  await expectSpec(page, "test-soil-product", [
    ["Media type", "Potting mix"],
    ["Organic", "Yes"],
  ]);
  await expectSpec(page, "test-fertilizer-product", [
    ["Type", "Chemical"],
    ["Form", "Powder"],
    ["Pet-safe", "No"],
  ]);
  await expectSpec(page, "test-tool-product", [["Tool type", "Trowel"]]);
  await expectSpec(page, "test-seed-product", [
    ["Seed type", "Herb"],
    ["Sunlight", "Full sun"],
  ]);
  await expectSpec(page, "test-generic-product", [["Material", "Plastic"]]);
});

test("plant filters are hidden for non-plant categories", async ({ page, context }) => {
  await useLocale(context, "en");
  await page.goto(`${BASE}/products?category=test-plants`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText("Pet safe", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Light requirement", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Care difficulty", { exact: true }).first()).toBeVisible();

  await page.goto(`${BASE}/products?category=test-pots`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText("Pet safe", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Light requirement", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Care difficulty", { exact: true })).toHaveCount(0);
});

test("seller dialog and PDP are axe clean, no overflow and console clean at 360", async ({
  page,
  playwright,
}) => {
  const errors = watchConsole(page);
  await page.setViewportSize({ width: 360, height: 800 });
  const api = await loginSeller(page, playwright);
  const plant = await sellerProduct(api, "Test Peace Lily");
  const dialog = await openEdit(page, plant.id);
  await expectNoOverflow(page);
  await expectAxeClean(page, "[data-testid='product-dialog']");
  await dialog.getByRole("button", { name: /cancel/i }).click();

  await page.goto(`${BASE}/products/test-pot-product`, { waitUntil: "networkidle" });
  await expectNoOverflow(page);
  await expectAxeClean(page);
  expect(errors).toEqual([]);
});

test("Bengali seller form and PDP labels at 360", async ({ page, playwright }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await loginSeller(page, playwright);
  await page.context().addCookies([{ name: "NEXT_LOCALE", value: "bn", domain: "localhost", path: "/" }]);
  await page.goto(`${BASE}/seller/products?product=new`, { waitUntil: "domcontentloaded" });
  const dialog = page.getByTestId("product-dialog");
  await expect(dialog).toBeVisible();
  await dialog.locator("#categoryId").selectOption({ label: "Test Plants" });
  await expect(dialog.getByLabel("গাছের ধরন")).toBeVisible();

  await page.goto(`${BASE}/products/test-pot-product`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "স্পেসিফিকেশন" }).first()).toBeVisible();
});
