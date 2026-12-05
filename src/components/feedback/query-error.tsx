"use client";

import { AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/common";
import { apiErrorMessage } from "@/features/auth/components/error-toast";
import { cn } from "@/lib/utils";

/**
 * Shared inline query failure. Rendered instead of empty states so a network
 * or backend failure is never presented as "you have no data".
 */
export function QueryError({
  message,
  error,
  onRetry,
  retryLabel,
  className,
}: {
  message?: string;
  error?: unknown;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}) {
  const t = useTranslations("common");
  const tErrors = useTranslations("errors");
  const text = error !== undefined ? apiErrorMessage(error, tErrors) : (message ?? tErrors("generic"));
  const retryable =
    error === undefined
      ? true
      : !(error instanceof ApiError) ||
        error.status >= 500 ||
        error.status === 408 ||
        error.status === 429 ||
        error.code === "GATEWAY_UNREACHABLE" ||
        error.code === "GATEWAY_TIMEOUT";
  return (
    <div
      role="alert"
      className={cn(
        "grid place-items-center gap-3 rounded-2xl border border-border bg-card p-8 text-center",
        className,
      )}
    >
      <span className="grid size-11 place-items-center rounded-full bg-destructive/10 text-destructive">
        <AlertTriangle aria-hidden className="size-5" />
      </span>
      <p className="text-sm text-muted-foreground">{text}</p>
      {retryable && onRetry ? (
        <Button type="button" variant="outline" onClick={onRetry}>
          {retryLabel ?? t("retry")}
        </Button>
      ) : null}
    </div>
  );
}
