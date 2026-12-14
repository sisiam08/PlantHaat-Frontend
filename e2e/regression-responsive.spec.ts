import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

import bn from "@/messages/bn.json";
import en from "@/messages/en.json";
import {
  ADMIN,
  BASE,
  BUYER,
  SELLER,
  loginApi,
  loginBrowser,
  requireStack,
} from "./part4-helpers";

test.setTimeout(900_000);
requireStack();

const WIDTHS = [1440, 1280, 768, 390, 360] as const;
const LOCALES = ["en", "bn"] as const;
const messages = { en, bn };

let complaintId = "";
let reviewOrderId = "";
let announcementTitle = "";
const announcementBody = "Scheduled maintenance tonight at 11 PM.";

function heightFor(width: number): number {
  return width <= 390 ? 844 : 900;
}

async function assertNoOverflow(page: Page, label: string): Promise<void> {
  const result = await page.evaluate(() => {
    const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const offenders =
      overflow > 1
        ? Array.from(document.querySelectorAll<HTMLElement>("body *"))
            .map((element) => {
              const rect = element.getBoundingClientRect();
              return {
                tag: element.tagName,
                className: typeof element.className === "string" ? element.className : "",
                right: Math.round(rect.right),
                width: Math.round(rect.width),
                text: (element.textContent ?? "").trim().slice(0, 45),
              };
            })
            .filter((entry) => entry.right > document.documentElement.clientWidth + 1)
            .sort((a, b) => b.right - a.right)
            .slice(0, 15)
        : [];
    const metrics = {
      innerWidth: window.innerWidth,
      clientWidth: document.documentElement.clientWidth,
      bodyScrollWidth: document.body.scrollWidth,
      main: (() => {
        const element = document.querySelector<HTMLElement>("#main");
        const rect = element?.getBoundingClientRect();
        return rect ? { left: Math.round(rect.left), width: Math.round(rect.width) } : null;
      })(),
      container: (() => {
        const element = document.querySelector<HTMLElement>("[data-page-container]");
        const rect = element?.getBoundingClientRect();
        return rect ? { left: Math.round(rect.left), width: Math.round(rect.width) } : null;
      })(),
    };
    return { overflow, offenders, metrics };
  });
  if (result.overflow > 1) {
    console.log("OVERFLOW", label, result.metrics);
    console.log("OVERFLOW_ITEMS", result.offenders);
  }
  expect(result.overflow, `horizontal overflow: ${label}`).toBeLessThanOrEqual(1);
}

async function ensureStock(
  playwright: Parameters<typeof loginApi>[0],
): Promise<string> {
  const seller = await loginApi(playwright, SELLER);
  const list = await seller.get("/api/v1/seller/products");
  expect(list.ok(), await list.text()).toBe(true);
  const rows = (await list.json()).data as { id: string; name: string }[];
  const candidate =
    rows.find((row) => row.name === "Test Monstera") ??
    rows.find((row) => row.name.startsWith("Test")) ??
    rows[0];
  expect(candidate, "seller product missing").toBeTruthy();
  const detail = await seller.get(`/api/v1/seller/products/${candidate!.id}`);
  expect(detail.ok(), await detail.text()).toBe(true);
  const product = (await detail.json()).data as { variants: { id: string }[] };
  const variantId = product.variants[0].id;
  const restocked = await seller.post(`/api/v1/seller/variants/${variantId}/stock`, {
    data: { set: 20 },
  });
  expect(restocked.ok(), await restocked.text()).toBe(true);

  // Repeated E2E runs accrue COD dues on the seeded shop. A one-day grace is a
  // test-only admin action that keeps the fixture shop orderable.
  const sellerShop = await seller.get("/api/v1/seller/shop");
  expect(sellerShop.ok(), await sellerShop.text()).toBe(true);
  const shopId = ((await sellerShop.json()).data as { id: string }).id;
  const admin = await loginApi(playwright, ADMIN);
  const grace = await admin.post(`/api/v1/admin/shops/${shopId}/dues-grace`, {
    data: { days: 1, reason: "E2E responsive fixture" },
  });
  expect(grace.ok(), await grace.text()).toBe(true);
  return variantId;
}

async function placeOrderForVariant(
  playwright: Parameters<typeof loginApi>[0],
  variantId: string,
): Promise<{ id: string; shopOrders: { id: string }[] }> {
  const buyer = await loginApi(playwright, BUYER);
  await buyer.delete("/api/v1/cart");
  const added = await buyer.put("/api/v1/cart/items", {
    data: { variantId, quantity: 1 },
  });
  expect(added.ok(), await added.text()).toBe(true);
  const addresses = await buyer.get("/api/v1/addresses");
  expect(addresses.ok(), await addresses.text()).toBe(true);
  const addressId = ((await addresses.json()).data as { id: string }[])[0].id;
  const order = await buyer.post("/api/v1/checkout", {
    headers: { "Idempotency-Key": randomUUID() },
    data: { addressId, paymentMethod: "COD" },
  });
  expect(order.ok(), await order.text()).toBe(true);
  return (await order.json()).data as { id: string; shopOrders: { id: string }[] };
}

