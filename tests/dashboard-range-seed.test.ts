import { describe, expect, it } from "vitest";

import { isInitialRange } from "@/components/dashboard/range";

describe("isInitialRange", () => {
  const initial = { from: "2026-11-15T00:00:00.000Z", to: "2026-12-14T17:59:59.999Z", preset: "30d" };

  it("seeds the exact server period", () => {
    expect(isInitialRange({ ...initial }, initial)).toBe(true);
  });

  it("does not seed a newly selected period (the stale-data regression)", () => {
    expect(
      isInitialRange(
        { from: "2026-12-08T00:00:00.000Z", to: "2026-12-14T17:59:59.999Z", preset: "7d" },
        initial,
      ),
    ).toBe(false);
  });

  it("falls back to the 30-day default when no server range is supplied", () => {
    expect(isInitialRange({ from: "a", to: "b", preset: "30d" })).toBe(true);
    expect(isInitialRange({ from: "a", to: "b", preset: "7d" })).toBe(false);
  });
});
