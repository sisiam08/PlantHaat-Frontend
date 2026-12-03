"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { toastApiError } from "@/features/auth/components/error-toast";
import { queryKeys } from "@/lib/api/query-keys";
import { adminApi } from "../api";
import { suggestKind } from "../suggest-kind";
import type { ProductKind } from "../types";
import { openCategoryDialog } from "./category-dialog-store";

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
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<Record<string, ProductKind>>({});

  const query = useQuery({
    queryKey: queryKeys.admin.categories,
    queryFn: adminApi.listCategories,
    retry: false,
  });

  const items = query.data ?? [];
  const unsetKinds = items.filter((item) => item.productKind === null);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.admin.categories });

  const remove = useMutation({
    mutationFn: (id: string) => adminApi.removeCategory(id),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("removed"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const openSuggest = () => {
    setSuggestions(
      Object.fromEntries(
        unsetKinds.map((category) => [category.id, suggestKind(category.name, category.nameBn)]),
      ),
    );
    setSuggestOpen(true);
  };

  const applySuggestions = useMutation({
    mutationFn: async () => {
      await Promise.all(
        Object.entries(suggestions).map(([id, productKind]) =>
          adminApi.updateCategory(id, { productKind }),
        ),
      );
    },
    onSuccess: async () => {
      await invalidate();
      setSuggestOpen(false);
      toast.success(t("kindsApplied"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t("count", { count: items.length })}</p>
        <Button
          type="button"
          variant="cta"
          onClick={() => openCategoryDialog("new")}
          data-testid="category-add"
        >
          {t("add")}
        </Button>
      </div>

      {unsetKinds.length > 0 ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary px-4 py-3 text-sm"
        >
          <p>{t("kindWarning", { count: unsetKinds.length })}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={openSuggest}
            data-testid="category-suggest-kinds"
          >
            <Sparkles aria-hidden />
            {t("suggestKinds")}
          </Button>
        </div>
      ) : null}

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
                  {category.productKind ? (
                    <Badge variant="secondary">{t(`kinds.${category.productKind}`)}</Badge>
                  ) : (
                    <Badge variant="outline" className="border-dashed">
                      {t("noKind")}
                    </Badge>
                  )}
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
                  onClick={() => openCategoryDialog(category.id)}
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

      <Dialog open={suggestOpen} onOpenChange={setSuggestOpen}>
        <DialogContent
          className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl"
          data-testid="suggest-kinds-dialog"
        >
          <DialogHeader>
            <DialogTitle>{t("suggestKindsTitle")}</DialogTitle>
            <DialogDescription>{t("suggestKindsHint")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            {unsetKinds.map((category) => (
              <div
                key={category.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-sm"
              >
                <div className="grid gap-0.5">
                  <span className="font-medium">{category.name}</span>
                  {category.nameBn ? (
                    <span className="text-xs text-muted-foreground">{category.nameBn}</span>
                  ) : null}
                </div>
                <select
                  aria-label={`${category.name} — ${t("productKind")}`}
                  className="h-10 rounded-full border border-input bg-background px-3 text-sm"
                  value={suggestions[category.id] ?? "GENERIC"}
                  onChange={(event) =>
                    setSuggestions((current) => ({
                      ...current,
                      [category.id]: event.target.value as ProductKind,
                    }))
                  }
                >
                  {PRODUCT_KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {t(`kinds.${kind}`)}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-border bg-background/95 px-4 py-3 backdrop-blur">
            <Button
              type="button"
              variant="cta"
              disabled={applySuggestions.isPending || unsetKinds.length === 0}
              onClick={() => applySuggestions.mutate()}
            >
              {t("applyKinds")}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setSuggestOpen(false)}>
              {tCommon("cancel")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
}

