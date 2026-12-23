# Frontend API Integration

How the PlantHaat Next.js client communicates with the backend. The authoritative backend
contract, request schemas and server business rules live in the backend repository’s
`docs/api.md`; this document does not duplicate them.

## 1. Communication Paths

The browser never calls the backend API directly. There are three paths:

1. Server Components call the backend with `serverApi`.
2. Browser code calls the same-origin BFF at `/api/v1/*`; the route proxies to the backend.
3. The realtime socket connects directly to the backend namespace after obtaining a ticket
   through the BFF.

Local backend default: `API_INTERNAL_URL=http://127.0.0.1:5000`.

## 2. BFF Gateway

Route: `src/app/api/v1/[...path]/route.ts` exports `GET`, `POST`, `PUT`, `PATCH`, `DELETE`
and delegates to `src/server/gateway/handle-request.ts`.

Responsibilities:

- Reject path traversal and absolute URLs. The path normalizer is not an endpoint
  allow-list; backend authorization remains authoritative.
- Enforce an Origin/Referer allow-list for non-GET requests. Allowed origins are the public
  site origin plus `SITE_ORIGINS_EXTRA`.
- Answer anonymous `/auth/me` probes locally as `{ success: true, data: null }`.
- Forward query strings and selected headers: content type, accept, accept language,
  idempotency key, user agent, request ID and settings reauthentication.
- Add `Authorization: Bearer <access>` when an access cookie exists.
- Forward client IP through `x-forwarded-for`; add `X-BFF-Key` when configured.
- Send the backend refresh cookie as `ph_rt` on auth paths.
- Enforce the body limit: `GATEWAY_MAX_BODY_MB` (default 12 MB). JSON bodies are buffered;
  multipart uploads are streamed.
- Time out upstream work with `BACKEND_TIMEOUT_MS` (default 15 seconds).
- Translate backend `Set-Cookie` values into Next-origin cookies.
- Refresh once on upstream 401 and replay buffered requests.
- For streamed multipart uploads, refresh before forwarding when access is missing or near
  expiry.
- Return `503 GATEWAY_UNAVAILABLE` with `x-auth-refresh: transient` and `Retry-After` when a
  transient refresh fails.
- Mark auth and mutation responses `private, no-store`.
- Revalidate cache tags after successful mutations.
- Expose timing with `Server-Timing`.

Gateway errors use the backend error envelope shape and are also no-store.

## 3. Server API Client

`src/server/backend.ts` creates an Axios client with:

- base URL `API_INTERNAL_URL + "/api/v1"`;
- backend timeout;
- absolute URLs disabled;
- no default authorization header.

Access tokens are attached per request to avoid cross-user leakage. Successful responses
are unwrapped from the backend envelope. Backend error envelopes become `ApiError` with
code, status, details, message and request ID. Network/timeout errors map to gateway-style
codes:

- timeout → `GATEWAY_TIMEOUT`;
- refused/not found/reset/no response → `GATEWAY_UNREACHABLE`;
- other HTTP failures → `HTTP_<status>`.

GET/HEAD requests retry exactly once after 200 ms for timeout/unreachable failures.
Mutations are never retried.

`getSession` is request-cached and reads web cookies. If only a refresh token exists, it does
not refresh from a Server Component because the rotated refresh cookie cannot be persisted
there; proxy/gateway/browser layers own that flow. `requireSession` uses Next navigation
helpers and redirects role mismatches to `/not-allowed`.

## 4. Browser API Client

`src/lib/api/client.ts` uses the same-origin `/api/v1` base URL and a 15 second timeout.
It adds `Accept-Language` from the `NEXT_LOCALE` cookie.

- Shared envelopes and `ApiError` live in `src/lib/api/common.ts`.
- Client network errors use `TIMEOUT` / `NETWORK_ERROR`; server-side helpers use
  `GATEWAY_TIMEOUT` / `GATEWAY_UNREACHABLE`.
- On 401 `TOKEN_EXPIRED` or `UNAUTHENTICATED`, the client refreshes once and retries the
  original request.
