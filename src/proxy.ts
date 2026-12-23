import { NextResponse, type NextRequest } from "next/server";
import type { ResponseCookie } from "next/dist/compiled/@edge-runtime/cookies";

import { serverEnv } from "@/env/server";
import { isCheckoutPath, isPanelPath } from "@/lib/auth/paths";
import { roleAwareReturnTo, sanitizeReturnTo } from "@/lib/navigation";
import {
  ACCESS_COOKIE,
  AUTH_COOKIE_NAMES,
  LEGACY_ACCESS_COOKIE,
  LEGACY_REFRESH_COOKIE,
  LEGACY_REFRESH_PATH,
  REFRESH_COOKIE,
  SESSION_EXPIRED_COOKIE,
} from "@/server/cookie-names";
import { accessTokenExpiresAt, decodeAccessToken } from "@/server/jwt";
import { RefreshError, refreshSession } from "@/server/refresh";
import { BRANDING_ASSETS } from "@/lib/branding";

const REFRESH_SKEW_MS = 30_000;
const DEFAULT_ACCESS_MAX_AGE = 15 * 60;
/** Explicit opt-out used by dashboard links to browse the public homepage. */
const ROOT_STAY_PARAM = "stay";

type AccountLookup =
  | { kind: "ok"; role?: string; sellerStatus?: string | null }
  | { kind: "unauthenticated" }
  | { kind: "transient" };

async function fetchAccount(accessToken: string): Promise<AccountLookup> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), serverEnv.BACKEND_TIMEOUT_MS);
  try {
    const response = await fetch(`${serverEnv.API_INTERNAL_URL}/api/v1/auth/me`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
        ...(serverEnv.BFF_SHARED_SECRET ? { "X-BFF-Key": serverEnv.BFF_SHARED_SECRET } : {}),
      },
      cache: "no-store",
      signal: controller.signal,
    });
    if (response.status === 401 || response.status === 403) {
      return { kind: "unauthenticated" };
    }
    if (!response.ok) {
      return { kind: "transient" };
    }
    const body = (await response.json()) as {
      data?: { role?: string; sellerStatus?: string | null };
    };
    const account = body.data;
    if (!account || typeof account.role !== "string") {
      return { kind: "transient" };
    }
    return { kind: "ok", role: account.role, sellerStatus: account.sellerStatus ?? null };
  } catch {
    return { kind: "transient" };
  } finally {
    clearTimeout(timeout);
  }
}

function readCookie(request: NextRequest, name: string, legacy: string): string | undefined {
  return request.cookies.get(name)?.value ?? request.cookies.get(legacy)?.value;
}

function clearLegacyCookies(response: NextResponse): void {
  response.cookies.set(LEGACY_ACCESS_COOKIE, "", { ...cookieOptions(), maxAge: 0 });
  response.cookies.set(LEGACY_REFRESH_COOKIE, "", { ...cookieOptions(), maxAge: 0 });
  response.cookies.set(LEGACY_REFRESH_COOKIE, "", {
    ...cookieOptions(),
    path: LEGACY_REFRESH_PATH,
    maxAge: 0,
  });
}

function clearSessionCookies(response: NextResponse): void {
  response.cookies.set(ACCESS_COOKIE, "", { ...cookieOptions(), maxAge: 0 });
  response.cookies.set(REFRESH_COOKIE, "", { ...cookieOptions(), maxAge: 0 });
  clearLegacyCookies(response);
}

function cookieOptions(): Partial<ResponseCookie> {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  };
}

function isPrefetch(request: NextRequest): boolean {
  return (
    request.headers.get("next-router-prefetch") !== null ||
    request.headers.get("purpose") === "prefetch"
  );
}

function cookieHeaderWith(
  request: NextRequest,
  values: { access?: string; refresh?: string },
): string {
  const parts = request.cookies
    .getAll()
    .filter(
      (cookie) => !AUTH_COOKIE_NAMES.includes(cookie.name as (typeof AUTH_COOKIE_NAMES)[number]),
    )
    .map((cookie) => `${cookie.name}=${cookie.value}`);
  if (values.access) {
    parts.push(`${ACCESS_COOKIE}=${values.access}`);
  }
  if (values.refresh) {
    parts.push(`${REFRESH_COOKIE}=${values.refresh}`);
  }
  return parts.join("; ");
}

