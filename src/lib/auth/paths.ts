/**
 * Routes that need a signed-in user. Kept in one place so the client dialog and
 * the proxy agree on when a session end should be a dialog (dead session) rather
 * than a quiet logged-out state.
 */
const PROTECTED_PREFIXES = [
  "/checkout",
  "/orders",
  "/account",
  "/wishlist",
  "/notifications",
  "/complaints",
  "/seller",
  "/admin",
] as const;

export function isProtectedPath(path: string): boolean {
  const pathname = path.split(/[?#]/, 1)[0] || "/";
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function isPanelPath(path: string): boolean {
  const pathname = path.split(/[?#]/, 1)[0] || "/";
  return pathname === "/admin" || pathname.startsWith("/admin/") ||
    pathname === "/seller" || pathname.startsWith("/seller/");
}

export function isCheckoutPath(path: string): boolean {
  const pathname = path.split(/[?#]/, 1)[0] || "/";
  return pathname === "/checkout" || pathname.startsWith("/checkout/");
}

export function shouldPromptSessionEnd(path: string, role?: string | null): boolean {
  if (role === "ADMIN" || role === "SELLER") {
    return isPanelPath(path);
  }
  if (role) {
    return isCheckoutPath(path);
  }
  // The role is unknown when the dead cookies were just cleared; the path is
  // then the only reliable signal that this was an admin/seller panel.
  return isPanelPath(path) || isCheckoutPath(path);
}

