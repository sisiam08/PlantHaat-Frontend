import { describe, expect, it } from "vitest";

import {
  absoluteUrl,
  buildPageMetadata,
  categoryImageAlt,
  productImageAlt,
  shopImageAlt,
  toAbsoluteHttpsUrl,
} from "@/lib/seo";

describe("seo", () => {
  it("builds absolute production URLs", () => {
    expect(absoluteUrl("/products")).toBe("https://www.planthaat.app/products");
    expect(absoluteUrl("/products?category=indoor-plants")).toBe(
      "https://www.planthaat.app/products?category=indoor-plants",
    );
  });

  it("upgrades PlantHaat HTTP asset URLs to HTTPS on the canonical host", () => {
    expect(toAbsoluteHttpsUrl("http://planthaat.app/hero/monstera.webp")).toBe(
      "https://www.planthaat.app/hero/monstera.webp",
    );
    expect(toAbsoluteHttpsUrl("http://www.planthaat.app/hero/monstera.webp")).toBe(
      "https://www.planthaat.app/hero/monstera.webp",
    );
    expect(toAbsoluteHttpsUrl("/hero/monstera.webp")).toBe(
      "https://www.planthaat.app/hero/monstera.webp",
    );
  });

  it("builds canonical, Open Graph, and Twitter metadata with absolute titles", () => {
    const metadata = buildPageMetadata({
      title: "Buy Monstera Online in Bangladesh | PlantHaat",
      description: "A".repeat(200),
      path: "/products/monstera",
      image: "/hero/monstera.webp",
    });

    expect(metadata.title).toEqual({
      absolute: "Buy Monstera Online in Bangladesh | PlantHaat",
    });
    expect(metadata.description).toBe("A".repeat(200));
    expect(metadata.alternates?.canonical).toBe("https://www.planthaat.app/products/monstera");
    expect(metadata.openGraph).toMatchObject({
      title: "Buy Monstera Online in Bangladesh | PlantHaat",
      url: "https://www.planthaat.app/products/monstera",
      siteName: "PlantHaat",
      type: "website",
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary_large_image",
      title: "Buy Monstera Online in Bangladesh | PlantHaat",
    });
  });

  it("uses the large approved fallback image when no page image is supplied", () => {
    const metadata = buildPageMetadata({
      title: "About us | PlantHaat",
      description: "About PlantHaat",
      path: "/about",
    });
    expect(metadata.openGraph?.images).toEqual([
      {
        url: "https://www.planthaat.app/branding/og-default.jpg",
        alt: "About us | PlantHaat",
        width: 1200,
        height: 630,
      },
    ]);
    expect(metadata.twitter?.images).toEqual([
      "https://www.planthaat.app/branding/og-default.jpg",
    ]);
    expect(metadata.alternates?.canonical).toBe("https://www.planthaat.app/about");
  });

  it("creates descriptive storefront image alt text", () => {
    expect(productImageAlt("Monstera")).toBe("Monstera - Buy Online in Bangladesh | PlantHaat");
    expect(categoryImageAlt("Indoor Plants")).toBe(
      "Indoor Plants - Shop Plants Online in Bangladesh | PlantHaat",
    );
    expect(shopImageAlt("Green Nursery")).toBe("Green Nursery - Verified Nursery on PlantHaat");
  });
});
