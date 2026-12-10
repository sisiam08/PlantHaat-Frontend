import type { MetadataRoute } from "next";

import { getCategories, getProducts, getShops } from "@/features/catalog/server";
import type { CategoryNode, ProductListItem, ShopListItem } from "@/lib/api/types";
import { absoluteUrl } from "@/lib/seo";

const PRODUCT_PAGE_SIZE = 50;

type ChangeFrequency = NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>;

const STATIC_ROUTES: Array<{
  path: string;
  changeFrequency: ChangeFrequency;
  priority: number;
}> = [
  { path: "/", changeFrequency: "daily", priority: 1 },
  { path: "/products", changeFrequency: "daily", priority: 0.9 },
  { path: "/shops", changeFrequency: "weekly", priority: 0.7 },
  { path: "/about", changeFrequency: "monthly", priority: 0.4 },
  { path: "/how-it-works", changeFrequency: "monthly", priority: 0.4 },
  { path: "/sell-with-us", changeFrequency: "monthly", priority: 0.5 },
  { path: "/contact", changeFrequency: "yearly", priority: 0.3 },
  { path: "/policies/terms", changeFrequency: "yearly", priority: 0.2 },
  { path: "/policies/privacy", changeFrequency: "yearly", priority: 0.2 },
  { path: "/policies/refund-cancellation", changeFrequency: "yearly", priority: 0.2 },
  { path: "/policies/delivery", changeFrequency: "yearly", priority: 0.2 },
];

async function getAllProducts(): Promise<ProductListItem[]> {
  const products: ProductListItem[] = [];
  let page = 1;
  let totalPages = 1;

  do {
    const result = await getProducts({ page, limit: PRODUCT_PAGE_SIZE });
    products.push(...result.data);
    totalPages = Math.max(result.meta.totalPages, 1);
    page += 1;
  } while (page <= totalPages);

  return products;
}

async function getAllShops(): Promise<ShopListItem[]> {
  const shops: ShopListItem[] = [];
  let page = 1;
  let totalPages = 1;

  do {
    const result = await getShops(page);
    shops.push(...result.data);
    totalPages = Math.max(result.meta.totalPages, 1);
    page += 1;
  } while (page <= totalPages);

  return shops;
}

function flattenCategories(categories: CategoryNode[]): CategoryNode[] {
  return categories.flatMap((category) => [category, ...flattenCategories(category.children)]);
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const lastModified = new Date();
  lastModified.setUTCHours(0, 0, 0, 0);
  const entries: MetadataRoute.Sitemap = STATIC_ROUTES.map((route) => ({
    url: absoluteUrl(route.path),
    lastModified,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  const [productsResult, shopsResult, categoriesResult] = await Promise.allSettled([
    getAllProducts(),
    getAllShops(),
    getCategories(),
  ]);

  if (productsResult.status === "fulfilled") {
    for (const product of productsResult.value) {
      entries.push({
        url: absoluteUrl(`/products/${encodeURIComponent(product.slug)}`),
        lastModified,
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }
  }

  if (shopsResult.status === "fulfilled") {
    for (const shop of shopsResult.value) {
      entries.push({
        url: absoluteUrl(`/shops/${encodeURIComponent(shop.slug)}`),
        lastModified,
        changeFrequency: "weekly",
        priority: 0.6,
      });
    }
  }

  if (categoriesResult.status === "fulfilled") {
    const seen = new Set<string>();
    for (const category of flattenCategories(categoriesResult.value)) {
      if (seen.has(category.slug)) {
        continue;
      }
      seen.add(category.slug);
      entries.push({
        url: absoluteUrl(`/products?category=${encodeURIComponent(category.slug)}`),
        lastModified,
        changeFrequency: "weekly",
        priority: category.productCount > 0 ? 0.6 : 0.4,
      });
    }
  }

  return [...new Map(entries.map((entry) => [entry.url, entry])).values()];
}