- `/auth/*` requests never enter the refresh loop.
- Some origin-blocked non-GET requests refresh when the local BFF lacks a shared secret.
- Refresh is single-flight in memory, cross-tab via Web Locks or localStorage, and retries
  transient failures with backoff.
- Definitive refresh failures end the session; transient failures do not clear cookies.

## 5. Authentication and Cookies

Web cookies are owned by the Next.js origin:

- `ph_web_at`: access token.
- `ph_web_rt`: refresh token.

Legacy `ph_at` / `ph_rt` are read as fallback and cleared on writes. All auth cookies are
httpOnly, `SameSite=Lax`, and secure in production. The browser never reads token values.

Three refresh layers cooperate:

1. `src/proxy.ts` refreshes before protected routes render when access is missing or within
   30 seconds of expiry. On `/` it looks up the authoritative backend account when an access
   token is present: `ADMIN` is redirected to `/admin`, an approved `SELLER` to
   `/seller/dashboard`; customers and pending/rejected/suspended applicants stay on the public
   homepage. `/?stay=1` (used by dashboard logo/Storefront links) opts out for manual
   homepage browsing. Dead sessions on `/` clear cookies and render as guests; transient lookup
   failures fall through without redirecting.
2. The BFF gateway refreshes on upstream 401 and replays the request once; streamed uploads
   pre-refresh before forwarding.
3. The browser client and `AuthProvider` refresh proactively, on focus/long idle, and as a
   fallback for interactive requests.

Backend refresh rotation remains authoritative. The frontend persists the rotated cookies
and treats only known token/session failures as definitive. A transient backend/gateway
failure must not log the user out.

Session UX is owned by `SessionExpiredProvider`: panels use a modal/quiet redirect policy;
customer checkout/payment can prompt; other customer pages redirect to login with an inline
notice.

## 6. Request and Response Conventions

- Success: `{ success: true, data, meta? }`.
- Error: `{ success: false, statusCode, error: { code, message, details? }, path, timestamp }`.
- Offset pagination: `meta.page`, `meta.limit`, `meta.total`, `meta.totalPages`.
- Cursor pagination: `meta.limit`, `meta.nextCursor`, `meta.hasMore`, optional `meta.total`.
- Money is parsed/displayed through shared formatters; never calculate authoritative totals
  from display strings. Checkout sends expected totals and an idempotency key.
- Mutations that require an idempotency key pass `Idempotency-Key` through the gateway.

## 7. Endpoint Groups Consumed

The frontend consumes these backend route groups. See backend `docs/api.md` for full
contracts.

| Area | Examples |
|---|---|
| Catalog | `/home`, `/products`, `/products/{slug}`, related, filter options, `/shops`, `/categories`, `/product-kinds`, `/locations/*` |
| Search | `/search/suggest` |
| Cart | `/cart`, `/cart/items`, `/delivery-quote/preview` |
| Checkout/orders | `/checkout`, `/orders`, order detail/tracking, cancellation, receipt confirmation |
| Account | `/auth/*`, `/users/me`, `/addresses`, `/notifications`, `/wishlist` |
| Reviews/Q&A | product reviews, order-item review, questions/answers/replies/reports; backend returns `editableUntil` and `canEdit` |
| Payments | `/advance-payments/*`, uploads for proof |
| Refunds/complaints | `/refunds/cases` with `shopOrderId` + `orderItemId`, `/complaints` |
| Seller | `GET /seller/application`, `POST /seller/application/submit` (single atomic submission; contract in backend `docs/api.md`), shop, delivery conditions/zones, products/variants/images/stock, orders, courier, reviews, complaints, analytics, earnings, wallet/withdrawals |
| Admin | users, sellers, shops, products, categories, orders, payments, refunds, complaints, settings, content, delivery rates, courier, calendar, audit, reconciliation |
| Realtime | `POST /realtime/ticket` then Socket.IO `/realtime` |
| Uploads | `/uploads/images`, `/uploads/documents`, draft discard |

Server Components prefetch first paint for catalog, cart/checkout, seller and admin panels.
Interactive mutations and client lists go through the BFF.

### Review integration

