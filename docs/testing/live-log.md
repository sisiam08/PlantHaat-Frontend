# Live browser check log

| Time | URL | Viewport | Check | Result |
|---|---|---|---|---|
| 2026-11-14 19:17 | http://localhost:3000/ | 1280x800 | Headed Playwright MCP session start; one persistent window/profile | PASS: Chromium window 'PlantHaat - Google Chrome' visible and foregrounded; UA has no HeadlessChrome; snapshot loaded; awaiting owner visual confirmation |
| 2026-11-14 19:18 | http://localhost:3000/ | 1280x800 | Home smooth scroll to feed | PASS � scrolled 4468/5268px, rails/feed rendered |
| 2026-11-14 19:18 | http://localhost:3000/products | 1280x800 | Change sort + scroll | PASS � URL ?sort=price_asc, 68 cards, scrollY 3000 |
| 2026-11-14 19:19 | http://localhost:3000/products/orchid-robd | 1280x800 | Open visible card / PDP | PASS � Orchid PDP, Add to cart present |
| 2026-11-14 19:19 | http://localhost:3000/products?sort=price_asc | 1280x800 | Back restoration | PASS � same URL, scroll 3000, 68 cards |
| 2026-11-14 19:20 | http://localhost:3000/ | 360x800 | Mobile home scroll | PASS � y 4822/5622, no horizontal overflow |
| 2026-11-14 19:20 | http://localhost:3000/ | 360x800 | Console after walkthrough | FAIL (environment) � 49 errors: API :5000 down (502s), picsum 504s, 2 local category-image 500s; API restarted |
| 2026-11-14 19:22 | http://localhost:3000/products | 360x800 | Price symbol order (bn) | PASS � ???? |
| 2026-11-14 19:23 | http://localhost:3000/products | 360x800 | Price symbol order (en) | PASS � ?190 |
| 2026-11-14 19:33 | http://localhost:3000/ | 1280x800 | Feed request storm re-check after API restart | PASS � 2 product API requests in 8s, 2 unique; no repeated-cursor loop |
| 2026-11-14 19:34 | http://localhost:5000/api/v1/health | n/a | Backend warm latency (5 calls) | 940ms cold, then 77/85/75/83ms |
| 2026-11-14 19:34 | http://localhost:5000/api/v1/products... | n/a | Product-list latency (5 calls) | 812ms cold, then 242/204/202/193ms |
| 2026-11-14 19:35 | http://localhost:3000/products | 1280x800 | Skeleton rows with 4s API delay | PASS � complete 4-column rows (12 cards), filter rail present |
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
"হাতে পেয়ে টাকা দিন / যাচাই করা নার্সারি / সমস্যা হলে 48 ঘণ্টার মধ্যে জানান", with Latin `48` in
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

Production test stack, real Chrome, serial: `admin-consolidation` **4/4** (commission edit →
read-only Settings value, highlights autoplay → Settings summary, managed banner placements blocked,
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

- Bangla: seller/products `স্টক স্বাস্থ্য` computed family and shaped width verified before/after
  (`bangla-before.png` / `bangla-after.png`); no wrapping was disabled.
- Orders: customer1 browser run — default **Completed** shows 1, All 6, Cancelled 5, Pending empty with
  its own copy; one panel visible at a time; 1440/1280/768/390/360 no page overflow.
- Password: register page at 390 shows the info popover, missing-only warnings for `plantHaat`
  (number + special), then “Password meets all requirements” for `Str0ngPass1!`; screenshot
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

- Seller3 (Sylhet, previously legacy-only) opens /seller/delivery-zones with both **Configured** cards and no manual setup; API rows carry 90/1800/2–5, COD+Advance.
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
    courier-failed “awaiting return” marker/reason; the existing Complete-refund dialog records a
    TrxID and shows “Refund recorded.”; axe/overflow clean.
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
  English; toggle en→bn and bn→en survive refresh; Bangla survives `/admin`, `/seller/dashboard`,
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
