/** Single selectable payout provider list. BANK is legacy and read-only. */
export const PAYOUT_METHODS = ["BKASH", "NAGAD", "ROCKET", "UPAY"] as const;

export type PayoutProvider = (typeof PAYOUT_METHODS)[number];

export function isPayoutProvider(value: string): value is PayoutProvider {
  return (PAYOUT_METHODS as readonly string[]).includes(value);
}
