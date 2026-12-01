export const DEFINITIVE_REFRESH_FAILURES = [
  "INVALID_REFRESH_TOKEN",
  "SESSION_EXPIRED",
  "REFRESH_TOKEN_REUSED",
  "ACCOUNT_SUSPENDED",
] as const;

export type DefinitiveRefreshFailure = (typeof DEFINITIVE_REFRESH_FAILURES)[number];

/**
 * Only these backend answers prove the refresh session is gone. A 401/403
 * without one of these codes, or any 429/5xx/network answer, is transient.
 */
export function isDefinitiveRefreshFailure(
  status: number | undefined,
  code: string | undefined,
): code is DefinitiveRefreshFailure {
  return (
    (status === 401 || status === 403) &&
    typeof code === "string" &&
    (DEFINITIVE_REFRESH_FAILURES as readonly string[]).includes(code)
  );
}
