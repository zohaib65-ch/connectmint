# CollabMint frontend

CollabMint is a multi-tenant community platform for residential camps: gated communities of families living in
numbered houses. This repository is the Milestone 2 web frontend (Next.js 16, React 19, shadcn/ui).

## Docs

There are exactly seven documents. Anything that used to live in another file is now in one of these.

| File | What's in it |
| --- | --- |
| [README.md](README.md) | Overview, setup, scripts, folder structure, architecture, progress checklist |
| [design-system.md](design-system.md) | Tokens, typography, layout, shadcn-only component rules, shared components, forms, copy, the six states |
| [screens.md](screens.md) | Routes, roles and permissions, and the spec of every screen |
| [api-contract.md](api-contract.md) | Every endpoint the UI needs, and notes on the mock data. Share this with the backend developer |
| [roles-and-features.md](roles-and-features.md) | Every role (camp, HomeConnect, platform): demo login, feature matrix and what each role sees |
| [standalone-roles.md](standalone-roles.md) | Standalone HomeConnect: every role, its demo login, and what it can see and do |
| [testing-and-decisions.md](testing-and-decisions.md) | The 41 acceptance tests mapped to files, how to run tests, the demo script, decisions, open questions |

## Setup

Requires Node 22.12 or later and npm.

```bash
npm install
cp .env.example .env.local      # NEXT_PUBLIC_API_MODE=mock by default
npm run dev                     # http://localhost:3000
```

