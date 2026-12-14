import { describe, expect, it } from "vitest";

import { addressOptionalFields } from "@/features/addresses/payload";

describe("addressOptionalFields", () => {
  it("sends null when an edit explicitly clears thana and postal code", () => {
    expect(addressOptionalFields({ thanaId: "", postalCode: "" }, true)).toEqual({
      thanaId: null,
      postalCode: null,
    });
  });

  it("treats whitespace-only postal code as cleared on edit", () => {
    expect(addressOptionalFields({ thanaId: "thana-1", postalCode: "   " }, true)).toEqual({
      thanaId: "thana-1",
      postalCode: null,
    });
  });

  it("keeps entered values on edit", () => {
    expect(addressOptionalFields({ thanaId: "thana-1", postalCode: "1216" }, true)).toEqual({
      thanaId: "thana-1",
      postalCode: "1216",
    });
  });

  it("omits empty optional fields when creating a new address", () => {
    expect(addressOptionalFields({ thanaId: "", postalCode: " " }, false)).toEqual({
      thanaId: undefined,
      postalCode: undefined,
    });
  });
});
