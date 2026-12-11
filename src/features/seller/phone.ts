/** Existing seller-onboarding mobile rule (unchanged). */
export const BD_PHONE = /^(?:\+?88)?01[3-9]\d{8}$/;

/** Compare phone numbers across the stored (+880…) and entered (01…) formats. */
export function canonicalPhone(value: string | null | undefined): string {
  const digits = (value ?? "").replace(/\D/g, "");
  if (digits.length === 13 && digits.startsWith("880")) return `0${digits.slice(3)}`;
  if (digits.length === 12 && digits.startsWith("88")) return `0${digits.slice(2)}`;
  return digits;
}

/** True only when both numbers are present and represent the same number. */
export function isSamePhone(
  personalPhone: string | null | undefined,
  shopPhone: string | null | undefined,
): boolean {
  const personal = canonicalPhone(personalPhone);
  return Boolean(personal) && personal === canonicalPhone(shopPhone);
}

export function isValidBdPhone(value: string | null | undefined): boolean {
  return BD_PHONE.test((value ?? "").trim());
}

/**
 * The shop phone sent to the API. When "same as personal" is on, the current
 * personal number is authoritative and any stale shop value is ignored.
 */
export function resolveShopPhone(input: {
  samePhone: boolean;
  personalPhone: string | null | undefined;
  shopPhone: string | null | undefined;
}): string {
  return input.samePhone
    ? (input.personalPhone ?? "").trim()
    : (input.shopPhone ?? "").trim();
}
