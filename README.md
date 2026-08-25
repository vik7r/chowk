# Chowk

Hyperlocal commerce for the shops on your street. Customers discover nearby shops, order for delivery or pickup, and track the order. Retailers run their shop and queue. Admins approve retailers and watch the platform.

**Status: the customer journey, retailer dashboard and admin console are built and clickable on top of the tested foundation.** The honest map is at the bottom — read it before you plan the next session.

---

## Quick start

```bash
cp .env.example .env          # set DATABASE_URL and AUTH_SECRET at minimum
openssl rand -base64 48       # paste into AUTH_SECRET

docker compose up -d db       # or point DATABASE_URL at any Postgres 14+
npm install
npx prisma migrate dev        # schema + the hand-written index/constraint migration
npm run db:seed               # 6 shops, 30+ products, 24 orders, real Mumbai coordinates
npm run dev
```

Seeded accounts, all with password `ChowkDemo123`.

**Platform:**

| Email | Role |
|---|---|
| `owner@chowk.local` | Super admin |
| `admin@chowk.local` | Admin — approval queue, GMV, order feed |
| `anjali@chowk.local` | Customer with order history |
| `rider@chowk.local` | Delivery partner |

**One login per shop.** Each counter has its own retailer, its own shelf and its
own order queue — sign in as any of them to run that shop:

| Email | Shop | State |
|---|---|---|
| `kamat@chowk.local` | Kamat Kirana Stores | Approved, orders waiting |
| `lata@chowk.local` | Matunga Fresh Produce | Approved |
| `farid@chowk.local` | Yazdani Bakery | Approved |
| `neeta@chowk.local` | Sion Medical & General | Approved |
| `prakash@chowk.local` | Dadar Stationery Mart | Approved |
| `anil@chowk.local` | Wadala Hardware House | **Pending** — sees the review screen, not the console |
| `sudhir@chowk.local` | *(no shop yet)* | Pending, nothing registered |

```bash
npm test                      # 68 unit tests, no database needed
DATABASE_URL=…/chowk_test npm run test:integration   # concurrency tests, needs its own database
npx playwright test           # end-to-end journeys, needs a seeded database
curl localhost:3000/api/health
```

The integration suite writes shops, products and orders, so point it at a
separate database — `createdb chowk_test && DATABASE_URL=…/chowk_test npx prisma
migrate deploy` — or it will leave test fixtures in your seeded dev data.

---

## Architecture

```
src/
  app/                 routes and API handlers (thin — they parse, authorise, delegate)
    api/               REST endpoints
  components/          presentational, reusable
  lib/                 pure logic, no I/O — everything here is unit tested
    pricing/           cart totals, coupons
    orders/            state machine
    geo/               haversine, bounding box, opening hours
    rbac/              permission matrix, ownership checks
    auth/              argon2, sessions, actor resolution
    validations/       Zod schemas, shared by form and API
  server/
    services/          business operations, own the transactions
    http/              error envelope, rate limiting
```

The rule that shapes everything: **`lib/` never touches the database.** That is why pricing and the state machine have 68 tests that run in two seconds without Postgres. `server/services/` owns transactions and side effects. Routes are 10–20 lines: parse, authorise, delegate, respond.

### Five decisions worth knowing

**Money is integer paise.** No floats anywhere. `formatPaise` is the only place a rupee string is produced.

**Stock is reserved, not decremented.** `available = onHand − reserved`. Checkout increments `reserved`; delivery converts it to a real decrement; cancellation releases it. Every move writes an `InventoryTransaction`, so the shelf count is reconstructable from history. Database `CHECK` constraints make negative stock unrepresentable, not merely unlikely.

**Checkout is a `SERIALIZABLE` transaction that locks inventory rows `FOR UPDATE`, ordered by id.** Ordering prevents deadlock between two carts holding each other's rows. Serialization failures (Postgres `40001`) are retried with backoff rather than surfaced. There is an integration test that runs two checkouts at one unit of stock and asserts exactly one wins.

