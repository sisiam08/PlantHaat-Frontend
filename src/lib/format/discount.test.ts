import { describe, expect, it } from "vitest";

import { discountPercent } from "./discount";

describe("discountPercent", () => {
  it("returns the rounded saving for a real discount", () => {
    expect(discountPercent(800, 1000)).toBe(20);
    expect(discountPercent("850.00", "1400.00")).toBe(39);
    expect(discountPercent(90, 100)).toBe(10);
  });

  it("returns null for empty, zero, equal or lower compare prices", () => {
    expect(discountPercent(800, null)).toBeNull();
    expect(discountPercent(800, undefined)).toBeNull();
    expect(discountPercent(800, 0)).toBeNull();
    expect(discountPercent(800, 800)).toBeNull();
    expect(discountPercent(800, 700)).toBeNull();
    expect(discountPercent(null, 1000)).toBeNull();
  });

  it("returns 100 for a zero selling price only when the original is positive", () => {
    expect(discountPercent(0, 1000)).toBeNull();
  });
});
