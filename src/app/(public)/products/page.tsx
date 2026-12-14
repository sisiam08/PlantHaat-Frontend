import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { PRODUCT_GRID_CLASS, PRODUCT_PAGE_SIZE } from "@/features/catalog/components/product-grid";
import {
  ProductsBrowser,
  type CategoryFilterOption,
} from "@/features/catalog/components/products-browser";
import { parseProductQuery, signatureOf, type SearchParams } from "@/features/catalog/query";
import { getCategories, getProductsCursorPage } from "@/features/catalog/server";
import type { CategoryNode } from "@/lib/api/types";
import { buildPageMetadata } from "@/lib/seo";

const LIST_LIMIT = 24;
const PRODUCTS_FALLBACK_TITLE = "All Plants, Pots & Gardening Essentials | PlantHaat";
const PRODUCTS_FALLBACK_DESCRIPTION =
  "Browse indoor plants, fruit trees, bonsai, seeds, pots, soil, fertilizers, and gardening tools from verified nurseries across Bangladesh.";

function firstSearchParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function findCategory(categories: CategoryNode[], slug: string): CategoryNode | undefined {
  for (const category of categories) {
    if (category.slug === slug) {
      return category;
    }
    const child = findCategory(category.children, slug);
    if (child) {
      return child;
    }
  }
  return undefined;
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const params = await searchParams;
  const categorySlug = firstSearchParam(params.category);
  let category: CategoryNode | undefined;

  if (categorySlug) {
    try {
      category = findCategory(await getCategories(), categorySlug);
    } catch {
      category = undefined;
    }
  }

  if (!categorySlug || category) {
    const title = category
      ? `Buy ${category.name} Online in Bangladesh | PlantHaat`
      : PRODUCTS_FALLBACK_TITLE;
    const description = category
      ? `Buy ${category.name} online in Bangladesh from verified nurseries. Cash on delivery and plant-safe packaging from PlantHaat.`
      : PRODUCTS_FALLBACK_DESCRIPTION;
    return buildPageMetadata({
      title,
      description,
      path:
        categorySlug && category
          ? `/products?category=${encodeURIComponent(categorySlug)}`
          : "/products",
      image: category?.imageUrl,
    });
  }

  return buildPageMetadata({
    title: PRODUCTS_FALLBACK_TITLE,
    description: PRODUCTS_FALLBACK_DESCRIPTION,
    path: "/products",
  });
}

function ListSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-7xl gap-8 px-4 py-8 lg:grid-cols-[280px_1fr] lg:py-12">
      <Skeleton className="hidden h-96 w-full rounded-2xl lg:block" />
      <div className="grid content-start gap-6">
        <Skeleton className="h-24 w-full" />
        <div data-product-grid className={PRODUCT_GRID_CLASS}>
          {Array.from({ length: PRODUCT_PAGE_SIZE.catalog }).map((_, index) => (
            <Skeleton
              data-product-skeleton
              key={index}
              className="aspect-[4/5] w-full rounded-2xl"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

async function ProductsSection({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const query = parseProductQuery(params);
  const [locale, categories, initialPage] = await Promise.all([
    getLocale(),
    getCategories(),
    // Cached, server-rendered first page (seeds the infinite list).
    getProductsCursorPage(query, LIST_LIMIT),
  ]);

  const options: CategoryFilterOption[] = categories.map((category) => ({
    value: category.slug,
    label: locale === "bn" && category.nameBn ? category.nameBn : category.name,
    kind: category.productKind,
    children: category.children.map((child) => ({
      value: child.slug,
      label: locale === "bn" && child.nameBn ? child.nameBn : child.name,
      kind: child.productKind,
    })),
  }));

  return (
    <ProductsBrowser
      categories={options}
      locale={locale}
      initialPage={initialPage}
      initialSignature={signatureOf(query)}
      initialQuery={query}
    />
  );
}

export default function ProductsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <ProductsSection searchParams={searchParams} />
    </Suspense>
  );
}
