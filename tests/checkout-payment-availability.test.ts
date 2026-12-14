import { describe, expect, it } from "vitest";

import { resolvePaymentAvailability } from "@/features/checkout/payment-availability";

const bothEnabled = {
  "payment.cod.enabled": true,
  "payment.advance.enabled": true,
  "payment.bkash.enabled": true,
};

const shopsAcceptingBoth = [{ codAllowed: true, advanceAllowed: true }];

describe("resolvePaymentAvailability", () => {
  it("offers COD and Advance when seller and platform both allow them", () => {
    const result = resolvePaymentAvailability({
      settings: bothEnabled,
      shops: shopsAcceptingBoth,
      grandTotal: 100,
      method: "COD",
    });
    expect(result.availableMethods).toEqual(["COD", "ADVANCE"]);
    expect(result.effectiveMethod).toBe("COD");
    expect(result.canPlaceOrder).toBe(true);
  });

  it("offers Advance only when a seller disables COD", () => {
    const result = resolvePaymentAvailability({
      settings: bothEnabled,
      shops: [{ codAllowed: false, advanceAllowed: true }],
      grandTotal: 100,
      method: "COD",
    });
    expect(result.availableMethods).toEqual(["ADVANCE"]);
    expect(result.effectiveMethod).toBe("ADVANCE");
  });

  it("offers COD only when platform Advance is disabled", () => {
    const result = resolvePaymentAvailability({
      settings: { ...bothEnabled, "payment.advance.enabled": false },
      shops: shopsAcceptingBoth,
      grandTotal: 100,
      method: "ADVANCE",
    });
    expect(result.availableMethods).toEqual(["COD"]);
    expect(result.effectiveMethod).toBe("COD");
  });

  it("offers no method when seller COD and platform Advance are both unavailable", () => {
    const result = resolvePaymentAvailability({
      settings: { ...bothEnabled, "payment.advance.enabled": false },
      shops: [{ codAllowed: false, advanceAllowed: true }],
      grandTotal: 100,
      method: "COD",
    });
    expect(result.availableMethods).toEqual([]);
    expect(result.canPlaceOrder).toBe(false);
  });

  it("keeps platform/admin COD restrictions above a seller's preference", () => {
    const result = resolvePaymentAvailability({
      settings: { ...bothEnabled, "payment.cod.enabled": false },
      shops: shopsAcceptingBoth,
      grandTotal: 100,
      method: "COD",
    });
    expect(result.availableMethods).toEqual(["ADVANCE"]);
    expect(result.codBlocked).toBe(true);
  });

  it("removes COD over the platform limit", () => {
    const result = resolvePaymentAvailability({
      settings: { ...bothEnabled, "order.codMaxAmount": 500 },
      shops: shopsAcceptingBoth,
      grandTotal: 501,
      method: "COD",
    });
    expect(result.codOverLimit).toBe(true);
    expect(result.availableMethods).toEqual(["ADVANCE"]);
  });

  it("requires at least one live Advance provider", () => {
    const result = resolvePaymentAvailability({
      settings: {
        "payment.cod.enabled": true,
        "payment.advance.enabled": true,
        "payment.bkash.enabled": false,
        "payment.nagad.enabled": false,
        "payment.rocket.enabled": false,
        "payment.upay.enabled": false,
      },
      shops: shopsAcceptingBoth,
      grandTotal: 100,
      method: "ADVANCE",
    });
    expect(result.advanceEnabled).toBe(false);
    expect(result.availableMethods).toEqual(["COD"]);
  });

  it("does not offer a method for an empty cart", () => {
    const result = resolvePaymentAvailability({
      settings: bothEnabled,
      shops: [],
      grandTotal: 0,
      method: "COD",
    });
    expect(result.availableMethods).toEqual([]);
    expect(result.canPlaceOrder).toBe(false);
  });
});
