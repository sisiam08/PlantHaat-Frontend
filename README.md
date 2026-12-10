# PlantHaat Frontend

Next.js 16 storefront, customer account, seller dashboard and admin console for PlantHaat.

## Documentation

- [API integration](docs/api.md)
- [System design](docs/system-design.md)
- [Development history](docs/progress.md)
- [Repository rules](AGENTS.md)

## Requirements

- Node.js LTS
- A running PlantHaat backend

## Setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

The default backend URL is `http://127.0.0.1:5000`. Prefer the IPv4 address over
`localhost` to avoid IPv6 resolution delays. If the backend sets `BFF_SHARED_SECRET`, use the
same value locally.

## Essential Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` / `npm start` | Production build/serve |
| `npm run typecheck` / `npm run lint` | Type and lint gates |
| `npm test` | Vitest unit/component tests |
| `npm run test:e2e` | Playwright E2E |
| `npm run api:types` | Regenerate API types from `openapi/openapi.json` |
| `npm run check:bundle` | Route bundle budget check |

Some E2E suites require the isolated test stack (`:3002` frontend, `:5001` API, test
database). See the backend repository’s `docs/system-design.md` for fixture commands.

## Architecture Summary

- Server Components call the backend through `serverApi`.
- Browser code uses the same-origin BFF at `/api/v1/*`.
- Auth tokens live in httpOnly Next-origin cookies; refresh is coordinated by proxy, gateway
  and browser fallbacks with backend authority.
- Public catalog data uses tag-based server caching; private/auth responses are no-store.
- Realtime connects directly to the backend socket namespace after a ticket.
- API contracts belong to the backend repository; this repo documents only consumption and
  client architecture.

## Environment

Public variables are documented in `.env.example`; server-only variables include
`API_INTERNAL_URL`, `BFF_SHARED_SECRET`, `BACKEND_TIMEOUT_MS` and `GATEWAY_MAX_BODY_MB`.
Never commit real environment files or secrets.
