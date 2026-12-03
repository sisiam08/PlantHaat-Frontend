import { expect, test, type Page } from "@playwright/test";

import {
  ADMIN,
  BASE,
  BUYER,
  SELLER,
  SHOP,
  loginApi,
  loginBrowser,
  placeOrder,
  requireStack,
} from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(240_000);
requireStack();

async function throttle(page: Page, rate: number) {
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate });
  return session;
}

async function sellerProductId(playwright: Parameters<typeof loginApi>[0], name: string) {
  const api = await loginApi(playwright, SELLER);
  const list = await (await api.get("/api/v1/seller/products")).json();
  const row = (list.data as { id: string; name: string }[]).find((entry) => entry.name === name);
  if (!row) throw new Error(`product not found: ${name}`);
  return row.id;
}

async function openMs(page: Page, pattern: RegExp, selector: string) {
  return page.evaluate(
    async ({ source, flags, dialogSelector }) => {
      const regex = new RegExp(source, flags);
      const button = [...document.querySelectorAll("button")].find((element) =>
        regex.test(element.textContent ?? ""),
      );
      if (!button) throw new Error("add button not found");
      const started = performance.now();
      button.click();
      await new Promise<void>((resolve) => {
        const observer = new MutationObserver(() => {
          if (document.querySelector(dialogSelector)) {
            observer.disconnect();
            resolve();
          }
        });
        observer.observe(document.body, { childList: true, subtree: true });
        window.setTimeout(() => {
          observer.disconnect();
          resolve();
        }, 3000);
      });
      return performance.now() - started;
    },
    { source: pattern.source, flags: pattern.flags, dialogSelector: selector },
  );
}

async function closeMs(page: Page, selector: string) {
  return page.evaluate(async (dialogSelector) => {
    const dialog = document.querySelector(dialogSelector);
    const close = dialog?.querySelector('[data-slot="dialog-close"]');
    if (!dialog || !close) throw new Error("dialog close button not found");
    const started = performance.now();
    (close as HTMLElement).click();
    await new Promise<void>((resolve) => {
      const observer = new MutationObserver(() => {
        const current = document.querySelector(dialogSelector);
        if (!current || current.getAttribute("data-state") === "closed") {
          observer.disconnect();
          resolve();
        }
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["data-state"],
      });
      window.setTimeout(() => {
        observer.disconnect();
        resolve();
      }, 3000);
    });
    return performance.now() - started;
  }, selector);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

async function measureDialog(
  page: Page,
  pattern: RegExp,
  selector: string,
): Promise<{ open: number; close: number }> {
  const opens: number[] = [];
  const closes: number[] = [];
  for (let index = 0; index < 3; index += 1) {
    opens.push(await openMs(page, pattern, selector));
    closes.push(await closeMs(page, selector));
    await page.waitForTimeout(350);
  }
  return { open: median(opens), close: median(closes) };
}

async function warmUp(page: Page, pattern: RegExp, selector: string) {
  await openMs(page, pattern, selector);
  await closeMs(page, selector);
  await page.waitForTimeout(350);
}

for (const viewport of [
  { label: "1280", width: 1280, height: 900 },
  { label: "360", width: 360, height: 800 },
] as const) {
  test(`product dialog opens and closes within 150 ms at ${viewport.label} (4x CPU)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await loginBrowser(page.context(), SELLER);
    await page.goto(`${BASE}/seller/products`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    const productPattern = /add product/i;
    const productSelector = '[data-testid="product-dialog"]';
    await warmUp(page, productPattern, productSelector);
    await throttle(page, 4);

    const product = await measureDialog(page, productPattern, productSelector);
    expect(product.open, `product open ${product.open}ms`).toBeLessThan(150);
    expect(product.close, `product close ${product.close}ms`).toBeLessThan(150);

    await loginBrowser(page.context(), ADMIN);
    await page.goto(`${BASE}/admin/categories`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    const categoryPattern = /add category/i;
    const categorySelector = '[data-testid="category-dialog"]';
    await warmUp(page, categoryPattern, categorySelector);

    const category = await measureDialog(page, categoryPattern, categorySelector);
    expect(category.open, `category open ${category.open}ms`).toBeLessThan(150);
    expect(category.close, `category close ${category.close}ms`).toBeLessThan(150);

    const adminDialogs = [
      {
        path: "/admin/announcements",
        pattern: /add announcement/i,
        selector: '[data-testid="announcement-dialog"]',
      },
      {
        path: "/admin/banners",
        pattern: /add banner/i,
        selector: '[data-testid="banner-dialog"]',
      },
      {
        path: "/admin/calendar",
        pattern: /add a holiday/i,
        selector: '[data-testid="calendar-dialog"]',
      },
      {
        path: "/admin/commission-rules",
        pattern: /add rule/i,
        selector: '[data-testid="commission-dialog"]',
      },
    ];
    for (const target of adminDialogs) {
      await page.goto(`${BASE}${target.path}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(1000);
      await warmUp(page, target.pattern, target.selector);
      const measured = await measureDialog(page, target.pattern, target.selector);
      expect(measured.open, `${target.path} open ${measured.open}ms`).toBeLessThan(150);
      expect(measured.close, `${target.path} close ${measured.close}ms`).toBeLessThan(150);
    }
  });

  test(`courier claim dialog opens and closes within 150 ms at ${viewport.label} (4x CPU)`, async ({
    page,
    playwright,
  }) => {
    const admin = await loginApi(playwright, ADMIN);
    const buyer = await loginApi(playwright, BUYER);
    const order = await placeOrder(buyer, "COD", SHOP);
    const created = await admin.post("/api/v1/admin/courier/claims", {
      data: {
        shopOrderId: order.shopOrders[0].id,
        type: "OTHER",
        claimedAmount: "10",
      },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
    const claim = (await created.json()).data as {
      id: string;
      shopOrder: { shopOrderNumber: string };
    };

    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await loginBrowser(page.context(), ADMIN);
    await page.goto(`${BASE}/admin/courier`, { waitUntil: "networkidle" });
    await page.getByRole("tab", { name: /courier claims/i }).click();
    await page
      .getByTestId("courier-claim-row")
      .filter({ hasText: claim.shopOrder.shopOrderNumber })
      .first()
      .waitFor();
    const pattern = new RegExp(
      claim.shopOrder.shopOrderNumber.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
    );
    const selector = '[data-testid="courier-claim-dialog"]';
    await warmUp(page, pattern, selector);
    await throttle(page, 4);
    const measured = await measureDialog(page, pattern, selector);
    expect(measured.open, `courier claim open ${measured.open}ms`).toBeLessThan(150);
    expect(measured.close, `courier claim close ${measured.close}ms`).toBeLessThan(150);

    await admin.dispose();
    await buyer.dispose();
  });

  test(`close button stays visible after scrolling the long product form at ${viewport.label}`, async ({
    page,
    playwright,
  }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await loginBrowser(page.context(), SELLER);
    const id = await sellerProductId(playwright, "Test Peace Lily");
    await page.goto(`${BASE}/seller/products?product=${id}`, { waitUntil: "domcontentloaded" });
    const dialog = page.getByTestId("product-dialog");
    await expect(dialog).toBeVisible();
    const body = dialog.locator('[data-slot="dialog-body"]');
    await expect(body).toBeVisible();
    await body.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(dialog.getByRole("button", { name: "Close" })).toBeVisible();
  });
}
