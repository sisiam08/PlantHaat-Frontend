import { Star } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { SectionHeader } from "@/components/layout/section-header";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PRODUCT_GRID_CLASS, PRODUCT_PAGE_SIZE } from "@/features/catalog/components/product-grid";
import { ProductGrid } from "@/features/catalog/components/product-card";
import { toProductCardData } from "@/features/catalog/mappers";
import { parseProductQuery, type SearchParams } from "@/features/catalog/query";
import { getShop, getShopProducts } from "@/features/catalog/server";
import type { Paginated } from "@/lib/api/common";
import type { ProductListItem, ShopDetail } from "@/lib/api/types";
import { buildPageMetadata, truncateText } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const shop = await getShop(slug);
    return buildPageMetadata({
      title: `${shop.name} - Verified Nursery on PlantHaat`,
      description: truncateText(
        shop.description ??
          `Shop plants from ${shop.name}, a verified nursery on PlantHaat, with cash on delivery across Bangladesh.`,
      ),
      path: `/shops/${encodeURIComponent(slug)}`,
      image: shop.bannerUrl ?? shop.logoUrl,
    });
  } catch {
    return { title: { absolute: "Shop | PlantHaat" }, robots: { index: false } };
  }
}

function ShopSkeleton() {
  return (
    <PageContainer className="gap-8">
      <Skeleton className="h-56 w-full rounded-3xl" />
      <div data-product-grid className={PRODUCT_GRID_CLASS}>
        {Array.from({ length: PRODUCT_PAGE_SIZE.shop }).map((_, index) => (
          <Skeleton data-product-skeleton key={index} className="aspect-[4/5] w-full rounded-2xl" />
        ))}
      </div>
    </PageContainer>
  );
}

async function ShopContent({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const query = { ...parseProductQuery(sp), limit: PRODUCT_PAGE_SIZE.shop };
  const locale = await getLocale();
  const t = await getTranslations("shop");
  const tp = await getTranslations("product");

  let shop: ShopDetail;
  let products: Paginated<ProductListItem>;
  try {
    [shop, products] = await Promise.all([getShop(slug), getShopProducts(slug, query)]);
  } catch {
    notFound();
  }

  return (
    <PageContainer className="gap-8">
      <section className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-[var(--shadow-soft)]">
        {shop.bannerUrl ? (
          <div className="relative aspect-[3/1] w-full overflow-hidden bg-muted/30">
            <Image
              src={shop.bannerUrl}
              alt={t("bannerAlt", { name: shop.name })}
              fill
              priority
              sizes="100vw"
              className="object-contain"
            />
          </div>
        ) : (
          <div className="aspect-[3/1] w-full bg-gradient-to-br from-primary to-primary/70" />
        )}
        <div className="flex items-center gap-4 p-4 md:p-6">
          <div className="relative size-16 shrink-0 overflow-hidden rounded-2xl bg-muted/30 ring-1 ring-border/40 md:size-20">
            {shop.logoUrl ? (
              <Image
                src={shop.logoUrl}
                alt={t("logoAlt", { name: shop.name })}
                fill
                sizes="80px"
                className="object-contain"
              />
            ) : null}
          </div>
          <div className="min-w-0">
            <PageHeader title={shop.name} />
            <p className="inline-flex items-center gap-1 text-sm text-muted-foreground">
              <Star aria-hidden className="size-3.5 fill-cta text-cta" />
              {Number(shop.ratingAvg).toFixed(1)} · {shop.ratingCount}
              {shop.district ? ` · ${shop.district}` : ""}
            </p>
          </div>
        </div>
        {shop.description ? (
          <p className="px-4 pb-6 text-sm whitespace-pre-wrap text-muted-foreground md:px-6">
            {shop.description}
          </p>
        ) : null}
      </section>

      {shop.isOnVacation ? (
        <Badge variant="secondary" className="w-fit">
          {t("vacation")}
        </Badge>
      ) : null}

      <section className="grid gap-5">
        <SectionHeader title={t("products")} />
        {products.data.length === 0 ? (
          <div className="grid place-items-center rounded-2xl border border-dashed border-border/60 p-12 text-center text-sm text-muted-foreground">
            {t("noProducts")}
          </div>
        ) : (
          <ProductGrid
            products={products.data.map(toProductCardData)}
            locale={locale}
            outOfStockLabel={tp("outOfStock")}
            actionLabels={{
              wishlistAdd: tp("wishlistAdd"),
              wishlistRemove: tp("wishlistRemove"),
            }}
            ratingLabels={{
              noReviews: tp("noReviews"),
              aria: tp.raw("ratingAriaLabel") as string,
            }}
          />
        )}
      </section>
    </PageContainer>
  );
}

export default function ShopPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<ShopSkeleton />}>
      <ShopContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
