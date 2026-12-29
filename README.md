# MIRAI Golf View APARTMENT — public site + admin CMS

Next.js App Router (15) + PostgreSQL + Prisma 6 + Auth.js v5 (credentials, JWT cookie sessions) + React Three Fiber 9 (Three.js) for the 3D tour.

- Public site: `/`, `/residences`, `/buying`, `/location`, `/amenities`, `/gallery`, `/3d-design`, `/enquire`, `/privacy`, `/terms`
- Admin panel: shared `/account/login` → `/admin`, `/admin/residences`, `/admin/buyers`, `/admin/enquiries`, `/admin/media`, `/admin/content`, `/admin/settings` (`/admin/login` remains a redirect alias).
- Buyer journey: `/account/register` → six-digit email verification code → the same `/account/login` form → `/account` (dashboard, profile, documents, payment evidence, help). A single email/password form serves all accounts. Buyers must verify their email before signing in; staff sign in with email and password without email verification. Staff can still invite qualified leads from `/enquire` in local development.
- Public data is cached with `unstable_cache` tags; every admin write calls `revalidateTag` (see `src/lib/cache.ts`) so the public pages and 3D page pick up changes immediately.

## Quick start (local)

```bash
npm install
# 1. Copy .env.example to .env and set DATABASE_URL, a random AUTH_SECRET (at least 32 characters), and a unique SEED_PASSWORD (at least 16 characters)
#    Optionally set ADMIN_SEED_PASSWORD for a separate initial Super Admin password
# 2. Apply migrations and seed the 20-residence schedule and CMS content
npm run setup
# 3. Start the app
npm run dev
```

Open http://localhost:3000 for the public site and http://localhost:3000/account/login for the shared sign-in page. The legacy `/admin/login` URL redirects there.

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

