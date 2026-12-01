import { describe, expect, it } from "vitest";

import {
  isPlaceholderImageUrl,
  PLANT_PLACEHOLDER,
  resolveImageSrc,
} from "./cloudinary-loader";

describe("image placeholder resolution", () => {
  it("uses the static placeholder for empty and demo URLs", () => {
    expect(resolveImageSrc(null)).toBe(PLANT_PLACEHOLDER);
    expect(resolveImageSrc(undefined)).toBe(PLANT_PLACEHOLDER);
    expect(
      resolveImageSrc("https://res.cloudinary.com/demo/image/upload/images/product/x.webp"),
    ).toBe(PLANT_PLACEHOLDER);
    expect(
      resolveImageSrc("https://res.cloudinary.com/demo/image/upload/images/category/x.webp"),
    ).toBe(PLANT_PLACEHOLDER);
    expect(resolveImageSrc("https://picsum.photos/seed/1/800/600")).toBe(PLANT_PLACEHOLDER);
  });

  it("keeps real Cloudinary and local uploads", () => {
    const real = "https://res.cloudinary.com/demo/image/upload/products/u1/x.webp";
    expect(isPlaceholderImageUrl(real)).toBe(false);
    expect(resolveImageSrc(real)).toBe(real);
    expect(resolveImageSrc("/uploads/public/x.webp")).toBe("/uploads/public/x.webp");
  });
});
