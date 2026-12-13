import { queryKeys } from "@/lib/api/query-keys";

/**
 * One cache key for a district-scoped cart quote, shared by the cart and
 * checkout so a quote fetched on one page is reused by the other and stale
 * responses stay isolated per district/thana.
 */
export function cartQuoteKey(
  districtId: number | "" | null | undefined,
  thanaId: string | null | undefined,
): (string | number)[] {
  return [...queryKeys.cart, districtId ? districtId : 0, thanaId || "none"];
}
