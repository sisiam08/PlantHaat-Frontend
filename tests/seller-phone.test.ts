// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  BD_PHONE,
  canonicalPhone,
  isSamePhone,
  isValidBdPhone,
  resolveShopPhone,
} from "@/features/seller/phone";

describe("seller onboarding shared personal/shop phone", () => {
  it("recognises the same number stored in different formats", () => {
    expect(canonicalPhone("+8801712345678")).toBe("01712345678");
    expect(canonicalPhone("8801712345678")).toBe("01712345678");
    expect(canonicalPhone("+880 1712-345678")).toBe("01712345678");
    expect(isSamePhone("+8801712345678", "01712345678")).toBe(true);
    expect(isSamePhone("01712345678", "+8801712345678")).toBe(true);
  });

  it("stays unchecked for different numbers or an empty personal number", () => {
    expect(isSamePhone("+8801712345678", "01812345678")).toBe(false);
    expect(isSamePhone("", "")).toBe(false);
    expect(isSamePhone(null, "01712345678")).toBe(false);
    expect(isSamePhone("01712345678", null)).toBe(false);
  });

  it("submits the current personal number when the checkbox is checked", () => {
    // Scenario 1: checked and submitted.
    expect(
      resolveShopPhone({
        samePhone: true,
        personalPhone: "+8801712345678",
        shopPhone: "",
      }),
    ).toBe("+8801712345678");

    // Scenario 2: personal number changed after checking -> new value wins,
    // even though a stale shop value is still present.
    expect(
      resolveShopPhone({
        samePhone: true,
        personalPhone: "+8801812345678",
        shopPhone: "01712345678",
      }),
    ).toBe("+8801812345678");
  });

  it("keeps a separately entered shop number when the checkbox is unchecked", () => {
    // Scenario 3 and 6: toggling off restores the previously entered number.
    expect(
      resolveShopPhone({
        samePhone: false,
        personalPhone: "+8801712345678",
        shopPhone: " 01812345678 ",
      }),
    ).toBe("01812345678");

    const previouslyEntered = "01812345678";
    const checked = resolveShopPhone({
      samePhone: true,
      personalPhone: "+8801712345678",
      shopPhone: previouslyEntered,
    });
    const unchecked = resolveShopPhone({
      samePhone: false,
      personalPhone: "+8801712345678",
      shopPhone: previouslyEntered,
    });
    expect(checked).toBe("+8801712345678");
    expect(unchecked).toBe(previouslyEntered);
  });

  it("does not weaken the existing Bangladeshi mobile validation", () => {
    // Scenario 7: invalid personal/shop values are rejected.
    expect(isValidBdPhone("01712345678")).toBe(true);
    expect(isValidBdPhone("+8801712345678")).toBe(true);
    expect(isValidBdPhone(" 01812345678 ")).toBe(true);
    expect(isValidBdPhone("123456")).toBe(false);
    expect(isValidBdPhone("+8801712345")).toBe(false);
    expect(isValidBdPhone("")).toBe(false);
    expect(BD_PHONE.test("01912345678")).toBe(true);
  });
});
