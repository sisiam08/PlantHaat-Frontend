const FAILURE_KEY = "ph:verification-send-failed";

/** Remember that the provider rejected the verification mail for this tab/session. */
export function markVerificationSendFailed(failed: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (failed) {
      window.sessionStorage.setItem(FAILURE_KEY, "1");
    } else {
      window.sessionStorage.removeItem(FAILURE_KEY);
    }
  } catch {
    // Storage can be unavailable in private modes; the generic hint still shows.
  }
}

export function hadVerificationSendFailure(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(FAILURE_KEY) === "1";
  } catch {
    return false;
  }
}
