# Frontend System Design

Client and Next.js application architecture for PlantHaat. Backend API contracts and
server-side business logic belong in the backend repository; frontend API consumption is
documented in `api.md`.

## 1. Stack and Runtime

- Next.js 16 App Router, React 19, TypeScript.
- Tailwind v4 and shadcn/Radix UI primitives.
- TanStack Query for client data.
- next-intl for messages and locale switching.
- Axios for server and browser API clients.
- Zod and React Hook Form for validation.
- Socket.IO client for realtime.
- Vitest, Testing Library and Playwright/axe for verification.
- Light-only theme.

The app runs behind the Next.js BFF. Server Components call the backend with
`serverApi`; browser code calls `/api/v1/*`; realtime connects directly after a ticket.

## 2. App Router Structure

| Area | Layout | Access |
|---|---|---|
| Public | `src/app/(public)/layout.tsx` | Public shell, instant rendering |
| Auth | `src/app/(auth)/layout.tsx` | Guest-only auth screens |
| Customer | `src/app/(customer)/layout.tsx` | `requireSession()`, no-store private data |
| Seller | `src/app/(seller)/seller/layout.tsx` | Seller/admin session plus approved-seller gate |
| Admin | `src/app/(admin)/admin/layout.tsx` | Admin session |
| Top-level | — | Seller application, session-expired, auth continuation, BFF route, dev preview |

Important route facts:

- `/cart` is public so guests can build a local cart.
- `/checkout` is customer-protected.
- `/seller/apply` is allowed for customers entering seller onboarding.
- `/dev/dashboard-kit` is development/test-only and blocked in production.

Root layout resolves locale/messages inside Suspense, preloads the active font subset, reads
the non-sensitive session hint, and mounts providers. The site shell owns the single `<main>`,
header, footer and mobile navigation. Seller/admin use a separate dashboard shell.

## 3. Routing, Guards and Proxy

There is no `middleware.ts`; Next 16 uses `src/proxy.ts`.

Proxy responsibilities:

- Block `/dev/*` in production.
- Skip prefetch requests.
- Refresh access before protected navigation when missing/near expiry.
- Preserve transient refresh failures; clear cookies only on definitive expiry.
- Redirect guests to login with a safe `returnTo`.
- Send dead sessions to `/session-expired` for panels/checkout.
- Apply coarse role routing for `/admin` and `/seller`.
- On `/`, server-side auth/account lookup sends `ADMIN` to `/admin` and approved `SELLER`
  accounts to `/seller/dashboard`, keeps customers and unapproved applicants on the public
  homepage, and respects `/?stay=1` for deliberate manual homepage browsing from dashboards.
- Forward refreshed cookies to the request and response.
- Clear expired markers and set the current pathname header.

Proxy gating is UX/performance only. Protected layouts call `requireSession`, and the backend
remains the security boundary.

Loading, error, unauthorized and not-found states exist at root, group and important route
levels. Approved-only seller pages render an unverified status screen instead of operational
children. Permission errors redirect to `/not-allowed`, which re-verifies the session.

## 4. Feature and Component Organization

- `src/features/<domain>/` contains domain clients, server prefetch/cache helpers, types,
  queries and components.
- `src/components/{ui,layout,product,order,forms,feedback,dashboard}` holds shared UI.
- `src/lib` holds client-safe utilities, API/error/query helpers, auth state and formatting.
- `src/server` is server-only: backend client, session, cookies, refresh, gateway, cache tags.
- `src/app` route files compose server data with focused client components.

Server Components are the default. Client components are limited to interactivity,
browser state, dialogs, filters, uploads, dashboards, charts and realtime. `server-only`
imports prevent accidental server code in client bundles.

## 5. State and Data Fetching

- One app-level `QueryClient`; default stale time 30 seconds, no focus refetch, one retry for
  non-4xx failures.
- Server preloads seed first-paint queries with `initialData`.
- Infinite queries serve catalog, orders, reviews and Q&A.
- URL search params are the source of truth for catalog filters.
- Central query keys live in `src/lib/api/query-keys.ts`.
- Server catalog reads use function-level caching and cache tags; mutation routes invalidate
  related tags.
- Private/auth/mutation gateway responses are no-store.

Forms use React Hook Form and Zod. Shared fields expose required/invalid/described-by state.
Checkout sends an idempotency key and expected totals, then handles price/delivery conflicts
with explicit dialogs. File uploads use one shared file input with client-side type/size
feedback; the backend remains authoritative.

Errors are rendered through shared query/route error components and empty states. Raw backend
or exception text is not shown to users.

## 6. Authentication and Session Integration

Web cookies:

- `ph_web_at` access.
- `ph_web_rt` refresh.

The backend sets `ph_at`/`ph_rt`; the BFF maps them to Next-origin cookies. Non-sensitive UX
cookies (`ph_has_session`, `ph_session_expired`) never authorize requests.

Refresh layers:

1. Proxy refreshes before protected page render.
2. Gateway refreshes on upstream 401 and replays buffered requests; streamed uploads
   pre-refresh.
