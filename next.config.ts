import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim();
const isProduction = process.env.NODE_ENV === "production";
const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim();
const realtimeUrl = (process.env.NEXT_PUBLIC_REALTIME_URL ?? "").trim();
const localOrigin = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i;
// The isolated Playwright stack runs a production build against local uploads.
// Detect it from its local site/realtime origins so the image optimizer can
// load those fixtures without loosening a deployed production build.
const isLocalStack = localOrigin.test(siteUrl) || localOrigin.test(realtimeUrl);
// With Cloudinary configured, production only allows its host. Without it
// (offline/dev) local images keep working.
const allowLocalImages = !isProduction || !cloudName || isLocalStack;

const nextConfig: NextConfig = {
  // Allow a throwaway production build in a separate output directory (used for
  // local perf measurement) without clobbering the dev server's `.next`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  experimental: {
    // Session-expired dialog for dead sessions on server navigations: render
    // the segment's unauthorized UI at the same URL instead of redirecting.
    authInterrupts: true,
    // Next 16.4 false-positives on deliberate redirects from auth-gated layouts
    // (e.g. /seller/* → /login). Validate only segments that opt in with
    // `export const instant = true` (public routes); dashboard groups opt out.
    instantInsights: {
      validationLevel: "manual-warning",
    },
  },
  images: {
    // Placeholder home banners are local SVGs (swapped for raster artwork by the
    // developer). Allow SVGs through the optimizer; content is first-party only.
    dangerouslyAllowSVG: true,
    contentDispositionType: "attachment",
    // The dev backend serves uploads from http://localhost:5000, which resolves
    // to a private IP and is blocked by the optimizer's SSRF guard ("url"
    // parameter is not allowed"). Keep that allowance only while local images
    // are the configured source (dev, or a production deploy with no CDN).
    dangerouslyAllowLocalIP: allowLocalImages,
    // Production allows only the Cloudinary host (scoped to the cloud name);
    // localhost is allowed in dev only for local/seed images.
    remotePatterns: [
      ...(cloudName
        ? [
            {
              protocol: "https" as const,
              hostname: "res.cloudinary.com",
              pathname: `/${cloudName}/**`,
            },
          ]
        : []),
      ...(allowLocalImages
        ? [
            { protocol: "http" as const, hostname: "localhost", port: "5000" },
            { protocol: "http" as const, hostname: "127.0.0.1", port: "5000" },
            { protocol: "http" as const, hostname: "localhost", port: "5001" },
            { protocol: "http" as const, hostname: "127.0.0.1", port: "5001" },
            { protocol: "https" as const, hostname: "picsum.photos" },
          ]
        : []),
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    const security = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ];
    const noindex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
    const privatePaths = [
      "/seller/:path*",
      "/admin/:path*",
      "/account/:path*",
      "/checkout",
      "/cart",
      "/orders/:path*",
      "/notifications",
      "/wishlist",
      "/complaints/:path*",
    ];
    const rules = [
      { source: "/:path*", headers: security },
      ...privatePaths.map((source) => ({ source, headers: noindex })),
    ];
    // CSP is applied to production builds only, so the dev server (HMR/Turbopack
    // needs eval and inline bootstrap) is not disturbed.
    if (process.env.NODE_ENV === "production") {
      const realtime = realtimeUrl;
      const realtimeWs = realtime.replace(/^http/, "ws");
      // The isolated Playwright stack serves uploads from :5001 while the build
      // is otherwise production-configured. Only add the local origins when the
      // configured realtime origin is itself local, so deployed CSPs stay strict.
      const localStack = isLocalStack;
      const connect = ["'self'", realtime, realtimeWs, "http://localhost:5000", "http://127.0.0.1:5000"]
        .filter(Boolean)
        .join(" ");
      const imgSrc = [
        "'self'",
        "data:",
        "blob:",
        ...(cloudName ? ["https://res.cloudinary.com"] : []),
        ...(allowLocalImages || localStack
          ? [
              "http://localhost:5000",
              "http://127.0.0.1:5000",
              "http://localhost:5001",
              "http://127.0.0.1:5001",
            ]
          : []),
      ].join(" ");
      const csp = [
        "default-src 'self'",
        `img-src ${imgSrc}`,
        "script-src 'self' 'unsafe-inline'",
        "style-src 'self' 'unsafe-inline'",
        "font-src 'self' data:",
        `connect-src ${connect}`,
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "object-src 'none'",
      ].join("; ");
      rules.push({
        source: "/:path*",
        headers: [{ key: "Content-Security-Policy", value: csp }],
      });
    }
    return rules;
  },
};

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl(nextConfig);
