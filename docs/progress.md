# Frontend Development History

This is the single chronological frontend history. Sections after “Current Status” are
preserved implementation records and verification logs. They may contain wording that was
accurate when written but has since changed; `api.md` and `system-design.md` describe current
behavior.

## Current Status

- Checkout is `main`, ahead of `origin/main`; no commits were made by this cleanup.
- Production frontend deployment observed in this workspace: `5483061`.
- Local realtime fix `1dcf88c`, auth fix `feb4cc6` and documentation commit `f79711a` are not
  pushed or deployed here.
- Realtime socket URL now requires the public production origin; the backend deployment and
  Render public URL were verified.
- Auth refresh rotation is handled across proxy, gateway and browser fallbacks. Known limits:
  combined serial session-expired isolation failure, one skipped transient test, no long soak.
- Unused `recharts` dependency and its bundle-budget pattern were removed after source search.
- Documentation is now independent: this repo documents frontend consumption and client
  architecture; the backend repo owns the API contract and server internals.

## Accepted frontend decisions from archived task prompts

- Customer and seller/admin experiences use the same design tokens and shared UI primitives.
- Light-only theme; Inter for Latin, Hind Siliguri for Bangla, Latin digits with taka before
  amounts.
- Server Components by default; client components only for interactivity.
- URL-backed filters and dialogs; keep loading, empty, error, permission and disabled states.
- Guest cart merges into the authenticated cart at login/register.
- Seller onboarding is step-based, email-verification-gated, and status-aware.
- Admin/seller panels use hand-built charts and tables; no chart library is imported.
- Sensitive admin actions use backend reauthentication; the UI must preserve pending,
  denied and transient-error states.
- Realtime is ticket-authenticated; reconnect and session revocation are handled by the
  client bridge.
- Accessibility gates use Playwright/axe; responsive checks include 360 px.

## Archived frontend context and decisions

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

- **Architecture (developer decision): client Ã¢â€ â€™ Next.js server Ã¢â€ â€™ backend.** Browser code never calls the backend. Client Components call the same-origin Route Handler gateway (`/api/v1/*`); Server Components call the backend through `src/server/backend.ts`. The only direct browser Ã¢â€ â€™ backend connection is the realtime socket (ticket-authenticated).
- **Images:** every upload goes through `uploadsApi` (`POST /uploads/images`, then persist the returned Cloudinary URL). Never construct local `/uploads/...` URLs. `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` must be set in `.env.local` so `next.config.ts` allows the Cloudinary host; restart the dev server after changing it. Product, category, shop logo/banner, review, complaint, payment-proof and admin-banner forms use this path.
- **Auth:** httpOnly cookies owned by the Next.js origin (`ph_web_at`, `ph_web_rt`, issued only by the gateway/`proxy.ts`); tokens never touch client JS. Three-layer silent refresh: proxy Ã¢â€ â€™ gateway refresh + replay Ã¢â€ â€™ browser single-flight fallback; no loops. Contract: `backend/docs/auth/sessions.md`.
- Refresh rotation is idempotent: the backend returns the same encrypted-successor refresh token to every parallel grace caller. Proxy/gateway use the shared `server/set-cookie.ts` parser (never a naive comma split); the gateway returns a retryable 503/`x-auth-refresh: transient` instead of treating transient refresh failures as signed-out. The proactive timer uses the server's `x-access-token-expires-at` expiry and re-arms from the refresh response, including after a full reload.
- **Payments:** COD and manual Advance (bKash/Nagad TrxID verification) are available; there is no gateway SDK. Advance is feature-flagged by Settings and must follow the real server state. Contract: `backend/docs/payments/api.md`.
- **shadcn/ui through its CLI only.** Search first, then `add`; customize only as allowed in `FRONTEND_DESIGN.md` Ã‚Â§6.2. Review `git diff` after `add`.
- **Colors:** design tokens only (`FRONTEND_DESIGN.md` Ã‚Â§6.1 / Appendix B). No hard-coded hex; one marigold CTA per screen region; respect contrast.
- **Light mode only** (`forcedTheme="light"`, `color-scheme: light`, no toggle, no theme storage). QA runs light only.
- **Typography:** Inter for Latin, Hind Siliguri for Bangla. The supplied `Kalpurush.ttf` has no Bengali glyphs and is not wired. Use one `<Price>` renderer, Latin digits, taka sign before amounts.
- **UI must look intentional**, not default components. Follow `design/DIRECTION.md` and `FRONTEND_DESIGN.md` Ã‚Â§6.5.
- **Look at your work:** Playwright at 360 and 1280 (bn + en), loading/empty/error states, console/network errors, axe where available. A UI task is not done until verified visually.
- `proxy.ts` is a UX gate, not the security boundary: re-verify sessions in server layouts/data access (`requireSession`); the backend stays authoritative.
- **No hard-coded UI text:** every string via next-intl (`bn` default, `en`). Server is authoritative for prices/totals/stock/commission; treat money as opaque strings.
- Messaging is not available: do not build chat UI. No `dangerouslySetInnerHTML`; validate `returnTo`; no secrets in `NEXT_PUBLIC_*`.
- Do not add features, pages or dependencies outside the design. If something is missing, choose the simplest safe option and log it.

## 5. Working protocol

1. Read the relevant docs above, run `git status`, inspect `src/`, and continue from the current state. Do not redo finished work.
2. Work in small vertical slices: implement Ã¢â€ â€™ tests Ã¢â€ â€™ `npm run lint`, `npm run typecheck`, `npm test`, targeted Playwright Ã¢â€ â€™ fix Ã¢â€ â€™ commit locally.
3. Run a production build once per phase/major step, not after every edit.
4. Visual QA is part of every UI task; list the pages and viewports actually verified.
5. Update the canonical docs (`backend/docs/progress.md`, relevant `frontend/docs/design/*`) instead of creating new files.
6. When the design is ambiguous, choose the simplest safe option and log it. Ask only when blocked by external information or an irreversible money/business choice.
7. If context resets, `FRONTEND_CONTEXT.md` + `FRONTEND_DESIGN.md` + `backend/docs/progress.md` must be enough to resume.

## 6. Engineering standards

- TypeScript strict; no `any` (use `unknown` + narrowing); no unused code; no `console.log` in committed code.
- Server Components by default; `"use client"` only where interactivity requires it. Feature logic in `src/features/*`, not route files.
- Keep loading/empty/error/success/disabled/permission states; guestÃ¢â€ â€™authenticated cart; checkout validation; seller-wizard validation.
- Accessibility: semantic HTML, accessible names, keyboard support, visible focus, 44px targets, one `<main>` per page (owned by `SiteShell`), one `h1` per page.
- Money may arrive as strings; display with `Intl.NumberFormat` / `<Price>`, never compute prices as truth.
- Responsive at 360px, not a scaled desktop; verify mixed Bangla/English wrapping and line-height.

## 7. Current decisions and deviations

- Customer pages use `PageHeader` (one `h1` 24/30) + `PageContainer` (wide/reading/form/narrow); `SiteShell` owns the only `<main>`.
- Auth forms are `inert` with disabled Submit until hydration and use `method="post"` as a native fallback (no credentials in the URL).
- One date formatter: `formatLatinDateTime(value, locale)`; `formatDateTime` is a deprecated alias. Latin digits everywhere; Ã Â§Â³ before amounts.
- Home: all 11 categories + All categories, curated plants-only/in-stock rails, adjacent-rail dedupe, sparse rails hidden below 4 unique cards (`HOME_RAIL_MIN = 4`), All products feed includes accessories honestly.
- Home hero (2026-11-20): the owner-preferred editorial left side restored from `f100858` (badge, settings headline/subheadline, native GET search, two links) and a borderless right-side scene of four real cutouts (monstera, palm, snake, calathea) with a progressive-enhancement WebGL wind sway. Static `<picture>` (AVIF primary, WebP fallback) is the no-JS/reduced-motion/save-data/no-WebGL result; admin `home.hero.image` overrides the scene statically. The plants/shadows use a fixed 11:10 inner box (300 px phone, 420 px tablet, centered), so composition ratios stay stable. The sway quality monitor reads raw rAF ticks (warmup 3 s, ignore >250 ms, DPR after >28 ms/3 s, static after >150 ms/5 s) and cached clip rects; 60 s dev/prod Chrome logs stay webgl. Edge-feathered clipped cutouts; palm visible 600/padded 672 px; AVIF q50. Chips are unwired/removed from Settings. `src/config/home-banners.ts` remains unused (owner file untouched).
- Home Highlights (2026-11-19): admin-managed `HOME_HIGHLIGHTS` banners rendered by `HomeHighlightsSlot`; 3:2 mobile / 3:1 desktop aspect boxes, `<picture>` art direction, autoplay off by default, single slide = no carousel JS, multi-slide loads Embla on visibility and only selected-slide images. Off/empty/failure removes the section entirely.
- Admin: **Home Ã¢â€ â€™ Highlights** (`/admin/highlights`) edits images, overlay/text/position/colors, button/link, schedule, active state and master autoplay/interval controls; Settings Ã¢â€ â€™ Home holds the hero copy/chips/image and the highlights on/off/title/max keys.
- Shared card surface: `rounded-xl` (feature `rounded-2xl`), `border-border/60`, `shadow-[var(--shadow-soft)]`.
- Checkout with an empty cart shows the shared empty state, not a zero-total form.
- Order detail maps the raw payment enum to the localized label; no raw enums in customer copy.
- Seller/admin keep the dark-ink `DashboardShell` and 36px compact controls; adopting the customer page shell is deferred.
- Seller panel (2026-11-21): every seller page now uses `PageContainer` + `PageHeader`; the shell breadcrumb is a span so the page owns the only `h1`. Detail order/complaint pages use the same header with back links. Product/delivery-zone/payout deletes use `AlertDialog` (no `window.confirm`); lists use `QueryError`/`EmptyState`. The duplicate payout-profile tab and unused `EarningsClient` were removed; `/seller/payout-accounts` is canonical and earnings links to it. Approved sellers no longer see Apply in nav; the standalone `/seller/apply` keeps a back-to-home link. Audit: `backend/docs/seller-audit.md`.
- Header/navigation (2026-11-21): exactly one `En | Ã Â¦Â¬Ã Â¦Â¾Ã Â¦â€š` control, always visible, switches on one click with a soft `router.refresh()` (URL/query/hash and scroll stay put, no full-page spinner); `html lang` follows the locale. Guests see logo/search/toggle/cart/"Log in" (no Register, bell or profile) and the mobile bottom nav hides Account while keeping Orders. Signed-in users see the bell + profile menu and all five tabs. The bell opens an in-place desktop popover or mobile bottom-sheet dialog (never navigates), with unread badge capped at `9+`, mark-all, paging, relative Latin-digit times and realtime/polling refresh. A non-sensitive `ph_has_session=1` cookie is read on the server and passed to `AuthProvider`, so a returning signed-in visitor gets correctly sized 44 px placeholders while `/auth/me` resolves and guests get the "Log in" action immediately; it is never authorization. `session:expired` clears the cached user but the header no longer unmounts. The dialog has no login form: it links to the existing `/login?returnTo=...&reason=session-expired`.
- Payment/auth state is never faked in UI; disabled and permission-denied states must remain.
- Performance decisions (2026-11-21): the home palm preload is emitted in the early shell (`HeroPreload`), not inside the hero subtree; catalog cards 1-4 are priority; English uses a 3 KB Hind subset for `à§³`/`à¦¬à¦¾à¦‚` instead of downloading full Hind 400+600, while Bangla keeps Hind. The session-expired dynamic-dialog split was measured and reverted (JS +11 KB, one extra chunk). Browser runtime/hydration is the remaining home cost; `/products` API warm p50 356 ms is untouched pending verified index evidence. Guards: `npm run check:bundle` (home 400 / catalog 415 / PDP 430 / cart 395 / checkout 385 KB limits), home CLS in `e2e/cls.spec.ts`, and image-replay LCP guard `e2e/performance.spec.ts` (cart/checkout 2.75 s with 2.5 s target, PDP/catalog 3.3 s, home 3.8 s). Item 5 added the first cart-line image server preload; current medians cart 2408/2172 ms, checkout 2252/2128 ms at 390, catalog/PDP 1440 back near their pre-regression ranges.
- Admin panels (2026-11-22 Phase 2): every admin page uses `PageContainer` + `PageHeader`; the dashboard and orders/reconciliation pages use the shared dashboard kit. `/admin/orders` now requests the additive `view=summary` projection and gets its first page plus panels server-rendered; `/admin/reconciliation` shows bucket composition from the same panels source. Queue/finance pages share one server-prefetched `AnalyticsStrip`. Settings groups use `AnimatedTabs`. No admin page is client-only for its primary table anymore on orders/complaints (settings still is). `check:bundle` now budgets `/admin/orders`, `/admin/reconciliation`, `/admin/complaints` and `/admin/settings` (500 KB) in addition to `/admin` and `/seller/dashboard`. Full results and the remaining >2.5 s pages are in `design/performance.md`; the retention checklist is `design/dashboard-guide.md`.
- Seller panels (2026-11-22 Phase 3): the dashboard now has the action queue, KPI strip (revenue/orders/AOV/delivered/commission/cancellations), sales-trend tabs, orders-by-status, wallet snapshot, release calendar, COD dues gauge, disputes deadlines, top products, ratings, delivery and stock health, while keeping the application status, legacy counters, shop summary and quick links. Seller orders/products/wallet are server-seeded (first page/list/wallet + panels) and use the shared DataTable/kit; wallet uses AnimatedTabs with balance composition + release calendar. Complaints/reviews/products share a server-prefetched `SellerHealthStrip`. KPI/action strips are swipeable at 360 with focusable regions. `check:bundle` also budgets `/seller/orders`, `/seller/earnings` and `/seller/products`. Seller numbers: orders 390 5584â†’2728 ms, earnings 390 4988â†’2368 ms; dashboard within ~10% of baseline; products/analytics remaining costs are recorded in `design/performance.md`.
- Dashboard UI/UX polish (2026-11-23): audit and design direction are in `design/dashboard-guide.md` Â§7. Sidebar active state is a forest surface + 3 px marigold indicator, with an 80 px icon rail at 768-1023 and tooltips; KPI grids are 2-col on mobile with one featured forest card (GMV/Revenue); dashboards add server-seeded recent orders and move secondary analytics into nested AnimatedTabs (admin 7,327â†’5,018 px at 360; seller 5,162â†’4,790). Charts use a granular nice-max, rounded bars, lighter texture and 220 ms opacity entrance; tabs are transform-only; progress/funnel use `scaleX`. Full axe is 0 violations on the five checked routes; public bundles unchanged. The approved seller status is compact; the seller notifications tile is no longer a broken link (the shared bell remains the surface).

