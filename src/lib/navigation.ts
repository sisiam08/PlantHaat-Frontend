/** Allows only relative, same-origin paths (no scheme, no protocol-relative). */
export function sanitizeReturnTo(value: string | null | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return undefined;
  }
  if (value.includes("://")) {
    return undefined;
  }
  return value;
}


/** Panel roles may only return into their own panel after auth. */
export function roleAwareReturnTo(
  role: "CUSTOMER" | "SELLER" | "ADMIN" | undefined,
  returnTo: string | undefined,
): string {
  const home =
    role === "ADMIN" ? "/admin" : role === "SELLER" ? "/seller/dashboard" : "/";
  if (!returnTo) return home;
  if (role === "ADMIN") {
    return returnTo === "/admin" || returnTo.startsWith("/admin/") || returnTo.startsWith("/admin?")
      ? returnTo
      : home;
  }
  if (role === "SELLER") {
    return returnTo === "/seller" ||
      returnTo.startsWith("/seller/") ||
      returnTo.startsWith("/seller?")
      ? returnTo
      : home;
  }
  return returnTo;
}