For admin image uploads on Vercel, create a **public** Vercel Blob store and connect it to the project using the custom environment prefix `VERCEL_BLOB_PUBLIC`. Create a separate **private** store with prefix `VERCEL_BLOB_PRIVATE` for encrypted buyer documents. This provides `VERCEL_BLOB_PUBLIC_READ_WRITE_TOKEN` and `VERCEL_BLOB_PRIVATE_READ_WRITE_TOKEN`; add both only in Vercel's environment settings, never commit or share the values. Vercel's function filesystem is not persistent, so the local `public/uploads` fallback is only suitable for development. To share rate limits across serverless instances, also configure `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.

### Buyer portal production configuration

The buyer portal fails closed in production: registration, email verification, password recovery, buyer sign-in, case actions and document uploads return HTTP 503 naming the missing settings until all of these are set:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL database for accounts, cases, documents and audit rows. |
| `AUTH_SECRET` | Random secret of at least 32 characters. Also derives private-file encryption keys; keep it stable and backed up, because changing it makes existing encrypted files unreadable. |
| `RESEND_API_KEY`, `EMAIL_FROM` | Transactional email for account verification, password reset and buyer-case updates (Resend HTTP API). Case notices link users to the authenticated portal and do not include document contents or payment evidence. |
| `VERCEL_BLOB_PRIVATE_READ_WRITE_TOKEN` | **Private** Vercel Blob store for encrypted buyer documents. Never use a public store. |
| `VERCEL_BLOB_PUBLIC_READ_WRITE_TOKEN` | Separate **public** Vercel Blob store for gallery media. Must be a different token. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Shared rate limits for registration, verification, recovery, sign-in and uploads. |
| `APP_BASE_URL` | Canonical HTTPS site origin used in password-reset links and portal notifications. Required in production; links never fall back to request host headers. |

Local development does not need Resend, Blob or Upstash: email messages are written as JSON files to the ignored `.private/email-outbox/` folder (verification codes and password-reset links are also returned by the API only outside production), and encrypted documents go to the ignored `.private/buyer-documents/` folder.

### Seeded staff accounts

Set a unique `SEED_PASSWORD` in `.env` before running the seed. It must be at least 16 characters. Optionally set `ADMIN_SEED_PASSWORD` (at least 8 characters) for the initial Super Admin; otherwise it uses `SEED_PASSWORD`. These passwords are used only when each seeded account is first created; rerunning the seed will not reset existing account passwords.

| Role | Email |
| --- | --- |
| SUPER_ADMIN | admin@mirai.com |
| SALES_MANAGER | sales@almasiresidence.com |
| CONTENT_EDITOR | content@almasiresidence.com |
| VIEWER | viewer@almasiresidence.com |

Team members are added from **Settings → Team & Roles** (invite creates the account and returns a one-time temporary password).
Staff accounts use email and password and do not require buyer email verification.

Prospective buyers can create an account at `/account/register`. Registration creates an unverified account and a `DRAFT` purchase case; it does not verify identity, approve a purchase, confirm a reservation, record a payment or transfer ownership. Buyers must enter the six-digit code emailed to them within 10 minutes before signing in. Codes are one-time-use, stored only as an HMAC hash, and verification attempts are rate-limited. Buyer and staff sign-in use email and password; buyer accounts must verify their email, while staff accounts do not. Password recovery uses a one-time link valid for 60 minutes.

Staff invitations remain available as a local development flow only: a Sales Manager or Super Admin may invite a lead after setting the CRM stage to **Reservation discussed**. The invitation is one-time, expires after 48 hours, and is shown to staff once to deliver directly. Accepting it creates portal access and, when the original enquiry was a reservation request for a priced residence, an `UNDER_REVIEW` buyer request. It never approves a sale or reserves inventory.

The seeded local demo buyer remains a development fixture and is separate from the public registration flow. The demo seed marks its email address as verified so it can sign in locally.

To seed a local demo buyer without re-running the full application seed (which may update existing website content and inventory), set a unique `BUYER_SEED_PASSWORD` in `.env`, then run:

```powershell
$env:BUYER_DEMO_SEED = "true"
npm run db:seed:buyer-demo
Remove-Item Env:BUYER_DEMO_SEED
```

The demo sign-in is `demo.buyer@mirai.test`. Use the local `BUYER_SEED_PASSWORD`. The fixture creates an under-review request and activity entries only; it creates no fake KYC files or payment receipts, and does not reset data on subsequent runs.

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
| Buyer cases: queue, status changes, document requests, private document review/download, internal notes | ✓ | ✓ | – | – |
| Payment evidence reconciliation (confirm/reject reported payments) | ✓ | ✓ | – | – |
| Document requirement templates and size/format limits | ✓ | ✓ | – | – |

Enforcement is server-side in `src/lib/services/*` (`assertPermission`) and every `/api/admin/**` handler re-checks the session against the database (`src/lib/authz.ts`). `middleware.ts` only blocks unauthenticated requests. Deactivating a user or revoking sessions bumps `sessionVersion`, so access stops on the next request.

## Admin features

- **Dashboard**: 4 live KPI cards (available units, sold & booked, active pipeline value, open enquiries with 24h SLA warning), building matrix with a quick-status drawer, upcoming viewings queue with 1-click confirm, recent enquiries.
- **Residences**: table view + building matrix, filters, editor drawer. Server-side invariants: Available requires a price ≥ $50,000; structural fields are SUPER_ADMIN only; Sold → Available, deletions and other destructive changes ask for confirmation.
- **Enquiries**: filter tabs, search, lead drawer (stage, assignment, call notes, confirm/reschedule viewing, WhatsApp/email quick actions, temporary inventory holds, qualified buyer invitations), CSV export of the current filter.
- **Media**: drag-and-drop gallery upload (server-side `sharp` → WebP + AVIF + blur placeholder, minimum width 1600px, raw filename titles rejected), publish toggle, ordering, penthouse tour frames, film URL, 3D lighting preset and hotspots.
- **Content**: payment milestones (must total 100%), 2BR/3BR price preview, handover label, 5 buying steps, reserving / buying-from-abroad blocks, FAQ CRUD + ordering, POIs with auto Haversine distance from the site coordinates, 5 amenity tiles, developer credits and Markdown legal pages.
- **Settings**: site identity & contact, team invites/roles/deactivation/revoke sessions, audit log viewer with JSON diff (SUPER_ADMIN only).
- **Buyers & cases**: searchable/filterable/paginated case queue, case detail with buyer profile and timeline, assignment, internal notes (hidden from buyers) and buyer-visible messages, status transitions with required reasons, document requests from configurable templates (formats/size limits), review/approve/request changes on uploaded documents, payment-evidence reconciliation, and rejection/closure. Downloading a private document and confirming or rejecting a payment are audited. No payment gateway, electronic signature or contract execution is integrated.

## Buyer portal

The buyer portal is a separate account type from staff. Pages live under `/account`: public registration, email verification, sign-in, forgot/reset password, dashboard with case tracker and next action, profile and residence interest, documents and staff requests, payment-evidence submission (only when staff enable it for the case), history/messages, help, privacy and contact. It reuses Auth.js v5 and the existing buyer Prisma models.

Purchase cases use the extended `BuyerReservation` record with enforced transitions: `DRAFT` (profile incomplete), `SUBMITTED`, `DOCUMENTS_REQUESTED`, `AWAITING_REVIEW`, `MORE_INFO_NEEDED`, `APPROVED_TO_PROCEED`, `RESERVATION_IN_PROGRESS`, `PAYMENT_EVIDENCE_SUBMITTED`, `PAYMENT_CONFIRMED`, `COMPLETE`, `REJECTED` and `CLOSED`. Only authorized staff can approve, reject, confirm payments or close a case, and reasons are required where the workflow demands them. Entering `RESERVATION_IN_PROGRESS` requires an available residence and marks it reserved; `COMPLETE` is blocked while document requests or payments are still open. Reported payment evidence is created as `PENDING` and never increases the confirmed amount until staff confirm it after reconciliation.

Buyer access is scoped by ownership: another buyer receives 404 for cases, requests and downloads that are not theirs. Uploaded files are validated for size, extension, declared MIME type and file signature, encrypted before storage, kept out of public storage, and served only through authenticated download routes with `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff` and attachment disposition. Private document files are encrypted with keys derived from `AUTH_SECRET`; keep that secret stable and backed up, because changing it makes existing encrypted files unreadable. Non-GET API routes check the request origin, rate limits protect registration, verification, recovery, sign-in and uploads, and staff document downloads, document reviews, payment decisions, notes and status changes are audited. Internal notes are never returned to buyers.

**Scope limits:** the portal records buyer-supplied information and staff decisions; document upload is not identity verification, and the portal does not transfer ownership, execute contracts or provide e-signature. Staff accounts use email and password without email verification; buyer accounts must verify their registration email before portal access. Case updates are shown in the portal and Resend email notices are sent for buyer submissions, replies, document uploads and payment evidence, and for staff status decisions, document requests/reviews, payment reviews and buyer-visible messages. Email contains a general notice and a portal link, not identity-document contents, private notes, payment references or rejection details. If email delivery fails after an update is saved, the API reports a delivery warning and logs the provider error; the case update itself remains saved. There is no automatic retry queue yet, so failed notices require operational follow-up. Configure Resend and a verified sender before production use.

Buyer documents are retained in private storage and are not automatically deleted. No retention period or purge schedule is assumed until legal retention rules are confirmed. Privacy, retention and legal wording need review by the operator's qualified advisers before production use; this project does not claim legal compliance or production readiness by itself.

All POST/PATCH/DELETE/PUT handlers in `/api/admin/**` write an `AuditLog` row (`actorId`, `actorRole`, `entityType`, `entityId`, `action`, `beforeJson`, `afterJson`, `ipAddress`).

## Integrity & abuse protection

- Zod schemas for every admin and public payload (`src/lib/validators.ts`).
- Rate limiting (`src/lib/rate-limit.ts`): `POST /api/enquire` → 5 per 10 minutes per IP; sign-in attempts → 10 per 10 minutes per IP in `middleware.ts` plus 5 per 10 minutes per account in the auth services. Production requires Upstash; if it is missing or unavailable, rate-limited requests fail closed with HTTP 503. In-memory limits are development-only.
- Public enquiry form has a honeypot field and validates on the server.
- Auth cookies are HTTP-only and become `Secure` automatically over HTTPS.

## Media storage

On Vercel, connect a public Vercel Blob store and set `VERCEL_BLOB_PUBLIC_READ_WRITE_TOKEN`. Private buyer files require a separate private Vercel Blob store and `VERCEL_BLOB_PRIVATE_READ_WRITE_TOKEN`; they are encrypted before upload and downloaded only through authenticated routes. Never use a public Blob store for buyer documents. Better Auth is not a hosting or file-storage service; this project continues to use Auth.js.

Alternatively, to use S3-compatible storage (Cloudflare R2, AWS S3) for public media, set:

```
S3_ENDPOINT=
S3_REGION=auto
S3_BUCKET=
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=
S3_PUBLIC_URL=
```

Without Vercel Blob or S3 configuration, public uploads use local disk under `public/uploads/`, which is suitable only for development. Uploads are stored as `.webp` + `.avif`. Deletes try to remove both objects.

## Tests

```bash
npm run db:seed   # once, so the four role accounts and the payment plan exist
npm test
```

`tests/admin.test.ts` covers RBAC enforcement, the Available-unit price invariant, the exact-100% payment plan, the 1600px upload gate / filename guard, and audit logging on unit mutations. `tests/buyer-security.test.ts` covers TOTP replay rejection, recovery-code hashing, and encryption/tamper detection. `tests/buyer-portal.test.ts` covers registration and email verification, unverified sign-in blocking, password recovery, document validation, encrypted private storage and download headers, buyer ownership checks, staff RBAC, workflow transitions and reasons, reservation and completion guards, payment evidence confirmation/rejection auditing, internal note visibility, template limits, and production fail-closed configuration. Integration tests run against the local PostgreSQL database and clean up after themselves.

## Data model (prisma/schema.prisma)

`User`, `BuyerAccount`, `BuyerRecoveryCode`, `BuyerEmailToken`, `BuyerReservation`, `BuyerPayment`, `BuyerDocument`, `BuyerDocumentRequirement`, `BuyerDocumentRequest`, `BuyerCaseNote`, `BuyerCaseStatusHistory`, `BuyerActivity`, `Residence`, `Enquiry`, `GalleryItem`, `TourSlide`, `Poi`, `PaymentMilestone`, `FaqItem`, `AmenityItem`, `SiteSettings`, `AuditLog`.

Public residence schedule: 20 homes — 18 apartments (A1–C6) and 2 five-bedroom penthouses (PH A, PH B). Floors 1–2 are booked; floors 3–6 are available. Ground 1, Ground 2 and the rooftop are informational building levels, not apartment inventory. The eight legacy inventory rows remain in the database as unavailable to preserve references. Public starting prices are $290,000 for two-bedroom apartments and $320,000 for three-bedroom apartments. Apartment floor-plan measurements should be confirmed with the sales team.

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
- With no Blob/S3 env vars set, public uploads go to local disk (development only). Without Upstash, rate-limited production requests fail closed; development uses an in-memory sliding window.
- `npm run db:reset` wipes the local database and re-seeds it.
