import { expect, test, type Page } from "@playwright/test";

import { BASE, requireStack } from "./part4-helpers";

test.setTimeout(240_000);
requireStack();

function track(page: Page) {
  const log = { api: 0, rsc: 0 };
  page.on("request", (request) => {
    const url = request.url();
    if (url.includes("/api/v1/products?") && !url.includes("filter-options")) log.api += 1;
    // Filter navigations are RSC requests for "/products?..."; ignore link prefetches.
    if (url.includes("_rsc") && url.includes("/products?")) log.rsc += 1;
  });
  return {
    reset() {
      log.api = 0;
      log.rsc = 0;
    },
    counts() {
      return { ...log };
    },
  };
}

async function settle(page: Page, predicate: () => boolean) {
  await page.waitForFunction(predicate, undefined, { timeout: 20_000 });
  await page.waitForTimeout(350);
}

test("product filters update on the client without RSC navigation", async ({ page }) => {
  await page.goto(`${BASE}/products`, { waitUntil: "networkidle" });
  const tracker = track(page);
  const stock = page.getByRole("switch", { name: /in stock/i });

  // In-stock (new query key) -> at most one client request, no RSC.
  tracker.reset();
  const t1 = Date.now();
  await stock.click();
  await settle(page, () => new URLSearchParams(location.search).get("inStock") === "true");
  const inStockMs = Date.now() - t1;
  expect(tracker.counts().rsc).toBe(0);
  expect(tracker.counts().api).toBeLessThanOrEqual(1);
  await expect(page.locator("[data-product-grid]").first()).toBeVisible();

  // Sorting.
  tracker.reset();
  const t2 = Date.now();
  await page.getByRole("combobox", { name: "Sort" }).click();
  await page.getByRole("option", { name: /price: low to high/i }).click();
  await settle(page, () => new URLSearchParams(location.search).get("sort") === "price_asc");
  const sortMs = Date.now() - t2;
  expect(tracker.counts().rsc).toBe(0);
  expect(tracker.counts().api).toBeLessThanOrEqual(1);

  // Combined: turning in-stock off keeps the sort, still client-only.
  tracker.reset();
  await stock.click();
  await settle(page, () => new URLSearchParams(location.search).get("inStock") === null);
  expect(new URL(page.url()).searchParams.get("sort")).toBe("price_asc");
  expect(tracker.counts().rsc).toBe(0);
  expect(tracker.counts().api).toBeLessThanOrEqual(1);

  // Rapid consecutive changes resolve to the last state without RSC.
  tracker.reset();
  await stock.click();
  await stock.click();
  await stock.click();
  await settle(page, () => new URLSearchParams(location.search).get("inStock") === "true");
  await expect(stock).toBeChecked();
  expect(tracker.counts().rsc).toBe(0);

  // Back/forward: push a prior entry, filter, then goBack -> popstate, no RSC.
  await page.goto(`${BASE}/products`, { waitUntil: "networkidle" });
  await page.evaluate(() => history.pushState({}, "", "/products"));
  tracker.reset();
  await stock.click();
  await settle(page, () => new URLSearchParams(location.search).get("inStock") === "true");
  await page.goBack();
  await expect(stock).not.toBeChecked({ timeout: 20_000 });
  expect(tracker.counts().rsc).toBe(0);

  // Clear all.
  await page.goto(`${BASE}/products?inStock=true`, { waitUntil: "networkidle" });
  tracker.reset();
  await page.getByRole("button", { name: /clear all/i }).first().click();
  await settle(page, () => !new URLSearchParams(location.search).has("inStock"));
  expect(tracker.counts().rsc).toBe(0);

  console.log(`FILTER_TIMING inStock=${inStockMs}ms sort=${sortMs}ms rsc=0 apiPerChange<=1`);
});

test("filter text search, empty results and category work on the client", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(`${BASE}/products`, { waitUntil: "networkidle" });
  const tracker = track(page);

  tracker.reset();
  const t1 = Date.now();
  const searchBox = page.locator('form[role="search"] input[name="q"]').first();
  await searchBox.fill("zzzzzzzzzz");
  await settle(page, () => new URLSearchParams(location.search).get("q") === "zzzzzzzzzz");
  const searchMs = Date.now() - t1;
  await expect(page.getByText("No plants found")).toBeVisible({ timeout: 20_000 });
  expect(tracker.counts()).toMatchObject({ rsc: 0 });
  expect(tracker.counts().api).toBeLessThanOrEqual(1);

  // Category (desktop aside) is also a client update.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${BASE}/products`, { waitUntil: "networkidle" });
  tracker.reset();
  await page.locator("aside button[aria-pressed]").nth(1).click();
  await settle(page, () => new URLSearchParams(location.search).has("category"));
  expect(tracker.counts().rsc).toBe(0);
  expect(tracker.counts().api).toBeLessThanOrEqual(1);

  console.log(`FILTER_TIMING search=${searchMs}ms rsc=0`);
});
