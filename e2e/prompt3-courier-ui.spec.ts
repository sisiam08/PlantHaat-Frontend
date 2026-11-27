import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { ADMIN, BASE, loginBrowser, requireStack } from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);
requireStack();

test("admin courier payout and variance tabs render without overflow", async ({
  page,
}, testInfo) => {
  if (testInfo.project.name === "mobile-chromium") {
    await page.setViewportSize({ width: 360, height: 800 });
  }
  page.on("pageerror", (error) => console.log("PAGEERROR", error.message, error.stack));
  page.on("console", (message) => {
    if (message.type() === "error") console.log("CONSOLE", message.text());
  });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await loginBrowser(page.context(), ADMIN);
  await page.goto(`${BASE}/admin/courier`, { waitUntil: "domcontentloaded" });

  await expect(page.getByRole("tab", { name: "Steadfast payouts" })).toBeVisible();
  await page.getByRole("tab", { name: "Steadfast payouts" }).click();
  await expect(page.getByRole("button", { name: "Sync now" })).toBeVisible();
  await expect(
    page.getByText("No Steadfast payouts recorded yet.").filter({ visible: true }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sync now" }).click();
  await expect(page.getByText("Payout sync queued")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Payout sync queued")).toBeHidden({ timeout: 15_000 });

  await page.getByRole("tab", { name: "Delivery variance" }).click();
  await expect(page.getByRole("button", { name: "Export CSV" })).toBeDisabled();
  await expect(page.getByLabel("Delivered from")).toBeVisible();
  await expect(page.getByLabel("Pickup district")).toBeVisible();
  await expect(page.getByLabel("Destination district")).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(overflow, "horizontal overflow").toBe(false);
});


