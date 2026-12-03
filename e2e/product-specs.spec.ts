import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

import {
  BASE,
  BUYER,
  SELLER,
  loginApi,
  loginBrowser,
  requireStack,
} from "./part4-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);
requireStack();

const RAW = /[{}]|\[object|productKinds\.|\b[A-Z][A-Z0-9]+(?:_[A-Z0-9]+)+\b/;

async function mainText(page: Page): Promise<string> {
  return page.locator("main").evaluate((element) => {
    const clone = element.cloneNode(true) as HTMLElement;
    clone.querySelectorAll("script, style").forEach((node) => node.remove());
    return clone.textContent ?? "";
  });
}

async function categoryId(api: APIRequestContext, slug: string): Promise<string> {
  const response = await api.get("/api/v1/categories");
  const tree = (await response.json()).data as Array<{
    slug: string;
    id: string;
    children: Array<{ slug: string; id: string }>;
  }>;
  for (const category of tree) {
    if (category.slug === slug) return category.id;
    const child = category.children.find((entry) => entry.slug === slug);
    if (child) return child.id;
  }
  throw new Error(`category not found: ${slug}`);
}

test("specifications are grouped, adjacent and free of raw values", async ({ page, context }) => {
  for (const locale of ["en", "bn"] as const) {
    await context.addCookies([
      { name: "NEXT_LOCALE", value: locale, domain: "localhost", path: "/" },
    ]);
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${BASE}/products/test-pot-product`, { waitUntil: "networkidle" });
      const text = await mainText(page);
      expect(text, `${locale}-${width}`).not.toMatch(RAW);
      expect(text).toContain(locale === "en" ? "Clay or terracotta" : "কাদামাটি");
      expect(text).toContain(locale === "en" ? "Dimensions" : "মাপ");

      const rows = page.locator("#care dl").first().locator("> div");
      const first = rows.first();
      const dt = await first.locator("dt").boundingBox();
      const dd = await first.locator("dd").boundingBox();
      expect(dt && dd).toBeTruthy();
      if (width >= 768) {
        expect(Math.abs((dt!.y ?? 0) - (dd!.y ?? 0))).toBeLessThanOrEqual(2);
        expect((dd!.x ?? 0) - ((dt!.x ?? 0) + (dt!.width ?? 0))).toBeLessThanOrEqual(24);
        expect(dt!.width).toBeLessThanOrEqual(14 * 16 + 1);
      } else {
        expect((dd!.y ?? 0)).toBeGreaterThanOrEqual((dt!.y ?? 0) + (dt!.height ?? 0) - 1);
        expect(Math.abs((dd!.x ?? 0) - (dt!.x ?? 0))).toBeLessThanOrEqual(1);
      }
    }
  }
});

test("variant names on the PDP and cart are formatted", async ({ page, playwright }) => {
  const seller = await loginApi(playwright, SELLER);
  const category = await categoryId(seller, "test-generic");
  const stamp = Date.now();
  const created = await seller.post("/api/v1/seller/products", {
    data: {
      categoryId: category,
      name: `Raw Variant ${stamp}`,
      description: "Variant name formatting fixture.",
      attributes: { material: "Plastic", usageNotes: "Fixture." },
      variants: [
        {
          name: "CLAY_TERRACOTTA",
          price: 111,
          stockQty: 5,
          lowStockThreshold: 1,
          isActive: true,
          attributes: {},
        },
        {
          name: "LARGE",
          price: 222,
          stockQty: 5,
          lowStockThreshold: 1,
          isActive: true,
          attributes: {},
        },
      ],
      images: [{ url: "/placeholders/plant-placeholder.webp", isPrimary: true }],
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const product = (await created.json()).data as {
    id: string;
    slug: string;
    variants: Array<{ id: string }>;
  };

  const buyer = await loginApi(playwright, BUYER);
  try {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${BASE}/products/${product.slug}`, { waitUntil: "networkidle" });
    const productText = await mainText(page);
    expect(productText).not.toMatch(RAW);

    await buyer.delete("/api/v1/cart");
    const added = await buyer.put("/api/v1/cart/items", {
      data: { variantId: product.variants[0].id, quantity: 1 },
    });
    expect(added.ok(), await added.text()).toBeTruthy();

    await loginBrowser(page.context(), BUYER);
    await page.goto(`${BASE}/cart`, { waitUntil: "networkidle" });
    const cartText = await mainText(page);
    expect(cartText).not.toMatch(RAW);
  } finally {
    await seller.delete(`/api/v1/seller/products/${product.id}`);
  }
});
