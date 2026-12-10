# Frontend Agent Rules

Scope: this repository only. The workspace root `AGENTS.md` still applies where it does not
conflict with these repo-specific rules.

## Repository

- Next.js 16 App Router, React 19, Tailwind v4, shadcn/Radix, TanStack Query, next-intl.
- Work on the current checked-out branch unless the task explicitly changes it. Check
  `git status` and `git stash list` before editing.
- Never force-push, rewrite history, reset hard, or commit/push/deploy unless explicitly asked.

## Protected Work

- Do not apply, drop or modify `stash@{0}`.
- Do not modify `next.config.ts`, `src/app/layout.tsx` or `src/i18n/request.ts`; these overlap
  protected owner work.
- Preserve `frontend/.vercel/` metadata.
- Preserve `docs/reference/dashboard-reference.png`.
- Never read, print, commit or modify real environment values or secrets.
- Do not delete `.next/`, `node_modules/` or required build output while a dev/build process
  is running.

## Frontend Rules

- Server Components by default; add `use client` only for interactivity.
- Use existing design tokens/semantic layers. Light-only theme; no parallel token system.
- Inter for Latin, Hind Siliguri for Bangla. Keep Latin digits and taka-before-amount.
- Use semantic HTML, accessible names, keyboard support, visible focus and 44 px mobile
  targets. Verify 360 px layouts.
- Preserve loading, empty, error, success, disabled and permission-denied states.
- Preserve guest-to-authenticated cart merge, checkout validation and seller-wizard validation.
- Do not add customer review deletion. Use backend `canEdit`/`editableUntil` for edit controls;
  completed full-refund reviews and deleted-product fallbacks are backend-owned behavior.
- Refund requests are per order item. Submit `orderItemId` and never aggregate multiple partial
  refunds into a single item refund.
- Prefer existing shared components; avoid duplicate components and dependency sprawl.
- Do not duplicate backend API contracts in frontend docs. Backend `docs/api.md` is
  authoritative; this repo documents consumption and client architecture.

## Security and Data

- Browser code must call the same-origin BFF, not the backend directly, except the
  ticket-authenticated realtime socket.
- Do not render raw backend errors or secrets.
- Do not invent session state; backend refresh rotation remains authoritative.
- Do not weaken origin checks, cookie handling, idempotency or checkout expected-total checks.
- Remove dependencies only after a source-wide usage check and verification.

## Commands

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run check:bundle
```

Use Playwright/axe for UI changes at mobile and desktop where applicable. Report only checks
that actually ran.

## Documentation

Canonical files: `docs/api.md`, `docs/system-design.md`, `docs/progress.md`, this file and
`README.md`. Do not create parallel topic docs. Link to backend documentation for backend
contracts and server internals.