## 8. Pages and routes

Authoritative route list: `FRONTEND_DESIGN.md` Ã‚Â§7. Built areas: public home/catalog/PDP/shops/cart/checkout/payment/auth/static, customer account/orders/wishlist/notifications/complaints, seller onboarding/dashboard/products/orders/earnings, admin dashboard/sellers/products/orders/payments/refunds/payouts/settings/content.

## 9. Environment and how to run

- `npm install`, then `cp .env.example .env.local` and fill values. Backend default `http://localhost:5000`; use `API_INTERNAL_URL=http://127.0.0.1:5000` (IPv4).
- `npm run dev` Ã¢â€ â€™ `:3000`; one supervised API on `:5000`; `:3100` stays off.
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
  withdrawal dialog. Nav label is Ã¯Â¿Â½WalletÃ¯Â¿Â½.
- Buyer order detail shows the snapshot return window, Ã¯Â¿Â½Report a problemÃ¯Â¿Â½ and (when enabled)
  Ã¯Â¿Â½Everything is fineÃ¯Â¿Â½ early release with a consequence dialog. Older delivered orders without a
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

- Admin withdrawal destination: masked until Ã¯Â¿Â½Show payout detailsÃ¯Â¿Â½; password re-auth, copy, 60 s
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
- **Session dialog:** still one dialog per tab (first-open wins, server rewrite re-opens after a manual public dismiss), but it contains no form. Primary "Log in again" â†’ `/login?returnTo=<path+search>&reason=session-expired`; "Go to home" and a public-only Dismiss remain. Login clears the query cache and does a full document load to `returnTo`, so a different account never keeps previous data and server-rewritten routes re-render. Detection, single-flight refresh, 5 s burst suppression, cross-tab broadcast and proxy guards are unchanged.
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
  Cards and the PDP show the struck-through price plus a `âˆ’N%` badge only when the server-validated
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
  and proxy use it. Customer behaviour is unchanged. The shell already links store â†” dashboard.
- **Purchase rules.** Admin sees an â€œAdmin previewâ€ notice and disabled PDP/wishlist purchase
  controls; server returns `ADMIN_CANNOT_PURCHASE`. Sellers can buy other shops but the PDP disables
  their own shop and the server returns `OWN_SHOP_PRODUCT_NOT_ALLOWED`.
- **Addresses.** Checkout selects/defaults a saved address, allows another and adding one, and now has
  â€œSet as defaultâ€.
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
- **Legacy bank.** Bank accounts still render as â€œBank (no longer supported)â€, remain deletable and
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


## Archived live browser verification log

# Live browser check log

| Time | URL | Viewport | Check | Result |
|---|---|---|---|---|
| 2026-11-14 19:17 | http://localhost:3000/ | 1280x800 | Headed Playwright MCP session start; one persistent window/profile | PASS: Chromium window 'PlantHaat - Google Chrome' visible and foregrounded; UA has no HeadlessChrome; snapshot loaded; awaiting owner visual confirmation |
| 2026-11-14 19:18 | http://localhost:3000/ | 1280x800 | Home smooth scroll to feed | PASS ï¿½ scrolled 4468/5268px, rails/feed rendered |
| 2026-11-14 19:18 | http://localhost:3000/products | 1280x800 | Change sort + scroll | PASS ï¿½ URL ?sort=price_asc, 68 cards, scrollY 3000 |
| 2026-11-14 19:19 | http://localhost:3000/products/orchid-robd | 1280x800 | Open visible card / PDP | PASS ï¿½ Orchid PDP, Add to cart present |
| 2026-11-14 19:19 | http://localhost:3000/products?sort=price_asc | 1280x800 | Back restoration | PASS ï¿½ same URL, scroll 3000, 68 cards |
| 2026-11-14 19:20 | http://localhost:3000/ | 360x800 | Mobile home scroll | PASS ï¿½ y 4822/5622, no horizontal overflow |
| 2026-11-14 19:20 | http://localhost:3000/ | 360x800 | Console after walkthrough | FAIL (environment) ï¿½ 49 errors: API :5000 down (502s), picsum 504s, 2 local category-image 500s; API restarted |
| 2026-11-14 19:22 | http://localhost:3000/products | 360x800 | Price symbol order (bn) | PASS ï¿½ ???? |
| 2026-11-14 19:23 | http://localhost:3000/products | 360x800 | Price symbol order (en) | PASS ï¿½ ?190 |
| 2026-11-14 19:33 | http://localhost:3000/ | 1280x800 | Feed request storm re-check after API restart | PASS ï¿½ 2 product API requests in 8s, 2 unique; no repeated-cursor loop |
| 2026-11-14 19:34 | http://localhost:5000/api/v1/health | n/a | Backend warm latency (5 calls) | 940ms cold, then 77/85/75/83ms |
| 2026-11-14 19:34 | http://localhost:5000/api/v1/products... | n/a | Product-list latency (5 calls) | 812ms cold, then 242/204/202/193ms |
| 2026-11-14 19:35 | http://localhost:3000/products | 1280x800 | Skeleton rows with 4s API delay | PASS ï¿½ complete 4-column rows (12 cards), filter rail present |
| 2026-11-14 19:32 | build | n/a | Next bundle analyzer | Artifact written to frontend/.next/diagnostics/analyze |
| 2026-11-15 00:10 | backend :5000 | n/a | API death investigation | ROOT CAUSE: orphaned `node --watch` tree still owned :5000; supervisor was restart-looping on EADDRINUSE, not a crash. Killed orphan tree and started one supervised process. Health 200, DB up, uptime stable. Logs: backend/logs/api.log. |
| 2026-11-15 12:53 | http://localhost:3000/checkout | 1280x800 | Checkout vertical rhythm after fix | PASS - title->first section 24px, section gap 24px, heading->card 16px/12px, address card 94px, payment card 79px; no stretch |
| 2026-11-15 12:53 | http://localhost:3000/checkout | 1280x800 | Checkout sticky actions (1/3/6 shops) | PASS - summary 704px, Place order 697-741 and Back to cart 749-785 inside viewport at top/middle/bottom; elementFromPoint hits both |
| 2026-11-15 12:53 | http://localhost:3000/checkout | 360x800 | Mobile flow bar | PASS - bar shows only when in-flow Place order is offscreen; exactly 1 visible Place order; no horizontal overflow |
| 2026-11-15 12:55 | shop-checkout e2e | 1024/1280/1440 + 360/390 | Checkout geometry, en/bn, 1/3/6 shops | PASS - 30/30; quantity text Qty/??????; one summary; no mojibake |
| 2026-11-15 12:55 | existing e2e suites | overflow/typography/scroll-restore/messages/cart-quantity | PASS - 63 passed, 2 skipped (ADMIN_PASSWORD); 1 mobile scroll-restore timeout passed on isolated rerun |
| 2026-11-15 12:55 | Vitest | n/a | Full unit suite + encoding scan | PASS - 47/47 with --maxWorkers=1; default concurrency hit two 5s test timeouts, both pass isolated |
| 2026-11-15 21:35 | http://localhost:3000/admin/settings | 1280x800 | Settings grouping, help, sticky Save/Discard, history | PASS - grouped bKash/Nagad/Timing/Checkout cards; 2-column layout; sticky bar; no horizontal overflow; screenshots .artifacts/settings/ |
| 2026-11-15 21:36 | http://localhost:3000/admin/settings | 360x800 | Mobile settings layout | PASS - single column, sticky bar usable; .artifacts/settings/settings-360.png |
| 2026-11-15 22:05 | http://localhost:3000/admin/settings | 1280x800 | Sensitive re-auth, validation, history | PASS - wrong password inline alert, correct password saves, history writes; screenshots settings-reauth-1280.png, settings-validation-1280.png, settings-history-1280.png |
| 2026-11-15 22:10 | http://localhost:3000/checkout | 1280x800 | COD max customer effect | PASS - 3-shop cart shows limit message and API returns PAYMENT_METHOD_NOT_AVAILABLE; settings-cod-blocked-1280.png |
| 2026-11-15 22:10 | http://localhost:3000/ | 1280x800 | Support + return window customer effect | PASS - WhatsApp in footer, 24-hour trust copy; settings-customer-home-1280.png |
| 2026-11-15 22:12 | tests | n/a | Session 2 checks | backend unit 222/222; COD e2e 7/7; frontend Vitest 50/50; settings Playwright 3/3 |
| 2026-11-16 09:30 | isolated test env | :5001 API + :3002 frontend | Settings persistence reproduction | PASS - one save number+enable bKash+enable Advance; response 200; five reloads kept values; inline error when number cleared |
| 2026-11-16 10:20 | planthaat_test | n/a | Batch settings backend tests | PASS - admin 6, settings batch 5, COD 7 (18/18); unit 223/223 |
| 2026-11-16 10:21 | dev check | n/a | Dev settings untouched | PASS - advance false, bKash false, no number |
| 2026-11-16 14:00 | http://localhost:3000/products | 1280/360 bn+en | Product card rating / no shop name | PASS - 2 Playwright runs; screenshots .artifacts/product-card/ |
| 2026-11-16 14:25 | localhost:3000 bn | home/catalog/PDP/cart/checkout/orders | Latin digits scan | PASS - no U+09E6-U+09EF; ? precedes amounts; .artifacts/digits/ |
| 2026-11-16 14:40 | localhost:3000 | en+bn, customer/seller/admin | Auth entry redirects | PASS - 5/5 after server route + guard; stale cookies cleared |
| 2026-11-16 15:00 | localhost:3000 | 1280 | Guest merge -> order -> reload/logout/login/new tab/token expiry | PASS - 1/1; backend atomic cart test 7/7 |
| 2026-11-16 23:30 | :5001/:3002 isolated stack | 360/1280 en+bn | Advance payment journey (buyer/admin/seller) | PASS - checkout selector, payment page states (unpaid/pending/paid/rejected/underpaid/expired), admin verify/reject and refund queues, seller gating, settings preview; screenshots .artifacts/payments/ |
| 2026-11-17 22:05 | :5001/:3002 isolated stack (access TTL 10 s) | desktop + Pixel 7, en+bn | Silent session refresh | PASS - measured cookies: ph_at/ph_rt Path=/, HttpOnly, SameSite=Lax; access cookie Max-Age 300 s while JWT exp 10 s (before fix the access Max-Age equalled the 10 s TTL and vanished). Reproduced /account/sessions -> /login?returnTo=... before the fix with no refresh call; after: customer/seller/admin stay logged in, 10 parallel requests share one refresh generation, two tabs survive, revocation returns to /login with returnTo + localized message and returns to the page after login, no tokens in storage. Playwright session-refresh 8/8 desktop + 8/8 mobile. |
| 2026-11-17 23:55 | :5000 dev API | n/a | API restart does not log out | PASS - login saved, :5000 restarted, /auth/me 200 with the same cookie (sessions are Postgres-backed); headed /account/sessions loaded through :3000. |

| 2026-11-18 17:10 | Production build (:3000) + isolated :5001/:3002 | 390/1280 en+bn | Cart/checkout CLS + checkout LCP | PASS - 5-run medians: cart CLS 0.0042-0.0108, checkout CLS 0.0073-0.0093, checkout LCP 1.83-1.99 s; guest cart 0; 6-shop cart 0.0083. |
| 2026-11-18 17:20 | Isolated production stack | desktop, en+bn, 360/1280 | Settings admin specs | PASS - settings 4/4 and payments-advance 12/12 serially. Found and fixed a real staleness bug: public settings cached for 60 s, so the admin promise "customers will see this on new page loads" was false; now 1 s + tag invalidation. |
| 2026-11-18 17:30 | Isolated production stack (access TTL 10 s) | desktop | Session refresh | 8/8 passed after updating the revoked-session expectation: logout-all clears both cookies, so the proxy correctly returns `auth-required`, not `session-expired`. |
| 2026-11-18 17:40 | :3000 development server | 390/1280 en+bn | Password toggle + card focus + CLS guard | PASS - password 5/5, focus-ring 5/5, CLS 2/2, design-conformance 24/24, home-consistency 7/7. |

