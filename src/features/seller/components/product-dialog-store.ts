"use client";

/**
 * Tiny external store for the seller product dialog. It keeps the open state
 * out of the product list tree: opening/closing re-renders only the dialog host
 * and writes the URL with the App Router's supported shallow history API.
 */
export type ProductDialogState = { productId: string | null };

let state: ProductDialogState = { productId: null };
let urlWriteSeq = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribeProductDialog(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getProductDialogState(): ProductDialogState {
  return state;
}

export function getProductDialogServerState(): ProductDialogState {
  return { productId: null };
}

export function productDialogUrl(productId: string | null): string {
  const params = new URLSearchParams(window.location.search);
  if (productId) params.set("product", productId);
  else params.delete("product");
  const qs = params.toString();
  return qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
}

export function parseProductDialogUrl(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("product");
}

/** Sets local state first so the dialog reacts before the URL update. */
export function openProductDialog(productId: string): void {
  state = { productId };
  emit();
  // Let the dialog paint before the shallow URL write; this keeps the open
  // action off the Next router critical path.
  const seq = ++urlWriteSeq;
  window.setTimeout(() => {
    if (seq !== urlWriteSeq || state.productId !== productId) return;
    window.history.pushState(
      { ...window.history.state, phProduct: productId },
      "",
      productDialogUrl(productId),
    );
  }, 250);
}

export function closeProductDialog(): void {
  state = { productId: null };
  emit();
  const seq = ++urlWriteSeq;
  window.requestAnimationFrame(() => {
    if (seq !== urlWriteSeq) return;
    window.history.replaceState(
      { ...window.history.state, phProduct: null },
      "",
      productDialogUrl(null),
    );
  });
}

export function syncProductDialogFromUrl(): void {
  const productId = parseProductDialogUrl();
  if (state.productId === productId) return;
  state = { productId };
  emit();
}