3. Browser client/AuthProvider refreshes proactively and as an interactive fallback.

Refresh is single-flight in memory, across tabs via Web Locks/localStorage, and retries
transient failures. Only known invalid/expired/reused/suspended outcomes are definitive.
Backend token rotation remains authoritative; the frontend must not invent session state.

Session UX:

- Admin/seller panels use an inline expired-session flow.
- Customer checkout/payment can prompt.
- Other customer protected pages redirect to login with an inline notice.
- Login is guest-only; refreshable access-expired sessions go through `/auth/continue`.

## 7. Internationalization and Formatting

- Locale is cookie-based (`NEXT_LOCALE`), not URL-prefixed.
- Supported locales: `en`, `bn`; current default is English.
- Messages are bundled and loaded server-side.
- Locale switching writes the cookie and soft-refreshes the server tree without losing URL or
  client state.
- Timezone is fixed to `Asia/Dhaka` for SSR/hydration consistency.
- Money uses Latin digits and places the taka sign before the amount.
- Dates/numbers force Latin digits for both locales.
- Bangla uses Hind Siliguri fallback; Latin uses Inter. The supplied Kalpurush font is not
  wired because it lacks Bengali glyphs/layout tables.

Known i18n gaps:

- SSR HTML initially has `lang="en"` for Bangla until the client effect updates it.
- Server Component backend calls do not send `Accept-Language`.
- `NEXT_PUBLIC_DEFAULT_LOCALE` is validated but not used; the default is hardcoded.

## 8. Design System and Responsive UI

- Tokens live in `src/app/globals.css` and map semantic colors, typography, radii, shadows,
  sidebar colors, motion and layout heights to Tailwind.
- Light-only; a dark token block exists but is unused.
- Shadcn/Radix primitives provide focus management, keyboard behavior and ARIA.
- Page headers own a single `h1`; page containers provide shared widths.
- Mobile-first layouts are checked at 360 px; the public shell uses a max width and dashboard
  panels use a compact sidebar/rail.
- Fixed flow bars and mobile bottom navigation reserve safe-area space.
- Touch targets are 44 px or larger for primary mobile actions; some default/small desktop
  buttons remain 40/36 px.

### Retained “Living Herbarium” direction

The visual direction is Botanical Organic × Warm Editorial: a botanist’s specimen sheet with
warm paper, forest ink and marigold price/action accents. Retained rules:

- Bone paper base, cream bands and white product surfaces; alternate section bands deliberately.
- Specimen framing: product images sit on off-white plates with a warm hairline and restrained
  shadow, not floating cards on gradients.
- One marigold primary action per region; everything else is forest, outline or ghost.
- Growth-like motion, not bounce; reduced-motion guards are mandatory.
- No 3D, glow blobs, animated gradients, glassmorphism beyond the shell, or emoji decoration.
- Light-only; dark tokens remain unused.

Core current tokens:

| Role | Value |
|---|---|
| Background | `#F8F5EC` |
| Foreground | `#0B2116` |
| Primary forest | `#2E4B2B` |
| Secondary cream | `#EFE7D2` |
| CTA marigold | `#F0A63C` |
| Offer terracotta | `#B8502A` |
| Success | `#2F7D4F` |
| Info | `#1E6B86` |
| Sidebar | `#0B2116` |
| Border hairline | `#DAD4C3` |
| Control border | `#6E7D62` |

Typography is currently Inter for Latin and Hind Siliguri for Bangla; the earlier display-font
experiments are not part of the shipped implementation. Do not reintroduce them without a visual
and payload review.

Accessibility:

- Skip link, one main landmark, keyboard-only card focus style and reduced-motion guards.
- Dialogs/menus/tabs use Radix behavior.
- Form fields expose required/invalid/described-by semantics.
- Axe checks run across guest/auth routes and key flows in Playwright.
- Known gaps: global error UI is hardcoded English/system styles; some controls are below the
  44 px target.

## 9. Key User Flows

Browsing:

- Home is server-composed and streamed: hero, categories, curated rails, highlights and feed.
- Catalog filters are URL-backed; server renders the first cursor page and the client loads
  more.
- Shops list/detail are server-rendered; shop-detail fetch failures currently become 404.

Product detail:

- Cached server detail; real 404s use not-found, other failures use the route error boundary.
- Client variant picker refreshes live price/stock once, handles wishlist and cart actions,
  blocks admin/own-shop purchases and supports guest local cart lines.
- Gallery/lightbox, reviews/Q&A, related products, view beacon, JSON-LD and dynamic OG image.

Cart and checkout:

- Guest cart is localStorage-backed with snapshot prices and quantity limits.
- Guests can preview delivery for a district/thana; checkout requires login.
- Login/register merges the guest cart with server cart rules before publishing auth state.
- Checkout validates address, phone, thana, payment method, COD limit and expected totals.
- Price/delivery conflicts are explicit; success routes to payment for advance or order detail
  for COD.

Account/orders:

