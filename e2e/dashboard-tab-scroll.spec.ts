import { expect, test } from "@playwright/test";

import { ADMIN, BASE, SELLER, loginBrowser, requireStack } from "./part4-helpers";

test.setTimeout(300_000);
requireStack();

const cases = [
  { label: "seller", account: SELLER, path: "/seller/dashboard" },
  { label: "admin", account: ADMIN, path: "/admin" },
] as const;

for (const { label, account, path } of cases) {
  for (const width of [1440, 1280, 768, 390, 360]) {
    test(`${label} dashboard keeps viewport on tab switches at ${width}`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width, height: 800 } });
      await loginBrowser(context, account, "en");
      const page = await context.newPage();
      await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
      const expectedPath = new URL(page.url()).pathname;

      const tablists = page.getByRole("tablist");
      const lists = await tablists.count();
      expect(lists).toBeGreaterThan(0);

      for (let i = 0; i < lists; i += 1) {
        const tablist = tablists.nth(i);
        if (!(await tablist.isVisible())) continue;
        const tabs = tablist.getByRole("tab");
        if ((await tabs.count()) < 2) continue;

        await tablist.scrollIntoViewIfNeeded();
        await page.evaluate(() => window.scrollBy(0, 180));
        await page.waitForTimeout(120);

        const before = await page.evaluate(() => window.scrollY);
        await tabs.nth(1).evaluate((el) => (el as HTMLElement).click());
        await page.waitForTimeout(450);
        const after = await page.evaluate(() => window.scrollY);
        expect(Math.abs(after - before), `tablist ${i} jump`).toBeLessThanOrEqual(8);

        if ((await tabs.count()) > 2) {
          const mid = await page.evaluate(() => window.scrollY);
          await tabs.nth(2).evaluate((el) => (el as HTMLElement).click());
          await page.waitForTimeout(450);
          const last = await page.evaluate(() => window.scrollY);
          expect(Math.abs(last - mid), `tablist ${i} second jump`).toBeLessThanOrEqual(8);
        }
        // Same-page tab change: the route path must not change.
        expect(new URL(page.url()).pathname, `tablist ${i} changed page`).toBe(expectedPath);
      }

      await context.close();
    });
  }
}
