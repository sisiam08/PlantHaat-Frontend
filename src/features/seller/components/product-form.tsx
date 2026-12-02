"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Price } from "@/components/product/price";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toastApiError } from "@/features/auth/components/error-toast";
import { FormField, RequiredLegend, RequiredMark } from "@/features/auth/components/form-field";
import { uploadsApi } from "@/features/uploads/api";
import { apiGet } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/query-keys";
import type { CategoryNode } from "@/lib/api/types";
import { sellerApi } from "../api";
import { humanizeKey, kindDefinition, useProductKinds } from "../product-kinds";
import { productStatusVariant } from "../status";
import type {
  CreateProductInput,
  ProductKind,
  ProductKindField,
  SellerProductView,
  SellerVariantView,
  UpdateVariantInput,
} from "../types";

type AttrState = Record<string, unknown>;

type ProductSubmitExtras = { price?: number; images?: string[] };
type ProductSubmit = (input: CreateProductInput, extras?: ProductSubmitExtras) => void;

function flattenCategories(
  nodes: CategoryNode[],
): { id: string; label: string; kind: ProductKind | null }[] {
  const options: { id: string; label: string; kind: ProductKind | null }[] = [];
  for (const node of nodes) {
    options.push({ id: node.id, label: node.name, kind: node.productKind });
    for (const child of node.children) {
      options.push({ id: child.id, label: `- ${child.name}`, kind: child.productKind });
    }
  }
  return options;
}

function unitDefault(unit?: string): string {
  if (unit === "length") return "cm";
  if (unit === "weight" || unit === "volume") return "kg";
  if (unit === "pack") return "SEEDS";
  return "";
}

function unitOptions(unit?: string): string[] {
  if (unit === "length") return ["cm", "inch"];
  if (unit === "weight") return ["kg", "g", "L", "ml"];
  if (unit === "volume") return ["L", "ml"];
  if (unit === "pack") return ["SEEDS", "GRAMS"];
  return [];
}

function isVisible(field: ProductKindField, context: AttrState): boolean {
  if (!field.when) return true;
  return context[field.when.field] === field.when.equals;
}

/* ───────────────────────── create ───────────────────────── */

export function ProductForm({
  onSaved,
  onCancel,
}: {
  onSaved?: (product: SellerProductView) => void;
  onCancel?: () => void;
} = {}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const t = useTranslations("seller.products");
  const tErrors = useTranslations("errors");

  const create = useMutation({
    mutationFn: async ({
      input,
      extras,
    }: {
      input: CreateProductInput;
      extras?: ProductSubmitExtras;
    }) => {
      const product = await sellerApi.createProduct(input);
      if (extras?.price && extras.price > 0) {
        await sellerApi.addVariant(product.id, {
          name: "Standard",
          price: extras.price,
          stockQty: 0,
          lowStockThreshold: 3,
          isActive: true,
          sortOrder: 0,
          attributes: {},
        });
      }
      for (const [index, url] of (extras?.images ?? []).entries()) {
        await sellerApi.addImage(product.id, {
          url,
          isPrimary: index === 0,
          sortOrder: index,
        });
      }
      return product;
    },
    onSuccess: async (product) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.seller.products() });
      toast.success(t("created"));
      if (onSaved) onSaved(product);
      else router.replace(`/seller/products/${product.id}`);
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  return (
    <ProductBasicsForm
      onSubmit={(input, extras) => create.mutate({ input, extras })}
      pending={create.isPending}
      onCancel={onCancel}
    />
  );
}

/* ───────────────────────── edit ───────────────────────── */

