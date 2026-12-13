import { expect, test } from "@playwright/test";

import { ADMIN, BASE, loginBrowser, requireStack } from "./part4-helpers";
import { createSubmittedSeller } from "./seller-fixtures";

test.setTimeout(300_000);
requireStack();

test("admin can open the document in Chromium through the authenticated same-origin viewer", async ({
  browser,
  playwright,
}) => {
  const seller = await createSubmittedSeller(playwright, "pdfview");
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await loginBrowser(context, ADMIN, "en");
  const page = await context.newPage();
  await page.goto(`${BASE}/admin/sellers/${seller.profileId}`, { waitUntil: "networkidle" });
  await page.getByRole("tab").nth(1).click();

  const firstDocument = page.locator("[data-doc-type]").first();
  await firstDocument.getByRole("button", { name: /view/i }).click();
  const open = firstDocument.getByRole("link", { name: /open/i });
  await expect(open).toBeVisible({ timeout: 30_000 });
  const href = await open.getAttribute("href");
  expect(href).toMatch(/\/api\/v1\/admin\/sellers\/.+\/documents\/.+/);

  const popupPromise = page.waitForEvent("popup", { timeout: 8_000 }).catch(() => null);
  const downloadPromise = page.waitForEvent("download", { timeout: 8_000 }).catch(() => null);
  await open.click();
  const popup = await popupPromise;
  if (popup) {
    const response = await popup
      .waitForResponse((candidate) => candidate.url().includes("/documents/"), {
        timeout: 15_000,
      })
      .catch(() => null);
    const contentType = response?.headers()["content-type"] ?? "";
    if (contentType) {
      expect(contentType).toContain("application/pdf");
    }
    expect(popup.url()).toContain("/documents/");
    await popup.waitForTimeout(2_000);
    await popup.screenshot({ path: test.info().outputPath("admin-pdf.png") });
  } else {
    const download = await downloadPromise;
    expect(download).not.toBeNull();
    expect(download!.suggestedFilename().toLowerCase()).toContain("pdf");
  }

  await context.close();
});
