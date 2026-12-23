/** Compare addresses ignoring surrounding/repeated whitespace and letter case. */
export function normalizeAddress(value: string | null | undefined): string {
  return (value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

/** True only when both addresses are present and match after normalization. */
export function isSameAddress(
  personalAddress: string | null | undefined,
  shopAddress: string | null | undefined,
): boolean {
  const personal = normalizeAddress(personalAddress);
  return Boolean(personal) && personal === normalizeAddress(shopAddress);
}

/**
 * The shop address sent to the API. When "same as personal" is on, the current
 * personal address is authoritative and any stale shop value is ignored.
 */
export function resolveShopAddress(input: {
  sameAddress: boolean;
  personalAddress: string | null | undefined;
  shopAddress: string | null | undefined;
}): string {
  return input.sameAddress
    ? (input.personalAddress ?? "").trim()
    : (input.shopAddress ?? "").trim();
}
