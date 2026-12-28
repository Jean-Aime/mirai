# MIRAI Golf View APARTMENT — public site + admin CMS

Next.js App Router (15) + PostgreSQL + Prisma 6 + Auth.js v5 (credentials, JWT cookie sessions) + React Three Fiber 9 (Three.js) for the 3D tour.

- Public site: `/`, `/residences`, `/buying`, `/location`, `/amenities`, `/gallery`, `/3d-design`, `/enquire`, `/privacy`, `/terms`
- Admin panel: `/admin/login` → `/admin`, `/admin/residences`, `/admin/buyers`, `/admin/enquiries`, `/admin/media`, `/admin/content`, `/admin/settings`
- Buyer journey: `/enquire` → staff follow-up and qualification → one-time buyer invitation → `/account/login` → required two-factor setup → `/account`
- Public data is cached with `unstable_cache` tags; every admin write calls `revalidateTag` (see `src/lib/cache.ts`) so the public pages and 3D page pick up changes immediately.

## Quick start (local)

```bash
npm install
# 1. Copy .env.example to .env and set DATABASE_URL, a random AUTH_SECRET (at least 32 characters), and a unique SEED_PASSWORD (at least 16 characters)
#    Optionally set ADMIN_SEED_PASSWORD for a separate initial Super Admin password
# 2. Apply migrations and seed the 28-unit inventory and CMS content
npm run setup
# 3. Start the app
npm run dev
```

Open http://localhost:3000 for the public site and http://localhost:3000/admin/login for the panel.

Use an existing local PostgreSQL server by creating a `mirai` database in pgAdmin and setting `DATABASE_URL` to that server's host, port, database, role and password. pgAdmin is the management client; PostgreSQL must be running as a service. Alternatively, start the bundled local server with `npm run db:pg:start` in a separate terminal and use the embedded-server URL from `.env.example`.

`npm run db:migrate` applies committed Prisma migrations. `npm run setup` applies migrations and seeds demo/admin data. `npm run db:push` is for local schema experiments only; it does not create versioned migrations. `npm run db:reset` is destructive and must only be used with disposable local data.

## Deploying a draft to Vercel

For a frontend-only client preview, add `FRONTEND_ONLY=true` to the Vercel Preview environment and redeploy. Public pages use bundled sample data, enquiry forms are disabled, and admin routes are hidden. No database is used at runtime. Prisma client generation may still require a syntactically valid `DATABASE_URL`; if so, use a placeholder PostgreSQL URL only while `FRONTEND_ONLY=true` and do not use it for a backend-enabled deployment.

When the backend is ready, remove `FRONTEND_ONLY`, configure a hosted PostgreSQL database, and seed it as described below. The embedded PostgreSQL runner and `.pgdata` directory are for local development only.

1. Create a PostgreSQL database with a provider such as Neon, then import this GitHub repository into Vercel.
2. Add these Vercel environment variables for the Preview deployment:
   - `DATABASE_URL`: connection string for the hosted PostgreSQL database.
   - `AUTH_SECRET`: a unique random secret. Generate one locally with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
   - `SEED_PASSWORD`: a unique strong password for the seeded team accounts. Do not use the development default.
3. Before the first deployment, set `DATABASE_URL` and `SEED_PASSWORD` in a local shell to the hosted database and run `npm run setup` once. This creates the schema and seed content; do not run it against a database containing data you need to keep.
4. Use Vercel's detected Next.js settings and the default build command, `npm run build`.

For admin image uploads, configure the S3-compatible storage variables below with a persistent bucket (for example, Cloudflare R2). Vercel's function filesystem is not persistent, so the local `public/uploads` fallback is only suitable for development. To share rate limits across serverless instances, also configure `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.

### Seeded accounts (invite-only, no self sign-up)

Set a unique `SEED_PASSWORD` in `.env` before running the seed. It must be at least 16 characters. Optionally set `ADMIN_SEED_PASSWORD` (at least 8 characters) for the initial Super Admin; otherwise it uses `SEED_PASSWORD`. These passwords are used only when each seeded account is first created; rerunning the seed will not reset existing account passwords.

| Role | Email |
| --- | --- |
| SUPER_ADMIN | admin@mirai.com |
| SALES_MANAGER | sales@almasiresidence.com |
| CONTENT_EDITOR | content@almasiresidence.com |
| VIEWER | viewer@almasiresidence.com |

Team members are added from **Settings → Team & Roles** (invite creates the account and returns a one-time temporary password).