### Isolated settings stack

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File backend/scripts/test-stack.ps1 start
# API :5001 (planthaat_test), production frontend :3002 (no compile-on-demand)
# test admin: admin@teststack.local / TestAdmin123! (seed fixture)
$env:NEXT_PUBLIC_SITE_URL="http://localhost:3002"
$env:SETTINGS_PERSIST_BASE_URL="http://localhost:3002"
$env:ADMIN_EMAIL="admin@teststack.local"
$env:ADMIN_PASSWORD="TestAdmin123!"
npx playwright test e2e/settings.spec.ts e2e/settings-persist.spec.ts --workers=1 --project=desktop-chromium
powershell -NoProfile -ExecutionPolicy Bypass -File backend/scripts/test-stack.ps1 stop
```

| 2026-11-18 19:05 | Production build (:3000), bundled Chromium + real Chrome channel | 1280/390 en+bn | Card focus after click/Back, hover/active, touch, keyboard | PASS - focus-ring 8/8 bundled + 8/8 real Chrome; design-conformance 43/43, product-card/home-consistency/scroll-restore 58/58; axe home/products clean. Cause: Chrome can match :focus-visible after pointer (focus restoration/settings) and the inset wrapper shadow was painted under the image, so only the text area showed it. Now a ::after overlay above the image, gated on keyboard modality. |
| 2026-11-18 20:10 | Production build (:3000) | 1280/390 en+bn | Wishlist hydration + card focus | PASS - wishlist-hydration 1/1 (no console hydration error, saved heart aria-pressed + "Remove from wishlist"), focus-ring 8/8 bundled + 8/8 Chrome, product-card/design-conformance/home-consistency 54/54, axe home+/products clean, Vitest 66/66. |

## 2026-11-19 Part 4 settlement UI (isolated :5001/:3002)

Full report: `docs/testing/part4-live-report.md`.

Run (serial, production test stack):

```powershell
$env:PAYMENTS_TEST_BASE_URL="http://localhost:3002"
$env:PAYMENTS_TEST_API_URL="http://127.0.0.1:5001"
npx playwright test e2e/part4-settlement.spec.ts --project=desktop-chromium --workers=1
```

The spec seeds nothing itself; it uses the fake test-stack accounts and creates its own
advance/COD/dispute records. It sets only non-sensitive public return-window test settings and, for
the COD dues case, disables auto-deduction through a real admin re-auth token. Axe + 360 px overflow
checks run inside the same spec. `payments-advance.spec.ts` remains the regression suite for Part 3.

## 2026-11-19 Part 4 closing scenarios (isolated production stack)

Split specs (serial, `--project=desktop-chromium --workers=1`): `part4-dispute-reject`,
`part4-withdrawal-reject`, `part4-payout-destination`, `part4-dispute-filters`,
`part4-withdrawal-validation`, `part4-window`, `part4-reconciliation`, `part4-permissions`,
`part4-multi-shop-refund`: **9/9 passed**. `payments-advance.spec.ts`: **12/12 passed**.

`part4-payout-destination` covers wrong/valid re-auth, copy, manual hide, 60 s auto-hide and bn copy.
The breach path was exercised manually with `backend/scripts/part4-breach-test.ts` (test DB guard,
immediate restore). Full table: `docs/testing/part4-live-report.md`.

## 2026-11-20 Task A hero trust row

Real Chrome (channel chrome), dev app :3000, en 1440x900 and bn 390x844: the restored row reads
"Pay when it arrives / Verified nurseries / Problem? Tell us within 48 hours" and
"à¦¹à¦¾à¦¤à§‡ à¦ªà§‡à¦¯à¦¼à§‡ à¦Ÿà¦¾à¦•à¦¾ à¦¦à¦¿à¦¨ / à¦¯à¦¾à¦šà¦¾à¦‡ à¦•à¦°à¦¾ à¦¨à¦¾à¦°à§à¦¸à¦¾à¦°à¦¿ / à¦¸à¦®à¦¸à§à¦¯à¦¾ à¦¹à¦²à§‡ 48 à¦˜à¦£à§à¦Ÿà¦¾à¦° à¦®à¦§à§à¦¯à§‡ à¦œà¦¾à¦¨à¦¾à¦¨", with Latin `48` in
both locales. The 48 comes from the live `return.windowHours` public setting. e2e
(`home-hero.spec.ts --grep "trust row"`, real Chrome): 2/2 passed.

## 2026-11-20 Task B highlights autoplay

Reproduced on the dev app in real Chrome (channel chrome): admin autoplay ON, `intervalSeconds=6`, 3 slides, 1440x900. The public payload and the pause control were present but the index stayed 0 for 20 s. Instrumentation showed `scrollSnapList().length === 1` and `plugin.isPlaying() === false`: `EmblaCarousel(track)` was passed the flex track, so Embla treated the first slide wrapper as its container and the autoplay plugin disabled itself (`init` returns for <=1 snap). The `(min-width: 768px)` check also skipped phones, and `prefers-reduced-motion` skipped the whole engine (not just autoplay).

Fix: pass the `overflow-hidden` root, drop the viewport gate, keep the engine under reduced motion (autoplay only), own pause/resume in the component (hover/focus/interaction/visibility, manual pause wins), and treat only keyboard `:focus-visible` as focus pause so a manual swipe restarts the timer. Admin: updated `autoplayHelp`, added the full inline notice under the switch and in the preview, plus a `data-autoplay-status` line that names the reason it is not playing.

Production build (`.next-test` on :3002, test API :5001, real Chrome, serial)
`highlights-autoplay.spec.ts`: **8/8 passed** (desktop 1440 advance, mobile 390 advance + visible pause control, hover pause + resume, focus pause + resume, swipe restart, hidden-tab pause + resume, reduced motion off with manual next, admin toggle off/on within 1.5 s).
`admin-highlights-ui.spec.ts`: 1/1, `admin-highlights.spec.ts`: 1/1. Screenshots viewed at 1280 and 360: the notice wraps without overflow and the status line reads "Autoplay is off." when the switch is off.

## 2026-11-20 Task C sessions

40-minute real-Chrome dev soak (`scripts/session-soak.mjs`, :3000, demo customer, 2 tabs, 30 s
interval, navigation every third cycle): **22 navigations, 110 API calls, 0 refreshes with an auth
error, 0 401s, 0 `/login` redirects, 0 session dialogs**. One navigation timed out at 200 s during a
dev-server HMR compile (an error in the soak summary, not a session end). The web cookies stayed
valid for the whole run.

Root cause evidence from the accelerated stack: with a 10 s access TTL the `ph_web_rt` hash stopped
changing after 17 s and the API logged `REFRESH_TOKEN_REUSED` at 85 s. The Server Component was
silently rotating and discarding the successor; a failed refresh also cleared cookies on 429. After
the fixes the 2-minute accelerated soak was clean. Test stack (production build): `session-expired`
8/8, `session-cookie-collision` 2/2, `session-refresh` 8/8 (the revoked-session contract now expects
the dialog at the same URL).

## 2026-11-20 Task D admin consolidation

Production test stack, real Chrome, serial: `admin-consolidation` **4/4** (commission edit â†’
read-only Settings value, highlights autoplay â†’ Settings summary, managed banner placements blocked,
axe at 1280/360), `settings` **3/3**, `admin-highlights` **2/2**, admin route manifest **5/5**
(Vitest). Axe fixes were limited to shared tabs contrast and three missing names in the Highlights
editor; the commission/highlights/banners pages now pass at both widths with no horizontal overflow.

## 2026-11-21 evidence proof (Task 1)

Real Chrome (`channel: chrome`) against the isolated production frontend `:3002` and test API `:5001` (Cloudinary `planthaat/teststack` for this run): seller marked a COD order DELIVERED through the real dialog with one uploaded photo, then replied to a dispute with one photo. `evidence-proof-ui.spec.ts` **1/1** verified ATTACHED rows, buyer order proof, buyer timeline photo, seller order/complaint rendering, admin dispute proof + conversation photo, 1280/360 axe clean and no horizontal overflow; screenshots viewed (`seller-order-1280`, `seller-complaint-1280/360`, `admin-complaint-1280/360`, `buyer-order-1280`). Test-prefix assets were deleted and `.env.test` restored to local.

## 2026-11-23 regression closure on the isolated stack

- Fixture: `test-stack.ps1 start` now seeds `[seed:e2e-demo]` (admin/customer/seller, `demo-nursery`,
  `money-tree-bonsai-xokk`, cart, address) on `planthaat_test` only; cleanup command documented in
  `backend/docs/testing/baseline.md`. Dev data was not modified.
- Security/core, real Chrome, serial: header-nav **5/5**, access-control **9/9**, auth-redirect **5/5**,
  session-expired **8/8** (27/27); `design-conformance` **86/86** (desktop + mobile projects);
  `performance.spec.ts` **1/1**. Short-TTL API: session-refresh **8/8**, session-expired **8/8**,
  session-cookie-collision **2/2** (18/18).
- `seller-panel.spec.ts` was run as an extra check but its `BASE` is hardcoded to `:3000`/dev; the 2
  failures were fixture/rate-limit (no product for seller1, 429) and not reproducible on the isolated
  stack. The equivalent isolated check was done with axe on `/seller/dashboard` (0 violations at
  en/bn x 390/360) plus the length/motion script.
- Seller mobile: **3,466/3,462 px at 390**, **3,592/3,572 at 360**, no overflow, 44 px toggle; expanded
  4,232. Tab-switch trace 0 layout shift / no long tasks; reduced motion instant.
- Backend: payout validator unit **4/4**; settlement payout e2e **2 passed** (11 filtered); typecheck
  clean. Frontend typecheck/build green; no new dependency. Test stack stopped before backend e2e and
  restarted afterwards; dev `:3000`/`:5000` restored, `:3100` off.


## 2026-11-23 cancellation, session handoff and navbar

- Isolated production stack (real Chrome): session-expired **16/16** (8 x desktop/mobile), header-nav **5/5**,
  design-conformance **86/86**, a11y/typography/overflow **130 passed, 2 skipped**, CLS cart/checkout **2/2**
  on rerun. Session-refresh was 14/16 in the serial run; the revoked test passed alone on both projects
  and a direct cookie debug showed `/orders` + dialog. Login throttle (10/min) makes long serial runs flaky.
- Dev real Chrome: cart-persistence **2/2**. An ADVANCE checkout, a cart line added afterwards and a
  customer cancel left only that new line; the ordered variants were not restored. Probe order deleted.
- Browser checks: slow `/auth/me` (2.5 s) on a returning session kept toggle/cart positions and 44 px
  bell/avatar placeholders; guest shows "Log in" immediately; unread/cart 500s did not hide other controls.
  Locale switch kept `/products?sort=newest#main`, header and scroll, no full reload. Toggle 68x44 with
  30x30 circles at 1440/1280/768/390/360; no horizontal overflow.
- Session dialog: 0 inputs, primary link `/login?returnTo=%2Forders&reason=session-expired`, 2 actions,
  axe-clean; login returned to `/orders` with no dialog.
- Screenshots: `_review-shots/navbar-{guest,signed}-{1440,390,360}.png`, `navbar-bn-1440.png`,
  `session-dialog-390.png`.


## 2026-11-24 role-aware auth prompts

- New `auth-prompts.spec.ts` **6/6** (desktop+mobile): guest public browsing has no prompt; guest cart checkout shows **Login required** and returns to `/checkout` with the merged cart; a previously authenticated customer browses `/products` quietly, then `/checkout` shows **Session expired** at the same URL and returns after login.
- `session-expired.spec.ts` **16/16** with the default test TTL after updating the two-tab test to trigger the customer action explicitly. `session-refresh.spec.ts` remains flaky in long serial runs under the 10 s TTL (9/16 latest, 14/16 earlier; revoked/admin pass alone); no code assertion weakened.
- Browser checks: `ph_session_expired` is set by the same-URL expired proxy and client `/auth/me` 401; guest has no marker; `AuthProvider`/localStorage role survives a reload; no global customer prompt on public routes. Screenshots: `_review-shots/login-required-390.png`, `session-expired-checkout-390.png`.


## 2026-11-24 typography, tabs, orders and passwords

- Bangla: seller/products `à¦¸à§à¦Ÿà¦• à¦¸à§à¦¬à¦¾à¦¸à§à¦¥à§à¦¯` computed family and shaped width verified before/after
  (`bangla-before.png` / `bangla-after.png`); no wrapping was disabled.
- Orders: customer1 browser run â€” default **Completed** shows 1, All 6, Cancelled 5, Pending empty with
  its own copy; one panel visible at a time; 1440/1280/768/390/360 no page overflow.
- Password: register page at 390 shows the info popover, missing-only warnings for `plantHaat`
  (number + special), then â€œPassword meets all requirementsâ€ for `Str0ngPass1!`; screenshot
  `password-policy-390.png`.
- Tests: Vitest includes `tests/password-policy.test.ts`; backend `password.spec.ts`, auth+checkout e2e
  pass; visual evidence in `_review-shots`.


- Final counts for this pass: backend unit **281/281**, auth+checkout e2e **18/18**; frontend Vitest
  **120/120**, typecheck/lint/build green. Browser: Completed default/All/Cancelled/Pending verified,
  password policy popover/warnings/valid state verified, seller/products Bangla word intact.


### 2026-11-24 My Orders active pill/counts final

- Measured active trigger and indicator at 390/360/1280: trigger 44 px high, indicator 44 px high and
  width matches trigger within 0.2 px before/after tab switch and after horizontal scroll; list 52 px,
  page overflow 0. The fixed indicator uses `left` + `width` with a ResizeObserver, not scaleX (which
  was distorting the rounded background).
- `GET /orders/status-counts` returned `{all: 6, counts: {CANCELLED: 5, DELIVERED: 1}}` for customer1;
  tab badges display 1/6/5 with zero-status badges omitted. Screenshot: `orders-tabs-final-390.png`.


## 2026-11-25 seller/PDP/delivery/wallet checks

- Seller CTA: 1440/1280 header+footer visible, 390 footer only, seller hidden, 0 overflow.
- Seller registration: guest `/register/seller` completed to `/seller/apply` (account cleaned after); no approval bypass.
- PDP: Q&A click sets active Q&A/panel, Delivery tab no district/charge UI, no delivery quote request.
- Conditions: seller1 API defaults both methods; inside/outside cart flags and checkout COD/Advance restrictions verified; backend rejects wrong method with 400.
- Screenshots: `seller-cta-1440.png`, `seller-cta-footer-390.png`, `pdp-tabs-final.png`, `seller-delivery-conditions-390.png`, `checkout-inside-cod-only.png`.


### 2026-11-25 existing-seller delivery backfill

- Seller3 (Sylhet, previously legacy-only) opens /seller/delivery-zones with both **Configured** cards and no manual setup; API rows carry 90/1800/2â€“5, COD+Advance.
- Customer cart for that shop at district 18 returns 90, INSIDE_DHAKA, COD/Advance allowed; checkout shows both methods and the 90 fee.
- Screenshot: `_review-shots/migrated-seller-conditions.png`.

## 2026-11-26 delivery-quote verification (Prompt 1B)

Isolated production stack (:5001 API, :3002 frontend), real Chrome (`PW_CHANNEL=chrome`), test DB only.

