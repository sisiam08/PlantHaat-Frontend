"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileInput } from "@/components/forms/file-upload";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  GripVertical,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toastApiError } from "@/features/auth/components/error-toast";
import { FormField, RequiredMark } from "@/features/auth/components/form-field";
import { uploadsApi } from "@/features/uploads/api";
import { ApiError } from "@/lib/api/common";
import { apiGet } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/query-keys";
import type { CategoryNode } from "@/lib/api/types";
import { sellerApi } from "../api";
import { humanizeKey, kindDefinition, useProductKinds } from "../product-kinds";
import { productStatusVariant } from "../status";
import type {
  ProductKind,
  ProductKindField,
  SaveProductInput,
  SellerProductView,
  SellerVariantView,
} from "../types";

type AttrState = Record<string, unknown>;

type BasicsState = {
  categoryId: string;
  name: string;
  nameBn: string;
  description: string;
  weightKg: string;
  extraChargeAfterQty: string;
  extraChargePerUnit: string;
  tags: string;
};

type EditorVariant = {
  key: string;
  id?: string;
  name: string;
  price: string;
  compareAtPrice: string;
  stockQty: string;
  lowStockThreshold: string;
  isActive: boolean;
  attributes: AttrState;
  hasOrders?: boolean;
};

type EditorImage = {
  key: string;
  id?: string;
  url: string;
  isPrimary: boolean;
  status: "uploading" | "ready" | "error";
  progress: number;
  error?: string;
};

type FieldErrors = Record<string, string>;

type EditorProps = {
  product?: SellerProductView;
  idempotencyKey?: string;
  onSaved?: (product: SellerProductView) => void;
  onCancel?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onDraftUrlsChange?: (urls: string[]) => void;
  onReload?: () => void;
};

const MAX_IMAGES = 8;
const SECTION_IDS = [
  "product-basics",
  "product-details",
  "product-pricing",
  "product-images",
] as const;

