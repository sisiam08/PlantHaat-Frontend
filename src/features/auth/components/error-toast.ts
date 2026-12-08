import { toast } from "sonner";

import { clientEnv } from "@/env/client";
import { ApiError } from "@/lib/api/common";

type ErrorTranslator = {
  (key: string, values?: Record<string, string | number>): string;
  has: (key: string) => boolean;
};

/**
 * Every backend error code must map to an actionable, localized message. When
 * the server returns an unknown code we show a generic server-error message
 * with the support email and request id so support can trace the failure
 * without exposing internal details.
 */
const SUPPORT_EMAIL = clientEnv.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || "support@planthaat.app";

export function apiErrorMessage(error: unknown, tErrors: ErrorTranslator): string {
  const code = error instanceof ApiError ? error.code : "UNKNOWN";
  if (tErrors.has(code)) {
    return tErrors(code);
  }
  const ref = error instanceof ApiError && error.requestId ? error.requestId : null;
  return ref
    ? tErrors("unexpected", { email: SUPPORT_EMAIL, ref })
    : tErrors("unexpectedNoRef", { email: SUPPORT_EMAIL });
}

export function toastApiError(error: unknown, tErrors: ErrorTranslator): void {
  toast.error(apiErrorMessage(error, tErrors));
}

export type { ErrorTranslator };
