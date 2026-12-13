import type { CartView } from "./types";

/**
 * The navbar badge counts distinct cart lines (variant identity), never the
 * summed quantities. The cart API and guest store both key lines by variantId.
 */
export function cartLineCount(cart: CartView | null | undefined): number {
  if (!cart) return 0;
  const variants = new Set<string>();
  for (const shop of cart.shops) {
    for (const item of shop.items) {
      variants.add(item.variantId);
    }
  }
  return variants.size;
}

export function guestCartLineCount(
  lines: { variantId: string; quantity?: number }[],
): number {
  return new Set(lines.map((line) => line.variantId)).size;
}