- Profile, password, sessions and notification preferences.
- Orders use lifecycle tabs with counts and independent infinite queries.
- Order detail includes tracking, payment/refund/report actions, review and settlement timing.
- Refund requests are per order item. The panel lists existing item cases and offers only items
  without an active or completed refund; multiple items in one shop order can be refunded
  independently.
- Delivered order items can be reviewed at any later time. The owner edit action uses the
  backend-provided `canEdit`/`editableUntil` values; ownership and the seven-day limit remain
  server-enforced. Customers have no delete action or delete API call.
- Completed full-refund reviews are hidden by the backend from public lists and aggregates. The
  client does not add them back from cached data.
- Seller review rows use the historical order-item product name when the catalog product is gone
  and omit the product link if there is no surviving slug.

Seller:

- Unified `/seller/apply` wizard (personal, shop, documents, payout, review) for guests and
  existing customers: guests register/login inline as `CUSTOMER` (never `SELLER`), unverified
  users see the email gate, and `APPROVED`/`PENDING`/`SUSPENDED`/`REJECTED`/admin accounts
  see their status card. Progress is memory-only React state keyed by user + submitted
  record, so refresh, navigation or tab close abandons it; nothing is written to storage,
  cookies, URL or the server until the single atomic `POST /seller/application/submit`.
  Only `REJECTED` applications prefill (payout accounts never prefill — they are masked at
  rest). Payout status derives from locally saved accounts: saved = Complete, skipped =
  Pending (non-blocking). `/register/seller` redirects to `/seller/apply`.
- Approved sellers get operational pages; unapproved sellers get a status screen.
- Product/order/wallet pages are server-seeded and client-refreshed.
- Destructive actions use dialogs with pending/disabled states.
- Legacy product editor URLs redirect into the URL-backed dialog flow.

Admin:

- Dashboard and order pages prefetch server summaries/panels.
- Navigation badges poll counts for operational queues.
- Sensitive settings require reauthentication before save.
- Admin preview can browse the storefront but write actions are blocked with a notice.

## 10. Caching and Rendering

- `next.config.ts` enables Cache Components, partial prefetching, React Compiler and
  `authInterrupts`.
- Public catalog uses `"use cache"` with `cacheTag`/`cacheLife`.
- Public settings refresh briefly; home highlights are fetched separately.
- Private and auth pages are request-dependent and no-store.
- Streaming Suspense boundaries and sized skeletons reduce layout shift.
- Images use a Cloudinary-aware loader, blur placeholders and a neutral error placeholder.
- The bundle-budget script enforces route budgets and prevents dashboard/admin/seller/chart
  code from entering public bundles.
- Hero assets are generated and committed; source photos remain outside the repo.

## 11. Security Considerations

- Auth cookies are httpOnly, secure in production and not readable by JavaScript.
- BFF shared secret is server-side only.
- Non-GET gateway requests enforce an origin allow-list.
- The catch-all API route rejects traversal and absolute URLs.
- Gateway enforces body size and backend timeout.
- Return-to paths are sanitized; role routing is enforced both in UX and backend.
- Realtime uses short-lived tickets.
- Production sets CSP, frame denial, nosniff, referrer and permissions policy.
- Private routes are noindexed and disallowed in robots.
- Uploads are validated again on the backend.
- JSON-LD is escaped before injection.

Known risks/gaps:

- CSP uses `'unsafe-inline'` for scripts/styles and no nonce.
- SVG optimization is enabled; safety depends on hardened upload validation.
- No HSTS/COOP/COEP headers observed.
- Incoming `x-forwarded-for` is trusted and forwarded; hosting must sanitize it.
- JWT payload decoding is UX-only and must never be treated as verification.
- Global error UI bypasses the design/localization system.

## 12. Testing

- Vitest + jsdom + Testing Library; 46 test files across `tests/` and colocated tests.
- MSW is used in two server/refresh suites, not globally.
- Playwright has desktop Chrome and Pixel 7 projects and 78 specs.
- Playwright can reuse an existing app or start `npm run dev`; it is not guaranteed to use the
  isolated test stack.
- Axe checks cover broad guest/auth routes and key flows.
- Fixtures include teststack accounts, planthaat demo accounts and isolated payments tests.
- Known gaps: no CI workflow, narrow MSW coverage, many e2e suites depend on seeded data and
  running servers.

## 13. Deployment and Environment

- Vercel is linked through ignored `.vercel/` metadata; no app-level Vercel config or
  Dockerfile is committed.
- `prebuild` validates production environment: Cloudinary cloud name is required; public site
  and realtime URLs must be public HTTPS unless the isolated test stack flag is set.
- `NEXT_DIST_DIR` allows throwaway production/test builds.
- `npm run build` and `npm start` are the production build/serve commands.
- Isolated test stack uses API `:5001`, frontend `:3002`, `.next-test`, test env and the BFF
  secret from `backend/.env.test` without printing it.

Known limitations:

- `REVALIDATE_SECRET` is validated but unused.
- No automated type-generation freshness check.
- No CI workflow committed.
- Production status and local unpushed auth/realtime work are recorded in `progress.md`.

Related documentation: [api.md](api.md), [progress.md](progress.md).
