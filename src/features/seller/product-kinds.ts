"use client";

import { useQuery } from "@tanstack/react-query";

import { apiGet } from "@/lib/api/client";
import type { ProductKind, ProductKindDefinition, ProductKindsResponse } from "./types";

export const PRODUCT_KINDS_QUERY_KEY = ["product-kinds"] as const;

export function useProductKinds() {
  return useQuery({
    queryKey: PRODUCT_KINDS_QUERY_KEY,
    queryFn: () =>
      apiGet<ProductKindsResponse>("/product-kinds").then((result) => result.data),
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
}

export function kindDefinition(
  kinds: ProductKindDefinition[] | undefined,
  kind: ProductKind | undefined,
): ProductKindDefinition | undefined {
  if (!kind) return undefined;
  return kinds?.find((definition) => definition.kind === kind);
}

export function humanizeKey(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/^\w/, (letter) => letter.toUpperCase());
}
