"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { FileInput } from "@/components/forms/file-upload";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Trash2 } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { toastApiError } from "@/features/auth/components/error-toast";
import {
  FormField,
  RequiredMark,
} from "@/features/auth/components/form-field";
import { uploadsApi } from "@/features/uploads/api";
import { queryKeys } from "@/lib/api/query-keys";
import { adminApi } from "../api";
import type { ProductKind } from "../types";
import {
  closeCategoryDialog,
  getCategoryDialogServerState,
  getCategoryDialogState,
  subscribeCategoryDialog,
  syncCategoryDialogFromUrl,
} from "./category-dialog-store";

const PRODUCT_KINDS: ProductKind[] = [
  "PLANT",
  "SEED",
  "CONTAINER",
  "SOIL",
  "FERTILIZER",
  "TOOL",
  "GENERIC",
];

const EMPTY = {
  name: "",
  nameBn: "",
  slug: "",
  parentId: "",
  imageUrl: "",
  productKind: "",
  sortOrder: "0",
  isActive: true,
};

/**
 * Admin category editor lives outside the category list so opening it only
 * re-renders this host. The list calls the exported `openCategoryDialog`.
 */
export function CategoryDialogHost() {
  const t = useTranslations("admin.categories");
  const tCommon = useTranslations("admin.common");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();
  const state = useSyncExternalStore(
    subscribeCategoryDialog,
    getCategoryDialogState,
    getCategoryDialogServerState,
  );
  const open = Boolean(state.categoryId);
  const editingId = state.categoryId && state.categoryId !== "new" ? state.categoryId : null;
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const loadedKey = useRef<string | null>(null);
  const initialized = useRef(false);

  const query = useQuery({
    queryKey: queryKeys.admin.categories,
    queryFn: adminApi.listCategories,
    retry: false,
  });
  const items = useMemo(() => query.data ?? [], [query.data]);

  const schema = z
    .object({
      name: z.string().min(2, t("validation.name")),
      nameBn: z.string().optional(),
      slug: z.string().optional(),
      parentId: z.string().optional(),
      imageUrl: z.string().optional(),
      productKind: z.string(),
      sortOrder: z.string().optional(),
      isActive: z.boolean(),
    })
    .superRefine((values, ctx) => {
      if (!editingId && !values.imageUrl) {
        ctx.addIssue({ code: "custom", path: ["imageUrl"], message: t("imageRequired") });
      }
    });

  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: EMPTY });
  const isActive = useWatch({ control: form.control, name: "isActive" });
  const imageUrl = useWatch({ control: form.control, name: "imageUrl" });

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    syncCategoryDialogFromUrl();
  }, []);

  useEffect(() => {
    if (!open) {
      loadedKey.current = null;
      form.reset(EMPTY);
      return;
    }
    const key = editingId ?? "new";
    if (loadedKey.current === key) return;
    if (editingId && query.isLoading) return;
    const category = editingId ? items.find((item) => item.id === editingId) : undefined;
    if (editingId && !category) return;
    loadedKey.current = key;
    form.reset(
      category
        ? {
            name: category.name,
            nameBn: category.nameBn ?? "",
            slug: category.slug,
            parentId: category.parentId ?? "",
            imageUrl: category.imageUrl ?? "",
            productKind: category.productKind ?? "",
            sortOrder: String(category.sortOrder),
            isActive: category.isActive,
          }
        : EMPTY,
    );
  }, [open, editingId, items, form, query.isLoading]);

  useEffect(() => {
    if (!open) return;
    const key = editingId ?? "new";
    const raf = window.requestAnimationFrame(() => setReadyKey(key));
    return () => window.cancelAnimationFrame(raf);
  }, [open, editingId]);

  useEffect(() => {
    const onPopState = () => {
      syncCategoryDialogFromUrl();
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const formReady = open && readyKey === (editingId ?? "new");
  const invalid = Boolean(
    editingId && !query.isLoading && items.length > 0 && !items.some((item) => item.id === editingId),
  );

  const close = () => {
    closeCategoryDialog();
    setReadyKey(null);
    loadedKey.current = null;
    form.reset(EMPTY);
  };

  const requestClose = () => {
    if (form.formState.isDirty && !window.confirm(t("unsavedConfirm"))) return;
    close();
  };

  const uploadImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const stored = await uploadsApi.image(file, "category");
      form.setValue("imageUrl", stored.url, { shouldValidate: true, shouldDirty: true });
    } catch (error) {
      toastApiError(error, tErrors);
    } finally {
      setUploading(false);
    }
  };

  const save = useMutation({
    mutationFn: (values: Values) => {
      const input = {
        name: values.name,
        nameBn: values.nameBn || undefined,
        slug: values.slug || undefined,
        parentId: values.parentId || undefined,
        imageUrl: values.imageUrl || undefined,
        productKind: values.productKind ? (values.productKind as ProductKind) : null,
        sortOrder: values.sortOrder ? Number(values.sortOrder) : undefined,
        isActive: values.isActive,
      };
      return editingId ? adminApi.updateCategory(editingId, input) : adminApi.createCategory(input);
    },
    onSuccess: async () => {
      close();
      await queryClient.invalidateQueries({ queryKey: queryKeys.admin.categories });
      toast.success(editingId ? t("saved") : t("created"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !next && requestClose()}>
      <DialogContent
        className="flex max-h-[92dvh] flex-col overflow-hidden data-open:animate-none data-closed:animate-none sm:max-w-2xl max-sm:h-dvh max-sm:max-h-none max-sm:w-screen max-sm:max-w-none max-sm:rounded-none"
        data-testid="category-dialog"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          window.requestAnimationFrame(() => {
            document
              .querySelector<HTMLElement>(
                '[data-testid="category-dialog"] [data-slot="dialog-close"]',
              )
              ?.focus();
          });
        }}
      >
        <DialogHeader>
          <DialogTitle>{editingId ? t("editTitle") : t("add")}</DialogTitle>
          <DialogDescription>{t("dialogHint")}</DialogDescription>
        </DialogHeader>
        <DialogBody className="px-1 pb-1">
          {!formReady ? (
            <Skeleton className="h-72 w-full rounded-2xl" />
          ) : invalid ? (
            <p className="rounded-lg border border-border bg-muted/40 px-3 py-6 text-center text-sm text-muted-foreground">
              {t("notFound")}
            </p>
          ) : (
            <form
              onSubmit={form.handleSubmit((values) => save.mutate(values))}
              className="grid gap-4 sm:grid-cols-2"
              noValidate
            >
              <FormField
                label={t("name")}
                required
                error={form.formState.errors.name?.message}
                {...form.register("name")}
              />
              <FormField label={t("nameBn")} {...form.register("nameBn")} />
              <FormField label={t("slug")} {...form.register("slug")} />
              <div className="grid gap-1.5">
                <Label htmlFor="parentId">{t("parent")}</Label>
                <select
                  id="parentId"
                  className="h-10 rounded-full border border-input bg-background px-4 text-sm"
                  {...form.register("parentId")}
                >
                  <option value="">{t("noParent")}</option>
                  {items
                    .filter((category) => category.id !== editingId)
                    .map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="productKind">{t("productKind")}</Label>
                <select
                  id="productKind"
                  className="h-10 rounded-full border border-input bg-background px-4 text-sm"
                  {...form.register("productKind")}
                >
                  <option value="">{t("kindNotSet")}</option>
                  {PRODUCT_KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {t(`kinds.${kind}`)}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-muted-foreground">{t("productKindHint")}</p>
              </div>
              <div className="grid gap-1.5 sm:col-span-2">
                <Label>
                  {t("image")}
                  {!editingId ? <RequiredMark /> : null}
                </Label>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative size-20 shrink-0 overflow-hidden rounded-2xl border border-border/60 bg-muted/40 ring-1 ring-border/40">
                    {imageUrl ? (
                      <Image
                        src={imageUrl}
                        alt="Category image preview"
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={uploading} asChild>
                      <label className="cursor-pointer">
                        <ImagePlus aria-hidden />
                        {uploading
                          ? t("uploading")
                          : imageUrl
                            ? t("replaceImage")
                            : t("uploadImage")}
                        <FileInput
                          accept="image/png,image/jpeg,image/webp"
                          className="sr-only"
                          onChange={(event) => void uploadImage(event)}
                        />
                      </label>
                    </Button>
                    {imageUrl ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          form.setValue("imageUrl", "", {
                            shouldValidate: true,
                            shouldDirty: true,
                          })
                        }
                      >
                        <Trash2 aria-hidden />
                        {t("removeImage")}
                      </Button>
                    ) : null}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">{t("imageHint")}</p>
                {form.formState.errors.imageUrl ? (
                  <p className="text-sm text-destructive">
                    {form.formState.errors.imageUrl.message}
                  </p>
                ) : null}
              </div>
              <FormField
                label={t("sortOrder")}
                inputMode="numeric"
                {...form.register("sortOrder")}
              />
              <div className="flex items-center gap-2">
                <Checkbox
                  id="categoryActive"
                  checked={isActive}
                  onCheckedChange={(value) =>
                    form.setValue("isActive", value === true, { shouldDirty: true })
                  }
                />
                <Label htmlFor="categoryActive">{t("active")}</Label>
              </div>
              <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:col-span-2">
                <Button type="submit" variant="cta" disabled={save.isPending}>
                  {tCommon("save")}
                </Button>
                <Button type="button" variant="ghost" onClick={requestClose}>
                  {tCommon("cancel")}
                </Button>
              </div>
            </form>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}