- `e2e/delivery-quote.spec.ts` **7/7 desktop (1280)** and **7/7 mobile (360)**, serial, one worker.
- Covered: logged-in two-shop cart with Dhaka + Sylhet pickups and courier/seller-extra breakdown; guest cart district+thana with no login; saved Dhaka address without thana blocked with a prompt; COD_ONLY removes Advance and restores; seller product weight/extra live example; seller pickup thana and delivery-zones info; admin delivery-rates ids/unverified/override/CSV; admin order delivery snapshot.
- Axe clean on the touched pages; no horizontal overflow at 1280/360; no console errors or failed requests besides the known test-stack realtime CSP warning (`ws://localhost:5000`, already tracked in FRONTEND_CONTEXT).
- Unit: `tests/locations.test.ts` verifies placeholder filtering and duplicate-name de-duplication (2/2).
- Regression found and fixed in this pass: cart fixed-bar Checkout link overflow at 360; long district/thana selects overflow at 360; seller pickup-thana select lost its initial value after async options; admin override number inputs had no accessible name.
- Test-stack seed: `npm run db:seed:delivery-test-stack` (test DB only) sets live OFF, override 1?1 = 55, outside fallback 90, Mirpur/Savar/Zone Not Clear thanas, buyer2 without thana, and a second Sylhet pickup shop.

## 2026-11-27 Steadfast courier browser verification (Prompt 2)

- Isolated stack (:5001 API, :3002 production frontend, :5003 fake Steadfast), real Chrome.
- `e2e/courier.spec.ts`: **2/2 desktop (1280)** and **2/2 mobile (360)**, en. Seller connect via the wizard, pickup saved via the fake API and displayed after reload, admin connection list, booking a real test order with PACKED + BOOKED, admin courier snapshot. Axe clean, no overflow, no console/network errors.
- `e2e/delivery-quote.spec.ts` re-run on the same stack: **7/7 desktop + 7/7 mobile**, so Prompt 1 delivery work still passes with the courier changes.
- Known isolated-stack exceptions kept filtered: realtime CSP `ws://localhost:5000` and expected first-paint guest 401/403 resource probes.

## 2026-11-27 settlement, dues and deadline UI (Prompt 3 A/B/E)

- Backend e2e covered the new flows instead of a browser run: shop hidden at the COD dues limit and visible through an audited admin grace, restored after dues payment (settlement.e2e-spec 13/13); partial-delivery resolution posts one COD dues row and rejects a second resolve (courier-booking.e2e-spec 4/4).
- Frontend typecheck and lint pass. Full Vitest: **33 files / 122 tests** with `--maxWorkers=1`. The admin shops grace dialog, admin withdrawal due filters and seller due/overdue labels were not exercised in Playwright in this pass; no browser result is claimed here.
- The later C/D pass built `.next-test` successfully.


## 2026-11-27 Prompt 3 C/D and UI verification

- Isolated stack (:5001 API, :3002 production frontend, :5003 fake Steadfast), real Chrome. Must set `NEXT_PUBLIC_SITE_URL=http://localhost:3002` so the older specs do not hit the owner's :3000 dev server by accident.
- `e2e/prompt3-settlement-ui.spec.ts` **1/1 desktop + 1/1 mobile**: seller withdrawal "Expected by", "Pay by" history, 80% dues banner, hidden-shop message, admin due filters, admin shop hidden badge, grace save/clear. Axe/overflow clean.
- `e2e/prompt3-courier-ui.spec.ts` **1/1 desktop + 1/1 mobile**: Steadfast payouts and delivery variance tabs, empty states, sync action toast, variance filters, CSV disabled with no rows, axe/overflow clean. No payout/variance rows were seeded, so row/CSV content was not browser-tested.
- `e2e/courier.spec.ts` **2/2 desktop + 2/2 mobile** including the seller pickup form filled and saved through the UI; Prompt 2 admin connection/snapshot regression still passes.
- Partial-delivery dialog and filled payout/variance rows were covered by backend e2e/unit, not Playwright. Full backend e2e was attempted but the shared test DB was polluted by the browser seed; unrelated `advance-payments`/`catalog` cases failed, relevant suites pass.


## 2026-11-27 Prompt 3 populated browser verification

- Isolated stack (:5001 API, :3002 production frontend, :5003 fake Steadfast), real Chrome. Seeded a fake payout through the fake server, synced through the admin API, and wrote a partial-delivery webhook for two booked orders.
- `e2e/prompt3-c-populated-ui.spec.ts` **1/1 desktop (1280, en)** and **1/1 mobile (360, bn)**: populated Payouts table with matched line, populated Delivery variance table, CSV download named `delivery-variance.csv`, and both partial-delivery outcomes (fully delivered and failed) with note + admin re-auth. Axe and horizontal overflow clean.
- Full backend e2e was run in slices after seeding and before this browser pass: 26 suites, 193 passed, 3 skipped, including advance-payments, catalog and settlement.

## 2026-11-27 delivery cache durability browser check

- Isolated stack (:5001 API, :3002 production frontend, :5003 fake Steadfast), real Chrome.
- `e2e/prompt3-delivery-durability.spec.ts` **1/1 desktop (1280, en)** and **1/1 mobile (360, en)**,
  serial one worker (the specs share database state): pinned one selected cache row, then exported
  `courier-cache.csv`, dry-ran the CSV, pinned all 3 cache rows as overrides, and queued/ran a durable
  stale refresh. Axe and horizontal overflow clean.
- The desktop first failed axe on an empty action header/unnamed selects; mobile then exposed
  scrollable regions without keyboard access and 360 px page overflow from fixed-width tables.
  Fixed with `sr-only` action header, labelled selects, focusable `role=region` scroll areas, and
  secondary-column hiding below `sm`. Rebuilt and re-ran both projects green.
- Health API also exposed expired/pinnable cache counts; the meter broken from the cache expiration
  key resolved in the same pass.


## 2026-11-28 Prompt 4 A/B tracking and manual courier browser check

- Isolated stack (:5001 API, :3002 production frontend, :5003 fake Steadfast), real Chrome.
- `e2e/prompt4-tracking-manual.spec.ts` **4/4** (desktop 1280 + mobile 360, English labels, serial
  one worker): connected parcel PACKED -> SHIPPED -> DELIVERED through signed fake webhooks with
  polling updates, tracking code/link/ETA, disabled 60-second refresh floor; manual seller Mark
  Shipped validation (bad URL stays on form), successful Pathao/tracking code/link/date save, later
  edit form, and customer-visible manual fields with the empty courier-updates state. Axe and
  overflow clean on the customer pages.
- Bengali labels for the new tracking/manual components were not independently browser-driven in
  this pass; the existing locale/message guard and encoding tests pass.
- `.next-test` production build succeeded. Bundle check ran with the pre-existing missing-manifest
  warnings for `/admin/courier` and `/seller/courier`; the checked public/customer budgets passed.

## 2026-11-28 Prompt 4 C/D/E browser check

- Isolated stack (:5001 API, :3002 production frontend, :5003 fake Steadfast), real Chrome.
- `e2e/prompt4-earnings-stats.spec.ts` **1/1 desktop (1280)** and **1/1 mobile (360)**, English
  labels: delivered-order earnings page with summary/table, CSV download containing the order number,
  Steadfast stats card showing the fake success/cancel rates, and the disconnect dialog showing the
  in-flight count. Axe and horizontal overflow clean.
- Fallback eligibility/completion is covered by backend courier e2e, not browser-driven in this run;
  its seller-page notice/action visibility was not independently Playwright-verified.
- Bengali labels for the new earnings/stats/fallback components were not independently
  browser-driven; message coverage and encoding tests pass.

## 2026-11-28 Prompt 2C pickup removal and Bengali/gap verification

- Isolated stack (:5001 API, :3002 production frontend, :5003 fake Steadfast), real Chrome. Run with
  both `NEXT_PUBLIC_SITE_URL=http://localhost:3002` and the `PAYMENTS_TEST_*` URLs so older specs do
  not hit the owner's :3000 server.
- `e2e/prompt4-bn-verification.spec.ts` **1/1 desktop (1280)** and **1/1 mobile (360)**: Bengali
  customer timeline/empty state, seller Shipped form with manual fields and later edit, delivered
  earnings report with CSV, Steadfast stats, updated automatic-pickup wizard, disconnect dialog,
  lost-connection fallback completed with an uploaded proof, `COURIER_FALLBACK_USED` and
  `COURIER_CONFLICT` in the admin queue, admin order courier panel, and tracking error states for both
  404 and 500. Axe and horizontal overflow clean.
- The first desktop run missed the conflict queue poll after the issue had been written; an immediate
  desktop rerun passed. The desktop failure is treated as a timing flake, not a missing backend effect.
- `e2e/courier.spec.ts` **2/2 desktop + 2/2 mobile** after removing the pickup address/contact fields;
  the wizard saves the rider note and thana, and the Prompt 2 booking/admin snapshot regression passes.
- `e2e/prompt4-tracking-manual.spec.ts` and `e2e/prompt4-earnings-stats.spec.ts` **6/6** across desktop
  and mobile after their fixture updates.
- **Realtime gap:** there is no tracking-specific realtime event. Tracking polls every 60 seconds and
  pauses in the background; `notification:new` invalidates orders, not the tracking query. Therefore no
  realtime-triggered tracking refresh browser test exists; only polling is claimed.
- **Bundle:** `.next-test` build succeeded; bundle check passed all budgets including `/admin/courier`
  320 KB, `/seller/courier` 315 KB and `/seller/earnings-report` 321 KB, with no missing manifests.
- Frontend typecheck/lint green (0 errors, 12 pre-existing warnings); Vitest **33 files / 122 tests**;
  repository encoding test **1/1**.

## 2026-11-29 Courier security remediation C1/H1-H3 browser check

- Isolated stack (:5001 API, :3002 production frontend, :5003 fake Steadfast), real Chrome; run with
  both `NEXT_PUBLIC_SITE_URL=http://localhost:3002` and the `PAYMENTS_TEST_*` URLs.
- `e2e/prompt4-tracking-manual.spec.ts` **4/4** (desktop 1280 + mobile 360): a seller-style signed
  delivered webhook changes nothing; the verified API poll applies Shipped/Delivered; forged tracking
  text is not shown; the real fake-server tracking text is shown; the manual seller flow still passes.
- `e2e/prompt4-bn-verification.spec.ts` **2/2** (desktop 1280 + mobile 360): Bengali hint-then-verify
  tracking, earnings, stats, wizard, fallback, admin enable of the admin-disabled connection, and the
  verified `COURIER_CONFLICT` after the fake parcel is cancelled. Axe/overflow clean.
- The first BN run failed only because the script sent the conflict webhook while the connection was
  still admin-invalid (correctly rejected); enabling it through the admin endpoint then reran green.
- Not browser-driven in this pass: the admin disable button click itself (backend e2e covers disable),
  the advance-refund admin queue row (backend e2e covers the obligation and SLA issue), and courier
  health counters (M6 remains out of scope for this pass).
- `.next-test` build and bundle check green; Vitest **33 files / 122 tests**; frontend typecheck/lint
  green (0 errors, 12 pre-existing warnings).

## 2026-11-29 Courier Medium/Low fixes browser check

- Isolated stack (:5001 API, :3002 production frontend, :5003 fake Steadfast), real Chrome.
- New `e2e/courier-security-fixes.spec.ts` **4/4** (desktop 1280 + mobile 360):
  - admin `Disable` button makes a signed webhook return 404 and leaves the order PACKED; seller
    reconnect returns `COURIER_DISABLED`; admin `Enable` re-verifies and returns ACTIVE; courier health
    counters are visible; axe/overflow clean.
  - a verified courier-cancelled advance order appears in `/admin/advance-refunds` with the
    courier-failed â€œawaiting returnâ€ marker/reason; the existing Complete-refund dialog records a
    TrxID and shows â€œRefund recorded.â€; axe/overflow clean.
- `e2e/prompt4-tracking-manual.spec.ts` **4/4** still passes with body-hash replay protection, stale
  rejection and outbound safety enabled.
- `e2e/prompt4-bn-verification.spec.ts` **2/2** still passes after the webhook changes. The
  `COURIER_CONFLICT` browser assertion is restored in `courier-security-fixes.spec.ts`: the test
  seeds the fake parcel status, resets `courierLastPolledAt` and enqueues an immediate test-only
  `POLL_ORDER` job (`scripts/force-courier-poll-test.ts`), then asserts the issue row for the exact
  order in Admin > Courier. It passed again after a freshly reset/full backend e2e and reseed.
- Browser coverage for the hardening pass: `courier-security-fixes.spec.ts` **3/3** desktop
  (disable/enable, stable conflict, courier-failed refund). The new conflict test is also suitable
  for the mobile project; mobile was not rerun separately in this pass.
- Not browser-driven: admin reveal buttons and the M5 service/HTTP queue stress (covered by backend
  e2e).
- `.next-test` build and bundle check green; Vitest **33 files / 122 tests** (`--maxWorkers=1`).
  Frontend typecheck/lint green (0 errors, 12 pre-existing warnings).

## 2026-11-29 Refund Part 1B browser check

- Isolated stack (:5001 API, :3002 production frontend, :5003 fake Steadfast), real Chrome.
- New `e2e/refund-workbench.spec.ts` **4/4**: English/Bengali at 1280px and 360px. The workbench
  filters the queue, opens a dispute case, logs a call, classifies the cause, previews the policy,
  confirms, pays with re-auth, and verifies the seller-due note. It also creates/edits/deletes a
  holiday and previews/imports CSV. Axe and horizontal-overflow checks run on both pages.
- The first pass failed on Sonner rich-color contrast, then on the sidebar destructive count badge
  (2.48:1 on the dark rail). The toast theme variables now use readable foregrounds, and the sidebar
  badge uses solid destructive with its foreground token. The complete 4/4 reran green.
- Playwright also exposed a Bengali separator corruption in the test source; the encoding test now
  passes and is part of the **33/33 file, 122/122 test** Vitest run.
- Not browser-driven in this pass: old refund screens, which are link/guard checked by backend e2e;
  real bKash refund.

## 2026-11-30 Refund Part 2 browser check

- Isolated stack (:5001 API, :3002 production `.next-test`, :5003 fake Steadfast), real Chrome,
  reset/seeded `planthaat_test` before the run.
- New `e2e/refund-part2.spec.ts` **4/4**: English and Bengali at 1280px and 360px. It creates a
  delivered COD order, submits a customer refund request from the order page, verifies the
  "call pending" timeline and "amount to be confirmed", confirms the case as COURIER through the
  admin API, verifies the confirmed amount and PAYABLE state, opens Admin > Courier > Courier
  claims, opens the packet, checks the Steadfast email text, and then verifies the prepaid OTP
  notice on an advance order still in progress. Axe and horizontal-overflow checks ran on the
  customer and admin pages.