**The client's total is checked, never used.** The browser sends what it displayed; the server recomputes from live rows and rejects a mismatch with `PRICE_CHANGED`. Same for coupons — the client sends a code, never a discount.

**Payment state comes from signed webhooks, never the browser.** `webhook_events` has a unique `(provider, providerEventId)`, so a duplicate delivery collides on insert and exits. The amount is verified against our own record before capture.

### Authorisation, in layers

1. `middleware.ts` — cookie presence only, to avoid rendering private pages for anonymous visitors. **Not** a security boundary.
2. `requirePermission()` — capability by role.
3. `assertOwnership()` — the row-level check. Returns the same "we couldn't find that" for forbidden and missing, so probing ids reveals nothing.

Changing an id in the URL gets you a 403 with a message identical to a 404. There's an E2E test for it.

---

## Database

25 models, UUID keys, soft deletion on anything that must survive for audit. Full schema in `prisma/schema.prisma`.

Hand-written SQL in `prisma/migrations/20260814000001_search_indexes/` adds what Prisma's DSL can't express: GIN trigram indexes for fuzzy search, partial indexes so live-row queries skip deleted rows entirely, and `CHECK` constraints for the invariants the application must not be the only thing enforcing.

Nearby search is two-stage: a bounding-box range scan on the `(lat, lng)` index narrows to a neighbourhood, then exact haversine ranks the survivors. Filtering by true distance in SQL alone forces a sequential scan of every shop on the platform.

---

## What is built, and what isn't

### Working end to end
- Prisma schema, migrations, indexes, DB constraints, seed data
- Registration, login, logout, DB-backed sessions, argon2id hashing, timing-safe failure
- RBAC across 5 roles with row-level ownership checks
- Nearby discovery with real distance, radius, opening hours, offers, sorting
- Product and store search with typeahead, filters, pagination
- Server-side cart, grouped per shop, priced by the same engine checkout uses
- Checkout: transactional, row-locked, price-verified, coupon-validated, inventory-reserving
- Order state machine with role and fulfilment rules
- Idempotent payment webhooks, refunds, stale-payment expiry
- Notifications, audit logging, structured logs, health check
- Design system, docket component, store card, order timeline
- 68 unit tests passing; 4 integration tests passing; E2E suite written
- **Customer pages**: discovery home with live figures, store page, search with filters, basket, checkout, order tracking, account
- **Retailer dashboard**: order queue with state-machine actions, takings chart, low-stock list, catalogue table
- **Admin console**: approval queue (approve/reject, audited and notified), platform figures, order feed
- Auth pages, retailer review screen, theme switching, glass/ambient design system

- **Catalogue management**: list a product, edit it, hide it, restock it — every stock
  movement writes a ledger row, and stock cannot go below what open orders reserved
- **Shop management**: an approved retailer can open further counters, each with its own
  shelf, queue and address; per-shop filtering across the queue and catalogue
- **Product images**: local-disk upload adapter (type-sniffed, size-capped), with an emoji
  identity derived per product so no tile is ever blank
- **Variants**: options with their own price difference, stock, SKU and photographs. A
  product page picks between them; a variant that has been ordered is deactivated rather
  than deleted, so old dockets keep reading correctly
- **Product pages** at `/store/<shop>/<product>` with a gallery that follows the selected
  option, plus related items from the same counter

### Not built yet
- **Object storage.** Uploads go to `public/uploads` on the local disk. Correct for one
  box, wrong for a fleet — point `STORAGE_*` at S3/R2 and swap the write in
  `src/app/api/uploads/route.ts` before running more than one instance.
- **Product variants.** The schema, pricing and cart all handle them; the product form
  does not create them yet.
- Reviews and promotions API routes (schemas, DB models and the review display are done)
- Address create/edit UI — the account page lists them, checkout selects them, but adding
  one still needs a database client
- Shop settings editing from the UI (`PATCH /api/stores/[id]` works; no form yet)
- Email/SMS transport (interface is in place, provider not wired)
- Delivery-partner screens (the role and its permissions exist)

