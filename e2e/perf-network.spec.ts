import { expect, test } from "@playwright/test";

import { ADMIN, BASE, loginBrowser, requireStack } from "./part4-helpers";

test.setTimeout(180_000);
requireStack();

const BADGE_PATHS = [
  "/api/v1/admin/analytics/overview",
  "/api/v1/admin/advance-payments",
  "/api/v1/admin/advance-refunds",
  "/api/v1/admin/withdrawals",
  "/api/v1/admin/complaints",
];

test("admin dashboard reuses seeded panels/overview and does not repeat shell badges on navigation", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));

  await loginBrowser(page.context(), ADMIN);
  await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
  await expect(page.locator("[data-page-title]")).toBeVisible();
  await page.waitForTimeout(1500);

  const count = (path: string) =>
    requests.filter((url) => url.includes(path)).length;

  // The shell has one range-independent overview query; the dashboard overview
  // is seeded with the page, and panels are seeded too.
  expect(count("/api/v1/admin/analytics/overview")).toBe(1);
  expect(count("/api/v1/admin/analytics/panels")).toBe(0);
  for (const path of BADGE_PATHS.slice(1)) {
    expect(count(path), path).toBe(1);
  }

  requests.length = 0;
  await page.getByRole("link", { name: "Orders", exact: true }).first().click();
  await page.waitForURL(/\/admin\/orders$/);
  await page.waitForTimeout(1200);

  for (const path of BADGE_PATHS) {
    expect(count(path), `after nav ${path}`).toBe(0);
  }
});
