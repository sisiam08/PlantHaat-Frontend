"use client";

import { useTranslations } from "next-intl";

import { kindDefinition, useProductKinds } from "@/features/seller/product-kinds";
import {
  formatVariantName,
  type SpecKindDefinition,
} from "@/lib/format/product-specs";
import type { ProductKind } from "@/features/seller/types";

/**
 * Renders a stored variant name without raw enum codes, JSON or i18n keys.
 * With `kind` + `attributes` it composes the localized option labels from the
 * registry; otherwise it sanitizes the stored text and translates known option
 * codes across every kind.
 */
export function VariantName({
  name,
  kind,
  attributes,
  productAttributes,
  definition,
  className,
}: {
  name?: string | null;
  kind?: ProductKind | string;
  attributes?: Record<string, unknown> | null;
  productAttributes?: Record<string, unknown>;
  definition?: SpecKindDefinition;
  className?: string;
}) {
  const t = useTranslations("product");
  const tKinds = useTranslations("productKinds");
  const registry = useProductKinds();

  const definitions = registry.data?.kinds;
  const resolvedDefinition =
    definition ??
    (kind
      ? (kindDefinition(definitions, kind as ProductKind) as SpecKindDefinition | undefined)
      : undefined);

  const translateOption = (fieldKey: string, option: string) => {
    if (!kind) return null;
    const key = `${String(kind)}.options.${option}`;
    return tKinds.has(key) ? tKinds(key) : null;
  };
  const translateLabel = (key: string) => (tKinds.has(key) ? tKinds(key) : null);
  const translateOptionByCode = (code: string) => {
    for (const entry of definitions ?? []) {
      if (entry.fields.some((field) => field.options?.includes(code))) {
        const key = `${entry.kind}.options.${code}`;
        if (tKinds.has(key)) return tKinds(key);
      }
    }
    return null;
  };

  const text = formatVariantName({
    name,
    definition: resolvedDefinition,
    attributes,
    productAttributes,
    labels: { variantFallback: t("standardOption") },
    translateLabel,
    translateOption,
    translateOptionByCode,
  });

  return <span className={className}>{text}</span>;
}
