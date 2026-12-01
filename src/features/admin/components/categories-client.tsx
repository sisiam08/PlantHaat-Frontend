"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Trash2 } from "lucide-react";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { toastApiError } from "@/features/auth/components/error-toast";
import { FormField } from "@/features/auth/components/form-field";
import { uploadsApi } from "@/features/uploads/api";
import { queryKeys } from "@/lib/api/query-keys";
import { adminApi } from "../api";
import type { AdminCategory, ProductKind } from "../types";

const PRODUCT_KINDS: ProductKind[] = [
  "PLANT",
  "SEED",
  "CONTAINER",
  "SOIL",
  "FERTILIZER",
  "TOOL",
  "GENERIC",
];

export function CategoriesClient() {
  const t = useTranslations("admin.categories");
  const tCommon = useTranslations("admin.common");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const categoryParam = searchParams.get("category");
  const editingId = categoryParam && categoryParam !== "new" ? categoryParam : null;
  const open = Boolean(categoryParam);
  const lastParam = useRef<string | null>(null);

  const query = useQuery({
    queryKey: queryKeys.admin.categories,
    queryFn: adminApi.listCategories,
    retry: false,
  });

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
      // The backend keeps imageUrl optional, but creating a category requires it.
      if (!editingId && !values.imageUrl) {
        ctx.addIssue({ code: "custom", path: ["imageUrl"], message: t("imageRequired") });
      }
    });
  type Values = z.infer<typeof schema>;

  const empty: Values = {
    name: "",
    nameBn: "",
    slug: "",
    parentId: "",
    imageUrl: "",
    productKind: "GENERIC",
    sortOrder: "0",
    isActive: true,
  };

  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: empty });
  const isActive = useWatch({ control: form.control, name: "isActive" });
  const imageUrl = useWatch({ control: form.control, name: "imageUrl" });
  const [uploading, setUploading] = useState(false);

  const items = query.data ?? [];

  useEffect(() => {
    if (categoryParam && editingId && query.isLoading) return;
    if (lastParam.current === categoryParam) return;
    lastParam.current = categoryParam;
    if (!categoryParam) {
      form.reset(empty);
      return;
    }
    const category = editingId ? items.find((item) => item.id === editingId) : undefined;
    form.reset(
      category
        ? {
            name: category.name,
            nameBn: category.nameBn ?? "",
            slug: category.slug,
            parentId: category.parentId ?? "",
            imageUrl: category.imageUrl ?? "",
            productKind: category.productKind,
            sortOrder: String(category.sortOrder),
            isActive: category.isActive,
          }
        : empty,
    );
    // `empty` is intentionally recreated per render; the param guard prevents
    // resetting on every list refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryParam, editingId, items, form, query.isLoading]);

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

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.admin.categories });

  const toInput = (values: Values) => ({
    name: values.name,
    nameBn: values.nameBn || undefined,
    slug: values.slug || undefined,
    parentId: values.parentId || undefined,
    imageUrl: values.imageUrl || undefined,
    productKind: values.productKind as ProductKind,
    sortOrder: values.sortOrder ? Number(values.sortOrder) : undefined,
    isActive: values.isActive,
  });

  const closeDialog = () => {
    if (form.formState.isDirty && !window.confirm(t("unsavedConfirm"))) return;
    form.reset(empty);
    router.replace(pathname, { scroll: false });
  };

  const openCreate = () => {
    form.reset(empty);
    router.push(`${pathname}?category=new`, { scroll: false });
  };

  const openEdit = (category: AdminCategory) => {
    form.reset({
      name: category.name,
      nameBn: category.nameBn ?? "",
      slug: category.slug,
      parentId: category.parentId ?? "",
      imageUrl: category.imageUrl ?? "",
      productKind: category.productKind,
      sortOrder: String(category.sortOrder),
      isActive: category.isActive,
    });
    router.push(`${pathname}?category=${encodeURIComponent(category.id)}`, { scroll: false });
  };

  const save = useMutation({
    mutationFn: (values: Values) =>
      editingId
        ? adminApi.updateCategory(editingId, toInput(values))
        : adminApi.createCategory(toInput(values)),
    onSuccess: async () => {
      form.reset(empty);
      await invalidate();
      toast.success(editingId ? t("saved") : t("created"));
      router.replace(pathname, { scroll: false });
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const remove = useMutation({
    mutationFn: (id: string) => adminApi.removeCategory(id),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("removed"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const invalid = Boolean(
    editingId && !query.isLoading && items.length > 0 && !items.some((item) => item.id === editingId),
  );

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t("count", { count: items.length })}</p>
        <Button type="button" variant="cta" onClick={openCreate} data-testid="category-add">
          {t("add")}
        </Button>
      </div>

      <div className="grid gap-3">
        {query.isLoading ? <Skeleton className="h-20 w-full" /> : null}
        {query.isError ? <p className="text-sm text-muted-foreground">{t("loadError")}</p> : null}
        {!query.isLoading && items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : null}
        {items.map((category) => (
          <Card key={category.id} className="rounded-2xl">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <div className="grid min-w-0 gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{category.name}</span>
                  {category.nameBn ? (
                    <span className="text-muted-foreground">{category.nameBn}</span>
                  ) : null}
                  <Badge variant={category.isActive ? "default" : "outline"}>
                    {category.isActive ? t("active") : t("inactive")}
                  </Badge>
                  <Badge variant="secondary">{t(`kinds.${category.productKind}`)}</Badge>
                </div>
                <span className="text-xs text-muted-foreground">
                  /{category.slug} · {t("productsCount", { count: category._count.products })} ·{" "}
                  {t("childrenCount", { count: category._count.children })}
                </span>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openEdit(category)}
                  data-testid="category-edit"
                >
                  {t("edit")}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={remove.isPending}
                  onClick={() => {
                    if (window.confirm(t("removeConfirm"))) remove.mutate(category.id);
                  }}
                >
                  {t("remove")}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) closeDialog();
        }}
      >
        <DialogContent
          className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl max-sm:h-dvh max-sm:max-h-none max-sm:w-screen max-sm:max-w-none max-sm:rounded-none"
          data-testid="category-dialog"
        >
          <DialogHeader>
            <DialogTitle>{editingId ? t("editTitle") : t("add")}</DialogTitle>
            <DialogDescription>{t("dialogHint")}</DialogDescription>
          </DialogHeader>
          {invalid ? (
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
                  {PRODUCT_KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {t(`kinds.${kind}`)}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-muted-foreground">{t("productKindHint")}</p>
              </div>
              <div className="grid gap-1.5 sm:col-span-2">
                <Label>{t("image")}</Label>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative size-20 shrink-0 overflow-hidden rounded-2xl border border-border/60 bg-muted/40 ring-1 ring-border/40">
                    {imageUrl ? (
                      <Image src={imageUrl} alt="" fill sizes="80px" className="object-cover" />
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={uploading} asChild>
                      <label className="cursor-pointer">
                        <ImagePlus aria-hidden />
                        {uploading ? t("uploading") : imageUrl ? t("replaceImage") : t("uploadImage")}
                        <input
                          type="file"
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
                          form.setValue("imageUrl", "", { shouldValidate: true, shouldDirty: true })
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
                  <p className="text-sm text-destructive">{form.formState.errors.imageUrl.message}</p>
                ) : null}
              </div>
              <FormField label={t("sortOrder")} inputMode="numeric" {...form.register("sortOrder")} />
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
                <Button type="button" variant="ghost" onClick={closeDialog}>
                  {tCommon("cancel")}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