function loginRedirect(
  request: NextRequest,
  reason: "session-expired" | "auth-required",
): NextResponse {
  const url = new URL("/login", request.url);
  url.searchParams.set("returnTo", request.nextUrl.pathname + request.nextUrl.search);
  url.searchParams.set("reason", reason);
  const response = NextResponse.redirect(url);
  clearSessionCookies(response);
  return response;
}

function roleHome(role: string | undefined): string {
  if (role === "ADMIN") {
    return "/admin";
  }
  if (role === "SELLER") {
    return "/seller/dashboard";
  }
  return "/";
}

/**
 * A dead refresh session on a protected page must not bounce to /login. Keep
 * the URL and render the minimal dialog page; after an inline login the same
 * URL renders the real page. Cookies are cleared so the dialog's login writes a
 * clean session.
 */
function markExpiredCookie(response: NextResponse): void {
  response.cookies.set(SESSION_EXPIRED_COOKIE, "1", {
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

function sessionExpiredResponse(request: NextRequest): NextResponse {
  const response = NextResponse.rewrite(new URL("/session-expired", request.url));
  clearSessionCookies(response);
  markExpiredCookie(response);
  return response;
}

function keepsDialog(pathname: string): boolean {
  // The rewrite target itself must never be redirected to /login again.
  return pathname === "/session-expired" || isPanelPath(pathname) || isCheckoutPath(pathname);
}

function sessionEndResponse(request: NextRequest): NextResponse {
  return keepsDialog(request.nextUrl.pathname)
    ? sessionExpiredResponse(request)
    : loginRedirect(request, "session-expired");
}

function isAuthEntry(pathname: string): boolean {
  // /register/seller is a legacy URL that redirects to the public application.
  if (pathname === "/register/seller") {
    return false;
  }
  return (
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    pathname === "/register" ||
    pathname.startsWith("/register/")
  );
}

/** Guest-accessible onboarding: invalid cookies must not trap the visitor at /login. */
function isPublicOnboarding(pathname: string): boolean {
  return (
    pathname === "/seller/apply" ||
    pathname.startsWith("/seller/apply/") ||
    pathname === "/register/seller"
  );
}

function safeAuthReturnTo(request: NextRequest): string | undefined {
  const value =
    request.nextUrl.searchParams.get("next") ??
    request.nextUrl.searchParams.get("returnTo") ??
    request.nextUrl.searchParams.get("callbackUrl");
  const destination = sanitizeReturnTo(value);
  if (!destination) {
    return undefined;
  }
  if (
    destination === "/login" ||
    destination.startsWith("/login?") ||
    destination === "/register" ||
    destination.startsWith("/register?") ||
    destination.startsWith("/auth/")
  ) {
    return undefined;
  }
  return destination;
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  // The dashboard kit preview is a dev/test tool. Block it before any rendering
  // in production so a prerendered/PPR shell can never answer 200 for /dev.
  if (process.env.NODE_ENV === "production" && request.nextUrl.pathname.startsWith("/dev")) {
    return new NextResponse("Not Found", { status: 404 });
  }

  // Keep the owner-provided Apple touch icon at its supplied path without
  // duplicating or renaming it into the app directory. The favicon is served
  // by Next from the owner's src/app/favicon.ico file convention.
  if (request.nextUrl.pathname === "/apple-touch-icon.png") {
    return NextResponse.redirect(new URL(BRANDING_ASSETS.appleTouch, request.url));
  }

  if (isPrefetch(request)) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  const isRoot = pathname === "/";
  const authEntry = isAuthEntry(pathname);
  const publicOnboarding = isPublicOnboarding(pathname);
  let accessToken = readCookie(request, ACCESS_COOKIE, LEGACY_ACCESS_COOKIE);
  let refreshToken = readCookie(request, REFRESH_COOKIE, LEGACY_REFRESH_COOKIE);

  const expiresAt = accessTokenExpiresAt(accessToken);
  const needsRefresh =
    !accessToken || expiresAt === undefined || expiresAt - Date.now() <= REFRESH_SKEW_MS;

  let rotated = false;
  let refreshAccessMaxAge: number | undefined;
  let refreshMaxAge: number | undefined;
  let failedTransiently = false;
  let publicSessionInvalid = false;
  if (needsRefresh && refreshToken) {
    try {
      const tokens = await refreshSession(refreshToken);
      accessToken = tokens.accessToken;
      refreshAccessMaxAge = tokens.accessMaxAgeSeconds;
      refreshMaxAge = tokens.refreshMaxAgeSeconds;
      // Grace-window replies return the committed successor; if absent, keep
      // the cookie the winner already installed in the browser.
      if (tokens.refreshToken) {
        refreshToken = tokens.refreshToken;
      }
      rotated = true;
    } catch (error) {
      if (error instanceof RefreshError && error.kind === "transient") {
        // A backend hiccup is not a logout. Let the page render; server-side
        // session loading retries and surfaces an honest error instead of the
        // login page.
        failedTransiently = true;
      } else if (publicOnboarding || isRoot) {
        // A dead session must not block the public application or homepage.
        // Drop the stale cookies and render as a guest.
        accessToken = undefined;
        refreshToken = undefined;
        rotated = false;
        publicSessionInvalid = true;
      } else if (authEntry) {
        // Invalid/revoked session: clear the dead cookies on a redirect so the
        // browser drops them before rendering the guest form (and never loop).
        const alreadyMarked = request.nextUrl.searchParams.get("reason") === "session-expired";
        const returnTo = safeAuthReturnTo(request);
        const target = new URL("/login", request.url);
        if (returnTo) {
          target.searchParams.set("returnTo", returnTo);
        }
        target.searchParams.set("reason", "session-expired");
        const response = alreadyMarked ? NextResponse.next() : NextResponse.redirect(target);
        clearSessionCookies(response);
        return response;
      } else {
        return sessionEndResponse(request);
      }
    }
  }

  const applyRotatedCookies = (response: NextResponse): NextResponse => {
    if (!rotated || !accessToken) return response;
    response.cookies.set(ACCESS_COOKIE, accessToken, {
      ...cookieOptions(),
      maxAge: refreshAccessMaxAge ?? DEFAULT_ACCESS_MAX_AGE,
    });
    if (refreshToken) {
      const refreshCookieMaxAge = refreshMaxAge ?? refreshAccessMaxAge;
      response.cookies.set(REFRESH_COOKIE, refreshToken, {
        ...cookieOptions(),
        ...(refreshCookieMaxAge !== undefined ? { maxAge: refreshCookieMaxAge } : {}),
      });
    }
    clearLegacyCookies(response);
    return response;
  };

  const passThrough = (): NextResponse => {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set(
      "cookie",
      cookieHeaderWith(request, { access: accessToken, refresh: refreshToken }),
    );
    requestHeaders.set("x-pathname", pathname + request.nextUrl.search);
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    // A live/renewed session clears the expired marker.
    response.cookies.set(SESSION_EXPIRED_COOKIE, "", { ...cookieOptions(), maxAge: 0 });
    if (failedTransiently) {
      response.headers.set("x-auth-refresh", "transient");
    }
    if (publicSessionInvalid) {
      clearSessionCookies(response);
    }
    return applyRotatedCookies(response);
  };

  if (isRoot) {
    if (!accessToken) {
      // Public homepage for guests and for visitors whose session just ended.
      return passThrough();
    }
    if (request.nextUrl.searchParams.get(ROOT_STAY_PARAM) === "1") {
      // Dashboard "Storefront" links opt out of the role redirect so admins
      // and approved sellers can still intentionally browse the homepage.
      return passThrough();
    }

    let account = await fetchAccount(accessToken);
    if (account.kind === "unauthenticated" && !rotated && refreshToken) {
      // The access claim may be valid but its session revoked, or the role may
      // have changed. Rotate once and re-check the database-backed account.
      try {
        const tokens = await refreshSession(refreshToken);
        accessToken = tokens.accessToken;
        refreshAccessMaxAge = tokens.accessMaxAgeSeconds;
        refreshMaxAge = tokens.refreshMaxAgeSeconds;
        if (tokens.refreshToken) {
          refreshToken = tokens.refreshToken;
        }
        rotated = true;
        account = await fetchAccount(accessToken);
      } catch (error) {
        if (error instanceof RefreshError && error.kind === "transient") {
          failedTransiently = true;
        } else {
          accessToken = undefined;
          refreshToken = undefined;
          rotated = false;
          publicSessionInvalid = true;
        }
        account = { kind: "transient" };
      }
    }

    if (account.kind === "ok") {
      if (account.role === "ADMIN") {
        return applyRotatedCookies(NextResponse.redirect(new URL("/admin", request.url)));
      }
      if (account.role === "SELLER" && account.sellerStatus === "APPROVED") {
        return applyRotatedCookies(
          NextResponse.redirect(new URL("/seller/dashboard", request.url)),
        );
      }
      return passThrough();
    }
    if (account.kind === "unauthenticated") {
      accessToken = undefined;
      refreshToken = undefined;
      rotated = false;
      publicSessionInvalid = true;
    }
    return passThrough();
  }

  if (authEntry) {
    if (accessToken && !failedTransiently) {
      const role = decodeAccessToken(accessToken)?.role;
      const response = NextResponse.redirect(
        new URL(roleAwareReturnTo(role, safeAuthReturnTo(request)), request.url),
      );
      return applyRotatedCookies(response);
    }
    return NextResponse.next();
  }

  if (!accessToken && !refreshToken) {
    if (publicOnboarding) {
      const response = NextResponse.next();
      if (publicSessionInvalid) {
        clearSessionCookies(response);
      }
      return response;
    }
    // A first-time guest is always a quiet login-required redirect. Only a
    // panel/checkout browser with the expired marker keeps the dialog; customer
    // protected pages go to the inline login notice instead.
    if (request.cookies.get(SESSION_EXPIRED_COOKIE)?.value === "1" && keepsDialog(pathname)) {
      return sessionExpiredResponse(request);
    }
    if (request.cookies.get(SESSION_EXPIRED_COOKIE)?.value === "1") {
      return loginRedirect(request, "session-expired");
    }
    return loginRedirect(request, "auth-required");
  }
  if (!accessToken && failedTransiently) {
    const pending = NextResponse.next();
    pending.headers.set("x-auth-refresh", "transient");
    return pending;
  }
  if (!accessToken && !rotated) {
    return sessionEndResponse(request);
  }

  const isSellerApply = pathname === "/seller/apply" || pathname.startsWith("/seller/apply/");
  const isSellerArea = pathname.startsWith("/seller") && !isSellerApply;
  let role = accessToken ? decodeAccessToken(accessToken)?.role : undefined;

  // The access-token role can lag a seller-role upgrade until the next refresh.
  // The backend refresh reloads the current role from the database, so rotate
  // once when entering the seller area with a non-seller claim. On a transient
  // refresh failure, let the server layout enforce the DB-backed role instead
  // of incorrectly redirecting a newly approved seller.
  if (
    isSellerArea &&
    role !== "SELLER" &&
    role !== "ADMIN" &&
    refreshToken &&
    !rotated &&
    !failedTransiently
  ) {
    try {
      const tokens = await refreshSession(refreshToken);
      accessToken = tokens.accessToken;
      refreshAccessMaxAge = tokens.accessMaxAgeSeconds;
      refreshMaxAge = tokens.refreshMaxAgeSeconds;
      if (tokens.refreshToken) {
        refreshToken = tokens.refreshToken;
      }
      rotated = true;
      role = decodeAccessToken(accessToken)?.role;
    } catch (error) {
      if (error instanceof RefreshError && error.kind === "transient") {
        failedTransiently = true;
      } else {
        return sessionEndResponse(request);
      }
    }
  }

  if (pathname.startsWith("/admin") && role !== "ADMIN") {
    return applyRotatedCookies(NextResponse.redirect(new URL(roleHome(role), request.url)));
  }
  // Customers may open the seller application while signed in; everything else
  // under /seller needs a seller (or admin) role. The backend remains the
  // source of truth for the role and seller approval.
  if (isSellerArea && !failedTransiently && role !== "SELLER" && role !== "ADMIN") {
    return applyRotatedCookies(NextResponse.redirect(new URL(roleHome(role), request.url)));
  }

  return passThrough();
}

export const config = {
  matcher: [
    "/",
    "/checkout/:path*",
    "/orders/:path*",
    "/account/:path*",
    "/wishlist/:path*",
    "/notifications/:path*",
    "/complaints/:path*",
    "/seller/:path*",
    "/admin/:path*",
    "/dev/:path*",
    "/login",
    "/register",
    "/register/seller",
    "/apple-touch-icon.png",
  ],
};
