import { existsSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import manifest from "@/app/manifest";
import { BRANDING_ASSETS, LOGO_DIMENSIONS, logoSource } from "@/lib/branding";

const publicDir = join(process.cwd(), "public");

describe("branding assets", () => {
  it("references the exact owner-provided files without renaming them", () => {
    expect(logoSource("horizontal")).toBe("/branding/logo-primary(horizontal).svg");
    expect(logoSource("vertical")).toBe("/branding/logo-primary(vertical).svg");
    expect(logoSource("symbol")).toBe("/branding/logo-symbol.svg");
    for (const path of Object.values(BRANDING_ASSETS)) {
      const file =
        path === "/favicon.ico"
          ? join(process.cwd(), "src", "app", "favicon.ico")
          : join(publicDir, path.replace(/^\//, ""));
      expect(existsSync(file), path).toBe(true);
    }
  });

  it("keeps logo aspect ratios in the declared dimensions", () => {
    expect(LOGO_DIMENSIONS.horizontal.width / LOGO_DIMENSIONS.horizontal.height).toBeCloseTo(3);
    expect(LOGO_DIMENSIONS.vertical.width / LOGO_DIMENSIONS.vertical.height).toBeCloseTo(800 / 620);
    expect(LOGO_DIMENSIONS.symbol.width).toBe(LOGO_DIMENSIONS.symbol.height);
  });

  it("exposes the supplied PWA, favicon and Apple icons in the manifest", () => {
    const data = manifest();
    const sources = (data.icons ?? []).map((icon) => icon.src);
    expect(sources).toContain(BRANDING_ASSETS.pwa192);
    expect(sources).toContain(BRANDING_ASSETS.pwa512);
    expect(sources).toContain(BRANDING_ASSETS.favicon32);
    expect(sources).toContain(BRANDING_ASSETS.favicon48);
    expect(sources).toContain(BRANDING_ASSETS.appleTouch);
    expect(sources).toContain(BRANDING_ASSETS.favicon);
    expect(data.theme_color).toBe("#2e4b2b");
  });
});
