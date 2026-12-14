import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ProductGallery } from "@/features/catalog/components/product-gallery";

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
class IntersectionObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
globalThis.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;
globalThis.IntersectionObserver =
  IntersectionObserverMock as unknown as typeof IntersectionObserver;

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }),
});

const images = [
  { url: "https://res.cloudinary.com/demo/image/upload/v1/a.webp", altText: "Monstera leaf" },
  { url: "https://res.cloudinary.com/demo/image/upload/v1/b.webp", altText: "Monstera pot" },
  { url: "https://res.cloudinary.com/demo/image/upload/v1/c.webp", altText: "Monstera close-up" },
];

describe("ProductGallery", () => {
  it("renders one shared image tree instead of desktop and mobile copies", () => {
    const { container } = render(
      <ProductGallery images={images} alt="Monstera" label="Product images" />,
    );

    // Three main slides + three thumbnails. The previous desktop/mobile split
    // rendered ten images for the same three photos.
    expect(container.querySelectorAll("img")).toHaveLength(6);
    expect(container.querySelectorAll("img").length).toBeLessThan(images.length * 4);
    expect(container.querySelector('[aria-current="true"]')).not.toBeNull();
  });

});
