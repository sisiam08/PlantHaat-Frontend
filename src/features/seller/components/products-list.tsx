"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { flushSync } from "react-dom";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";

import { EmptyState } from "@/components/feedback/empty-state";
import { QueryError } from "@/components/feedback/query-error";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { toastApiError } from "@/features/auth/components/error-toast";
import { uploadsApi } from "@/features/uploads/api";
import { ProductEditor, ProductForm } from "./product-form";
import { queryKeys } from "@/lib/api/query-keys";
import { formatPriceRange } from "@/lib/format/money";
import { resolveImageSrc } from "@/lib/images/cloudinary-loader";
import { sellerApi } from "../api";
import { productStatusVariant } from "../status";
import type { ProductStatus, SellerProductListItem } from "../types";

const PAGE_SIZE = 20;

const FILTERS: ("ALL" | ProductStatus)[] = [
  "ALL",
  "ACTIVE",
  "DRAFT",
  "PENDING_REVIEW",
  "INACTIVE",
  "REJECTED",
];

export function ProductsList({
  initialStatus,
  initialPage,
  initialData,
}: {
  initialStatus: string;
  initialPage: number;
  initialData?: SellerProductListItem[];
}) {
  const t = useTranslations("seller.products");
  const tStatus = useTranslations("seller.productStatus");
  const tErrors = useTranslations("errors");
  const tCommon = useTranslations("common");
  const [removeTarget, setRemoveTarget] = useState<string | null>(null);
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const productParam = searchParams.get("product");
  const [localOpen, setLocalOpen] = useState(false);
  const [localProduct, setLocalProduct] = useState<string | null>(null);
  const [contentReady, setContentReady] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [statusTarget, setStatusTarget] = useState<{
    id: string;
    status: "ACTIVE" | "INACTIVE";
  } | null>(null);
  const dirtyRef = useRef(false);
  const draftUrlsRef = useRef<string[]>([]);
  const currentProduct = productParam ?? localProduct;
  const editingProductId = currentProduct && currentProduct !== "new" ? currentProduct : null;
  const productOpen = Boolean(currentProduct) || localOpen;

  const handleDirtyChange = useCallback((next: boolean) => {
    dirtyRef.current = next;
    setDirty(next);
  }, []);

  const handleDraftUrlsChange = useCallback((urls: string[]) => {
    draftUrlsRef.current = urls;
  }, []);

  useEffect(() => {
    if (!productParam) {
      // URL back/close is external state; syncing it is intentional here.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLocalOpen(false);
      setLocalProduct(null);
    }
  }, [productParam]);

  useEffect(() => {
    if (!productOpen) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setContentReady(false);
      return;
    }
    const raf = window.requestAnimationFrame(() => setContentReady(true));
    return () => window.cancelAnimationFrame(raf);
  }, [productOpen]);

  const activeStatus = FILTERS.includes(initialStatus as "ALL" | ProductStatus)
    ? (initialStatus as "ALL" | ProductStatus)
    : "ALL";
  const page = Math.max(1, initialPage);

  const products = useQuery({
    queryKey: queryKeys.seller.products(),
    queryFn: sellerApi.listProducts,
    initialData: initialData ? { data: initialData, meta: undefined } : undefined,
    retry: false,
  });

  const go = (status: string, nextPage: number) => {
    const params = new URLSearchParams();
    if (status && status !== "ALL") params.set("status", status);
    if (nextPage > 1) params.set("page", String(nextPage));
    const qs = params.toString();
    router.replace(qs ? `/seller/products?${qs}` : "/seller/products");
  };

  const cleanListUrl = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("product");
    const qs = params.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }, [pathname, searchParams]);

  const openProduct = (value: "new" | string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("product", value);
    // Paint the shell before the router transition so the click feels instant.
    flushSync(() => {
      setLocalOpen(true);
      setLocalProduct(value);
      setDirty(false);
      dirtyRef.current = false;
    });
    window.requestAnimationFrame(() =>
      router.push(`${pathname}?${params.toString()}`, { scroll: false }),
    );
  };

  const finishClose = useCallback(() => {
    draftUrlsRef.current = [];
    flushSync(() => {
      setLocalOpen(false);
      setLocalProduct(null);
      setDirty(false);
      dirtyRef.current = false;
      setDiscardOpen(false);
    });
    window.requestAnimationFrame(() => router.replace(cleanListUrl(), { scroll: false }));
  }, [cleanListUrl, router]);

  const discardDrafts = useCallback(async () => {
    const urls = draftUrlsRef.current;
    if (urls.length === 0) return;
    try {
      await uploadsApi.discardDrafts(urls);
      draftUrlsRef.current = [];
    } catch (error) {
      toastApiError(error, tErrors);
      toast.error(t("draftDiscardFailed"));
    }
  }, [t, tErrors]);

  const requestClose = useCallback(() => {
    if (dirtyRef.current) {
      setDiscardOpen(true);
      return;
    }
    void discardDrafts();
    finishClose();
  }, [discardDrafts, finishClose]);

  const discardAndClose = () => {
    void discardDrafts();
    finishClose();
  };

  useEffect(() => {
    const onPopState = () => {
      if (!productOpen || !dirtyRef.current) return;
      const params = new URLSearchParams(window.location.search);
      if (!params.get("product")) {
        params.set("product", currentProduct ?? "new");
        window.history.pushState(
          null,
          "",
          `${window.location.pathname}?${params.toString()}`,
        );
        setDiscardOpen(true);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [currentProduct, productOpen]);

  const prefetchProduct = (id: string) => {
    void queryClient.prefetchQuery({
      queryKey: queryKeys.seller.product(id),
      queryFn: () => sellerApi.getProduct(id),
    });
  };

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "ACTIVE" | "INACTIVE" }) =>
      sellerApi.setProductStatus(id, status),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.seller.products() });
      toast.success(t("statusUpdated"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const remove = useMutation({
    mutationFn: (id: string) => sellerApi.removeProduct(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.seller.products() });
      toast.success(t("removed"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const all = products.data?.data ?? [];
  const filtered =
    activeStatus === "ALL" ? all : all.filter((product) => product.status === activeStatus);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const items = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1">
          {FILTERS.map((filter) => (
            <Button
              key={filter}
              type="button"
              size="sm"
              variant={activeStatus === filter ? "secondary" : "ghost"}
              onClick={() => go(filter, 1)}
            >
              {filter === "ALL" ? t("all") : tStatus(filter)}
            </Button>
          ))}
        </div>
        <Button type="button" variant="cta" size="sm" onClick={() => openProduct("new")}>
          {t("add")}
        </Button>
      </div>

      {products.isLoading ? (
        <div className="grid gap-3">
          <Skeleton className="h-20 w-full rounded-2xl" />
          <Skeleton className="h-20 w-full rounded-2xl" />
        </div>
      ) : null}

      {products.isError ? (
        <QueryError message={t("loadError")} onRetry={() => void products.refetch()} />
      ) : null}

      {!products.isLoading && !products.isError && filtered.length === 0 ? (
        <EmptyState
          title={t("empty")}
          action={
            <Button type="button" variant="cta" onClick={() => openProduct("new")}>
              {t("add")}
            </Button>
          }
        />
      ) : null}

      <div className="grid gap-3">
        {items.map((product) => {
          const thumb =
            product.images.find((image) => image.isPrimary)?.url ?? product.images[0]?.url ?? null;
          const canActivate = product.status !== "ACTIVE";
          return (
            <Card key={product.id} className="rounded-2xl">
              <CardContent className="flex flex-wrap items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveImageSrc(thumb)}
                  alt=""
                  className="h-14 w-14 shrink-0 rounded-xl object-cover"
                />
                <div className="grid min-w-0 flex-1 gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openProduct(product.id)}
                      onPointerEnter={() => prefetchProduct(product.id)}
                      onFocus={() => prefetchProduct(product.id)}
                      className="truncate font-medium text-start hover:underline"
                    >
                      {locale === "bn" && product.nameBn ? product.nameBn : product.name}
                    </button>
                    <Badge variant={productStatusVariant(product.status)}>
                      {tStatus(product.status)}
                    </Badge>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {formatPriceRange(product.minPrice, product.maxPrice, locale)} ·{" "}
                    {product.variants.length} {t("variantsCount")} · {product.soldCount}{" "}
                    {t("sold")}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openProduct(product.id)}
                    onPointerEnter={() => prefetchProduct(product.id)}
                    onFocus={() => prefetchProduct(product.id)}
                  >
                    {t("edit")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={setStatus.isPending}
                    onClick={() =>
                      setStatusTarget({
                        id: product.id,
                        status: canActivate ? "ACTIVE" : "INACTIVE",
                      })
                    }
                  >
                    {canActivate ? t("activate") : t("deactivate")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={remove.isPending}
                    onClick={() => setRemoveTarget(product.id)}
                  >
                    {t("remove")}
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <AlertDialog
        open={removeTarget !== null}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("removeConfirm")}</AlertDialogTitle>
            <AlertDialogDescription>{t("removeConfirmBody")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tCommon("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (removeTarget) remove.mutate(removeTarget);
                setRemoveTarget(null);
              }}
            >
              {t("remove")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={statusTarget !== null} onOpenChange={(open) => !open && setStatusTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {statusTarget?.status === "ACTIVE"
                ? t("activateConfirmTitle")
                : t("deactivateConfirmTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {statusTarget?.status === "ACTIVE"
                ? t("activateConfirmBody")
                : t("deactivateConfirmBody")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tCommon("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (statusTarget) {
                  setStatus.mutate(statusTarget);
                }
                setStatusTarget(null);
              }}
            >
              {statusTarget?.status === "ACTIVE"
                ? t("confirmActivate")
                : t("confirmDeactivate")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("unsavedTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("unsavedBody")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("keepEditing")}</AlertDialogCancel>
            <AlertDialogAction onClick={discardAndClose}>{t("discard")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={productOpen} onOpenChange={(next) => !next && requestClose()}>
        <DialogContent
          className="flex max-h-[92dvh] flex-col overflow-hidden sm:max-w-4xl max-sm:h-dvh max-sm:max-h-none max-sm:w-screen max-sm:max-w-none max-sm:rounded-none"
          data-testid="product-dialog"
          data-dirty={dirty ? "true" : "false"}
        >
          <DialogHeader>
            <DialogTitle>{editingProductId ? t("editTitle") : t("newTitle")}</DialogTitle>
            <DialogDescription>{t("dialogHint")}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {productOpen ? (
              <div key={currentProduct ?? "closed"} className="px-1 pb-1">
                {contentReady ? (
                  editingProductId ? (
                    <ProductEditor
                      id={editingProductId}
                      onSaved={finishClose}
                      onCancel={requestClose}
                      onDirtyChange={handleDirtyChange}
                      onDraftUrlsChange={handleDraftUrlsChange}
                    />
                  ) : (
                    <ProductForm
                      onSaved={finishClose}
                      onCancel={requestClose}
                      onDirtyChange={handleDirtyChange}
                      onDraftUrlsChange={handleDraftUrlsChange}
                    />
                  )
                ) : (
                  <Skeleton className="h-64 w-full rounded-2xl" />
                )}
              </div>
            ) : null}
          </DialogBody>
        </DialogContent>
      </Dialog>

      {totalPages > 1 ? (
        <div className="flex items-center justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={safePage <= 1}
            onClick={() => go(activeStatus, safePage - 1)}
          >
            {t("prev")}
          </Button>
          <span className="text-sm text-muted-foreground">
            {t("pageOf", { page: safePage, total: totalPages })}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={safePage >= totalPages}
            onClick={() => go(activeStatus, safePage + 1)}
          >
            {t("next")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