Prospective buyers begin at `/enquire`; there is no public self-registration or direct reservation request from the portal. A Sales Manager or Super Admin may invite a lead only after setting the CRM stage to **Reservation discussed**. The invitation is one-time, expires after 48 hours, and is shown to staff once to deliver directly; no email provider is configured. Accepting it creates portal access and, when the original enquiry was a reservation request for a priced residence, an `UNDER_REVIEW` buyer request. It never approves a sale or reserves inventory.

Buyer invitation acceptance and sign-in are intentionally restricted to `NODE_ENV=development`; sign-in requires authenticator-app TOTP after enrollment, with one-time recovery codes. Email verification and password reset are not implemented yet, so do not enable buyer authentication in production until those account-recovery workflows are added. The seeded local demo buyer remains a development fixture and is separate from the enquiry/invitation flow.

To seed a local demo buyer without re-running the full application seed (which may update existing website content and inventory), set a unique `BUYER_SEED_PASSWORD` in `.env`, then run:

```powershell
$env:BUYER_DEMO_SEED = "true"
npm run db:seed:buyer-demo
Remove-Item Env:BUYER_DEMO_SEED
```

The demo sign-in is `demo.buyer@mirai.test`. Use the local `BUYER_SEED_PASSWORD`, then enroll 2FA. The fixture creates an under-review request and activity entries only; it creates no fake KYC files or payment receipts, and does not reset data on subsequent runs.

## Role permissions

| Capability | SUPER_ADMIN | SALES_MANAGER | CONTENT_EDITOR | VIEWER |
| --- | :-: | :-: | :-: | :-: |
| Dashboard KPIs | ✓ | ✓ | ✓ | ✓ |
| View inventory / media / content | ✓ | ✓ | ✓ | ✓ (inventory read-only) |
| Edit unit status, price, details | ✓ | ✓ | – | – |
| Edit structural fields (id, floor, slot, mesh node) | ✓ | – | – | – |
| Delete a residence | ✓ | – | – | – |
| Enquiry CRM, viewings, CSV export, qualified buyer invitations | ✓ | ✓ | – | – |
| Gallery, tour, 3D hotspots & film | ✓ | – | ✓ | – |
| Payment plan, FAQs, POIs, amenities, legal pages | ✓ | – | ✓ | – |
| Site settings, users/roles, audit log | ✓ | – | – | – |
| Buyer requests, private documents and manual payment records | ✓ | ✓ | – | – |

Enforcement is server-side in `src/lib/services/*` (`assertPermission`) and every `/api/admin/**` handler re-checks the session against the database (`src/lib/authz.ts`). `middleware.ts` only blocks unauthenticated requests. Deactivating a user or revoking sessions bumps `sessionVersion`, so access stops on the next request.

## Admin features

- **Dashboard**: 4 live KPI cards (available units, sold & booked, active pipeline value, open enquiries with 24h SLA warning), building matrix with a quick-status drawer, upcoming viewings queue with 1-click confirm, recent enquiries.
- **Residences**: table view + building matrix, filters, editor drawer. Server-side invariants: Available requires a price ≥ $50,000; structural fields are SUPER_ADMIN only; Sold → Available, deletions and other destructive changes ask for confirmation.
- **Enquiries**: filter tabs, search, lead drawer (stage, assignment, call notes, confirm/reschedule viewing, WhatsApp/email quick actions, temporary inventory holds, qualified buyer invitations), CSV export of the current filter.
- **Media**: drag-and-drop gallery upload (server-side `sharp` → WebP + AVIF + blur placeholder, minimum width 1600px, raw filename titles rejected), publish toggle, ordering, penthouse tour frames, film URL, 3D lighting preset and hotspots.
- **Content**: payment milestones (must total 100%), 1BR/2BR preview, handover label, 5 buying steps, reserving / buying-from-abroad blocks, FAQ CRUD + ordering, POIs with auto Haversine distance from the site coordinates, 5 amenity tiles, developer credits and Markdown legal pages.
- **Settings**: site identity & contact, team invites/roles/deactivation/revoke sessions, audit log viewer with JSON diff (SUPER_ADMIN only).
- **Buyer requests**: review residence requests, share prepared agreement PDFs, update request status, review KYC metadata, and record payments already confirmed outside the site. No payment gateway or electronic signature is integrated.

## Buyer portal (local prototype)

The buyer portal is a separate account type from staff and includes a residence dashboard, request/history, profile, documents, KYC upload and audit history. Buyers can request an available unit; it is not reserved until authorized staff approve the request. Staff approval reserves the unit and payment entries are manually recorded only after receipt has been confirmed through the normal finance process.