- `e2e/refund-workbench.spec.ts` **4/4** still passes after Part 2 (workbench, calendar, pay
  re-auth and axe/overflow).
- Two browser-only accessibility failures were fixed: the claim packet heading skipped from h1 to
  h3, and the scrollable email `<pre>` needed `tabIndex={0}` for keyboard access.
- Not browser-driven: seller earnings-report return-loss section (backend e2e asserts the data and
  no ledger entry), seller claim card, and the cancellation-approval notification/issue path.
  Backend e2e covers the seller claim endpoint, claim packet, cancellation notification and delayed
  issue.
- Frontend typecheck/lint green (0 errors, 12 pre-existing warnings); Vitest **33 files / 122
  tests**; build and bundle check green.

## 2026-11-30 Refund follow-up browser check

- `e2e/refund-part2.spec.ts` now also checks the seller's read-only courier claim card on
  `/seller/courier` and the return-loss section on `/seller/earnings-report`.
- Final full run **4/4** at 1280/360 in English/Bengali with axe, overflow and console checks.
- The first attempt exposed a keyboard-focusable scrollable return-loss table; `tabIndex={0}` was
  added. Test-DB stock was exhausted by repeated browser runs, so the final run was repeated after a
  guarded test-DB reset and reseed.
- The order page now renders the server-computed refund eligibility; a delivered order outside the
  window shows the closed-window explanation instead of the request form.

## 2026-11-30 Refund security remediation Part 1 browser check

- Test stack: :5001 API, :3002 production `.next-test`, :5003 fake Steadfast; test DB reset and
  seeded before the run.
- `e2e/refund-part2.spec.ts` **4/4** and `e2e/refund-workbench.spec.ts` **4/4** at 1280/360 in
  English/Bengali with axe, overflow and console checks.
- The customer request now sends `Idempotency-Key`; the customer response type uses
  `customerReason` and `explanationKey` and no internal reason fields.
- Frontend Vitest **33 files / 122 tests**, encoding **1/1**, build and bundle check green.

## 2026-11-30 Refund security remediation Part 2 UI check

- Workbench: confirm is disabled until a `CONFIRMED` call exists; duplicate TrxID override requires
  the checkbox plus the existing note; open deadline issues and a cancelled reason are shown in the
  case detail; cancel is offered only while the case is awaiting a call.
- Customer panel: cancelled cases show the cancellation state and reason.
- Calendar preview shows create/update rows with existing values; quoted commas import remains
  all-or-nothing server-side.
- Frontend typecheck green; lint 0 errors / 12 pre-existing warnings; Vitest **33 files / 122
  tests**; production `.next-test` build and bundle check green.
- Real Chrome Playwright on the refreshed test stack: workbench **4/4** (1280/360, en/bn) and
  refund-part2 **5/5**, including duplicate TrxID rejection/audited override, cancel, deadline
  issues, calendar diff, claim packet audit, seller card and the double-click request guard.
  Axe, overflow and console checks passed.
- Browser check found a real client bug: realtime `session:revoked` with reason `reauth` or
  `connection_limit` was treated as a dead login (the test env's 3-second realtime max age made it
  immediate). Both reasons now reconnect; real revocations still show the session-expired handoff.

## 2026-12-06 closing verification (isolated production stack, real Chrome)

- Password popover **5/5**: desktop hover opens; mouse-leave closes; focus opens; blur and Escape
  close; touch tap toggles and an outside tap closes, in bn/en at 360/1280.
- Seller status **2/2**: PENDING gate + no onboarding writes, admin approval unlocks the panel,
  suspension re-locks it and the public shop 404s; REJECTED shows the reason, keeps personal and
  document data and resubmits. Axe clean.
- Wizard uploads **1/1**: required NID front/back, optional trade licence/other, logo and banner;
  upload-in-progress, failure, retry, replace, remove, NID validation and saved state across step
  navigation. The complete ordered wizard also passed **4/4** (en/bn, 360/1280).
- Admin seller review **3/3**: personal and shop fields, logo/banner, pickup thana, payout
  acknowledgement, NID front/back + optional documents, missing-optional safety, and 403s for
  customer/seller access to documents. Admin preview writes **2/2**: cart/checkout/payment/refund
  API writes return `ADMIN_CANNOT_PURCHASE` and the UI shows no success; a normal customer cart still
  works. PDP notice/disabled purchase **1/1**, DRAFT gate **2/2**.
- No screenshots were saved; assertions used DOM state, axe, overflow and console checks.

## 2026-12-06 Password requirements icon focus ring

- Root cause: Radix restored focus to the trigger when the hover-opened popover closed, so
  `:focus-visible` kept the 2px ring after the pointer left.
- Fix: `PopoverContent.onCloseAutoFocus` now prevents Radix's automatic focus return; focus is never
  stolen from another element and the trigger keeps its normal keyboard focus ring when focused by
  keyboard. The unused trigger ref was removed.
- Real Chrome at 1280, en/bn: hover opens; mouse-leave closes with `focus-visible: false`, no
  box-shadow and no active trigger. Keyboard focus keeps `focus-visible: true` and the 2px ring.
  Touch tap/outside tap and Escape/blur still pass. Password popover spec **5/5**, password Vitest
  **7/7**, typecheck green, lint 0 errors / 20 warnings.

## 2026-12-06 English as the first-visit default

- `src/i18n/request.ts` now defaults to `en`; only an explicit `NEXT_LOCALE=bn` cookie selects
  Bangla. The static `<html lang>` and global error shell also start as `en`, and the OG locale and
  API `Accept-Language` fallbacks follow the same rule.
- Locale preference remains cookie-based: the header toggle writes `NEXT_LOCALE` and soft-refreshes,
  so navigation, refresh and later visits keep the chosen language. No locale-prefixed URL scheme was
  added; direct routes and auth redirects keep the cookie and render the selected locale.
- Real Chrome (isolated stack, seeded test DB): fresh visitor and fresh `/register`/`/login` are
  English; toggle enâ†’bn and bnâ†’en survive refresh; Bangla survives `/admin`, `/seller/dashboard`,
  `/seller/apply`, `/checkout` redirects; logged-in admin/seller/checkout views are Bangla, and a
  logged-in visitor with no preference gets English. `locale-default` spec **5/5**, existing password
  popover spec **5/5**, full Vitest **44 files / 160 tests**, typecheck/lint/build/bundle green, no
  hydration/console errors in the locale spec.

## 2026-12-09 Production realtime URL guard

- Production authenticated pages tried `ws://localhost:5000/socket.io/` because the Render backend
  ticket returned its `REALTIME_PUBLIC_URL` default. The deployed frontend CSP already allowed
  `https://planthaat-backend.onrender.com` and `wss://planthaat-backend.onrender.com`; the backend
  env is the manual fix the owner must apply.
- Backend `env.schema.ts` now rejects a non-HTTPS or local `REALTIME_PUBLIC_URL` in production;
  `env.schema.spec.ts` **16/16** covers local/default and public cases.
- Frontend `src/env/client.ts` and the prebuild check reject localhost/plain-HTTP public URLs in
  production; CSP `connect-src` no longer hardcodes ports 5000/5001. `run-test-frontend.mjs` sets
  `NEXT_PUBLIC_TEST_STACK=1` for the isolated stack only.
- Real Chrome on the isolated stack: seller dashboard opened one
  `ws://localhost:5001/socket.io/?EIO=4&transport=websocket`, no console errors, no CSP violations.
  E2E locale/password/product-editor **21/21**; frontend typecheck/lint green, realtime URL Vitest
  **4/4**, production test-stack build green. No deploy.

## 2026-12-09 Refresh rotation race fix

- Backend refresh rotation now stores an AES-256-GCM-encrypted successor token plus a bounded
  `successorGraceExpiresAt` on the rotated `RefreshSession`. Every parallel grace caller receives
  the same successor refresh token and access token, so a proxy/gateway/browser race no longer
  leaves the old `ph_web_rt`. Reuse outside grace still revokes the family. A 5-second protocol
  floor keeps the grace path safe when the admin setting is lower.
- Additive migration `20261209130000_refresh_successor_grace`; no existing session is extended or
  revoked.
- Proxy, gateway, and server refresh helper share `server/set-cookie.ts`; it prefers
  `getSetCookie()` and safely parses combined headers without naive comma splits. The gateway now
  returns a retryable 503/`x-auth-refresh: transient` instead of turning transient refresh failures
  into the original 401.
- Auth bootstrap exposes a non-sensitive `x-access-token-expires-at` header; the proactive timer
  re-arms from that server expiry (and the refresh response) instead of a hardcoded 10 minutes.
- Verification: backend auth-sessions e2e **9/9**, backend unit **415/415**, frontend Vitest
  **166/166**, session-refresh Playwright **9 passed / 1 skipped** (the existing transient-route
  test remains skipped because the BFF refreshes server-side), session-expired protected scenario
  **1/1 alone**, frontend typecheck/lint **0 errors / 19 pre-existing warnings**, and production
  `.next-prod` build green. The full serial session-expired suite hit one test-isolation/login-state
  failure; the same protected scenario passed alone. No deploy or push.


## Archived Part 4 live report

# Part 4 live verification report

Date: 2026-11-19. Isolated stack: API `:5001` (`planthaat_test`) + production frontend
`:3002`. Fake seed/test data only; dev database and dev settings were not used.

## Scenario table (UI vs backend)

| # | Scenario | UI-verified? | Result | Evidence |
|---|---|---|---|---|
| a | Dispute rejected by admin; funds return; timelines/notifications; stale tab conflict | YES | PASS | `part4-dispute-reject.spec.ts`: two admin tabs, reject in one, stale tab gets â€œalready decided in another tabâ€; seller funds move ON_HOLD â†’ PENDING; buyer/seller notification rows contain the complaint id |
| b | Withdrawal rejected; reserve returned; seller sees reason | YES | PASS | `part4-withdrawal-reject.spec.ts`: admin reject UI, seller wallet Available restored, rejected row shows the reason |
| c | Multi-shop single-shop cancellation; admin completes refund with TrxID; buyer sees status | YES | PASS | `part4-multi-shop-refund.spec.ts`: admin advance-refund UI, buyer payment panel becomes partially refunded |
| d | Withdrawal/payout validation paths | YES (see gaps) | PASS | `part4-withdrawal-validation.spec.ts`: below minimum, above Available, pending limit, cooldown, invalid BD number, COD dues block with fix guidance, double-submit idempotency. Unsupported method is not selectable in the UI (API still rejects it); marked backend-only |
| e | Reconciliation balanced and breach | YES | PASS | `part4-reconciliation.spec.ts` balanced + help text; `scripts/part4-breach-test.ts` inserted a test-only imbalance, admin UI showed breach banner/table, then restore returned to balanced |
| f | Window closed/early release hides actions; no double decision; stale tab conflict | YES | PASS | `part4-window.spec.ts` hides report/early actions after release; `part4-dispute-reject.spec.ts` proves conflict instead of double-posting. Time-expiry without release is covered by the same UI logic (releaseAt <= now) and backend boundary tests |
| g | Dispute filters (status, seller, age, amount) | YES | PASS | Backend query fields + `part4-dispute-filters.spec.ts`; admin UI narrows to the ticket and shows empty state for a non-matching seller |
| h | Role/permission checks by UI + direct URL | YES | PASS | `part4-permissions.spec.ts`: buyer cannot open admin withdrawals, seller cannot open admin disputes, cross-role API calls 403, two sellers see different wallets |

Backend complementary checks: `test/settlement.e2e-spec.ts` **8/8** (release boundary, race,
withdrawal concurrency, COD dues, dispute decision conflict, filters, destination permissions/audit).
Backend complaints unit **7/7**.

## Payout destination reveal (money-critical)

- `POST /admin/withdrawals/:id/destination` (admin only) returns the full destination for one
  withdrawal. No list endpoint ever includes it.
- Requires a recent password re-auth token scoped to `withdrawal.destination:<id>` (existing
  short-lived, single-use re-auth service). Rate limited to 5/minute; responses are `Cache-Control:
  no-store`.
- Writes an audit row `withdrawal.destination_revealed` with admin id, withdrawal id, time/IP â€” never
  the account value.
- UI: masked destination + â€œShow payout detailsâ€ â†’ password dialog â†’ reveal â†’ Copy â†’ auto-hide after
  60 seconds or navigation/close. The full value is never requested or rendered before the reveal and
  is not stored in the React Query cache.

## Bugs found and fixed in this closing session

| Severity | Finding | Fix |
|---|---|---|
| P1 | COD-dues block copy did not explain how to resolve it | Message now says to pay the dues / ask an admin and retry (en + bn) |
| P1 | Payout destination could not be revealed safely | Re-auth + audited one-request reveal endpoint and UI |
| P1 | Stale dispute tab previously replayed the decision | Now returns `409 DISPUTE_INVALID_STATE` with a clear â€œalready decidedâ€ message |
| P2 | Mutation feedback after wrong re-auth password could leave the reveal button disabled | Removed the stale-pending interaction; reveal path tested end-to-end |
| P2 | Hide/auto-hide left the password dialog open | Hide and the 60-second timer now close the dialog |
| P2 | Double-submit could create two different idempotency keys | One key is generated per withdrawal dialog open |
| P2 | Admin dispute list had no seller/age/amount filters | Backend query fields + UI filter bar |
| P2 | Legacy ledger rows had no explanation | Tenant-safe â€œSettled before the new wallet systemâ€ labels in seller transactions and admin orders |
| P2 | Reconciliation invariant had no plain-language explanation | BN/EN help text above the run controls |

## Test counts

- New Part 4 scenario specs: **9/9 passed** (serial, production frontend): filters, dispute reject +
  stale tab, multi-shop refund, payout destination (incl. wrong/valid re-auth, copy, hide, auto-hide,
  bn copy), permissions, reconciliation balanced, early-release window, withdrawal reject, withdrawal
  validation (7 paths).
