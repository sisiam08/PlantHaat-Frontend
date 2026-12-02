import { describe, expect, it } from "vitest";

import { suggestKind } from "./suggest-kind";

describe("suggestKind", () => {
  it("recognises English category names", () => {
    expect(suggestKind("Indoor Plants")).toBe("PLANT");
    expect(suggestKind("Seeds")).toBe("SEED");
    expect(suggestKind("Pots & Planters")).toBe("CONTAINER");
    expect(suggestKind("Soil & Growing Media")).toBe("SOIL");
    expect(suggestKind("Fertilizers")).toBe("FERTILIZER");
    expect(suggestKind("Gardening Tools")).toBe("TOOL");
    expect(suggestKind("Bonsai Trees")).toBe("PLANT");
  });

  it("recognises Bengali names", () => {
    expect(suggestKind("গাছ")).toBe("PLANT");
    expect(suggestKind("বীজ")).toBe("SEED");
    expect(suggestKind("টব")).toBe("CONTAINER");
    expect(suggestKind("মাটি")).toBe("SOIL");
    expect(suggestKind("সার")).toBe("FERTILIZER");
    expect(suggestKind("সরঞ্জাম")).toBe("TOOL");
  });

  it("falls back to explicit GENERIC for unknown names", () => {
    expect(suggestKind("Gift cards")).toBe("GENERIC");
  });
});
