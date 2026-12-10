import { execFileSync } from "node:child_process";

import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { ADMIN, BASE, loginApi, loginBrowser, requireStack } from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(300_000);
requireStack();

async function refreshAdmin(admin: Awaited<ReturnType<typeof loginApi>>) {
  const response = await admin.post("/api/v1/auth/refresh");
  expect(response.ok(), await response.text()).toBeTruthy();
}

async function setLive(admin: Awaited<ReturnType<typeof loginApi>>, enabled: boolean) {
  await refreshAdmin(admin);
  const key = "delivery.quote.live.enabled";
  const reauth = await admin.post("/api/v1/admin/settings/reauth", {
    data: { keys: [key], password: ADMIN.password },
  });
  expect(reauth.ok(), await reauth.text()).toBeTruthy();
  const response = await admin.patch("/api/v1/admin/settings", {
    headers: { "x-settings-reauth": (await reauth.json()).data.token },
    data: { values: { [key]: enabled } },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
}

function seedCache() {
  execFileSync(
    process.execPath,
    ["--import", "tsx", "scripts/seed-test-fixtures.ts", "delivery-cache"],
    { cwd: "../backend", stdio: "ignore" },
  );
}

test("cache export, CSV import, pin and durable stale refresh", async ({
  page,
  playwright,
}, testInfo) => {
  if (testInfo.project.name === "mobile-chromium") {
    await page.setViewportSize({ width: 360, height: 800 });
  }
  seedCache();
  const admin = await loginApi(playwright, ADMIN);
  await setLive(admin, false);
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await loginBrowser(page.context(), ADMIN);
  await page.goto(`${BASE}/admin/delivery-rates`, { waitUntil: "domcontentloaded" });

  await expect(page.getByText(/expired/i).first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: /Pin row: 1 to 2/i }).first().click();
  await expect(page.getByText(/Pinned 1 cached rate/i)).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 15_000 });
  seedCache();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByText(/expired/i).first()).toBeVisible({ timeout: 30_000 });
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export cache CSV" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("courier-cache.csv");
  const stream = await download.createReadStream();
  let csv = "";
  for await (const chunk of stream) csv += chunk.toString();
  expect(csv.split("\n")[0]).toBe(
    "from,to,weightStep,charge,lane,base,weight_extra,source,fetchedAt",
  );
  expect(csv).toContain("1,2,0.5,65");

  await page.locator("#override-csv").fill(csv);
  await page.getByRole("button", { name: "Dry run" }).click();
  await expect(page.getByText(/rows are valid/i)).toBeVisible({ timeout: 30_000 });

  await page.getByRole("button", { name: "Pin cache as overrides" }).click();
  await expect(page.getByText(/3 cached rows will become/i)).toBeVisible();
  await page.getByRole("button", { name: "Pin rates" }).click();
  await expect(page.getByText(/Pinned 3 cached rates/i)).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 15_000 });

  seedCache();
  await setLive(admin, true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Refresh stale rates" }).click();
  await expect(page.getByText(/Refresh (DONE|RUNNING)/i)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Refresh DONE/i)).toBeVisible({ timeout: 90_000 });
  await setLive(admin, false);

  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 15_000 });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(overflow, "horizontal overflow").toBe(false);
  await admin.dispose();
});
