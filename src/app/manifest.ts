import type { MetadataRoute } from "next";

import { BRANDING_ASSETS } from "@/lib/branding";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PlantHaat",
    short_name: "PlantHaat",
    description:
      "Bangladesh's multi-vendor plant marketplace — verified nurseries, cash on delivery.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f8f5ec",
    theme_color: "#2e4b2b",
    icons: [
      {
        src: BRANDING_ASSETS.pwa192,
        sizes: "800x800",
        type: "image/png",
        purpose: "any",
      },
      {
        src: BRANDING_ASSETS.pwa512,
        sizes: "2133x2133",
        type: "image/png",
        purpose: "any",
      },
      {
        src: BRANDING_ASSETS.favicon32,
        sizes: "133x133",
        type: "image/png",
        purpose: "any",
      },
      {
        src: BRANDING_ASSETS.favicon48,
        sizes: "200x200",
        type: "image/png",
        purpose: "any",
      },
      {
        src: BRANDING_ASSETS.appleTouch,
        sizes: "750x750",
        type: "image/png",
        purpose: "any",
      },
      {
        src: BRANDING_ASSETS.favicon,
        sizes: "any",
        type: "image/x-icon",
        purpose: "any",
      },
    ],
  };
}