Two-factor secrets and private document files are encrypted with keys derived from `AUTH_SECRET`. Keep that secret stable and backed up: changing it makes existing TOTP seeds and locally stored encrypted files unreadable. Buyer document upload and agreement sharing are intentionally disabled outside `NODE_ENV=development`; files are encrypted under the ignored `.private/buyer-documents/` directory and are never served from the public web root. Use test documents only. Production requires configured private object storage, email verification/password recovery, retention rules, and a reviewed legal agreement/signature workflow before enabling buyer accounts.

All POST/PATCH/DELETE/PUT handlers in `/api/admin/**` write an `AuditLog` row (`actorId`, `actorRole`, `entityType`, `entityId`, `action`, `beforeJson`, `afterJson`, `ipAddress`).

## Integrity & abuse protection

- Zod schemas for every admin and public payload (`src/lib/validators.ts`).
- Rate limiting (`src/lib/rate-limit.ts`): `POST /api/enquire` → 5 per 10 minutes per IP; sign-in attempts → 10 per 10 minutes per IP in `middleware.ts` plus 5 per 10 minutes per account in `src/auth.ts` (set `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` to use Upstash Redis; otherwise in-memory sliding window).
- Public enquiry form has a honeypot field and validates on the server.
- Auth cookies are HTTP-only and become `Secure` automatically over HTTPS.

## Media storage

Default: local disk under `public/uploads/` (served at `/uploads/...`). To use S3-compatible storage (Cloudflare R2, AWS S3), set:

```
S3_ENDPOINT=
S3_REGION=auto
S3_BUCKET=
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=
S3_PUBLIC_URL=
```

Uploads are stored as `.webp` + `.avif`. Deletes try to remove both objects.

## Tests

```bash
npm run db:seed   # once, so the four role accounts and the payment plan exist
npm test
```

`tests/admin.test.ts` covers RBAC enforcement, the Available-unit price invariant, the exact-100% payment plan, the 1600px upload gate / filename guard, and audit logging on unit mutations. `tests/buyer-security.test.ts` covers TOTP replay rejection, recovery-code hashing, and encryption/tamper detection. Integration tests run against the local PostgreSQL database and clean up after themselves.

## Data model (prisma/schema.prisma)

`User`, `BuyerAccount`, `BuyerRecoveryCode`, `BuyerReservation`, `BuyerPayment`, `BuyerDocument`, `BuyerActivity`, `Residence`, `Enquiry`, `GalleryItem`, `TourSlide`, `Poi`, `PaymentMilestone`, `FaqItem`, `AmenityItem`, `SiteSettings`, `AuditLog`.

Canonical inventory: 28 units — 12 × 1BR (A1–A6, B1–B6), 14 × 2BR (C1–C7, D1–D7), 2 penthouses (PH A, PH B). Seed mix: 12 Available (from $105,000), 4 Booked, 2 Sold, 10 Unavailable. 14 POIs around Kimihurura. Starting prices: 1BR $105,000, 2BR $185,000.

## 3D tour (`/3d-design`)

The interactive building tour is a React Three Fiber scene (`src/components/public/tour/`):

- **Live inventory**: one mesh per residence, named with the unit's `meshNodeName` and coloured with its status token (`STATUS_META`). Position comes from `columnSlot` + `floor`. The server sends plain unit rows to the client; the scene re-reads them every 12 seconds and on tab focus, so a status or price change in the admin panel reaches the model without a page reload (the page is `force-dynamic` and the `residences` cache tag is revalidated on every admin write).
- **Lighting presets**: Day, Sunset and Night (`LIGHTING_CONFIG` in `src/lib/tour.ts`). Day and sunset use a procedural sky; night adds stars, warm window glow and accent lamps. The saved `default3DLighting` from **Media → 3D & film** is the starting preset; visitors can switch it in the scene toolbar.
- **Hotspots**: the saved hotspots (`id`, `label`, `camera`, `target` from **Media → 3D & film**) appear as pins in the scene and as chips below it. Clicking one glides the camera to its saved position and target. Invalid coordinate strings are skipped safely.
- **Units**: hover or tap a block to see its unit code, status, price, floor, view and mesh node; click to focus the camera on it, pin its details and open the enquiry form with the unit preselected (Esc clears the pin).
- **Fallback**: without WebGL the section shows a short message and links to the 2D building elevation, which uses the same inventory rows and status colours.

The scene geometry helpers (`unitLayout`, `parseHotspots`, `parseVec3`, `LIGHTING_CONFIG`) live in `src/lib/tour.ts` and are covered by `tests/tour.test.ts`.

## Notes

- Three.js and React Three Fiber are client-only and load on demand on `/3d-design`; the rest of the site does not ship them.
- With no S3/Upstash env vars set, uploads go to local disk and rate limiting is in-memory (fine for a single local server).
- `npm run db:reset` wipes the local database and re-seeds it.