export function ProductEditor({
  id,
  onSaved,
  onCancel,
}: {
  id: string;
  onSaved?: () => void;
  onCancel?: () => void;
}) {
  const t = useTranslations("seller.products");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();

  const product = useQuery({
    queryKey: queryKeys.seller.product(id),
    queryFn: () => sellerApi.getProduct(id),
    retry: false,
  });

  const update = useMutation({
    mutationFn: (input: CreateProductInput) => sellerApi.updateProduct(id, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.seller.product(id) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.seller.products() });
      toast.success(t("saved"));
      onSaved?.();
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  // Render the basics first; the variant/image/status sections are heavy and
  // mount after the dialog has painted.
  const [showExtras, setShowExtras] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setShowExtras(true), 0);
    return () => window.clearTimeout(timer);
  }, []);

  if (product.isLoading) {
    return <Skeleton className="h-64 w-full rounded-2xl" />;
  }
  if (product.isError || !product.data) {
    return (
      <p
        data-testid="product-not-found"
        className="rounded-lg border border-border bg-muted/40 px-3 py-6 text-center text-sm text-muted-foreground"
      >
        {t("notFound")}
      </p>
    );
  }

  const data = product.data;

  return (
    <div className="grid gap-6">
      <ProductBasicsForm
        product={data}
        onSubmit={(input) => update.mutate(input)}
        pending={update.isPending}
        onCancel={onCancel}
      />
      {showExtras ? (
        <>
          <StatusCard product={data} />
          <VariantsCard product={data} />
          <ImagesCard product={data} />
        </>
      ) : (
        <Skeleton className="h-32 w-full rounded-2xl" />
      )}
    </div>
  );
}

/* ───────────────────────── shared basics form ───────────────────────── */

