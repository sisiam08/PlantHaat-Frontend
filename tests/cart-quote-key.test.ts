import { describe, expect, it } from "vitest";

import { cartQuoteKey } from "@/features/cart/query-key";

describe("cartQuoteKey", () => {
  it("matches the cart's district/thana cache key shape", () => {
    expect(cartQuoteKey(20, undefined)).toEqual(["cart", 20, "none"]);
    expect(cartQuoteKey("", null)).toEqual(["cart", 0, "none"]);
    expect(cartQuoteKey(20, "thana-1")).toEqual(["cart", 20, "thana-1"]);
  });

  it("isolates districts and thanas so a stale response cannot overwrite a newer one", () => {
    expect(cartQuoteKey(20, undefined)).not.toEqual(cartQuoteKey(21, undefined));
    expect(cartQuoteKey(20, "thana-1")).not.toEqual(cartQuoteKey(20, "thana-2"));
  });
});
