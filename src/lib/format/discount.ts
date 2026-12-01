/**
 * Percentage saved when the compare-at ("original") price is strictly greater
 * than the selling price. Returns null for missing, zero, equal or lower values
 * so no badge is rendered for an invalid or absent discount.
 */
export function discountPercent(
  price: string | number | null | undefined,
  compareAt: string | number | null | undefined,
): number | null {
  const selling = Number(price);
  const original = Number(compareAt);
  if (
    !Number.isFinite(selling) ||
    !Number.isFinite(original) ||
    selling <= 0 ||
    original <= selling
  ) {
    return null;
  }
  return Math.round((1 - selling / original) * 100);
}