In mock mode the app runs on realistic in-memory demo data for two camps. Use the account switcher in the top
bar to sign in as any role. Set `NEXT_PUBLIC_API_MODE=real`, `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL` to use the backend team's API once the
backend ships it.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server (Turbopack) |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` | ESLint, including the shadcn-only, package and no-mock-import rules |
| `npm run typecheck` | `tsc --noEmit` (strict, `noUncheckedIndexedAccess`) |
| `npm test` | Vitest unit tests |
| `npx playwright test` | E2E and acceptance tests (starts a mock-mode dev server unless `PLAYWRIGHT_BASE_URL` is set) |
| `npm run check:deps` | Fails if `package.json` has a package outside the allowlist |
| `npm run check:copy` | Fails on emoji, lorem ipsum or placeholder names in `src/` |
| `npm run check` | All of the above except E2E |
| `npm audit` | Dependency vulnerability check |

## Package policy

Only these packages are allowed. Ask the client before adding anything else.

- `next`, `react`, `react-dom`, `typescript`, `tailwindcss` (and its build plugin)
- shadcn/ui components and the packages the shadcn CLI installs for them (`@base-ui/react`, `cn`,
  `class-variance-authority`, `cmdk`, `input-otp`, `react-day-picker`, `date-fns`, `tw-animate-css`,
  `shadcn`, `@shadcn/react`)
- `lucide-react`
- `chart.js` and `react-chartjs-2` (charts, only through `AppChart`; approved 2026-12-06, D-072)
- `react-hook-form`, `zod`, `@hookform/resolvers`
- Dev only: `eslint`, `prettier`, `vitest`, `@testing-library/react`, `@playwright/test`, `@axe-core/playwright`
  (plus `eslint-config-next` and `@types/*` that came with the scaffold)

What we build ourselves instead of adding libraries:

| Need | Our approach |
| --- | --- |
| Server state | Server Components fetch; mutations are Server Actions followed by `revalidatePath` or `router.refresh()`; small custom hooks with React state on the client |
| Data tables | shadcn `Table` + `Pagination`; sorting and filtering in our code, driven by URL search params |
| Real-time | Native `WebSocket`; timers in mock mode |
| Offline / PWA | Our own service worker with the Cache API and IndexedDB; manifest from `src/app/manifest.ts` |
| Toasts | Our `Toast` built on the Base UI toast primitive |
| Camp map | Image viewer; PDF maps show a backend-generated preview image and an "Open PDF" action |
| QR codes | QR image returned by the backend; scanning with native `BarcodeDetector`, manual code entry as fallback |
| Emoji picker | A short emoji list kept as a constant |
| AI | AI Elements copied as shadcn-style components, fed by our own API |
| Time zones | `Intl.DateTimeFormat` with the camp's `timeZone` |

## Folder structure

```
src/
  app/
    (auth)/                 login, forgot/reset password, invite, join, register, verify
    (public)/m/[token]/     maintenance email deep-link landing
    communities/            community selector
    setup/organization/     setup wizard step 2 (before a camp exists)
    c/[camp]/               tenant root: resolves membership, branding, access
      (shell)/              routes inside AppShell (home, explore, calendar, ...)
      setup/                setup wizard steps 3-6
      welcome/              resident onboarding
    platform/               platform console
    offline/                service worker fallback page
    layout.tsx, globals.css, manifest.ts
  components/
    ui/                     shadcn CLI output only
    layout/                 AppShell, AppSidebar, TopBar, BottomNav, CommunitySwitcher, PageHeader, ...
    shared/                 states, display, overlays, data (DataTable), charts (AppChart), feeds, gating
    forms/                  field wrappers, SubmitButton, applyServerErrors
  features/<feature>/
    components/ hooks/ api.ts actions.ts schemas.ts types.ts copy.ts index.ts
  lib/
    api/                    service layer: index.ts (adapter switch), types.ts, errors.ts
      mock/                 mock adapter: in-memory store, delay, rules, realtime timers; demo-utils.ts
                            (hashes, money conversion, placeholder images used to build demo records)
      domains/<area>/       types, contract, mock adapter, http client per area
      http/                 http adapter (built from api-contract.md when the backend ships)
    auth/ tenant/ permissions/ entitlements/ realtime/ offline/ notifications/ uploads/ format/
  demo-data/                demo (mock) data, one file per area: people (camps, accounts), finance, events,
                            committees, maintenance, wall, directory, messaging, groups, ... Read only by the mock adapters.
public/mock/                demo binary assets (camp map SVGs). They stay in public/ because Next serves static
                            files only from there; the demo-data records point at them by URL.
  hooks/
  proxy.ts                  optimistic auth redirect and security headers (Next 16 "Proxy", formerly middleware)
public/sw.js                our service worker
tests/
  unit/  e2e/  e2e/acceptance/
scripts/                    check-deps.mjs, check-copy.mjs
```

Feature folders: `auth`, `onboarding`, `setup`, `home`, `explore`, `calendar`, `notifications`, `account`,
`guide`, `map`, `directory`, `wall`, `committees`, `events`, `finance`, `messaging`, `groups`, `facilities`,
`school`, `documents`, `rewards`, `marketplace`, `feedback`, `bus`, `home-connect`, `staff`, `maintenance`,
`ai`, `coordinator`, `admin`, `billing`, `platform`.

## Architecture

### Data flow and the service layer

```
Server Component ─┐
Server Action ────┼─> features/<f>/api.ts ─> lib/api (service layer) ─┬─> mock adapter (now)
Client hook ──────┘     (zod-validated)                                └─> http adapter (later)
```

- All data goes through the typed service layer in `src/lib/api/`. Its interface is generated by hand from
  [api-contract.md](api-contract.md): one function per endpoint, with request and response types.
- Two adapters implement the same interface. `NEXT_PUBLIC_API_MODE=mock|real` picks one; the default is `mock`.
- Components never import mock data. ESLint blocks `@/lib/api/mock` and `@/demo-data` everywhere except inside
  `src/lib/api`.
- **Mock adapter:** typed realistic seed data for two camps (houses, households, adults and children, committees,
  events, budgets, bus terms, routes, shifts, manifests, groups, wall posts, maintenance requests, staff and
  tasks). Every call waits 300-800ms, mutations update an in-memory store, and the same business rules the API
  will enforce return 401, 403, 404, 409 and 422. Real-time events are simulated with timers. The store lives on
  the server, in module scope, and is reset from "Reset demo data" in the top-bar account menu (mock mode only).
- **Http adapter:** calls the external backend at `NEXT_PUBLIC_API_URL` from the server, forwarding the session cookie.
- **Frontend only:** no route handlers (`src/app/api` does not exist), no business rules or storage. Server Actions
  and `proxy.ts` are thin callers of the service layer; UI permission, tenant and plan checks mirror the backend's answers.
- Every response is parsed with its zod schema in `features/<f>/api.ts`. A mismatch is a contract error and renders
  the server error state with the request id. This is how mock/real differences surface during the switch.
- **Reads** happen in Server Components. A session read with Cache Components on sits behind `<Suspense>`;
  layouts never await the session at the top level.
- **Writes** are Server Actions in `features/<f>/actions.ts`. They return `{ ok: true, data }` or
  `{ ok: false, problem }` and call `revalidatePath` for the affected routes; client components call
  `router.refresh()` when needed.
- **Never optimistic:** shift claims, swaps, bookings, approvals, payments, publishing, live bus alerts and
  boarding. They show a pending `SubmitButton`, then render the server's answer.
- **Optimistic allowed** (with `useOptimistic`, reconciled with the response): reactions, read states, checklist
  and task ticks, poll votes before close, Not riding before cutoff.
- Every mutation sends an `Idempotency-Key`; updates to versioned records send `If-Match`. A 409 or 412 refreshes
  the data and shows what changed ("Sara claimed this shift a moment ago. It's now full.").
- Tables and lists keep sort, filter and page in URL search params (`?status=pending&sort=-createdAt&page=2`),
  so the server renders the right page and links are shareable.

### Error handling on every screen

| Status | UI |
| --- | --- |
| 401 | Redirect to `/login?next=...`; forms keep their data |
| 403 | `PermissionDenied` with the reason; access is re-read, since a role may have been revoked |
| 404 | `PermissionDenied` on tenant routes (the API returns 404 for another camp's records) |
| 409 / 412 | Refresh and explain what changed; keep the user's input where safe |
| 422 | Errors mapped to fields; the rest in an `Alert` above the actions |
| 423 | `PlanGate`, or the suspension banner |
| 429 | Inline message with the retry time |
| 5xx / network | `ErrorState` with the request id and "Try again"; offline shows the offline state |

### Auth and session

- httpOnly, `Secure`, `SameSite=Lax` session cookie. In real mode the sign-in Server Action stores the session the
  backend returns; in mock mode the in-process mock auth sets it from the account switcher. No token is ever readable by
  JavaScript.
- Mutations are Server Actions, which Next protects against cross-site requests by checking the origin.
- `src/proxy.ts` does only an optimistic check (no cookie on a protected path redirects to `/login?next=`) and sets
  security headers (CSP with nonce, `Referrer-Policy: same-origin`, `Permissions-Policy` allowing camera and
  microphone only on self). Authorisation is enforced by the API (or the mock rules).
- Sign out clears the session, the outbox and this user's caches in Cache Storage and IndexedDB.

### Tenant handling

- `[camp]` is the camp slug. The camp layout resolves it against the user's memberships. No membership shows
  `PermissionDenied` with the same neutral copy whether or not the camp exists ("You don't have access to this
  community"), so URLs can't be used to discover camps.
- The resolved camp provides `campId`, `timeZone`, `currency`, `locale`, `plan`, `features`, `status` and
  `branding`. Every service-layer call takes `campId` from it, never from the URL or user input.
- Branding is applied as inline CSS variables (`--brand`, `--brand-foreground`) on the camp layout root, so it
  cannot leak into another camp.
- The app uses the client brand everywhere: royal purple primary, gold accent, lavender background, white cards
  and ink text, full width (docs/design-system.md § Palette and § Brand components). A camp's own colour replaces
  the purple; gold, lavender and the status colours never change.
- Switching camp navigates to `/c/<slug>`, closes the WebSocket and opens a new one for that camp.

### Permissions

The server enforces; the UI mirrors it.

- `getAccess(campId)` returns role grants, permission grants with scopes, blocked reasons, delegations, household
  facts (house number, guardian, bus status) and flags (verified adult, minor). See
  [api-contract.md](api-contract.md).
- `can(access, key, scope?)` checks a permission; camp-wide grants satisfy any scope.
- `<Can permission scope fallback="hide|disable">`: hide what a role can never do; disable what is blocked for
  now, with the reason shown next to the control and in a Tooltip.
- Multi-role users get the union of their grants. Explore and dashboards group tools by role.
- Revocation is immediate: the `user:access` real-time event and any 403 re-read access, so write controls
  disappear without a reload.
- Coordinators hold delegations: an area, a mode (full or custom), a permission subset, an optional spending
  limit, and start and expiry dates. A coordinator can never grant a permission they don't hold, and spending
  above the limit is blocked with the remaining limit shown.

### Plan gating

Entitlements come with the camp as a `features[]` list, so the platform can change placement without a frontend
release. `<PlanGate feature>` explains a locked feature and which plan includes it; admins get an upgrade link.
A downgrade never deletes data.

| Feature keys | Plan |
| --- | --- |
| `portal`, `events`, `messaging`, `committees.basic`, `wall`, `guide`, `map`, `directory`, `maintenance`, `documents`, `feedback` | Starter |
| `finance`, `facilities`, `school`, `bus`, `home_connect`, `rewards`, `marketplace` | Plus |
| `reports.advanced`, `ai`, `integrations`, `automation` | Premium |
| `multi_camp`, `reports.consolidated`, `sso`, `policies.custom` | Enterprise |

Placement of wall, guide, map, maintenance, documents, feedback, rewards and marketplace is an assumption (see
open questions).

### Child data

- Child names and ages come only from the dedicated children endpoint, filtered by role and guardian-approved
  visibility. They are never in directory or household list responses, so cached data holds no child details.
- The service worker never caches the children endpoint.
- No child data or date of birth in URLs, logs, push payloads or notification previews. Push payloads carry only a
  notification id and a deep link.
- Minors are hidden from message recipient search for non-guardians. Every conversation and post has "Report a
  safety concern".
- Consent is asked before event consent forms, meeting recording or transcription, group AI summaries and
  location-based ETA.

### Real-time

- One native `WebSocket` per tab per camp, authenticated with a short-lived ticket. In mock mode, timers emit the
  same events through the same client interface.
- Envelope: `{ id, topic, type, version, occurredAt, actor?, data }`. Topics: `conversation:{id}`, `group:{id}`,
  `wall`, `bus:{busId}:manifest:{date}:{dir}`, `bus:{busId}:status`, `bus:{busId}:channel`,
  `user:notifications`, `camp:headcount`, `user:access`.
- Reconnects with backoff (1 s to 30 s, with jitter) and resumes from the last event id; if it can't resume,
  affected screens refresh.
- Feeds buffer new items behind a "New posts" or "New messages" pill and never move the scroll position.
- Bus status and manifest changes are announced with `aria-live="polite"`; emergencies with `assertive`.

### Offline (PWA)

- Our own service worker (`public/sw.js`) using the Cache API, with IndexedDB for the outbox. The manifest comes
  from `src/app/manifest.ts`. Next 16's `experimental.useOffline` keeps soft navigations pending while offline.
- Cached and readable: Home, Calendar, Camp Guide, Directory (no child details), Parent Bus Dashboard, the
  volunteer's manifest, recent messages, household and staff checklists, the map. Network-first with a 3 second
  timeout, in a cache named per user and camp.
- Queued writes, each with an idempotency key, shown with a "Waiting to sync" badge: messages, wall posts, task and
  checklist ticks, Not riding before cutoff, staff check-in and check-out, and manifest boarding marks by a
  volunteer checked in on that run (they fail if the roster changed; D-074).
- Never queued: approvals, shift claims and swaps, bookings, payments, publishing and live bus alerts.
  These controls are disabled offline with a reason.

### Notifications and uploads

- In-app notification center fed by the `user:notifications` topic. Web Push only after an explicit opt-in in
  account settings.
- Uploads: request an upload URL, upload with progress, confirm. The client checks type and size first; the server
  checks again and virus-scans. EXIF location data is stripped server-side.

### Formatting

- Money: integer minor units plus an ISO 4217 code, formatted with `Intl.NumberFormat`. Never floats.
- Dates: instants in UTC from the API, shown in the camp time zone with `Intl.DateTimeFormat`; local calendar dates
  (`YYYY-MM-DD`) are never shifted.
- House numbers: always the `HouseChip`, "House 214".

### Environment variables

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_API_MODE` | `mock` (default) or `real` |
| `NEXT_PUBLIC_API_URL` | External backend base URL, including version path (real mode) |
| `NEXT_PUBLIC_WS_URL` | Backend WebSocket gateway (real mode) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Web Push |
| `NEXT_PUBLIC_APP_ENV` | `development`, `staging` or `production` |
| `PLAYWRIGHT_BASE_URL` | Run E2E against a deployed environment |

No secret is ever prefixed `NEXT_PUBLIC_`.

## Progress

Phase status:

- [x] Phase 0: setup (shadcn CLI with base-rhea, components, lint guards, tests, docs)
- [x] Phase 1: design system, app shell, core shared components, core shared components
- [x] Phase 2: service layer (mock and http), sign-in with "Sign in as" test accounts, tenant isolation, permissions and plan gating via the sections registry, a real route for every nav item (`/c/[camp]/<section>`), Home at `/c/[camp]/home`, simulated real-time, offline (service worker and outbox), notifications, uploads, remaining shared components
- [ ] Phase 2: plumbing (service layer and mock adapter, tenant, auth, permissions, plan gating, real-time,
      offline, notifications, uploads, formatting)
- [x] Phase 3: screens, module by module (batch 1 done: auth, setup, onboarding, Home, Explore, Calendar, Notifications, My Account, Camp Guide, Directory; batch 2 done: camp map, maintenance, social wall; batch 3 done: committees, meetings, events; batch 4 done: finance; batch 5: messaging and groups; batch 6: bus duty; batch 7: HomeConnect and staff; batch 8: facilities, school, documents, rewards, marketplace, feedback, maintenance reports; batch 9: Connect AI; batch 10: admin, coordinators, billing, platform console)
- [ ] Phase 4: hardening (all 41 tests, responsive, axe and keyboard, performance, copy)
  - [x] Code review at 390px: no fixed widths wider than the screen (only `max-w-*`, or `min-w-*` inside a scroll area or desktop-only); tables become rows on phones (DataTable `items`; the BUS-12 seat grid now has a phone card list); dialogs become drawers (every dialog goes through ResponsiveDialog); 16px text inputs below 768px; 44px touch targets on touch screens (global `pointer: coarse` rule)
  - [x] Code review for accessibility: every icon-only button has an `aria-label` or screen-reader text; form controls have a label, a wrapping label, or a legend (one radio group fixed on ADM-14); images have `alt`; focus returns after dialogs (Base UI default); skip link; reduced motion honoured globally
  - [ ] Sticky actions and focus order checked screen by screen in a browser
  - [ ] Colour contrast measured with axe in a browser (tokens were checked at design time only)
  - [ ] All 41 acceptance tests automated (planned after real API integration; demonstrated by hand today)
  - [ ] Performance and copy review
- [ ] Switch to the real API and tag the audit build

One checkbox per screen (IDs match [screens.md](screens.md)). A screen is checked when it has all six states plus
server error, its mobile layout and its tests.

<!-- PROGRESS:START -->
- [x] AUTH-01 Sign in (`/login`)
- [x] AUTH-02 Forgot password (`/forgot-password`)
- [x] AUTH-03 Reset password (`/reset-password?token=`)
- [x] AUTH-04 Accept invitation (`/invite/[token]`)
- [x] AUTH-05 Join with enrollment code (`/join`)
- [x] AUTH-06 Camp admin registration (`/register`)
- [x] AUTH-07 Account verification (code) (`/verify`)
- [x] AUTH-08 Community selector (`/communities`)
- [x] SET-01 Setup: create camp and choose plan (`/setup/organization`)
- [x] SET-02 Setup: logo, colour, community profile (`/c/[camp]/setup/brand`)
- [x] SET-03 Setup: facilities, committees, policies, school, finance (`/c/[camp]/setup/structure`)
- [x] SET-04 Setup: invite residents (`/c/[camp]/setup/invite`)
- [x] SET-05 Setup: review and publish portal (`/c/[camp]/setup/publish`)
- [x] ONB-01 Verify household membership (`/c/[camp]/welcome/household`)
- [x] ONB-02 Privacy settings (`/c/[camp]/welcome/privacy`)
- [x] ONB-03 Interests (`/c/[camp]/welcome/interests`)
- [x] ONB-04 Welcome checklist (`/c/[camp]/welcome/checklist`)
- [x] MNT-08 Maintenance email deep-link landing (`/m/[token]`)
- [x] SYS-01 Offline fallback (service worker) (`/offline`)
- [x] SYS-03 Page not found (any unmatched URL)
- [ ] ~~SYS-02 Component kitchen sink~~ (retired in Phase 2)
- [x] HOME-01 Home (`/c/[camp]/home`, with the wall preview and welcome card)
- [x] HOME-02 Notice detail (`/c/[camp]/notices/[noticeId]`)
- [x] EXP-01 Explore (role-aware tools) (`/c/[camp]/explore`)
- [x] CAL-01 Unified calendar (`/c/[camp]/calendar`)
- [x] NTF-01 Notification center (`/c/[camp]/notifications`)
- [x] ACC-01 Profile (`/c/[camp]/account`)
- [x] ACC-02 Privacy settings (`/c/[camp]/account/privacy`)
- [x] ACC-03 Interests (`/c/[camp]/account/interests`)
- [x] ACC-04 Notification preferences (`/c/[camp]/account/notifications`)
- [x] ACC-05 My household and correction requests (`/c/[camp]/account/household`)
- [x] ACC-06 Password and sessions (`/c/[camp]/account/security`)
- [x] ACC-07 My communities (`/c/[camp]/account/communities`)
- [x] GDE-01 Camp Guide index and search (`/c/[camp]/guide`)
- [x] GDE-02 Guide article / policy page (`/c/[camp]/guide/[slug]`)
- [x] MAP-01 Camp map viewer (`/c/[camp]/map`)
- [x] DIR-01 Directory: people (`/c/[camp]/directory`)
- [x] DIR-02 Directory: households (`/c/[camp]/directory/households`)
- [x] DIR-03 Directory: groups and committees (`/c/[camp]/directory/groups`)
- [x] DIR-04 Person profile (`/c/[camp]/directory/people/[personId]`)
- [x] DIR-05 Household profile (`/c/[camp]/directory/households/[householdId]`)
- [x] WAL-01 Social wall feed and search (`/c/[camp]/wall`)
- [x] WAL-02 Post with threaded comments (`/c/[camp]/wall/[postId]`)
- [x] WAL-03 Moderation queue (wall, groups, feedback) (`/c/[camp]/admin/moderation`)
- [x] COM-01 Committee directory (`/c/[camp]/committees`)
- [x] COM-02 Create committee (`/c/[camp]/committees/new`)
- [x] COM-03 Committee workspace dashboard (`/c/[camp]/committees/[committeeId]`)
- [x] COM-04 Edit committee (`/c/[camp]/committees/[committeeId]/edit`)
- [x] COM-05 Members and membership audit (`/c/[camp]/committees/[committeeId]/members`)
- [x] COM-06 Projects board (`/c/[camp]/committees/[committeeId]/projects`)
- [x] COM-07 Project detail (`/c/[camp]/committees/[committeeId]/projects/[projectId]`)
- [x] COM-08 Meeting center (`/c/[camp]/committees/[committeeId]/meetings`)
- [x] COM-09 Meeting: agenda, attendance, minutes (`/c/[camp]/committees/[committeeId]/meetings/[meetingId]`)
- [x] COM-10 Volunteers (`/c/[camp]/committees/[committeeId]/volunteers`)
- [x] COM-11 Committee reports (`/c/[camp]/committees/[committeeId]/reports`)
- [x] COM-12 Committee documents (DOC-01 scoped) (`/c/[camp]/committees/[committeeId]/documents`)
- [x] EVT-01 Events list and calendar (`/c/[camp]/events`)
- [x] EVT-02 Event builder (create) (`/c/[camp]/events/new`)
- [x] EVT-03 Event detail and registration (`/c/[camp]/events/[eventId]`)
- [x] EVT-04 Event builder (edit draft / revision) (`/c/[camp]/events/[eventId]/edit`)
- [x] EVT-05 Approval tracking (`/c/[camp]/events/[eventId]/approval`)
- [x] EVT-06 Check-in (`/c/[camp]/events/[eventId]/check-in`)
- [x] EVT-07 Registrations, waitlist, attendance (`/c/[camp]/events/[eventId]/attendees`)
- [x] EVT-08 My ticket (QR) (`/c/[camp]/tickets/[registrationId]`)
- [x] FIN-01 Budget dashboard (`/c/[camp]/finance`)
- [x] FIN-02 Approval queue (`/c/[camp]/finance/approvals`)
- [x] FIN-03 Request / reimbursement detail and decision (`/c/[camp]/finance/requests/[requestId]`)
- [x] FIN-04 New request or reimbursement (`/c/[camp]/finance/requests/new`)
- [x] FIN-05 Receipt center (`/c/[camp]/finance/receipts`)
- [x] FIN-06 Allocations and fiscal-year rollover (`/c/[camp]/finance/allocations`)
- [x] FIN-07 Expenses and commitments (`/c/[camp]/finance/expenses`)
- [x] FIN-08 Expense detail (payments, refunds, cancellation) (`/c/[camp]/finance/expenses/[expenseId]`)
- [x] FIN-09 Reimbursements (`/c/[camp]/finance/reimbursements`)
- [x] FIN-10 Finance audit history and reversals (`/c/[camp]/finance/audit`)
- [x] FIN-11 Reports and closeout reconciliation (`/c/[camp]/finance/reports`)
- [x] FIN-12 Currencies, exchange rates, approval rules (`/c/[camp]/finance/settings`)
- [x] MSG-01 Inbox (direct, groups, channels) (`/c/[camp]/messages`)
- [x] MSG-02 Conversation thread (`/c/[camp]/messages/[conversationId]`)
- [x] MSG-03 New message (`/c/[camp]/messages/new`)
- [x] MSG-04 Channels and announcements (`/c/[camp]/messages/channels`)
- [x] GRP-01 Discover groups (`/c/[camp]/groups`)
- [x] GRP-02 Create group (`/c/[camp]/groups/new`)
- [x] GRP-03 Group chat (`/c/[camp]/groups/[groupId]`)
- [x] GRP-04 Group coordination: events, sign-ups, to-dos, lists (`/c/[camp]/groups/[groupId]/plan`)
- [x] GRP-05 Media gallery and links (`/c/[camp]/groups/[groupId]/media`)
- [x] GRP-06 Group admin: members, roles, posting, join requests (`/c/[camp]/groups/[groupId]/settings`)
- [x] GRP-07 Join group by invite link / QR (`/c/[camp]/groups/join/[inviteCode]`)
- [x] FAC-01 Facility directory (`/c/[camp]/facilities`)
- [x] FAC-02 Facility detail and booking calendar (`/c/[camp]/facilities/[facilityId]`)
- [x] FAC-03 My bookings (`/c/[camp]/facilities/bookings`)
- [x] FAC-04 Facility management: hours, blocks, approvals (`/c/[camp]/facilities/manage`)
- [x] FAC-05 Facility settings: details, hours, rules, equipment — **Extra**, folded into FAC-04 (`/c/[camp]/facilities/manage?tab=facilities&facility=[facilityId]`)
- [x] SCH-01 School hub (`/c/[camp]/school`)
- [x] SCH-02 School notice (`/c/[camp]/school/notices/[noticeId]`)
- [x] DOC-01 Document library (folder root) (`/c/[camp]/documents`)
- [x] DOC-02 Folder (`/c/[camp]/documents/folders/[folderId]`)
- [x] DOC-03 Document detail, versions, sharing (`/c/[camp]/documents/files/[documentId]`)
- [x] RWD-01 Rewards center (`/c/[camp]/rewards`)
- [x] RWD-02 Rewards admin. Extra: not in scope; redemption handling folded into RWD-01, no page
- [x] MKT-01 Staff marketplace (verified listings) (`/c/[camp]/marketplace`)
- [x] MKT-02 Listing profile and contact (`/c/[camp]/marketplace/[listingId]`)
- [x] MKT-03 Staff directory (`/c/[camp]/marketplace/staff-directory`)
- [x] FBK-01 Feedback: ideas, polls, surveys (`/c/[camp]/feedback`)
- [x] FBK-02 Idea detail, votes, comments (`/c/[camp]/feedback/ideas/[ideaId]`)
- [x] FBK-03 Survey (Questionnaire) (`/c/[camp]/feedback/surveys/[surveyId]`)
- [x] FBK-04 Feedback settings and survey builder (`/c/[camp]/feedback/manage`)
- [x] FBK-05 Survey builder and results. Extra: not in scope; folded into the FBK-04 Surveys tab, no page
- [x] BUS-01 Parent bus dashboard (`/c/[camp]/bus`)
- [x] BUS-02 Term enrollment / decline (`/c/[camp]/bus/enroll`)
- [x] BUS-03 Change request / late enrollment (`/c/[camp]/bus/enrollment/change`)
- [x] BUS-04 Duty calendar: claim, release, swap (`/c/[camp]/bus/duty`)
- [x] BUS-05 Shift detail: check in, complete, report (`/c/[camp]/bus/shifts/[shiftId]`)
- [x] BUS-06 Daily manifest (`/c/[camp]/bus/manifest/[busId]/[date]/[direction]`)
- [x] BUS-07 Live status and timeline (`/c/[camp]/bus/live/[busId]`)
- [x] BUS-08 Bus participant channel (`/c/[camp]/bus/channel/[busId]`)
- [x] BUS-09 Coordinator dashboard (`/c/[camp]/bus/coordinator`)
- [x] BUS-10 Term planner (`/c/[camp]/bus/coordinator/term`)
- [x] BUS-11 Duty rules and exemptions (`/c/[camp]/bus/coordinator/rules`)
- [x] BUS-12 Routes, stops, vehicles, assignment (`/c/[camp]/bus/coordinator/routes`)
- [x] BUS-13 Shift release settings (`/c/[camp]/bus/coordinator/release`)
- [x] BUS-14 Roster generation (`/c/[camp]/bus/coordinator/roster`)
- [x] BUS-15 Approval queue (`/c/[camp]/bus/coordinator/approvals`)
- [x] BUS-16 Targeted notices (`/c/[camp]/bus/coordinator/notices`)
- [x] HCL-01 Household dashboard (`/c/[camp]/home-connect`)
- [x] HCL-02 Member or staff profile (`/c/[camp]/home-connect/people/[personId]`)
- [x] HCL-03 Add staff (`/c/[camp]/home-connect/staff/new`)
- [x] HCL-04 Tasks (list and recurrence) (`/c/[camp]/home-connect/tasks`)
- [x] HCL-05 Task detail and lifecycle (`/c/[camp]/home-connect/tasks/[taskId]`)
- [x] HCL-06 Checklist builder and templates (`/c/[camp]/home-connect/checklists`)
- [x] HCL-07 Grocery manager (`/c/[camp]/home-connect/groceries`)
- [x] HCL-08 Weekly meal plan (`/c/[camp]/home-connect/meals`)
- [x] HCL-09 Staff check-ins and leave requests (`/c/[camp]/home-connect/attendance`)
- [x] HCL-10 Recognition (`/c/[camp]/home-connect/recognition`)
- [x] STF-01 Staff workspace: my checklist and check in/out (`/c/[camp]/staff`)
- [x] STF-02 Work calendar (`/c/[camp]/staff/calendar`)
- [x] STF-03 Groceries (shopper view) (`/c/[camp]/staff/groceries`)
- [x] STF-04 Leave requests (`/c/[camp]/staff/leave`)
- [x] STF-05 My tasks (`/c/[camp]/staff/tasks`)
- [x] STF-06 Recognition received (`/c/[camp]/staff/recognition`)
- [x] MNT-01 My maintenance requests (`/c/[camp]/maintenance`)
- [x] MNT-02 New request (`/c/[camp]/maintenance/new`)
- [x] MNT-03 Request detail, thread, timeline (`/c/[camp]/maintenance/[requestId]`)
- [x] MNT-04 Coordinator console (`/c/[camp]/maintenance/console`)
- [x] MNT-05 Crew dashboard (`/c/[camp]/crew`)
- [x] MNT-06 Email routing settings and delivery log (`/c/[camp]/admin/maintenance-routing`)
- [x] MNT-07 Maintenance reports (`/c/[camp]/maintenance/reports`)
- [x] AI-01 Assistant home (agent picker) (`/c/[camp]/assistant`)
- [x] AI-02 Agent chat (`/c/[camp]/assistant/[agent]`)
- [x] COO-01 Coordinator dashboard (all my delegations) (`/c/[camp]/coordinator`)
- [x] COO-02 Delegation workspace (in-scope functions only) (`/c/[camp]/coordinator/[delegationId]`)
- [x] ADM-01 Admin overview and live headcount (`/c/[camp]/admin`)
- [x] ADM-02 Users and roles (`/c/[camp]/admin/users`)
- [x] ADM-03 Invitations and enrollment codes (`/c/[camp]/admin/invitations`)
- [x] ADM-04 Residents and households (`/c/[camp]/admin/residents`)
- [x] ADM-05 CSV import with preview (`/c/[camp]/admin/residents/import`)
- [x] ADM-06 Correction requests (`/c/[camp]/admin/residents/corrections`)
- [x] ADM-07 Branding with live preview (`/c/[camp]/admin/branding`)
- [x] ADM-08 Camp Guide and school content (`/c/[camp]/admin/content`)
- [x] ADM-22 New guide article or policy. Extra: not in scope; folded into the ADM-08 and ADM-11 dialogs, no page
- [x] ADM-23 Edit article and revisions. Extra: not in scope; folded into the ADM-08 and ADM-11 dialogs, no page
- [x] ADM-09 Camp map upload, versions, publish (`/c/[camp]/admin/map`)
- [x] ADM-10 Committees admin (`/c/[camp]/admin/committees`)
- [x] ADM-11 Policies (custom policies: E) (`/c/[camp]/admin/policies`)
- [x] ADM-12 Role permissions matrix (`/c/[camp]/admin/permissions`)
- [x] ADM-13 Coordinators and delegations (`/c/[camp]/admin/delegations`)
- [x] ADM-14 Appoint coordinator (`/c/[camp]/admin/delegations/new`)
- [x] ADM-15 Delegation detail: revoke, transfer, narrow, audit (`/c/[camp]/admin/delegations/[delegationId]`)
- [x] ADM-16 Staff directory verification (`/c/[camp]/admin/staff-verification`)
- [x] ADM-17 AI knowledge sources (`/c/[camp]/admin/ai-sources`)
- [x] ADM-18 Data exports (`/c/[camp]/admin/exports`)
- [x] ADM-19 Audit log (`/c/[camp]/admin/audit`)
- [x] ADM-20 Security settings (SSO: E) (`/c/[camp]/admin/security`)
- [x] ADM-21 Camp settings (time zone, currency, locale, features) (`/c/[camp]/admin/settings`)
- [x] ADM-24 Consolidated report across camps (Enterprise) (`/c/[camp]/admin/consolidated`)
- [x] BIL-01 Subscription, usage, payment status (`/c/[camp]/admin/billing`)
- [x] BIL-02 Change plan with impact preview (`/c/[camp]/admin/billing/plans`)
- [x] BIL-03 Invoices (`/c/[camp]/admin/billing/invoices`)
- [x] PLT-01 Platform overview (`/platform`) (awaiting client confirmation)
- [x] PLT-02 Tenants (`/platform/tenants`) (awaiting client confirmation)
- [x] PLT-03 Tenant detail, onboarding, support actions (`/platform/tenants/[tenantId]`) (awaiting client confirmation)
- [x] PLT-04 Plans and feature entitlements (`/platform/plans`) (awaiting client confirmation)
- [x] PLT-05 Subscription invoices (`/platform/invoices`) (awaiting client confirmation)
- [x] PLT-06 Support operations (`/platform/support`) (awaiting client confirmation)
<!-- PROGRESS:END -->

## Milestone 3

Standalone HomeConnect: households that don't need a camp. Routes live under `/homeconnect/[slug]/…`; camp residents
keep HomeConnect Lite in their camp, on the same household id. Decisions are in D-082
([testing-and-decisions.md](testing-and-decisions.md)); endpoints in [api-contract.md](api-contract.md) § Standalone
HomeConnect; screens in [screens.md](screens.md) § Standalone HomeConnect.

### Standalone roles

Sign in on `/login` with the role button or the email below. Password for all: `collabmint-demo`. The full list of
what each role can do is in [standalone-roles.md](standalone-roles.md).

| Role | Login button | Email | Household and plan | What they can do |
| --- | --- | --- | --- | --- |
| Owner | HomeConnect owner | adjoa.asante@home.example | Asante, Family plan, 2 properties | Everything: staff, Find staff and hiring, tasks, groceries, meals, attendance, payroll, budgets, maintenance, rewards, Household Assistant, properties, family roles, CampConnect, plan and billing |
| Manager | HomeConnect manager | kofi.asante@home.example | Asante | Same as owner except family roles and plan and billing (payroll turned on for Managers in Asante) |
| Adult | (type email) | efua.asante@home.example | Asante | Tasks, checklists, groceries, meals, message staff, view maintenance, Household Assistant |
| Teen | HomeConnect teen | yaw.asante@home.example | Asante | Tasks, checklists, meals |
| Viewer | (type email) | abena.owusu@home.example | Asante | View only, plus meals |
| Owner, second household | HomeConnect 2nd household | petra.varga@home.example | Varga, Home plan trial | Owner features; payroll, Assistant, staff documents and a second property show the upgrade message |
| Owner who lives in a camp | (type email) | ama.osei@birch.example | Osei, Home plan, linked to Birch Hollow | CampConnect: share staff times with the camp, plan around community events |
| Household staff | Household staff (standalone) | lucia.m@staff.example | Works for Asante | Staff workspace: Today (check in, checklist, tasks, shopping), Schedule, Messages, Requests, Profile |
| Staff for two households | Staff for two households | zsofia.kiss@staff.example | Works for Asante and Varga | Staff workspace, switching between both households |

Batch 1: standalone foundation.

- [x] HCS-01 My households and household shell (`/homeconnect`, `/homeconnect/[slug]`): CollabMint logo, household switcher,
      HomeConnect nav, trial banner, overview dashboard with a tasks-per-property chart
- [x] HCS-02 Household subscription (`/homeconnect/[slug]/billing`): plan status, trial, monthly or annual, hosted
      checkout, invoices (reuses the M2 `InvoicesScreen`)
- [x] HCS-03 Household onboarding (`/homeconnect/new`): household → family → properties → staff → finish (WizardShell)
- [x] HCS-04 Family roles and permissions (`/homeconnect/[slug]/members`): role badges, edit role, add member, role
      permission matrix (owner only)
- [x] HCS-05 Staff list (`/homeconnect/[slug]/staff`) and HCS-06 staff profile (`/homeconnect/[slug]/staff/[staffId]`):
      employment, schedule, documents, status (active, on leave, ended), Edit role, Schedule, Message
- [x] HCS-07 Lite → full upgrade (`/homeconnect/[slug]/upgrade`): what is kept, plan choice, confirm; same household id,
      nothing copied
- [x] HCS-08 Multiple properties (`/homeconnect/[slug]/properties`, `/homeconnect/[slug]/tasks`): add and switch, assign staff
      and tasks per property; PlanGate below the Family plan
- [x] Groceries, checklists and meals inside `/homeconnect` (done in Batch 2 below)

## Mock test data (mock mode only)

Sign in on `/login` with "Sign in as", or with any seeded email and the password `collabmint-demo`.
`newAdmin` (Leila Rahimi) is a verified user with no camp, for the setup wizard.

| Flow | Value | Result |
| --- | --- | --- |
| Unverified account | tariq.aziz@example.com, code `246810` | verifies |
| Expired verification code | chen.wei@example.com | 410 until "Send a new code" |
| Locked account | bilal.qureshi@alder.example | 423 |
| Rate-limited account | sofia.marin@alder.example | 429, wait 120 s |
| No community | lena.fischer@example.com | community selector empty state |
| Two camps, one pending | grace.mensah@example.com | Birch active; Alder "Waiting for verification" (no Open button, Alder URLs answer 404) |
| First sign-in | `firstSignIn` (Yusuf Rahman, yusuf.rahman@alder.example, House 310) | sent to the welcome steps until they finish |
| Child visibility | `admin` (Aiko) or `childrenCoord` (Kwame) see approved children's names on DIR-05; `chair` (Marta) and `residentNoBus` (Priya) see "2 children" only | D-045 |
| Uploads | any image | stored in memory as a data URL and shown back; cleared by Reset demo data |
| Breached passwords | `password1234`, `qwertyuiop12`, `123456789012`, `iloveyou1234`, `letmein12345` | 422 |
| Reset links | `/reset-password?token=reset-valid-3h8k` (one use), `reset-expired-7d2m`, `reset-used-5q9w` | valid, expired, used |
| Invitations | `/invite/inv-resident-8k2p` (Birch, House 27), `inv-admin-4m7q` (Alder admin), `inv-existing-2h6d` (Birch, for Noor), `inv-expired-9c1x`, `inv-used-5t3w`, `inv-revoked-1z4r` | per name |
| Enrollment codes | `ALDER-JOIN-2026` (no approval), `BIRCH-NEWHOME` (needs approval), `ALDER-H305` (House 305 only), `ALDER-SPRING25` (expired), `BIRCH-OPEN-DAY` (used up) | per name |
| Setup | slug `palm-grove` is taken (suggests `palm-grove-2`); a slug containing `retry` fails its first publish with 503; a logo named `infected…` is rejected | |
| Emergency contacts | Alder has a security office and clinic; Birch has none | Birch shows the neutral fallback |
| Plan locks | `adminStarter` (Rania Haddad) / `residentStarter` (Basil Nasser), Dune Ridge, Starter; `adminPremium` (Chidi Okafor) / `residentPremium` (Ingrid Lindqvist), Elm Crossing, Premium | Starter shows the budget, facility, bus and report locks; Premium shows report trends and Export CSV (D-063) |
| Camp map | `residentC` (Layan Al Habsi), Cedar Reach; `adminC` (Hamad Al Balushi) | no map yet; admin publishes the draft PDF, residents see "preview is still being prepared" for 2 minutes |
| Maintenance | `maintenanceCoord` (Hana Yilmaz), `crew2` (Omar Farouk), `staffTwoHouseholds` (Maribel Santos), `staffNoHousehold` (Joy Mwangi); Birch has no categories (`adminB`, `residentB`) | coordinator console, second crew member, household picker, no-household state, empty categories |
| Unverified resident | `unverifiedResident` (Mei Lin, House 310) | wall read-only, maintenance verification needed, COM-10 sign-up 403 `not_verified` (D-065) |
| Moderation | `moderationCoord` (Nadia Farouk) | coordinator queue; access is removed after her first decision; profile reports show as "Directory profile" |
| Blocks | Noor blocks Oliver; Viktor blocks Noor | hidden posts, "You blocked this person" on DIR-04 (D-060) |
| Committees | `multiRole` (Daniel, Social chair), `committeeSecretary` (Grace Okafor), `committeeRequester` (Arjun), `privateNonMember` (Priya), `socialCoord` (Samir), `chair` (Marta, Children's) | roles, requests, private summary; the secretary drafts minutes, the chair approves (D-064) |
| Meetings | Social: a meeting today with attendance open, draft minutes waiting for approval, a cancelled meeting; `mtg_soc_planning` answers 409 `minutes_approved` to anyone but Daniel; `cmt_sports` is paused | COM-08..12 states |
| Volunteers | Lantern making fills on the next sign-up (409); Craft stall helper clashes for Priya or Karim (409 `time_conflict`) | COM-10 |
| Bus duty | `resident` (Noor, two children on Bus 2 and Bus 5), `finance` (Fatima, declined), `privateTransport` (Elena), `residentNoBus` (Priya, hidden), `volunteerA` (Karim, quota reached), `volunteerB` (Grace, Tier 1, swap waiting), `busCoord` (Lucas), `busAssistant` (Sana), `busPersonnel` (Joseph, Bus 2), `adminPremium` (Elm Crossing, Bus Duty Assistant), `busVolunteerB` (Tom, Birch Hollow) | Bus 2 PM today has one place left; release inside the deadline goes to approvals; blackout with claimed shifts asks to confirm (D-074) |
| Events | `facilityReviewer` (Reem Saadi), `eventPlanner` (Olu Adeyemi), `waitlistResident` (Sofia Rossi), `finance` (Fatima) | approvals, revision, closeout, check-in on Pool party (in progress), waitlist on Quiz night, consent on Kids' art workshop |
| HomeConnect Lite | `householdOwner` (Noor, Manager, House 214), `householdContributor` (Karim, Contributor), `householdB` (Priya, House 305), `staff` (Rosa, checked in), `staffTwoHouseholds` (Maribel, on leave from House 214, shops for House 305), `staffNoHousehold` (Joy), `staffEnded` (Amira), `residentPremium` (Ingrid, Elm Crossing) with `staffPremium` (Divya) | Maribel’s House 214 tasks today are flagged "Reassign" (Rosa’s leave next week is pending); Priya opening a House 214 URL gets the neutral denial; admins without a household role get the private-household denial; Ingrid sees Household Assistant suggestions (D-075) |
| Facilities | `facilityManager` (Tariq, facility.manage, not a resident) for FAC-04/05; `householdOwner` (Noor) books; `facilityReviewer` (Reem) approves | The function room needs approval ("Pending approval"); booking a slot that overlaps a confirmed booking is refused with the conflicting time (D-076) |
| School hub | `householdOwner` (Noor, guardian) sees the parents-only and Grade 4 notices; `householdContributor`-style non-guardians (Priya) don't | One attachment link is expired on first open and refetched once; Cedar and Elm have no school content (empty state) |
| Document vault | `admin` (Aiko) manages everything; `householdOwner` (Noor) sees "Shared with you: Security plan" from the admin-only folder | Uploads named `virus…` or `eicar…` are rejected; re-uploading the same file asks "Upload anyway"; the handbook's next version races Daniel's once (412) |
| Rewards | `householdOwner` (Noor, 1,250 points, 550 held) | One redemption in each status (Pending, Approved, Fulfilled, Declined, Cancelled); a reversed movie-night award; a bus shift recorded twice earns once; the T-shirt runs out on first confirm, the BBQ kit's price changes on first confirm; Priya has no history |
| Staff marketplace | `householdOwner` (Noor) and `householdContributor` (Karim), House 214 | 27 verified listings (two pages); `lst_unverified` never shows; `lst_expiring` disappears 5 minutes after the server starts; Ana's request (sent by Karim) disables Contact; contacting listing 6 returns 429 once, listing 7 races another adult (409 duplicate) |
| Feedback | `householdOwner` (Noor, 7 of 10 household votes left) | "Shade sails" has a merged duplicate; posting a title with "shade" returns 409 duplicate; Noor sees her pending and hidden ideas; editing "Bike racks" races a status change; the gym poll closes as you vote; the gym survey closes as you submit; the Children's committee survey is outside Noor's audience |
| Maintenance reports | `maintenanceCoord` (Hana) or `admin` (Aiko) | Default last 90 days; a range over 24 months returns 422 |
| Standalone HomeConnect (M3) | `hcOwner` (Adjoa Asante, Owner, Family plan, 2 properties), `hcManager` (Kofi, Manager, also sees payroll), `hcAdult` (Efua), `hcTeen` (Yaw), `hcViewer` (Abena), `hcSecond` (Petra Varga, Home plan trial); `householdOwner` (Noor) owns the Lite household House 214 | David is on leave; Nina has ended; Petra opening an Asante URL gets the neutral denial; Noor's `/homeconnect/haddad-family/upgrade` shows what is kept; Petra's Home plan shows PlanGate for a second property; Batch 4: `hcStaff` (Lucía, Asante staff login → `/homeconnect/work`), `hcStaffTwo` (Zsófia, Varga and Asante), `hcCampResident` (Ama, owns Osei household linked to Birch Hollow); Grace at checks, Amelia awaiting consent |
| Page not found | any unknown URL | SYS-03 |

All phone numbers in the seed are fictional (`+971 … 555` for Alder, Ofcom drama ranges for Birch).

## Milestone 3 Batch 2: full HomeConnect for standalone households

- [x] Tasks per property, with recurrence, templates and the Checklist Builder (`/homeconnect/[slug]/tasks`, `/checklists`)
- [x] Groceries: lists, pantry with low-stock levels, recurring orders, budgets with a Chart.js budget-vs-spent chart
- [x] Meals: weekly planner, nutrition preferences per member, AI meal ideas (accept or edit, add ingredients to groceries)
- [x] Attendance: daily and weekly timesheets, reports (Chart.js, DataTable, CSV), leave balances and recorded leave
- [x] Staff document upload and removal on the staff profile

## Milestone 3 Batch 3: household operations

- [x] Payroll (`/payroll`, payroll.view + Family plan): pay records (salary or hourly, cadence, overtime), pay periods
      worked out from timesheets or salary with overtime, bonuses, deductions, advances and net; approve, then record
      each payment (date, method, reference, receipt); history table with CSV export
- [x] Budgets (`/budgets`, budgets.view): category budgets (groceries, staff, maintenance, utilities, other) against
      actual with Chart.js; spending report by category, property or month with CSV export; add bills
- [x] Maintenance (`/maintenance`): recurring schedules per property with reminders and history, vendor directory with
      linked jobs, assign a vendor or staff member, costs feed the budget; repair requests reuse the Lite screen
- [x] Rewards (`/rewards`, staff.manage): reward rules and points, who meets a rule now, bonuses approved by a manager
      with payroll access that join the open pay period; recognition reuses the Lite screen
- [x] Household Assistant (`/assistant`, `hc.ai`): AI Elements chat that proposes checklists, reminders and shopping;
      each needs confirming; never hires or changes staff schedules
- [x] Batch 2 follow-ups: unused `HouseholdTasksScreen` removed; "Invite to log in" on the staff profile with mock
      staff login states (Lucía and David have logins)

Demo: sign in as `hcOwner` (Adjoa) or `hcManager` (Kofi). Asante has four pay records, last month paid and this month
in draft, Samuel's pending $100 bonus, the AC service 5 days overdue, three vendors and a month of bills. Petra's
Home plan shows the payroll and assistant PlanGates; Noor's Lite household shows the upgrade gate.

## Milestone 3 Batch 4: hiring, Staff workspace, CampConnect

- [x] Find staff (`/hiring`, staff.manage + full plan): Staff Directory (search, role, availability, provider; only
      authorized providers), public profile, Request contact; Hiring records (`/hiring/applications`) with the full
      flow from contact request to household assignment, private notes, checks and history. Assigning creates the
      household staff record
- [x] Staff workspace (`/homeconnect/work/[household]`): Today (check in or out, My Checklist, tasks, shopping),
      Schedule (work calendar across households), Messages (authorized employers only), Requests (leave and
      groceries), Profile (with Recognition); household switcher; offline check-ins and ticks; tasks at `/tasks`
- [x] CampConnect (`/campconnect`): connect to the resident's camp, approve shared calendar items, "What is shared",
      the camp's preview, disconnect; "Plan around events" beside staff schedules. The camp's My household links to
      `/homeconnect`
- [x] Batch 3 answers: "View maintenance" and "Use the Household Assistant" permissions; the staff profile shows the
      Payroll record (no separate Pay field); overview quick actions (Add staff, Add task, Grocery list, Find staff)
- [x] Demo cards: `hcStaff` (Lucía), `hcStaffTwo` (Zsófia, two households), `hcCampResident` (Ama Osei)

Demo steps for the four acceptance demos are in `testing-and-decisions.md` § M3 acceptance demos.


## Milestone 4

BusinessConnect: standalone business workspaces with their own subscription. UI and mock data only (Batches 1 and 2).

### Batch 1: BusinessConnect foundation

- [x] Standalone portal at `/business/[slug]` with its own shell (CollabMint logo, workspace switcher, location
      switcher). Nav: Overview, Tasks, Team, Clients, Bookings, Finance, Reports, Messages, Settings; items hide when
      the role, plan or module doesn't allow them. No camp needed to create a business or invite employees
- [x] Create-a-business wizard at `/business/new` (business, team, modules, finish); starts a 14-day Business Team trial
- [x] Workspace switcher (camps, households, businesses) in every shell; `/business` lists every workspace.
      One sign-in; each workspace's data stays separate (URLs for another business answer 404)
- [x] Tiers: Business Starter, Team, Pro, Enterprise. Plan page with monthly/yearly, hosted checkout for upgrades,
      confirmed downgrade that deletes nothing (locked records read-only and exportable for 365 days, extra locations
      paused), invoices
- [x] Modules on/off in Settings; plan-locked modules show the plan they need (PlanGate with `biz.` features)
- [x] Seven roles (Owner, Business Admin, Manager, Employee, Contractor, Finance Officer, Customer Portal) with a
      22-permission grid; editing the grid needs Business Enterprise
- [x] Multi-location: add, edit and switch locations; staff, tasks, clients and bookings belong to a location
- [x] Business Dashboard: KPIs, staff on duty, open tasks, pending approvals, bookings, unread messages, upcoming
      shifts, invoice status, alerts; "My day" for employees and contractors; portal for customers
- [x] Employees: profiles, role assignment, onboarding checklist, training, documents, leave, reviews and goals
- [x] Tasks, Clients, Bookings, Finance (client invoices), Reports (Chart.js + tables + CSV), Messages
- [x] Demo data: Harbor & Pine Cleaning (2 locations, Business Team, every role) and Lumen Dental Studio (isolation);
      Ama Osei is in a camp, a household and a business
- [ ] Inventory, automation and AI modules: switchable, no screens yet (later batch)

### Batch 2: Scheduling, Tasks and Projects, Communication

- [x] One workspace switcher (`WorkspaceSwitcher`) in the camp sidebar, the HomeConnect and Staff workspace header and
      the BusinessConnect header; the household-only and community-only switchers are gone. Household staff
      workplaces are listed too
- [x] Scheduling and attendance at `/business/[slug]/schedule`: rota by week or day, per location (shell switcher) and
      per person; leave on the calendar; overtime, coverage and late clock-in alerts; rules per business (daily and
      weekly maximum, rest gap, overtime threshold, minimum staff, open days) checked live in the shift form and
      enforced by the API (409 `shift_conflict`, attempt recorded as "blocked")
- [x] Clock in and out (`/schedule/clock`) by scanning the location's QR poster (or typing its code) or in the app;
      managers see each location's poster
- [x] Timesheets (`/schedule/timesheets`) from clock-ins: staff send their week, managers approve or send back; CSV
- [x] Shift swaps (`/schedule/swaps`) with approval; the rules are checked for the person taking the shift
- [x] Schedule history (`/schedule/history`): saved changes and blocked attempts; CSV
- [x] Tasks and projects: list and Kanban board (`?view=board`), filters by status, assignee and project (location from
      the shell), checklists, approval for finished work ("Waiting for approval" column, approve or send back with a
      note), projects with their own board (`/tasks/projects/[id]`), recurring checklists (`/tasks/checklists`)
- [x] Communication (`/messages`): channels (managers post, everyone reads), groups, location threads and direct
      messages with files, voice notes, replies, reactions and polls, on the shared ChatThread, Composer and PollCard.
      Business conversations stay in the business's store, never in camp or household messaging
- [x] Dashboard: schedule alerts first; pending approvals count swaps, timesheets and finished tasks; "Clock in or
      out" in My day
- [x] Demo data: a week of shifts (blocked conflict in the history), Lina's pending swap to Tomás, last week's
      timesheets waiting for approval, Marcus's overtime, two projects, three recurring checklists, Announcements and
      Health and safety channels, the Window crew group, a voice note, a PDF and a poll

### BusinessConnect demo accounts (password `collabmint-demo`)

| Role | Email | Opens |
| --- | --- | --- |
| Owner | hassan@harborpine.example | `/business/harbor-pine` |
| Business Admin | claire@harborpine.example | `/business/harbor-pine` |
| Manager (Downtown) | marcus@harborpine.example | `/business/harbor-pine` |
| Employee | sofia@harborpine.example | `/business/harbor-pine` (My day) |
| Contractor | tomas.silva@contractor.example | `/business/harbor-pine` |
| Finance Officer | priyanka@harborpine.example | `/business/harbor-pine/finance` |
| Customer Portal | olivia@grantdental.example | `/business/harbor-pine/portal` |
| Public directory | (no sign-in) | `/directory` |
| Camp + household + business | ama.osei@birch.example | camp first; switcher → Harbor & Pine (Marina manager) |
| Second business owner | jonas@lumendental.example | `/business/lumen-dental` (Starter trial) |

Batch 2 paths to try: `/business/harbor-pine/schedule` (Marcus: overtime, the blocked conflict in History, approve
timesheets; Claire: approve Lina's swap), `/schedule/clock` (Sofia: scan or type `HP-DT-7Q4K`), `/tasks?view=board`
(Marcus: approve Sofia's washrooms task), `/tasks/projects`, `/tasks/checklists`, `/messages` (vote in the
Announcements poll; employees can read the channel but not post).

### Batch 3: Customers, Services and Bookings, Customer Portal, Finance

- [x] "Require QR to clock in" per location (`settings/locations`, off by default); clock-in without scanning is hidden
      and refused (422) where it's on; job check-ins follow the same setting
- [x] Customer management: client profiles (`/clients/[id]`: contacts, address, notes, history of bookings, jobs,
      quotes, invoices and notes; follow-ups), inquiries (`/clients/inquiries`, convert to a client), follow-ups with
      due dates and overdue alerts (`/clients/follow-ups`), appointments (`/clients/appointments`)
- [x] Services and bookings: service catalog (`/bookings/services`), bookings calendar (`/bookings?view=calendar`),
      service requests (`/bookings/requests`: quote, schedule or decline), work orders (`/bookings/jobs`, list or
      board) with the flow requested → scheduled → dispatched → in progress → completed → verified, dispatch of staff
      and resources with clash checks (`/bookings/dispatch`), recurring contracts (`/bookings/contracts`), digital
      forms (`/bookings/forms`) attached to jobs or check-ins, and QR check-in at the job site (job sheet QR)
- [x] Customer Portal (`/business/[slug]/portal`): own jobs and their status, visits, quotes (accept or decline),
      invoices, forms to fill in, request a service
- [x] Finance: quotes (`/finance/quotes`: draft, send, accepted, declined, expired, schedule, convert to invoice),
      invoices with line items, part payments, overdue and void (`/finance/invoices/[id]`), expenses with receipts
      and approval (`/finance/expenses`), pay from approved timesheets with overtime (`/finance/pay`). Quotes,
      invoices and jobs keep an auditable history. Money is integer minor units plus a currency code
- [x] Demo data: Harbor & Pine's clients (Grant Dental has portal access), 6 active services and 1 inactive, Q-1003
      accepted and scheduled into booking + WO-502, jobs WO-501–508 in every status, contract CT-01 (weekly) and CT-02
      (paused), forms "Site safety check" (check-in) and "Customer sign-off" (job), quotes Q-1001–1007 and invoices
      in every status (HP-2404 partly paid, one overdue), 5 expenses, last week's pay run

Batch 3 paths to try: `/business/harbor-pine/clients/…` (open Grant Dental), `/clients/follow-ups` (one overdue),
`/bookings?view=calendar`, `/bookings/jobs?view=board` and `/bookings/dispatch` (Marcus), `/bookings/jobs` → Scan
job QR or type `JOB-504-M9` (Tomás), `/finance/quotes`, `/finance` → HP-2404, `/finance/expenses`, `/finance/pay`
(Priyanka), `/business/harbor-pine/portal` (Olivia: accept Q-1001, fill in the sign-off form, request a service).

### Batch 4: Inventory, Compliance, Analytics, AI, Recognition, Directory

- [x] Harbor & Pine moves to Business Pro (Inventory and AI switched on); Lumen stays on Starter to show the gates
- [x] Inventory and purchasing (`/inventory`, Business Pro): stock per location, reorder alerts, use/receive/correct,
      stock counts, movements (`/inventory/movements`), purchase requests with approval (`/inventory/purchases`:
      pending → approved → ordered → received, or rejected/cancelled; never approve your own), suppliers
      (`/inventory/suppliers`); CSV
- [x] Documents and compliance (`/compliance`): contracts, policies, licences and insurance with versions, access
      levels and expiry; staff certifications with expiry; overview of expired and expiring with reminders
- [x] Reports and analytics (`/reports`): attendance, labour cost from approved hours and rates (with overtime), task
      completion and service profitability; Chart.js + DataTable + CSV each; date range and location filters;
      consolidated reporting across locations on Business Enterprise (PlanGate below it). The old overview charts
      stay under `?tab=overview`
- [x] BusinessConnect AI (`/assistant`, Business Pro): rota suggestions from coverage gaps, conversation and meeting
      summaries, tasks extracted from messages, reminders; AI Elements patterns; every action confirmed by a person
- [x] Recognition and rewards (`/team/recognition`): recognitions against company values with points from a monthly
      allowance, leaderboard, rewards with manager approval, points history
- [x] Public business directory (`/directory`, `/directory/[slug]`, no sign-in): search by name, service and area;
      listing settings in `/settings`
- [x] Demo data: 8 stock items (2 below reorder level), PR-101 pending, 3 suppliers, 7 documents (trade licence
      expires in 10 days), 6 certifications (Rafael's working-at-height expired), a month of report data, 6
      recognitions, 4 rewards, reminders, 8 directory listings; AI suggestions are generated by rules on open

Batch 4 paths to try: `/business/harbor-pine/inventory` (Marcus: low-stock alert, request a purchase; Priyanka:
approve PR-101 in `/inventory/purchases`), `/compliance` (Claire: expired and expiring, Remind), `/reports` (Hassan
or Priyanka: labour and profitability; consolidated needs Enterprise via `/settings/billing`), `/assistant` (Marcus:
rota suggestion, summarise "Downtown team", create the extracted tasks), `/team/recognition` (Sofia), `/directory`
(signed out).

### Batch 5: Connect Marketplace and cross-suite workflows

Shared login doesn't mean shared data: a business sees only what a request or an integration grant allows.

- [x] One Connect Marketplace for all three suites, built on the Batch 4 directory listing and `DirectoryCard`. The
      provider profile is registered once (the directory listing plus categories, visibility, photos and kind) at
      `/business/[slug]/marketplace?tab=profile`; visibility is CampConnect, HomeConnect or both; optional
      verification badge
- [x] Discovery in CampConnect (`/c/[camp]/marketplace`, the old staff listings move to `/marketplace/staff`) and
      HomeConnect (`/homeconnect/[h]/services`): search, category, area and verified filters, provider profile with
      photos and reviews, report a listing
- [x] Request flow (rules in `connect/rules.ts`): request with a consent step → quote → approve (event vendors:
      within the coordinator's delegated limit, no Camp Admin step) → schedule and assign staff → updates (shared or
      internal) → complete → verify → invoice → payment → review; event vendors also close the event budget
- [x] Integration grants on every side (`/c/[camp]/marketplace/grants`, `/homeconnect/[h]/integrations`,
      `/business/[slug]/integrations`): source and destination, approved scopes, who authorised, expiry, status,
      revoke (future exchange stops, history stays), audit history; the M3 shared calendar shows as a grant
- [x] Moderation queue: camp admins (`/c/[camp]/marketplace/moderation`) and platform staff (`/platform/marketplace`):
      approve, hide, dismiss reports, verify
- [x] Transportation: Bus duty → Transport provider (`/c/[camp]/bus/provider`) and the provider's
      `/business/swift-coaches/transport` (stops, pickup times and rider counts only; drivers, vehicles,
      maintenance, invoices)
- [x] Demo data: 4 providers (Harbor & Pine: both suites, verified agency; Saffron Table: CampConnect, reported;
      Swift Coaches: CampConnect, verification requested; Bright Path Tutoring: HomeConnect, waiting for approval at
      Stephanie camp), CR-2101 event vendor request at the quote stage, the North loop linked to Swift Coaches, the
      Asante weekly clean in progress under an active grant, the Varga grant revoked, 9 reviews

Batch 5 paths to try: Samir (`samir.tanaka@alder.example`) → `/c/alder/marketplace?tab=requests` → CR-2101; Hassan
or Claire → `/business/harbor-pine/marketplace` → CR-2101 → Send quote (AED 1,800) → Samir approves; Lucas
(`lucas.fernandes@alder.example`) → `/c/alder/bus/provider`; Yusra (`yusra@swiftcoaches.example`) →
`/business/swift-coaches/transport`; Noor → `/c/alder/marketplace` → Harbor & Pine → Request a quote; Adjoa →
`/homeconnect/asante-family/services?tab=requests` → CR-2095; Petra → `/homeconnect/varga-family/integrations`;
Stephanie admin (`stephanie@admin.com`) → `/c/alder/marketplace/moderation`; platform staff → `/platform/marketplace`.

### Batch 6: Notifications, security and handover (final M4 batch)

- [x] One notification module (`notify`) for CampConnect, HomeConnect and BusinessConnect: inbox with read, mark
      all read, per-category mute and deep links (`/homeconnect/[h]/notifications`,
      `/business/[slug]/notifications`; the camp keeps NTF-01 at `/c/[camp]/notifications`)
- [x] Preferences per category and channel (push, in-app, email), quiet hours, instant or digest delivery and the
      scheduled-delivery list (`…/notifications/settings`; camp: `/c/[camp]/account/notifications`)
- [x] Devices: push on this device (explain first, then the browser asks; blocked, offline, unsupported and
      install-first states), every registered device with revoke
- [x] Install and permission instructions, public: `/help/notifications` (iOS installed app, Android, desktop)
- [x] Admin per app: templates (with lock-screen text) and the delivery log (`/c/[camp]/notifications/admin`,
      `/homeconnect/[h]/notifications/admin`, `/business/[slug]/notifications/admin`). Bus alerts reach only the
      people on that ride
- [x] Two-step verification: set up with an authenticator app (QR code), backup codes, the code step at sign-in
      (`/mfa`); required for owners, admins and finance roles. Security pages: `/c/[camp]/account/security`,
      `/homeconnect/[h]/security`, `/business/[slug]/security`, `/platform/security`
- [x] Signed file links for downloads; uploads show "Scanning for viruses…" before they count as done
- [x] Completion: BusinessConnect Automation screen (`/business/[slug]/automation`); accessibility fixes (D-088)
- [x] Handover: guides, environment variables, dependencies and licences, deployment (below); acceptance demos and
      the known-issue register in testing-and-decisions.md

Batch 6 paths to try: Adjoa → Notifications; Hassan → Notifications → Templates and log, Security, Automation;
Priyanka (`priyanka@harborpine.example`) → the code step at sign-in (`123456`); Stephanie → `/c/alder/notifications/admin`.

## Handover

### User guides (short)

**CampConnect (residents, guardians, volunteers).** Home shows today's notices and your next duty. Events: register
and get your ticket. Bus duty: your children's rides and your volunteer shifts. Marketplace: verified household staff
and businesses; request a quote (you'll be asked to agree to what's shared). Notifications: the bell, plus Account →
Notifications for channels, quiet hours and devices. Account → Password and sessions: two-step verification.

**HomeConnect (household members).** Overview has today's staff, tasks and groceries. Owners and managers run staff,
attendance, payroll and budgets; adults and teens use tasks and meals. Services: book a business and follow its
shared updates. Integrations: everything the household shares, with revoke. Notifications and Security are in the
menu for everyone.

**BusinessConnect (team members).** "My day" shows your jobs, shifts and tasks. Clock in on Schedule → Clock. Ask
for leave and swaps under Schedule. Notifications: your jobs and shifts. Security: two-step verification (required
for owners, admins and finance).

**Customer Portal.** Your quotes, invoices and service requests for one business only.

### Admin guides (short)

**Camp admin.** Setup and Admin: residents, roles, delegations (spending limits), plan and billing. Marketplace →
Moderation approves or hides listings for your camp. Notifications → Templates and log shows what was sent and to whom.
Set up two-step verification within 14 days.

**Household owner.** Family: invite members and set roles. Plan and billing. Integrations: revoke any provider or camp
link. Notifications → Templates and log.

**Business owner or admin.** Settings: modules, locations, roles and plan. Team: invite people with a role and
locations. Marketplace → Profile: where your listing shows (CampConnect, HomeConnect or both) and verification.
Integrations: what camps and households share with you. Automation (Pro): reminders and follow-ups. Notifications →
Templates and log.

**Platform staff.** `/platform`: tenants, plans, invoices, support, marketplace moderation and verification, security.

### Environment variables (frontend inventory)

| Variable | Used in | Required | Default | Notes |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_API_MODE` | `src/lib/api/index.ts` | No | `mock` | `real` switches every domain to the HTTP adapter |
| `NEXT_PUBLIC_API_URL` | `src/lib/api/http/core.ts` | In real mode | none | Backend base URL with the version path |
| `NEXT_PUBLIC_WS_URL` | `src/lib/realtime/RealtimeProvider.tsx` | In real mode | none | WebSocket gateway |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | `PushDeviceCard` | For real push | empty | Without it the device registers by id (demo) |
| `NEXT_PUBLIC_SITE_URL` | `src/app/layout.tsx` | In production | `http://localhost:3000` | Absolute URLs in metadata |
| `NEXT_PUBLIC_APP_ENV` | `.env.example` | No | `development` | Label only; not read by the code yet |
| `NODE_ENV` | Next.js | Set by Next | | Secure cookies in production |
| `PLAYWRIGHT_BASE_URL` | Playwright config | No | | E2E against a deployed site |

All are public (`NEXT_PUBLIC_`), so none may hold a secret. The frontend has no server-side secrets.

### Dependencies and licences

Runtime: `next` 16.4.6, `react` and `react-dom` 19.3, `@base-ui/react`, `@shadcn/react`, `shadcn`,
`class-variance-authority` (Apache-2.0), `cmdk`, `cn`, `tw-animate-css`, `lucide-react` (ISC), `react-hook-form`,
`@hookform/resolvers`, `zod`, `date-fns`, `react-day-picker`, `input-otp`, `frimousse`, `react-colorful`,
`chart.js` 4.6.2, `react-chartjs-2` 6.0.0, `qrcode`. All MIT unless noted.

Development: `typescript` (Apache-2.0), `eslint` and `eslint-config-next`, `prettier`, `tailwindcss` and
`@tailwindcss/turbopack`, `vitest`, `jsdom`, `@testing-library/react`, `@playwright/test` (Apache-2.0),
`@axe-core/playwright` (MPL-2.0, test tooling only, not shipped), `@types/*`. All MIT unless noted.

No copyleft licence ships in the bundle. `npm run check:deps` enforces the allowed package list; `npm run
audit:deps` runs `npm audit` on production dependencies.

### Frontend deployment

1. Node 22.12 or later, npm. `npm ci`.
2. Set the environment variables above (for a demo: `NEXT_PUBLIC_API_MODE=mock`; for staging or production:
   `real`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL`, `NEXT_PUBLIC_SITE_URL`, and `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
   for push).
3. `npm run release:check` (lint, typecheck, dependency and copy checks, tests, strict pending check, audit, build),
   or at least `npm run lint && npm run typecheck && npm run build`.
4. `npm run start` (port 3000) behind HTTPS, or deploy to any Next.js 16 host (Node runtime, not static export: the
   app uses Server Components, Server Actions and the Proxy).
5. Serve over HTTPS only: secure cookies, service worker and push need it. The Proxy sets the security headers.
6. Mock mode keeps data in server memory per instance: run one instance for demos, and expect a reset on restart.
7. After deploying, open `/login` (demo accounts in mock mode) and `/help/notifications`.
