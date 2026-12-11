import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { HomeSection } from "@/components/layout/home-section";
import { SectionHeader } from "@/components/layout/section-header";
import { SectionFallback } from "@/components/section-fallback";
import { SeoJsonLd } from "@/components/seo-json-ld";
import { Skeleton } from "@/components/ui/skeleton";
import { CategoryBento } from "@/features/catalog/components/category-bento";
import { Hero } from "@/features/catalog/components/hero";
import { HeroPreload } from "@/features/catalog/components/hero-preload";
import { HomeHighlightsSlot } from "@/features/catalog/components/home-highlights";
import { HomeRails } from "@/features/catalog/components/home-rails";
import { ProductFeed } from "@/features/catalog/components/product-feed";
import {
  ProductCardSkeleton,
  ProductRailSkeleton,
} from "@/features/catalog/components/product-card";
import { PRODUCT_GRID_CLASS, PRODUCT_PAGE_SIZE } from "@/features/catalog/components/product-grid";
import { getPlaceholderCategoryImageUrls } from "@/features/catalog/category-image.server";
import { getHomeHighlights } from "@/features/catalog/highlights.server";
import { getHomeFeed, getCategories } from "@/features/catalog/server";
import type { HomeHighlights } from "@/lib/api/types";
import { SITE_NAME, SITE_URL, SUPPORT_EMAIL, SUPPORT_PHONE, buildPageMetadata } from "@/lib/seo";

const FEED_LIMIT = 12;

const HOME_TITLE = "PlantHaat | Buy Plants Online in Bangladesh - Cash on Delivery";
const HOME_DESCRIPTION =
  "Order indoor plants, fruit trees, bonsai, seeds, pots, and gardening tools from verified nurseries across Bangladesh with cash on delivery and plant-safe packaging.";

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: SITE_NAME,
  url: SITE_URL,
  contactPoint: {
    "@type": "ContactPoint",
    telephone: SUPPORT_PHONE,
    email: SUPPORT_EMAIL,
    contactType: "customer service",
    areaServed: "BD",
    availableLanguage: ["English", "Bengali"],
  },
};

const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: SITE_NAME,
  url: SITE_URL,
  potentialAction: {
    "@type": "SearchAction",
    target: {
      "@type": "EntryPoint",
      urlTemplate: `${SITE_URL}/products?q={search_term_string}`,
    },
    "query-input": "required name=search_term_string",
  },
};

export const metadata: Metadata = {
  ...buildPageMetadata({
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    path: "/",
    image: "/hero/monstera.webp",
  }),
  verification: {
    google: "S3LazPNpvA4qz0mna-6dfABm0DRL3hU6kf-S0sN1S_Q",
  },
};

function RailSectionSkeleton() {
  return (
    <HomeSection>
      <div className="grid gap-4" aria-hidden>
        <Skeleton className="h-9 w-40 md:h-10" />
        <ProductRailSkeleton count={8} />
      </div>
    </HomeSection>
  );
}

function FeedSkeleton() {
  return (
    <div data-product-grid className={PRODUCT_GRID_CLASS} aria-hidden>
      {Array.from({ length: PRODUCT_PAGE_SIZE.feed }).map((_, index) => (
        <ProductCardSkeleton key={index} />
      ))}
    </div>
  );
}

async function HomeFeedSection() {
  let feed: Awaited<ReturnType<typeof getHomeFeed>>;
  try {
    feed = await getHomeFeed(FEED_LIMIT);
  } catch {
    return <SectionFallback />;
  }
  return <ProductFeed seed={feed.seed} initialPage={feed.page} limit={FEED_LIMIT} />;
}

function HomeSkeleton() {
  return (
    <div aria-hidden>
      <HomeSection>
        <div className="grid gap-4">
          <Skeleton className="h-9 w-48 md:h-10" />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            {Array.from({ length: 12 }).map((_, index) => (
              <Skeleton key={index} className="aspect-square w-full rounded-2xl" />
            ))}
          </div>
        </div>
      </HomeSection>
      <RailSectionSkeleton />
      <RailSectionSkeleton />
      <RailSectionSkeleton />
      <RailSectionSkeleton />
      <RailSectionSkeleton />
      <HomeSection>
        <div className="grid gap-4">
          <Skeleton className="h-9 w-40 md:h-10" />
          <Skeleton className="aspect-4/3 w-full rounded-3xl md:aspect-3/1" />
        </div>
      </HomeSection>
      <HomeSection className="pb-8 md:pb-12">
        <div className="grid gap-4">
          <Skeleton className="h-9 w-32 md:h-10" />
          <FeedSkeleton />
        </div>
      </HomeSection>
    </div>
  );
}

export default function HomePage() {
  return (
    <>
      <SeoJsonLd data={organizationJsonLd} />
      <SeoJsonLd data={websiteJsonLd} />
      <HeroPreload />
      <Hero />
      <Suspense fallback={<HomeSkeleton />}>
        <HomeContent />
      </Suspense>
    </>
  );
}

async function HomeContent() {
  const highlights = await getHomeHighlights();
  const homeHighlights: HomeHighlights | null = highlights;
  const th = await getTranslations("home");
  let categories: Awaited<ReturnType<typeof getCategories>> | null = null;
  try {
    categories = await getCategories();
  } catch {
    categories = null;
  }
  const safeCategories = categories ?? [];
  const placeholderImageUrls = await getPlaceholderCategoryImageUrls(safeCategories);

  return (
    <>
      <HomeSection labelledBy="home-categories">
        <div className="grid gap-4">
          <SectionHeader
            id="home-categories"
            title={th("shopByCategory")}
            action={{ href: "/products", label: th("browseAllProducts") }}
          />
          {categories ? (
            <CategoryBento categories={categories} placeholderImageUrls={placeholderImageUrls} />
          ) : (
            <SectionFallback />
          )}
        </div>
      </HomeSection>

      <Suspense
        fallback={
          <>
            <RailSectionSkeleton />
            <RailSectionSkeleton />
            <RailSectionSkeleton />
          </>
        }
      >
        <HomeRails />
      </Suspense>

      <HomeHighlightsSlot data={highlights} />

      <HomeSection labelledBy="home-all-plants" className="pb-8 md:pb-12">
        <div className="grid gap-4">
          <SectionHeader
            id="home-all-plants"
            title={th("allProducts")}
            subtitle={th("allProductsSubtitle")}
          />
          <Suspense fallback={<FeedSkeleton />}>
            <HomeFeedSection />
          </Suspense>
        </div>
      </HomeSection>
    </>
  );
}