function ProductBasicsForm({
  product,
  onSubmit,
  pending,
  onCancel,
}: {
  product?: SellerProductView;
  onSubmit: ProductSubmit;
  pending: boolean;
  onCancel?: () => void;
}) {
  const t = useTranslations("seller.products");
  const tKinds = useTranslations("productKinds");
  const tErrors = useTranslations("errors");
  const categories = useQuery({
    queryKey: queryKeys.catalog.categories,
    queryFn: () => apiGet<CategoryNode[]>("/categories").then((result) => result.data),
    staleTime: 60 * 60 * 1000,
  });
  const registry = useProductKinds();

  const schema = z.object({
    categoryId: z.string().min(1, t("validation.category")),
    name: z.string().min(2, t("validation.name")).max(200),
    nameBn: z.string().max(200),
    description: z.string().min(1, t("validation.description")).max(5000),
    weightKg: z.string().refine(
      (value) => value.trim() === "" || (Number(value) > 0 && Number(value) <= 600),
      "weightKg",
    ),
    extraChargeAfterQty: z.string().refine(
      (value) =>
        value.trim() === "" || (Number.isInteger(Number(value)) && Number(value) >= 1),
      "extraChargeAfterQty",
    ),
    extraChargePerUnit: z.string().refine(
      (value) =>
        value.trim() === "" || (Number.isInteger(Number(value)) && Number(value) >= 0),
      "extraChargePerUnit",
    ),
    tags: z.string(),
  });
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      categoryId: product?.category?.id ?? "",
      name: product?.name ?? "",
      nameBn: product?.nameBn ?? "",
      description: product?.description ?? "",
      weightKg: product?.weightKg != null ? String(product.weightKg) : "",
      extraChargeAfterQty:
        product?.extraChargeAfterQty != null ? String(product.extraChargeAfterQty) : "",
      extraChargePerUnit:
        product?.extraChargePerUnit != null ? String(product.extraChargePerUnit) : "",
      tags: product?.tags?.join(", ") ?? "",
    },
  });

  const categoryId = useWatch({ control: form.control, name: "categoryId" });
  const extraAfter = Number(
    useWatch({ control: form.control, name: "extraChargeAfterQty" }) || 0,
  );
  const extraPerUnit = Number(
    useWatch({ control: form.control, name: "extraChargePerUnit" }) || 0,
  );

  const options = flattenCategories(categories.data ?? []);
  const selectedCategory = options.find((option) => option.id === categoryId);
  const selectedKind: ProductKind | null = selectedCategory ? selectedCategory.kind : null;
  const categoryUnset = Boolean(categoryId) && selectedKind === null;
  const definition = kindDefinition(registry.data?.kinds, selectedKind ?? undefined);
  const productFields = definition?.fields.filter((field) => field.scope === "product") ?? [];

  const [attributes, setAttributes] = useState<AttrState>(() => ({
    ...(product?.attributes ?? {}),
  }));
  const [minimalPrice, setMinimalPrice] = useState("");
  const [minimalImages, setMinimalImages] = useState<string[]>([]);
  const [minimalUploading, setMinimalUploading] = useState(false);
  const [minimalError, setMinimalError] = useState<string | null>(null);
  const lastKind = useRef<ProductKind | null | undefined>(undefined);
  useEffect(() => {
    // Wait for the category list to resolve before recording the initial kind;
    // otherwise loading the list would wipe the product's saved attributes.
    if (selectedKind === null) return;
    if (lastKind.current === undefined) {
      lastKind.current = selectedKind;
      return;
    }
    if (lastKind.current === selectedKind) return;
    lastKind.current = selectedKind;
    // Fields of the previous kind no longer apply; the server also clears them.
    setAttributes({});
  }, [selectedKind]);

  if (categories.isLoading) {
    // The category select is uncontrolled; mounting it before the options exist
    // leaves it showing the blank option even though the product has a category.
    return <Skeleton className="h-64 w-full rounded-2xl" />;
  }

  const onMinimalImage = async (file: File) => {
    setMinimalUploading(true);
    try {
      const stored = await uploadsApi.image(file, "product");
      setMinimalImages((current) => [...current, stored.url]);
    } catch (error) {
      toastApiError(error, tErrors);
    } finally {
      setMinimalUploading(false);
    }
  };

  const submit = form.handleSubmit((values) => {
    if (categoryUnset) {
      const price = Number(minimalPrice);
      if (!minimalPrice.trim() || !Number.isFinite(price) || price <= 0) {
        setMinimalError(t("validation.price"));
        return;
      }
      setMinimalError(null);
      onSubmit(
        {
          categoryId: values.categoryId,
          name: values.name.trim(),
          description: values.description.trim(),
          attributes: {},
        },
        { price, images: minimalImages },
      );
      return;
    }
    const input: CreateProductInput = {
      categoryId: values.categoryId,
      name: values.name.trim(),
      description: values.description.trim(),
      nameBn: values.nameBn.trim() || undefined,
      weightKg:
        values.weightKg.trim() && Number.isFinite(Number(values.weightKg))
          ? Number(values.weightKg)
          : undefined,
      extraChargeAfterQty: values.extraChargeAfterQty.trim()
        ? Number(values.extraChargeAfterQty)
        : undefined,
      extraChargePerUnit: values.extraChargePerUnit.trim()
        ? Number(values.extraChargePerUnit)
        : undefined,
      tags: values.tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      attributes,
    };
    onSubmit(input);
  });

  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {t("basics")}
          {definition ? (
            <Badge variant="secondary">{tKinds(`kindLabel.${definition.kind}`)}</Badge>
          ) : null}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <RequiredLegend />
          <div className="grid gap-1.5">
            <Label htmlFor="categoryId">
              {t("category")}
              <RequiredMark />
            </Label>
            <select
              id="categoryId"
              aria-required
              className="h-10 rounded-full border border-input bg-background px-4 text-sm"
              {...form.register("categoryId")}
            >
              <option value="">{t("selectCategory")}</option>
              {options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">{t("categoryKindHint")}</p>
            {categoryUnset ? (
              <p
                role="status"
                data-testid="category-kind-missing"
                className="rounded-lg border border-border bg-secondary px-3 py-2 text-xs text-secondary-foreground"
              >
                {t("categoryKindMissing")}
              </p>
            ) : null}
            {!categoryUnset && product && selectedKind !== product.kind ? (
              <p
                role="status"
                data-testid="kind-change-warning"
                className="rounded-lg border border-border bg-secondary px-3 py-2 text-xs text-secondary-foreground"
              >
                {t("kindChangeWarning")}
              </p>
            ) : null}
            {form.formState.errors.categoryId ? (
              <p className="text-sm text-destructive">{form.formState.errors.categoryId.message}</p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label={t("name")}
              required
              error={form.formState.errors.name?.message}
              {...form.register("name")}
            />
            {!categoryUnset ? <FormField label={t("nameBn")} {...form.register("nameBn")} /> : null}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="description">
              {t("description")}
              <RequiredMark />
            </Label>
            <Textarea id="description" rows={4} aria-required {...form.register("description")} />
            {form.formState.errors.description ? (
              <p className="text-sm text-destructive">
                {form.formState.errors.description.message}
              </p>
            ) : null}
          </div>

          {categoryUnset ? (
            <div className="grid gap-4 rounded-xl border border-border/60 p-3 sm:grid-cols-2">
              <FormField
                label={t("price")}
                required
                inputMode="decimal"
                value={minimalPrice}
                error={minimalError ?? undefined}
                onChange={(event) => {
                  setMinimalPrice(event.target.value);
                  setMinimalError(null);
                }}
              />
              <div className="grid gap-1.5 sm:col-span-2">
                <Label>{t("imagesTitle")}</Label>
                <div className="flex flex-wrap gap-2">
                  {minimalImages.map((url) => (
                    <div key={url} className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt=""
                        className="h-20 w-20 rounded-xl border border-border object-cover"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="absolute top-0 right-0"
                        onClick={() =>
                          setMinimalImages((current) => current.filter((item) => item !== url))
                        }
                      >
                        ×
                      </Button>
                    </div>
                  ))}
                </div>
                <label className="inline-flex min-h-10 w-fit cursor-pointer items-center rounded-full border border-input px-4 text-sm">
                  {minimalUploading ? t("uploading") : t("uploadImage")}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    disabled={minimalUploading}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) void onMinimalImage(file);
                    }}
                  />
                </label>
              </div>
            </div>
          ) : null}

          {definition && !categoryUnset ? (
            <div className="grid gap-4 rounded-xl border border-border/60 p-3">
              <h3 className="text-sm font-semibold">{t("kindDetails")}</h3>
              {registry.isLoading ? <Skeleton className="h-20 w-full" /> : null}
              <KindFields
                fields={productFields}
                kind={selectedKind ?? "GENERIC"}
                attributes={attributes}
                context={attributes}
                onChange={(key, value) =>
                  setAttributes((current) => ({ ...current, [key]: value }))
                }
              />
            </div>
          ) : null}

          {!categoryUnset ? (
            <>
              <FormField
                label={t("tags")}
                placeholder={t("tagsHint")}
                {...form.register("tags")}
              />

              <div className="grid gap-4 rounded-xl border border-border/60 p-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="weightKg">{t("weightKg")}</Label>
              <Input
                id="weightKg"
                inputMode="decimal"
                placeholder="1.2"
                {...form.register("weightKg")}
              />
              <p className="text-xs text-muted-foreground">{t("weightKgHint")}</p>
              {form.formState.errors.weightKg ? (
                <p className="text-xs text-destructive">{t("validation.weightKg")}</p>
              ) : null}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="extraChargeAfterQty">{t("extraChargeAfterQty")}</Label>
              <Input
                id="extraChargeAfterQty"
                inputMode="numeric"
                placeholder="10"
                {...form.register("extraChargeAfterQty")}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="extraChargePerUnit">{t("extraChargePerUnit")}</Label>
              <Input
                id="extraChargePerUnit"
                inputMode="numeric"
                placeholder="10"
                {...form.register("extraChargePerUnit")}
              />
            </div>
            <p className="self-end rounded-lg bg-secondary px-3 py-2 text-xs text-secondary-foreground">
              {t("extraExample", {
                qty: 13,
                extraQty: Math.max(0, 13 - (extraAfter || 10)),
                unit: extraPerUnit || 10,
                total: Math.max(0, 13 - (extraAfter || 10)) * (extraPerUnit || 10),
              })}
            </p>
              </div>
            </>
          ) : null}
          <div className="sticky bottom-0 -mx-4 flex flex-wrap gap-2 border-t border-border bg-background/95 px-4 py-3 backdrop-blur">
            <Button type="submit" variant="cta" disabled={pending}>
              {product ? t("save") : t("create")}
            </Button>
            {onCancel ? (
              <Button type="button" variant="ghost" onClick={onCancel}>
                {t("cancel")}
              </Button>
            ) : null}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