test.beforeAll(async ({ playwright }) => {
  const variantId = await ensureStock(playwright);

  const adminSetup = await loginApi(playwright, ADMIN);
  const settings = await adminSetup.patch("/api/v1/admin/settings", {
    data: {
      values: {
        "order.deliveryProofRequired": false,
        "return.photoRequired": false,
      },
    },
  });
  expect(settings.ok(), await settings.text()).toBe(true);

  const order = await placeOrderForVariant(playwright, variantId);
  reviewOrderId = order.id;
  const shopOrderId = order.shopOrders[0].id;

  const sellerShip = await loginApi(playwright, SELLER);
  for (const status of ["CONFIRMED", "PACKED", "SHIPPED", "DELIVERED"]) {
    const response = await sellerShip.post(
      `/api/v1/seller/orders/${shopOrderId}/status`,
      { data: { status } },
    );
    expect(response.ok(), status).toBe(true);
  }

  const buyerReport = await loginApi(playwright, BUYER);
  const created = await buyerReport.post("/api/v1/complaints", {
    data: {
      shopOrderId,
      type: "WRONG_ITEM",
      description: "A different plant was delivered.",
    },
  });
  expect(created.ok(), await created.text()).toBe(true);
  complaintId = ((await created.json()).data as { id: string }).id;

  const sellerReply = await loginApi(playwright, SELLER);
  const replied = await sellerReply.post(
    `/api/v1/seller/complaints/${complaintId}/comments`,
    { data: { body: "We are checking the packing photo." } },
  );
  expect(replied.ok(), await replied.text()).toBe(true);

  announcementTitle = `Platform notice ${Date.now()}`;
  const adminNotice = await loginApi(playwright, ADMIN);
  const announced = await adminNotice.post("/api/v1/admin/announcements", {
    data: {
      title: announcementTitle,
      body: announcementBody,
      audience: "CUSTOMERS",
    },
  });
  expect(announced.ok(), await announced.text()).toBe(true);
});

test("complaint conversation is responsive in English and Bangla", async ({ browser }) => {
  for (const locale of LOCALES) {
    for (const account of [BUYER, SELLER, ADMIN]) {
      // Fresh context per role: an in-flight refresh from the previous role
      // must not be able to overwrite the next role's cookies.
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await loginBrowser(context, account, locale);
      const page = await context.newPage();
      const path =
        account === ADMIN
          ? `/admin/complaints/${complaintId}`
          : account === SELLER
            ? `/seller/complaints/${complaintId}`
            : `/complaints/${complaintId}`;
      const placeholder =
        account === ADMIN
          ? messages[locale].admin.complaints.commentPlaceholder
          : account === SELLER
            ? messages[locale].seller.complaints.commentPlaceholder
            : messages[locale].complaints.commentPlaceholder;
      await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: heightFor(width) });
        await expect(page.locator("[data-complaint-thread]")).toBeVisible();
        await expect(page.getByText("A different plant was delivered.")).toBeVisible();
        await expect(page.getByPlaceholder(placeholder)).toBeVisible();
        await assertNoOverflow(page, `complaint ${account.email} ${locale} ${width}`);
      }
      await context.close();
    }
  }

  // Interaction on the smallest mobile viewport: Shift+Enter newline, Enter
  // sends, a long unbroken message wraps, and the thread pins to the bottom.
  const context = await browser.newContext({ viewport: { width: 360, height: 844 } });
  await loginBrowser(context, BUYER, "en");
  const page = await context.newPage();
  await page.goto(`${BASE}/complaints/${complaintId}`, { waitUntil: "domcontentloaded" });
  const composer = page.getByPlaceholder(messages.en.complaints.commentPlaceholder);
  await composer.fill("Line one");
  await composer.press("Shift+Enter");
  expect(await composer.inputValue()).toContain("\n");
  const longWord = "overflow".repeat(30);
  await composer.fill(longWord);
  await composer.press("Enter");
  await expect(page.locator("[data-complaint-thread]").getByText(longWord)).toBeVisible();
  await assertNoOverflow(page, "complaint long message 360 en");
  const remaining = await page
    .locator("[data-complaint-thread]")
    .evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight);
  expect(remaining).toBeLessThan(8);
  await context.close();
});

