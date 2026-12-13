export const BRANDING_ASSETS = {
  /**
   * The supplied horizontal SVG file is named without the closing parenthesis
   * (`logo-primary(horizontal).svg`). The file is used as provided; it must not
   * be renamed or regenerated.
   */
  horizontal: "/branding/logo-primary(horizontal).svg",
  horizontalPng: "/branding/logo-primary(horizontal).png",
  vertical: "/branding/logo-primary(vertical).svg",
  symbol: "/branding/logo-symbol.svg",
  favicon: "/favicon.ico",
  favicon32: "/branding/favicon-32.png",
  favicon48: "/branding/favicon-48.png",
  appleTouch: "/branding/apple-touch-icon.png",
  pwa192: "/branding/pwa-192.png",
  pwa512: "/branding/pwa-512.png",
} as const;

export type LogoVariant = "horizontal" | "vertical" | "symbol";

export function logoSource(variant: LogoVariant): string {
  if (variant === "vertical") return BRANDING_ASSETS.vertical;
  if (variant === "symbol") return BRANDING_ASSETS.symbol;
  return BRANDING_ASSETS.horizontal;
}

export const LOGO_DIMENSIONS: Record<LogoVariant, { width: number; height: number }> = {
  horizontal: { width: 1200, height: 400 },
  vertical: { width: 800, height: 620 },
  symbol: { width: 512, height: 512 },
};