**Nothing above is stubbed or faked.** There are no placeholder dashboards, no mock responses, no `setTimeout` pretending to process. What's built is real; what isn't built is absent.

---

## Deployment

### Render (one click, free tier)

`render.yaml` is a Blueprint that creates the web service and its Postgres
together. In the dashboard: **New → Blueprint → pick this repo → Apply**.

Afterwards, set one variable by hand: **`APP_URL`** to the `https://….onrender.com`
URL Render assigns. Everything else — `DATABASE_URL`, a generated `AUTH_SECRET`,
`NODE_ENV` — is wired by the blueprint.

The build command runs `prisma migrate deploy` and then `db:seed:if-empty`,
which seeds the demo shops **only when the database has no users** and is a
no-op on every deploy after that. `seed.ts` itself begins by deleting
everything, so it must never be the thing a deploy hook calls.

Three things to know:

- **Uploads need a disk.** Without one, product photos live on an ephemeral
  filesystem and vanish on the next deploy. Nothing errors — every product
  falls back to its emoji — which is exactly why it is easy to miss. On a paid
  plan, uncomment the `disk:` block and `UPLOAD_DIR` in `render.yaml`.
- **Stay at one instance.** The rate limiter is an in-process `Map`. At two
  instances login throttling silently under-counts.
- **Free services spin down** when idle, and the first request after that is
  slow. The rate-limit buckets and cached figures reset with the process.

### Docker

`docker compose up --build`. The image is multi-stage — the runtime carries no
build toolchain or source. `HOSTNAME=0.0.0.0` is set because the standalone
server binds to it, and a container listening on localhost is unreachable no
matter how the port is published.

### Any host

`npm ci --include=dev && npm run build && npm run deploy:release && npm start`.
`--include=dev` matters: `next build` needs typescript, tailwind and postcss,
and with `NODE_ENV=production` a plain `npm ci` skips them.

Security headers (CSP, HSTS, frame denial) are set in `next.config.ts`. Secrets are read only through `src/lib/env.ts`, which fails at boot rather than at 2am.

**Before production:** point the rate limiter at Redis — the in-process one is per-node and under-counts across a cluster. Turn on managed Postgres PITR. Schedule `expireStalePayments()` every 5 minutes, or abandoned checkouts hold stock forever.

---

## Next session

Recommended order, each a vertical slice that ends in something you can click:

1. Product CRUD for retailers — the catalogue table at `/dashboard/products` reads live inventory but has no write path, so listing a product still needs a database client
2. Address create/edit, so a new customer can reach delivery checkout without one being seeded
3. Image upload signing — every card falls back to a monogram today because no object storage is wired
4. Reviews and promotions routes (models and the read-side UI are done)
5. Delivery-partner screens for the `DELIVERY_PARTNER` role
6. Email/SMS transport behind the existing notification interface

Build this in Claude Code rather than chat — it can run the migrations, hit the endpoints, and iterate against a live database instead of writing files blind.

### Notes for whoever picks this up

**Layouts are not an authorisation boundary.** A Next layout that renders a "you can't be here" tree instead of `{children}` does not stop the page beneath it from rendering, and the page's output still reaches the response. Console guards live in `src/lib/auth/console.ts` and are called from *both* the layout and every page — the page copy is the one that actually withholds data. Anything new under `/admin` or `/dashboard` must call it too.

**One cart per user is a database constraint,** not a convention (`carts_userId_key`). `ensureCart` upserts against it. Two simultaneous "add to basket" clicks used to create two carts and silently strand the contents of one.

**Two things run on every page, so they are kept cheap.** The header renders a basket
count from one `SUM(quantity)` aggregate rather than hydrating the whole cart, and the
footer's platform figures are wrapped in `unstable_cache` for 60 seconds. Nothing a
customer acts on — stock, prices, totals — is ever cached.

**The dev CSP differs from production.** Next's dev server compiles through `eval`, so `next.config.ts` adds `'unsafe-eval'` and `ws:` in development only. Without them React never hydrates locally while the server-rendered HTML still looks perfect.
