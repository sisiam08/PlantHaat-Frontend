"use client";

/** Shallow URL + external store for the admin category create/edit dialog. */
export interface CategoryDialogState {
  categoryId: string | null;
}

let state: CategoryDialogState = { categoryId: null };
let urlWriteSeq = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribeCategoryDialog(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getCategoryDialogState(): CategoryDialogState {
  return state;
}

export function getCategoryDialogServerState(): CategoryDialogState {
  return { categoryId: null };
}

export function categoryDialogUrl(categoryId: string | null): string {
  const params = new URLSearchParams(window.location.search);
  if (categoryId) params.set("category", categoryId);
  else params.delete("category");
  const qs = params.toString();
  return qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
}

export function parseCategoryDialogUrl(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("category");
}

export function openCategoryDialog(categoryId: "new" | string): void {
  state = { categoryId };
  emit();
  const seq = ++urlWriteSeq;
  window.setTimeout(() => {
    if (seq !== urlWriteSeq || state.categoryId !== categoryId) return;
    window.history.pushState({}, "", categoryDialogUrl(categoryId));
  }, 250);
}

export function closeCategoryDialog(): void {
  state = { categoryId: null };
  emit();
  const seq = ++urlWriteSeq;
  window.requestAnimationFrame(() => {
    if (seq !== urlWriteSeq) return;
    window.history.replaceState({}, "", categoryDialogUrl(null));
  });
}

export function syncCategoryDialogFromUrl(): void {
  const categoryId = parseCategoryDialogUrl();
  if (state.categoryId === categoryId) return;
  state = { categoryId };
  emit();
}
