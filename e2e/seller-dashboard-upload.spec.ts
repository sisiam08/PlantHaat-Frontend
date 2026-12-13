import { expect, test, type Page } from "@playwright/test";

import { BASE, loginBrowser, requireStack } from "./part4-helpers";
import { approveSeller, createSubmittedSeller, SELLER_PASSWORD } from "./seller-fixtures";

test.setTimeout(600_000);
requireStack();

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64",
);

function uploads(page: Page) {
  return page.locator('img[src*="/uploads/"]');
}

async function chooseViaButton(page: Page, name: RegExp, file: { name: string; mimeType: string; buffer: Buffer }) {
  const chooserPromise = page.waitForEvent("filechooser");
  await page.getByRole("button", { name }).first().click();
  const chooser = await chooserPromise;
  await chooser.setFiles(file);
}

test("seller dashboard upload: choose, loading, persist, replace, remove, reject, fail and retry", async ({
  browser,
  playwright,
}) => {
  const seller = await createSubmittedSeller(playwright, "dashboard-upload");
  await approveSeller(playwright, seller.profileId);
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await loginBrowser(context, { ...seller.account, password: SELLER_PASSWORD }, "en");
  const page = await context.newPage();
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  await page.goto(`${BASE}/seller/shop`, { waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: /upload logo/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /upload banner/i })).toBeVisible();
  await expect(uploads(page)).toHaveCount(0);

  // 1. Logo: real upload button -> file chooser -> delayed response proves the loading state.
  await page.route("**/api/v1/uploads/images", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 900));
    await route.continue();
  });
  const logoResponse = page.waitForResponse(
    (res) => res.url().includes("/api/v1/uploads/images") && res.request().method() === "POST",
  );
  await chooseViaButton(page, /upload logo/i, { name: "logo.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByText(/uploading/i)).toBeVisible();
  const logoRes = await logoResponse;
  expect(logoRes.status()).toBeLessThan(400);
  await page.unroute("**/api/v1/uploads/images");
  await expect(uploads(page)).toHaveCount(1);
  const firstLogo = await uploads(page).first().getAttribute("src");

  // 2. Banner via the second hidden input.
  const bannerResponse = page.waitForResponse(
    (res) => res.url().includes("/api/v1/uploads/images") && res.request().method() === "POST",
  );
  await page.locator('input[type="file"]').nth(1).setInputFiles({
    name: "banner.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  expect((await bannerResponse).status()).toBeLessThan(400);
  await expect(uploads(page)).toHaveCount(2);

  // 3. Save, then reload to prove server persistence.
  const saved = page.waitForResponse(
    (res) => res.url().includes("/api/v1/seller/shop") && ["PATCH", "PUT"].includes(res.request().method()),
  );
  await page.getByRole("button", { name: /save changes/i }).click();
  expect((await saved).status()).toBeLessThan(400);
  await expect(page.getByText("Shop saved")).toBeVisible();
  await page.reload({ waitUntil: "networkidle" });
  await expect(uploads(page)).toHaveCount(2);
  expect(await uploads(page).first().getAttribute("src")).toBe(firstLogo);

  // 4. Replace the logo with a fresh file -> preview URL changes.
  const replaceResponse = page.waitForResponse(
    (res) => res.url().includes("/api/v1/uploads/images") && res.request().method() === "POST",
  );
  await chooseViaButton(page, /^Replace$/, { name: "logo-2.png", mimeType: "image/png", buffer: PNG });
  expect((await replaceResponse).status()).toBeLessThan(400);
  await expect.poll(async () => uploads(page).first().getAttribute("src")).not.toBe(firstLogo);
  await expect(uploads(page)).toHaveCount(2);

  // 5. Remove the logo, save, reload -> banner remains, logo is gone.
  await page.getByRole("button", { name: /^Remove$/ }).first().click();
  await expect(uploads(page)).toHaveCount(1);
  const removedSaved = page.waitForResponse(
    (res) => res.url().includes("/api/v1/seller/shop") && ["PATCH", "PUT"].includes(res.request().method()),
  );
  await page.getByRole("button", { name: /save changes/i }).click();
  expect((await removedSaved).status()).toBeLessThan(400);
  await page.reload({ waitUntil: "networkidle" });
  await expect(uploads(page)).toHaveCount(1);
  await expect(page.getByRole("button", { name: /upload logo/i })).toBeVisible();

  // 6. Reject disallowed type.
  await page.locator('input[type="file"]').first().setInputFiles({
    name: "logo.gif",
    mimeType: "image/gif",
    buffer: Buffer.from("GIF89a"),
  });
  await expect(page.getByText("This file type is not allowed.")).toBeVisible();

  // 7. Reject oversized file (> 5 MB).
  await page.locator('input[type="file"]').first().setInputFiles({
    name: "huge.png",
    mimeType: "image/png",
    buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
  });
  await expect(page.getByText("Choose a file up to 5 MB.")).toBeVisible();

  // 8. Network failure keeps state clean and re-enables retry, then retry succeeds.
  await page.route("**/api/v1/uploads/images", (route) => route.abort("failed"));
  await page.locator('input[type="file"]').first().setInputFiles({
    name: "retry.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await expect(page.getByRole("button", { name: /upload logo/i })).toBeEnabled();
  await expect(uploads(page)).toHaveCount(1);
  await page.unroute("**/api/v1/uploads/images");

  const retryResponse = page.waitForResponse(
    (res) => res.url().includes("/api/v1/uploads/images") && res.request().method() === "POST",
  );
  await chooseViaButton(page, /upload logo/i, { name: "retry-ok.png", mimeType: "image/png", buffer: PNG });
  expect((await retryResponse).status()).toBeLessThan(400);
  await expect(uploads(page)).toHaveCount(2);

  expect(consoleErrors.filter((text) => !/Failed to load resource/i.test(text))).toEqual([]);
  await context.close();
});