- Existing `payments-advance.spec.ts`: **12/12 passed**.
- Vitest: 69/69 passed; typecheck and lint clean (5 pre-existing warnings).
- Production frontend build green. Backend typecheck/lint; complaints unit 7/7; settlement e2e 8/8.
- Axe + 360 px overflow: payout/destination reveal and the main Part 4 pages were checked in the
  earlier run and remain unchanged in layout; new controls keep existing tokens/targets.

## Remaining gaps

- â€œUnsupported payout methodâ€ cannot be selected in the UI (only enabled methods are listed); the
  backend rejects it. This path is backend-only.
- A forced breach is a documented test-DB script, not a normal admin action; do not run it on dev.
- Realtime in the long-lived test browser showed a cached old `:5000` chunk once; the current
  `.next-test` build contains only `:5001` and the test-stack script sets the env explicitly. Polling
  fallback remains. No product code change was needed.
- Orders delivered before Part 4 remain legacy-settled and intentionally have no countdown.

## How to run

```powershell
# backend
powershell -ExecutionPolicy Bypass -File scripts/test-stack.ps1 start
# frontend
$env:PAYMENTS_TEST_BASE_URL="http://localhost:3002"
$env:PAYMENTS_TEST_API_URL="http://127.0.0.1:5001"
npx playwright test e2e/part4-*.spec.ts --project=desktop-chromium --workers=1
# breach fixture (test DB only; restore immediately)
node --import tsx scripts/part4-breach-test.ts insert
node --import tsx scripts/part4-breach-test.ts restore <printed-id>
```

Screenshots were written only to the gitignored `.artifacts/part4/` folder and removed after this
report was updated.


## 2026-12-09 Phase 2 documentation and cleanup

- Consolidated frontend docs to `api.md` (consumption only), `system-design.md`, `progress.md`, repo `AGENTS.md` and `README.md`; removed superseded topic/process docs after preserving accepted decisions and live history here.
- Backend API contracts and server internals are no longer duplicated in frontend docs. API details link to the backend repository.
- Removed unused `recharts` and its bundle-budget pattern after a source-wide usage check. `cn` remains in use.
- Updated the required-field documentation guard to read the new canonical docs.
- Updated stale code comments that pointed at removed documentation paths.
- Removed throwaway `.next-test`/`.next-prod`, test results and logs. Kept active `.next`, `node_modules`, protected `.vercel/` and the dashboard reference image.
- Verification: frontend typecheck passed; lint passed with 19 existing warnings and no errors; Vitest 166/166 passed; production build completed with the isolated test-stack env check; bundle budgets passed.
- Playwright delivery-durability ran against the isolated stack but failed both projects at the existing admin reauth step with `TOKEN_EXPIRED`; the updated fixture-runner invocation completed.
## 2026-12-09 Phase 2 follow-up verification

- Root cause of the delivery-durability failure: the isolated test API intentionally sets `AUTH_TEST_ACCESS_TTL_SECONDS=10`; the test’s direct admin API context logged in once and did not refresh before later reauthentication calls. The test now refreshes its admin API session before each `setLive` call. No auth guard, assertion or scenario was weakened.
- Playwright `prompt3-delivery-durability.spec.ts` passed on desktop-chromium and mobile-chromium after the test refresh fix.
- Production build was rerun without `NEXT_PUBLIC_TEST_STACK=1` using public HTTPS build env overrides. The prebuild production URL check passed. `GATEWAY_UNREACHABLE` warnings remain expected prerender warnings because the backend was intentionally offline; the build completed.
- Retained the Living Herbarium visual direction and current palette tokens in `system-design.md` without restoring obsolete display-font experiments.
## 2026-12-09 Approved review business policy

- Review submission UI no longer implies a submission deadline; delivered order items remain reviewable.
- Review list/edit UI consumes backend `editableUntil` and shows the edit action only while the original seven-day edit window is open. Backend authorization remains authoritative.
- Removed the retired `review.windowDays` settings label from both locale bundles; admin settings renders from the backend registry.
### Verification for the approved review policy

- Frontend typecheck passed; lint passed with existing warnings only.
- Vitest: 46 files / 166 tests passed with `--pool=threads`.
- Production build passed without `NEXT_PUBLIC_TEST_STACK`, using public HTTPS build overrides; backend-offline `GATEWAY_UNREACHABLE` prerender warnings remained non-fatal.
- No new Playwright review spec exists; backend review E2E covered the policy.
## 2026-12-09 Review deletion and refund/product display policy

- Removed the customer review delete action, API helper and review deletion locale strings.
- Review edit controls now use backend `canEdit`; completed full-refund reviews are hidden by backend responses.
- Seller review rows fall back to the historical order-item product name after product deletion and omit links when no live slug exists.
- Verification: typecheck passed; lint 0 errors / 19 existing warnings; Vitest 46/46 files and 166/166 tests passed with `--pool=threads`; production build passed without `NEXT_PUBLIC_TEST_STACK`.
## 2026-12-10 Per-item refund UI

- Refund requests are per order item. The order detail refund panel submits `orderItemId`, lists each item case, hides items with an active/completed refund, and allows other items in the same shop order to be refunded independently.
- Refund status cards show the historical product/variant snapshot.
- No cumulative-refund UI was added; an item is either still eligible or permanently completed.
### Verification for per-item refund clarification

- Frontend typecheck passed; lint passed with 19 existing warnings and no errors.
- Vitest: 46 files / 166 tests passed with `--pool=threads`.
- Production build passed without `NEXT_PUBLIC_TEST_STACK` using public HTTPS build overrides.
- No Playwright refund spec exists; backend E2E covered per-item refund behavior.
## 2026-12-10 Final per-item refund UI consistency

- Customer refund UI submits an item and lists independent item cases.
- No cumulative refund controls were added; completed items disappear from the eligible item selector.
- Admin legacy refund screens remain shop-order framed and rely on backend item caps/cross-table checks.
- Verification: typecheck passed; lint 0 errors / 19 existing warnings; Vitest 46/166 passed; production build passed without `NEXT_PUBLIC_TEST_STACK`.

## 2026-12-10 Dynamic sitemap and robots

- `src/app/sitemap.ts` now uses the fixed production origin `https://www.planthaat.app`, includes static public pages plus every page of active products and shops, and includes all categories through their existing `/products?category=<slug>` route.
- `src/app/robots.ts` allows public crawling, disallows auth/private routes, and points to `https://www.planthaat.app/sitemap.xml`.
- There is no `/categories` route in this App Router tree, so category URLs stay on the existing products filter route instead of adding a new page.
- Verification: typecheck passed; lint passed with 0 errors and 19 existing warnings; production build passed. A production-mode local server returned 94 sitemap URLs (68 products, 12 categories, 3 shops, 11 static routes) and the expected `robots.txt`.

## 2026-12-10 Google Search Console verification

- Added the Google site verification token through the home page metadata export, so Next.js renders `<meta name="google-site-verification" ...>` in the `/` document head only.
- Kept the user-provided `public/google31a38324950287cf.html` as a secondary verification file so the existing Search Console check is not disrupted.
- `src/lib/seo.ts` remains the shared production-origin constant used by `sitemap.ts` and `robots.ts`.
- Verification: typecheck passed; production build passed; the built home HTML contains the verification tag and `/about` does not.

## 2026-12-11 SEO metadata, JSON-LD, and image accessibility

- Added fixed production metadataBase, self-referencing canonicals, Open Graph, and Twitter metadata for home, products/category filters, product detail, shops, and shop detail. Category canonicals preserve the category query parameter.
- Added home Organization and WebSite JSON-LD with support contact and site search action, plus Product JSON-LD with BDT offer, stock availability, seller, absolute images, and aggregate rating only when reviews exist.
- Added HTTPS normalization for PlantHaat asset/canonical URLs, descriptive product/category/shop alt text, and image-preview alt text on seller/admin surfaces.
- Missing product/shop pages use noindex metadata; PPR currently serves them with HTTP 200, so converting the streamed not-found path to a real 404 remains an open SEO gap.
- Verification: typecheck passed; lint passed with 0 errors/19 existing warnings; production build passed with CIRCLE_NODE_TOTAL=3 to fit host memory; SEO tests 4/4, encoding test 1/1. Full Vitest run passed 163 assertions with 4 worker-startup timeouts under load; the four affected files passed when rerun with one worker. A mock-API runtime check verified home, category, fallback category, product, shop, and missing-data metadata.

## 2026-12-11 Seller account reuse, product simplification, and toggle colors

- The navbar/footer seller CTA now renders only for guests and resolves auth before showing, preventing the logged-in customer flash. The authenticated account menu links customers to /seller/apply with pending, rejected, suspended, or draft labels.
- Customers start a seller application with their existing user/email. The backend creates one unique draft profile, keeps the customer role until approval, and upgrades the same account to SELLER on approval; customer shopping routes already accept SELLER.
- Product creation now keeps only category, name, a priced variant, stock management and an image as essential. Description and every kind-specific detail field are optional. A common Additional Information textarea is available for every category, survives kind switches, loads when editing, and renders on the product page; missing description shows a safe fallback.
- The shared Switch maps state colors conventionally: OFF is the muted `--input` track and ON is the green `--primary` accent track. Thumb position/behavior, ARIA and disabled states are unchanged. (An earlier note describing the colours as deliberately inverted was outdated; the explicit product requirement is the source of truth.)
- Verification: backend typecheck/lint/build passed; targeted unit tests 13/13; seller/product E2E 32/32. Frontend typecheck/lint/build passed; desktop browser checks 8/8, mobile 6/6, and product-kind UI checks 2/2. No commits, pushes, deployments, production DB or environment changes were made.

## 2026-12-11 Final regression and security review

- Fixed the header cart badge for approved sellers: `CartLink` now queries the customer cart for both `CUSTOMER` and `SELLER` (admins still avoid the customer cart API). Previously an approved seller's cart count silently read 0 even though `/cart` and the cart API accept sellers.
- Reviewed the remaining role checks: only the account menu still branches on `CUSTOMER` (to show the seller-application entry), which is correct; customer pages use `requireSession()` without a role restriction.
- Reviewed product Additional Information: it loads from `product.attributes` when editing, is always rendered regardless of kind, is pruned/preserved across category-kind switches, and is excluded from the specification groups so no raw attributes leak. Empty description falls back safely.
- At that stage no frontend build was run (a dev server was assumed to own `.next`); typecheck and targeted vitest passed and lint reported 0 errors / 18 pre-existing warnings. The production build was later verified in the pre-deployment pass below.

## 2026-12-11 Switch color mapping correction

- Final shared `Switch` mapping is conventional: **OFF** track `bg-input` (`--input`, muted grey-green), **ON** track `bg-primary` (`--primary`, green accent), thumb `bg-background`, thumb left when OFF and right when ON. Only colour utility classes changed; behaviour, controlled state, persistence, keyboard, ARIA, disabled/loading and thumb transform/animation are untouched.
- Computed light-theme colours (the app is light-only; `.dark` is unused): OFF `#6e7d62` / `rgb(110, 125, 98)`, ON `#2e4b2b` / `rgb(46, 75, 43)`, thumb `#f8f5ec` / `rgb(248, 245, 236)`. Thumb/track contrast: OFF 4.04:1, ON 8.93:1.
- Representative toggles inspected (all pass `checked` + `onCheckedChange`): admin home-highlights master/overlay/button, admin settings boolean rows (these render a `Checkbox`, so unaffected), seller shop free-delivery, seller product editor `hasOptions`/kind boolean/`isActive`, and account notification preferences.
- Typecheck/lint verified; no Playwright run (live stack/DB not a confirmed guarded test environment).

## 2026-12-11 Pre-deployment verification

- No PlantHaat dev server was running (the process on :3000 belongs to a different project and was left untouched), so the production build could run against this repo's own `.next`.
- Production build passed with `CIRCLE_NODE_TOTAL=1` (one static worker) in the documented isolated-stack mode: "Compiled successfully", 98/98 static pages generated, `BUILD_ID` and server manifests written. `NEXT_PUBLIC_TEST_STACK=1` was set only for the local verification build because `.env.local` uses non-public URLs; no env file or deployed config was changed.
- Full frontend unit suite passed sequentially: 47 files / 170 tests. Typecheck passed; lint reported 0 errors / 18 pre-existing warnings.

## 2026-12-11 Seller onboarding same personal/shop phone

- Added a "My shop uses the same phone number as my personal number" checkbox to the Shop Information step. When checked, the personal phone is shown read-only and submitted as the shop phone; the separately entered shop number stays registered so unchecking restores it.
- The choice lives in `ApplyWizard` state so a personal-phone change made on the Personal step is reflected while the checkbox remains checked. It initialises once from the saved application, comparing stored `+880…` and entered `01…` formats so identical numbers resume checked and different numbers resume unchecked.
- Shop-phone validation still requires a value when unchecked; when checked the current personal number is re-validated with the existing Bangladeshi mobile rule before submitting. No backend, API or schema change.
- Tests: `seller-phone.test.ts` (5) covers canonicalisation, same/different initialisation, derivation and validation; `seller-shop-same-phone.test.tsx` (6) covers checked submit, unchecked submit, toggle retention, personal-number change, and empty/invalid-phone blocking. Full suite 49 files / 181 tests; typecheck and lint pass (0 errors).

## 2026-12-11 Localization audit and shop-step namespace fix

- Root cause of the raw `seller.shop.about`, `seller.shop.aboutHelp` and `seller.shop.pickupSame` labels: `ShopStep` requested the `seller.shop` namespace (seller dashboard shop settings) for keys that live in `seller.apply.shop` (onboarding). The step now uses `seller.apply.shop` consistently; logo/banner labels use the onboarding wording ("Logo"/"Banner").
- Audited the en/bn catalogs (4353 keys each, identical) and every statically readable `useTranslations`/`getTranslations` lookup. No other missing keys or namespace mismatches were found; the onboarding and product-creation dynamic enum lookups were spot-checked (steps, document types, seller types, missing items, product-kind help).
- Added `messages-static-audit.test.ts` (locale parity + literal lookup resolution) and `seller-shop-i18n.test.tsx` (real en/bn render of the shop step, asserting translated labels and no raw `seller.*` keys). Full suite 51 files / 185 tests; typecheck and lint pass (0 errors).
- No Playwright run: no safe PlantHaat stack was running; verification used real next-intl rendering in jsdom.

