# FRONTEND_CONTEXT.md - PlantHaat Frontend

Working rules and current state for the Next.js app. Read this and `FRONTEND_DESIGN.md` at the start of a session. The chronological implementation history is the single progress file `backend/docs/progress.md`; UI findings live in `design/`. Do not duplicate those logs here.

## 0. Workspace and repositories

```
PlantHaat/
- AGENTS.md        live agent rules (workspace root)
- backend/         NestJS API repo; docs in backend/docs/
- frontend/        Next.js app repo; docs in frontend/docs/ (this file)
```

- `frontend/` is its own git repo; work on `redesign/phase2`. `backend/` is read-only for frontend tasks; work there only on `feature/payments`.
- Run git, npm and all commands **inside `frontend/`**. The workspace root is not a git repo.
- Commit locally with Conventional Commits; never push unless the task explicitly asks.
- Documentation lives only in `frontend/docs/` and `backend/docs/`; never create root-level docs or a separate docs repo.

## 1. Mission

Build the PlantHaat customer storefront, seller dashboard and admin console against the backend API at `/api/v1`. English-default (Bangla fully supported), mobile-first, fast, accessible, secure, light-only.

## 2. Sources of truth (read in this order)

1. `FRONTEND_DESIGN.md` (this folder) - behavior, UX, architecture, routes.
2. `backend/openapi.json` - exact endpoints and DTO shapes; it wins over prose for field names. Log differences.
3. `backend/docs/BACKEND_CONTEXT.md` - backend layout, decisions/deviations, implemented endpoints, how to run it. Read the relevant sections only.
4. `backend/docs/BACKEND_DESIGN.md` - domain rules (state machines, checkout, commission, windows).
5. `design/DIRECTION.md`, `design/MASTER.md`, `design/audit.md`, `design/performance.md`, `design/typography.md`, `design/cart-checkout.md` for UI work.
6. `backend/docs/payments/api.md`, `backend/docs/auth/sessions.md`, `backend/docs/settings/reference.md` for those contracts.

The backend is read-only. If a backend change is needed, log it in `backend/docs/BACKEND_CHANGE_REQUESTS.md` (or the frontend section of `backend/docs/progress.md`) and continue with a workaround or a clearly marked placeholder.

## 3. Stack (fixed)

Next.js 16 App Router (Cache Components / `use cache`, `proxy.ts`, Turbopack), React 19, TypeScript strict, Tailwind v4 + shadcn/ui (installed via the shadcn CLI), Axios, TanStack Query/Table, react-hook-form + zod, next-intl, openapi-typescript, socket.io-client, `motion` (sparingly, honoring reduced motion), Vitest + Testing Library + MSW, Playwright. Do not add libraries without a logged reason.

## 4. Non-negotiable rules

- **Architecture (developer decision): client â†’ Next.js server â†’ backend.** Browser code never calls the backend. Client Components call the same-origin Route Handler gateway (`/api/v1/*`); Server Components call the backend through `src/server/backend.ts`. The only direct browser â†’ backend connection is the realtime socket (ticket-authenticated).
- **Images:** every upload goes through `uploadsApi` (`POST /uploads/images`, then persist the returned Cloudinary URL). Never construct local `/uploads/...` URLs. `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` must be set in `.env.local` so `next.config.ts` allows the Cloudinary host; restart the dev server after changing it. Product, category, shop logo/banner, review, complaint, payment-proof and admin-banner forms use this path.
- **Auth:** httpOnly cookies owned by the Next.js origin (`ph_web_at`, `ph_web_rt`, issued only by the gateway/`proxy.ts`); tokens never touch client JS. Three-layer silent refresh: proxy â†’ gateway refresh + replay â†’ browser single-flight fallback; no loops. Contract: `backend/docs/auth/sessions.md`.
- Refresh rotation is idempotent: the backend returns the same encrypted-successor refresh token to every parallel grace caller. Proxy/gateway use the shared `server/set-cookie.ts` parser (never a naive comma split); the gateway returns a retryable 503/`x-auth-refresh: transient` instead of treating transient refresh failures as signed-out. The proactive timer uses the server's `x-access-token-expires-at` expiry and re-arms from the refresh response, including after a full reload.
- **Payments:** COD and manual Advance (bKash/Nagad TrxID verification) are available; there is no gateway SDK. Advance is feature-flagged by Settings and must follow the real server state. Contract: `backend/docs/payments/api.md`.
- **shadcn/ui through its CLI only.** Search first, then `add`; customize only as allowed in `FRONTEND_DESIGN.md` Â§6.2. Review `git diff` after `add`.
- **Colors:** design tokens only (`FRONTEND_DESIGN.md` Â§6.1 / Appendix B). No hard-coded hex; one marigold CTA per screen region; respect contrast.
- **Light mode only** (`forcedTheme="light"`, `color-scheme: light`, no toggle, no theme storage). QA runs light only.
- **Typography:** Inter for Latin, Hind Siliguri for Bangla. The supplied `Kalpurush.ttf` has no Bengali glyphs and is not wired. Use one `<Price>` renderer, Latin digits, taka sign before amounts.
- **UI must look intentional**, not default components. Follow `design/DIRECTION.md` and `FRONTEND_DESIGN.md` Â§6.5.
- **Look at your work:** Playwright at 360 and 1280 (bn + en), loading/empty/error states, console/network errors, axe where available. A UI task is not done until verified visually.
- `proxy.ts` is a UX gate, not the security boundary: re-verify sessions in server layouts/data access (`requireSession`); the backend stays authoritative.
- **No hard-coded UI text:** every string via next-intl (`bn` default, `en`). Server is authoritative for prices/totals/stock/commission; treat money as opaque strings.
- Messaging is not available: do not build chat UI. No `dangerouslySetInnerHTML`; validate `returnTo`; no secrets in `NEXT_PUBLIC_*`.
- Do not add features, pages or dependencies outside the design. If something is missing, choose the simplest safe option and log it.

## 5. Working protocol

1. Read the relevant docs above, run `git status`, inspect `src/`, and continue from the current state. Do not redo finished work.
2. Work in small vertical slices: implement â†’ tests â†’ `npm run lint`, `npm run typecheck`, `npm test`, targeted Playwright â†’ fix â†’ commit locally.
3. Run a production build once per phase/major step, not after every edit.
4. Visual QA is part of every UI task; list the pages and viewports actually verified.
5. Update the canonical docs (`backend/docs/progress.md`, relevant `frontend/docs/design/*`) instead of creating new files.
6. When the design is ambiguous, choose the simplest safe option and log it. Ask only when blocked by external information or an irreversible money/business choice.
7. If context resets, `FRONTEND_CONTEXT.md` + `FRONTEND_DESIGN.md` + `backend/docs/progress.md` must be enough to resume.