- Reviews are submitted from a delivered order item through
  `POST /orders/items/:orderItemId/review`; there is no client-side submission deadline.
- Review responses include backend `editableUntil` and `canEdit`. The UI uses `canEdit` for the
  edit action; the backend still enforces ownership and the seven-day limit.
- Customer review deletion is not exposed or called. Admin moderation uses separate admin
  endpoints and is not limited by the customer edit window.
- Completed full-refund reviews are excluded by the backend from public listing/rating responses;
  frontend lists do not merge or resurrect them.
- Customer refund requests are per order item. The UI submits `orderItemId`; only one active or
  completed refund is available per item, while other items in the same shop order remain
  selectable.
- The admin legacy refund list remains shop-order framed; backend item caps and cross-table
  duplicate checks still apply, and item-refund workbench cases remain the authoritative
  item-aware view.
- Seller review rows fall back to the order-item product name when the catalog product has been
  permanently removed; such rows are not linked to a missing product page.

## 8. Caching and Invalidation

- Public catalog functions use `"use cache"` with `cacheTag` and `cacheLife`.
- Public settings use a short revalidate and the `settings` tag.
- Cache tags include `home`, `banners`, `home-highlights`, `categories`, `products`, `shops`,
  `settings` and per-product/shop/review tags.
- The gateway calls `revalidateTag(tag, "max")` after successful mutations using route-family
  rules.
- Private/auth responses are `private, no-store`; private paths are noindexed by
  `next.config.ts`.
- Home highlights are intentionally uncached on the frontend fetch; freshness depends on the
  backend cache/ETag.

## 9. Realtime Client

`src/features/realtime/use-realtime.ts` is mounted once by the app providers.

- Requires `NEXT_PUBLIC_REALTIME_URL` and an authenticated user.
- Fetches a one-time ticket from `POST /realtime/ticket`.
- Connects to `${baseUrl}/realtime` with websocket transport and `auth: { ticket }`.
- Refetches a ticket on every reconnect.
- Uses exponential backoff with jitter.
- Consumes `notification:new`, `notification:unread_count`, `notification:refresh` and
  `session:revoked`.
- Reconnects on reauthentication or connection-limit revocation; broadcasts session expiry
  for other revocation reasons.
- Tears down after two minutes hidden and reconnects when visible.
- Unread-count polling remains a fallback.

## 10. API Types

- Source document: `openapi/openapi.json`.
- Generated types: `src/lib/api/schema.d.ts` via `npm run api:types`.
- Curated aliases live in `src/lib/api/types.ts`; some feature modules still declare local
  interfaces.
- Regeneration is manual; there is no CI freshness check.
- The backend source and `backend/docs/api.md` are authoritative when generated types lag.

## 11. Environment

Server-only:

- `API_INTERNAL_URL`
- `BFF_SHARED_SECRET`
- `BACKEND_TIMEOUT_MS`
- `GATEWAY_MAX_BODY_MB`
- `REVALIDATE_SECRET`
- `SITE_ORIGINS_EXTRA`

Public:

- `NEXT_PUBLIC_SITE_URL`
- `NEXT_PUBLIC_REALTIME_URL`
- `NEXT_PUBLIC_DEFAULT_LOCALE`
- `NEXT_PUBLIC_SUPPORT_PHONE`
- `NEXT_PUBLIC_SUPPORT_EMAIL`
- `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`

## 12. Known Integration Gaps

- `REVALIDATE_SECRET` is validated but unused; there is no revalidation route.
- The gateway path normalizer is not an endpoint allow-list; backend auth is the boundary.
- Client upload timeout (60 s) can exceed the gateway/backend timeout.
- Streamed multipart without `Content-Length` is not byte-counted by the gateway.
- Some admin routes still use hand-written types or local interfaces.
- Client and server error vocabularies differ for network/timeout conditions.
- Server Component backend requests do not set `Accept-Language`; SSR backend-localized
  fields are not locale-aware.
- Admin COD-risk write helpers currently build literal `${encodeURIComponent(id)}` paths.

Related documentation: [system-design.md](system-design.md), [progress.md](progress.md).