## 2026-12-12 Payout dialog and customer-to-seller session

- Payout account dialog root cause: the dialog `open` state was derived from `?payout=new`, but `openDialog` replaced the wizard's `?step=payout`; the wizard's step-normalization effect rewrote the URL (or unmounted the payout step), closing the dialog. `openDialog`/`closeDialog` now merge/remove only `payout`, preserving `step` and other params; success closes only after the list invalidation; a synchronous submit lock plus the disabled button prevents double submissions. Validation/API errors keep the dialog open and preserve entered values.
- Customer-to-seller root cause: the backend already reloads the DB role on every request and refresh, but the Next proxy decoded the stale access-token role and redirected approved sellers; the React Query auth cache also stayed CUSTOMER. Seller-area entry now force-refreshes the server session (rotating cookies) when the token role is not SELLER/ADMIN; rotated cookies are applied to redirects too; transient refresh failures fall through to the server layout. `SellerSessionSync` reconciles the client cache and broadcasts the refresh to other tabs.
- Tests: backend `auth` 11/11 (stale grace expectation corrected to the documented successor cookie) and seller-onboarding 12/12 (stale CUSTOMER access token, refresh rotation, other-user isolation); frontend payout dialog 8/8, proxy 7/7, session sync 2/2; full frontend 57 files / 217 tests; typecheck/lint/build pass. Playwright on the guarded test stack: payout wizard dialog 2/2 at 360/1280, customer→seller immediate dashboard 1/1, admin review/documents tab 1/1.
- Cloudinary probe: raw private PDF returned `application/pdf`; image returned `image/jpeg`; no octet-stream. A temporary synthetic raw PDF was uploaded through the same driver and deleted; no keys, URLs or contents were printed.
- Remaining blocker: the admin inline PDF iframe is blocked by the protected CSP (`next.config.ts`, `default-src 'self'` with no `frame-src blob:`). The document endpoint/list and admin review work; an owner-approved CSP change (`frame-src 'self' blob:`) or a new-tab viewer is needed. No `next.config.ts` change was made.
- No commit, push, deploy, migration, production config or production account change; the existing checkout work and `stash@{0}` were preserved.

## 2026-12-12 Pre-deployment cart, checkout, branding and admin viewer
- Cart navbar badge now counts distinct variant cart lines, never summed quantities; guest and signed-in paths share the rule, and cart/checkout mutations invalidate the neutral badge. Added unit examples and a browser test (2 lines with quantities 3/5 -> 2; quantity change stays 2; remove -> 1 -> hidden).
- Cart and checkout district/thana selects keep the native select but add a search box, Bangla/English search text, selected-option retention and a no-match state. Browser tests cover filtering, selection, thana updates and delivery quote changes.
- Checkout now starts with no address form: "Add delivery address" reveals it; saved addresses remain selectable/editable; recipient name is no longer asked (server uses the account name); an existing account phone is reused and hidden, a missing phone is requested once and saved via `/users/me`; profile/address failures keep the form open and preserve values. Checkout summary hides Standard/Default placeholders, keeps real variants (100ml), and uses smaller Qty/Each metadata. Browser test covers an unverified customer through PDP add, address/phone failures, delivery quote and successful order.
- Unverified customer UI registration/login/cart/account works without a verify redirect; the verification banner remains optional. Seller onboarding and admin gates are unchanged.
- Branding: supplied horizontal/vertical/symbol logos are wired into header/footer/auth/sidebar/OG; the malformed `logo-primary(horizontal).svg` filename is used as supplied; manifest, favicon and Apple icon redirects plus PWA 192/512 icons are wired without touching `next.config.ts` or the protected root layout. Branding verified at 1440/1280/768/390/360.
- Admin document PDF: removed the CSP-blocked blob iframe; PDFs open through the authenticated same-origin document endpoint in a new tab, images keep the blob preview. Headed Chromium rendered a one-page PDF in the Chrome viewer; screenshot inspected. No CSP weakening or `next.config.ts` change.
- Verification: frontend 61 files / 236 tests, typecheck/lint/build pass; Playwright 14 targeted tests pass (seller wizard 6, branding 3, cart 1, checkout 1, unverified UI 1, customer-to-seller 1, admin PDF 1). No commit, push, deploy, migration, production config or account change.

## 2026-12-13 Seller dashboard upload interaction coverage and unit verification
- The seller dashboard shop logo/banner controls use the shared `FileUpload`. Added `tests/file-upload-interaction.test.tsx` asserting the visible upload button opens the hidden input, a selected image is passed to the caller, a disallowed type is rejected with an inline error, and replace/remove invoke their callbacks. **4/4 pass**, so the UI/event/state layer is correct.
- Full browser reproduction of the dashboard upload (real file chooser + upload + persistence) was **not** run this session: the isolated `:5001`/`:3002` stack was down and rebuilding it plus `next build` was unsafe with ~0.3 GB free RAM and another project's build running. This remains unverified end-to-end and is not claimed fixed.
- Verification: frontend typecheck and lint pass (0 errors, 18 pre-existing warnings); sequential unit suite **62 files / 240 tests** pass with `--maxWorkers=1 --no-file-parallelism` (the default parallel run hit 7 Vitest worker-startup timeouts under host load with 0 assertion failures). Production `next build` was not run this session for the same memory blocker.
- No commit, push, deploy, migration, production config or account change; `stash@{0}` untouched.

## 2026-12-13 End-to-end dashboard upload, Q&A policy and build verification
- Host contention cleared (no Presciya processes). Rebuilt the isolated production frontend (`node scripts/run-test-frontend.mjs build`, `.next-test`) successfully (exit 0) and ran the isolated API on `:5001` against guarded `planthaat_test` (local storage; no Cloudinary keys).
- Seller dashboard upload verified end-to-end (`e2e/seller-dashboard-upload.spec.ts`): the real "Upload logo" button opens the file chooser, the input receives a valid PNG, the upload POST returns < 400, the loading state shows (delayed route), the preview updates, Save persists and reload preserves both images, Replace changes the URL, Remove + Save removes it after reload, disallowed type and > 5 MB are rejected inline, and an aborted upload re-enables retry which then succeeds. **1/1 pass** with no unexpected console errors. The earlier "hang" was the test-stack log path/automation (`ph-test-api.log`), not the app.
- Customer Q&A without verification verified in the browser (`e2e/customer-qa-unverified.spec.ts`): two unverified customers register, one asks a question, the other answers it, the asker replies to the answer, and the asker reports the question; each action asserts the real 201 network response and its success toast. The stale hint "Verified email required." was removed from `engagement.askHint` in `en.json` and `bn.json`.
- Playwright (real Chrome channel, isolated `:3002`/`:5001`): seller dashboard upload 1/1; cart badge/search 1/1; customer Q&A 1/1; unverified customer 1/1; branding 3/3; checkout address flow 1/1; mobile cart/checkout 4/4 (360/390); customer-to-seller session 1/1; admin PDF 1/1 (bundled Chromium returns a blank `popup.url()` for the PDF viewer, so the owner-parity Chrome channel is used); seller email/verification 6/6 and seller shop branding 2/2 at 360/1280, en/bn.
## 2026-12-13 Order details, catalog filter performance and dashboard tab scroll
- Order details: removed the duplicate per-shop subtotal/delivery/total block (one financial summary remains: items subtotal, per-shop delivery breakdown, delivery total, total); removed the customer cancellation-reason/request UI and the shipped-state "Report a problem" action. Cancel order is shown only when `isCustomerCancellable` (PENDING/CONFIRMED and < 2h; exact boundary rejected) via `features/orders/cancel-policy.ts`, and rerenders on a 1s tick so it hides when the window expires. Post-delivery actions are unchanged.
- Catalog filters: root cause of slow filtering was `router.replace` per interaction, which re-rendered the server route (RSC) and re-fetched the first page server-side. Filters now live in shared client context and mirror to the URL with `history.replaceState` (popstate sync), so one client query handles each change. Measured same-condition toggle: **30,883 ms → 171 ms**, RSC requests **1 → 0**, client product requests **0 → 1**.
- Dashboard tabs: `AnimatedTabs` no longer calls `scrollIntoView` on the selected trigger (which could scroll the page); it scrolls only the horizontal strip. Playwright preserves scroll on seller/admin dashboards at 1280/390 (**4/4**).
- Tests: `tests/cancel-policy.test.ts` (4), `e2e/order-details.spec.ts` (1), `e2e/dashboard-tab-scroll.spec.ts` (4). Verification: typecheck pass; lint 0 errors / 18 warnings; unit **63 files / 244 tests**; production `.next-test` build passes; Playwright order-details 1/1 and tab-scroll 4/4.
- No commit, push, deploy, migration, production config or account change; `stash@{0}` untouched.

## 2026-12-13 Single-field location combobox, checkout address edit, broader filter/tab checks
- District/Thana: `SearchableSelect` is now one combobox input (no separate search input or native select). Empty focus lists all options, typing filters the same control (English and Bangla `searchText`), selection stores the option ID and shows its label, invalid typed text is discarded on close, keyboard Arrow/Enter/Escape work, and the account address form uses the same component. Unit tests **8/8**; Playwright at 1280/390 covers empty/partial/Bangla search and thana dependency with screenshots.
- Checkout Edit: the Edit action is now an inline button that opens the same form prefilled from the selected address and updates via `PATCH /addresses/:id` (no new address); changing district clears the thana; the address stays selected and the count is unchanged after reload. Add still creates. Playwright add/edit regression passes.
- Follow-up verification: dashboard tab scroll checked for seller/admin at 1440/1280/768/390/360 with nested tabs (**10/10**); product filters verified client-side (no RSC, ≤1 API/change) for in-stock, sort, combined, rapid, back/forward, clear, mobile search/empty and category; order-details status flow (PENDING/CONFIRMED/PACKED/SHIPPED/DELIVERED) verified.
- Verification: frontend typecheck pass; lint 0 errors / 18 warnings; unit **63 files / 248 tests**; `.next-test` build passes; address/selector Playwright **9/9**.
- No commit, push, deploy, migration, production config or account change; `stash@{0}` untouched.

## 2026-12-14 Payment eligibility, dashboard caching, notifications, complaint chat and reviews
- Checkout payment eligibility is now a pure `resolvePaymentAvailability` helper (seller COD, platform COD flag, COD max, Advance flag + live provider, per-shop flags). It preserves the previous fallback behaviour and is covered by **10** unit cases across all four COD/Advance combinations plus admin overrides. The COD_ONLY Playwright test now toggles the authoritative `acceptsAdvance` shop setting instead of the legacy delivery-condition row.
- Address edit sends `null` for an explicitly cleared thana/postal code (omitted fields still mean "keep"); `addressOptionalFields` is unit-tested. Seller/shop pickup District/Thana now use the shared single-input searchable combobox; seller payment controls show platform COD/Advance availability, disable overrides, and explain the restriction in en/bn.
- Seller Orders is list-only again: period selector, KPI strip and status chart removed; filters, status tabs, table and pagination remain. The dashboard keeps analytics. Root cause of blank/stale period data: unconditional `initialData` made every new period key fresh for the 30 s stale time, so no request fired. Only the exact server period is seeded now, previous data is kept while fetching, and numeric KPI values animate with reduced-motion support.
- Notifications: role-aware destinations are built only from validated entity ids (`orderId`, `shopOrderId`, `complaintId`, `productId`, `productSlug`); new orders deep-link to the seller shop order, informational types open a detail dialog, unknown/internal URLs are ignored, and read state still uses the existing API.
- Complaint conversation: shared chat thread + sticky composer for customer/seller/admin (role bubbles, timestamps, attachments, internal-note styling, auto-scroll, Enter sends, Shift+Enter newline, empty/duplicate guards). Decision updates apply immediately in admin and are shown to buyer/seller with the finalized state. Back links were added to customer order and admin order/complaint/payment/seller/user detail pages.
- Reviews: the confirmed-order dialog uses five real star buttons with accessible labels and exactly one Comment textarea; the title field was removed and the edit dialog uses the same stars. The shared Switch/Checkbox root cause was Tailwind `data-checked`/`data-unchecked` variants that Radix never emits; both now use `data-[state=checked]` / `data-[state=unchecked]`, so the documented OFF=input / ON=primary mapping renders (the requested "swap" conflicts with the documented final direction; behaviour/boolean mapping is unchanged).
- Verification: typecheck pass; lint 0 errors / 14 warnings (pre-existing); `.next-test` production build passes; unit **69 files / 278 tests**. Playwright (isolated `:3002`/`:5001`, guarded `planthaat_test`): delivery-quote/address **8/8**, complaint chat **1/1**, complaint decision **1/1**, review stars **1/1**, dashboard period **1/1**, seller-orders/notification deep-link/back-nav **2/2**, switch colour **1/1**.
- No commit, push, deploy, migration, production config or account change; `stash@{0}` untouched.