## 6. Engineering standards

- TypeScript strict; no `any` (use `unknown` + narrowing); no unused code; no `console.log` in committed code.
- Server Components by default; `"use client"` only where interactivity requires it. Feature logic in `src/features/*`, not route files.
- Keep loading/empty/error/success/disabled/permission states; guestâ†’authenticated cart; checkout validation; seller-wizard validation.
- Accessibility: semantic HTML, accessible names, keyboard support, visible focus, 44px targets, one `<main>` per page (owned by `SiteShell`), one `h1` per page.
- Money may arrive as strings; display with `Intl.NumberFormat` / `<Price>`, never compute prices as truth.
- Responsive at 360px, not a scaled desktop; verify mixed Bangla/English wrapping and line-height.

## 7. Current decisions and deviations

- Customer pages use `PageHeader` (one `h1` 24/30) + `PageContainer` (wide/reading/form/narrow); `SiteShell` owns the only `<main>`.
- Auth forms are `inert` with disabled Submit until hydration and use `method="post"` as a native fallback (no credentials in the URL).
- One date formatter: `formatLatinDateTime(value, locale)`; `formatDateTime` is a deprecated alias. Latin digits everywhere; à§³ before amounts.
- Home: all 11 categories + All categories, curated plants-only/in-stock rails, adjacent-rail dedupe, sparse rails hidden below 4 unique cards (`HOME_RAIL_MIN = 4`), All products feed includes accessories honestly.
- Home hero (2026-11-20): the owner-preferred editorial left side restored from `f100858` (badge, settings headline/subheadline, native GET search, two links) and a borderless right-side scene of four real cutouts (monstera, palm, snake, calathea) with a progressive-enhancement WebGL wind sway. Static `<picture>` (AVIF primary, WebP fallback) is the no-JS/reduced-motion/save-data/no-WebGL result; admin `home.hero.image` overrides the scene statically. The plants/shadows use a fixed 11:10 inner box (300 px phone, 420 px tablet, centered), so composition ratios stay stable. The sway quality monitor reads raw rAF ticks (warmup 3 s, ignore >250 ms, DPR after >28 ms/3 s, static after >150 ms/5 s) and cached clip rects; 60 s dev/prod Chrome logs stay webgl. Edge-feathered clipped cutouts; palm visible 600/padded 672 px; AVIF q50. Chips are unwired/removed from Settings. `src/config/home-banners.ts` remains unused (owner file untouched).
- Home Highlights (2026-11-19): admin-managed `HOME_HIGHLIGHTS` banners rendered by `HomeHighlightsSlot`; 3:2 mobile / 3:1 desktop aspect boxes, `<picture>` art direction, autoplay off by default, single slide = no carousel JS, multi-slide loads Embla on visibility and only selected-slide images. Off/empty/failure removes the section entirely.
- Admin: **Home â†’ Highlights** (`/admin/highlights`) edits images, overlay/text/position/colors, button/link, schedule, active state and master autoplay/interval controls; Settings â†’ Home holds the hero copy/chips/image and the highlights on/off/title/max keys.
- Shared card surface: `rounded-xl` (feature `rounded-2xl`), `border-border/60`, `shadow-[var(--shadow-soft)]`.
- Checkout with an empty cart shows the shared empty state, not a zero-total form.
- Order detail maps the raw payment enum to the localized label; no raw enums in customer copy.
- Seller/admin keep the dark-ink `DashboardShell` and 36px compact controls; adopting the customer page shell is deferred.
- Seller panel (2026-11-21): every seller page now uses `PageContainer` + `PageHeader`; the shell breadcrumb is a span so the page owns the only `h1`. Detail order/complaint pages use the same header with back links. Product/delivery-zone/payout deletes use `AlertDialog` (no `window.confirm`); lists use `QueryError`/`EmptyState`. The duplicate payout-profile tab and unused `EarningsClient` were removed; `/seller/payout-accounts` is canonical and earnings links to it. Approved sellers no longer see Apply in nav; the standalone `/seller/apply` keeps a back-to-home link. Audit: `backend/docs/seller-audit.md`.
- Header/navigation (2026-11-21): exactly one `En | à¦¬à¦¾à¦‚` control, always visible, switches on one click with a soft `router.refresh()` (URL/query/hash and scroll stay put, no full-page spinner); `html lang` follows the locale. Guests see logo/search/toggle/cart/"Log in" (no Register, bell or profile) and the mobile bottom nav hides Account while keeping Orders. Signed-in users see the bell + profile menu and all five tabs. The bell opens an in-place desktop popover or mobile bottom-sheet dialog (never navigates), with unread badge capped at `9+`, mark-all, paging, relative Latin-digit times and realtime/polling refresh. A non-sensitive `ph_has_session=1` cookie is read on the server and passed to `AuthProvider`, so a returning signed-in visitor gets correctly sized 44 px placeholders while `/auth/me` resolves and guests get the "Log in" action immediately; it is never authorization. `session:expired` clears the cached user but the header no longer unmounts. The dialog has no login form: it links to the existing `/login?returnTo=...&reason=session-expired`.
- Payment/auth state is never faked in UI; disabled and permission-denied states must remain.
- Performance decisions (2026-11-21): the home palm preload is emitted in the early shell (`HeroPreload`), not inside the hero subtree; catalog cards 1-4 are priority; English uses a 3 KB Hind subset for `৳`/`বাং` instead of downloading full Hind 400+600, while Bangla keeps Hind. The session-expired dynamic-dialog split was measured and reverted (JS +11 KB, one extra chunk). Browser runtime/hydration is the remaining home cost; `/products` API warm p50 356 ms is untouched pending verified index evidence. Guards: `npm run check:bundle` (home 400 / catalog 415 / PDP 430 / cart 395 / checkout 385 KB limits), home CLS in `e2e/cls.spec.ts`, and image-replay LCP guard `e2e/performance.spec.ts` (cart/checkout 2.75 s with 2.5 s target, PDP/catalog 3.3 s, home 3.8 s). Item 5 added the first cart-line image server preload; current medians cart 2408/2172 ms, checkout 2252/2128 ms at 390, catalog/PDP 1440 back near their pre-regression ranges.
- Admin panels (2026-11-22 Phase 2): every admin page uses `PageContainer` + `PageHeader`; the dashboard and orders/reconciliation pages use the shared dashboard kit. `/admin/orders` now requests the additive `view=summary` projection and gets its first page plus panels server-rendered; `/admin/reconciliation` shows bucket composition from the same panels source. Queue/finance pages share one server-prefetched `AnalyticsStrip`. Settings groups use `AnimatedTabs`. No admin page is client-only for its primary table anymore on orders/complaints (settings still is). `check:bundle` now budgets `/admin/orders`, `/admin/reconciliation`, `/admin/complaints` and `/admin/settings` (500 KB) in addition to `/admin` and `/seller/dashboard`. Full results and the remaining >2.5 s pages are in `design/performance.md`; the retention checklist is `design/dashboard-guide.md`.
- Seller panels (2026-11-22 Phase 3): the dashboard now has the action queue, KPI strip (revenue/orders/AOV/delivered/commission/cancellations), sales-trend tabs, orders-by-status, wallet snapshot, release calendar, COD dues gauge, disputes deadlines, top products, ratings, delivery and stock health, while keeping the application status, legacy counters, shop summary and quick links. Seller orders/products/wallet are server-seeded (first page/list/wallet + panels) and use the shared DataTable/kit; wallet uses AnimatedTabs with balance composition + release calendar. Complaints/reviews/products share a server-prefetched `SellerHealthStrip`. KPI/action strips are swipeable at 360 with focusable regions. `check:bundle` also budgets `/seller/orders`, `/seller/earnings` and `/seller/products`. Seller numbers: orders 390 5584→2728 ms, earnings 390 4988→2368 ms; dashboard within ~10% of baseline; products/analytics remaining costs are recorded in `design/performance.md`.
- Dashboard UI/UX polish (2026-11-23): audit and design direction are in `design/dashboard-guide.md` §7. Sidebar active state is a forest surface + 3 px marigold indicator, with an 80 px icon rail at 768-1023 and tooltips; KPI grids are 2-col on mobile with one featured forest card (GMV/Revenue); dashboards add server-seeded recent orders and move secondary analytics into nested AnimatedTabs (admin 7,327→5,018 px at 360; seller 5,162→4,790). Charts use a granular nice-max, rounded bars, lighter texture and 220 ms opacity entrance; tabs are transform-only; progress/funnel use `scaleX`. Full axe is 0 violations on the five checked routes; public bundles unchanged. The approved seller status is compact; the seller notifications tile is no longer a broken link (the shared bell remains the surface).

