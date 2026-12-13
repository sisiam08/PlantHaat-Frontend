import { describe, expect, it } from "vitest";

import { cartLineCount, guestCartLineCount } from "@/features/cart/line-count";
import type { CartView } from "@/features/cart/types";

function cart(
  lines: { variantId: string; quantity: number }[],
): CartView {
  return {
    shops: [
      {
        shopId: "shop-1",
        shopName: "Test shop",
        shopSlug: "test-shop",
        shop: { logoUrl: null, district: null, verified: true },
        items: lines.map((line) => ({
          variantId: line.variantId,
          productId: `product-${line.variantId}`,
          productName: "Product",
          variantName: "Standard",
          slug: "product",
          image: null,
          unitPrice: "100",
          quantity: line.quantity,
          lineTotal: String(100 * line.quantity),
          stockQty: 20,
          priceChanged: false,
          priceChangedFrom: null,
          priceChangedTo: null,
          issues: [],
        })),
        subtotal: "0",
        priceChanged: false,
        deliveryCharge: null,
      },
    ],
    subtotal: "0",
    deliveryTotal: "0",
    grandTotal: "0",
    itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
    priceChanged: false,
    changedLineCount: 0,
  };
}

describe("cart line count", () => {
  it("counts a single product once regardless of quantity", () => {
    expect(cartLineCount(cart([{ variantId: "lemon", quantity: 3 }]))).toBe(1);
  });

  it("counts distinct products/lines, not quantities", () => {
    expect(
      cartLineCount(
        cart([
          { variantId: "lemon", quantity: 3 },
          { variantId: "cocopeat", quantity: 1 },
        ]),
      ),
    ).toBe(2);
    expect(
      cartLineCount(
        cart([
          { variantId: "lemon", quantity: 3 },
          { variantId: "cocopeat", quantity: 5 },
        ]),
      ),
    ).toBe(2);
  });

  it("keeps genuinely different variants as separate lines", () => {
    expect(
      cartLineCount(
        cart([
          { variantId: "oil-100ml", quantity: 2 },
          { variantId: "oil-250ml", quantity: 1 },
        ]),
      ),
    ).toBe(2);
  });

  it("returns zero for an empty or missing cart", () => {
    expect(cartLineCount(null)).toBe(0);
    expect(cartLineCount({ ...cart([]), shops: [] })).toBe(0);
    expect(guestCartLineCount([])).toBe(0);
  });

  it("uses the same distinct-line rule for the guest cart", () => {
    expect(
      guestCartLineCount([
        { variantId: "lemon", quantity: 3 },
        { variantId: "cocopeat", quantity: 5 },
      ]),
    ).toBe(2);
  });
});
