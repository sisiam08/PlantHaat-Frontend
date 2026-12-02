import { toast } from "sonner";

import { ApiError } from "@/lib/api/common";

type ErrorTranslator = {
  (key: string, values?: Record<string, string | number>): string;
  has: (key: string) => boolean;
};

/**
 * Every backend error code must map to an actionable, localized message. When
 * the server returns an unknown code we keep its safe message and request id
 * so support can trace the failure instead of showing a vague "something went
 * wrong" for a real problem.
 */
export function apiErrorMessage(error: unknown, tErrors: ErrorTranslator): string {
  const code = error instanceof ApiError ? error.code : "UNKNOWN";
  if (tErrors.has(code)) {
    return tErrors(code);
  }
  const reason =
    error instanceof ApiError && error.message && error.message !== error.code
      ? error.message
      : tErrors("unexpectedReason");
  const ref = error instanceof ApiError && error.requestId ? error.requestId : null;
  return ref
    ? tErrors("unexpected", { reason, ref })
    : tErrors("unexpectedNoRef", { reason });
}

export function toastApiError(error: unknown, tErrors: ErrorTranslator): void {
  toast.error(apiErrorMessage(error, tErrors));
}

export type { ErrorTranslator };