## 8. Pages and routes

Authoritative route list: `FRONTEND_DESIGN.md` Â§7. Built areas: public home/catalog/PDP/shops/cart/checkout/payment/auth/static, customer account/orders/wishlist/notifications/complaints, seller onboarding/dashboard/products/orders/earnings, admin dashboard/sellers/products/orders/payments/refunds/payouts/settings/content.

## 9. Environment and how to run

- `npm install`, then `cp .env.example .env.local` and fill values. Backend default `http://localhost:5000`; use `API_INTERNAL_URL=http://127.0.0.1:5000` (IPv4).
- `npm run dev` â†’ `:3000`; one supervised API on `:5000`; `:3100` stays off.
- Production build into a throwaway dir: `NEXT_DIST_DIR=.next-prod npm run build`; do not delete `.next` while the dev server runs.
- Public env: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_REALTIME_URL`, `NEXT_PUBLIC_DEFAULT_LOCALE`, `NEXT_PUBLIC_SUPPORT_PHONE`, `NEXT_PUBLIC_SUPPORT_EMAIL`. Server-only: `API_INTERNAL_URL`, `BFF_SHARED_SECRET`, `BACKEND_TIMEOUT_MS`, `GATEWAY_MAX_BODY_MB`, `REVALIDATE_SECRET`, `SITE_ORIGINS_EXTRA`.
- Production builds reject localhost/plain-HTTP `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_REALTIME_URL` in both `src/env/client.ts` and the prebuild check. The isolated `:5001`/`:3002` stack sets `NEXT_PUBLIC_TEST_STACK=1` in `scripts/run-test-frontend.mjs`; never set it on Vercel/Render production.

## 10. Customer-facing rules (current)

- **Digits:** Latin (0-9) in every locale, including bn. Use the shared formatters; never use a Bangla numbering system. Taka sign precedes the amount.
- **Auth entry:** `/login`, `/register`, `/register/seller` are guest-only; valid sessions redirect to a sanitized relative next/callback/returnTo or role home. Stale cookies clear through `/auth/continue`.
- **Product card:** image, name (2 lines), price, rating row; no shop name. Rating row sits under the price on every variant; count > 0 shows one filled marigold star + one-decimal average + `(count)`; count = 0 shows a muted outline star + "No reviews yet" with the same reserved height and a localized aria-label.
- Demo data: `npm run db:seed:demo:reviews` (cleanup: `npm run db:seed:demo:reviews:cleanup`).

## 11. Known issues and next steps

- Performance (2026-11-21 programme): home LCP medians now **2.86/2.39 s at 390 bn/en** and **2.87/2.87 s at 1440** (was 3.50/3.21 and 4.66/3.16); catalog 390 is **2.51/2.44 s**. Home render delay is ~1.2-1.6 s (hydration), English fonts are 51.6 KB after the Taka/Latin isolation; Bangla is 198 KB. `/products` warm p50 is 356 ms. PDP/cart/checkout image/text LCP still depends on Cloudinary TTFB (0.4-4 s observed) and is the next external bottleneck. Full before/after table and candidate log: `design/performance.md`.
- Catalog/PDP LCP images: first four catalog cards use `priority`; PDP gallery already uses priority/responsive sizes. Do not add more priority without measuring; Cloudinary variant cold-start dominates desktop catalog noise.
- Seller/admin consistency pass (page shell) deferred.
- Real product/category photography is still owner-supplied data; never fabricate or hotlink.
- Settings Playwright specs need the isolated `:5001`/`:3002` stack and an admin password; never run them against dev settings.
- Admin notification/content data can be repetitive in seed; that is data, not UI.

## 12. Documentation

- UI docs: `design/audit.md`, `design/performance.md`, `design/typography.md`, `design/cart-checkout.md`, `design/DIRECTION.md`, `design/MASTER.md`, `testing/live-log.md`.
- Backend contracts: `backend/docs/payments/`, `backend/docs/settings/`, `backend/docs/auth/`, `backend/docs/api/`, `backend/docs/testing/`.
- Single logs: `backend/docs/progress.md`, `backend/docs/decisions-log.md`. Append; do not create new progress files.

## 13. Money-path session (2026-11-18)

- Cart and checkout first paint is now server-rendered from the session cookie (`features/cart/server.ts`); client queries are seeded with that data and the district quote refreshes in place. Cart/checkout CLS measured 0.004-0.011 (target <= 0.1) and checkout LCP 1.83-1.99 s on the production/Slow-4G method. Details and the remaining render-path cost are in `design/performance.md`.
- Shared `<PasswordInput/>` (`components/ui/password-input.tsx`) is the only password field: FormField routes `type="password"` through it, the admin settings re-auth dialog uses it directly, and `tests/password-input-guard.test.ts` blocks raw password inputs.
- Clickable cards use the shared `lib/focus-ring.ts` utilities: keyboard-only rings (`:focus-visible` / `:has(a:focus-visible)`, inset so rails cannot clip them); `:focus-within` is not used on cards.
- Settings specs run on a production isolated stack (`:5001` API, `:3002` production frontend) via `backend/scripts/test-stack.ps1 start|stop|status|seed`; see `testing/live-log.md`.

## 14. Part 4 settlement UI (2026-11-19)

- Seller wallet replaces the old earnings screen at `/seller/earnings`: Available/Pending/On hold/
  Total withdrawn/COD dues, per-order release dates, transactions with type filter, payout profile,
  withdrawal dialog. Nav label is ï¿½Walletï¿½.
- Buyer order detail shows the snapshot return window, ï¿½Report a problemï¿½ and (when enabled)
  ï¿½Everything is fineï¿½ early release with a consequence dialog. Older delivered orders without a
  snapshot show a legacy-settled note.
- Admin: new `/admin/withdrawals` pay/reject queue, money-decision panel on complaint detail with
  order summary/evidence lightbox, settlement block + breach banner on reconciliation, dashboard
  queue counters, nav badges for disputes/withdrawals.
- Money is always rendered with `<Price>` (taka before amount, Latin digits); the test-stack stack
  language uses the existing tokens. No new dependencies.
- Shared header mobile padding/gaps were reduced so authenticated 360 px pages no longer overflow.
- Verification: `e2e/part4-settlement.spec.ts` (1/1, includes axe + 360 overflow) on the isolated
  production stack; `payments-advance.spec.ts` 12/12; Vitest 68 passed/1 skipped; typecheck, lint,
  production build green. Full report: `docs/testing/part4-live-report.md`.
- Known gaps: admin destination reveal is impossible with the masked API contract; dispute list
  seller/age/amount filters need API fields; forced reconciliation breach not created live;
  test-stack realtime still targets `:5000` (existing env issue).

## 15. Part 4 closing pass (2026-11-19)

- Admin withdrawal destination: masked until ï¿½Show payout detailsï¿½; password re-auth, copy, 60 s
  auto-hide/close, no cache. Endpoint contract in `backend/docs/payments/api.md`.
- Dispute filters (seller/age/amount/status) wired to the server; stale decision tabs show a conflict.
- Legacy ledger/order explanation and reconciliation help text added bn/en.
- Part 4 specs are independent (`e2e/part4-*.spec.ts`), including destination, filters, rejects,
  validation, multi-shop refund, window and permissions. Full report:
  `docs/testing/part4-live-report.md`.

## 16. Upload/banner follow-up (2026-11-19)

- Home banners now reference the owner-provided WebP files (anner-1..3 and mobile variants); a Vitest guard fails if a banner path is missing from public/.
- Admin Settings has an Image storage health card that calls POST /admin/uploads/storage-check (tiny upload, HEAD, delete).
- Production builds require NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME; the build fails early if it is missing.
- Storefront product/category images already use the custom Cloudinary loader; no loader change was made in this pass.

## Navbar, session dialog and cancellation (2026-11-23)

- **Navbar root causes (verified):** the storefront header lived behind the root cookie-locale Suspense whose fallback was a full-page spinner; every control also waited on the client-only `/auth/me` (`isLoading` placeholders), and the language toggle did a full `window.location.reload()`. A slow/failed `/auth/me` therefore produced a blank header, late icons and a 20-24 px shift; the toggle remount reproduced it on every switch.
- **Fix:** the root fallback now reserves the real header shape; the server reads the non-sensitive session hint and `AuthProvider` exposes `hasSessionHint` so signed-in chrome gets 44 px placeholders (bell included on mobile) and guests get the login action immediately; the mobile bottom nav uses the hint too. The bell stays visible while unread data loads, and cart/unread failures do not hide other controls. The locale toggle writes the cookie and soft-refreshes with `useTransition`; the header, URL and scroll remain.
- **Toggle size:** 68x44 px outer touch target with a 36 px track and two 30x30 px perfect circles (was 80x44 with 32x36 and 40x36 ellipses).
- **Session dialog:** still one dialog per tab (first-open wins, server rewrite re-opens after a manual public dismiss), but it contains no form. Primary "Log in again" → `/login?returnTo=<path+search>&reason=session-expired`; "Go to home" and a public-only Dismiss remain. Login clears the query cache and does a full document load to `returnTo`, so a different account never keeps previous data and server-rewritten routes re-render. Detection, single-flight refresh, 5 s burst suppression, cross-tab broadcast and proxy guards are unchanged.
- **Cancellation/cart:** no backend cancellation path writes a cart (customer, seller, admin, expiry, late-payment reinstatement); the only cart mutation is checkout deleting purchased lines. Cart rows are independent of order status. Added e2e coverage for expiry, customer cancel and admin cancel; a real-Chrome cancel left a cart line added after checkout untouched. See `backend/docs/progress.md` and `backend/docs/testing/baseline.md`.

- Dashboard completion (2026-11-23): the reference image at `docs/reference/dashboard-reference.png` was reviewed; rating gauges were added to admin/seller ratings and the rest of the reference's bento/level patterns were deliberately not copied (no equivalent real metric; PlantHaat tokens/radii kept). Dashboards and order/complaint lists now stream the PageHeader immediately and load data inside Suspense with sized skeletons (`DashboardFallback`/`ListFallback`), fixing the H1 LCP (admin 4.68 -> 2.32 s). Orders KPI money uses `xl` so an after-load price is not the LCP; complaints/seller orders have readable header descriptions. Products/sellers/users/advance-payment/refund list pages gained the shared server-prefetched health strips; other list/detail pages retain their tables/forms/actions (no fake charts). Seller mobile is 4,605 px (from 4,790) after merging Shop/Quick links and a shorter trend. The payout-account form validates BD mobile numbers for bKash/Nagad inline. Full results and the 7-run table: `design/performance.md`.


### Role-aware auth prompts (2026-11-24)

- **Two prompt modes, one dialog.** `expired` means a real session ended; `required` means a first-time guest asked for an authenticated action. The latter is "Login required" with a **Log in** link; the former keeps "Your session has expired" with **Log in again**. Both reuse `/login` and carry `returnTo` plus `reason=session-expired|auth-required`; there is no embedded form.
- **Role/session state.** `lib/auth/session-state.ts` keeps a non-sensitive `ph_session_state_v1` UX record (guest/authenticated/expired + role) and the `ph_session_expired` cookie. `AuthProvider` updates it on login/me/logout; `refresh.ts` marks expired only when a prior session existed. Authorization remains server-side.
- **Guest browsing stays quiet.** `/auth/me` 401 on a public page marks "expired" but does **not** broadcast; realtime/background requests do not prompt a customer. Admin/seller background failures may prompt; protected routes and user mutations can prompt. Guest public pages show nothing.
- **Checkout.** Guest cart checkout opens Login required; a previously expired customer's cart/checkout shows Session expired. Guest cart merge now runs **before** the auth cache publishes the user, so AuthEntryGuard cannot navigate to checkout before the cart reaches the server. Direct `/checkout` for a browser with `ph_session_expired` renders the expired dialog at the same URL; a first-time guest gets the login page with `reason=auth-required`.
- **Proxy.** A dead refresh still rewrites to `/session-expired` at the same URL and sets `ph_session_expired`; no-cookie requests with that marker do the same instead of a plain login redirect. A live protected request clears the marker. Direct `/session-expired`/login returnTo falls back to `/` to avoid loops.


### Tabs, order filters and password policy (2026-11-24)

- **Tab root causes:** `AnimatedTabs` kept visited panels mounted with `forceMount` but never hid the
  inactive ones, so old content stacked under/over the active tab. Its mobile `mask-image` also faded
  the first/last labels and the active pill. The shared shadcn `TabsList` was `w-fit` with no
  overflow and 32 px high. Fix: inactive panels are `data-[state=inactive]:hidden`; the mask is gone
  (horizontal scroll + hidden scrollbar remains); the animated trigger is 44 px high with a 44 px
  active pill, 12 px padding and a 52 px strip. The indicator now uses measured `left` + `width`
  (not `scaleX`) and a ResizeObserver tracks badge/font width changes. Verified no clipping/overlap at 1440/1280/768/390/360, one visible panel only.
- **My Orders:** `/orders` now uses the lifecycle tabs Completed (default), All, Pending, Confirmed,
  Packed, Shipped, Cancelled, Partially cancelled and Failed delivery. Backend `overallStatus` filter
  matches the computed `computeOverallStatus` (including PARTIAL) and keeps accurate `meta.total`.
  `GET /orders/status-counts` returns one grouped aggregate for all tabs; badges are actual per-customer
  counts, the All count is the sum, and the endpoint is authorized/validated. Counts refresh after
  cancellation and checkout.
  Each tab has its own infinite query, specific empty state and active count; detail/payment actions are
  unchanged. URL `?status=` is synced by `AnimatedTabs`.
- **Password policy:** min 8/max 72 + lowercase + uppercase + number + special (`[^A-Za-z0-9\s]`) on
  register, register-seller, reset, change and admin-create; login is untouched so existing accounts
  still authenticate. `FormField passwordPolicy` adds an accessible info popover and live missing-only
  warnings; valid state is a small success line. The guest cart merge still happens before auth UI.


### 2026-11-25 seller CTA, PDP, delivery conditions and wallets

- **Seller CTA:** a desktop (`xl+`) ghost "Become a seller" link in `SiteHeader` and a descriptive CTA in the footer brand column, both hidden for SELLER/ADMIN. Both link to the existing `/register/seller`; after registration the form now performs a full navigation to `/seller/apply` without a router refresh, so the proxy cannot bounce the new seller to the dashboard before onboarding.
- **PDP:** removed `DeliveryEstimator` and the district/charge request entirely; Delivery & Returns keeps dispatch/returns copy only. The outer section nav is URL-driven for Reviews/Q&A (`?tab=qa`), syncs with the inner engagement tabs, has a real Q&A target, and only one outer/active state is shown. Q&A no longer prints a false `(0)`.
- **Delivery conditions:** seller page `/seller/delivery-zones` now presents exactly **Inside Dhaka** and **Outside Dhaka** cards (charge, free threshold, ETA, COD/Advance/both, active). The API creates/updates condition rows; legacy district zones stay server-side for historical data only. Checkout derives the condition from the address district (`District.insideDhaka`) and disables methods not allowed by every shop; backend enforces the same.
- **Wallets:** admin payments settings now expose Rocket and Upay alongside bKash/Nagad; checkout/advance labels are provider-aware. This is manual sender-number/TrxID verification (no gateway SDK), so Rocket/Upay only appear when an admin enables them with a receiving number.

### 2026-12-01 Session prompt rules and expiry root cause (Part 1)

- **Audience rules now supersede the earlier role-aware prompt text.** Admin and seller get the
  session-expired dialog anywhere inside `/admin` or `/seller`. A customer never gets that dialog
  while browsing or using account pages: public pages quietly become logged out, and protected
  customer pages redirect to `/login?returnTo=<path>&reason=session-expired` with the inline notice.
  The only customer dialog is at `/checkout` and `/checkout/payment/*`, where login returns to the
  same checkout/payment page. A guest is quiet except at checkout or a protected route.
- **Earlier root cause (2026-12-01) of a roughly-30-minute popup:** the realtime server intentionally closes a socket
  after `REALTIME_MAX_AGE_SECONDS` (default 900) with `session:revoked { reason: "reauth" }`; the
  per-user connection cap uses the same event with `connection_limit`. The client treated every
  `session:revoked` as a dead refresh session and broadcast `session:expired`. A 45-minute real
  Chrome soak with two tabs and default lifetimes plus an accelerated short-TTL soak now complete
  with zero dialogs, zero login redirects and zero auth-refresh failures. A real revocation still
  opens the prompt.
- **Refresh is fail-soft.** Only `INVALID_REFRESH_TOKEN`, `SESSION_EXPIRED`,
  `REFRESH_TOKEN_REUSED` and `ACCOUNT_SUSPENDED` end a session. Network errors, timeouts, 429, 5xx
  and a 401/403 without one of those codes keep cookies and state, retry with backoff, and never
  open the dialog. The shared classifier is `lib/auth/refresh-outcome.ts`.
- **Dialog containers and history:** admin categories, seller products and seller payout accounts
  open from URL state (`?category=`, `?product=`, `?payout=new`). Opening pushes one entry; Back
  closes; Forward/reload reopens; Cancel/save uses `replace` for the clean list. Old
  `/seller/products/new` and `/seller/products/:id` links redirect into the same dialog. Product
  and category dialogs are full-screen on phones with a sticky Save/Cancel footer.
- **Back navigation:** list filter/tab updates use `replace` (admin/seller lists, catalog filters,
  `AnimatedTabs`); detail navigation remains `push`. The navigation Playwright suite covers
  category/product dialogs, list filters and customer order tabs.

### 2026-12-01 Product kinds (Part 2)

- **Registry-driven seller form.** The seller product dialog reads `GET /product-kinds` and renders
  the product- and variant-level fields for the selected category's kind. Common fields stay
  (name, Bangla name, description, tags, delivery weight, extra charges); the plant-only care and
  pet-safe fields and the old "indoor" toggle are gone. "Sold with a pot" reveals the pot fields.
- **Kind-aware variants.** Variant rows add the kind's fields (size/height/pot, pack size, material,
  colour, dimensions, net weight) with unit selectors. The variant name is built from the entered
  fields when left blank, and the PDP/cart show that name. Unit values are normalised by the server.
- **Category kind UI.** The admin category dialog has a Product kind select with an explanation and
  a badge in the list. Categories returned by `/categories` carry `productKind`, and the seller
  form uses the category to pick the kind.
- **PDP.** Plants keep the care-guide cards; every other kind shows a localised Specifications
  table built from the stored attributes with units and hidden empty values. Catalog light,
  difficulty and pet-safe filters show only while browsing plants (or all categories).
- **i18n and accessibility.** New `productKinds.*`, `admin.categories.kinds` and content spec keys
  in bn and en, with a humanised fallback for any missing field label. The field labels use real
  `<label>` elements, selects are native, and switches keep their ids.
- **Tests.** Frontend typecheck, lint (0 errors), encoding and message-coverage pass. The registry
  and server validation are covered by backend unit and e2e tests; Playwright per-kind browser
  coverage is listed as a known gap (the isolated stack was not rebuilt in this session).

### 2026-12-01 Compare price and static placeholder (Part 3)

- **Optional compare price.** The seller variant form labels the field "Original price (optional)"
  with help text. An empty or zero value means no discount; the server rejects equal or lower values.
  Cards and the PDP show the struck-through price plus a `−N%` badge only when the server-validated
  compare-at is greater than the selling price; the badge is calculated by
  `lib/format/discount.ts` and hidden otherwise. Cart and checkout show only the selling price.
- **Static placeholder.** `public/placeholders/plant-placeholder.webp` is the one fallback. Demo/seed
  placeholder URLs (`/images/product/`, `/images/category/`, `/images/shop-logo/`, `picsum.photos`)
  are treated as "no image" by `resolveImageSrc` in `lib/images/cloudinary-loader.ts`, so
  `PlantImage` serves the static file and makes no Cloudinary request. Seller list thumbnails use the
  same resolver. Real uploads still go through Cloudinary.
- **Cloudinary public variable.** `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` is public by design: it appears
  in every public image URL and the browser loader/Next remote patterns need it. The API key and
  secret are server-only; the `.next-test` client bundle contains neither. `.env.example` explains
  this in two sentences.
- **Tests.** `discountPercent` and `resolveImageSrc` unit tests, encoding and message-coverage pass.
  The backend covers compare-price validation and placeholder normalisation by unit and e2e tests.
  Playwright browser checks for the badge and the no-Cloudinary-request placeholder remain a known
  gap because the isolated `:3002` stack was not restarted in this session.

### 2026-12-02 Closing pass: live browser verification

- **Real browser run.** Rebuilt `.next-test` from the latest code, reseeded the test DB and restarted
  the isolated `:5001`/`:3002` stack. Real Chrome at 1280 and 360, en and bn, with axe, overflow and
  console checks.
- **Bugs found and fixed:** the seller category select could stay blank when the category list loaded
  after the form (the skeleton now renders after all hooks and before the form); the PDP showed raw
  `productKinds.*` keys for free-text attribute values in production (missing-message keys now fall
  back to the humanised value); the admin/seller dead-session rewrite could bounce to `/login` when
  the role was already cleared (panel paths now keep the dialog, and `/session-expired` is never
  re-redirected); the seller header no longer calls the customer-only cart endpoint (403 console
  noise).
- **Kind-change warning.** Changing a product to a category of another kind shows a visible warning
  that the old kind's fields are removed on save.
- **Playwright:** `product-kinds` **9/9** (plant with/without pot, round/rectangular container and
  cm/inch, soil, fertilizer, tool, seed, kind-change warning, activation blocked, PDP care vs
  Specifications, plant-filter gating, axe/overflow/console at 360, bn labels); `product-display`
  **6/6** (discount and no-discount PDP/card, cart/checkout no discount, equal/lower rejection,
  static placeholder with zero Cloudinary requests, axe/overflow); Part 1 sessions/dialogs **23
  passed / 1 skipped** (the skipped transient-refresh test cannot intercept the BFF's server-side
  refresh; covered by unit tests).
- **Full suites:** backend e2e **31 suites / 268 passed / 2 skipped** in four slices; backend unit
  **56 / 381**; frontend Vitest **36 files / 139 tests** in two slices; typecheck and lint green
  (0 errors, 13 pre-existing warnings); `.next-test` build and bundle budget green. Accelerated
  two-tab real-Chrome soak at `REALTIME_MAX_AGE_SECONDS=60` ran **10 minutes** with zero dialogs,
  redirects, refresh auth failures or page errors. The default 35-minute soak was not run.

### 2026-12-02 Unset kinds, dialog shell and required markers

- **Unset versus GENERIC.** `Category.productKind` is nullable; unset shows a notice and a minimal
  name/description/price/images form in the seller dialog, with no kind fields. Explicit GENERIC
  keeps only the generic fields. The admin categories page warns per row, and a "Suggest kinds"
  dialog proposes a kind from en/bn name keywords, lets the admin revise it, and applies it through
  the audited update path.
- **Fixed a real attribute-loss race:** when the category list mounted after the product form, the
  initial kind resolution cleared the product's saved attributes; the form now only clears on a
  genuine kind change. The PDP no longer shows raw `productKinds.*` keys for free-text values.
- **Dialog shell.** `DialogBody` makes the header/close and the footer fixed while only the body
  scrolls (mobile full screen); the close button stays visible at the bottom of a long form. Opening
  paints the local shell first and defers the URL push; the form mounts with a skeleton then heavy
  sections; hover/focus prefetches the product; reduced motion disables the animations.
- **Measured performance:** dialog open **415 ms** at 4x CPU after the fix (2.8 s before); the
  **150 ms target is not met** because the seller list re-renders with the dialog. The timing test is
  `fixme`; the close-button-visible tests pass at 360 and 1280. Closing/URL sync was moved out of the
  critical path.
- **Required markers:** shared `FormField` star + sr-only "required" + `aria-required` and a form
  legend, applied to product (including kind-registry fields) and category forms. Other forms and a
  global field-ownership guard are not done.
- **Tests:** `product-kinds` **11/11** (including unset/explicit GENERIC, admin suggestions, required
  markers), `product-display` **6/6**, `dialog-performance` close-visible **2/2**; backend e2e
  **31 suites / 268 passed / 3 skipped**; backend unit **56 / 381**; frontend Vitest **37 files /
  142 tests**; typecheck/lint/secret/guard, build and bundle green.
- **Not done:** remaining dialog conversions (commission rules, announcements, holidays,
  banners/highlights, delivery conditions, courier claims), the global required-field guard, the
  default 35-minute soak. Dev database not migrated (owner applies `20261202120000_category_kind_unset`).

### 2026-12-04 Closing pass: one delivery form, remaining dialogs, mini-form markers

- **Delivery conditions.** `/seller/delivery-zones` is one form with one Save for Inside and Outside
  Dhaka; each section keeps payment mode, ETA, free-delivery and active controls. Payload and
  validation are unchanged.
- **Dialogs.** Commission rule edit, courier claim notes and courier pickup defaults now use the
  URL-backed shell (`?commissionRule=`, `?courierClaim=`, `?courierPickup=`). The admin courier
  claims tab stays mounted for direct URLs; `useUrlDialog` defers the history push by 50 ms.
  Announcement/banner/holiday/commission dialogs paint the shell first and mount the form one frame
  later. `dialog-performance` covers the four admin add dialogs and the courier claim dialog at
  1280/360 and all are under 150 ms at 4x CPU.
- **Required markers.** Seller/admin order transitions, complaint and review reply mini-forms and
  courier claim notes now show the legend and `RequiredMark`; the guard test has a mini-form list.
- **Cart CLS.** The cart reserves the Dhaka thana row while address/district data resolves and
  treats the first district-scoped refetch as pending, removing the 0.126 shift (now ~0.061).
- **Specs.** `cls.spec.ts` uses the test-stack buyer; `seller-panel.spec.ts` uses the shared test
  stack base URL/account, so both run instead of failing on demo-only data.
- **Run:** frontend typecheck green; lint 0 errors/12 warnings; Vitest 41 files/154 tests; `.next-test`
  build and bundle green; Playwright `dialog-performance` 6/6, `navigation-dialogs` 9/9,
  `courier` 2/2, `cls` 4/4, `refund-workbench` 4/4, `seller-panel` 5/5, product regression 25/25.
  Backend e2e 32 suites/279 passed/3 skipped; backend unit 57/385. The focused `delivery-quote` case
  hit four pre-existing local-upload `/_next/image` 400s after the product editor uploaded images;
  delivery zones were covered by `seller-panel` instead.

### 2026-12-05 Seller onboarding Part 1 (A/B): zones removed, shop delivery, fewer questions

- **No seller zones.** `/seller/delivery-zones` redirects to `/seller/shop`; the seller nav,
  dashboard link, apply step and `seller.zones` message namespace are removed. A Vitest guard
  (`tests/no-seller-zones.test.ts`) fails if seller copy mentions delivery zones/conditions or the
  namespace returns.
- **Shop-level delivery.** Shop settings now has accepted payment methods (COD/Advance, at least one)
  and seller-funded free delivery above a minimum order in the existing single Save. Cart/checkout
  already consume `codAllowed`/`advanceAllowed` and free-delivery fields, now sourced from the shop
  fields. ETA comes from admin courier-lane settings (1-2 city, 2-3 neighbour, 3-5 other).
- **Fewer questions.** Register-seller and application payloads no longer send `businessName`; the
  shop name is the single name. The wizard is You and your shop / Documents / Payout / Review.
  Personal phone/address and shop phone/address are separate and both shown in Review. NID front/back
  are required; other documents optional.
- **Gap.** The shared upload control and raw `type="file"` guard (B4) were not built; the two
  sub-forms inside the merged step still have separate Save buttons. Parts 2-3 were not run.
- **Run:** frontend typecheck; lint 0 errors; Vitest 41 files/154 plus the new zone guard; encoding
  and message coverage; `.next-test` build and bundle; real Chrome `seller-panel` 5/5 (bn/en 360/1280,
  axe/overflow) and the delivery-quote seller shop/redirect case. Backend 57/385 unit and full e2e
  32 suites / 281 passed / 3 skipped effective (one courier flake passed on rerun).

### 2026-12-05 Seller onboarding Part 2 (C/D): unverified gate, role rules, purchase rules

- **Unverified seller shell.** The seller layout renders a blurred placeholder + non-dismissable
  status dialog until `sellerStatus === APPROVED`; approved-only page children are not mounted, so
  no seller products/orders/dashboard requests are made. Nav items are locked non-links except the
  application; log out/browse store remain. DRAFT/PENDING/REJECTED/SUSPENDED copy and actions are
  localized. Only DRAFT is covered by Playwright.
- **Error mapping.** `QueryError` accepts `error`, maps known codes and hides retry for non-retryable
  4xx; 13 list callers now pass the error.
- **Redirects.** `roleAwareReturnTo` keeps admin/seller `returnTo` inside their own panel; login form
  and proxy use it. Customer behaviour is unchanged. The shell already links store ↔ dashboard.
- **Purchase rules.** Admin sees an “Admin preview” notice and disabled PDP/wishlist purchase
  controls; server returns `ADMIN_CANNOT_PURCHASE`. Sellers can buy other shops but the PDP disables
  their own shop and the server returns `OWN_SHOP_PRODUCT_NOT_ALLOWED`.
- **Addresses.** Checkout selects/defaults a saved address, allows another and adding one, and now has
  “Set as default”.
- **Run:** frontend typecheck; lint 0 errors/15 warnings; full Vitest (28/108 + 15/51); encoding and
  message coverage; `.next-test` build and bundle; real Chrome `auth-redirect` 6/6,
  `seller-unverified` 2/2, `access-control` 8 passed/1 skipped, `admin-preview` 1/1. Backend
  57/385 unit; full e2e 32 suites / 285 passed / 3 skipped.
- **Gaps:** PENDING/REJECTED/SUSPENDED browser cases and approval-refresh, admin review/Q&A/complaint
  form disabling (server still blocks), and seller-panel was not rerun after the shell change.

### 2026-12-05 Seller onboarding Part 3 (E): payout providers

- **Four providers.** bKash, Nagad, Rocket and Upay replace the old bKash/Nagad/Bank selectors on
  seller payout accounts, wallet withdrawal/profile, admin manual payouts and labels. A shared
  `src/lib/payout-methods.ts` mirrors the backend list.
- **Legacy bank.** Bank accounts still render as “Bank (no longer supported)”, remain deletable and
  cannot be selected for new accounts/withdrawals. Historical rows are not rewritten.
- **Validation.** bKash/Nagad/Upay use the BD mobile rule; Rocket accepts 11 or 12 digits (flagged
  for owner confirmation). Admin `payout.methods` toggles are honoured by wallet profile/withdrawal.
- **Run:** frontend typecheck; lint 0 errors/15 warnings; full Vitest in two slices; encoding and
  message coverage; `.next-test` build and bundle. Real Chrome payout regressions: destination
  reveal, withdrawal reject and withdrawal validation all pass. Backend payout unit 4/4 and
  settlement e2e 15/15. Full backend e2e was not rerun after Part 3 (last full: 285 passed/3 skipped).

### 2026-12-05 Seller onboarding closing pass

- **Shared uploads.** `src/components/forms/file-upload.tsx` is now the single file input/upload
  surface (drag/drop, progress, preview, replace/remove, local type/size errors). All wizard, shop,
  product, review, complaint, payment, banner, category, highlight and settings inputs use it; a
  guard test rejects raw `type="file"` elsewhere.
- **Atomic Save.** The seller wizard's You step saves personal, shop and upload fields through one
  `PATCH /seller/application/you` call. Old step components/endpoints remain for compatibility.
- **Admin review + preview.** Admin seller detail shows shop phone/address; `AdminWriteNotice`
  marks admin-preview review, complaint and Q&A write controls as blocked.
- **Approval refresh.** The seller-unverified gate polls the application, prefers server application
  status, and refreshes the session when it becomes APPROVED so the seller panel unlocks without a
  manual reload.
- **Run:** frontend typecheck; lint 0 errors/24 warnings; full Vitest 44 files/160 tests; encoding,
  message coverage and upload-guard tests; `.next-test` build and bundle budgets. Browser coverage
  for the new wizard/status/admin cases was not added in this pass.

### 2026-12-06 Email verification, ordered steps, password hint, required legends

- **Resend-ready transactional mail.** Backend MailService has a log/Resend provider switch, strict env validation, bilingual verification/password-reset text+HTML, and registration reports whether delivery was accepted while still creating the account. Tests never call the real API.
- **Email-first seller onboarding.** The wizard is five strictly ordered steps (personal, shop, documents, payout, review). Email verification gates the screen and every mutating endpoint; the server owns step completion and returns `EMAIL_NOT_VERIFIED` / `PREVIOUS_STEP_INCOMPLETE`. The URL uses `?step=` so direct links and Back/Forward clamp to the allowed step. Payout is explicitly continued or skipped and survives rejection.
- **Shop copy and review.** The field is labeled "About your shop" with a 500-character counter/helper; the admin seller review also shows the shop description.
- **Password hint.** The shared password-policy popover opens on hover and keyboard focus for fine pointers and toggles by tap for coarse/touch pointers; Escape and outside taps close it.
- **Required markers.** The "* required" legend is removed from every form and deleted from the component/messages; each required field keeps the shared star, visually hidden "required" text and `aria-required`. The guard test now checks the star and asserts no legend remains.
- **Admin preview.** Cart checkout, checkout placement and refund requests also show the admin-preview notice and disable writes.

- **2026-12-06 verification (actual):** typecheck green; lint 0 errors; full Vitest 44 files / 160 tests; encoding/messages/required guard green; .next-test build and bundle budgets green. Real Chrome on :3002: password-policy **3/3** (hover/focus/Escape, touch tap/outside, no legend/aria-required) and email-gated wizard **4/4** (en/bn at 360/1280, including NID uploads, payout skip, admin approval). Not run: seller PENDING/REJECTED/SUSPENDED browser dialogs, admin seller-review browser assertion, and admin-preview cart/checkout/refund browser assertions. Hover-leave close is implemented but not asserted; hover/focus/touch/Escape are.

### 2026-12-09 Refresh-token rotation race and session-expiry fix

- **Current architecture.** The backend `/api/v1/auth/refresh` is the single rotation authority.
  Proxy, gateway and browser remain thin callers; correctness no longer depends on an in-memory
  lock spanning serverless instances. A rotated `RefreshSession` keeps an AES-256-GCM-encrypted
  successor refresh token and `successorGraceExpiresAt`; every parallel grace caller receives the
  same successor cookie, access token and role Max-Age. Reuse outside grace still revokes the family.
  Canonical contract: `backend/docs/auth/sessions.md`.
- **Cookies and failures.** Proxy/gateway use `server/set-cookie.ts` (prefer `getSetCookie()`, safe
  combined-header fallback) and always propagate the rotated refresh cookie. The gateway returns
  retryable 503 `GATEWAY_UNAVAILABLE` + `x-auth-refresh: transient` for network/timeout/429/5xx
  refresh failures instead of the original 401. `/auth/me` exposes a non-sensitive
  `x-access-token-expires-at`; the proactive timer re-arms from the server expiry and refresh
  response, not a hardcoded 10 minutes.
- **Verification.** Backend auth-sessions e2e **9/9**; backend unit **415/415**; frontend Vitest
  **166/166**; `session-refresh` Playwright **9 passed / 1 skipped** (the existing server-side
  transient-route test remains skipped); typecheck passed; lint 0 errors / 19 pre-existing warnings;
  production `.next-prod` build passed. The protected session-expiry scenario passed alone; the
  combined serial `session-expired` run still had one test-isolation/login-state failure. No
  35-40 minute soak was performed.
- **Migration/rollout status.** Additive migration `20261209130000_refresh_successor_grace` was
  applied only to the isolated `planthaat_test` DB. It is not applied to dev or production and the
  new auth code is not deployed or pushed. Apply the migration before the backend deploy; old code
  ignores the columns, so a migration-first rollout is safe. Local commits: backend `08c68ee`,
  frontend `feb4cc6` (frontend also has the earlier local realtime commit `1dcf88c`).