/* ───────────────────────── kind fields ───────────────────────── */

function KindFields({
  fields,
  kind,
  attributes,
  context,
  onChange,
}: {
  fields: ProductKindField[];
  kind: ProductKind;
  attributes: AttrState;
  context: AttrState;
  onChange: (key: string, value: unknown) => void;
}) {
  const t = useTranslations("productKinds");
  const labelOf = (field: ProductKindField) => {
    const key = `${kind}.${field.key}`;
    return t.has(key) ? t(key) : humanizeKey(field.key);
  };
  const optionOf = (field: ProductKindField, option: string) => {
    const key = `${kind}.options.${option}`;
    return t.has(key) ? t(key) : humanizeKey(option);
  };

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields
        .filter((field) => isVisible(field, context))
        .map((field) => (
          <AttributeField
            key={field.key}
            field={field}
            label={labelOf(field)}
            optionOf={(option) => optionOf(field, option)}
            value={attributes[field.key]}
            unit={String(attributes[`${field.key}Unit`] ?? unitDefault(field.unit))}
            onValue={(value) => onChange(field.key, value)}
            onUnit={(value) => onChange(`${field.key}Unit`, value)}
          />
        ))}
    </div>
  );
}

function AttributeField({
  field,
  label,
  optionOf,
  value,
  unit,
  onValue,
  onUnit,
}: {
  field: ProductKindField;
  label: string;
  optionOf: (option: string) => string;
  value: unknown;
  unit: string;
  onValue: (value: unknown) => void;
  onUnit: (unit: string) => void;
}) {
  if (field.type === "boolean") {
    return (
      <div className="flex items-center gap-3 self-end">
        <Switch
          id={`attr-${field.key}`}
          aria-required={field.required || undefined}
          checked={value === true}
          onCheckedChange={onValue}
        />
        <Label htmlFor={`attr-${field.key}`}>
          {label}
          {field.required ? <RequiredMark /> : null}
        </Label>
      </div>
    );
  }

  if (field.type === "multiselect") {
    const selected = Array.isArray(value) ? (value as string[]) : [];
    return (
      <div className="grid gap-1.5 sm:col-span-2">
        <Label>
          {label}
          {field.required ? <RequiredMark /> : null}
        </Label>
        <div className="flex flex-wrap gap-2">
          {(field.options ?? []).map((option) => {
            const active = selected.includes(option);
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onValue(
                    active ? selected.filter((entry) => entry !== option) : [...selected, option],
                  )
                }
                className={`min-h-10 rounded-full border px-3 text-sm ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-input bg-background"
                }`}
              >
                {optionOf(option)}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (field.type === "select") {
    return (
      <div className="grid gap-1.5">
        <Label htmlFor={`attr-${field.key}`}>
          {label}
          {field.required ? <RequiredMark /> : null}
        </Label>
        <select
          id={`attr-${field.key}`}
          aria-required={field.required || undefined}
          className="h-10 rounded-full border border-input bg-background px-4 text-sm"
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onValue(event.target.value)}
        >
          <option value="">—</option>
          {(field.options ?? []).map((option) => (
            <option key={option} value={option}>
              {optionOf(option)}
            </option>
          ))}
        </select>
      </div>
    );
  }

  if (field.type === "textarea") {
    return (
      <div className="grid gap-1.5 sm:col-span-2">
        <Label htmlFor={`attr-${field.key}`}>
          {label}
          {field.required ? <RequiredMark /> : null}
        </Label>
        <Textarea
          id={`attr-${field.key}`}
          aria-required={field.required || undefined}
          rows={3}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onValue(event.target.value)}
        />
        {field.helpKey ? <HelpText helpKey={field.helpKey} /> : null}
      </div>
    );
  }

  if (field.type === "number") {
    return (
      <div className="grid gap-1.5">
        <Label htmlFor={`attr-${field.key}`}>
          {label}
          {field.required ? <RequiredMark /> : null}
        </Label>
        <div className="flex gap-2">
          <Input
            id={`attr-${field.key}`}
            aria-required={field.required || undefined}
            inputMode="decimal"
            value={value === undefined || value === null ? "" : String(value)}
            onChange={(event) => onValue(event.target.value)}
          />
          {field.unit ? (
            <select
              aria-label={`${label} unit`}
              className="h-10 rounded-full border border-input bg-background px-3 text-sm"
              value={unit}
              onChange={(event) => onUnit(event.target.value)}
            >
              {unitOptions(field.unit).map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          ) : null}
        </div>
      </div>
    );
  }

  if (field.type === "date") {
    return (
      <div className="grid gap-1.5">
        <Label htmlFor={`attr-${field.key}`}>
          {label}
          {field.required ? <RequiredMark /> : null}
        </Label>
        <Input
          id={`attr-${field.key}`}
          aria-required={field.required || undefined}
          type="date"
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onValue(event.target.value)}
        />
      </div>
    );
  }

  // text and colour
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={`attr-${field.key}`}>
        {label}
        {field.required ? <RequiredMark /> : null}
      </Label>
      <div className="flex items-center gap-2">
        <Input
          id={`attr-${field.key}`}
          aria-required={field.required || undefined}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onValue(event.target.value)}
        />
        {field.type === "colour" && typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? (
          <span
            aria-hidden
            className="size-8 shrink-0 rounded-full border border-border"
            style={{ backgroundColor: value }}
          />
        ) : null}
      </div>
      {field.helpKey ? <HelpText helpKey={field.helpKey} /> : null}
    </div>
  );
}