test("admin and seller dashboards stay readable without blanking", async ({ browser }) => {
  const roles = [
    { account: ADMIN, path: "/admin" },
    { account: SELLER, path: "/seller/dashboard" },
  ] as const;

  for (const locale of LOCALES) {
    for (const role of roles) {
      // A fresh context per role avoids carrying the previous role's cookies,
      // router cache or query cache into the next dashboard.
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await loginBrowser(context, role.account, locale);
      const page = await context.newPage();
      await page.goto(`${BASE}${role.path}`, { waitUntil: "domcontentloaded" });
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: heightFor(width) });
        await expect(page.locator("[data-page-title]")).toBeVisible();
        await expect(page.getByRole("tablist").first()).toBeVisible();
        await assertNoOverflow(page, `dashboard ${role.path} ${locale} ${width}`);

        if (width === 390) {
          await page
            .getByRole("button", { name: messages[locale].admin.dashboard.today })
            .first()
            .click();
          await expect(page.locator("[data-page-title]")).toBeVisible();
          await expect(page.getByRole("tablist").first()).toBeVisible();
          await page.waitForTimeout(500);
          await assertNoOverflow(page, `dashboard period ${role.path} ${locale} ${width}`);
        }
      }
      await context.close();
    }
  }
});

test("review dialog fits every width and keeps five stars plus one comment", async ({
  page,
}) => {
  for (const locale of LOCALES) {
    await page.context().clearCookies();
    await loginBrowser(page.context(), BUYER, locale);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE}/orders/${reviewOrderId}`, { waitUntil: "domcontentloaded" });
    await page
      .getByRole("button", { name: messages[locale].reviews.writeReview })
      .first()
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: heightFor(width) });
      await expect(dialog.getByRole("radio")).toHaveCount(5);
      await expect(dialog.locator("#comment")).toBeVisible();
      await expect(dialog.locator("#review-title")).toHaveCount(0);
      await assertNoOverflow(page, `review dialog ${locale} ${width}`);
      const box = await dialog.boundingBox();
      expect(box, `review dialog box ${locale} ${width}`).not.toBeNull();
      expect(box!.width, `review dialog width ${locale} ${width}`).toBeLessThanOrEqual(width + 1);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  }
});

test("notifications list and detail dialog fit every width", async ({ page }) => {
  for (const locale of LOCALES) {
    await page.context().clearCookies();
    await loginBrowser(page.context(), BUYER, locale);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE}/notifications`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: announcementTitle }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: heightFor(width) });
      await expect(dialog.getByText(announcementBody)).toBeVisible();
      await assertNoOverflow(page, `notification dialog ${locale} ${width}`);
      const box = await dialog.boundingBox();
      expect(box, `notification box ${locale} ${width}`).not.toBeNull();
      expect(box!.width, `notification width ${locale} ${width}`).toBeLessThanOrEqual(width + 1);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    await page.setViewportSize({ width: 360, height: 844 });
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await page
      .getByRole("button", { name: new RegExp(messages[locale].notifications.title) })
      .first()
      .click();
    await expect(page.locator("[data-notification-item]").first()).toBeVisible();
    await assertNoOverflow(page, `notification bell ${locale} 360`);
    await page.keyboard.press("Escape");
  }
});

test("seller shop settings and the searchable pickup combobox fit every width", async ({
  page,
}) => {
  for (const locale of LOCALES) {
    await page.context().clearCookies();
    await loginBrowser(page.context(), SELLER, locale);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE}/seller/shop`, { waitUntil: "domcontentloaded" });
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: heightFor(width) });
      await expect(
        page.getByText(messages[locale].seller.shop.paymentMethods).first(),
      ).toBeVisible();
      await expect(
        page.getByText(messages[locale].seller.shop.acceptCod).first(),
      ).toBeVisible();
      await expect(
        page.getByText(messages[locale].seller.shop.acceptAdvance).first(),
      ).toBeVisible();
      await expect(
        page.getByRole("combobox", { name: messages[locale].seller.shop.district }).first(),
      ).toBeVisible();
      await assertNoOverflow(page, `seller shop ${locale} ${width}`);
    }
  }

  await page.context().clearCookies();
  await loginBrowser(page.context(), SELLER, "en");
  await page.setViewportSize({ width: 360, height: 844 });
  await page.goto(`${BASE}/seller/shop`, { waitUntil: "domcontentloaded" });
  const district = page.getByRole("combobox", { name: messages.en.seller.shop.district }).first();
  await district.click();
  await district.fill("Dhaka");
  await page.getByRole("option", { name: "Dhaka", exact: true }).first().click();
  await expect(district).toHaveValue("Dhaka");
  await assertNoOverflow(page, "seller shop pickup combobox 360 en");
});
