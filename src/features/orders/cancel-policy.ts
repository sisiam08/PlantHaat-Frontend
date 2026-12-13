/** Owner policy: customers may cancel only before PACKED and within 2 hours. */
export const CUSTOMER_CANCEL_WINDOW_MS = 2 * 60 * 60 * 1000;

/** Statuses from which a customer may cancel (anything before PACKED). */
const CUSTOMER_CANCELLABLE_STATUSES = new Set(["PENDING", "CONFIRMED"]);

/**
 * Whether the customer-facing Cancel action should be shown for a shop order.
 * Exactly at the 2-hour boundary is NOT cancellable (matches the backend).
 */
export function isCustomerCancellable(
  status: string,
  placedAt: string | null | undefined,
  nowMs: number,
): boolean {
  if (!CUSTOMER_CANCELLABLE_STATUSES.has(status)) return false;
  if (!placedAt) return false;
  const placedAtMs = new Date(placedAt).getTime();
  if (!Number.isFinite(placedAtMs)) return false;
  return nowMs - placedAtMs < CUSTOMER_CANCEL_WINDOW_MS;
}
