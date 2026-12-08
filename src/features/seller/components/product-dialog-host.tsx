"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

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
import {
  closeProductDialog,
  getProductDialogServerState,
  getProductDialogState,
  parseProductDialogUrl,
  productDialogUrl,
  subscribeProductDialog,
  syncProductDialogFromUrl,
} from "./product-dialog-store";

/**
 * The product dialog lives outside the seller list. Only this host re-renders
 * when the URL/state opens or closes, so the list rows are not thrown away.
 */
export function ProductDialogHost() {
  const t = useTranslations("seller.products");
  const tErrors = useTranslations("errors");
  const state = useSyncExternalStore(
    subscribeProductDialog,
    getProductDialogState,
    getProductDialogServerState,
  );
  const [readyId, setReadyId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const dirtyRef = useRef(false);
  const draftUrlsRef = useRef<string[]>([]);
  const productOpen = Boolean(state.productId);
  const editingProductId =
    state.productId && state.productId !== "new" ? state.productId : null;

  const handleDirtyChange = useCallback((next: boolean) => {
    dirtyRef.current = next;
    setDirty(next);
  }, []);

  const handleDraftUrlsChange = useCallback((urls: string[]) => {
    draftUrlsRef.current = urls;
  }, []);

  // Deep links and reloads: read the URL once after hydration.
  useEffect(() => {
    syncProductDialogFromUrl();
  }, []);

  useEffect(() => {
    if (!productOpen || !state.productId) return;
    const id = state.productId;
    const raf = window.requestAnimationFrame(() => setReadyId(id));
    return () => window.cancelAnimationFrame(raf);
  }, [productOpen, state.productId]);

  const contentReady = productOpen && readyId === state.productId;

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

  const finishClose = useCallback(() => {
    draftUrlsRef.current = [];
    closeProductDialog();
    setReadyId(null);
    setDirty(false);
    dirtyRef.current = false;
    setDiscardOpen(false);
  }, []);

  const requestClose = useCallback(() => {
    if (dirtyRef.current) {
      setDiscardOpen(true);
      return;
    }
    void discardDrafts();
    finishClose();
  }, [discardDrafts, finishClose]);

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const urlProduct = parseProductDialogUrl();
      if (dirtyRef.current && state.productId && !urlProduct) {
        // Capture the history change before the App Router reacts to it: a
        // dirty Back must keep the dialog mounted until the seller decides.
        event.preventDefault();
        event.stopImmediatePropagation();
        window.history.pushState(
          { ...window.history.state, phProduct: state.productId },
          "",
          productDialogUrl(state.productId),
        );
        setDiscardOpen(true);
        return;
      }
      syncProductDialogFromUrl();
    };
    window.addEventListener("popstate", onPopState, true);
    return () => window.removeEventListener("popstate", onPopState, true);
  }, [state.productId]);

  return (
    <>
      <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("unsavedTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("unsavedBody")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("keepEditing")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                void discardDrafts();
                finishClose();
              }}
            >
              {t("discard")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={productOpen} onOpenChange={(next) => !next && requestClose()}>
        <DialogContent
          className="flex max-h-[92dvh] flex-col overflow-hidden data-open:animate-none data-closed:animate-none sm:max-w-4xl max-sm:h-dvh max-sm:max-h-none max-sm:w-screen max-sm:max-w-none max-sm:rounded-none"
          data-testid="product-dialog"
          data-dirty={dirty ? "true" : "false"}
          onOpenAutoFocus={(event) => {
            // Painting the shell is the perceived open; move focus on the next
            // frame so the focus trap does not sit on the critical path.
            event.preventDefault();
            window.requestAnimationFrame(() => {
              document
                .querySelector<HTMLElement>(
                  '[data-testid="product-dialog"] [data-slot="dialog-close"]',
                )
                ?.focus();
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>{editingProductId ? t("editTitle") : t("newTitle")}</DialogTitle>
            <DialogDescription>{t("dialogHint")}</DialogDescription>
          </DialogHeader>
          <DialogBody scrollable={false} className="flex min-h-0 flex-col">
            {productOpen ? (
              <div
                key={state.productId ?? "closed"}
                className="flex min-h-0 flex-1 flex-col px-1 pb-1"
              >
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
    </>
  );
}