function key(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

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

function hasAttributes(value: unknown): boolean {
  return Boolean(value && typeof value === "object" && Object.keys(value).length > 0);
}

function basicsFrom(product?: SellerProductView): BasicsState {
  return {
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
  };
}

function variantFromView(variant: SellerVariantView): EditorVariant {
  return {
    key: variant.id,
    id: variant.id,
    name: variant.name,
    price: String(variant.price),
    compareAtPrice: variant.compareAtPrice != null ? String(variant.compareAtPrice) : "",
    stockQty: String(variant.stockQty),
    lowStockThreshold: String(variant.lowStockThreshold),
    isActive: variant.isActive,
    attributes: { ...(variant.attributes ?? {}) },
    hasOrders: variant.hasOrders,
  };
}

function emptyVariant(): EditorVariant {
  return {
    key: key(),
    name: "",
    price: "",
    compareAtPrice: "",
    stockQty: "0",
    lowStockThreshold: "3",
    isActive: true,
    attributes: {},
  };
}

function variantsFrom(product?: SellerProductView): EditorVariant[] {
  if (!product || product.variants.length === 0) return [emptyVariant()];
  return product.variants.map(variantFromView);
}

function optionsOn(product?: SellerProductView): boolean {
  if (!product) return false;
  return (
    product.variants.length > 1 ||
    product.variants.some((variant) => hasAttributes(variant.attributes))
  );
}

function imagesFrom(product?: SellerProductView): EditorImage[] {
  return (product?.images ?? []).map((image) => ({
    key: image.id,
    id: image.id,
    url: image.url,
    isPrimary: image.isPrimary,
    status: "ready",
    progress: 100,
  }));
}

export function ProductForm({
  onSaved,
  onCancel,
  onDirtyChange,
  onDraftUrlsChange,
}: {
  onSaved?: (product: SellerProductView) => void;
  onCancel?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onDraftUrlsChange?: (urls: string[]) => void;
}) {
  const [idempotencyKey] = useState(() => key());
  return (
    <ProductEditorForm
      idempotencyKey={idempotencyKey}
      onSaved={onSaved}
      onCancel={onCancel}
      onDirtyChange={onDirtyChange}
      onDraftUrlsChange={onDraftUrlsChange}
    />
  );
}

export function ProductEditor({
  id,
  onSaved,
  onCancel,
  onDirtyChange,
  onDraftUrlsChange,
}: {
  id: string;
  onSaved?: (product: SellerProductView) => void;
  onCancel?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onDraftUrlsChange?: (urls: string[]) => void;
}) {
  const t = useTranslations("seller.products");
  const queryClient = useQueryClient();
  const product = useQuery({
    queryKey: queryKeys.seller.product(id),
    queryFn: () => sellerApi.getProduct(id),
    retry: false,
  });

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

  return (
    <ProductEditorForm
      product={product.data}
      onSaved={(saved) => {
        queryClient.setQueryData(queryKeys.seller.product(id), saved);
        onSaved?.(saved);
      }}
      onCancel={onCancel}
      onDirtyChange={onDirtyChange}
      onDraftUrlsChange={onDraftUrlsChange}
      onReload={() => void product.refetch()}
    />
  );
}

function ProductEditorForm({
  product,
  idempotencyKey,
  onSaved,
  onCancel,
  onDirtyChange,
  onDraftUrlsChange,
  onReload,
}: EditorProps) {
  const t = useTranslations("seller.products");
  const tKinds = useTranslations("productKinds");
  const tStatus = useTranslations("seller.productStatus");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();

  const categories = useQuery({
    queryKey: queryKeys.catalog.categories,
    queryFn: () => apiGet<CategoryNode[]>("/categories").then((result) => result.data),
    staleTime: 60 * 60 * 1000,
  });
  const registry = useProductKinds();

  const [basics, setBasics] = useState<BasicsState>(() => basicsFrom(product));
  const [attributes, setAttributes] = useState<AttrState>(() => ({
    ...(product?.attributes ?? {}),
  }));
  const [images, setImages] = useState<EditorImage[]>(() => imagesFrom(product));
  const [hasOptions, setHasOptions] = useState(() => optionsOn(product));
  const [variants, setVariants] = useState<EditorVariant[]>(() => variantsFrom(product));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [checklist, setChecklist] = useState<string[]>([]);
  const [conflict, setConflict] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [bulkField, setBulkField] = useState<"price" | "stock">("price");
  const [bulkValue, setBulkValue] = useState("");
  const imageInputRef = useRef<HTMLInputElement>(null);
  const dragIndex = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const userScrollRef = useRef(false);
  const scrollFrameRef = useRef(0);
  const [activeSection, setActiveSection] = useState<string>(SECTION_IDS[0]);

  const resetToken = useRef(product?.updatedAt);
  useEffect(() => {
    if (!product || product.updatedAt === resetToken.current) return;
    resetToken.current = product.updatedAt;
    setBasics(basicsFrom(product));
    setAttributes({ ...(product.attributes ?? {}) });
    setImages(imagesFrom(product));
    setHasOptions(optionsOn(product));
    setVariants(variantsFrom(product));
    setErrors({});
    setChecklist([]);
    setConflict(false);
    setDirty(false);
  }, [product]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const syncActiveSection = () => {
    const container = scrollRef.current;
    if (!container || !userScrollRef.current) return;
    const containerTop = container.getBoundingClientRect().top;
    let next: string = SECTION_IDS[0];
    for (const id of SECTION_IDS) {
      const section = container.querySelector<HTMLElement>(`#${id}`);
      if (section && section.getBoundingClientRect().top - containerTop <= 16) {
        next = id;
      }
    }
    if (container.scrollTop + container.clientHeight >= container.scrollHeight - 2) {
      next = SECTION_IDS[SECTION_IDS.length - 1];
    }
    setActiveSection((current) => (current === next ? current : next));
  };

  const handleScroll = () => {
    if (scrollFrameRef.current) return;
    scrollFrameRef.current = window.requestAnimationFrame(() => {
      scrollFrameRef.current = 0;
      syncActiveSection();
    });
  };

  useEffect(
    () => () => {
      if (scrollFrameRef.current) window.cancelAnimationFrame(scrollFrameRef.current);
    },
    [],
  );

  const scrollToSection = (id: string) => {
    const container = scrollRef.current;
    if (!container) return;
    const section = container.querySelector<HTMLElement>(`#${id}`);
    if (!section) return;
    userScrollRef.current = false;
    const offset =
      container.scrollTop +
      section.getBoundingClientRect().top -
      container.getBoundingClientRect().top -
      8;
    container.scrollTo({ top: Math.max(0, offset), behavior: "auto" });
    setActiveSection(id);
  };

  useEffect(() => {
    const drafts = images
      .filter((image) => image.status === "ready" && !image.id)
      .map((image) => image.url);
    onDraftUrlsChange?.(drafts);
  }, [images, onDraftUrlsChange]);

  const markDirty = () => setDirty(true);

  const options = flattenCategories(categories.data ?? []);
  const selectedCategory = options.find((option) => option.id === basics.categoryId);
  const selectedKind: ProductKind | null = selectedCategory ? selectedCategory.kind : null;
  const categoryUnset = Boolean(basics.categoryId) && selectedKind === null;
  const definition = kindDefinition(registry.data?.kinds, selectedKind ?? undefined);
  const kind = selectedKind ?? product?.kind ?? "GENERIC";
  const productFields = definition?.fields.filter((field) => field.scope === "product") ?? [];
  const variantFields =
    definition?.fields.filter((field) => field.scope === "variant") ?? [];
  const visibleVariantFields = variantFields.filter((field) => isVisible(field, attributes));
  const requiredVariantFields = visibleVariantFields.filter((field) => field.required);
  const simpleVariant = variants[0] ?? emptyVariant();

  const labelOf = (field: ProductKindField) => {
    const translationKey = `${kind}.${field.key}`;
    return tKinds.has(translationKey) ? tKinds(translationKey) : humanizeKey(field.key);
  };
  const optionLabelOf = (field: ProductKindField, option: string) => {
    const translationKey = `${kind}.options.${option}`;
    return tKinds.has(translationKey) ? tKinds(translationKey) : humanizeKey(option);
  };

  const save = useMutation({
    mutationFn: (input: SaveProductInput) =>
      product
        ? sellerApi.updateProduct(product.id, input)
        : sellerApi.createProduct(input, idempotencyKey),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.seller.products() });
      if (product) {
        await queryClient.invalidateQueries({ queryKey: queryKeys.seller.product(product.id) });
      }
      setDirty(false);
      setChecklist([]);
      setErrors({});
      onDraftUrlsChange?.([]);
      const message = product
        ? t("saved")
        : saved.status === "ACTIVE"
          ? t("published")
          : saved.status === "PENDING_REVIEW"
            ? t("pendingReviewSuccess")
            : t("saved");
      toast.success(message);
      onSaved?.(saved);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === "PRODUCT_CHANGED") {
        setConflict(true);
        return;
      }
      const mapped = mapServerError(error, t, tErrors);
      setErrors(mapped.errors);
      setChecklist(mapped.messages);
      if (mapped.messages.length > 0) {
        const first = mapped.firstFocusId;
        if (first) window.requestAnimationFrame(() => document.getElementById(first)?.focus());
      } else {
        toastApiError(error, tErrors);
      }
    },
  });

  if (categories.isLoading) {
    return <Skeleton className="h-64 w-full rounded-2xl" />;
  }

  const updateSimple = (patch: Partial<EditorVariant>) => {
    setVariants((current) => {
      const next = [...current];
      next[0] = { ...(next[0] ?? emptyVariant()), ...patch };
      return next;
    });
    markDirty();
  };

  const updateVariant = (index: number, patch: Partial<EditorVariant>) => {
    setVariants((current) =>
      current.map((variant, currentIndex) =>
        currentIndex === index ? { ...variant, ...patch } : variant,
      ),
    );
    markDirty();
  };

  const updateVariantAttribute = (index: number, field: string, value: unknown) => {
    setVariants((current) =>
      current.map((variant, currentIndex) =>
        currentIndex === index
          ? { ...variant, attributes: { ...variant.attributes, [field]: value } }
          : variant,
      ),
    );
    markDirty();
  };

  const onCategoryChange = (categoryId: string) => {
    const next = options.find((option) => option.id === categoryId);
    if (next?.kind !== selectedKind) {
      setAttributes((current) =>
        typeof current.additionalInfo === "string" && current.additionalInfo.trim()
          ? { additionalInfo: current.additionalInfo }
          : {},
      );
      setVariants((current) =>
        current.map((variant) => ({ ...variant, attributes: {}, name: "" })),
      );
    }
    setBasics((current) => ({ ...current, categoryId }));
    setErrors((current) => {
      const nextErrors = { ...current };
      delete nextErrors.categoryId;
      return nextErrors;
    });
    markDirty();
  };

  const onToggleOptions = (next: boolean) => {
    if (!next) {
      if (variants.length > 1) {
        toast.error(t("optionsOffBlocked"));
        return;
      }
      setHasOptions(false);
      markDirty();
      return;
    }
    if (variants.length === 0) {
      setVariants([emptyVariant()]);
    }
    setHasOptions(true);
    markDirty();
  };

  const addOption = () => {
    setVariants((current) => {
      const last = current[current.length - 1];
      return [
        ...current,
        {
          ...emptyVariant(),
          attributes: { ...(last?.attributes ?? {}) },
          price: last?.price ?? "",
          stockQty: "0",
          lowStockThreshold: last?.lowStockThreshold ?? "3",
        },
      ];
    });
    markDirty();
  };

  const duplicateOption = (index: number) => {
    setVariants((current) => {
      const source = current[index];
      if (!source) return current;
      return [
        ...current.slice(0, index + 1),
        {
          ...source,
          key: key(),
          id: undefined,
          name: "",
          hasOrders: false,
          attributes: { ...source.attributes },
        },
        ...current.slice(index + 1),
      ];
    });
    markDirty();
  };

  const removeOption = (index: number) => {
    if (variants.length <= 1) {
      toast.error(t("minimumOneOption"));
      return;
    }
    const target = variants[index];
    if (target?.hasOrders) {
      toast.error(t("optionHasOrders"));
      return;
    }
    setVariants((current) => current.filter((_, currentIndex) => currentIndex !== index));
    markDirty();
  };

  const applyBulk = () => {
    const value = Number(bulkValue);
    if (!Number.isFinite(value) || value < 0) {
      toast.error(bulkField === "price" ? t("validation.optionPrice") : t("validation.stock"));
      return;
    }
    setVariants((current) =>
      current.map((variant) =>
        bulkField === "price"
          ? { ...variant, price: bulkValue }
          : { ...variant, stockQty: bulkValue },
      ),
    );
    markDirty();
  };

  const normalizeCover = (list: EditorImage[]) =>
    list.map((image, index) => ({ ...image, isPrimary: index === 0 }));

  const moveImage = (index: number, direction: -1 | 1) => {
    setImages((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return normalizeCover(next);
    });
    markDirty();
  };

  const setCover = (index: number) => {
    setImages((current) => {
      if (index === 0) return normalizeCover(current);
      const next = [...current];
      const [moved] = next.splice(index, 1);
      next.unshift(moved);
      return normalizeCover(next);
    });
    markDirty();
  };

  const removeImage = (index: number) => {
    setImages((current) =>
      normalizeCover(current.filter((_, currentIndex) => currentIndex !== index)),
    );
    markDirty();
  };

  const onDropImage = (index: number) => {
    const from = dragIndex.current;
    dragIndex.current = null;
    if (from === null || from === index) return;
    setImages((current) => {
      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(index, 0, moved);
      return normalizeCover(next);
    });
    markDirty();
  };

  const uploadFiles = async (files: File[]) => {
    const remaining = MAX_IMAGES - images.length;
    if (remaining <= 0) {
      toast.error(t("maxImages"));
      return;
    }
    const accepted = files.slice(0, remaining);
    if (files.length > remaining) {
      toast.error(t("maxImages"));
    }
    for (const file of accepted) {
      const entryKey = key();
      setImages((current) => [
        ...current,
        {
          key: entryKey,
          url: "",
          isPrimary: current.length === 0,
          status: "uploading",
          progress: 0,
        },
      ]);
      markDirty();
      try {
        const stored = await uploadsApi.image(file, "product", (percent) => {
          setImages((current) =>
            current.map((image) =>
              image.key === entryKey ? { ...image, progress: percent } : image,
            ),
          );
        });
        setImages((current) =>
          current.map((image) =>
            image.key === entryKey
              ? { ...image, url: stored.url, status: "ready", progress: 100 }
              : image,
          ),
        );
      } catch (error) {
        const message =
          error instanceof ApiError && tErrors.has(error.code)
            ? tErrors(error.code)
            : t("imageError");
        setImages((current) =>
          current.map((image) =>
            image.key === entryKey ? { ...image, status: "error", error: message } : image,
          ),
        );
      }
    }
  };

  const composeOptionName = (variant: EditorVariant, index: number): string => {
    if (variant.name.trim()) return variant.name.trim();
    const parts = visibleVariantFields
      .map((field) => {
        const value = variant.attributes[field.key];
        if (value === undefined || value === null || value === "" || Array.isArray(value)) {
          return null;
        }
        if (field.type === "select" && typeof value === "string") {
          return optionLabelOf(field, value);
        }
        if (field.type === "boolean") return value ? labelOf(field) : null;
        return `${value}${variant.attributes[`${field.key}Unit`] ? ` ${variant.attributes[`${field.key}Unit`]}` : ""}`;
      })
      .filter(Boolean);
    return parts.length > 0 ? parts.join(" · ") : `${t("addOption")} ${index + 1}`;
  };

  const validateAndBuild = (
    values: BasicsState,
    currentAttributes: AttrState,
    currentVariants: EditorVariant[],
    currentImages: EditorImage[],
    optionsEnabled: boolean,
  ): { payload?: SaveProductInput; errors: FieldErrors; messages: string[] } => {
    const nextErrors: FieldErrors = {};
    const messages: string[] = [];
    const add = (path: string, message: string) => {
      if (!nextErrors[path]) nextErrors[path] = message;
      if (!messages.includes(message)) messages.push(message);
    };

    if (!values.categoryId) add("categoryId", t("publishChecklist.category"));
    if (values.name.trim().length < 2) add("name", t("publishChecklist.name"));

    if (values.weightKg.trim()) {
      const weight = Number(values.weightKg);
      if (!Number.isFinite(weight) || weight <= 0 || weight > 600) {
        add("weightKg", t("validation.weightKg"));
      }
    }
    for (const field of ["extraChargeAfterQty", "extraChargePerUnit"] as const) {
      const raw = values[field].trim();
      if (raw) {
        const numeric = Number(raw);
        const minimum = field === "extraChargeAfterQty" ? 1 : 0;
        if (!Number.isInteger(numeric) || numeric < minimum) {
          add(field, t("validation.threshold"));
        }
      }
    }

    for (const field of productFields) {
      if (!field.required || !isVisible(field, currentAttributes)) continue;
      // A required switch that is off is a valid "No" answer.
      if (field.type === "boolean" && currentAttributes[field.key] === undefined) continue;
      const value = currentAttributes[field.key];
      if (value === undefined || value === null || value === "" ||
        (Array.isArray(value) && value.length === 0)) {
        add(`attributes.${field.key}`, t("publishChecklist.kind"));
      }
    }

    const rows = optionsEnabled ? currentVariants : currentVariants.slice(0, 1);
    if (optionsEnabled && rows.length === 0) add("variants", t("publishChecklist.option"));

    rows.forEach((row, index) => {
      const prefix = optionsEnabled ? `variants[${index}]` : "variants[0]";
      const priceRaw = optionsEnabled ? row.price : row.price;
      const price = Number(priceRaw);
      if (!priceRaw.trim() || !Number.isFinite(price) || price <= 0) {
        add(`${prefix}.price`, t("publishChecklist.price"));
      }
      const stockRaw = optionsEnabled ? row.stockQty : row.stockQty;
      const stock = Number(stockRaw);
      if (!stockRaw.trim() || !Number.isInteger(stock) || stock < 0) {
        add(`${prefix}.stockQty`, t("publishChecklist.stock"));
      }
      const thresholdRaw = row.lowStockThreshold.trim();
      if (thresholdRaw) {
        const threshold = Number(thresholdRaw);
        if (!Number.isInteger(threshold) || threshold < 0) {
          add(`${prefix}.lowStockThreshold`, t("validation.threshold"));
        }
      }
      if (row.compareAtPrice.trim()) {
        const compareAt = Number(row.compareAtPrice);
        if (!Number.isFinite(compareAt) || compareAt <= price) {
          add(`${prefix}.compareAtPrice`, t("publishChecklist.compareAt"));
        }
      }
      for (const field of requiredVariantFields) {
        if (field.type === "boolean" && row.attributes[field.key] === undefined) continue;
        const value = row.attributes[field.key];
        if (value === undefined || value === null || value === "" ||
          (Array.isArray(value) && value.length === 0)) {
          add(`${prefix}.${field.key}`, t("publishChecklist.variantKind"));
        }
      }
    });

    const readyImages = currentImages.filter((image) => image.status === "ready");
    // An already-published product may predate the image rule; editing its
    // price must not be blocked. New and draft products still need a cover.
    const needsImage = !product || product.status === "DRAFT" || product.status === "REJECTED";
    if (needsImage && readyImages.length === 0) add("images", t("publishChecklist.image"));
    if (currentImages.some((image) => image.status === "uploading")) {
      add("images", t("publishChecklist.imageUploading"));
    }
    if (currentImages.some((image) => image.status === "error")) {
      add("images", t("imageError"));
    }
    if (currentImages.length > MAX_IMAGES) add("images", t("maxImages"));

    if (messages.length > 0) {
      return { errors: nextErrors, messages };
    }

    // Fields hidden by a conditional (for example pot details after "sold with
    // pot" is turned off) must not be sent: the server rejects them as unknown
    // for the new context. Keep only the visible fields and their unit
    // companions.
    const keepAttributes = (source: AttrState, fields: ProductKindField[]) => {
      const next: AttrState = {};
      if (typeof source.additionalInfo === "string" && source.additionalInfo.trim()) {
        next.additionalInfo = source.additionalInfo;
      }
      for (const [attributeKey, value] of Object.entries(source)) {
        if (attributeKey === "additionalInfo") continue;
        const allowed = fields.some(
          (field) =>
            attributeKey === field.key ||
            (attributeKey.startsWith(field.key) &&
              /^(Unit|Cm|Grams|Ml)$/.test(attributeKey.slice(field.key.length))),
        );
        if (allowed) next[attributeKey] = value;
      }
      return next;
    };

    const visibleProductFields = productFields.filter((field) =>
      isVisible(field, currentAttributes),
    );
    const visibleVariantFieldsNow = variantFields.filter((field) =>
      isVisible(field, currentAttributes),
    );
    const resolvedAttributes = keepAttributes(currentAttributes, visibleProductFields);
    // A rendered required switch that stays off is an explicit "No". Store the
    // false value so the server sees the field as answered instead of missing.
    for (const field of visibleProductFields) {
      if (field.required && field.type === "boolean" && resolvedAttributes[field.key] === undefined) {
        resolvedAttributes[field.key] = false;
      }
    }

    const payloadVariants: SaveProductInput["variants"] = rows.map((row, index) => {
      const resolvedVariantAttributes = keepAttributes(row.attributes, visibleVariantFieldsNow);
      for (const field of visibleVariantFieldsNow) {
        if (
          field.required &&
          field.type === "boolean" &&
          resolvedVariantAttributes[field.key] === undefined
        ) {
          resolvedVariantAttributes[field.key] = false;
        }
      }
      return {
        ...(row.id ? { id: row.id } : {}),
        name: optionsEnabled ? composeOptionName(row, index) : row.name.trim() || t("standardVariant"),
        price: Number(row.price),
        compareAtPrice: row.compareAtPrice.trim() ? Number(row.compareAtPrice) : null,
        stockQty: Number(row.stockQty),
        lowStockThreshold: row.lowStockThreshold.trim() ? Number(row.lowStockThreshold) : 3,
        isActive: optionsEnabled ? row.isActive : true,
        sortOrder: index,
        attributes: resolvedVariantAttributes,
      };
    });

    const payloadImages: SaveProductInput["images"] = readyImages.map((image, index) => ({
      ...(image.id ? { id: image.id } : {}),
      url: image.url,
      isPrimary: index === 0,
      sortOrder: index,
    }));

    const payload: SaveProductInput = {
      categoryId: values.categoryId,
      name: values.name.trim(),
      description: values.description.trim(),
      nameBn: values.nameBn.trim() || undefined,
      weightKg: values.weightKg.trim() ? Number(values.weightKg) : undefined,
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
      attributes: resolvedAttributes,
      variants: payloadVariants,
      images: payloadImages,
      ...(product?.updatedAt ? { expectedUpdatedAt: product.updatedAt } : {}),
    };
    return { payload, errors: nextErrors, messages: [] };
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = validateAndBuild(
      basics,
      attributes,
      variants,
      images,
      hasOptions,
    );
    setErrors(result.errors);
    setChecklist(result.messages);
    setConflict(false);
    if (!result.payload) {
      const first = focusIdFor(Object.keys(result.errors)[0] ?? "");
      if (first) window.requestAnimationFrame(() => document.getElementById(first)?.focus());
      return;
    }
    save.mutate(result.payload);
  };

  const statusBadge = product ? (
    <Badge variant={productStatusVariant(product.status)}>{tStatus(product.status)}</Badge>
  ) : null;

  const sectionLabels: Record<(typeof SECTION_IDS)[number], string> = {
    "product-basics": t("sectionBasics"),
    "product-details": t("sectionDetails"),
    "product-pricing": t("sectionPricing"),
    "product-images": t("sectionImages"),
  };
  const sections = SECTION_IDS.map((id) => ({ id, label: sectionLabels[id] }));

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col" noValidate>
      <nav
        aria-label={t("sectionNavigation")}
        data-testid="product-section-nav"
        className="-mx-1 flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-background/95 px-1 py-2"
      >
        {sections.map((section) => (
          <Button
            key={section.id}
            type="button"
            variant={activeSection === section.id ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={activeSection === section.id}
            aria-controls={section.id}
            onClick={() => scrollToSection(section.id)}
          >
            {section.label}
          </Button>
        ))}
        {product ? (
          <span className="ms-auto flex items-center gap-2 text-sm text-muted-foreground">
            {t("statusTitle")}
            {statusBadge}
          </span>
        ) : null}
      </nav>

      <div
        ref={scrollRef}
        data-testid="product-form-scroll"
        onScroll={handleScroll}
        onWheel={() => {
          userScrollRef.current = true;
        }}
        onTouchMove={() => {
          userScrollRef.current = true;
        }}
        onPointerDown={() => {
          userScrollRef.current = true;
        }}
        onKeyDown={(event) => {
          if (
            ["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "].includes(
              event.key,
            )
          ) {
            userScrollRef.current = true;
          }
        }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="grid gap-5 px-1 pb-4 pt-3">

      {conflict ? (
        <div
          role="alert"
          data-testid="product-conflict"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          <AlertCircle aria-hidden className="size-4" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">{t("conflictTitle")}</p>
            <p>{t("conflictBody")}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setConflict(false);
              onReload?.();
            }}
          >
            <RefreshCw aria-hidden />
            {t("reload")}
          </Button>
        </div>
      ) : null}

      {checklist.length > 0 ? (
        <div
          role="alert"
          aria-live="assertive"
          data-testid="product-checklist"
          className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm"
        >
          <p className="font-medium text-destructive">{t("publishChecklistTitle")}</p>
          <p className="text-muted-foreground">{t("publishChecklistHint")}</p>
          <ul className="mt-2 grid gap-1">
            {checklist.map((message) => (
              <li key={message} className="flex items-start gap-2 text-destructive">
                <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
                {message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}


      <section id="product-basics" className="grid gap-4">
        <SectionHeading title={t("sectionBasics")} badge={statusBadge} />
        <div className="grid gap-1.5">
          <Label htmlFor="categoryId">
            {t("category")}
            <RequiredMark />
          </Label>
          <select
            id="categoryId"
            aria-required
            value={basics.categoryId}
            onChange={(event) => onCategoryChange(event.target.value)}
            className="h-10 rounded-full border border-input bg-background px-4 text-sm"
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
          <FieldError message={errors.categoryId} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <FormField
              label={t("name")}
              id="name"
              required
              value={basics.name}
              onChange={(event) => {
                setBasics((current) => ({ ...current, name: event.target.value }));
                markDirty();
              }}
              error={errors.name}
            />
          </div>
          <div>
            <FormField
              label={t("nameBn")}
              id="nameBn"
              value={basics.nameBn}
              onChange={(event) => {
                setBasics((current) => ({ ...current, nameBn: event.target.value }));
                markDirty();
              }}
              error={errors.nameBn}
            />
          </div>
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="description">{t("description")}</Label>
          <Textarea
            id="description"
            rows={4}
            value={basics.description}
            aria-invalid={errors.description ? true : undefined}
            onChange={(event) => {
              setBasics((current) => ({ ...current, description: event.target.value }));
              markDirty();
            }}
          />
          <FieldError message={errors.description} />
        </div>

        <div className="grid gap-4 rounded-xl border border-border/60 p-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="weightKg">{t("weightKg")}</Label>
            <Input
              id="weightKg"
              inputMode="decimal"
              placeholder="1.2"
              value={basics.weightKg}
              aria-invalid={errors.weightKg ? true : undefined}
              onChange={(event) => {
                setBasics((current) => ({ ...current, weightKg: event.target.value }));
                markDirty();
              }}
            />
            <p className="text-xs text-muted-foreground">{t("weightKgHint")}</p>
            <FieldError message={errors.weightKg} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="extraChargeAfterQty">{t("extraChargeAfterQty")}</Label>
            <Input
              id="extraChargeAfterQty"
              inputMode="numeric"
              placeholder="10"
              value={basics.extraChargeAfterQty}
              onChange={(event) => {
                setBasics((current) => ({
                  ...current,
                  extraChargeAfterQty: event.target.value,
                }));
                markDirty();
              }}
            />
            <FieldError message={errors.extraChargeAfterQty} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="extraChargePerUnit">{t("extraChargePerUnit")}</Label>
            <Input
              id="extraChargePerUnit"
              inputMode="numeric"
              placeholder="10"
              value={basics.extraChargePerUnit}
              onChange={(event) => {
                setBasics((current) => ({
                  ...current,
                  extraChargePerUnit: event.target.value,
                }));
                markDirty();
              }}
            />
            <FieldError message={errors.extraChargePerUnit} />
          </div>
          <p className="self-end rounded-lg bg-secondary px-3 py-2 text-xs text-secondary-foreground">
            {t("extraExample", {
              qty: 13,
              extraQty: Math.max(
                0,
                13 - (Number(basics.extraChargeAfterQty) || 10),
              ),
              unit: Number(basics.extraChargePerUnit) || 10,
              total:
                Math.max(0, 13 - (Number(basics.extraChargeAfterQty) || 10)) *
                (Number(basics.extraChargePerUnit) || 10),
            })}
          </p>
        </div>
      </section>

      <section id="product-details" className="grid gap-4">
        <SectionHeading title={t("sectionDetails")} />
        {definition ? (
          <div className="grid gap-4 rounded-xl border border-border/60 p-3">
            <h3 className="text-sm font-semibold">{t("kindDetails")}</h3>
            {registry.isLoading ? <Skeleton className="h-20 w-full" /> : null}
            <KindFields
              fields={productFields}
              kind={kind}
              attributes={attributes}
              context={attributes}
              idPrefix="attr"
              errors={errors}
              onChange={(field, value) => {
                setAttributes((current) => ({ ...current, [field]: value }));
                markDirty();
              }}
            />
          </div>
        ) : (
          <p className="rounded-lg border border-border bg-muted/40 px-3 py-3 text-sm text-muted-foreground">
            {t("categoryKindHint")}
          </p>
        )}
        <div className="grid gap-1.5">
          <Label htmlFor="additionalInfo">{t("additionalInfo")}</Label>
          <Textarea
            id="additionalInfo"
            rows={3}
            maxLength={5000}
            value={typeof attributes.additionalInfo === "string" ? attributes.additionalInfo : ""}
            onChange={(event) => {
              setAttributes((current) => ({
                ...current,
                additionalInfo: event.target.value,
              }));
              markDirty();
            }}
          />
          <p className="text-xs text-muted-foreground">{t("additionalInfoHint")}</p>
          <FieldError message={errors["attributes.additionalInfo"]} />
        </div>
        <FormField
          label={t("tags")}
          id="tags"
          placeholder={t("tagsHint")}
          value={basics.tags}
          onChange={(event) => {
            setBasics((current) => ({ ...current, tags: event.target.value }));
            markDirty();
          }}
        />
      </section>

      <section id="product-pricing" className="grid gap-4">
        <SectionHeading title={t("sectionPricing")} />
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border/60 p-3">
          <Switch id="has-options" checked={hasOptions} onCheckedChange={onToggleOptions} />
          <div className="min-w-0 flex-1">
            <Label htmlFor="has-options">{t("hasOptions")}</Label>
            <p className="text-xs text-muted-foreground">{t("hasOptionsHint")}</p>
          </div>
        </div>

        {!hasOptions ? (
          <div className="grid gap-4 rounded-xl border border-border/60 p-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="simple-price">
                {t("price")}
                <RequiredMark />
              </Label>
              <Input
                id="simple-price"
                inputMode="decimal"
                value={simpleVariant.price}
                aria-invalid={errors["variants[0].price"] ? true : undefined}
                onChange={(event) => updateSimple({ price: event.target.value })}
              />
              <FieldError message={errors["variants[0].price"]} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="simple-compare">{t("originalPrice")}</Label>
              <Input
                id="simple-compare"
                inputMode="decimal"
                value={simpleVariant.compareAtPrice}
                aria-invalid={errors["variants[0].compareAtPrice"] ? true : undefined}
                onChange={(event) =>
                  updateSimple({ compareAtPrice: event.target.value })
                }
              />
              <p className="text-xs text-muted-foreground">{t("originalPriceHint")}</p>
              <FieldError message={errors["variants[0].compareAtPrice"]} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="simple-stock">
                {t("stockLabel")}
                <RequiredMark />
              </Label>
              <Input
                id="simple-stock"
                inputMode="numeric"
                value={simpleVariant.stockQty}
                aria-invalid={errors["variants[0].stockQty"] ? true : undefined}
                onChange={(event) => updateSimple({ stockQty: event.target.value })}
              />
              <FieldError message={errors["variants[0].stockQty"]} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="simple-threshold">{t("optionThreshold")}</Label>
              <Input
                id="simple-threshold"
                inputMode="numeric"
                value={simpleVariant.lowStockThreshold}
                aria-invalid={errors["variants[0].lowStockThreshold"] ? true : undefined}
                onChange={(event) =>
                  updateSimple({ lowStockThreshold: event.target.value })
                }
              />
              <FieldError message={errors["variants[0].lowStockThreshold"]} />
            </div>
            {requiredVariantFields.length > 0 ? (
              <div className="grid gap-3 rounded-lg border border-border/60 p-3 sm:col-span-2">
                <h4 className="text-sm font-semibold">{t("simpleOptionDetails")}</h4>
                <KindFields
                  fields={requiredVariantFields}
                  kind={kind}
                  attributes={simpleVariant.attributes}
                  context={attributes}
                  idPrefix="variant-0"
                  errors={errors}
                  errorPrefix="variants[0]"
                  onChange={(field, value) =>
                    updateVariantAttribute(0, field, value)
                  }
                />
              </div>
            ) : null}
          </div>
        ) : (
          <div className="grid gap-3">
            <div className="flex flex-wrap items-end gap-2 rounded-xl border border-border/60 p-3">
              <div className="grid gap-1.5">
                <Label htmlFor="bulk-field">{t("bulkApply")}</Label>
                <select
                  id="bulk-field"
                  value={bulkField}
                  onChange={(event) =>
                    setBulkField(event.target.value as "price" | "stock")
                  }
                  className="h-10 rounded-full border border-input bg-background px-3 text-sm"
                >
                  <option value="price">{t("bulkPrice")}</option>
                  <option value="stock">{t("bulkStock")}</option>
                </select>
              </div>
              <Input
                aria-label={t("bulkApply")}
                inputMode="decimal"
                className="w-28"
                value={bulkValue}
                onChange={(event) => setBulkValue(event.target.value)}
              />
              <Button type="button" variant="outline" onClick={applyBulk}>
                {t("applyToAll")}
              </Button>
              <Button type="button" variant="outline" onClick={addOption} id="variant-add">
                <Plus aria-hidden />
                {t("addOption")}
              </Button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-border/60">
              <table className="w-full min-w-[760px] border-collapse text-sm">
                <thead className="bg-muted/40 text-start text-xs text-muted-foreground">
                  <tr>
                    {visibleVariantFields.map((field) => (
                      <th key={field.key} className="px-2 py-2 text-start font-medium">
                        {labelOf(field)}
                        {field.required ? <RequiredMark /> : null}
                      </th>
                    ))}
                    <th className="px-2 py-2 text-start font-medium">
                      {t("optionPrice")}
                      <RequiredMark />
                    </th>
                    <th className="px-2 py-2 text-start font-medium">{t("optionOriginal")}</th>
                    <th className="px-2 py-2 text-start font-medium">
                      {t("optionStock")}
                      <RequiredMark />
                    </th>
                    <th className="px-2 py-2 text-start font-medium">{t("optionThreshold")}</th>
                    <th className="px-2 py-2 text-start font-medium">{t("optionActive")}</th>
                    <th className="px-2 py-2 text-end font-medium">
                      <span className="sr-only">{t("actions")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {variants.map((variant, index) => (
                    <tr key={variant.key} className="border-t border-border/60 align-top">
                      {visibleVariantFields.map((field) => (
                        <td key={field.key} className="px-2 py-2">
                          <VariantFieldInput
                            field={field}
                            attributes={variant.attributes}
                            label={labelOf(field)}
                            optionLabel={(option) => optionLabelOf(field, option)}
                            idPrefix={`variant-${index}`}
                            error={
                              errors[
                                `variants[${index}].${field.key}`
                              ]
                            }
                            onChange={(value) =>
                              updateVariantAttribute(index, field.key, value)
                            }
                            onUnit={(value) =>
                              updateVariantAttribute(
                                index,
                                `${field.key}Unit`,
                                value,
                              )
                            }
                          />
                        </td>
                      ))}
                      <td className="px-2 py-2">
                        <Input
                          id={`variant-price-${index}`}
                          className="w-24"
                          inputMode="decimal"
                          aria-label={`${t("optionPrice")} ${index + 1}`}
                          aria-invalid={errors[`variants[${index}].price`] ? true : undefined}
                          value={variant.price}
                          onChange={(event) =>
                            updateVariant(index, { price: event.target.value })
                          }
                        />
                        <FieldError message={errors[`variants[${index}].price`]} />
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          id={`variant-compare-${index}`}
                          className="w-24"
                          inputMode="decimal"
                          aria-label={`${t("optionOriginal")} ${index + 1}`}
                          value={variant.compareAtPrice}
                          onChange={(event) =>
                            updateVariant(index, {
                              compareAtPrice: event.target.value,
                            })
                          }
                        />
                        <FieldError message={errors[`variants[${index}].compareAtPrice`]} />
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          id={`variant-stock-${index}`}
                          className="w-20"
                          inputMode="numeric"
                          aria-label={`${t("optionStock")} ${index + 1}`}
                          aria-invalid={
                            errors[`variants[${index}].stockQty`] ? true : undefined
                          }
                          value={variant.stockQty}
                          onChange={(event) =>
                            updateVariant(index, { stockQty: event.target.value })
                          }
                        />
                        <FieldError message={errors[`variants[${index}].stockQty`]} />
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          id={`variant-threshold-${index}`}
                          className="w-20"
                          inputMode="numeric"
                          aria-label={`${t("optionThreshold")} ${index + 1}`}
                          value={variant.lowStockThreshold}
                          onChange={(event) =>
                            updateVariant(index, {
                              lowStockThreshold: event.target.value,
                            })
                          }
                        />
                        <FieldError
                          message={errors[`variants[${index}].lowStockThreshold`]}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <Switch
                          aria-label={`${t("optionActive")} ${index + 1}`}
                          checked={variant.isActive}
                          onCheckedChange={(checked) =>
                            updateVariant(index, { isActive: checked })
                          }
                        />
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`${t("duplicateOption")} ${index + 1}`}
                            onClick={() => duplicateOption(index)}
                          >
                            <Copy aria-hidden />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`${t("removeOption")} ${index + 1}`}
                            title={variant.hasOrders ? t("optionHasOrders") : undefined}
                            disabled={Boolean(variant.hasOrders)}
                            onClick={() => removeOption(index)}
                          >
                            <Trash2 aria-hidden />
                          </Button>
                        </div>
                        {variant.hasOrders ? (
                          <p className="mt-1 max-w-40 text-xs text-muted-foreground">
                            {t("optionHasOrders")}
                          </p>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {errors.variants ? <FieldError message={errors.variants} /> : null}
          </div>
        )}
      </section>

      <section id="product-images" className="grid gap-3">
        <SectionHeading title={t("sectionImages")} />
        <p className="text-sm text-muted-foreground">{t("imagesSectionHint")}</p>
        <div className="flex flex-wrap items-center gap-2">
          <FileInput
            ref={imageInputRef}
            id="image-upload"

            accept="image/*"
            multiple
            aria-label={t("uploadImages")}
            className="sr-only"
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = "";
              if (files.length > 0) void uploadFiles(files);
            }}
          />
          <Button
            type="button"
            variant="outline"
            disabled={images.length >= MAX_IMAGES}
            onClick={() => imageInputRef.current?.click()}
          >
            <Upload aria-hidden />
            {t("uploadImages")}
          </Button>
          <span className="text-xs text-muted-foreground">
            {images.length}/{MAX_IMAGES}
          </span>
        </div>
        <FieldError message={errors.images} />
        {images.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {t("imagesHint")}
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {images.map((image, index) => (
              <li
                key={image.key}
                draggable
                onDragStart={() => {
                  dragIndex.current = index;
                }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => onDropImage(index)}
                className="grid gap-2 rounded-xl border border-border/60 p-2"
              >
                <div className="relative">
                  {image.status === "ready" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={image.url}
                      alt="Product image preview"
                      className="aspect-square w-full rounded-lg object-cover"
                    />
                  ) : image.status === "uploading" ? (
                    <div className="grid aspect-square place-items-center rounded-lg bg-muted text-xs text-muted-foreground">
                      {t("imageUploading", { percent: image.progress })}
                    </div>
                  ) : (
                    <div className="grid aspect-square place-items-center rounded-lg bg-destructive/10 p-2 text-center text-xs text-destructive">
                      {image.error ?? t("imageError")}
                    </div>
                  )}
                  {image.isPrimary && image.status === "ready" ? (
                    <Badge className="absolute left-1 top-1" variant="secondary">
                      <Star aria-hidden className="size-3" />
                      {t("cover")}
                    </Badge>
                  ) : null}
                  <span className="absolute right-1 top-1 rounded bg-background/80 p-0.5 text-muted-foreground">
                    <GripVertical aria-hidden className="size-4" />
                  </span>
                </div>
                {image.status === "uploading" ? (
                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={image.progress}
                    className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className="h-full rounded-full bg-primary transition-[width]"
                      style={{ width: `${image.progress}%` }}
                    />
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center gap-1">
                  {image.status === "ready" && !image.isPrimary ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setCover(index)}
                    >
                      {t("setAsCover")}
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("moveLeft")}
                    disabled={index === 0}
                    onClick={() => moveImage(index, -1)}
                  >
                    <ArrowLeft aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("moveRight")}
                    disabled={index === images.length - 1}
                    onClick={() => moveImage(index, 1)}
                  >
                    <ArrowRight aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("discardDraft")}
                    onClick={() => removeImage(index)}
                  >
                    <X aria-hidden />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

        </div>
      </div>

      <div
        data-testid="product-form-footer"
        className="-mx-1 flex shrink-0 flex-wrap items-center gap-2 border-t border-border bg-background/95 px-1 py-3"
      >
        <Button type="submit" variant="cta" disabled={save.isPending}>
          {save.isPending ? <RefreshCw aria-hidden className="animate-spin" /> : <Check aria-hidden />}
          {product ? t("saveOne") : t("create")}
        </Button>
        {onCancel ? (
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t("cancel")}
          </Button>
        ) : null}
        <span className="ms-auto text-xs text-muted-foreground">
          {product ? t("statusReadOnly") : t("dialogHint")}
        </span>
      </div>
    </form>
  );
}

function SectionHeading({ title, badge }: { title: string; badge?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <h2 className="text-base font-semibold">{title}</h2>
      {badge}
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="mt-1 text-xs text-destructive" role="alert">
      {message}
    </p>
  );
}

function focusIdFor(path: string): string | null {
  if (path === "categoryId") return "categoryId";
  if (path === "name") return "name";
  if (path === "description") return "description";
  if (path === "attributes.additionalInfo") return "additionalInfo";
  if (path === "images") return "image-upload";
  if (path === "variants") return "variant-add";
  if (path === "weightKg") return "weightKg";
  if (path === "extraChargeAfterQty") return "extraChargeAfterQty";
  if (path === "extraChargePerUnit") return "extraChargePerUnit";
  const variantMatch = /^variants\[(\d+)\]\.(.+)$/.exec(path);
  if (variantMatch) {
    const index = Number(variantMatch[1]);
    const field = variantMatch[2];
    if (field === "price") return `variant-price-${index}`;
    if (field === "stockQty") return `variant-stock-${index}`;
    if (field === "lowStockThreshold") return `variant-threshold-${index}`;
    if (field === "compareAtPrice") return `variant-compare-${index}`;
    return `variant-${index}-${field}`;
  }
  if (path.startsWith("attributes.")) return `attr-${path.slice("attributes.".length)}`;
  return null;
}

function mapServerError(
  error: unknown,
  t: ReturnType<typeof useTranslations>,
  tErrors: ReturnType<typeof useTranslations>,
): { errors: FieldErrors; messages: string[]; firstFocusId: string | null } {
  const errors: FieldErrors = {};
  const messages: string[] = [];
  const add = (path: string, message: string) => {
    if (!errors[path]) errors[path] = message;
    if (!messages.includes(message)) messages.push(message);
  };
  if (!(error instanceof ApiError)) {
    return { errors, messages, firstFocusId: null };
  }
  if (error.code === "PRODUCT_IMAGE_REQUIRED") {
    add("images", t("publishChecklist.image"));
  } else if (error.code === "PRODUCT_VARIANT_REQUIRED") {
    add("variants", t("publishChecklist.option"));
  } else if (error.code === "TOO_MANY_IMAGES") {
    add("images", t("maxImages"));
  } else if (Array.isArray(error.details)) {
    for (const detail of error.details) {
      if (!detail || typeof detail !== "object") continue;
      const path = typeof (detail as { path?: unknown }).path === "string"
        ? (detail as { path: string }).path
        : null;
      if (!path) continue;
      const code = (detail as { code?: unknown }).code;
      const message =
        code === "PRODUCT_VARIANT_PRICE_REQUIRED"
          ? t("publishChecklist.price")
          : code === "PRODUCT_FIELD_REQUIRED"
            ? path.startsWith("variants[")
              ? t("publishChecklist.variantKind")
              : t("publishChecklist.kind")
            : typeof (detail as { message?: unknown }).message === "string"
              ? (detail as { message: string }).message
              : tErrors.has(error.code)
                ? tErrors(error.code)
                : tErrors("unexpectedReason");
      const normalized =
        path.startsWith("variants[") ||
        path === "images" ||
        path === "variants" ||
        path === "categoryId" ||
        path === "name" ||
        path === "description" ||
        path === "weightKg" ||
        path === "extraChargeAfterQty" ||
        path === "extraChargePerUnit"
          ? path
          : `attributes.${path}`;
      add(normalized, message);
    }
  } else if (tErrors.has(error.code)) {
    add("", tErrors(error.code));
  }
  const firstFocusId = focusIdFor(Object.keys(errors)[0] ?? "");
  return { errors, messages, firstFocusId };
}

/* ───────────────────────── kind fields ───────────────────────── */

function KindFields({
  fields,
  kind,
  attributes,
  context,
  idPrefix,
  errors,
  errorPrefix,
  onChange,
}: {
  fields: ProductKindField[];
  kind: ProductKind;
  attributes: AttrState;
  context: AttrState;
  idPrefix: string;
  errors?: FieldErrors;
  errorPrefix?: string;
  onChange: (key: string, value: unknown) => void;
}) {
  const t = useTranslations("productKinds");
  const labelOf = (field: ProductKindField) => {
    const translationKey = `${kind}.${field.key}`;
    return t.has(translationKey) ? t(translationKey) : humanizeKey(field.key);
  };
  const optionOf = (field: ProductKindField, option: string) => {
    const translationKey = `${kind}.options.${option}`;
    return t.has(translationKey) ? t(translationKey) : humanizeKey(option);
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
            idPrefix={idPrefix}
            error={
              errors?.[
                errorPrefix
                  ? `${errorPrefix}.${field.key}`
                  : `attributes.${field.key}`
              ]
            }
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
  idPrefix,
  error,
  onValue,
  onUnit,
}: {
  field: ProductKindField;
  label: string;
  optionOf: (option: string) => string;
  value: unknown;
  unit: string;
  idPrefix: string;
  error?: string;
  onValue: (value: unknown) => void;
  onUnit: (unit: string) => void;
}) {
  const fieldId = `${idPrefix}-${field.key}`;

  if (field.type === "boolean") {
    return (
      <div className="flex items-center gap-3 self-end">
        <Switch
          id={fieldId}
          aria-required={field.required || undefined}
          checked={value === true}
          onCheckedChange={onValue}
        />
        <Label htmlFor={fieldId}>
          {label}
          {field.required ? <RequiredMark /> : null}
        </Label>
        {error ? <FieldError message={error} /> : null}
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
        <FieldError message={error} />
      </div>
    );
  }

  if (field.type === "select") {
    return (
      <div className="grid gap-1.5">
        <Label htmlFor={fieldId}>
          {label}
          {field.required ? <RequiredMark /> : null}
        </Label>
        <select
          id={fieldId}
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
        <FieldError message={error} />
      </div>
    );
  }

  if (field.type === "textarea") {
    return (
      <div className="grid gap-1.5 sm:col-span-2">
        <Label htmlFor={fieldId}>
          {label}
          {field.required ? <RequiredMark /> : null}
        </Label>
        <Textarea
          id={fieldId}
          aria-required={field.required || undefined}
          rows={3}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onValue(event.target.value)}
        />
        {field.helpKey ? <HelpText helpKey={field.helpKey} /> : null}
        <FieldError message={error} />
      </div>
    );
  }

  if (field.type === "number") {
    return (
      <div className="grid gap-1.5">
        <Label htmlFor={fieldId}>
          {label}
          {field.required ? <RequiredMark /> : null}
        </Label>
        <div className="flex gap-2">
          <Input
            id={fieldId}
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
        <FieldError message={error} />
      </div>
    );
  }

  if (field.type === "date") {
    return (
      <div className="grid gap-1.5">
        <Label htmlFor={fieldId}>
          {label}
          {field.required ? <RequiredMark /> : null}
        </Label>
        <Input
          id={fieldId}
          aria-required={field.required || undefined}
          type="date"
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onValue(event.target.value)}
        />
        <FieldError message={error} />
      </div>
    );
  }

  // text and colour
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={fieldId}>
        {label}
        {field.required ? <RequiredMark /> : null}
      </Label>
      <div className="flex items-center gap-2">
        <Input
          id={fieldId}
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
      <FieldError message={error} />
    </div>
  );
}

function VariantFieldInput({
  field,
  attributes,
  label,
  optionLabel,
  idPrefix,
  error,
  onChange,
  onUnit,
}: {
  field: ProductKindField;
  attributes: AttrState;
  label: string;
  optionLabel: (option: string) => string;
  idPrefix: string;
  error?: string;
  onChange: (value: unknown) => void;
  onUnit: (value: string) => void;
}) {
  const id = `${idPrefix}-${field.key}`;
  const value = attributes[field.key];

  return (
    <div className="grid gap-1">
      {field.type === "boolean" ? (
        <Switch
          aria-label={label}
          checked={value === true}
          onCheckedChange={onChange}
        />
      ) : field.type === "select" ? (
        <select
          id={id}
          aria-label={label}
          className="h-9 rounded-full border border-input bg-background px-3 text-sm"
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">—</option>
          {(field.options ?? []).map((option) => (
            <option key={option} value={option}>
              {optionLabel(option)}
            </option>
          ))}
        </select>
      ) : field.type === "number" ? (
        <div className="flex items-center gap-1">
          <Input
            id={id}
            className="w-20"
            inputMode="decimal"
            aria-label={label}
            value={value === undefined || value === null ? "" : String(value)}
            onChange={(event) => onChange(event.target.value)}
          />
          {field.unit ? (
            <select
              aria-label={`${label} unit`}
              className="h-9 rounded-full border border-input bg-background px-2 text-xs"
              value={String(attributes[`${field.key}Unit`] ?? unitDefault(field.unit))}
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
      ) : field.type === "date" ? (
        <Input
          id={id}
          type="date"
          aria-label={label}
          className="w-36"
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <Input
          id={id}
          className="w-28"
          aria-label={label}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {field.required ? <RequiredMark /> : null}
      <FieldError message={error} />
    </div>
  );
}

function HelpText({ helpKey }: { helpKey: string }) {
  const t = useTranslations("productKinds.help");
  return <p className="text-xs text-muted-foreground">{t.has(helpKey) ? t(helpKey) : helpKey}</p>;
}