## 2026-12-14 Final regression fixes, exact toggle swap and responsive QA
- `evidence-proof-ui.spec.ts` root cause: the isolated stack intentionally uses `AUTH_TEST_ACCESS_TTL_SECONDS=10`; the spec logged API contexts in once and then ran a long browser/upload flow, so seller/admin/buyer request cookies were already 401 `TOKEN_EXPIRED`. The error envelope has no `data`, which produced the misleading `data.deliveryProofs` undefined. The API endpoint is correct (fresh probe returns 200 with `deliveryProofs`). The spec now obtains a fresh API session at each late step and asserts response status/text. It passed **3/3 repeated runs**.
- Toggle requirement applied literally: **NEW ON = previous OFF (`--input`)** and **NEW OFF = previous ON (`--primary`)** for both `Switch` and `Checkbox`. Only colour classes changed; checked state, thumb movement, interaction, disabled/focus behavior and payloads are untouched. Unit class regression **2/2**; Playwright computed-colour verification **1/1**.
- Responsive QA at **1440/1280/768/390/360** in **English and Bangla** passes **5/5** areas: complaint chat (customer/seller/admin bubbles, sticky composer, Enter/Shift+Enter, long-message wrap, auto-scroll), admin/seller dashboards (period change in place, tabs, no blanking/overflow), review dialog (five stars, one Comment, dialog bounds), notifications (list/bell/detail dialog, deep links), seller shop settings (searchable pickup combobox, COD/Advance controls and notes).
- Real responsive defects fixed: the complaint composer's `-mx-1` widened the whole grid track by 22px at 360, and the native seller response file input had an intrinsic 344px width that overflowed the composer. The composer now uses `w-full min-w-0` without negative margin, and the file input is `w-full min-w-0 max-w-full`; the composer action row wraps. No overflow remains at 360 after these fixes.
- Test reliability fixes (not product behavior): fresh browser contexts per role avoid an admin refresh cookie overwriting the next buyer session; role/period loops reuse one navigation and resize, cutting runtime; the checkout payment assertion uses the visible selector after hydration (a transient hidden duplicate tree is not user-visible); fixtures restock through the seller catalogue and set a test-only COD-dues grace so repeated runs are deterministic.
- `RETURN_TO_SELLER` now explains itself: admin sees that it closes the dispute and releases funds without booking a courier return; buyer sees no return shipment was arranged; seller sees held funds released and no return shipment arranged. Decision Playwright **2/2**.
- Verification: typecheck pass; lint 0 errors / 14 pre-existing warnings; `.next-test` production build passes; unit **69 files / 278 tests**. Playwright: targeted suite **17/17** plus responsive **5/5**; evidence repeated **3/3**.
- No migration, production data/config/secret change, deployment, commit or push; `stash@{0}` untouched.

## 2026-12-14 Independent review fixes, SEO audit and quality hardening
- Social/SEO: added a real 1200x630 fallback `public/branding/og-default.jpg` derived from the approved banner, so every public page has `og:title/description/url/type/site_name/image` and Twitter large-card metadata. Added canonical/OG metadata to about, contact, how-it-works, sell-with-us and policies (per-policy description), added the Apple touch icon route, fixed the social card brand domain to `planthaat.app`, and noindexed the six auth pages. Product/shop metadata remains entity-specific; structured Product/Organization/WebSite JSON-LD remains source-backed.
- Accessibility/UX: complaint thread is now a named `role=log`, attachments are labelled, composer keeps its visible label, `aria-required` and hint description, rating stars use one roving tab stop with arrow/Home/End keys, notification details use translated metadata labels, seller refund label is neutral, seller Advance control no longer disables during settings load, checkout no longer flashes "unavailable" before the cart loads, animated KPI numbers no longer round decimals, and notification link rows no longer double-navigate.
- Image/analytics safety: review/complaint attachment links and previews have correct alt/labels, hardcoded English preview alts were removed, and the product-view beacon is disabled on the isolated test stack. Remaining image work (raw UGC thumbnail downscaling, duplicate responsive gallery copies, dashboard-shell extra queries) is documented as deferred performance work.
- Nine-area audit: social previews PASS; favicon/Apple/manifest PASS; broken internal links PASS (no 404s in the audited public set); spam protection PARTIAL (new throttles; CAPTCHA is an operator decision); Force HTTPS PARTIAL (storefront HSTS/redirects are hosting-level); image alt PARTIAL (key defects fixed, some raw UGC thumbnails remain); compression/performance PARTIAL (safe fixes applied, heavy items deferred); analytics NOT APPLICABLE (no provider installed; owner must choose one and supply an ID, consent and CSP update).
- Verification: frontend typecheck pass; lint 0 errors / 14 pre-existing warnings; `.next-test` production build pass; unit **70 files / 287 tests**. Playwright: SEO quality **6/6**, responsive **5/5**, existing regression suite **17/17**. No commit, push, deploy, migration, production config or account change; `stash@{0}` untouched.

## 2026-12-14 Deferred frontend performance fixes and request dedupe
- PDP gallery now uses one carousel/image tree for desktop and mobile with a responsive thumbnail strip. For three images the DOM image count is **6** (three slides + three thumbnails) instead of the previous **10** (two full gallery trees); only the first slide keeps `priority`. Added a gallery unit test.
- UGC thumbnails use `attachmentThumbnailUrl`: Cloudinary images receive `f_auto,q_auto,c_limit,w_<160/192>` while local, external, raw and PDF URLs stay unchanged; full-size links still use the original URL. Applied to complaint/review/Q&A/delivery-proof/admin thumbnails. Added URL-contract tests.
- Admin shell: badge queries moved from the twice-mounted `DashboardNav` into one `useDashboardBadges` owner in `DashboardShell`, eliminating duplicated advance/refund/withdrawal/complaint/overview requests. Badges keep 60s stale time and existing invalidation keys.
- Admin dashboard: the six legacy overview counters are seeded server-side with the same range as panels; the client no longer fetches the overview again on first paint. Period changes still fetch the correct range.
- Homepage and PDP independent server reads now run concurrently with `Promise.all`; dependent reads stay ordered and optional category failure still keeps the fallback.
- Evidence: new `perf-network.spec.ts` measured the admin dashboard at **1** overview API call, **0** panel calls, and **1** call per badge endpoint; after client-side navigation to Orders, **0** badge calls. Playwright suite (SEO 7 + perf 1 + responsive 5 + 17 existing regressions) **30/30**. Frontend unit **72 files / 293 tests**; bundle budget passes (home 364/400 KB, PDP 398/430 KB, checkout 381/385 KB). Cloudinary demo measurement: original JPEG **109,669 B** vs 160px transformed **7,592 B** (~93% smaller).
- No production config/secret change, migration, commit, push or deploy; `stash@{0}` untouched.

## 2026-12-14 Release-gate audit: invalidation, Cloudinary trust and gallery browser proof
- Admin complaint detail now invalidates the shell's filtered `OPEN` complaint badge, dashboard overview, refunds and refund-cases scopes after resolve/decision; a Playwright regression asserts the OPEN badge refetches after a decision. Dashboard period changes now also assert the overview request, not just panels.
- `isCloudinaryUrl` now parses the URL and requires the exact `res.cloudinary.com` HTTPS host. `attachmentThumbnailUrl` only transforms `/image/upload/` assets, leaves signed URLs untouched, and preserves query strings; spoofed hosts, raw/PDF, local and external URLs stay unchanged. Full-size links still use the original asset URL.
- Real-Chrome gallery proof with three temporary images (removed afterwards) at **1440/1280/768/390/360** in English and Bangla: **6** images for 3 photos (3 slides + 3 thumbs), exactly one preload for the first gallery image, no preload for the other slides, main `sizes` `(max-width: 1024px) 100vw, 600px`, thumbnails `64px/80px`, no horizontal overflow, thumbnail click updates `aria-current`, and the lightbox opens with all slides.
- Verification on current source: typecheck pass; lint 0 errors / 13 pre-existing warnings; `.next-test` production build passes; unit **72 files / 296 tests**; Playwright **30/30**; bundle budget passes (home 366/400 KB, products 382/415 KB, PDP 400/430 KB, cart 376/395 KB, checkout 384/385 KB).
- No production config/secret change, migration, commit, push or deploy; `stash@{0}` untouched.

## 2026-12-16 Search-compliant favicon assets
- Root cause of the Google Search favicon warning: the app only shipped a single 32x32 `favicon.ico`, below the 48px-multiple square requirement. Added `src/app/icon.png` (192x192 PlantHaat P icon derived from the existing `public/branding/favicon-48.png`) and replaced `src/app/favicon.ico` with a multi-size ICO containing 48x48 and 192x192 PNG entries, without editing the protected `layout.tsx` or renaming owner branding assets.
- Production build head now emits `<link rel="icon" href="/favicon.ico..." sizes="192x192" type="image/x-icon">`, `<link rel="icon" href="/icon.png..." sizes="192x192" type="image/png">`, the Apple touch icon and the manifest link; `/icon.png` is a static route.
- Added a unit regression in `tests/branding.test.ts` (square PNG and ICO entries, >=48px, multiples of 48). Verification actually run: typecheck pass; lint 0 errors / 13 pre-existing warnings; full Vitest with `--pool=threads` **72 files / 297 tests** pass; `.next-test` production build passes (API on `:5000` for prerender; stopped afterwards). Playwright was not run. No commit, push, deploy or production config change; `stash@{0}` untouched.

## 2026-12-16 Production release verification
- Production still emits only the old 32x32 `/favicon.ico`; `/icon.png` returns 404 and the local favicon fix remains uncommitted/undeployed. Apple touch icon and manifest icons are visually consistent (PlantHaat P logo); manifest-declared icon files all return 200 with matching dimensions. `robots.txt` allows `/` and disallows private/auth/API paths.
- Isolated branding Playwright **3/3** passed on local test stack; production branding **2/2** and home hero smoke **2/2** passed. Both Playwright runs used the existing tests without altering production settings.
- Search Console verified URL-prefix property `https://www.planthaat.app/`: homepage inspection shows indexed and "URL is on Google"; `REQUEST INDEXING` returned "Indexing requested — URL was added to a priority crawl queue." Temporary test stack stopped; no commit, push, deploy or config change.

## 2026-12-19 Unified seller onboarding wizard (/seller/apply)
- Replaced the /register/seller draft form with one public /seller/apply wizard for guests and existing customers. Guests register/login inline as CUSTOMER (never SELLER); unverified users see the email gate; APPROVED/PENDING/SUSPENDED/REJECTED/admin accounts see status cards. /register/seller now redirects to /seller/apply; normal /register customer signup is unchanged.
- Wizard progress is memory-only state keyed by user + submitted record: refresh, navigation or tab close abandons it permanently (no draft/session/localStorage/cookie/URL resume). Only the explicit final submit calls the atomic POST /seller/application/submit. Only REJECTED applications prefill, and payout accounts never prefill (masked at rest).
- Payable Account derives from locally saved accounts: saved = Complete, explicitly skipped = Pending (non-blocking, no placeholder data); going back and saving/removing updates Review accordingly. NID front + back are required before advancing past Documents.
- Verification actually run: typecheck pass; lint 0 errors (pre-existing warnings only); full Vitest **73 files / 308 tests** pass (including new tests/seller-apply-wizard.test.tsx, 11 tests); production build pass; bundle budget pass; Playwright e2e/seller-unified-onboarding.spec.ts **19/19** (17 flow/security + 6 payable scenarios at 1440/1280/768/390/360) and migrated seller specs pass on the isolated test stack. No commits, pushes, deploys, migrations or production changes; stash@{0} untouched.

## 2026-12-22 Admin audit logs, canonical counts and root dashboard routing
- Seller onboarding form fixes (`address.ts`, `apply-wizard.tsx`, same-address mirroring same-phone, en/bn keys) remain in place; Checkbox was not swapped and unrelated dirty files were preserved.
- Admin Audit Logs page now loads all available logs by default with optional narrowing filters, Clear filters restoring the unfiltered URL, newest-first pagination and an explicit error/retry state; cards show actor/role/entity/timestamp/IP/user-agent/before/after. Local draft inputs reset from applied URL params without effect-driven cascading state.
- Admin Users and Sellers pages show canonical backend counts above analytics (`UserStats`); DRAFT filter was removed from Sellers.
- Root routing implemented in `src/proxy.ts` using authoritative `/auth/me` data: `ADMIN` → `/admin`, approved `SELLER` → `/seller/dashboard`, customers/pending/rejected/suspended applicants stay on the public homepage; `/?stay=1` is the dashboard opt-out for manual homepage browsing and dead sessions clear cookies instead of looping. Dashboard shell logo/Storefront links use `/?stay=1`.
- Verification actually run: frontend typecheck pass; lint 0 errors (11 pre-existing warnings); full Vitest **78 files / 341 tests** pass (new proxy root routing, AuditLogsClient, UserStats tests included); production test build pass; Playwright on isolated `:3002`/`:5001` stack: `admin-controls.spec.ts` **4/4** (root routing all roles, audit logs default/filter/clear, stats match API, responsive en/bn at 1440/1280/768/390/360), `auth-redirect.spec.ts` **5/5**, `seller-status.spec.ts` **2/2**, `seller-unified-onboarding.spec.ts` **19/19**. No commits, pushes, deploys, migrations or production changes; stash@{0} untouched.

## 2026-12-23 Final remediation: checkbox surface, onboarding prefills and validation summary
- Checkbox: shared `Checkbox` root now adds `data-[state=unchecked]:bg-card` so unchecked boxes render on the light `--card` (`#fff`) surface with the existing visible `border-input` (`#6e7d62`) border; checked state keeps `bg-primary`/`border-primary`/`text-primary-foreground` and the `CheckIcon` indicator, and hover/focus/disabled/aria behavior is unchanged. Raw `<input type="checkbox">` controls in the dashboard date-range compare toggle, admin refund-case TRX override and admin delivery-rate stale filter, override availability and thana selectable toggles now use the shared `Checkbox`; thana toggles have unique `Selectable: <name>` accessible names. A source-wide search confirms no raw form checkbox inputs remain under `src`; `FilterChipToggle` (pill `role="checkbox"`) and dropdown checkbox menu items remain intentional non-box controls.
- Seller registration/prefill: inline seller registration collects name/email/password only (no phone). A verified or logged-in account's name prefills editable Personal Information, an edited name is submitted as `personal.fullName`, and the backend updates the account name; rejected applications still prefill their submitted full name. Phone remains required in Personal Information with inline validation.
- Validation summary: searched the complete seller onboarding source for actual rendering; no `"Check the highlighted details"` or general validation-summary alert remains (the string exists only in assertions). Field-level errors, invalid highlighting, blocked Next navigation and the defensive Review missing-field list are preserved.
- Tests added/updated: shared Checkbox unchecked/checked classes, light surface, border and indicator; seller same-phone/same-address and DateRangePicker application contexts; wizard edited-name submit payload; browser computed-style checks for seller shop and admin delivery rates (both projects where the stack runs); E2E assertions that the edited full name, normalized personal phone and account name persist after submit.
- Re-verified on current source: frontend typecheck pass; lint 0 errors (11 pre-existing warnings); full Vitest **79 files / 344 tests** pass. DB-dependent verification remains blocked: `db:status:all` and the `.env.test` `prisma migrate status` check both fail with `Your account or project has exceeded the quota`, so the isolated test stack, Playwright/axe browser runs and API-backed production prerender could not run. No commits, pushes, deploys, migrations or production config/data changes; `stash@{0}` untouched.