function HelpText({ helpKey }: { helpKey: string }) {
  const t = useTranslations("productKinds.help");
  return <p className="text-xs text-muted-foreground">{t.has(helpKey) ? t(helpKey) : helpKey}</p>;
}

/* ───────────────────────── status ───────────────────────── */

function StatusCard({ product }: { product: SellerProductView }) {
  const t = useTranslations("seller.products");
  const tStatus = useTranslations("seller.productStatus");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();

  const setStatus = useMutation({
    mutationFn: (status: "ACTIVE" | "INACTIVE") => sellerApi.setProductStatus(product.id, status),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.seller.product(product.id) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.seller.products() });
      toast.success(t("statusUpdated"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {t("statusTitle")}
          <Badge variant={productStatusVariant(product.status)}>{tStatus(product.status)}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        {product.rejectionReason ? (
          <p className="text-destructive">
            {t("rejectionReason", { reason: product.rejectionReason })}
          </p>
        ) : null}
        <p className="text-muted-foreground">{t("statusHint")}</p>
        <div className="flex flex-wrap gap-2">
          {product.status !== "ACTIVE" ? (
            <Button
              type="button"
              variant="cta"
              disabled={setStatus.isPending}
              onClick={() => setStatus.mutate("ACTIVE")}
            >
              {t("activate")}
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              disabled={setStatus.isPending}
              onClick={() => setStatus.mutate("INACTIVE")}
            >
              {t("deactivate")}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/* ───────────────────────── images ───────────────────────── */

function ImagesCard({ product }: { product: SellerProductView }) {
  const t = useTranslations("seller.products");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.seller.product(product.id) });

  const makePrimary = useMutation({
    mutationFn: (imageId: string) =>
      sellerApi.updateImage(product.id, imageId, { isPrimary: true }),
    onSuccess: refresh,
    onError: (error) => toastApiError(error, tErrors),
  });

  const removeImage = useMutation({
    mutationFn: (imageId: string) => sellerApi.removeImage(product.id, imageId),
    onSuccess: refresh,
    onError: (error) => toastApiError(error, tErrors),
  });

  const onUpload = async (file: File) => {
    setUploading(true);
    try {
      const stored = await uploadsApi.image(file, "product");
      await sellerApi.addImage(product.id, {
        url: stored.url,
        isPrimary: product.images.length === 0,
        sortOrder: product.images.length,
      });
      await refresh();
      toast.success(t("imageAdded"));
    } catch (error) {
      toastApiError(error, tErrors);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle>{t("imagesTitle")}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <p className="text-sm text-muted-foreground">{t("imagesHint")}</p>
        <div className="flex flex-wrap gap-3">
          {product.images.map((image) => (
            <div key={image.id} className="grid gap-1">
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={image.url}
                  alt=""
                  className="h-24 w-24 rounded-xl border border-border object-cover"
                />
                {image.isPrimary ? (
                  <Badge className="absolute left-1 top-1" variant="secondary">
                    {t("primary")}
                  </Badge>
                ) : null}
              </div>
              <div className="flex gap-1">
                {!image.isPrimary ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={makePrimary.isPending}
                    onClick={() => makePrimary.mutate(image.id)}
                  >
                    {t("makePrimary")}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={removeImage.isPending}
                  onClick={() => removeImage.mutate(image.id)}
                >
                  {t("removeImage")}
                </Button>
              </div>
            </div>
          ))}
        </div>
        <div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void onUpload(file);
            }}
          />
          <Button
            type="button"
            variant="outline"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
          >
            {uploading ? t("uploading") : t("uploadImage")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/* ───────────────────────── variants ───────────────────────── */

function VariantsCard({ product }: { product: SellerProductView }) {
  const t = useTranslations("seller.products");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<SellerVariantView | "new" | null>(null);

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.seller.product(product.id) });

  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span>{t("variantsTitle")}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="variant-add"
            onClick={() => setEditing("new")}
          >
            {t("addVariant")}
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        {product.variants.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noVariants")}</p>
        ) : (
          product.variants.map((variant) => (
            <VariantRow
              key={variant.id}
              productId={product.id}
              variant={variant}
              locale={locale}
              onEdit={() => setEditing(variant)}
            />
          ))
        )}

        {editing !== null ? (
          <VariantForm
            product={product}
            variant={editing === "new" ? undefined : editing}
            onDone={async () => {
              setEditing(null);
              await refresh();
            }}
            onCancel={() => setEditing(null)}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}

function VariantRow({
  productId,
  variant,
  locale,
  onEdit,
}: {
  productId: string;
  variant: SellerVariantView;
  locale: string;
  onEdit: () => void;
}) {
  const t = useTranslations("seller.products");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();
  const [stock, setStock] = useState(String(variant.stockQty));

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.seller.product(productId) });

  const remove = useMutation({
    mutationFn: () => sellerApi.removeVariant(productId, variant.id),
    onSuccess: async () => {
      await refresh();
      toast.success(t("variantRemoved"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const adjust = useMutation({
    mutationFn: (value: number) =>
      sellerApi.adjustStock(variant.id, { set: value, reason: "ADJUSTMENT" }),
    onSuccess: async () => {
      await refresh();
      toast.success(t("stockUpdated"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const low = variant.stockQty <= variant.lowStockThreshold;

  return (
    <div className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-[1fr_auto]">
      <div className="grid gap-1 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{variant.name}</span>
          {variant.isActive ? (
            <Badge variant="secondary">{t("variantActive")}</Badge>
          ) : (
            <Badge variant="outline">{t("variantInactive")}</Badge>
          )}
          {low ? <Badge variant="destructive">{t("lowStock")}</Badge> : null}
        </div>
        <span className="flex flex-wrap items-center gap-1 text-muted-foreground">
          <Price value={variant.price} locale={locale} size="sm" />
          {variant.compareAtPrice != null ? (
            <>
              <span aria-hidden>·</span>
              <span>{t("originalPrice")}</span>
              <Price value={variant.compareAtPrice} locale={locale} size="sm" />
            </>
          ) : null}
        </span>
        <span className="text-muted-foreground">
          {t("stockLabel")}: {variant.stockQty} · {t("threshold")}: {variant.lowStockThreshold}
          {variant.sizeLabel ? ` · ${variant.sizeLabel}` : ""}
          {variant.potType ? ` · ${variant.potType}` : ""}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="w-20"
          inputMode="numeric"
          value={stock}
          onChange={(event) => setStock(event.target.value)}
          aria-label={t("setStock")}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={adjust.isPending}
          onClick={() => {
            const value = Number(stock);
            if (Number.isInteger(value) && value >= 0) adjust.mutate(value);
          }}
        >
          {t("setStock")}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onEdit}>
          {t("edit")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={remove.isPending}
          onClick={() => remove.mutate()}
        >
          {t("remove")}
        </Button>
      </div>
    </div>
  );
}

function VariantForm({
  product,
  variant,
  onDone,
  onCancel,
}: {
  product: SellerProductView;
  variant?: SellerVariantView;
  onDone: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("seller.products");
  const tKinds = useTranslations("productKinds");
  const tErrors = useTranslations("errors");
  const registry = useProductKinds();
  const definition = kindDefinition(registry.data?.kinds, product.kind);
  const variantFields =
    definition?.fields.filter((field) => field.scope === "variant") ?? [];
  const productAttributes = (product.attributes ?? {}) as AttrState;

  const [name, setName] = useState(variant?.name ?? "");
  const [price, setPrice] = useState(variant ? String(variant.price) : "");
  const [compareAt, setCompareAt] = useState(
    variant?.compareAtPrice != null ? String(variant.compareAtPrice) : "",
  );
  const [stock, setStock] = useState(String(variant?.stockQty ?? 0));
  const [threshold, setThreshold] = useState(String(variant?.lowStockThreshold ?? 3));
  const [isActive, setIsActive] = useState(variant?.isActive ?? true);
  const [attributes, setAttributes] = useState<AttrState>(() => ({
    ...(variant?.attributes ?? {}),
  }));
  const [error, setError] = useState<string | null>(null);

  const visibleFields = variantFields.filter((field) => isVisible(field, productAttributes));

  const composeName = (): string => {
    if (name.trim()) return name.trim();
    const parts = visibleFields
      .map((field) => {
        const value = attributes[field.key];
        if (value === undefined || value === null || value === "" || Array.isArray(value)) {
          return null;
        }
        const label =
          field.type === "select" && typeof value === "string"
            ? tKinds.has(`${product.kind}.options.${value}`)
              ? tKinds(`${product.kind}.options.${value}`)
              : humanizeKey(value)
            : `${value}${attributes[`${field.key}Unit`] ? ` ${attributes[`${field.key}Unit`]}` : ""}`;
        return label;
      })
      .filter(Boolean);
    return parts.length > 0 ? parts.join(" · ") : t("standardVariant");
  };

  const save = useMutation({
    mutationFn: () => {
      const base = {
        name: composeName(),
        price: Number(price),
        compareAtPrice: compareAt.trim() === "" ? null : Number(compareAt),
        lowStockThreshold: Number(threshold),
        isActive,
        attributes,
      } satisfies UpdateVariantInput;
      if (variant) {
        return sellerApi.updateVariant(product.id, variant.id, base);
      }
      return sellerApi.addVariant(product.id, {
        ...base,
        stockQty: Number(stock),
        sortOrder: 0,
      });
    },
    onSuccess: () => {
      toast.success(variant ? t("variantSaved") : t("variantAdded"));
      onDone();
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (price.trim() === "" || !Number.isFinite(Number(price)) || Number(price) < 0) {
      setError(t("validation.price"));
      return;
    }
    if (!Number.isInteger(Number(threshold)) || Number(threshold) < 0) {
      setError(t("validation.threshold"));
      return;
    }
    setError(null);
    save.mutate();
  };

  return (
    <form
      onSubmit={submit}
      data-testid="variant-form"
      className="grid gap-3 rounded-xl border border-border p-3"
      noValidate
    >
      <h3 className="font-medium">{variant ? t("editVariant") : t("newVariant")}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField
          label={t("variantName")}
          required
          placeholder={t("variantNameHint")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <FormField
          label={t("price")}
          required
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
        <div className="grid gap-1">
          <FormField
            label={t("originalPrice")}
            inputMode="decimal"
            value={compareAt}
            onChange={(e) => setCompareAt(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">{t("originalPriceHint")}</p>
        </div>
        {!variant ? (
          <FormField
            label={t("initialStock")}
            inputMode="numeric"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
          />
        ) : null}
        <FormField
          label={t("threshold")}
          inputMode="numeric"
          value={threshold}
          onChange={(e) => setThreshold(e.target.value)}
        />
      </div>

      {definition && variantFields.length > 0 ? (
        <div className="grid gap-3 rounded-lg border border-border/60 p-3 sm:grid-cols-2">
          <h4 className="text-sm font-semibold sm:col-span-2">{t("variantDetails")}</h4>
          <KindFields
            fields={variantFields}
            kind={product.kind}
            attributes={attributes}
            context={productAttributes}
            onChange={(key, value) =>
              setAttributes((current) => ({ ...current, [key]: value }))
            }
          />
        </div>
      ) : null}

      <div className="flex items-center gap-3">
        <Switch checked={isActive} onCheckedChange={setIsActive} id="variantActive" />
        <Label htmlFor="variantActive">{t("variantActive")}</Label>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" variant="cta" disabled={save.isPending}>
          {t("save")}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
