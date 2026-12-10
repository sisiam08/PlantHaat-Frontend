import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/seo";

const PRIVATE_ROUTES = [
  "/admin",
  "/seller",
  "/dashboard",
  "/cart",
  "/checkout",
  "/account",
  "/orders",
  "/wishlist",
  "/notifications",
  "/complaints",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/session-expired",
  "/not-allowed",
  "/auth",
  "/dev",
  "/api/",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: PRIVATE_ROUTES,
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
