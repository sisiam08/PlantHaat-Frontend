import { expect, test } from "@playwright/test";

import { ADMIN, BASE, SELLER, loginBrowser, requireStack } from "./part4-helpers";

test.setTimeout(240_000);
requireStack();

async function changePeriod(
  page: import("@playwright/test").Page,
  panelsPath: string,
  overviewPath?: string,
): Promise<void> {
  const urlBefore = page.url();
  await expect(page.locator("[data-page-title]")).toBeVisible();
  await expect(page.getByRole("tablist").first()).toBeVisible();

  const responsePromise = page.waitForResponse(
    (response) => response.url().includes(panelsPath) && response.url().includes("from="),
    { timeout: 60_000 },
  );
  const overviewPromise = overviewPath
    ? page.waitForResponse(
        (response) => response.url().includes(overviewPath) && response.url().includes("from="),
        { timeout: 60_000 },
      )
    : null;
  await page.getByRole("button", { name: /^today$/i }).click();
  const response = await responsePromise;
  expect(response.ok()).toBeTruthy();
  if (overviewPromise) {
    const overview = await overviewPromise;
    expect(overview.ok()).toBeTruthy();
  }
  expect(page.url()).toBe(urlBefore);

  // The shell stays mounted while the new period loads.
  await expect(page.locator("[data-page-title]")).toBeVisible();
  await expect(page.getByRole("tablist").first()).toBeVisible();
}

test("admin and seller dashboards change period in place without blanking", async ({ page }) => {
  await loginBrowser(page.context(), ADMIN);
  await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
  await changePeriod(page, "/admin/analytics/panels", "/admin/analytics/overview");

  await page.context().clearCookies();
  await loginBrowser(page.context(), SELLER);
  await page.goto(`${BASE}/seller/dashboard`, { waitUntil: "domcontentloaded" });
  await changePeriod(page, "/seller/analytics/panels");
});

