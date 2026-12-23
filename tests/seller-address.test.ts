// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  isSameAddress,
  normalizeAddress,
  resolveShopAddress,
} from "@/features/seller/address";

describe("seller onboarding shared personal/shop address", () => {
  it("recognises the same address with different casing and whitespace", () => {
    expect(normalizeAddress("  House  12,  Mirpur, Dhaka ")).toBe(
      "house 12, mirpur, dhaka",
    );
    expect(isSameAddress("House 12, Mirpur, Dhaka", "Zindabazar, Sylhet")).toBe(false);
    expect(isSameAddress("House 12, Mirpur, Dhaka", " house 12, mirpur, dhaka ")).toBe(
      true,
    );
  });

  it("stays unchecked for different addresses or an empty personal address", () => {
    expect(isSameAddress("Mirpur, Dhaka", "Zindabazar, Sylhet")).toBe(false);
    expect(isSameAddress("", "")).toBe(false);
    expect(isSameAddress(null, "Mirpur, Dhaka")).toBe(false);
    expect(isSameAddress("Mirpur, Dhaka", null)).toBe(false);
  });

  it("submits the current personal address when the checkbox is checked", () => {
    expect(
      resolveShopAddress({
        sameAddress: true,
        personalAddress: "House 12, Mirpur, Dhaka",
        shopAddress: "",
      }),
    ).toBe("House 12, Mirpur, Dhaka");

    expect(
      resolveShopAddress({
        sameAddress: true,
        personalAddress: "House 14, Banani, Dhaka",
        shopAddress: "Stale pickup address",
      }),
    ).toBe("House 14, Banani, Dhaka");
  });

  it("keeps a separately entered shop address when the checkbox is unchecked", () => {
    const previouslyEntered = "  Zindabazar, Sylhet ";
    expect(
      resolveShopAddress({
        sameAddress: false,
        personalAddress: "House 12, Mirpur, Dhaka",
        shopAddress: previouslyEntered,
      }),
    ).toBe("Zindabazar, Sylhet");

    const checked = resolveShopAddress({
      sameAddress: true,
      personalAddress: "House 12, Mirpur, Dhaka",
      shopAddress: previouslyEntered,
    });
    const unchecked = resolveShopAddress({
      sameAddress: false,
      personalAddress: "House 12, Mirpur, Dhaka",
      shopAddress: previouslyEntered,
    });
    expect(checked).toBe("House 12, Mirpur, Dhaka");
    expect(unchecked).toBe("Zindabazar, Sylhet");
  });
});
