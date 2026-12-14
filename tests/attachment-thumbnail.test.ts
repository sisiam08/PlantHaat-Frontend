import { describe, expect, it } from "vitest";

import { attachmentThumbnailUrl } from "@/lib/images/thumbnail";

const base = "https://res.cloudinary.com/demo/image/upload";
const expected = (width: number) =>
  `https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_${width}`;

describe("attachmentThumbnailUrl", () => {
  it("inserts a sized transform before the version for a Cloudinary image", () => {
    expect(attachmentThumbnailUrl(`${base}/v123/reviews/a.jpg`, 192)).toBe(
      `${expected(192)}/v123/reviews/a.jpg`,
    );
  });

  it("replaces an existing transform instead of chaining one", () => {
    expect(attachmentThumbnailUrl(`${base}/f_auto,q_auto,w_2000/v123/reviews/a.jpg`, 160)).toBe(
      `${expected(160)}/v123/reviews/a.jpg`,
    );
  });

  it("leaves external, local and placeholder URLs unchanged", () => {
    expect(attachmentThumbnailUrl("https://example.com/a.jpg", 160)).toBe(
      "https://example.com/a.jpg",
    );
    expect(attachmentThumbnailUrl("/placeholders/plant-placeholder.webp", 160)).toBe(
      "/placeholders/plant-placeholder.webp",
    );
  });

  it("preserves query strings and non-image Cloudinary assets", () => {
    expect(attachmentThumbnailUrl(`${base}/v123/reviews/a.jpg?download=1`, 160)).toBe(
      `${expected(160)}/v123/reviews/a.jpg?download=1`,
    );
    expect(
      attachmentThumbnailUrl("https://res.cloudinary.com/demo/video/upload/v1/a.mp4", 160),
    ).toBe("https://res.cloudinary.com/demo/video/upload/v1/a.mp4");
  });

  it("does not treat an external host containing the Cloudinary hostname as trusted", () => {
    const spoofed = "https://evil.example/res.cloudinary.com/image/upload/v1/a.jpg";
    expect(attachmentThumbnailUrl(spoofed, 160)).toBe(spoofed);
  });

  it("leaves signed Cloudinary URLs untouched", () => {
    const signed = `${base}/s--abc123--/v123/reviews/a.jpg`;
    expect(attachmentThumbnailUrl(signed, 160)).toBe(signed);
  });

  it("never transforms PDFs or private raw documents", () => {
    expect(attachmentThumbnailUrl(`${base}/v123/reviews/a.pdf`, 160)).toBe(
      `${base}/v123/reviews/a.pdf`,
    );
    expect(
      attachmentThumbnailUrl(
        "https://res.cloudinary.com/demo/raw/upload/v123/planthaat/documents/a.pdf",
        160,
      ),
    ).toBe("https://res.cloudinary.com/demo/raw/upload/v123/planthaat/documents/a.pdf");
  });

  it("handles missing values", () => {
    expect(attachmentThumbnailUrl(null)).toBeNull();
    expect(attachmentThumbnailUrl(undefined)).toBeUndefined();
  });
});
