import type { Metadata } from "next";

export const SITE_URL = "https://www.planthaat.app";
export const SITE_NAME = "PlantHaat";
export const SUPPORT_EMAIL = "support@planthaat.app";
export const SUPPORT_PHONE = "01516603630";
/** Large 1200x630 fallback derived from the approved banner artwork. */
export const DEFAULT_OG_IMAGE = "/branding/og-default.jpg";

const LOCAL_HOSTS = /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/i;

export function absoluteUrl(path = "/"): string {
  return new URL(path, SITE_URL).toString();
}

export function toAbsoluteHttpsUrl(value: string | null | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  try {
    const url = new URL(value, SITE_URL);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return undefined;
    }
    if (!LOCAL_HOSTS.test(url.hostname)) {
      if (url.hostname === "planthaat.app") {
        url.hostname = "www.planthaat.app";
      }
      if (url.protocol === "http:") {
        url.protocol = "https:";
      }
    }
    return url.toString();
  } catch {
    return undefined;
  }
}

export function truncateText(value: string | null | undefined, maxLength = 160): string {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

export function productImageAlt(name: string): string {
  return `${name} - Buy Online in Bangladesh | PlantHaat`;
}

export function categoryImageAlt(name: string): string {
  return `${name} - Shop Plants Online in Bangladesh | PlantHaat`;
}

export function shopImageAlt(name: string): string {
  return `${name} - Verified Nursery on PlantHaat`;
}

export function buildPageMetadata({
  title,
  description,
  path,
  image,
  type = "website",
}: {
  title: string;
  description: string;
  path: string;
  image?: string | null;
  type?: "website" | "article";
}): Metadata {
  const canonical = absoluteUrl(path);
  const explicitImage = image ? toAbsoluteHttpsUrl(image) : undefined;
  const imageUrl = explicitImage ?? absoluteUrl(DEFAULT_OG_IMAGE);
  const cleanDescription = description.replace(/\s+/g, " ").trim();

  return {
    title: { absolute: title },
    description: cleanDescription,
    alternates: { canonical },
    openGraph: {
      title,
      description: cleanDescription,
      url: canonical,
      siteName: SITE_NAME,
      locale: "en_BD",
      type,
      images: [
        {
          url: imageUrl,
          alt: title,
          ...(explicitImage ? {} : { width: 1200, height: 630 }),
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: cleanDescription,
      images: [imageUrl],
    },
  };
}
