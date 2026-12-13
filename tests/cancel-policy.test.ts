import { describe, expect, it } from "vitest";

import { CUSTOMER_CANCEL_WINDOW_MS, isCustomerCancellable } from "@/features/orders/cancel-policy";

const NOW = new Date("2026-12-13T12:00:00.000Z").getTime();
const ago = (ms: number) => new Date(NOW - ms).toISOString();

describe("isCustomerCancellable", () => {
  it("allows PENDING and CONFIRMED within two hours", () => {
    expect(isCustomerCancellable("PENDING", ago(60_000), NOW)).toBe(true);
    expect(isCustomerCancellable("CONFIRMED", ago(CUSTOMER_CANCEL_WINDOW_MS - 1), NOW)).toBe(true);
  });

  it("rejects exactly at and after the two-hour boundary", () => {
    expect(isCustomerCancellable("PENDING", ago(CUSTOMER_CANCEL_WINDOW_MS), NOW)).toBe(false);
    expect(isCustomerCancellable("CONFIRMED", ago(CUSTOMER_CANCEL_WINDOW_MS + 1), NOW)).toBe(false);
  });

  it("rejects statuses at or after PACKED", () => {
    for (const status of ["PACKED", "SHIPPED", "DELIVERED", "CANCELLED", "FAILED_DELIVERY"]) {
      expect(isCustomerCancellable(status, ago(60_000), NOW)).toBe(false);
    }
  });

  it("rejects a missing or invalid placedAt", () => {
    expect(isCustomerCancellable("PENDING", null, NOW)).toBe(false);
    expect(isCustomerCancellable("PENDING", "not-a-date", NOW)).toBe(false);
  });
});
