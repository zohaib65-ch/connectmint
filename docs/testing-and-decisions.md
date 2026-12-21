# Testing and decisions

Questions for the client, the 41 acceptance tests mapped to test files, how to run tests, the demo script, decisions, and the assumptions logged while writing the specs.

## Questions for the client

The questions that block building or the audit. Everything else is resolved by the documented assumptions
further down (decision D-029).

| # | Question | What we build until answered |
| --- | --- | --- |
| 1 | **Backend:** who owns the API, and when will they confirm `api-contract.md`? (Q-001) | Mock adapter implementing the contract |
| 2 | **Hosting and sessions:** where is the frontend deployed, on which domains, and will the API issue httpOnly cookie sessions? (Q-002) | Cookie session forwarded from the server |
| 3 | **Staging:** will staging load the seed in api-contract.md § Staging seed, with a test inbox for test 39 and a way to freeze the clock for cutoff tests? (Q-003) | Tests run on mock mode |
| 4 | **Real-time:** which technology does the backend use (WebSocket, SSE, hosted service)? (Q-004) | Native WebSocket client behind a transport interface |
| 5 | **Plans:** are plan names, limits, trials and coupons final, and which plan holds wall, guide, map, maintenance, documents, feedback, rewards and marketplace? (Q-008, Q-010) | Plans and features read from the API; placement per README |
| 6 | **Platform console:** confirm its scope (tenants, plans and entitlements, invoices, support). (Q-009, PLATFORM-1) | Proposed scope, read-mostly, actions audited |
| 7 | **Verified adult and minor:** what defines them, and who verifies? (Q-017) | API flags; the UI never computes age |
| 8 | **Bus cutoff policy:** after the cutoff, is Not riding blocked, or allowed and flagged late? (BUSD-5, test 27) | Blocked by default, `late_notice` as a term setting |
| 9 | **Child data at events:** may authorised event staff see child participants' names at check-in? (EVENTS-15) | Yes, from a separate never-cached endpoint |
| 10 | **Child data offline:** may the volunteer's manifest and the parent dashboard cache child first names? (BUSD-8, BUSD-9) | Yes, assigned runs and own household only |
| 11 | **Urgent notices:** do safety notices bypass mute and quiet hours? (Q-012) | Only camp and bus emergencies |
| 12 | **SSO and MFA:** which providers for Enterprise SSO, and is MFA required for admins or finance? (Q-006) | SSO on Enterprise only, no MFA in M2 |
| 13 | **Article format:** Camp Guide and policy bodies with no rich-text library: is a Markdown subset rendered by the server acceptable? (ADMIN-13) | Markdown subset, server-sanitised HTML |
| 14 | **Languages:** English only and left to right for M2? (Q-007) | English, logical CSS properties |
| 16 | **Children in the directory:** which roles may see children's names and ages in the directory? (DIRECTORY-1, D-045) | Camp admins and the delegated children's/youth coordinator, only for children whose guardian allowed it; the child's own household sees its own children; every other resident, including other parents, sees aggregate counts only |

## Acceptance tests

The 41 acceptance tests from the brief are **not automated yet**. Today each one can be **demonstrated by hand on
mock data** (`NEXT_PUBLIC_API_MODE=mock`): sign in on `/login` with a "Sign in as" account (password
`collabmint-demo`), reset demo data from the account menu first, then follow the steps in
[Demonstrating the tests by hand](#demonstrating-the-tests-by-hand).

- **Planned:** Playwright automation (`tests/e2e/acceptance/at-NN-*.spec.ts`, tagged `@acceptance @at-NN`, at
  390px and 1280px with axe) after real API integration, so the same specs run against staging. The mapping
  table below names the file each test will live in.
- Staging needs a resettable seed with the same camps and actors, a test inbox API for test 39, and a way to
  freeze or advance the server clock (open question Q-003).
- The specs will assert only on what the UI shows and on API responses, never on mock internals, so they carry
  over from mock to staging.

### Seeded actors

| Key | Camp | Roles |
| --- | --- | --- |
| `resident` | alder | RES, GRD (2 children, bus participant) |
| `residentNoBus` | alder | RES, household with no school-age children |
| `residentDeclined` | alder | RES, GRD, declined bus |
| `residentB` | birch | RES |
| `multiRole` | alder | RES + CCH (Social) + FIN |
| `chair` | alder | CCH (Children's committee) |
| `finance` | alder | FIN |
| `admin` | alder | ADM |
| `adminB` | birch | ADM |
| `socialCoord` | alder | COO:social (full control) |
| `childrenCoord` | alder | COO:children (custom) |
| `busCoord` | alder | COO:bus (full control) |
| `volunteerA`, `volunteerB` | alder | BVL |
| `staff` | alder | STF employed by `resident`'s household |
| `crew` | alder | CRW |
| `groupOwner`, `outsider` | alder | RES (verified adult) |

### Mapping

| # | Test | Screens | Planned E2E file | Actors | Key assertions |
| --- | --- | --- | --- | --- | --- |
| 1 | Tenant isolation | all `/c/[camp]`, AUTH-08 | `at-01-tenant-isolation.spec.ts` | resident, residentB | Camp B URLs and record IDs render PermissionDenied; selector lists only own camps; API returns 404 |
| 2 | Branding applies per camp only | ADM-07, AppShell | `at-02-branding-scope.spec.ts` | admin, residentB | Colour change in alder updates `--brand` there; birch computed styles unchanged; contrast ≥ 4.5 |
| 3 | Multi-role users see the right permissions | EXP-01, AppSidebar, FIN-02, COM-03 | `at-03-multi-role.spec.ts` | multiRole, resident | Tools grouped per role; FIN actions present for multiRole, absent for resident |
| 4 | Unauthorised member cannot approve funding | FIN-02, FIN-03 | `at-04-funding-approval.spec.ts` | chair, finance | Approve hidden for chair; direct API call returns 403; self-approval blocked with reason |
| 5 | No conflicting facility bookings | FAC-02, FAC-04 | `at-05-facility-conflicts.spec.ts` | resident, groupOwner | Two parallel bookings of one slot: one succeeds, other gets 409 with explanation and refreshed calendar |
| 6 | Concurrent shift claims cannot exceed staffing | BUS-04 | `at-06-concurrent-claims.spec.ts` | volunteerA, volunteerB | Parallel claims on last slot: exactly one succeeds; loser sees "now full" message |
| 7 | Original duty stays assigned until swap approved | BUS-04, BUS-05, BUS-15 | `at-07-swap-holds.spec.ts` | volunteerA, volunteerB, busCoord | After acceptance but before approval, roster still shows A; after approval shows B; history kept |
| 8 | Household privacy for staff and groceries | HCL-01…10, STF-* | `at-08-household-privacy.spec.ts` | resident, residentNoBus, staff | Other household gets PermissionDenied on HCL routes and 404 from API; staff sees only employer's data |
| 9 | Only conversation members receive messages | MSG-02, GRP-03 | `at-09-message-members.spec.ts` | resident, groupOwner, outsider | Outsider's socket receives no event; thread URL denied |
| 10 | No duplicate reward points | RWD-01 | `at-10-reward-duplicates.spec.ts` | resident | Replaying an earn/redeem with same idempotency key leaves balance unchanged; ledger has one entry |
| 11 | AI cannot retrieve another tenant's documents | AI-02, ADM-17 | `at-11-ai-tenant.spec.ts` | resident, adminB | Question about birch-only document returns "no authoritative answer"; sources list only alder docs |
| 12 | Closeout reconciles commitments and actuals | EVT-05, FIN-11 | `at-12-closeout.spec.ts` | finance, socialCoord | Closeout totals: committed released, actuals posted, available = allocated − committed − actual |
| 13 | Downgrade locks features without data loss | BIL-02, PlanGate | `at-13-downgrade.spec.ts` | admin (birch on Plus) | Impact preview lists locked features; after downgrade PlanGate shows; after re-upgrade records intact |
| 14 | Offline cached screens readable, queued writes reconcile | HOME-01, CAL-01, GDE-01, DIR-01, BUS-01, MSG-02, HCL-06 | `at-14-offline.spec.ts` | resident | `context.setOffline(true)`: cached screens render; message and tick show "Waiting to sync"; online → synced once (idempotent) |
| 15 | Invited resident cannot open another camp | AUTH-04, `/c/[camp]` | `at-15-invite-scope.spec.ts` | new invitee | After accepting alder invite, birch slug and camp ID URLs show PermissionDenied |
| 16 | Verified adult creates a group without approval | GRP-02, GRP-03 | `at-16-group-create.spec.ts` | groupOwner | Group active immediately; no approval item created |
| 17 | Private group unreadable by non-members | GRP-01, GRP-03 | `at-17-private-group.spec.ts` | groupOwner, outsider | Not listed in discovery; URL denied; API 404 |
| 18 | Polls enforce their rules | GRP-03, PollCard, WAL-01 | `at-18-poll-rules.spec.ts` | groupOwner, outsider | Single-choice blocks second option; vote change only when allowed; closed poll rejects vote; anonymous hides voters |
| 19 | Groups cannot access committee budgets | GRP-*, FIN-01 | `at-19-group-budget.spec.ts` | groupOwner | No finance tools in group; finance endpoints 403 for group-only roles |
| 20 | Group polls, RSVPs, tasks, media without committee permissions | GRP-03, GRP-04, GRP-05 | `at-20-group-tools.spec.ts` | groupOwner, outsider (joined) | Each tool works for a member with no committee role |
| 21 | Non-bus and declined households excluded | BUS-* | `at-21-bus-exclusion.spec.ts` | residentNoBus, residentDeclined | No bus nav/Explore items; routes denied; claim API 403; no bus notifications received |
| 22 | Delegated coordinator approves without admin | BUS-15, COO-02 | `at-22-coordinator-approvals.spec.ts` | busCoord | Approves join, leave, swap and schedule change; admin not involved |
| 23 | Enrollment Mon–Fri AM/PM per child; dashboard aggregates | BUS-02, BUS-09 | `at-23-enrollment-aggregates.spec.ts` | resident, busCoord | Enrollment grid saved per child; dashboard counts by bus, grade, day, direction change accordingly |
| 24 | Exemptions, reduced quotas, privileges auditable and enforced | BUS-11, BUS-04 | `at-24-exemptions.spec.ts` | busCoord, volunteerA | Exemption with reason code and expiry recorded in audit; quota on BUS-04 reflects it; expiry restores quota |
| 25 | First-come and assigned windows honour rules | BUS-13, BUS-04 | `at-25-release-windows.spec.ts` | busCoord, volunteerA, residentNoBus | Before opening: claim disabled with time; ineligible blocked; capacity and concurrency enforced; assigned slots not claimable by others |
| 26 | Overlapping shifts, bus conflicts, blocked dates rejected | BUS-04, BUS-14 | `at-26-shift-conflicts.spec.ts` | volunteerA, busCoord | Overlap claim rejected with reason; blackout date has no shifts; roster flags conflicts |
| 27 | Not riding updates manifest, notifies volunteer, keeps history; cutoff policy | BUS-01, BUS-06 | `at-27-not-riding.spec.ts` | resident, volunteerA | Manifest updates in real time; volunteer notified; history entry; after cutoff follows configured policy |
| 28 | Roster change regenerates versioned manifest posted to bus channel | BUS-14, BUS-06, BUS-08 | `at-28-roster-version.spec.ts` | busCoord, resident | Version increments; channel post has timestamp, version, bus, route, summary |
| 29 | Heading home / 5 minutes away reach only relevant participants | BUS-07 | `at-29-live-status.spec.ts` | volunteerA, resident, residentNoBus | Only bus participants notified; entry shows time and actor; duplicate within window warns |
| 30 | Unverified boarding needs authorised action; discrepancies escalate | BUS-06 | `at-30-boarding.spec.ts` | volunteerA, resident, busCoord | Boarded only via volunteer action; mismatch raises alert to coordinator |
| 31 | Full-control Social Coordinator publishes without admin | EVT-02, EVT-05 | `at-31-social-publish.spec.ts` | socialCoord | Publish button available; event published without admin step |
| 32 | Children's Coordinator scope | COM-03, GRP-03, DIR-05 | `at-32-children-scope.spec.ts` | childrenCoord | Manages Children's committee; unrelated private group and household details denied |
| 33 | Bus Duty Coordinator sets terms, assigns shifts, approves swaps, sends notices | BUS-10, BUS-14, BUS-15, BUS-16 | `at-33-bus-coordinator.spec.ts` | busCoord | Each action succeeds without admin |
| 34 | Revocation blocks coordinator writes immediately; audit kept | ADM-15, COO-02 | `at-34-revocation.spec.ts` | admin, socialCoord | Open coordinator session loses write controls via realtime without reload; API 403; audit entries remain |
| 35 | Coordinator cannot exceed spending limit or grant out-of-scope permissions | FIN-04, ADM-14 | `at-35-coordinator-limits.spec.ts` | socialCoord | Over-limit request blocked with remaining limit; out-of-scope keys not offered; API rejects crafted request |
| 36 | Accurate headcount after household change | ADM-01, HOME-01, ADM-04 | `at-36-headcount.spec.ts` | admin, resident | Adding a member updates aggregates on Home and Admin in real time |
| 37 | Guardian-controlled child visibility | ACC-02, DIR-05 | `at-37-child-visibility.spec.ts` | resident, groupOwner | Toggle off → children hidden for others; on → visible to authorised roles only; never in URLs |
| 38 | Residents can open the map, with tenant isolation | MAP-01, HOME-01, GDE-01 | `at-38-map.spec.ts` | resident, residentB | Map opens, zooms, full screen; birch map URL denied |
| 39 | Crew login, assignment, communication, real email | MNT-02…06, MNT-08 | `at-39-maintenance.spec.ts` | resident, crew, admin | Crew sees only assigned requests and no household/finance/bus data; message reaches resident; email arrives in test inbox with working deep link |
| 40 | Social wall posting, comments, polls, moderation | WAL-01…03 | `at-40-wall.spec.ts` | resident, groupOwner, admin | Post without approval; threaded reply; poll; report → moderation queue → removal |
| 41 | Bus-only notifications, concurrent claim prevention, automatic roster updates | BUS-04, BUS-07, BUS-08 | `at-41-bus-combined.spec.ts` | volunteerA, volunteerB, residentNoBus | Combined regression of 6, 28 and 29 in one flow |

### Demonstrating the tests by hand

Account keys are the "Sign in as" entries (see [Seeded actors](#seeded-actors)). Reset demo data before each run.

| # | Account | Steps |
| --- | --- | --- |
| 1, 15 | resident, then residentB | Open a Birch Hollow URL (or a Birch record ID) while signed in to Alder Grove: permission denied; the community selector lists only your camps |
| 2 | admin, then residentB | ADM-07: change the brand colour in Alder Grove; Birch Hollow is unchanged |
| 3 | multiRole, then resident | Compare Explore and FIN-02: finance tools for multiRole only |
| 4 | chair, then finance | FIN-03: no Approve for the chair; the finance officer can't approve their own request |
| 5 | resident | FAC-02: book an already confirmed slot; the conflict is explained and the calendar refreshes |
| 6, 41 | volunteerA, volunteerB | BUS-04: both claim the last slot; one succeeds, the other sees "now full" |
| 7 | volunteerA, volunteerB, busCoord | Request a swap, accept as B; the roster still shows A until busCoord approves on BUS-15 |
| 8 | householdB, staff | Open House 214's HomeConnect pages as householdB: denied; staff sees only the employer's data |
| 9, 17 | outsider | Open a private group or a conversation URL you're not in: denied, not listed |
| 10 | resident | RWD-01: repeat a claim; the balance and ledger don't change |
| 11 | resident | AI-02: ask about a Birch-only document: "no authoritative answer"; sources are Alder only |
| 12 | finance | FIN-11: closeout shows committed released, actuals posted, available = allocated − committed − actual |
| 13 | adminB | BIL-02: downgrade; PlanGate on locked features; upgrade again and the records are intact |
| 14 | resident | Go offline in dev tools: Home, Calendar, Guide render; a message and a checklist tick show "Waiting to sync" and sync on reconnect |
| 16, 18, 20 | groupOwner, outsider | GRP-02: create a group (active at once); polls follow their rules; GRP-04/05 tools work without a committee role |
| 19 | groupOwner | No finance tools in a group; finance pages are denied |
| 21 | residentNoBus, privateTransport | No Bus duty in navigation or Explore; bus URLs denied |
| 22, 33 | busCoord | BUS-10, BUS-14, BUS-15, BUS-16: set the term, assign shifts, approve swaps and joins, send a targeted notice, with no admin step |
| 23 | resident, then busCoord | BUS-02: save the Mon–Fri AM/PM grid per child; BUS-09 totals by bus, grade, day and direction change |
| 24 | busCoord, volunteerA | BUS-11: add an exemption with reason code and expiry; it appears in the audit and BUS-04 quota |
| 25 | busCoord, volunteerA, residentNoBus | BUS-13: claims are disabled before opening; ineligible users are blocked |
| 26 | volunteerA, busCoord | BUS-04: an overlapping claim is rejected with a reason; BUS-14 flags conflicts and blackout dates |
| 27 | resident, volunteerA | BUS-01: mark Not riding; BUS-06 updates, the volunteer is notified, history kept; after the cutoff the term policy applies |
| 28 | busCoord, resident | BUS-14: change the roster; the version increments and BUS-08 gets the post |
| 29 | volunteerA, resident, residentNoBus | BUS-07: post Heading home; only bus families are notified; a repeat warns |
| 30 | volunteerA, busCoord | BUS-06: boarding only through the volunteer's action; a mismatch alerts the coordinator |
| 31 | socialCoord | EVT-02: publish an event with no admin step |
| 32 | childrenCoord | COM-03 works for the Children's committee; an unrelated private group and household are denied |
| 34 | admin, then socialCoord | ADM-15: revoke; the open COO-02 page loses its write controls; audit entries remain |
| 35 | socialCoord | FIN-04: a request over AED 2,000 is blocked; ADM-14 offers no out-of-scope keys |
| 36 | admin | ADM-04: add a household member; headcount updates on ADM-01 and Home |
| 37 | resident, groupOwner | ACC-02: turn child visibility off and on; check DIR-05 as groupOwner |
| 38 | resident, residentB | MAP-01: open, zoom, full screen; the Birch map URL is denied |
| 39 | resident, crew, admin | MNT-02 → MNT-04 assign → MNT-05 crew update and message → MNT-06 delivery log. Real delivery to a test inbox needs the backend |
| 40 | resident, groupOwner, admin | WAL-01: post, reply, poll; report it; WAL-03 removes it |

### Running

See [How to run tests](#how-to-run-tests).

Planned: each spec tagged `@acceptance @at-NN`; once automated, a failing acceptance test blocks the audit tag.

## How to run tests

```bash
npm test                                   # Vitest unit tests
npm run check                              # lint, typecheck, dependency and copy checks, unit tests
npx playwright install chromium            # once, downloads the browser
npx playwright test                        # all E2E at every width, mock-mode dev server started for you
# Planned after real API integration (the acceptance specs don't exist yet):
# npx playwright test --grep @acceptance   # the 41 acceptance tests at 390 and 1280
# PLAYWRIGHT_BASE_URL=https://staging... npx playwright test --grep @acceptance   # against staging, real API
```

- Unit tests live next to the code (`*.test.ts`) and in `tests/unit/`. General E2E in `tests/e2e/`. Acceptance specs
  are planned in `tests/e2e/acceptance/at-NN-*.spec.ts`, tagged `@acceptance @at-NN`; until then the tests are
  demonstrated by hand.
- Every E2E page runs axe; serious or critical violations fail the test.
- Once automated, a failing acceptance test blocks the audit tag.

## Demo script

A 15-minute walkthrough in mock mode that touches every role. Reset demo data from the account menu first (sign in on /login with any "Sign in as" account; password `collabmint-demo`).

1. **Tenant isolation.** Sign in as *Resident, Alder Grove* (guardian). Show the community selector lists only
   Alder Grove. Paste a Birch Hollow URL: permission denied with neutral copy.
2. **Home.** Today strip with a bus ride ("5 minutes away" arriving live), a duty shift and an event. Urgent notice
   first, official announcement styled apart. Headcount aggregates. Open the camp map, zoom, full screen.
3. **Offline.** Turn the network off in dev tools: Home, Calendar and Guide still render; send a message and tick a
   checklist item, both show "Waiting to sync"; reconnect and watch them sync once.
4. **Bus.** Mark a child Not riding before cutoff; switch to *Bus volunteer* and see the manifest update and the
   notification. Try to claim a full shift: blocked with the reason. Start a swap; show the original volunteer
   stays assigned until *Bus coordinator* approves it.
5. **Events and finance.** As *Social coordinator* (full control), build and publish an event without the admin.
   As *Committee chair*, submit a reimbursement; try to approve it yourself: blocked. Approve as *Finance officer*;
   show available = allocated - committed - actual.
6. **Groups and wall.** As a verified adult, create a private group instantly, run a poll; as another resident,
   show the group is not visible. Post on the wall, report it, remove it from the moderation queue as *Camp admin*.
7. **Facilities.** Two residents book the same slot at once: one succeeds, the other gets a conflict and a
   refreshed calendar.
8. **HomeConnect.** As *Household staff*, check in and tick tasks; switch to another household: no access.
9. **Maintenance.** Submit a request with photos; as *Maintenance crew*, update status and message the resident;
   show the crew sees no household, finance or bus data.
10. **Admin.** Change the brand colour (shows the contrast adjustment); switch to Birch Hollow, unchanged. Revoke a
    coordinator and show their open session lose write actions immediately. Preview a downgrade and its impact.

## Decisions

Decisions not covered by the brief, or where the brief could not be followed literally, with the reason.
Newest at the bottom. Format: ID, date, decision, reason, consequence.

| ID | Date | Decision | Reason | Consequence |
| --- | --- | --- | --- | --- |
| D-001 | 2026-11-27 | Use the shadcn preset **`base-rhea`** (Base UI, Rhea style, Lucide). Replace its Inter font with Red Hat Display/Text and its neutral palette with the CollabMint tokens. | Rhea is the brief's style; the preset ships Inter, which the design rules ban. | Fonts and colours live in `globals.css` tokens; `components/ui` stays CLI output. |
| D-002 | 2026-11-27 | **npm** everywhere (`npm`, `npx`); only `package-lock.json` is committed. | Client instruction (replaces the original pnpm requirement). | pnpm files removed. |
| D-003 | 2026-11-27 | Move `app/` to **`src/app/`** and point the `@/*` alias at `src/*`. | The brief's folder structure is under `src/`. | `proxy.ts` lives in `src/`. |
| D-004 | 2026-11-28 | Surveys use the official shadcn **Questionnaire** (`npx shadcn@latest add questionnaire`, Base UI + Rhea). | Available in the registry; an earlier registry search missed it. | No project component. |
| D-005 | 2026-11-28 | Toasts use the official shadcn **Toast** (`npx shadcn@latest add toast`, built on the Base UI toast primitive). | Available in the registry; Sonner was removed by the package policy. | `toast` manager and `<Toaster>` from `@/components/ui/toast`. |
| D-006 | 2026-11-27 | Real-time is a **native `WebSocket`** wrapper in `src/lib/realtime` (reconnect, resume, topics); mock mode drives the same interface with timers. | Package policy, and the backend's real-time technology is unknown (Q-004). | Swap the transport only, if the backend differs. |
| D-007 | 2026-11-27 | Tables use shadcn `Table` + `Pagination`; sorting, filtering and paging are our own code driven by URL search params. | Client removed `@tanstack/react-table`. | `DataTableView` renders server-paged data. |
| D-008 | 2026-11-27 | Camp time zones use native **`Intl.DateTimeFormat`** with the `timeZone` option; no time-zone package. `date-fns` (installed by shadcn for the calendar) only for zone-free date arithmetic. | Client instruction. | Helpers in `src/lib/format/date.ts`. |
| D-009 | 2026-11-28 | `--input` is Rhea's control **fill** (`#DCE5E2`); a separate **`--control-border` `#7A8E89`** draws a 1px boundary on controls via `data-slot` selectors in `globals.css`. | `#DCE5E2` alone is 1.28:1; WCAG 1.4.11 needs 3:1 for control boundaries. Rhea uses `--input` as a background, so the original single token turned fields grey and failed text contrast (found by axe). | No CLI files edited. |
| D-010 | 2026-11-27 | **Mint carries Pine text only.** | Muted on Mint is 3.79:1 and Spruce on Mint 4.49:1, both under 4.5:1. | Documented in design-system.md contrast table. |
| D-011 | 2026-11-27 | **httpOnly session cookie**; the frontend reaches the API from the server (Server Components and Server Actions) forwarding the cookie. No tokens in JavaScript. | Keeps the session out of reach of XSS and avoids CORS. | Requires the API to support cookie sessions (Q-002). |
| D-012 | 2026-11-27 | The original brief and its two updates are not copied into the repo. | Client limited docs to five files; their scope is captured in these five. | — |
| D-013 | 2026-11-27 | AI Elements (Conversation, Prompt Input, Inline Citation, Sources, Confirmation, Suggestion) are **copied as shadcn-style components** built from our installed primitives and fed by our own API. No `ai` SDK. | Client instruction; the registry bundle pulls many packages. | Lives in `src/features/ai/components`. |
| D-014 | 2026-11-27 | **Child names and ages come only from a dedicated children endpoint**, never inside directory or household list responses. | Keeps child data out of offline caches and list payloads, and makes the guardian-visibility filter one server path. | Proposed in api-contract.md; needs backend agreement (Q-001). |
| D-015 | 2026-11-27 | An unknown camp slug and a camp the user is not a member of show the **same PermissionDenied copy**. | Prevents using URLs to discover which camps exist. | Covered by acceptance tests 1 and 15. |
| D-016 | 2026-11-27 | Dev tooling is limited to `vitest`, `@testing-library/react` (its required peer `@testing-library/dom` comes in automatically), `@playwright/test`, `@axe-core/playwright`, `eslint` + `eslint-config-next`, `typescript`, `@types/*`. | Package policy. | Enforced by `npm run check:deps`. |
| D-017 | 2026-11-28 | Vitest runs in **jsdom** (dev dependency approved by the client) for component tests of every screen state. | Client approval 2026-11-28. | Allowlisted as dev-only. |
| D-018 | 2026-11-27 | **Camp brand colours keep their hue**, including purple or indigo, and are only darkened for contrast. CollabMint's own chrome never uses those hues. | The ban on purple/indigo accents is about our design language; a camp's identity is their own (Q-019). | `ensureContrast()` only adjusts lightness. |
| D-019 | 2026-11-27 | **Package policy:** only Next, React, TypeScript, Tailwind, shadcn and what its CLI installs, lucide-react, react-hook-form, zod and @hookform/resolvers; listed dev tools only. Ask the client before adding any package. | Client instruction. | Removed: TanStack Query and Table, `@date-fns/tz`, Sonner, `next-themes`, the TanStack ESLint plugin, `vite-tsconfig-paths`, jsdom, jest-dom, user-event. Never added: Serwist, idb-keyval, pdfjs-dist, qrcode, @zxing/browser, emojibase-data, ai SDK, MSW. |
| D-020 | 2026-11-27 | **Service layer with mock and http adapters**, switched by `NEXT_PUBLIC_API_MODE` (default `mock`). | Backend APIs are not ready; client asked for realistic dummy data behind the same contract. | Final audit build must use `real`. |
| D-021 | 2026-11-27 | Docs consolidated into **five files**. | Client instruction. | Other doc files deleted after merging their content. |
| D-022 | 2026-11-27 | Vitest runs without `@vitejs/plugin-react`; the `@/` alias is configured directly. | The plugin's Babel 8 peer clashes with the `shadcn` package's Babel 7, and the package policy disallows it anyway. | JSX in tests is compiled by Vitest's built-in transform. |
| D-023 | 2026-11-27 | `src/hooks/use-mobile.ts` (shadcn CLI output) rewritten with `useSyncExternalStore`. | The generated version fails the React Compiler lint rule `set-state-in-effect`. | Same API (`useIsMobile()`). |
| D-024 | 2026-11-27 | `@tailwindcss/turbopack` is kept as Tailwind's build plugin. | It came with the scaffold and plays the role of the PostCSS plugin the policy allows. | Swap for `@tailwindcss/postcss` if the client prefers. |
| D-025 | 2026-11-27 | **Camp map and document PDFs** render as images: images directly; PDFs via a backend `previewImageUrl` plus an "Open PDF" action. **QR codes** are images from the backend (`qrImageUrl` / `qrSvg`); scanning uses native `BarcodeDetector` with manual code entry. **Emoji** come from a short constant list. | Client removed pdfjs-dist, qrcode, @zxing/browser and emojibase-data. | Fields added to the API contract. "Open PDF" uses the browser's viewer, see GUIDE-MAP-3. |
| D-026 | 2026-11-27 | **Offline** uses our own service worker (`public/sw.js`) with the Cache API and an IndexedDB outbox; manifest from `src/app/manifest.ts`. | Client removed Serwist and idb-keyval. | Boarding is never queued, so BUS-06 is readable offline only. |
| D-027 | 2026-11-27 | Charts: several specs use `Progress` rows and tables instead of shadcn `Chart`. `Chart` (recharts, installed by shadcn) stays available where a real chart answers a question. | Spec writers read the correction conservatively; both are allowed. | Decide per screen in Phase 3. |

## Logged assumptions

Every item below is resolved by its stated assumption and built that way (D-029). Items also listed in
"Questions for the client" stay open until answered.

Anything missing or unclear in the brief, with the assumption used and the safest behaviour built in the
meantime. Resolved questions move to the "Resolved" section with the answer and the date.

Format: **ID** question — *Assumption:* … — *Built behaviour:* …

### Blocking (needed before Phase 3 screens can be verified against the real API)

- **Q-001** The backend APIs are not ready. Who owns the backend, and when will it review
  [api-contract.md](api-contract.md)? — *Assumption:* the backend implements this contract. — *Built behaviour:*
  mock adapter implementing the contract now; every response validated with zod so differences surface when the
  http adapter is switched on.
- **Q-002** Does the API support cookie sessions on the app's domain (via the same-origin rewrite), and where
  will the frontend be deployed (Vercel, container, other) with which domains for app, API and real-time? —
  *Assumption:* `app.<domain>` hosting Next, API reachable from the Next server, API sets httpOnly `SameSite=Lax`
  cookies. — *Built behaviour:* same-origin rewrite; no tokens in JS.
- **Q-003** Is there a staging environment with a resettable seed (two camps, the actors in
  the acceptance tests above), a test inbox API for test 39, and a way to freeze or advance the
  server clock for cutoff and release-window tests? — *Assumption:* the backend team provides these. —
  *Built behaviour:* Playwright reads seeded credentials from `E2E_*` env vars; tests are skipped with a clear
  reason, never faked, when the env is missing.
- **Q-004** Which real-time technology does the backend use (raw WebSocket, Socket.IO, SSE, a hosted service)? —
  *Assumption:* raw WebSocket with ticket auth and the envelope in README.md. — *Built behaviour:* native
  WebSocket client behind a transport interface (D-006).
- **Q-005** (Answered 2026-11-28: the client will send the repo URL; commits stay local until then, then push `feat/m2-docs-phase-0` and open a PR to `main`; tag only the audit build.) Which "company GitHub" organisation and repository should receive commits and the audit tag? The
  local repository has no remote. — *Assumption:* none yet. — *Built behaviour:* commits stay local until a
  remote is provided; nothing is pushed.

### Product and scope

- **Q-006** Enterprise SSO: which protocol and identity providers (SAML, OIDC, Google, Microsoft)? Is MFA required
  for admins or finance officers? — *Assumption:* OIDC/SAML configured per camp by the backend; no MFA in M2. —
  *Built behaviour:* ADM-20 shows SSO only on Enterprise; login shows "Continue with SSO" only when the camp
  enables it.
- **Q-007** Which languages and scripts must the UI support (right-to-left)? — *Assumption:* English UI, left to
  right; dates and money use the camp locale. — *Built behaviour:* all copy in `copy.ts` files, ready for
  extraction; logical CSS properties used so RTL can follow.
- **Q-008** Plans are "proposed". Are names, prices, trial length, limits (users, storage, camps) and coupon rules
  final? — *Assumption:* the API returns plans and limits; the UI hard-codes none. — *Built behaviour:* BIL-02
  renders whatever plans the API returns.
- **Q-009** Platform console scope is marked "confirm scope". — *Assumption:* tenants, plans and entitlements,
  invoices, support operations (see screens.md (platform)). — *Built behaviour:* PLT screens behind `PLT` role,
  read-mostly, with support actions audited.
- **Q-010** The plan list does not place maintenance, documents, feedback, rewards, marketplace, the social wall
  or the camp guide. — *Assumption:* wall, guide, map, maintenance, documents and feedback in Starter; rewards
  and marketplace in Plus (with HomeConnect). — *Built behaviour:* features driven by the `features[]` list from
  the API, so the platform can correct placement without a frontend change.
- **Q-011** Web Push: which push service and VAPID keys, and is email delivery handled by the backend for all
  notification categories? — *Assumption:* standard Web Push with VAPID; backend sends email. — *Built
  behaviour:* opt-in from ACC-04 only.
- **Q-012** Do urgent notices bypass a user's mute and quiet hours? — *Assumption:* only safety categories (camp
  emergency, bus emergency notice) bypass mute. — *Built behaviour:* those categories are shown as "Always on"
  in preferences with an explanation.
- **Q-017** What defines a "verified adult" and a minor (age threshold, who verifies)? — *Assumption:* the API
  returns `flags.isVerifiedAdult` and `flags.isMinor`; the UI never computes age. — *Built behaviour:* group
  creation and DMs gated on those flags.
- **Q-018** Is product analytics or error monitoring expected (and which vendor)? — *Assumption:* none in M2. —
  *Built behaviour:* errors logged to the console in development only, with request ids shown to users; a
  reporting hook exists for a later vendor, which would be logged in testing-and-decisions.md.
- **Q-019** May a camp choose a purple or indigo brand colour? — *Assumption:* yes; the ban applies to
  CollabMint chrome (D-018). — *Built behaviour:* hue kept, lightness adjusted for contrast.

### Technical

- **Q-020** Resolved 2026-11-28: jsdom approved as a dev dependency (D-017).

- **Q-013** Resolved 2026-11-28: the official shadcn Questionnaire is used (D-004). Original question: shadcn has no Questionnaire component. Is the project component (D-004) acceptable? —
  *Assumption:* yes. — *Built behaviour:* composed only of shadcn primitives.
- **Q-014** Resolved by the client correction: AI Elements are copied components built on our Base UI
  primitives (D-013).
- **Q-015** A Not riding change made offline before cutoff may reach the server after cutoff. Which time counts?
  — *Assumption:* the server decides; client time is advisory. — *Built behaviour:* queued item shows "Waiting to
  sync"; if the server rejects it for cutoff, the parent sees why and what the policy allows next.
- **Q-016** The volunteer's manifest must be readable offline, but boarding is an authorised action and live bus
  alerts must never be queued. May boarding ticks be queued offline? — *Assumption:* no. — *Built behaviour:*
  manifest readable offline; boarding controls disabled offline with "Connect to record boarding".

### By module

Questions logged while writing the screen specs. Each one names the assumption used and the behaviour built.

#### Auth onboarding

- **AUTH-ONBOARDING-1** What password policy applies, and does a reset or change sign out other sessions? — *Assumption:* 12–128 characters, no composition rules, breach-list check; reset and change revoke all other sessions. — *Built behaviour:* the UI enforces length; the server returns `422 weak_password`; other sessions are revoked.
- **AUTH-ONBOARDING-2** How long do sessions last with and without "Keep me signed in"? — *Assumption:* browser-session cookie without it, long-lived session (for example 30 days) with it. — *Built behaviour:* the switch defaults off; lifetime is decided by the server.
- **AUTH-ONBOARDING-3** The cross-cutting auth endpoints need extensions (reset token check, enrollment code check, `account_exists`, `already_member`, house number validation, `pending_verification` status). Will the backend add them? — *Assumption:* yes, as listed in the auth-onboarding API fragment. — *Built behaviour:* the mock implements them; the UI falls back to generic error copy if a code is missing.
- **AUTH-ONBOARDING-4** Does accepting an emailed invitation verify the email, or must the person also enter a code? — *Assumption:* the token proves ownership, so the email is verified. — *Built behaviour:* no AUTH-07 step after an invitation.
- **AUTH-ONBOARDING-5** How should enrollment QR codes carry the code, given codes are reusable and must not be in query strings? — *Assumption:* the backend QR encodes `/join#code=<code>` (fragment, never sent to servers). — *Built behaviour:* AUTH-05 reads the fragment, then clears it from the address bar.
- **AUTH-ONBOARDING-6** Can a member whose enrollment is pending verification open the camp? — *Assumption:* no. — *Built behaviour:* AUTH-08 shows the membership as "Waiting for verification" without `Open`.
- **AUTH-ONBOARDING-7** Should the sign-in page offer SSO for Enterprise camps, and how is the camp discovered before sign-in? — *Assumption:* not in this milestone. — *Built behaviour:* email and password only.
- **AUTH-ONBOARDING-8** Where are the Terms of Service and Privacy Policy, and is acceptance versioned? — *Assumption:* CollabMint-hosted pages; the server records the accepted version. — *Built behaviour:* consent checkbox links to URLs from configuration and is required.
- **AUTH-ONBOARDING-9** Does camp creation take payment, and can Enterprise be self-selected? — *Assumption:* self-serve plans start a trial with no card; payment and coupons are handled in billing; Enterprise is sales-assisted. — *Built behaviour:* SET-01 has no payment step and Enterprise is disabled with a contact link.
- **AUTH-ONBOARDING-10** Can someone who already belongs to a camp create another (multi-camp is Enterprise)? Also, what should a platform admin's creation flow be? — *Assumption:* no, per the routes table; `PLT` names the first admin and continues in the platform console. — *Built behaviour:* SET-01 shows `PermissionDenied` for existing members; `PLT` gets the admin email field.
- **AUTH-ONBOARDING-11** What must be complete before publishing? — *Assumption:* community profile and time zone are required; everything else is recommended. — *Built behaviour:* the UI renders the server's `requirements[]` and disables publish on any unmet required item.
- **AUTH-ONBOARDING-12** Are invitations and enrollment codes created during setup sent before publish? — *Assumption:* held until publish (status `held`), except Camp admin invitations, which send immediately. — *Built behaviour:* held items show "Sends when you publish" / "Active after publish"; admin `Invitation` and `EnrollmentCode` shapes gain `held`.
- **AUTH-ONBOARDING-13** Committees need a resident chair, but no residents exist during setup. How should setup handle committees? — *Assumption:* setup records planned committees (name, type, visibility) that the admin creates after launch. — *Built behaviour:* planned committees are stored in setup state and offered as prefilled `Create committee` links after publish.
- **AUTH-ONBOARDING-14** Can a camp on Starter enter facilities, school or finance data during setup? — *Assumption:* no; those sections show `PlanGate`. — *Built behaviour:* inline `PlanGate` with a link to change plan; data entered on a higher plan is kept after a downgrade.
- **AUTH-ONBOARDING-15** Which onboarding steps are mandatory before a resident can use the camp? — *Assumption:* household confirmation (or a correction request) and privacy are required; interests can be skipped; the checklist never blocks. — *Built behaviour:* the camp layout redirects to the first incomplete required step.
- **AUTH-ONBOARDING-16** Which roles count as "authorised" to see children's names and ages, and at what granularity does the guardian approve? — *Assumption:* the server decides the roles; guardians control name and age separately per child, both off by default. — *Built behaviour:* the UI shows only what child endpoints return.
- **AUTH-ONBOARDING-17** Are welcome checklist items fixed or configurable by admins? — *Assumption:* a fixed system list completed automatically by the server, plus optional manual items. — *Built behaviour:* items render from the API; manual items get `Mark as done`.
- **AUTH-ONBOARDING-18** Should a component kitchen sink be reachable for the auditor? — *Assumption:* no. — *Built behaviour:* removed in Phase 2; review happens on real pages.
- **AUTH-ONBOARDING-19** Which locales are supported at camp creation? — *Assumption:* `en-GB` and `en-US` in this milestone. — *Built behaviour:* the locale Select lists only supported locales.
- **AUTH-ONBOARDING-20** Can setup invitations create households that don't exist yet? — *Assumption:* no; households come from CSV import or ADM-04, as on ADM-03. — *Built behaviour:* SET-04 recommends the import and shows the "House isn't set up yet" error from the shared dialog.
- **AUTH-ONBOARDING-21** What are the verification code length, expiry and resend rules? — *Assumption:* 6 digits, about 10 minutes, 60-second resend cooldown. — *Built behaviour:* the UI enforces the cooldown; the server decides expiry and returns 410.

#### Home

- **HOME-1** What does "RSVP" on a notice mean when the notice isn't an event? — *Assumption:* notices can carry a simple Going / Not going RSVP with an optional deadline; event notices link to event registration. — *Built behaviour:* RSVP on HOME-02 only, never optimistic or queued.
- **HOME-2** What format is a notice body? — *Assumption:* plain text with paragraphs; URLs are auto-linked. — *Built behaviour:* no HTML is rendered.
- **HOME-3** Who sees the live headcount, and how are "active residents", adults and children counted? — *Assumption:* every member who sees Home; counts come from verified, active household records computed by the server. — *Built behaviour:* aggregates only, links per role as in the Home rules.
- **HOME-4** Which item kinds belong in the Today strip? — *Assumption:* the five from the brief (bus rides, duty shifts, events, meetings, maintenance visits); 06:00–22:00 window extended when items fall outside. — *Built behaviour:* the strip renders whatever `me/today` returns.
- **HOME-5** Can urgent notices be dismissed from Home? — *Assumption:* no; they disappear when they expire. — *Built behaviour:* no dismiss control on emergency or urgent notices.
- **HOME-6** Should Explore hide plan-locked tools or show them? — *Assumption:* show them with "Included in [plan]", except bus tools for ineligible households, which are never shown. — *Built behaviour:* locked tools open the route's `PlanGate`.
- **HOME-7** Which bookings and household tasks appear in the calendar? — *Assumption:* the household's own bookings; tasks for household adults only. — *Built behaviour:* the server filters; the UI renders what it receives.
- **HOME-8** Which calendar ranges are cached offline? — *Assumption:* the current and next month after they are opened online. — *Built behaviour:* other ranges show the offline message.
- **HOME-9** Can members customise quick links? — *Assumption:* no, server-defined by role in this milestone. — *Built behaviour:* up to 8 links from `home/summary`.
- **HOME-10** Is the notification centre per camp or across all camps? — *Assumption:* per camp. — *Built behaviour:* NTF-01 shows the current camp only.
- **HOME-11** Can notifications be marked read or muted offline? — *Assumption:* no; these writes are not in the queued list. — *Built behaviour:* disabled offline with a reason.
- **HOME-12** Which sources feed Home notices, and where does each open? — *Assumption:* camp notices from `notices.send` holders, BUS-16 targeted notices, official channel announcements and school notices, filtered by audience. — *Built behaviour:* camp and bus notices open HOME-02; announcements open MSG-02; school notices open SCH-02.
- **HOME-13** How far ahead does "Coming up" look? — *Assumption:* 14 days. — *Built behaviour:* `me/upcoming?days=14`.
- **HOME-14** What can the Home wall composer post? — *Assumption:* text and up to 4 photos; polls, files and shared events use WAL-01. — *Built behaviour:* the Home composer offers text and photos only.

#### Account

- **ACCOUNT-1** Can members change their sign-in email? — *Assumption:* not in this milestone. — *Built behaviour:* email is read-only.
- **ACCOUNT-2** What "who can message me" options exist, and can admins always message members? — *Assumption:* any verified resident, shared groups and committees, or admins and coordinators only; admins and coordinators acting officially can always message. — *Built behaviour:* three radio cards, default shared groups and committees; the server enforces.
- **ACCOUNT-3** Which profile fields can a member choose to show in the directory? — *Assumption:* photo, house number, phone, email, bio, interests, household members' names; name always shown when listed. — *Built behaviour:* one switch per field, all off by default.
- **ACCOUNT-4** Must members be able to delete their account or export their personal data? — *Assumption:* not in this milestone; handled by the camp admin and support. — *Built behaviour:* no self-service deletion.
- **ACCOUNT-5** What happens to a member's records and household when they leave a community? — *Assumption:* records stay with the camp; the last admin can't leave. — *Built behaviour:* typed confirmation; the server returns 409 for blocked cases.
- **ACCOUNT-6** Which household fields can a correction cover, and can it be withdrawn? — *Assumption:* the fields listed in ACC-05, aligned with ADM-06; withdrawable until decided. — *Built behaviour:* one open request per field and member.
- **ACCOUNT-7** Do quiet hours hold back push only, or also email and in-app, and do urgent alerts bypass them? — *Assumption:* push and email are held; in-app still collects; urgent safety bypasses. — *Built behaviour:* copy states that urgent and safety alerts still come through.
- **ACCOUNT-8** How should push work on iPhone, which needs the app installed? — *Assumption:* push is offered only when supported. — *Built behaviour:* explain how to add to the home screen.
- **ACCOUNT-9** Is the profile shared across all camps, or per camp? — *Assumption:* shared (global `/me`). — *Built behaviour:* ACC-01 says so.
- **ACCOUNT-10** Which notification categories apply to each role? — *Assumption:* the server returns only categories relevant to the member. — *Built behaviour:* the matrix renders the returned keys only.
- **ACCOUNT-11** Is two-step verification required for any role? — *Assumption:* not in this milestone. — *Built behaviour:* not offered.

#### Guide map

- **GUIDE-MAP-1** In what format does the API deliver guide article bodies? — *Assumption:* structured blocks (heading, paragraph, list, callout, image, document link) with inline spans, not HTML. — *Built behaviour:* `ArticleBody` renders the blocks with shadcn-based components. Raw HTML is never injected, and links are limited to `https:`, `mailto:`, `tel:` and in-app paths.
- **GUIDE-MAP-2** Can the camp map PDF have more than one page, and does the backend render a preview per page? — *Assumption:* yes, `pageCount` previews served from `/image?page=`. — *Built behaviour:* page 1 shows by default, and `Pagination` ("Page 1 of 3") switches pages, with zoom reset to fit.
- **GUIDE-MAP-3** (Confirmed by the client 2026-11-28: the in-app viewer shows the image preview; "Open PDF" opens the file in a new tab as a fallback.) The brief bans the browser PDF viewer, but the client correction asks for an "Open PDF" action. Is opening the original PDF in a new tab acceptable? — *Assumption:* yes. The client correction overrides the earlier rule, and the in-app view is always the backend preview image. — *Built behaviour:* `Open PDF` opens the authenticated camp-scoped file in a new tab. The app never embeds the PDF (no `iframe`, `embed` or `object`) and has no separate download button.
- **GUIDE-MAP-4** Should residents be able to see earlier map versions? — *Assumption:* no. Version history is an admin feature (ADM-09). — *Built behaviour:* MAP-01 shows only the current published version and its version date.
- **GUIDE-MAP-5** How should guide search behave offline, given that search runs on the server? — *Assumption:* the offline list is whatever was cached while online. — *Built behaviour:* offline, the cached articles are filtered on the device by title, with the note "Searching saved articles only while you're offline." Body text is not searched offline.
- **GUIDE-MAP-6** Is there a text description of the map for screen-reader users? — *Assumption:* ADM-09 can store an optional `description`. — *Built behaviour:* when it is present, it shows as "About this map" under the viewer. Otherwise the image has a generic label with the version date and the keyboard controls.
- **GUIDE-MAP-7** Which permission key lets a user manage the map? — *Assumption:* a new key `map.manage`, held by `ADM` only, matching ADM-09's roles. — *Built behaviour:* `Manage map` on MAP-01 is hidden for everyone else. The server enforces the key on ADM-09 endpoints.
- **GUIDE-MAP-8** Can guide articles target audiences such as staff, crew or guardians only? — *Assumption:* yes. The API filters by audience, and GDE-02 gets 403 for a known article outside the caller's audience. — *Built behaviour:* the UI never filters audience itself. A 403 shows neutral "different group of members" copy, and a 404 shows the tenant copy.

#### Directory

- **DIRECTORY-1** Which roles count as "authorised" to see children's names and ages? (client question 16) — *Assumption (tightened 2026-11-29, D-045):* camp admins and the delegated children's/youth coordinator, combined with each guardian's approval; the child's own household sees its own children; everyone else, including other parents, sees an aggregate count only. — *Built behaviour:* the UI calls the children endpoint only when `viewer.canViewChildren` is true, renders only what it returns, and hides the section on 403 or an empty list.
- **DIRECTORY-2** May everyone see a household's total member count and membership status? — *Assumption:* the total count including children would reveal children, so only the adult count is shown. Membership status shows on the household profile but is filterable and shown in lists only for `members.manage` holders. — *Built behaviour:* adult count only. No total and no child count anywhere outside the authorised Children section.
- **DIRECTORY-3** How do adults who opted out of the directory appear on household pages? — *Assumption:* as "Resident", with no link and no fields. Their profile URL returns 404. — *Built behaviour:* DIR-02 and DIR-05 show "Resident". DIR-01 never lists them.
- **DIRECTORY-4** Do admins and coordinators with `members.manage` see opted-out people or hidden contact fields in the directory? — *Assumption:* they may see contact fields for management, but the directory still honours opt-out. Full records live in ADM-04. — *Built behaviour:* the directory renders exactly what the API returns. Opted-out people are never listed on DIR-01.
- **DIRECTORY-5** What does "Invite" mean in the Directory? — *Assumption:* inviting a person to a group the viewer administers, a committee the viewer manages members of, or a published event the viewer owns, subject to a "Who can invite me" preference (`canInvite`). — *Built behaviour:* `Invite` shows only with at least one target and `canInvite`. The server rejects anything out of scope.
- **DIRECTORY-6** How do introductions work? — *Assumption:* when someone doesn't accept direct messages from the viewer but accepts introductions, the viewer sends a 10–300 character note. The person accepts (a conversation opens) or declines from notifications. One pending request per pair, with a 30-day cooldown after a decline. — *Built behaviour:* DIR-04 offers `Request introduction` only when `canIntroduce` is true and shows pending and cooldown states from the server.
- **DIRECTORY-7** Should the directory have a "Report profile" action? — *Assumption:* yes, as part of the safeguarding report flow, reusing the shared report endpoint. — *Built behaviour:* `Report profile` in DIR-04's More menu, never on the viewer's own profile.
- **DIRECTORY-8** Is a "Who can invite me" privacy preference available in ONB-02 and ACC-02? — *Assumption:* yes. The brief lists "who can message me" but not invitations. — *Built behaviour:* the UI relies on the server's `canInvite` flag. Until the setting exists, the server should apply the "who can message me" value.

#### Wall

- **WALL-1** Who can read and post on the social wall? — *Assumption:* verified adult residents, camp admins and coordinators (the the routes table roles). Minors, household staff and crew have no access. Unverified residents can read but not post. — *Built behaviour:* the API enforces it. The UI hides the composer for unverified residents with a verify prompt and shows permission denied to other roles.
- **WALL-2** Who can post an official announcement on the wall, and how does it relate to Home notices? — *Assumption:* holders of `notices.send` (ADM and COO in scope) can post `kind: "announcement"`. It is a wall post styled as official and is separate from HOME-02 notices. — *Built behaviour:* the Announcement kind is hidden for everyone else. Announcements are never optimistic and never queued offline, because they count as publishing.
- **WALL-3** Is there a limit on pinned posts? — *Assumption:* at most 3 pinned posts at a time. — *Built behaviour:* the server returns 409 `pin_limit`, and the UI asks the moderator to unpin one first.
- **WALL-4** How deep do comment threads go? — *Assumption:* one level of replies. A reply to a reply joins the same thread with an @mention. — *Built behaviour:* `parentId` always points to a top-level comment, and the UI pre-fills the mention.
- **WALL-5** Which reactions are available? — *Assumption:* a fixed set of six (thumbs up, heart, laugh, wow, sad, thanks), kept as a constant, following the second client correction (no emoji library). A user may add several distinct reactions. — *Built behaviour:* the API rejects unknown reaction keys with 422.
- **WALL-6** Should coordinators with `moderation.manage` see safety-concern (safeguarding) reports? — *Assumption:* safety concerns go to camp admins. A coordinator sees one only if the API includes it and can only escalate it. — *Built behaviour:* the UI renders what the API returns. `Escalate to camp admin` is always offered to coordinators on safety items.
- **WALL-7** Which moderation actions are needed beyond keep, remove and escalate (for example warnings, posting restrictions, or automatic hiding after several reports)? — *Assumption:* none in this milestone. The spam throttle is server-side (429). — *Built behaviour:* WAL-03 offers Keep, Remove, Escalate and (ADM) Reopen only, each with a required reason in an immutable history.
- **WALL-8** Can offline-queued wall items include attachments, polls or comments? — *Assumption:* no. The brief queues "posts", and uploads need a connection. — *Built behaviour:* only text posts and questions are queued offline. Everything else is disabled with "You're offline. Connect to …".
- **WALL-9** What does blocking do on the wall? — *Assumption:* the blocker stops seeing the blocked person's posts and comments, and the blocked person can't mention the blocker. The same block applies to messaging. — *Built behaviour:* the API filters responses and mention candidates. Blocks are managed from WAL-01's `Blocked people` dialog.
- **WALL-10** Should the report and block endpoints be shared across wall, groups, messaging, feedback and directory? — *Assumption:* yes. One `POST /reports` with a `targetType`, one `/me/blocks` list, and one moderation queue (WAL-03). — *Built behaviour:* these endpoints are defined in this fragment. Other modules reference them rather than defining their own, and the merge should remove any duplicates.
- **WALL-11** Do residents see vote counts for open polls before voting? — *Assumption:* no. Results show after voting or after the poll closes. — *Built behaviour:* the API omits counts until then.

#### Committees

- **COMMITTEES-1** Does joining a public committee take effect at once, or does it also need the chair's approval? The brief lists both "Join" and "Request membership" without saying which applies when. — *Assumption:* Public committees use Join, which is instant. Private committees use Request membership, which the committee decides on. — *Built behaviour:* Instant join for public Active committees, by verified adults only. Every join is written to the membership audit, so a chair can remove a member, with a reason, if needed.
- **COMMITTEES-2** Should private committees appear in the directory for non-members, and what may they see? — *Assumption:* Private committees are listed, so residents can ask to join, but non-members see only the name, icon, type, description and chair. — *Built behaviour:* The API omits the member count, members, goals, schedule, activity and budget for non-members of private committees. The UI shows "This is a private committee" with Request membership.
- **COMMITTEES-3** Can minors (for example youth in a Youth committee) be committee members? — *Assumption:* No. Only verified adult residents can join, be invited or hold an office in M2. — *Built behaviour:* `member-candidates` and `join` exclude minors (`403 not_verified`). Youth take part through events, which have their own consent flow.
- **COMMITTEES-4** How many chairs, co-chairs and treasurers can a committee have, and can one person hold two offices? — *Assumption:* Exactly one chair, at most one co-chair and at most one treasurer, each a different person. — *Built behaviour:* The API rejects duplicates (`422 officer_duplicate`) and returns `409 role_taken` unless the change explicitly replaces the current holder after a confirmation.
- **COMMITTEES-5** Who can change a committee's chair, and can a chair leave or be removed without a successor? — *Assumption:* Only ADM, or a COO with the committee in scope, can change the chair, through a new key `committee.chair.assign`. A committee always has a chair. — *Built behaviour:* The chair field is read-only for chairs and co-chairs, with a reason shown. Leaving or removing the last chair returns `409 last_chair` with "Assign a new chair before…".
- **COMMITTEES-6** For linked Children's and Youth subcommittees, what does "coordinated approvals" mean in the event approval flow? Which types may link, and how deep? — *Assumption:* Only a Children's or Youth committee can be the parent of another Children's or Youth committee, with one level of nesting. Events of either committee are shared (shown in both histories). In the Committee Review stage, an event from a linked subcommittee also needs approval from the parent committee's chair or co-chair. — *Built behaviour:* The committee screens show the link and the shared events. The events module (EVT-05) must show both committee reviewers in the Committee Review stage. Until the API confirms this, an event is not approved past Committee Review without both decisions, which is the stricter rule.
- **COMMITTEES-7** Can ordinary committee members see the committee's budget figures? — *Assumption:* No. Only the chair, co-chair, treasurer, FIN, ADM and COO with `finance.view` in scope see them. Groups never do (test 19). — *Built behaviour:* The API omits `budget` for other callers, and the UI hides the Budget card and report section.
- **COMMITTEES-8** Is the committee's "fiscal-year budget" field the same as the finance allocation (FIN-06), and who may set it? — *Assumption:* It is the committee's allocation for the current fiscal year. It can be set only by holders of `finance.allocate` (FIN, ADM), and only on Plus. — *Built behaviour:* The field is editable only with `finance.allocate` and the `finance` feature, and read-only with a link to FIN-06 otherwise. On Starter it shows PlanGate, the stored value is untouched, and the API returns `423 plan_locked` if a budget is sent. The key name `finance.allocate` must match the finance module.
- **COMMITTEES-9** Can a project be completed while its tasks are open or the projects it depends on are unfinished? — *Assumption:* No to both. Dependencies cannot form a cycle. — *Built behaviour:* `Mark complete` is disabled with the reason, and the API returns `409 tasks_open` or `409 dependencies_incomplete`. Nothing is closed silently on the user's behalf.
- **COMMITTEES-10** Who approves meeting minutes: the chair alone, or a vote of the members? And how are approved minutes corrected? — *Assumption:* The chair, co-chair, ADM or a COO in scope records the approval (new key `committee.minutes.approve`) after the committee agrees in the meeting. Approved minutes are immutable, and corrections are dated addenda. — *Built behaviour:* Approval is a confirmed, non-optimistic action. Approved text can never be edited. Addenda are listed below it with their author and date.
- **COMMITTEES-11** Should committee meetings support recording or transcription in M2? The brief requires consent for it globally, but the Committees section doesn't ask for it. — *Assumption:* Not in M2 committee screens. The Connect AI Committee Secretary may add it later. — *Built behaviour:* No recording or transcription controls. If they are added, they go behind `ConsentGate` with consent stored server-side.
- **COMMITTEES-12** Should scheduling a meeting at a bookable facility create a facility booking? — *Assumption:* No. The meeting place is free text, and bookings are made in Facilities (FAC-02), which enforces conflicts. — *Built behaviour:* No booking side effects from COM-08. A facility conflict check is not run for meetings.
- **COMMITTEES-13** The brief lists "Volunteers" for committees without detail. How do committee volunteer opportunities relate to event volunteer roles, and where do non-members sign up? — *Assumption:* Committees post their own opportunities, which are never linked to an event. Volunteer roles for an event belong to the events module (`volunteerRoles[]` and its sign-up endpoints), and anyone in the audience signs up on EVT-03. COM-10 lists the committee's event roles read-only, with a link to the event. Hours recorded by `committee.manage` holders on committee opportunities count as verified. — *Built behaviour:* Sign-ups are never optimistic, capacity and time conflicts are enforced by the server, and hours are stored as integer quarter-hours. The COM-10 Volunteers tab totals committee opportunities only. Event attendance is reported by the events module.
- **COMMITTEES-14** There is no committee real-time topic in README.md. Should membership requests, new activity or minutes approval update live? — *Assumption:* Not needed for M2. — *Built behaviour:* Committee screens call `router.refresh()` when a related `user:notifications` event arrives. Access changes arrive on `user:access`. A `committee:{id}` topic can be added later if the backend offers it.
- **COMMITTEES-15** These permission keys are not in the existing list: `committee.manage` (edit settings, schedule meetings, draft minutes, manage volunteers, complete and archive any project, scoped to the committee), `committee.chair.assign` (change the chair) and `committee.minutes.approve` (approve minutes). Chair and co-chair hold `committee.manage`, `members.manage` and `committee.minutes.approve` for their own committee. — *Assumption:* The backend adds these keys with those role defaults. The treasurer holds none of them. — *Built behaviour:* The UI mirrors these keys through `Can`. Missing keys mean controls are hidden, which fails closed.
- **COMMITTEES-16** What committee statuses exist, and can a committee be deleted? — *Assumption:* Active, Paused and Archived. No deletion, so history and audit are kept. Paused committees take no new members, projects, meetings or opportunities. Only ADM can unarchive. — *Built behaviour:* Status changes need a reason, which is audited. Archiving confirms first. Archived workspaces are read-only.
- **COMMITTEES-17** What does the workspace "Message" action open? — *Assumption:* A committee members' conversation that the server creates with the committee and keeps in sync with the membership (`conversationId` on the committee). Non-members don't get it. — *Built behaviour:* `Message` is shown to members only and opens MSG-02. If `conversationId` is missing, the button is disabled with "The committee chat isn't ready yet. Try again later."
- **COMMITTEES-18** Do approved minutes need to appear in the committee's document library? — *Assumption:* Yes, as a read-only "Approved minutes" folder that the server maintains and that links to each meeting. — *Built behaviour:* The folder is shown read-only. If the API doesn't return `minutesFolderId`, the folder is omitted and minutes stay on COM-09 only.
- **COMMITTEES-19** What separates "basic committees" (Starter) from the rest? — *Assumption:* Every committee screen is on Starter. Budget figures need Plus `finance`, and report trends and export need Premium `reports.advanced`. — *Built behaviour:* Inline `PlanGate` on those parts only. A downgrade hides them without deleting data (test 13).
- **COMMITTEES-20** Which committees fall within each coordinator area (for example, does `COO:children` cover Youth committees)? — *Assumption:* `COO:children` covers Children's committees and their linked subcommittees. A "Youth & Children's" delegation covers both types. Custom delegations list committees explicitly. The API resolves scope. — *Built behaviour:* The UI relies on scoped grants from `/me/access`. Outside scope, coordinators get the resident view only (test 32).
- **COMMITTEES-21** Can ordinary members see the membership audit history? Routes show members with read access to "Members and membership audit". — *Assumption:* Members see the member list. Only `members.manage` holders see requests and audit history, because the audit includes removal reasons. — *Built behaviour:* The Requests and History tabs are hidden without `members.manage`, and the API returns 403 for `audit?category=membership`.

#### Events

- **EVENTS-1** Which permission keys control event planning, review and check-in? — *Assumption:* new keys `event.create`, `event.publish`, `event.review.committee`, `event.review.finance`, `event.review.facility` and `event.checkin`, scoped to a committee or the camp. Full-control `COO:social` and `COO:children` delegations include `event.create` and `event.publish` for their area. — *Built behaviour:* the UI checks these keys through `Can`, hides controls for roles that never hold them, and lets the server decide every action.
- **EVENTS-2** When a returned event is resubmitted, do all review stages restart, or only the stage that rejected it? — *Assumption:* every stage restarts from Committee Review, because the owner may have changed any field, including the budget or venue. — *Built behaviour:* resubmission calls `/submit`, the UI renders whatever `stages[]` the server returns, and earlier rounds stay visible as history.
- **EVENTS-3** Which review stages apply when the camp's plan has no `finance` or `facilities` feature, when there's no budget or camp facility, or when the camp itself hosts the event? — *Assumption:* the server marks those stages `skipped` with a `skipReason`. A camp-hosted event created by `ADM` skips Committee Review. — *Built behaviour:* the UI never decides which stages apply. It renders the server's `stages[]`, with "Not needed" and the reason for each skipped stage.
- **EVENTS-4** Can a reviewer approve a stage on an event they submitted themselves (for example a chair who is also the owner)? — *Assumption:* no, mirroring the finance self-approval rule. — *Built behaviour:* the decision control is disabled with a visible reason, and the server returns `403 self_approval_prohibited`.
- **EVENTS-5** Can a full-control coordinator publish directly when the budget is higher than their delegation spending limit? — *Assumption:* no. Direct publish is limited to budgets within the coordinator's remaining spending limit (test 35). — *Built behaviour:* `Publish now` is disabled with a reason above the limit, the coordinator can still submit for review, and the server returns `403 spending_limit_exceeded`.
- **EVENTS-6** Who publishes an event once it's approved? — *Assumption:* the event owner, or anyone holding `event.publish` for the hosting scope. — *Built behaviour:* `Publish event` shows only for those users on an `approved` event. It is never optimistic and never queued.
- **EVENTS-7** Does submitting an event hold the facility, and when does the booking become confirmed? — *Assumption:* submitting places a tentative hold, approval confirms it, and returning or cancelling the event releases it. A confirmed booking conflict blocks submit. — *Built behaviour:* the live conflict check disables Submit and Publish while a conflict exists, and the server re-checks with `409 slot_taken`.
- **EVENTS-8** Who moves an event through Completed, Financial Closeout and Archived, and does this happen automatically? — *Assumption:* the owner, `CCH`, `ADM` or `COO` marks it completed after it ends. `FIN` or `ADM` starts and finishes closeout after reconciling in FIN-11. Events without a budget skip closeout and are archived from Completed. — *Built behaviour:* manual actions gated by status and role. If the server auto-advances an event, the UI shows the new status.
- **EVENTS-9** How is an approved or published event changed (new time, venue, capacity or budget)? — *Assumption:* changes are not supported in this milestone, because the brief defines no re-approval rule for them. — *Built behaviour:* EVT-04 edits only `draft` and `in_revision` events. A published event can only be cancelled and recreated.
- **EVENTS-10** Can events be cancelled, and what happens to registrations, tickets and reserved funds? — *Assumption:* the owner, `CCH`, `ADM` or `COO` in scope can cancel an approved or published event, giving a reason. Registrants are notified, tickets are invalidated, and the reservation and booking are released. — *Built behaviour:* `Cancel event` with ConfirmDialog and a required reason. It is never optimistic.
- **EVENTS-11** What audience options does an event have? — *Assumption:* everyone in the camp, residents only (no staff or crew) or members of the hosting committees. — *Built behaviour:* a RadioCard choice in the builder. The API filters lists and returns 403 on direct access outside the audience.
- **EVENTS-12** Does capacity count people or households, and can a party be split between confirmed and waitlisted? — *Assumption:* capacity counts people, and a party is never split. — *Built behaviour:* when a party doesn't fit, the UI offers the whole party the waitlist, and the server returns `409 capacity_reached` with `placesLeft`.
- **EVENTS-13** When does registration close? — *Assumption:* at the event start by default, or at an optional earlier "Registration closes" time set in the builder. — *Built behaviour:* the server enforces `409 registration_closed`, and the UI disables Register with the closing time as the reason.
- **EVENTS-14** Is the waitlist promoted automatically when a place frees up? — *Assumption:* yes. The server promotes the oldest waitlisted party that fits and notifies them. — *Built behaviour:* there is no manual promote control. The waitlist position and status come from the server.
- **EVENTS-15** api-contract.md names only the children and bus endpoints as returning child data. Can event staff see child participants' names at check-in ("authorised participant info")? — *Assumption:* yes, through a separate participants endpoint filtered by `event.checkin` and guardian-approved visibility. It is `no-store`, never cached by our service worker, and never in list responses. — *Built behaviour:* lists and tickets show counts only. Hidden children show as "Child (name hidden by guardian)".
- **EVENTS-16** Are event tickets paid? — *Assumption:* no. Tickets are free admission passes, because the brief lists no event payment flow. — *Built behaviour:* there is no price or payment UI. The ticket is a QR holding an opaque token.
- **EVENTS-17** How do linked Children's and Youth subcommittees share events and coordinate approvals? — *Assumption:* an event can have co-hosting committees from the host's linked committees, and the chair of each co-host must approve at Committee Review. For an event hosted by a linked subcommittee, both the subcommittee chair and the parent committee chair must approve, matching COMMITTEES-6. — *Built behaviour:* a co-host Combobox limited to linked committees. Committee Review on EVT-05 shows one decision row per required committee (host, co-hosts, parent of a linked subcommittee), as returned in `stages[].decisions`. The stage completes only when every row has approved, and any return sends the event to revision.
- **EVENTS-18** Can drafts be deleted? — *Assumption:* yes, by the owner, `ADM` or `COO` in scope, but only drafts that have never been submitted, so review history is never lost. — *Built behaviour:* `Delete draft` with ConfirmDialog. The server returns `409 event_locked` otherwise.
- **EVENTS-19** Can the owner withdraw an event from review? — *Assumption:* yes, back to draft, and every stage restarts on resubmission. — *Built behaviour:* `Withdraw submission` on EVT-05 for the owner, `CCH` and `ADM`.
- **EVENTS-20** There is no real-time topic for events. Should approval changes, capacity and check-ins push live? — *Assumption:* none for this milestone. — *Built behaviour:* `router.refresh()` on window focus; check-in refreshes every 15 seconds and attendees every 30 seconds while visible. An `event:{id}` topic would replace this polling if the backend adds one.
- **EVENTS-21** Can a check-in be undone? — *Assumption:* yes, by the same staff roles, on the event day only. — *Built behaviour:* `Undo check-in` with ConfirmDialog. The server returns `409 undo_window_closed` after the window.
- **EVENTS-22** Should check-in work offline (for example in a venue with no signal)? — *Assumption:* no. the routes table marks EVT-06 online only, and offline check-in risks double entry. — *Built behaviour:* Scan and Check in are disabled offline with a reason.
- **EVENTS-23** Can staff cancel a household's registration? — *Assumption:* yes, `CCH`, `ADM` and `COO` in scope can, with a reason that is sent to the household. — *Built behaviour:* a row action on EVT-07 with ConfirmDialog and a required reason. The waitlist is promoted server-side.
- **EVENTS-24** Who counts as "event staff" for check-in and attendee lists, and is there a per-event staff assignment? — *Assumption:* anyone holding `event.checkin` for the hosting scope, granted through committee roles or the permission matrix (ADM-12). — *Built behaviour:* there is no per-event staff assignment UI. Access follows the permission key.
- **EVENTS-25** Which currency does an event budget use when the camp has several currencies? — *Assumption:* the camp's default currency. — *Built behaviour:* `MoneyField` is fixed to the camp currency, and money is sent as integer minor units with the currency code.
- **EVENTS-26** Does a finance rejection for an insufficient budget behave like any other rejection? — *Assumption:* yes. Finance returns the event for revision with a comment. The server also blocks approval with `409 insufficient_budget` if funds are no longer available when the reviewer decides. — *Built behaviour:* the Alert shows the server's `detail`, and the reviewer can return the event with a comment.

#### Finance

- **FINANCE-1** Does the self-approval prohibition cover only reimbursements (as the brief words it) or every request type, and does it also stop the same person from paying their own reimbursement, reviewing their own receipt or reversing their own audit entry? — *Assumption:* the policy covers spending requests and reimbursements, and also payment, receipt review and reversal by the same person. — *Built behaviour:* when "Prohibit self-approval" is on, all four actions are disabled with a reason for the submitter or original actor, and the API returns 403 `self_approval_prohibited`.
- **FINANCE-2** Is a coordinator's delegated spending limit per request or cumulative over the delegation period, and does it also cap what they may approve? — *Assumption:* the server tracks `limit`, `used` and `remaining` over a period and the same limit caps approvals. — *Built behaviour:* FIN-04 blocks amounts above `remaining`; FIN-03 disables Approve above the coordinator's approval limit; both show the figures from `GET /finance/me/limits`.
- **FINANCE-3** May a request be approved when it would make the allocation's available balance negative? — *Assumption:* no; overspending needs an explicit allocation change first. — *Built behaviour:* the API returns 409 `insufficient_funds` and FIN-03 disables Approve with the shortfall and "Ask a finance officer to adjust the allocation first."
- **FINANCE-4** Which receipt file types, sizes and counts are allowed? — *Assumption:* PDF, JPEG, PNG and HEIC, up to 10 MB each, up to 10 per request or upload. — *Built behaviour:* client and server both validate these limits; the server's limits win when they differ.
- **FINANCE-5** Must a reimbursement have a receipt before it can be submitted? — *Assumption:* yes, by default, controlled by the "Require receipts for reimbursements" policy in FIN-12 (on by default). — *Built behaviour:* submission without a receipt is blocked in the form and by 422 `receipts_required` while the policy is on.
- **FINANCE-6** Is a duplicate receipt a warning or a block? — *Assumption:* a warning; the uploader may keep it with a written reason. — *Built behaviour:* the receipt is saved with a duplicate flag and reason that every reviewer sees in FIN-03 and FIN-05; it can still be rejected.
- **FINANCE-7** What do "controlled reversals" allow: which entry types, who may reverse, can a reversal be reversed? — *Assumption:* FIN and ADM may reverse allocation adjustments, transfers, payments, refunds and commitment cancellations with a mandatory reason; approval decisions and reversals are not reversible; entries with dependent later entries must be unwound in order. — *Built behaviour:* the API marks each entry `reversible` with a `reversalBlockedReason`, and the UI only offers reversal where allowed.
- **FINANCE-8** At fiscal-year rollover, what happens to open commitments, undecided requests and unspent balances? — *Assumption:* open commitments and undecided requests move to the matching allocation in the new year with their remaining amounts; unspent balance carries over only as chosen per allocation (none, all or custom). — *Built behaviour:* rollover shows everything that will move in a preview, needs a typed confirmation, and writes audit entries; nothing moves without that confirmation.
- **FINANCE-9** Which exchange rate applies to a foreign-currency amount, and how are rate differences handled? — *Assumption:* commitments convert at the rate effective on the approval date, payments and refunds at the rate effective on their own date, and the difference is reported as exchange variance. — *Built behaviour:* the server converts and returns `baseAmount`; a missing rate blocks the action with 409 `rate_missing`; the UI never converts amounts itself.
- **FINANCE-10** Should approvers be able to approve several requests at once? — *Assumption:* no; each decision is made on the request detail so receipts and impact are seen. — *Built behaviour:* FIN-02 has no bulk actions.
- **FINANCE-11** Is there a real-time topic for finance approvals? — *Assumption:* no; README.md lists none. — *Built behaviour:* FIN-02 refetches on focus and every 60 seconds while visible; conflicting decisions surface as 409 `already_decided`.
- **FINANCE-12** When an approval rule changes, do requests already in review follow the old or new route? — *Assumption:* in-flight requests keep the route computed at submission. — *Built behaviour:* the route is stored on the request; rule edits apply to requests submitted afterwards, and FIN-12 says so.
- **FINANCE-13** Who approves a request that matches no approval rule? — *Assumption:* finance officers. — *Built behaviour:* the API falls back to a single finance-officer step and FIN-12 lists these gaps in an `Alert` so they can be closed.
- **FINANCE-14** What counts as a "low" balance on the dashboard? — *Assumption:* available under 10% of allocated. — *Built behaviour:* the API returns `lowBalance` so the threshold can change without a frontend release.
- **FINANCE-15** Does CollabMint hold payee bank details or execute payouts? — *Assumption:* no; finance officers pay outside the platform and record the payment. — *Built behaviour:* no bank fields are collected; "Record payment" captures amount, date, method and reference only.
- **FINANCE-16** Committee chairs may open FIN-07 but not FIN-08 per the routes table. How do they see an expense's payments? — *Assumption:* read-only. — *Built behaviour:* CCH rows in FIN-07 open a read-only dialog with the summary and payments; no money actions are offered.
- **FINANCE-17** Can the base currency change mid-year if the camp currency changes in ADM-21? — *Assumption:* no; the base currency is fixed per fiscal year. — *Built behaviour:* FIN-12 shows the base currency read-only; a camp currency change applies from the next fiscal year created.

#### Messaging

- **MESSAGING-1** What happens to history when someone is removed from or added to a group conversation? — *Assumption:* removed members lose access to the whole conversation; newly added members see only messages sent after they joined. — *Built behaviour:* the API returns 404 to removed members and pages messages from the caller's join time; the UI clears the cached thread on `member.removed`.
- **MESSAGING-2** Is there a size limit for ad-hoc group conversations (as opposed to resident groups)? — *Assumption:* 50 people including the creator; larger audiences should use a resident group or a channel. — *Built behaviour:* the picker stops at 49 recipients and the API returns 409 `capacity_reached`.
- **MESSAGING-3** The brief requires "age-appropriate messaging restrictions" without defining them. What may minors and adults do? — *Assumption:* adults outside a minor's household cannot find, message or add the minor; minors can message only their own household and read channels whose audience includes them; minors cannot join resident groups (GRP routes are for verified adults). — *Built behaviour:* recipient search hides minors from non-household adults, and the API returns 403 `minor_restricted` for any other attempt.
- **MESSAGING-4** Whom may household staff and maintenance crew message? — *Assumption:* staff may message the adults of the households that employ them; crew message residents only through maintenance request threads (MNT-03). — *Built behaviour:* the recipient search returns only those people for these roles; MSG routes stay open to them per the routes table.
- **MESSAGING-5** Who receives safeguarding reports, and do group admins ever see them? — *Assumption:* reports in the "Safety concern involving a child" category go straight to camp safeguarding reviewers (ADM and coordinators with `moderation.manage`) in WAL-03, never to group admins; other reports from groups go to that group's moderators first. — *Built behaviour:* `POST /reports` returns `routedTo`; the child-safety category always routes to `safeguarding`, and the dialog shows emergency guidance.
- **MESSAGING-6** What attachment types and sizes are allowed in messages? — *Assumption:* images, videos, PDF, Word, Excel, PowerPoint and plain text; up to 25 MB each and 10 per message. — *Built behaviour:* client and server both validate; the server's limits win.
- **MESSAGING-7** May push and in-app previews include message text? — *Assumption:* no; previews show the sender and "Sent you a message", because message text could contain child or private details. — *Built behaviour:* push payloads carry only `{ notificationId, deepLink }` (README.md) and the notification text omits the body.
- **MESSAGING-8** Who may create and manage channels? — *Assumption:* camp admins and coordinators holding a `channels.manage` permission, with coordinators limited to audiences in their delegation area. — *Built behaviour:* `New channel` is hidden for everyone else and the API enforces 403 `forbidden` / `out_of_scope`.
- **MESSAGING-9** Is there a dedicated real-time topic for inbox updates? — *Assumption:* no; README.md lists `conversation:{id}` and `user:notifications` only. — *Built behaviour:* the inbox listens to `user:notifications` message events and to `conversation:{id}` for up to 20 visible rows; a `user:inbox` topic would simplify this if the backend can provide it.
- **MESSAGING-10** Is there a time limit on editing or deleting your own messages, and is deleted content retained for safeguarding? — *Assumption:* no time limit; edits show "Edited"; deleted messages leave a tombstone for members, while the server retains the content for reports and legal holds under the camp's retention policy. — *Built behaviour:* edit and delete are always offered on own messages; reported messages stay available to reviewers in WAL-03 even after deletion.
- **MESSAGING-11** Who may post urgent announcements, and do urgent announcements bypass mute? — *Assumption:* channel posters with a `notices.urgent` permission may mark posts urgent; only urgent posts in safety categories bypass mute (open question Q-012). — *Built behaviour:* the "Mark as urgent" switch appears only with `notices.urgent`; mute applies to everything else.
- **MESSAGING-12** What are the options of the "who can message me" privacy setting? — *Assumption:* Everyone in the camp / My household and people I've messaged / My household only. — *Built behaviour:* recipient search filters by the setting server-side and shows unavailable people as disabled with "Not accepting new messages" only when they are otherwise visible in the directory.

#### Groups

- **GROUPS-1** Can minors, household staff or crew join resident groups? — *Assumption:* no; the routes table limits groups to verified adult residents. — *Built behaviour:* group routes deny other roles and the API rejects them.
- **GROUPS-2** How do "private" and "invite-only" differ? — *Assumption:* private groups are discoverable and joined by request; invite-only groups are hidden and joined by link or invite. — *Built behaviour:* invite-only groups return 404 to non-members; private group content returns 403 `not_member`.
- **GROUPS-3** Who may see and share the invite link, and does it bypass join approval? — *Assumption:* any member in public groups, admins and moderators otherwise; a valid link joins directly. — *Built behaviour:* admins can disable, expire or reset the link at any time.
- **GROUPS-4** What can moderators do compared with admins? — *Assumption:* moderators handle join requests, members, message removal, pins and reports; admins also control settings, roles, invites, AI, archive and delete. — *Built behaviour:* GRP-06 shows moderators only their tabs; the API enforces.
- **GROUPS-5** Where do GIFs and stickers come from? — *Assumption:* uploaded GIF files and camp sticker packs from the API; no third-party GIF search (it would add a dependency and external data flow). — *Built behaviour:* no GIF search UI.
- **GROUPS-6** When are poll results visible, and are voters shown? — *Assumption:* after the member votes or once closed; voters shown only for non-anonymous polls. — *Built behaviour:* the API omits counts until visible and never returns anonymous voters.
- **GROUPS-7** Do group events appear in members' unified calendar? — *Assumption:* yes, events the member marked Going. — *Built behaviour:* CAL-01 includes them read-only with a link to GRP-04.
- **GROUPS-8** Do announcements notify members set to Mentions only? — *Assumption:* yes; muted members are not notified. — *Built behaviour:* as assumed.
- **GROUPS-9** What does "consent-aware AI" require? — *Assumption:* admin enables per group, each member consents individually, and only consenting members' messages are processed; outputs are private drafts. — *Built behaviour:* summaries state how many messages were left out; nothing posts without the member's confirmation.
- **GROUPS-10** What happens to content when a group is deleted? — *Assumption:* removed for members; reported material retained for safeguarding under the camp retention policy. — *Built behaviour:* typed confirmation; reports stay in WAL-03.
- **GROUPS-11** Should group moderators see who filed a report? — *Assumption:* no, to protect reporters. — *Built behaviour:* the reports endpoint omits the reporter.
- **GROUPS-12** Limits (pins 10, voice 5 min, video 100 MB, slow mode values, scheduling 30 days, polls 2–10 options and 90-day deadline) are not in the brief. — *Assumption:* the values in groups.md. — *Built behaviour:* the server's limits win when they differ.

#### Facilities

- **FACILITIES-1** The brief lists "booking rules" without defining them. Which rules apply (minimum notice, maximum days ahead, minimum and maximum duration, slot length, buffer, active bookings per household, cancellation cutoff)? — *Assumption:* this rule set, configured per facility on FAC-05. — *Built behaviour:* the server enforces each rule and returns a specific 409/403 code; the UI mirrors the limits in the booking form and disables Book with the `access.blocked` reason when the household limit is reached.
- **FACILITIES-2** For facilities that need approval, does a pending request hold the slot, or can several residents request the same time? — *Assumption:* a pending request holds the slot until decided or expired (approval expiry configurable). — *Built behaviour:* pending slots show "Pending" and are not bookable; approving a request that overlaps a confirmed booking is rejected with `409 slot_taken`, so confirmed bookings can never conflict.
- **FACILITIES-3** Who owns and can cancel a booking, and is there a cancellation cutoff? — *Assumption:* bookings belong to the household; any adult in it can see and cancel them until the facility's cutoff; managers can cancel any booking with a reason. — *Built behaviour:* Cancel is disabled after the cutoff with the reason and "Contact your camp admin"; manager cancellations notify the household.
- **FACILITIES-4** What happens to existing bookings when a manager blocks dates? — *Assumption:* the manager must review the affected bookings, and confirming the block cancels them and notifies the households. — *Built behaviour:* two-step block dialog with a server preview; the server rejects the block with `409 bookings_affected` if the affected set changed since the preview.
- **FACILITIES-5** Do changes to opening hours or booking rules affect bookings already made? — *Assumption:* no; changes apply to new bookings only. — *Built behaviour:* existing bookings are kept and the manager is told how many fall outside the new hours or rules, with a link to review them.
- **FACILITIES-6** Is the facility's maintenance status linked to the Maintenance module (MNT), or set manually? — *Assumption:* set manually on FAC-05 (active, limited, closed for maintenance, inactive), with equipment status per item. — *Built behaviour:* closed facilities are not bookable and show the note and expected reopen date; closing does not cancel bookings automatically (the manager blocks dates to do that).
- **FACILITIES-7** Can residents reserve individual equipment items (for example a projector) as part of a booking? — *Assumption:* no; equipment is information only. — *Built behaviour:* equipment and its status are listed on FAC-01/02; no equipment selection in the booking form.
- **FACILITIES-8** Do any facilities charge a booking fee or deposit? — *Assumption:* no fees in M2. — *Built behaviour:* no payment step; if fees are needed later they use money in minor units and are never optimistic.
- **FACILITIES-9** Can camp managers who are not residents (ADM or COO without a household) book facilities, for example for camp events? — *Assumption:* only residents book on FAC-02; camp event venues go through the event builder's facility review (EVT-02/EVT-05). — *Built behaviour:* Book is hidden for non-residents; managers see the calendar with booker details.
- **FACILITIES-10** Who acts as the "facility approver" mentioned in event approval? — *Assumption:* ADM and COO with `facility.manage`. — *Built behaviour:* FAC-04 Approvals is visible only with `facility.manage`; event facility reviews stay on EVT-05.

#### School

- **SCHOOL-1** Should guardians acknowledge important school notices (read receipts visible to the school), or is read state private? — *Assumption:* read state is private to the user and only drives unread dots; no acknowledgement. — *Built behaviour:* `POST …/read` on open, skipped offline; no acknowledgement button.
- **SCHOOL-2** When a published notice is edited or withdrawn, what do readers see? — *Assumption:* edits show "Updated {date}"; withdrawn notices disappear and return 404. — *Built behaviour:* refetch on focus; a withdrawn notice renders the neutral `PermissionDenied` state.
- **SCHOOL-3** Do activities need sign-up, waitlists or fees from the hub? — *Assumption:* no; activities are information only in M2. — *Built behaviour:* activity details and contact only; no registration control.
- **SCHOOL-4** Are school documents the same records as the Document library (DOC), with its access control, or separate published files? — *Assumption:* separate published files managed in ADM-08 and visible to everyone who can open the hub. — *Built behaviour:* downloads through short-lived signed links; no offline caching of files.
- **SCHOOL-5** How are child-specific audiences defined (grade, class, activity group), and where does a child's grade come from? — *Assumption:* the server resolves audiences from guardian-approved household records; the UI only receives an audience label. — *Built behaviour:* the UI never filters by child; it shows what the API returns and never displays child names.
- **SCHOOL-6** Should residents without children see all general school notices and the calendar? — *Assumption:* yes; general notices (audience "All families" or "All residents") and the calendar are visible to every RES, ADM and COO. — *Built behaviour:* audience filtering is entirely server-side.

#### Documents

- **DOCUMENTS-1** The brief asks for folder- and document-level access control but does not define levels or inheritance. — *Assumption:* three levels (View, Edit, Manage); folders inherit from their parent and documents from their folder unless set to Custom; custom access may widen or narrow. — *Built behaviour:* effective access always comes from the API; narrowing asks for confirmation with the number of people affected; the server keeps at least one manager.
- **DOCUMENTS-2** Who can be granted access: individual people, roles, committees, groups, households, staff or crew? — *Assumption:* everyone in the camp, roles, committees and named people; resident groups cannot be granted (groups have no camp-wide powers); staff and crew only by name. — *Built behaviour:* the principal picker lists only what the server allows for the caller; `403 out_of_scope` otherwise.
- **DOCUMENTS-3** Who can create top-level folders, and can files sit at the library root? — *Assumption:* only `documents.manage` creates top-level folders; the root holds folders only. — *Built behaviour:* `New folder` hidden at root without the permission; no upload control at root.
- **DOCUMENTS-4** What file types, sizes and duplicate rules apply? — *Assumption:* PDF, Office (DOCX, XLSX, PPTX), ODT, ODS, TXT, CSV, JPG, PNG, WebP; 50 MB per file; 10 files per batch; same-hash duplicates warn but do not block. — *Built behaviour:* client checks before upload, the server repeats them and virus-scans; documents stay "Processing" until the scan passes.
- **DOCUMENTS-5** Should documents ever be permanently deleted (for example for legal or privacy reasons)? — *Assumption:* no permanent delete in M2; archive is reversible and archiving a folder archives its contents. — *Built behaviour:* Archive and Restore only; versions are never deleted.
- **DOCUMENTS-6** Can documents be shared outside the camp with public or expiring links? — *Assumption:* no; sharing is internal to camp members. — *Built behaviour:* Share grants access to camp principals and sends an in-app notification; no link generation.
- **DOCUMENTS-7** How are PDF documents previewed without in-app PDF rendering? — *Assumption:* the backend generates a first-page preview image (`previewImageUrl` on the document). — *Built behaviour:* images and PDF preview images shown inline with an `Open PDF` action; other types are download only.
- **DOCUMENTS-8** Should committee documents (COM-12) be a folder inside the main library visible from DOC-01, or a separate space? — *Assumption:* each committee has a root folder in the same library; COM-12 shows it via `scope=committee:{id}`, and members who have access also see it from DOC-01. — *Built behaviour:* one library, one access model.
- **DOCUMENTS-9** Can a document be moved between folders? The brief lists Upload, Version, Share and Archive only. — *Assumption:* moving is not in M2 scope. — *Built behaviour:* no Move action; a manager re-uploads in the target folder and archives the old one.

#### Rewards

- **REWARDS-1** Do points belong to the individual resident or to the household? — *Assumption:* to the individual resident. — *Built behaviour:* balance, history and limits are per person; household totals are not shown.
- **REWARDS-2** Which activities earn points, and who verifies them? — *Assumption:* completed and verified bus duty shifts, event volunteer attendance confirmed by event staff, committee volunteer work confirmed by a chair, and achievements; points per source set on RWD-02. — *Built behaviour:* earn entries are created only by the server when a source is verified; one entry per source; residents cannot self-award.
- **REWARDS-3** How is redemption controlled: are points debited on request or on fulfilment, and do rewards need approval? — *Assumption:* points are debited on request; items may require approval; declined or cancelled redemptions are reversed back to the balance. — *Built behaviour:* redemption is never optimistic, requires an idempotency key and an `expectedCost`, and the balance always comes from the server.
- **REWARDS-4** Who may make manual adjustments and reversals? — *Assumption:* ADM and COO with `rewards.manage`, never on their own balance, always with a reason. — *Built behaviour:* adjustments and reversals are new ledger entries with actor and reason; self-adjustment returns `403 self_adjustment_prohibited`.
- **REWARDS-5** Can a reversal take a balance below zero, and what then? — *Assumption:* yes; the balance may go negative and blocks redemption until it recovers. — *Built behaviour:* negative balance shown with an explanation; redemption returns `409 insufficient_points`.
- **REWARDS-6** Do points expire, and is there a cap? — *Assumption:* no expiry and no cap in M2. — *Built behaviour:* no expiry dates shown.
- **REWARDS-7** What kinds of rewards will camps offer (vouchers, merchandise, booking credit, recognition), and does any have a money value? — *Assumption:* camp-defined catalogue items without a money value. — *Built behaviour:* catalogue shows points cost only; no money fields.
- **REWARDS-8** The routes list has no screen for running rewards, yet controlled redemption and reversal entries need one. — *Assumption:* a management screen RWD-02 for ADM and COO with `rewards.manage`. — *Built behaviour:* RWD-02 added under "Routes to add" in screens.md (rewards).

#### Marketplace

- **MARKETPLACE-1** Who creates marketplace listings: the staff member (from the staff workspace), the employing household, or a camp admin? No route exists for a listing editor. — *Assumption:* listings come from staff profiles and are created and verified in ADM-16. — *Built behaviour:* these screens are read and contact only; no listing editor is built here.
- **MARKETPLACE-2** What does "verified" mean (ID check, references, right to work), does it expire, and who can see the expiry? — *Assumption:* the admin records which checks were done and an expiry date; residents see "Verified" with the date and the checks; only ADM sees the expiry. — *Built behaviour:* listings disappear (404) the moment verification lapses.
- **MARKETPLACE-3** May residents see which household currently employs a staff member? — *Assumption:* no (household privacy, acceptance test 8). — *Built behaviour:* no employer, house number, address or personal contact details in any marketplace response.
- **MARKETPLACE-4** How does "Contact" work: show a phone number, or send an in-app request? — *Assumption:* an in-app request; accepting opens a direct conversation; the requester's name and house number are shared with the staff member. — *Built behaviour:* contact request form with a disclosure line; no personal contact details shown.
- **MARKETPLACE-5** Are there limits on requests (one open request per listing, expiry)? — *Assumption:* one open request per household per listing; requests expire after 14 days without a reply; requests are rate-limited. — *Built behaviour:* Contact disabled with the reason while a request is open; `429` shows the retry time.
- **MARKETPLACE-6** Should the current employer be told or have to agree when their staff member lists services? — *Assumption:* handled at verification in ADM-16, not in these screens. — *Built behaviour:* nothing about employers appears here.
- **MARKETPLACE-7** the routes table gives MKT-01/02 to RES and HHA, and MKT-03 to RES and ADM. Should coordinators (COO) without a household see the marketplace? — *Assumption:* no. — *Built behaviour:* other roles get `PermissionDenied`.

#### Feedback

- **FEEDBACK-1** the routes table lists a survey builder inside FBK-04, but a builder with results needs its own page. — *Assumption:* new route FBK-05 for building and reading one survey. — *Built behaviour:* FBK-05 added under "Routes to add".
- **FEEDBACK-2** How should feedback be moderated: before publishing or after reports? — *Assumption:* camp setting, default "publish straight away, review reports"; reviews happen in WAL-03. — *Built behaviour:* under pre-review only the author sees pending items, labelled "Waiting for review".
- **FEEDBACK-3** The brief asks for "configurable voting rules" without listing them. — *Assumption:* vote type, per person or per household, maximum open votes, vote change, self-vote, statuses that close voting. — *Built behaviour:* rules read from the API and enforced by the server; the UI disables voting with the server's reason.
- **FEEDBACK-4** What happens to votes when duplicate ideas are merged? — *Assumption:* votes move to the target, counted once per voter; the merged idea stays readable and closed. — *Built behaviour:* merge needs a confirmation and a public comment.
- **FEEDBACK-5** Can authors edit or withdraw ideas and comments? — *Assumption:* ideas while Open; own comments any time, deletions leave a placeholder. — *Built behaviour:* Edit and Withdraw hidden once the status changes; `409 not_editable` on races.
- **FEEDBACK-6** Can residents create feedback polls? — *Assumption:* no, only `feedback.manage`. — *Built behaviour:* Create poll only on FBK-04.
- **FEEDBACK-7** Must surveys support anonymity, and how is one response per person kept? — *Assumption:* optional per survey, locked after publishing; the server records only that a person responded. — *Built behaviour:* anonymity notice shown before answering; `409 already_responded` on repeats.
- **FEEDBACK-8** Where are unfinished survey answers saved? — *Assumption:* on the device only (IndexedDB), cleared on submit and sign-out. — *Built behaviour:* nothing is sent before Submit.
- **FEEDBACK-9** Should small-sample results be hidden to protect anonymity? — *Assumption:* anonymous survey results are suppressed below 5 responses. — *Built behaviour:* results tab shows the count and the suppression message.
- **FEEDBACK-10** Who is the audience for polls and surveys? — *Assumption:* all residents, committees, roles or houses, chosen by the manager. — *Built behaviour:* server-side filtering; out-of-audience links render `PermissionDenied`.

#### Bus

- **BUSD-1** What can a household with school-age children see before it enrolls or declines? — *Assumption:* only a "Bus enrollment" entry in Explore and a Home notice, and only while enrollment or late enrollment is open. — *Built behaviour:* only BUS-02 opens for them. Every other BUS route shows PermissionDenied and the API returns 403.
- **BUSD-2** How does a declined or private-transport household reverse its decision when Bus is hidden from it? — *Assumption:* through a "Change bus decision" link in ACC-05 that opens BUS-02 while the window is open. — *Built behaviour:* there is no other entry point. ACC-05 needs the link (a dependency on another module).
- **BUSD-3** Routes.md gives "late enrollment" to BUS-03 (participants only), but a household that isn't enrolled is not a participant. — *Assumption:* BUS-02 handles whole-household late enrollment, and BUS-03 handles adding a child late to an existing enrollment. — *Built behaviour:* both go to the approval queue, and current rides don't change until approval.
- **BUSD-4** Which reasons are offered for Not riding? — *Assumption:* the coordinator configures them in BUS-11, with defaults Sick, Family drop-off or pickup, Appointment, Travel and Other (note required). — *Built behaviour:* the reason is required.
- **BUSD-5** What does "after-cutoff changes follow policy" mean? — *Assumption:* a term setting with `block` (default) or `late_notice` (allowed online, flagged Late, volunteer notified). — *Built behaviour:* `block` by default.
- **BUSD-6** How is a Not riding change made offline treated if it reaches the server after the cutoff? — *Assumption:* the server decides using its own arrival time (architecture Q-015). — *Built behaviour:* the change is queued only before the cutoff on the device clock, and a server rejection marks the item failed with copy telling the guardian to message the coordinator.
- **BUSD-7** Routes.md marks BUS-06 boarding as queueable offline, but README.md never queues boarding. — *Assumption:* boarding must be authorised and live so that discrepancy alerts work. — *Built behaviour:* the manifest is readable offline and boarding actions are disabled. Routes.md should show R.
- **BUSD-8** Can a manifest containing child names be cached offline? — *Assumption:* yes, because the brief lists the volunteer's manifest. — *Built behaviour:* only the assigned volunteer's runs for today and tomorrow are cached, purged after the run date and on sign-out. Emergency contacts are never cached.
- **BUSD-9** Can the parent dashboard cache include the household's own children's first names? — *Assumption:* yes, for the household's own children only. — *Built behaviour:* the cache is per user, other child endpoints stay network-only, and everything is purged on sign-out.
- **BUSD-10** Can exempt households claim shifts voluntarily? — *Assumption:* yes, with credits recorded. — *Built behaviour:* claims are allowed and their quota stays at zero.
- **BUSD-11** What kinds of swap are supported? — *Assumption:* the shift is handed to one named volunteer, optionally in exchange for one of that volunteer's shifts. There are no open swaps posted to everyone. — *Built behaviour:* the replacement accepts, then the coordinator approves, and the original stays assigned until that approval.
- **BUSD-12** When is a release blocked by coverage? — *Assumption:* a release is blocked only inside the replacement deadline and only if the shift would fall below minimum staffing. Earlier releases put the shift back up for claiming as a gap. — *Built behaviour:* when blocked, the volunteer is pointed to "Request a swap".
- **BUSD-13** How is shift credit verified? — *Assumption:* automatically when check-in and completion fall inside the shift window and the manifest is closed; otherwise a coordinator verifies. — *Built behaviour:* credit shows as Pending until the server says otherwise.
- **BUSD-14** Who can post each live status? — *Assumption:* volunteers post Heading home, 5 minutes away, Delay, Departed, Arrived and Emergency notice. Route change and Cancelled are for coordinators only. — *Built behaviour:* buttons a role can't use are hidden, and the server enforces the rule with `type_not_allowed`.
- **BUSD-15** What counts as a duplicate status? — *Assumption:* the same type for the same run within 10 minutes. — *Built behaviour:* a 409 asks for confirmation, and the repost is sent with `confirmDuplicate`.
- **BUSD-16** Whose consent enables the ETA, and where is it switched on? — *Assumption:* a per-route switch in BUS-12 plus the posting volunteer's `bus_eta` consent for each run. Parents see only a time. — *Built behaviour:* with either one missing, no ETA is computed or shown. The location is never displayed.
- **BUSD-17** Who are the "relevant participants" for live status? — *Assumption:* households with a child Expected on that run, plus that run's volunteers and coordinators. Cancelled, Route change and Emergency go to every household on the bus for that direction. — *Built behaviour:* the server filters the audience.
- **BUSD-18** What does a roster-change post contain? — *Assumption:* counts and stop or time changes only, with no child names. — *Built behaviour:* the "Open manifest" link shows only to volunteers and coordinators.
- **BUSD-19** Who can post in the bus channel? — *Assumption:* coordinators and the system only. — *Built behaviour:* the composer is hidden for everyone else.
- **BUSD-20** Are guardians notified of boarding events? — *Assumption:* only of Absent and of discrepancies that involve their own child. — *Built behaviour:* there are no routine boarded notifications.
- **BUSD-21** Which situations raise discrepancy alerts? — *Assumption:* a Not riding child boarded, an unlisted rider, Departed posted with Expected entries left, a manifest closed with Boarded entries left, and a headcount mismatch. — *Built behaviour:* each one escalates to the coordinator as urgent.
- **BUSD-22** Does approving also need a reason, or only denying? — *Assumption:* both, because the brief says "approve or deny with a reason". — *Built behaviour:* a reason code or a note is required either way.
- **BUSD-23** Where are live status templates managed? — *Assumption:* on the BUS-16 Status templates tab. — *Built behaviour:* coordinators and admins edit them there.
- **BUSD-24** Architecture.md lists no topic for duty staffing or coordinator queues. — *Assumption:* add `bus:term:{termId}:duty` and `bus:coordinator`. — *Built behaviour:* until they exist, the page polls every 30s while a claim window is open, and claims stay server-decided either way.
- **BUSD-25** Does an on-time enrollment need approval? — *Assumption:* no. It becomes Enrolled at once, with the bus assignment pending coordinator confirmation. Late enrollment does need approval. — *Built behaviour:* as assumed.
- **BUSD-26** Which child details can volunteers see? — *Assumption:* first name, last initial, grade and stop, agreed through the enrollment terms. — *Built behaviour:* the manifest shows only those.
- **BUSD-27** Can a volunteer correct a manifest status after recording it? — *Assumption:* yes, with a reason, and the history is kept. — *Built behaviour:* only the allowed transitions are offered, and each correction is audit-logged.
- **BUSD-28** When are shift reminders sent? — *Assumption:* 24 hours and 1 hour before, configurable in BUS-11, and muted per user in ACC-04. — *Built behaviour:* as assumed.
- **BUSD-29** When does check-in open? — *Assumption:* 30 minutes before the start, until the end of the shift. — *Built behaviour:* the server enforces it with `outside_check_in_window`.
- **BUSD-30** Does an emergency notice bypass mute? — *Assumption:* yes, as a safety category (architecture Q-012). — *Built behaviour:* it bypasses mute and requires a ConfirmDialog.
- **BUSD-31** What happens to existing claims when rules change mid-term? — *Assumption:* obligations are recalculated and claims are never removed. — *Built behaviour:* a preview is shown before saving.
- **BUSD-32** What does "totals by child" on the dashboard mean? — *Assumption:* counts of children, not named lists. — *Built behaviour:* counts only.
- **BUSD-33** How is "school-age" decided? — *Assumption:* the server uses the term's eligible grades and school records. — *Built behaviour:* the UI never derives it from ages.
- **BUSD-34** Who can see emergency contacts? — *Assumption:* coordinators, and the assigned volunteer of a run through an audited reveal on the manifest. — *Built behaviour:* online only and never cached.

#### Home connect

- **HOME-CONNECT-1** Do all adults in a household have equal HomeConnect rights, or can some only contribute? — *Assumption:* two roles, Manager and Contributor; every verified adult starts as Manager and a household keeps at least one Manager — *Built behaviour:* Manager-only actions (staff, schedules, pay, leave decisions, grocery review, reconciliation, attendance corrections, expenses) are disabled with a reason for Contributors and enforced by the API
- **HOME-CONNECT-2** What exactly may household staff see about the household? — *Assumption:* staff see only records assigned to them, their own schedule, attendance, leave and recognition, the employer's meal plan (read only), the house number and the adults' names; never inventory, expenses, other staff or child details — *Built behaviour:* staff endpoints return only those fields; everything else returns 404
- **HOME-CONNECT-3** Can staff ever see children's names or ages (for example a nanny)? — *Assumption:* no; the brief lists no staff role among those authorised for child data — *Built behaviour:* HomeConnect never shows child data; free-text fields staff can read carry the hint "Staff can see this." so the household decides what to write
- **HOME-CONNECT-4** Should pay be stored in HomeConnect Lite, and who sees it? — *Assumption:* optional pay amount and frequency, visible to household Managers and to the staff member only — *Built behaviour:* pay is optional, hidden from Contributors and never exposed to camp roles
- **HOME-CONNECT-5** Does task completion always need verification? — *Assumption:* verification is a per-task setting, on by default — *Built behaviour:* with verification on, Completed waits for a Manager's Verify; with it off, Completed is final
- **HOME-CONNECT-6** What happens to a task when its assignee is on approved leave? — *Assumption:* each recurring task or checklist chooses Skip or Reassign to a fallback person, applied automatically on approval — *Built behaviour:* the approver sees the affected occurrences before deciding; nothing changes until the leave is approved
- **HOME-CONNECT-7** Should grocery items requested by a household Manager skip review? — *Assumption:* yes, they are approved on creation — *Built behaviour:* Contributor and staff requests always go to review; Manager requests land in "Approved, not on a list"
- **HOME-CONNECT-8** What does "group by budget" mean for groceries? — *Assumption:* an optional free-text budget label per item (for example "Weekly groceries", "Party") plus an optional budget per shopping list — *Built behaviour:* grouping by budget uses the item label; items without one group under "No budget"
- **HOME-CONNECT-9** Should going over a shopping list's budget block purchases? — *Assumption:* no — *Built behaviour:* an attention alert shows the overspend to the shopper and the Manager; purchases and reconciliation still go through
- **HOME-CONNECT-10** When a shopper pays from their own money, does HomeConnect track repayment? — *Assumption:* Lite only records who paid ("Shopper paid (to repay)") — *Built behaviour:* the expense records `paidBy: "shopper"`; no repayment workflow is built and household expenses never reach camp finance
- **HOME-CONNECT-11** Should staff check-in capture location or require being on schedule? — *Assumption:* no location (the brief requires consent for location use and does not ask for it here); unscheduled days need a note — *Built behaviour:* check-in records client and server time only; `Check in anyway` on a day off requires a note
- **HOME-CONNECT-12** When is a staff member flagged as late or "Not checked in"? — *Assumption:* "Not checked in" shows once the scheduled start time has passed with no check-in; no lateness grace period or alerts — *Built behaviour:* status only, no notification to the household
- **HOME-CONNECT-13** Which leave types exist, and are leave balances tracked? — *Assumption:* Annual, Sick, Unpaid, Other; no balances or entitlements in Lite — *Built behaviour:* no balance is shown; staff can cancel only pending requests, and an approved request can only be changed by the household
- **HOME-CONNECT-14** Who can see recognition, and does it feed the Rewards Center or marketplace profile? — *Assumption:* visible only to the household and the staff member; no points and no public display — *Built behaviour:* recognition is stored privately and never appears in Rewards, the marketplace or the directory
- **HOME-CONNECT-15** Who can staff message? — *Assumption:* staff can message the adults of their employer households and household adults can message their staff, through MSG-03 — *Built behaviour:* MSG-03 is opened with the recipient preset; recipient filtering is enforced by the messaging API
- **HOME-CONNECT-16** What happens to a staff member's access when employment ends? — *Assumption:* from the end date they lose access to that household's tasks, lists, meal plan and check-in; their own past attendance, leave and recognition stay readable to them — *Built behaviour:* household records stay intact; staff endpoints return 404 for that household's live records after the end date
- **HOME-CONNECT-17** Which checklist starter templates ship, and who maintains them? — *Assumption:* a small read-only set provided by CollabMint (platform-managed), copied into the household on use — *Built behaviour:* starter templates are read only; households edit their own copies
- **HOME-CONNECT-18** Is there a real-time topic for HomeConnect? — *Assumption:* a new topic `household:{householdId}:home-connect` carrying IDs and status only, authorised for household adults and active staff (filtered per staff member) — *Built behaviour:* until the backend confirms it, screens refetch on focus and reconnect
- **HOME-CONNECT-19** On a downgrade below Plus, can households or staff still read or export HomeConnect records? — *Assumption:* all HomeConnect and staff routes render PlanGate; records are retained for a later upgrade; export goes through the camp admin's data export (ADM-18) — *Built behaviour:* API returns 423 `plan_locked`, nothing is deleted, staff check-in is unavailable while locked
- **HOME-CONNECT-20** How are new staff invited by phone? — *Assumption:* the API sends an SMS with an AUTH-04 invitation link; email invites use the existing invitation flow — *Built behaviour:* at least one of email or phone is required; if SMS delivery is not available the API returns 422 on phone-only invites and the form asks for an email
- **HOME-CONNECT-21** Can household members other than adults (for example teenagers) use HomeConnect? — *Assumption:* no; only verified adults of the household (HHA) — *Built behaviour:* the People list and assignee pickers contain household adults and staff only

#### Maintenance

- **MAINT-1** Can a resident withdraw a request, and until when? The brief's status list has no Cancelled. — *Assumption:* a `Cancelled` status exists and the requester household can cancel only while the request is `Submitted` (not yet assigned). — *Built behaviour:* `Cancel request` shows only on `Submitted`; after assignment the resident must message the team, and the server returns 409 `already_assigned` if a race occurs.
- **MAINT-2** Who moves a request from Completed to Closed, and is there an automatic close? — *Assumption:* the resident ("Confirm it's fixed"), a coordinator, or the server automatically 7 days after `Completed`. — *Built behaviour:* both buttons are offered to the right roles; the UI shows the auto-close date from the server and never closes requests client-side.
- **MAINT-3** How long can a resident reopen a request, and can crew reopen? — *Assumption:* the requester household can reopen within 14 days of completion, coordinators at any time, crew never; a reason is required. — *Built behaviour:* the window comes from `reopenUntil` on the request; outside it the button is disabled with the reason, and the server's 409 `reopen_window_closed` is shown if the clock differs.
- **MAINT-4** What urgency levels exist, how does urgency relate to priority, and what happens with an emergency? — *Assumption:* resident-set urgency Low, Normal, High, Emergency; coordinator-set priority P1–P4 defaulted from urgency; Emergency shows "phone the camp emergency contact now" but still submits. — *Built behaviour:* the emergency `Alert` with the camp's emergency phone always shows for Emergency; the app never implies that an Emergency request alone will get an immediate response.
- **MAINT-5** Is there a response or completion SLA that defines "overdue"? — *Assumption:* no SLA; a request is overdue only when its scheduled visit window has passed without `Completed`. — *Built behaviour:* the server computes `overdue`; the UI only displays it. SLA timers can be added later without UI changes beyond a new filter.
- **MAINT-6** Are common-area requests visible to other residents (to avoid duplicates)? — *Assumption:* no; every request is visible only to the requester's household, assigned crew, coordinators and admins. — *Built behaviour:* no camp-wide request list for residents; duplicates are merged by coordinators (no merge tool in this milestone).
- **MAINT-7** Routes.md lets household staff submit requests on behalf of a household. Can staff follow those requests afterwards? — *Assumption:* no; staff get the reference number only and cannot list or open requests, keeping household records private. — *Built behaviour:* STF see a confirmation panel with the reference; MNT-01 and MNT-03 return `PermissionDenied` for STF.
- **MAINT-8** Should the system detect and block door, gate or alarm codes typed into access notes? — *Assumption:* the field warns against it and the server may reject likely codes with 422 `possible_access_code`. — *Built behaviour:* warning text always shown; the server error maps to the field with copy telling the resident to share access in the thread instead.
- **MAINT-9** The brief allows queued offline messages, but the routes table marks MNT-03 as `R` (read only). Should maintenance thread messages queue offline? — *Assumption:* follow the routes table: no offline queue for maintenance messages. — *Built behaviour:* the composer is disabled offline with an explanation; if the product wants queuing, the routes table changes to `Q (messages)` and the standard outbox is used.
- **MAINT-10** How are routing rules evaluated when several match: first match, or every matching rule? — *Assumption:* ordered, first match wins, with an undeletable default rule (no conditions) at the bottom that must keep at least one verified recipient. — *Built behaviour:* the rule tester shows exactly which rule and recipients would receive an email, so the outcome is never ambiguous.
- **MAINT-11** What may an external routing recipient (no CollabMint account) see from an email link, and how long do links live? — *Assumption:* a read-only summary without resident name, contact details, photos or thread; request links expire after 30 days, verification links after 72 hours; external recipients can acknowledge and reply by email but not change status. — *Built behaviour:* the API returns only that projection for external audiences; account audiences must sign in and see nothing before signing in.
- **MAINT-12** Architecture.md lists no maintenance real-time topics. Should request threads and queues be live? — *Assumption:* add `maintenance:request:{requestId}` (messages, status, assignment) and `maintenance:queue` (server-filtered per viewer: household, assigned crew, or all for coordinators) to the topic list; email delivery and verification statuses are not live. — *Built behaviour:* if the topics are not provided, the screens poll every 30 seconds while visible and refetch on focus; MNT-06 offers a manual `Refresh`.
- **MAINT-13** What navigation does a crew member (CRW) get, given residents' five fixed nav items? — *Assumption:* crew are not residents; their navigation is My jobs (MNT-05), Notifications and My Account, and request conversations stay on MNT-03 rather than in Messages. — *Built behaviour:* `NavModel` for CRW-only users renders those three items; a crew member who is also a resident gets the resident nav plus "My jobs" in Explore.
- **MAINT-14** The brief asks for coordinator "reports" but the routes table has no maintenance reports route. — *Assumption:* a new screen MNT-07 at `/c/[camp]/maintenance/reports` (ADM, COO with `maintenance.manage`, Starter) with counts, weekly volume, and breakdowns by category, location and crew; CSV export carries house numbers but no resident names or contacts. — *Built behaviour:* listed under "Routes to add"; every number links to the filtered console list.
- **MAINT-15** Can inbound email replies be retried or manually attached to a request when rejected? — *Assumption:* no; the inbound replies tab is view-only so coordinators can see why a reply did not reach the thread. — *Built behaviour:* rejected rows show the reason; coordinators can contact the sender through other channels. A manual "attach to request" action can be added if the backend supports it.
- **MAINT-16** Is maintenance a Starter feature? — *Assumption:* yes, per README.md plan table (open question Q-010). — *Built behaviour:* all maintenance routes are Starter; a future plan change shows `PlanGate` without data loss.

#### Ai

- **AI-1** What happens to AI conversation history after a downgrade below Premium? — *Assumption:* History is kept and comes back on re-upgrade; it is not viewable while locked. — *Built behaviour:* Routes show `PlanGate`; the API returns 423; nothing is deleted.
- **AI-2** Which roles may use each of the eight agents? — *Assumption:* The eligibility table in screens.md (ai) business rule 3 (e.g. Finance Assistant for FIN, ADM, CCH of own committee, COO with `finance.view`; Community Insights for ADM and COO with `reports.view`). — *Built behaviour:* The UI shows only agents returned by `GET …/ai/agents`; the server is the enforcer.
- **AI-3** The brief requires human confirmation for five action types. Do other AI actions (saving drafts, marking Not riding, creating tasks) also need confirmation? — *Assumption:* Yes, every action the AI takes on the user's behalf. — *Built behaviour:* All actions use the Confirmation pattern; the five brief categories are labelled.
- **AI-4** How long does a proposed AI action stay valid? — *Assumption:* 15 minutes. — *Built behaviour:* Expired actions return 409 `action_expired`, and the user asks again.
- **AI-5** Can AI answers include children's names or ages for authorised guardians or roles? — *Assumption:* Only when the same user could see them on the normal screens under guardian visibility, and never in titles or previews. — *Built behaviour:* The server filters; the UI never puts conversation content in URLs, push payloads or logs.
- **AI-6** How long are meeting recordings and transcripts kept, and who can read the transcript? — *Assumption:* Audio is deleted after transcription; the transcript is visible only in the requester's conversation until saved as draft minutes. — *Built behaviour:* The consent copy promises use for minutes only; no audio playback is offered.
- **AI-7** What minimum group size should Community Insights use to avoid identifying people? — *Assumption:* Groups under 5 people are suppressed. — *Built behaviour:* The server returns "Fewer than 5" for small groups, and the UI never shows individual records.
- **AI-8** Can camp admins read members' AI conversations (for example for safeguarding)? — *Assumption:* No; conversations are private to their owner. — *Built behaviour:* No admin view of conversations; actions taken through AI appear in the normal audit logs.
- **AI-9** Is there a monthly AI usage allowance per camp, and what happens at the limit? — *Assumption:* Yes, a per-camp monthly allowance that is shown in billing usage. — *Built behaviour:* 429 `ai_quota_reached` disables sending with the reset date; admins get a link to BIL-01.
- **AI-10** Can the Bus Duty Assistant post an emergency notice for COO:bus, or should emergency alerts only be posted from BUS-07? — *Assumption:* It may propose one, behind the Confirmation and a second `ConfirmDialog`. — *Built behaviour:* Emergency alerts need both confirmations, and the server applies the same authorisation as BUS-07.
- **AI-11** Can the Event Planner publish events directly for full-control coordinators? — *Assumption:* No; it saves drafts only, and publishing stays on EVT-04/EVT-05. — *Built behaviour:* No publish action is proposed.

#### Coordinator

- **COORDINATOR-1** Which error should a write under an expired (not revoked) delegation return? — *Assumption:* The existing 403 `delegation_revoked` code is reused, with a `detail` that says it expired. — *Built behaviour:* The client refreshes access and shows the read-only state.
- **COORDINATOR-2** If a delegation covers a module the camp's plan no longer includes (e.g. Bus Duty after a downgrade to Starter), should the delegation stay active? — *Assumption:* It stays active and its locked functions show `PlanGate`. — *Built behaviour:* Tiles for locked modules show an inline plan badge; the API returns 423.
- **COORDINATOR-3** Should a coordinator get advance warning before a delegation expires? — *Assumption:* An "Expiring soon" badge within 14 days, plus a notification from the server. — *Built behaviour:* Badge on COO-01 and COO-02; no renewal request flow in M2.
- **COORDINATOR-4** Can a coordinator give up (resign) a delegation themselves? — *Assumption:* No; only an admin revokes. — *Built behaviour:* No resign action; the empty-state copy points to the camp admin.

#### Admin

- **ADMIN-1** Must a camp always keep at least one active camp admin? — *Assumption:* yes; removing the admin role from, suspending or deactivating the last active admin is blocked. — *Built behaviour:* ADM-02 and ADM-04 show 409 `last_admin` with "This is the camp's only admin. Make someone else an admin first."
- **ADMIN-2** What does suspending a user on ADM-02 mean, and can a camp admin delete an account? — *Assumption:* suspension ends the person's access to this camp only (their CollabMint account and other memberships are untouched); account deletion is not a camp-admin action. — *Built behaviour:* `Suspend access` / `Restore access` only, with a required reason; no delete.
- **ADMIN-3** Do residents who join with an enrollment code need admin verification before getting full access? — *Assumption:* yes by default; an admin can create a code with verification turned off. — *Built behaviour:* "Admin verifies new households" switch defaults on; joiners stay `pending_verification` until verified on ADM-04.
- **ADMIN-4** Is a camp admin an "authorised role" for children's names and ages? — *Assumption:* only where the guardian's visibility setting allows it, decided by the API. — *Built behaviour:* lists never include child data; the household dialog shows whatever `GET …/households/{id}/children` returns, otherwise "Children's details are hidden by the household's guardian settings."
- **ADMIN-5** Can admins create or edit child records (add, edit, CSV import)? — *Assumption:* no; guardians manage child records. — *Built behaviour:* admin forms add adults only; CSV rows for children are rejected with "Children can't be imported. Guardians add children from My household."
- **ADMIN-6** How long does a CSV import preview stay valid, and what are the file limits? — *Assumption:* 24 hours, 5 MB, 5,000 rows, UTF-8 CSV with the template's headers. — *Built behaviour:* expired previews return 409 `preview_expired` and ask for a re-upload; larger files are rejected before upload.
- **ADMIN-7** Which delegation areas must be linked to a committee? — *Assumption:* Social, Children's, Youth and Children's and Welcome Wagon require a linked committee; other areas do not. — *Built behaviour:* the appoint form requires "Linked committee" for those areas, driven by `requiresCommittee` from `GET …/delegation-areas`.
- **ADMIN-8** What period does a coordinator's spending limit cover (per request, per month, per fiscal year, or the life of the delegation)? — *Assumption:* the total of the coordinator's submitted and approved requests over the life of the delegation (the strictest reading). — *Built behaviour:* ADM-15 shows used and remaining; the API rejects requests above the remaining amount with 403 `spending_limit_exceeded`.
- **ADMIN-9** Can an admin widen an existing delegation (add permissions or raise the limit)? — *Assumption:* no; every grant of extra power is a new appointment with its own audit entry. Extending the expiry is allowed with a reason. — *Built behaviour:* ADM-15 offers `Narrow delegation` (remove only) and `Extend expiry`; adding powers means appointing a new delegation.
- **ADMIN-10** the routes table uses permission keys that the brief's coordinator function list does not name (`content.manage`, `facility.manage`, `moderation.manage`, `maintenance.manage`, `feedback.manage`, `committee.create`, `finance.view`). Which areas include them? — *Assumption:* the server's area catalogue defines each area's key set and may include these. — *Built behaviour:* the appoint form only offers the keys `GET …/delegation-areas` returns for the chosen area; nothing is hard-coded in the UI.
- **ADMIN-11** What do "Policies" and Enterprise "custom policies" mean on ADM-11? — *Assumption:* policies are versioned Camp Guide documents with revision dates, grouped into standard categories on every plan; Enterprise adds custom policy categories. — *Built behaviour:* policy documents on all plans; `Add category` / `Rename` behind `PlanGate feature="policies.custom"`.
- **ADMIN-12** May a camp edit its role permission matrix, and on which plans? — *Assumption:* yes on every plan, except platform-locked cells (crew never get household, finance or bus data; groups never get finance, policy or camp-wide powers). — *Built behaviour:* editable matrix with locked cells shown disabled with their reason; every save reviewed in a diff dialog and audited.
- **ADMIN-13** What format is a Camp Guide article body, given that no Markdown or rich-text library is on the allowed list? — *Assumption:* a Markdown subset stored as text; the server renders sanitised HTML for the editor preview and for GDE-02. — *Built behaviour:* `Textarea` with Write and Preview tabs using `POST …/admin/guide/preview`; any client-side renderer would first need a testing-and-decisions.md entry.
- **ADMIN-14** What counts as a "sensitive detail" on the camp map, and does publishing need a second admin? — *Assumption:* security codes, camera positions, residents' names and children's locations; one admin's confirmation is enough. — *Built behaviour:* a required checkbox listing those examples; the publish call sends `confirmNoSensitiveDetails: true` and is audited.
- **ADMIN-15** What may a data export contain? — *Assumption:* camp-level records only: no children's details, no HomeConnect household records (private to each household) and no private conversations. — *Built behaviour:* those are excluded from every export kind, and the page says so.
- **ADMIN-16** Which export kinds, formats and retention period are required? — *Assumption:* full archive, residents and households, directory, committees, events and registrations, finance ledger (Plus), bus enrollments (Plus) and audit log; CSV (zipped) or JSON; kept 7 days. — *Built behaviour:* that list, with download links valid for 10 minutes and every download audited.
- **ADMIN-17** What checks does staff-listing verification need, and who may see the documents? — *Assumption:* identity, work eligibility and one reference; documents are visible to camp admins only through short-lived, audited links. — *Built behaviour:* all three checks are required to verify; documents download through 5-minute links; PDFs are never opened in the browser viewer.
- **ADMIN-18** Which camp security settings are required? The brief says "security settings" without a list and does not mention two-step verification. — *Assumption:* session idle timeout, maximum session length and default invitation and enrollment code expiry, plus SSO on Enterprise. — *Built behaviour:* those settings only; two-step verification is not built until confirmed.
- **ADMIN-19** Can the camp currency change after finance records exist? — *Assumption:* no, because existing amounts would be reinterpreted. — *Built behaviour:* the currency field is disabled with a reason when `currencyLocked`; the API returns 409 `currency_locked`.
- **ADMIN-20** What happens to existing times when the camp time zone changes? — *Assumption:* stored instants keep the same moment; recurring schedules and local-date rules follow the new zone. — *Built behaviour:* a `ConfirmDialog` explains this before saving.
- **ADMIN-21** Can an admin turn off a feature their plan includes? — *Assumption:* yes; turning it off hides it everywhere but keeps its data, as a downgrade does. — *Built behaviour:* feature switches on ADM-21 with a confirmation that says nothing is deleted.
- **ADMIN-22** Which logo file types are allowed? — *Assumption:* PNG, JPG and WebP up to 2 MB and at least 256 px; SVG is excluded because it can carry scripts. — *Built behaviour:* the logo field rejects SVG with "Use a PNG, JPG or WebP image."
- **ADMIN-23** Can moves and deactivations be scheduled for a future date? — *Assumption:* yes, up to 60 days ahead; access and headcount change on the effective date. — *Built behaviour:* effective date field (today to 60 days) on move and deactivate dialogs.
- **ADMIN-24** How is the headcount defined? — *Assumption:* adults are active verified adult residents; children are active child records (counted, never named); active residents are adults plus children; households are active households; staff and crew are excluded. — *Built behaviour:* `HeadcountStats` shows the four server aggregates as returned, with no client arithmetic.
- **ADMIN-25** Who decides correction requests that concern a child when the admin cannot see that child's details? — *Assumption:* only a role the API lets see the child's details. — *Built behaviour:* values are redacted and `Approve change` is disabled with a reason when the API returns no values; `Reject` stays available.
- **ADMIN-26** Can a committee with open finance requests or upcoming events be archived? — *Assumption:* no; they must be closed or moved first. — *Built behaviour:* archive returns 409 `has_open_commitments` with links to the open items.
- **ADMIN-27** May admins upload files as AI knowledge sources, or only link existing published content? — *Assumption:* both; uploads need a title, revision date and audience. — *Built behaviour:* `Add source` offers published content or an upload (text-based PDF, TXT or Markdown, up to 20 MB).
- **ADMIN-28** Which roles may a coordinator with `members.manage` invite? — *Assumption:* resident only, plus roles inside their own area; the server decides. — *Built behaviour:* the role list comes from `GET …/roles?assignable=true`; anything else is rejected with 403 `out_of_scope`.
- **ADMIN-29** The brief does not mention an emergency "sign out all members" action. Is it wanted? — *Assumption:* yes, as a security setting for a compromised camp. — *Built behaviour:* ADM-20 offers it behind a reason and a typed camp-name confirmation; the acting admin stays signed in; audited.
- **ADMIN-30** Does revoking or transferring a delegation also end the assistant delegations made under it? — *Assumption:* revoking ends them; a transfer moves them to the new coordinator's delegation. — *Built behaviour:* revoke cascades and the confirmation copy says so when assistants exist; transfer keeps assistants under the new delegation.
- **ADMIN-31** What are the limits on bulk invitations? — *Assumption:* up to 100 addresses per send, expiry from the security settings default, and server rate limits. — *Built behaviour:* the invite form validates 1–100 addresses; 429 shows the retry time.

#### Billing

- **BILLING-1** What happens when a trial ends without a payment method? — *Assumption:* The camp enters grace (status `grace`) with the banner and export link, then suspension (read-only). — *Built behaviour:* The banner shows from trial end; no data is deleted.
- **BILLING-2** When do downgrades take effect? — *Assumption:* At the end of the current period, and they can be cancelled until then; upgrades are immediate with proration. — *Built behaviour:* The preview states the effective date; `Cancel change` on BIL-01.
- **BILLING-3** What are the per-plan feature limits (residents, storage, AI allowance), and what happens over a limit after a downgrade? — *Assumption:* Limits come from the server; existing records stay and only new ones are blocked with 409 `limit_reached`. — *Built behaviour:* Meters show over-limit state; nothing is removed.
- **BILLING-4** Which payment provider is used, and is payment entered on a hosted page? — *Assumption:* A hosted provider page reached through a short-lived URL; no card fields in our app. — *Built behaviour:* `Update payment` and `Pay now` redirect to the hosted URL and return to BIL-01 or BIL-03.
- **BILLING-5** How long is the grace period, and who is notified? — *Assumption:* Set by the server (`graceEndsAt`); admins get notifications, members see a neutral banner. — *Built behaviour:* The banner shows the server date; members get no payment details.
- **BILLING-6** After a subscription is cancelled or a camp is suspended, how long is data kept for export? — *Assumption:* Data is kept and exportable through ADM-18 while suspended; deletion needs a separate, confirmed process outside M2. — *Built behaviour:* ADM-18 and billing stay reachable for admins; no delete action in the UI.
- **BILLING-7** Can a camp switch from annual to monthly mid-term, and is a refund issued? — *Assumption:* Allowed as a scheduled change at period end, with no refund. — *Built behaviour:* The preview shows the effective date and zero refund lines.
- **BILLING-8** Do coupons stack, and do they apply to every cycle? — *Assumption:* One coupon at a time; the server decides duration. — *Built behaviour:* Applying a new code replaces the old one in the preview.

#### Platform

- **PLATFORM-1** The brief says "Platform console (confirm scope)". Is the proposed scope right: overview, tenants, tenant detail with onboarding and support actions (resend admin invitation, extend trial, change plan, entitlement overrides, suspend/restore, credits), plans and entitlements, subscription invoices, and a support ticket queue? — *Assumption:* Yes, as specified in screens.md (platform). — *Built behaviour:* PLT-01 to PLT-06 as specified; nothing else is built until confirmed.
- **PLATFORM-2** Should platform staff be able to impersonate a camp user or open a camp for support? — *Assumption:* No impersonation in M2. — *Built behaviour:* Platform staff see tenant metadata only, with no access to camp content.
- **PLATFORM-3** Which tenant statistics may platform staff see? — *Assumption:* Residents, households, active users and storage only; no child counts and no member names except camp admins. — *Built behaviour:* The API returns only those aggregates.
- **PLATFORM-4** Do plan price changes affect existing subscriptions immediately? — *Assumption:* No; they apply to new subscriptions and at renewal. — *Built behaviour:* The edit dialog states this, and the server applies it.
- **PLATFORM-5** Which time zone should platform screens use? — *Assumption:* UTC, with the tenant's zone shown on tenant pages. — *Built behaviour:* Dates are labelled with their zone.
- **PLATFORM-6** Does the support queue need real-time updates? — *Assumption:* No; it re-reads on focus. — *Built behaviour:* There is no realtime topic, and stale edits return 412.
- **PLATFORM-7** How do camp admins raise support tickets (in-app form, email or external helpdesk)? — *Assumption:* Out of M2 scope; tickets arrive through the API from an external channel. — *Built behaviour:* PLT-06 lists and works tickets only; no camp-side intake route is added.
- **PLATFORM-8** Can platform staff delete a tenant? — *Assumption:* Not in M2; suspension is the strongest action. — *Built behaviour:* No delete action.

### Resolved

None yet.
| D-028 | 2026-11-28 | Screens not directly traceable to the brief are marked **"Extra: not in scope"** in screens.md and are not built without client approval; their content folds into the parent screen. | Client instruction to keep scope tight. | FAC-05, RWD-02, FBK-05, ADM-22, ADM-23 (MNT-07 is in scope since D-081). |
| D-029 | 2026-11-28 | Only the 15 "Questions for the client" are open; every other logged question is **resolved by its documented assumption** and built that way. New questions are added only when they block work. | Client instruction. | — |
| D-030 | 2026-11-28 | Navigation styled as a button uses our **`ButtonLink`** (Next `Link` + `buttonVariants`). `<Button render={<Link />}>` is banned by lint (`nativeButton`). | Base UI's Button renders the anchor with `role="button"`, so screen readers announce links as buttons (found by a component test). | — |
| D-031 | 2026-11-28 | **Radius tokens:** semantic `rounded-control` 8px, `rounded-card` 12px, `rounded-overlay` 16px for our components; Rhea's scale remapped (`2xl` 8px, `xl` 6px, `3xl`/`4xl` 16px). | Rhea puts controls on `rounded-2xl`; the default scale made buttons 16px, breaking the hierarchy. | No CLI files edited. |
| D-032 | 2026-11-28 | Component tests use Testing Library with plain assertions (no `@testing-library/jest-dom`). | Package policy; jest-dom is not on the list. | Assertions read DOM properties directly. |
| D-033 | 2026-11-28 | "/" is routed by `proxy.ts`: signed out → /login; signed in → /c/[last camp]/home (cookie `cm_last_camp`), else /communities. The `/dev/ui` kitchen sink was removed. | Real pages only; no developer screens in the product. | Replaces the Phase 1 redirect. |
| D-034 | 2026-11-28 | Every nav item is its own route under `app/c/[camp]/(shell)/<section>/` with page, loading and error files, driven by `src/lib/permissions/sections.ts` (role gate → PermissionDenied, plan gate → PlanGate). Unbuilt sections show a "not built yet" empty state listing their screen IDs. | Active state follows the URL; no hash or tab navigation. | |
| D-035 | 2026-11-28 | The mock adapter calls `await connection()` before its random delay. | Next 16 refuses Math.random during prerender. | |
| D-036 | 2026-11-28 | Playwright runs a production build on port 3200 (`E2E_PORT`). | Next allows one dev server per folder, and a stale dev server on 3000 must never be reused. | |
| D-037 | 2026-11-28 | Links to unbuilt auth screens (/forgot-password, /join) use `prefetch={false}`. | Prevents 404 console errors until those screens land. | Remove when built. |
| D-038 | 2026-11-28 | The account menu trigger names itself with sr-only text, not aria-label. | aria-label conflicted with the visible initials (axe label-content-name-mismatch). | |
| D-039 | 2026-11-28 | ReportDialog's child-safety note said "call 999" (UK). | Never hardcode a phone number: `EmergencyContactsNote` shows the camp's contacts from `GET …/guide/emergency-contacts`, or "Contact your local emergency services and the camp's security office." | **Closed** in Phase 3 batch 1. |
| D-040 | 2026-11-28 | **Frontend only.** `src/app/api/**` deleted. Mock mode runs in-process: real-time polls via a Server Action (`pollRealtimeAction`), mock uploads hand bytes to the adapter via `mockUploadAction`. Real mode calls `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL` only. | The backend is a separate team's repository; their API spec wins over api-contract.md. | Replaces `API_BASE_URL` and `NEXT_PUBLIC_REALTIME_URL`. |
| D-041 | 2026-11-28 | Service layer split by domain: `src/lib/api/domains/<domain>/{contract,types,mock,http}.ts`, composed into `CollabMintApi`. Each domain mock keeps its state in `defineDomainStore`, which "Reset demo data" rebuilds. | Lets screens be built in parallel without editing one shared file. | |
| D-042 | 2026-11-28 | `npm run release:check` = check, `check:pending --strict` (fails while any route shows "isn't available yet"), `npm audit --omit=dev`, build. | The audit build must not ship unfinished sections. | |
| D-043 | 2026-11-28 | The camp shell (`(shell)/layout.tsx`) renders no denial; when the camp doesn't resolve, each page renders `TenantDenied` itself (same neutral message for another camp or an unknown one). Setup and welcome pages sit outside the shell with wizard chrome. | The page segment must always render (Next 16 instant-navigation validation), and the denial appeared twice. | Moved CampShell from `c/[camp]/layout.tsx`. |
| D-044 | 2026-11-28 | shadcn `ItemGroup` no longer sets `role="list"`; `Tabs` inactive triggers use `text-muted-foreground`; `RadioCardField` names each radio with `aria-labelledby`. | axe: list children weren't list items; inactive tab text was 3.8:1; Base UI moves `id` to its hidden input, so `<label for>` didn't name the radio. | Edits to generated `src/components/ui` files. |
| D-045 | 2026-11-29 | **Child visibility (tightened, client question 16):** names and ages appear only on DIR-05, from the never-cached children endpoint, for camp admins and the delegated children's/youth coordinator, and only for children whose guardian allowed it. The child's own household sees its own children. Every other resident, including other parents, sees an aggregate count only (`HouseholdProfile.childCount`, "2 children"). Children load through a Server Action so they never enter the service-worker page cache. | User decision after batch 1; the most restrictive reading of DIRECTORY-1. | Replaces the batch 1 rule that let any guardian see approved children. |
| D-046 | 2026-11-28 | Home stays at `/c/[camp]/home` (spec says `/c/[camp]`), greeting stays "Hello, [name]", calendar item details open through `?item=`. | User's routing choice; the smoke test asserts the greeting. | |
| D-047 | 2026-11-28 | Batch 1 temporary overlaps: setup methods are prefixed `setup…` until the admin, facilities, school and finance domains land; My Account and onboarding each have their own privacy, interests and correction forms (to merge); onboarding's first-sign-in redirect (rule 19) is not wired into the shell yet. | Built in parallel without shared-file edits. | Clean up in a later batch. |
| D-048 | 2026-11-28 | E2E tests use `.filter({ visible: true })` for text that also appears on the previous page. | Next 16 keeps the previous route mounted but hidden after client navigation. | |
| D-049 | 2026-11-28 | Mock gaps logged for later: `Membership.status` lacks `pending_verification` (AUTH-08 merges `pendingMemberships()`); avatars from mock uploads show initials; no platform (PLT) user; no QR images in `public/mock/qr`; DIR-04 "Report profile" waits for the wall module; real-mode idempotency keys are generated per request. | Out of batch 1 scope or owned by later modules. | |

| D-050 | 2026-12-04 | **One set of profile forms.** Privacy, child visibility, interests and the correction request live once in `src/features/profile-forms/` and are used by My Account (ACC-02, ACC-04, ACC-05) and onboarding (ONB-01..03). Each screen passes its own Server Action, footer, success handler and copy. Where the two versions differed, My Account's behaviour won: a 412 refetches, offline disables the whole form, and `unknown_interest` drops removed ids. | Client asked for one shared component per form. | ONB-01's dialog is now "Request a correction" with the ACC-05 fields. ONB-02 is fully disabled when offline. The onboarding correction endpoint has no idempotency header, so its action ignores the key. |
| D-051 | 2026-12-04 | **First sign-in goes to the welcome steps.** The camp shell sends a resident with unfinished onboarding to `/welcome/<first unfinished step>` until they finish. Mock account `firstSignIn` (Yusuf Rahman, hh_310) shows it. | Client fix 2 (rule 19). | Acceptance test "first sign-in sends a new resident into the welcome steps". |
| D-052 | 2026-12-04 | **Pending membership status.** `Membership.membershipStatus` is `active` or `pending_verification`. Pending camps show "Waiting for verification" with no Open button in Communities, don't count for routing or the member switcher, and the camp itself answers 404 until verified. Closes the D-049 gap. | Client fix 4. | Mock: Grace's Alder membership is pending; redeeming an enrollment code adds a pending membership. |
| D-053 | 2026-12-04 | **Mock uploads return the image.** In mock mode `mockUploadAction` stores the file as a base64 data URL, and `completeUpload` returns it as `url`, so photos, logos and maps show the real image. The Server Action body limit is 16 MB in mock mode and 1 MB in real mode (`experimental.serverActions.bodySizeLimit`). Real mode uploads straight to the backend's presigned URL. | Client fix 4: photos showed initials. | `avatar-url.ts` accepts `data:image/`. |
| D-054 | 2026-12-04 | **Home welcome card.** "Get started" with a progress bar, Continue to `/welcome/checklist` and "Hide checklist". It is shown until the checklist is finished or hidden. | Batch 2 asked to finish the Home welcome card. | Hidden checklists stay reachable from My Account. |
| D-055 | 2026-12-04 | `npx playwright test` builds and starts its own server (`webServer`: `next build && next start` on port 3200, into `.next-e2e`). No dev server is needed. Agents point at a running dev server with `PLAYWRIGHT_BASE_URL` instead. | Client fix 5. | `.next-e2e` is ignored by git and prettier. |
| D-056 | 2026-12-04 | **Camp map (MAP-01, ADM-09).** Residents only ever get the published version. Admin access uses `admin.access` (there is no `map.manage` key). The "Publish map" button stays disabled until the no-sensitive-details box is ticked; the mock and Server Action still return 422 without it. Home and the guide map entry read the published version from the map domain. MapViewer zooms 100–500% with buttons only. | Batch 2. | Not built: the "A newer map was published" alert. Map images aren't cached offline (the page is). |
| D-057 | 2026-12-04 | **Maintenance (MNT-01..06, MNT-08).** Routes use their own `MaintenanceGate`, because the section registry's maintenance entry excludes crew and staff. In mock mode every email (routing, confirmation, status, assignment, reply, escalation, verification, test, retry) is added to the delivery log with a working `/m/<token>` link; nothing is sent. `proxy.ts` sends `Referrer-Policy: no-referrer` and `Cache-Control: no-store` on `/m/*`. | Batch 2. | The seed has no maintenance coordinator, one crew login and no category-less camp, so those paths are built but can't be demoed. MNT-02 "My house" doesn't show the house number. |
| D-058 | 2026-12-04 | **Social wall (WAL-01..03).** Reports use the contract's `category` (spam, harassment, inappropriate, misinformation, safety, other) and target types (`wall_post`, `wall_comment`, …, `profile`); `child_safety` became `safety`. Profile reports from DIR-04 land in the queue with source `wall`. Wall uploads use purpose `chat_media`. `wallSharedEvent` (GET `/camps/{campId}/events/{eventId}`) lives in the wall domain until an events domain exists. The composer is inline at every width (the spec asks for a Drawer on mobile). | Batch 2. | The HTTP adapter sends a fresh Idempotency-Key per request, so outbox retries keep their key only in mock mode. Wall and directory blocks are separate mock stores. |
| D-059 | 2026-12-05 | **Directory profile reports.** Reports with `targetType: "profile"` from DIR-04 land in the moderation queue with `source: "directory_profile"`, labelled "Directory profile" in WAL-03, with a View profile link. | Client approved the name in batch 3. | Listed in api-contract.md as a request for the backend. Replaces D-058's `source: wall`. |
| D-060 | 2026-12-05 | **One block list per camp.** `src/lib/api/mock/blocks.ts` holds it, and every module reads it (`blockedEitherWay`). A blocked person can't message, mention, invite or introduce you, and their posts and comments are hidden from you. In the Directory their profile stays visible with "You blocked this person" and Unblock, and with no Message or Invite. Messaging must use `blockedEitherWay` when it's built. | Client decision after batch 2. | Seed: Noor blocks Oliver, Viktor blocks Noor. Replaces D-058's separate stores. |
| D-061 | 2026-12-05 | **Mobile wall composer is a slide-up Drawer** ("New post"). It stays inline on desktop. The camp map zooms 50–800% of fit with buttons, keys (+ − 0, arrows, F), Ctrl/⌘+wheel, pinch and double-tap. It has a "newer map" alert, and the published image and PDF pages are cached offline (`cm-map-v1`, cleared on sign-out). | Batch 2 leftovers. | Replaces D-056's 100–500% zoom and D-058's inline composer. `tests/e2e/map.spec.ts` still clicks "Reset zoom" (now "Fit to screen"); left for the client under the no-testing rule. |
| D-062 | 2026-12-05 | **Committee ids are `cmt_*` everywhere.** The core seed, calendar, directory, committees, meetings and events all use the same ids. `legacyCommitteeIds` is removed. The committee dashboard's next meeting and events come from the meetings and events domains. Home's today strip reads meetings (for committees you belong to) and published events from those domains. | Client decision 1. | `directory.test.ts` and `mock.test.ts` still use the old `com_*` ids; left unchanged under the no-testing rule. |
| D-063 | 2026-12-05 | **Plan demo camps.** Dune Ridge (`camp_dune`, Starter) and Elm Crossing (`camp_elm`, Premium), each with an admin, a resident and a Social committee, so the Plus and Premium locks and the Premium report states can be reached. | Client decision 2. | Accounts `adminStarter`, `residentStarter`, `adminPremium`, `residentPremium`. |
| D-064 | 2026-12-05 | **Minutes: the secretary drafts, the chair or co-chair approves.** `canDraftMinutes` covers the secretary, the chair, the co-chair and coordinators or admins in scope. `canApproveMinutes` covers the chair and co-chair only, so camp admins and coordinators no longer approve. | Client decision 3. | Samir (socialCoord) can still draft but can't approve. |
| D-065 | 2026-12-05 | **Verification is per camp.** Seed people can carry an `unverified` flag per membership. `isVerifiedAdult` is false in that camp only, so the camp opens read-only for verified-only actions (wall, maintenance, volunteering answer 403 `not_verified`). | Client decision 5. | Mei Lin (`unverifiedResident`) is also a Social committee member, so COM-10 shows `not_verified`. |
| D-066 | 2026-12-05 | **Committees, meetings and events (COM-01..12, EVT-01..08).** Committee screens use the `viewer` flags from the API, not `/me/access`. COM-12 is a cut-down documents module: list, folders, upload (same name saves a new version), view, download and delete. Share and Upload new version wait for DOC-03. Event approval runs committee review, then Finance and Facility in parallel. A return sends the event to revision. Approval reserves the budget. Mock QR codes are drawn as an SVG pattern (no QR package), so check-in works by typed code. | Batch 3. | New fields are listed in api-contract.md as requests for the backend. The 409 `already_decided` race on EVT-05 isn't seeded. There's no committee with 30+ members. |
| D-067 | 2026-12-05 | **SYS-03 page not found** (`src/app/not-found.tsx`): a static page with Go to Home and Your communities. | Client asked for a 404 page. | |
| D-068 | 2026-12-05 | **Client brand redesign (visual only).** Royal purple `#542B83` primary, gold `#D4AF37` accent, lavender `#F2ECF9` background, white cards, ink `#2A1546` text, all as tokens in `globals.css` (design-system.md § Palette, § Gold rules, § Brand components). Full width with 16/24/32px gutters; `.measure` keeps reading text near 72ch. Home opens with the purple welcome band ("Welcome home!"), which supersedes D-046's "Hello, [name]" greeting; Quick access uses the client's fixed tile list filtered by access and plan instead of `home/summary.quickLinks` ordering. The per-camp brand still overrides `--brand`; `ensureContrast` now checks against `#E7DCF3`, the darkest light surface. Birch keeps blue `#2563A8` to show the override. Thin gold lines on light surfaces became Ink, Royal or Amber. | Client brand brief. Features, routes, states and behaviour are unchanged. | The smoke test still expects "Hello, [name]"; not updated (no-testing rule). |
| D-069 | 2026-12-05 | **Design fixes and shadcn audit.** (1) One compact purple top bar on every screen; desktop shows "Welcome home, [first name]!" on Home and the section title elsewhere (the camp lives in the sidebar), mobile shows the camp logo and name; the separate welcome band is gone; "Demo data" sits by the avatar and in the user menu. (2) Gold only in the places listed in design-system.md § Gold rules; amber only for status; calmer urgent banner. (3) Tabs restyled once in `ui/tabs-styles.ts`; route tabs use the new `NavTabs` (links with `aria-current`, the correct pattern for navigation, same classes as `Tabs`); native date/time inputs replaced by `DatePicker` / `TimeSelect`; hand-made pagination replaced by the shared `Pager`; ESLint now also bans raw table markup, tab roles, native date/time inputs and clickable a/div/span/li. (4) Today strip edge labels stay inside the rail, and the now-line is offset by the rail padding. (5) The dev "1 Issue" was a hydration mismatch on `<html>` caused by a browser ruler extension's inline styles; `suppressHydrationWarning` on `<html>` only. (6) Tabs restyled to the brand underline with count badges and sideways scroll. (7) Main + side pages share `mainSideGrid` (no empty middle gap). (8) Camp Guide: category badge meta, Contacts card with tap-to-call, Lavender + Royal-edge row hover. (9) Middle-dot meta lines replaced by separate elements (`MetaLine`), except the client's Coming up line. | Client design review. | Tests that expect "Welcome home!", "Unread (n)" or the old tab markup are not updated (no-testing rule). |

### D-070: Camp map layout and colour lint

1. MAP-01 shows the title and version date once, in the page header. The viewer card has no title row, opens fitted,
   and fills the rest of the screen height. On mobile it runs edge to edge and the toolbar is centred at the bottom.
   Every toolbar button has a tooltip and an `aria-label`; Fit is dimmed only when the map is already fitted.
2. The demo map SVGs in `public/mock/maps` were recoloured to the brand palette. Uploaded maps are never recoloured.
3. A `no-restricted-syntax` colour rule bans hardcoded colour values and raw Tailwind palette classes outside
   `globals.css`, `src/components/ui`, `src/lib/brand-colors.ts` and unit tests.
4. MAP-01 redesign: one rounded (16px) overflow-hidden white surface, no wrapper card. The map is a white sheet with a
   soft shadow on a dotted lavender ground, fitted with 24px room. One floating pill toolbar (shadcn ButtonGroup) at
   the bottom centre: Zoom out, zoom Select (50–800%), Zoom in, separator, Fit to screen (Toggle, purple when
   fitted, never disabled), Full screen. A version card beside the title (row under it on mobile) shows the date,
   "Updated by", Download and, for admins, Previous versions. The legend strip shows only when the map has one
   (`CampMap.legend`, the demo map sets it).

### D-071: Finance (batch 4)

1. FIN-01…FIN-12 built on the finance domain (`src/lib/api/domains/finance`). A shared `finance/layout.tsx` shows role-filtered section tabs (NavTabs); every page still enforces its own access, plan lock (Starter) and Premium-only trends.
2. Contract additions: optional request `lineItems` (must sum to the amount, 422 `line_items_mismatch`), `FinanceLimits.canApprove`, `ExpenseQuery.status = "open"`, and the 423 feature name in `problem.current.feature`.
3. Spending limits are cumulative over the delegation period (open question FINANCE-2) and also cap per-request approval. Closing years are read-only like closed ones. Rollover cancels open commitment remainders and re-creates them in the new year.
4. Demo accounts: Finance Officer (Hiba) and Environment treasurer (Zara). Resident finance requests come only from committee grants (`financeRequestCommitteeIds`).
5. Event closeout links to `/finance/reports?tab=closeout&scope=event&scopeId=<eventId>`.
6. Committee documents (COM-12) gain "Share link" (copies a members-only link) and "Upload new version" (single file saved as the next version).

### D-072: Chart.js, DataTable and demo data folder (2026-12-06)

1. `chart.js` and `react-chartjs-2` (exact versions) replace `recharts` and the shadcn `chart` component, approved by
   the client. All charts go through `AppChart` / `ChartCard` (design-system.md, "Charts and data-driven UI").
2. `DataTable` (renamed from `DataTableView`, which stays as an alias only for the old unit test) is the only table.
   Hand-built tables in finance, committee reports and documents, notification settings and setup invitations
   now use it. The dashboard and allocations screens share one `AllocationTable`.
3. Finance follow-ups: coordinators see the remaining spending limit; single approvals are capped by what's left;
   rollover shows what gets cancelled and re-created; receipt summaries carry `fileUrl`; each multi-upload form has
   its own field ids (`FieldIdScope`); finance file messages use the spec wording.
4. Demo data lives in `src/demo-data/` (data only). Only the mock adapters in `src/lib/api` import it (ESLint).

### D-073: Messaging, resident groups and SYS-01 (batch 5, 2026-12-08)

1. MSG-01…04 and GRP-01…07 are built on the messaging and groups domains. Messages use a two-pane layout on
   desktop (`messages/layout.tsx` keeps the inbox on the left); on phones the inbox and the thread are separate pages.
2. The inbox tab and search live in component state, not the URL. The groups home keeps `tab`, `q` and `category`
   in the URL.
3. Channel managers are inferred (camp admin, or coordinator with `notices.send`) until the backend adds a
   `channels.manage` permission.
4. GIFs stay hidden until a provider is confirmed; people can still upload GIF files as images. Stickers come from
   the app's own sticker packs.
5. AI in groups is consent-first and Premium-only. Demo camps are on Plus, so admins see the plan gate.
6. Group to-do ticks reuse the `task_tick` outbox kind with a `groupId`; the committee task screen now skips
   queued ticks that have no `committeeId`.
7. (Superseded by D-074 item 1.) Small record builders (`p()`, `h()`, `m()`, `task()`, `price()`) and the `build*Seed(now)` relative-date
   factories stay in `src/demo-data/`, because they only shape the data. Every other helper moved to
   `src/lib/api/mock/demo-utils.ts`.
8. SYS-01 `/offline` shows what opens offline, how many queued changes are waiting, and Try again / Go back.

### D-074: Bus duty (batch 6, 2026-12-08)

1. `src/demo-data/` holds plain records only. Every builder and `build*Seed(now)` factory now lives in
   `src/lib/api/mock/` (`seeds/*.ts`, `demo-utils.ts`).
2. BUS-01…16 are built on the `bus` domain (`src/lib/api/domains/bus/`), split into parent, duty, run, coordinator and
   roster mocks. `BusGate` replaces `SectionGate` for `/bus`, so declined and private-transport guardians can still
   open `/bus/enroll` from a link, while everyone else outside the programme gets the not-a-participant state.
3. Real-time `bus:*` events are filtered per bus: families of that bus, its personnel, duty-eligible volunteers and
   coordinators.
4. Manifest status changes are queued offline (`manifest_status`), only for volunteers checked in on the run, and
   fail on a roster change. This reverses the earlier "boarding is never queued" note.
5. The assistant coordinator is read-only on term, rules, routes and release settings.
6. Releasing inside the replacement deadline goes to the approval queue. Every approved change makes a new roster
   version and posts it to the bus channel.
7. Bus Duty Assistant suggestions need the Premium `ai` feature (Elm Crossing); other camps see the plan gate on
   BUS-14.
8. Group events got a month calendar view (batch 5 leftover).
9. Answers from the product owner (2026-12-09): offline boarding marks are approved as built. They queue only for a
   volunteer checked in on that run, fail if the roster changed, and show "Waiting to sync" with a clear failure
   message. Enrollment from a link, the assistant coordinator's read-only access and late release (inside the
   replacement deadline it goes to the approval queue) are approved. The five proposed bus endpoints are recorded in
   api-contract.md as approved requests for the backend team.

### D-075: HomeConnect Lite and the staff workspace (batch 7, 2026-12-09)

1. HCL-01…10 and STF-01…06 are built on the `home-connect` domain (`src/lib/api/domains/home-connect/`), split into
   household, groceries, home (meals, attendance, leave, recognition, house repairs, assistant) and staff mocks.
   `HcGate` and `StaffGate` replace `SectionGate` for these routes.
2. Everything is private to one household. Other households' ids get the neutral not-found denial; admins without a
   household role, and staff on household pages, get "HomeConnect is private to each household. Only adults in the
   household can open it." Staff opening `/home-connect/groceries` or `/meals` are sent to their own screen. HCL-05
   is open to household adults and the assigned staff member.
3. Records keep the API's ids and shapes (no reshaping of household data), so a later upgrade to full HomeConnect reads
   them unchanged.
4. Occurrences are generated from each series plus stored state. Approved leave applies the series' leave rule: skip,
   give to a fallback person, or (no rule) flag the occurrence with "Reassign". Editing "this and future" splits the
   series so past occurrences keep their history; checklist edits are dated revisions, so past runs don't change.
5. Contributors see Manager-only actions disabled or hidden with "Only household managers can …"; inventory and
   expenses show the server's denial inside their tab instead of failing the page.
6. Extra routes beyond the spec: `/home-connect/people` (adults and staff list), `/home-connect/maintenance` (house
   repairs) and `/staff/meals` (read-only meal plan for staff with "See the meal plan").
7. Checklist ticks, task-step ticks, purchase ticks and check-ins queue offline (see api-contract.md "HomeConnect mock
   notes"). The outbox replay now leaves another screen's items queued ("Skipped") instead of stopping, so one
   module's queue never blocks another's.
8. The Household Assistant shows on Premium (`ai`, Elm Crossing: `residentPremium`); other camps see a short plan note
   on the dashboard.

### D-076: Batch 7 answers and batch 8 modules (2026-12-09)

1. Batch 7 answers: `/home-connect/people`, `/home-connect/maintenance` and `/staff/meals` stay, listed in screens.md as
   parts of HCL-02, HCL-09 and STF. Contributors as built. All proposed HomeConnect fields are approved backend
   requests. "Leave" uses the info colour.
2. Built: FAC-01…05 (FAC-05 is marked Extra in the spec but holds hours, rules and equipment, which the client asked
   for), SCH-01/02, DOC-01…03, RWD-01, MKT-01…03, FBK-01…03 and MNT-07. RWD-02, FBK-04 and FBK-05 followed in
   the batch 8 cleanup (D-077).
3. School holidays are the single source for bus-duty holidays (`busHolidays = schoolHolidays`).
4. COM-12 committee documents reuse the Document vault parts (`FolderBreadcrumb`, `FileTypeIcon`, `UploadFilesDialog`);
   there is one upload dialog.
5. Rewards: earn entries are unique per `(source.type, source.id)`, so a completion recorded twice earns once.
   Corrections are reversal entries linked both ways. Redemptions are idempotent by key.
6. Marketplace: only verified, current listings and staff leave the mock; nothing includes an employer household,
   house number or personal contact. HomeConnect "Find staff" links go to `/marketplace`.
7. Feedback: voting rules come from the effective settings and are explained in one line; votes update optimistically
   and roll back on 409. Survey drafts are stored in IndexedDB (`src/lib/offline/survey-drafts.ts`) and cleared on
   submit, discard and sign-out. `PollCard` gained an optional `maxChoices`.
8. MNT-07 uses Chart.js (`AppChart`) at the client's request, with the same figures in a table; the spec's
   "no charting library" note is overridden.
9. AccessDialog narrowing confirmation estimates affected people from principal member counts; the toast shows the
   server's exact `removedPeopleCount`.

### D-077: Batch 8 answers and cleanup (2026-12-09)

1. Chart.js is the rule for every chart. MNT-07's spec line now says `AppChart`; the old "no charting library" notes
   on other screens are superseded by D-072.
2. "Open PDF" replaces the inline PDF preview. `PollCard.maxChoices` and `voteFeedbackPoll` are approved.
3. All batch 8 proposed additions in api-contract.md are approved as requests for the backend team.
4. RWD-02 and FBK-05 stay "Extra: not in scope" with no pages. RWD-02 redemption handling (approve, fulfil, decline
   with a reason) is a card on RWD-01 for `rewards.manage`. FBK-05 building, publishing, closing, deleting drafts
   and results are dialogs on the FBK-04 Surveys tab; survey options are one per line in a textarea, the audience
   is one group, and there is no separate Preview tab.
5. FBK-04 traces to the routes table and is built at `/c/[camp]/feedback/manage` (Ideas, Polls, Surveys, Settings),
   linked from FBK-01 as "Manage feedback" for `feedback.manage`. Mock scenarios: a status change on "fb_library"
   races another manager (412); a scheduled poll; a draft survey with five questions; 42 of 180 responses on the
   satisfaction survey; an anonymous survey with 3 responses shows results suppressed. The "permission revoked
   mid-session" scenario relies on the server's 403 on the next action; there is no live revocation in the mock.

### D-078: Admin, coordinators, billing and platform console (batch 10, 2026-12-09)

1. Admin screens live in `features/admin`: pages load through `load` / `loadAll` (Result, never throws) and write
   through one whitelisted Server Action, `adminAction`. Coordinator screens are in `features/coordinator`.
2. Delegation changes update the overrides module at once, so access follows the delegation without a new session.
3. ADM-22 and ADM-23 are "Extra: not in scope" (D-028). They aren't pages: ADM-08 has New article, Edit and
   Revision history, and ADM-11 has New policy and Edit, all in dialogs. The body is plain text: blank lines split
   paragraphs, "## " starts a heading and "- " a list item (open question 13 on the article format still applies).
4. Coordinators appoint assistants from COO-02 when their delegation allows assistants. They can grant only tools
   and spending they hold themselves (403 `out_of_scope` otherwise), and an assistant can't appoint further assistants.
5. Suspended camps: every camp-scoped write in every domain mock answers 423 `tenant_suspended` (one guard where
   the domain mocks are composed). Admin keeps its own rule, so exports stay open, and billing and the platform
   console stay open so the camp can be restored. `PageState` shows a suspension message for it, and the camp shell
   shows the suspension banner on every camp screen.
6. The platform console (PLT-01…06) is built but its scope is awaiting client confirmation; every page shows a badge
   saying so.
7. `PageState` reads the locked feature from `problem.current.feature` (older mocks' top-level `feature` still works)
   and falls back to the error state when there's no feature to show.
8. School items and staff listings are one set of mock data. The School Hub and Marketplace mocks read the admin store
   (`admin/shared-content.ts`) on top of their own seeds. Published notices, calendar items, activities and documents
   appear on SCH-01/02, and verified listings appear on MKT-01…03. Archiving, unpublishing or rejecting an item removes
   it on the next request. Admin audiences map to "All families", or to "Parents and guardians" for grade bands.

### D-079: Connect AI (batch 9, 2026-12-09)

1. `src/lib/api/domains/ai` holds the whole AI domain: agents, conversations, streaming, actions, consents,
   transcriptions, and the ADM-17 knowledge sources with retention settings. AI-01 and AI-02 live in `features/ai`; AI
   Elements are shared components in `components/shared/ai` (Conversation, AiTurn, Response, InlineCitation, Sources,
   Suggestions, Loader, PromptInput, Confirmation), built from shadcn primitives only.
2. Streaming: a Server Action can't return the API's `text/event-stream` to the browser, so `aiSendMessage` starts
   the answer and the chat island reads its events every 250 ms with `aiStream(cursor)`. The http adapter relays
   the SSE body into a short-lived server buffer; the mock emits the same events on timers. Stop calls `…/cancel`,
   and the partial answer stays, marked "Stopped".
3. Agent eligibility is decided by the server from access: Camp Guide for everyone; Event Planner with `event.create`
   or admin; Committee Secretary for committee members, chairs, coordinators and admins; Finance Assistant with
   finance keys, coordinators and admins; Bus Duty for enrolled households, volunteers, coordinators and admins;
   Household for adults of a HomeConnect household; Welcome for members with a household; Community Insights for
   admins and coordinators with `reports.view` (still open question AI-2).
4. Every proposed action is a Confirmation, not only the five brief categories, which carry a category badge.
   Emergency alerts confirm twice (Confirmation, then a destructive ConfirmDialog). Private information lists exactly
   what is shared and with whom. Actions expire after 15 minutes.
5. Confirmed actions run through the other domains' mock rules where a matching call exists: event drafts
   (`createEvent`, opens EVT-04), household tasks (`hcCreateTask`) and group join requests (`joinGroup`). Finance
   approvals, shift claims, minutes, emergency notices, schedule changes, hiring invitations and private messages
   are simulated inside the AI mock, with the same error codes (`self_approval_prohibited`,
   `spending_limit_exceeded`, `shift_full`, `action_expired`, `delegation_revoked`) and links to the normal screens.
6. The Camp Guide Assistant answers only from published sources the person may read (guide audience plus ADM-17
   "Use in answers"). Elm Crossing's guide articles were added to the guide seed so citations open real GDE-02 pages.
   Without a match it says "I couldn't find an official answer…" with Contacts and "Ask the camp office".
7. Embedded panels stay in their modules and join the same domain: group AI summaries, Household Assistant
   suggestions and Bus Duty roster suggestions draw on the shared monthly allowance (`chargeAiUse`), and the
   Household, Bus roster, Finance dashboard and Welcome checklist get an "Open in Connect AI" link to their agent.
   There was no finance or welcome AI panel before; those two got the link only.
8. Upload rules gained `meeting_audio` (MP3, M4A, WAV, WebM, 200 MB) and `resident_import` (CSV, 5 MB).
9. Demo: Elm Crossing (Premium). `adminPremium` sees all eight agents; `aiFinanceChair` (Tobias Wren) gets grouped
   agents and can transcribe; `aiCoordinator` (Lina Sato) hits the AED 2,000 spending limit and is revoked on the
   first confirm; `aiResident` (Mateo Silva) gets Camp Guide and Welcome only; `residentPremium` (Ingrid) has an
   expired suggestion in her history; the camp starts at 92% of its allowance. "What are the pool hours?" is cited,
   "Can I keep chickens in my garden?" has no official answer, and Community Insights "every year since we opened"
   is cut off mid-answer.

### D-080: Audit follow-up (2026-12-09)

1. The 41 acceptance tests are demonstrated by hand on mock data; Playwright automation is planned after real API
   integration (the earlier text claimed they were automated).
2. ADM-24 consolidated report for Enterprise operators, with two Enterprise demo camps (Fir Point, Juniper Bay)
   and the `enterpriseOperator` account. Mock figures come from `src/demo-data/consolidated.ts`.
3. Location-based bus ETA gets a camp-level switch (BUS-10, default on) and "About N minutes away" on BUS-07.
4. Touch targets: a global `pointer: coarse` rule makes buttons, toggles, tabs and menu items at least 44 px,
   instead of editing hundreds of call sites.

### D-081: CollabMint rename, Today strip, FAC-05 and MNT-07 (2026-12-09)

1. The product is **CollabMint**, "by Ellamintal". Camps keep their own name, logo and colour; the product brand
   shows on auth, onboarding, the wizard, the platform console, the sidebar footer ("Powered by CollabMint"), the
   favicon and app icons, and the browser title ("Page – Camp – CollabMint").
2. Brand assets live in `public/brand` (wordmark, on-dark wordmark, icon). The favicon, Apple icon, PWA icons
   (192, 512, maskable 512) and the Open Graph image were rasterised once from those SVGs with the already-installed
   `sharp`; `BrandLogo` (full, icon, on-dark) is the only place the logo is rendered.
3. Home's Today strip is redesigned as time cards (design-system.md § Today strip), at the client's request.
4. FAC-05 folds into FAC-04: one facility's settings open in the Facilities tab at
   `?tab=facilities&facility=[id]&section=…`. The separate route is removed. Marked Extra in the README.
5. MNT-07 is in scope (Exhibit B §3, "report on requests"); its Extra mark is removed. Client question 15 is removed.

### D-082: Standalone HomeConnect foundation (M3 batch 1, 2026-12-11)

1. Households are their own `households` domain (`src/lib/api/domains/households`), separate from camps. Routes
   live under `/homeconnect/[slug]/…` with their own shell (CollabMint logo, household switcher, HomeConnect nav). A
   person with no camp who belongs to a household lands on `/homeconnect` after sign-in.
2. Roles: Owner, Manager, Adult, Teen, Viewer. Each role has a set of permissions (manage staff, message staff,
   manage tasks, approve groceries, see payroll, see budgets, manage properties). The owner can change them per
   role. Managing family members and billing are owner-only and can't be given to another role. Ownership
   transfer is not in this batch.
3. The UI shows only what the viewer's role allows; the server repeats every check (403 with a reason). A URL for a
   household you don't belong to gets the same neutral 404 copy whether it exists or not.
4. A new household starts a 14-day Family trial with no card. Plans: Home ($19/month, 1 property, 5 staff),
   Family ($39, 3 properties, 15 staff, documents, payroll), Estate ($79, unlimited). Annual is 10× monthly.
   Payment happens only on the provider's hosted checkout; paying during a trial keeps the trial.
5. Lite → full upgrade keeps the same household id. Lite staff, tasks, checklists, groceries, lists and members
   are read and edited in place (M3-only fields such as properties and documents sit in an overlay), so nothing is
   copied and nothing appears twice. The upgrade starts a trial of the chosen plan; payment is in Billing.
6. A Lite household can open `/homeconnect` to see its records read-only; changes return 423 until it upgrades. Camp
   residents keep HomeConnect Lite in the camp app with the same records.
7. Not in this batch: groceries, checklists and meals inside `/homeconnect` (they stay in the camp HomeConnect for Lite
   households), staff document upload, and a link from the camp HomeConnect to `/homeconnect`.
8. URLs are `/homeconnect/[slug]` with a readable household slug (for example `/homeconnect/asante-family`); the
   API keeps using the household id. A new household's slug comes from its name (`-2`, `-3` when taken).
9. Demo data in `src/demo-data/households.ts`: the Asante household (Family, two properties, a member in every
   role), Petra Varga's household (Home trial, used for privacy checks) and Noor's Lite House 214.


10. **Full HomeConnect reuses the Lite screens.** A standalone household is addressed in the HomeConnect domain by
    the scope `hh:<householdId>`; the households domain registers a resolver so there is no import cycle. Lite
    "manager" means the `staff.manage` permission. Standalone staff have no accounts and are referred to by staff
    id. "On leave" means an approved leave record covers today, so leave feeds task recurrence. CSV export is built
    in the browser. AI meal ideas are mock and rule-based (preferences, pantry, budget); a person accepts or edits
    each one. Plans without `hc.ai` see an upgrade gate.

11. **Household operations (Batch 3) live in their own domain** (`household-ops`) and read staff, timesheets, tasks,
    groceries and recognition from the HomeConnect records, so nothing is copied. Since Batch 4 the staff profile
    shows the Payroll pay record itself (one source of truth); the separate profile "Pay" field is gone. Drafts recalculate from timesheets; approving freezes the figures.
    Not statutory payroll: no tax, filing or payslips. Writing payroll needs only `payroll.view` (there is no
    separate payroll-write permission). Approving a bonus needs `staff.manage` and `payroll.view`.
12. Budgets read every source: grocery spending (same figure as the grocery Budgets tab), paid pay lines, maintenance
    costs and bills added by hand. People without payroll access see staff pay as one total per period.
13. Reward rules only suggest who qualifies; a manager gives each reward. Rewards add a HomeConnect recognition.
14. The Household Assistant is mock and rule-based like meal ideas. It only proposes checklists (one-off, for a staff
    member on duty), reminders and grocery items; each needs confirming, and the server only applies proposals it
    made. It refuses hiring and staff schedule changes.
15. Standalone staff can now be invited to log in (mock login states). The Staff workspace for standalone staff
    (assigned work, updates, messaging authorised employers) comes in Batch 4.

### Milestone 3 Batch 4 decisions

16. **Permissions for maintenance and the assistant.** Two new rows in the role grid: "View maintenance"
    (`maintenance.view`) and "Use the Household Assistant" (`assistant.use`). Pages and nav entries are hidden without
    them, and the API answers 403. Defaults: on for Owner and Manager, off for Teen and Viewer. **Adult is on by
    default** (D-M3-B4-01), because adults used both in Batch 3. Editing maintenance still needs `properties.manage`.
17. **Pay has one source.** `HouseholdStaff.pay` is removed. The staff profile and the overview's "Monthly payroll"
    read the Payroll salary records. The profile links to Payroll to change pay.
18. **Hiring is a separate, household-private record.** The directory returns listings from authorized providers
    only; an unauthorized provider's listing is never returned (`404` by id). Contact details and references appear
    only after the candidate consents. Consent and offer answers come from the candidate through their provider; a
    household member records them in the mock (in real mode the provider's API or webhook does). Every stage moves
    only through a person's action (`409 wrong_stage` otherwise); an offer needs every check verified. Assigning
    creates the staff record with an invited login, using the same code as "Invite staff", and checks the plan's
    staff limit. Pay from the offer is not copied into Payroll: a person sets it there (one source of truth). The
    Household Assistant refuses hiring and links to Find staff.
19. **Staff workspace.** Staff sign in with their own account, linked to one staff record per household
    (`accountId`). URLs are `/homeconnect/work/[household]`, so switching households changes the URL. The camp
    staff screens are reused with the scope `hh:<id>`, and the staff record id stands in for a person id. Check-ins and
    checklist ticks use the existing offline outbox. Staff can message only family members whose role includes
    "Message staff". Recognition lives on Profile. Pay and documents aren't shown to staff. A staff login with no
    camp and no household lands on `/homeconnect/work`. The slugs `new` and `work` are reserved.
20. **CampConnect.** Only a standalone household can connect. Only the owner can connect, and only to a camp where
    they are an active resident. Shareable items: staff working times (anonymous), first names, and days away; names
    and days away need working times. Conversations, payroll, documents, groceries and spending, and family roles are
    never shareable. The camp's view is built only from the approved keys. The "Preview: what the camp sees" panel is
    that exact feed (the camp calendar doesn't show it yet). "Plan around events" shows the household's own staff
    schedules beside camp events, meetings and school days, flags overlaps, and stays private to the household.
    Disconnecting stops sharing immediately. The camp's HomeConnect page now has an "Open HomeConnect" link to
    `/homeconnect`.

## M3 acceptance demos (Batch 4)

Every demo runs on mock data. The password for every demo account is the demo password on the login page.

1. **Household privacy: another household can't see staff or grocery records.**
   Account: `hcSecond` (Petra Varga, Varga household).
   1. Open `/homeconnect/asante-family`, then `/homeconnect/asante-family/staff`, `/groceries` and
      `/staff/hstf_lucia`.
   2. Each shows the same neutral "This household isn't shared with you" message, and nothing reveals that the
      household exists.
   3. Sign in as `hcStaff` (Lucía, Asante staff) and open `/homeconnect/work/varga-family`. You get "You don't work
      for this household".
   4. Sign in as `hcOwner` (Adjoa) and open Find staff → Hiring → Grace Owusu. You see only Asante's notes. The Varga
      household's private note about Grace ("asked for a higher rate") never appears.
2. **Independent operation: a household subscribes, onboards and runs HomeConnect on its own.**
   Account: `newAdmin` (Leila, no camp).
   1. Open `/homeconnect/new` and create a household. It starts a 14-day Family trial and opens the onboarding steps
      (family, properties, staff).
   2. Go to Plan and billing, choose a plan and finish the hosted checkout, which returns with the plan active.
   3. On the overview, use Add staff, Add task and Grocery list. No camp is involved at any point.
3. **Upgrade: Lite data persists without duplication.**
   Account: `householdOwner` (Noor, House 214, HomeConnect Lite).
   1. Open `/homeconnect/haddad-family` → Upgrade. The preview lists the staff, tasks, checklists, grocery items,
      shopping lists and members that are kept.
   2. Choose a plan.
   3. The overview says "Upgraded from HomeConnect Lite", with the same records marked "From HomeConnect Lite". The
      staff and task counts match the preview, and nothing appears twice.
   4. The camp's My household (`/c/alder/home-connect`) shows the same records.
4. **Authorized CampConnect integration: only explicitly approved calendar items are shared.**
   Account: `hcCampResident` (Ama Osei, Birch Hollow House 27).
   1. Go to My household → Open HomeConnect → Osei household → CampConnect.
   2. "What is shared" lists only staff working times; the never-shared list includes conversations and payroll.
   3. "Preview: what the camp sees" shows "Household staff working 08:00–14:00", with no names.
   4. Tick Staff first names and save. The preview now shows "Priscilla working".
   5. Open "Plan around events". Priscilla's shifts appear beside the Village fun run, the Community clean-up, Garden
      club planning and the teacher training day, with overlaps flagged.
   6. Disconnect. The preview becomes empty, and the plan tab asks you to connect first.

More Batch 4 checks:
- **Hiring.** As `hcOwner`, open Find staff and filter by Cook.
  1. Open Grace's hiring record and record the Bayview reference as verified.
  2. Make an offer → They accepted → Assign to household. Grace appears in Staff with an invited login.
  3. Amelia waits for consent. Choose "They agreed", and her contact details and references appear. Then schedule
     the interview.
- **Staff workspace.** As `hcStaff` (Lucía), you land on `/homeconnect/work/asante-family`.
  1. Check in.
  2. Tick the Morning routine checklist. Go offline in DevTools and tick again: the tick queues and syncs when you
     reconnect.
  3. Try Messages (Adjoa's note), Requests → Leave and Groceries, Schedule, and Profile with Recognition.
  4. As `hcStaffTwo` (Zsófia), use the household switcher to move between Varga and Asante. Schedule shows both.
- **Permissions.** As `hcOwner`, open Family → Roles and turn off "Use the Household Assistant" for Adult. As `hcAdult`
  (Efua), the Assistant disappears from the nav, and its URL shows the permission-denied state.

## M3 frontend checklist (Batch 4 review)

Compared item by item with *CollabMint M3 — Frontend Work Breakdown*.

| # | Item | Status |
|---|---|---|
| 1 | No required feature is a placeholder | Done (`npm run check:pending` is clean) |
| 1 | Code, tests and docs committed to company GitHub; staging demo; test results; completion report; Exhibit A checklist; documented and repeatable tests; audit-ready | Partial: docs and demo steps are in this file. Committing, staging, the Exhibit A mapping and automated tests are outside this frontend batch (no tests by instruction). |
| 2 | Full HomeConnect as an independent product | Done |
| 3 | Subscription screens; onboarding flow | Done |
| 4 | Advanced family roles and permissions UI | Done (Batch 4 adds maintenance and assistant rows) |
| 5 | Staff management, staff messaging, Staff Profile (Edit Role, Schedule, Message) | Done (staff can now message their employers) |
| 6 | Recurring schedules and templates, task flow, recurrence options, Checklist Builder | Done |
| 7 | Grocery lists, pantry, recurring orders, budgets, grocery flow, grouping, Grocery Manager | Done |
| 8 | AI meal planning and nutrition preferences | Done |
| 9 | Attendance, timesheets and reports; leave balances and approvals | Done |
| 10 | Salary and payroll records, pay results, budgets, spending reports | Done |
| 11 | Recurring maintenance and vendors | Done |
| 12 | Configurable rewards and bonuses | Done |
| 13 | Household Assistant; a person confirms before any hiring or schedule change | Done |
| 14 | Multiple properties, plan-gated | Done |
| 15 | Staff Directory; hiring workflow; hiring separate from the listing; no other employer's notes | Done (Batch 4) |
| 16 | Dashboard (Add Staff, Add Task, Grocery List); Owner/Manager; staff role | Done (Batch 4 adds quick actions and the staff side) |
| 17 | Staff workspace screens and navigation | Done (Batch 4) |
| 18 | Lite upgrade on the same identity | Done |
| 19 | Privacy (permission-denied state) | Done |
| 20 | CampConnect coordination, approval UI, nothing private shared | Done (Batch 4; the camp calendar doesn't show the shared feed yet, see decision 20) |
| 21 | Acceptance demos | Done (steps above) |


### D-083: BusinessConnect foundation (M4 batch 1, 2026-12-20)

1. **Routes.** `/business` (all workspaces), `/business/new` (wizard), `/business/[slug]/...`. The slug `new` is
   reserved. API calls use the business id; pages pass the slug and the mock resolves either.
2. **Isolation.** Every call checks membership first. A non-member, an invited or an ended member gets the same `404`
   whether the business exists or not. Business messaging is its own domain; nothing is shared with camps or
   households. Uploads use the scope `biz:<id>`.
3. **New business.** Starts on a 14-day Business Team trial with tasks, clients, bookings and messaging switched on.
   The creator is the Owner. The person needs no camp.
4. **Plans (D-M4-01).** Starter: tasks, clients, bookings, messaging; 1 location, 5 people, 1 manager. Team: adds
   scheduling, timesheets, invoicing, reports; 3 locations, 25 people, 1 manager per location. Pro: adds inventory,
   automation, AI, multiple managers. Enterprise: adds advanced permissions, integrations, consolidated reporting,
   no limits. Prices are mock (AED/GBP shown in the business currency).
5. **Upgrade and downgrade (D-M4-02).** Upgrades (and any change without a saved card) go through the hosted checkout
   stand-in `/provider/checkout?business=`. Downgrades with a saved card are confirmed on the page and apply now
   (`409 use_downgrade` if checkout is used). Nothing is deleted: locked features' records are read-only and
   exportable for 365 days; locations over the new limit are **paused** (readable, no new work, `423 location_paused`).
   Upgrading again restores the modules that were on.
6. **Gating.** Plan feature missing → `423 plan_locked` and PlanGate; module switched off → `423 module_off` and a
   "switch it on in Settings" state. Nav items hide in both cases.
7. **Roles (D-M4-03).** Seven roles; the permission grid has 22 permissions. Owner and Customer Portal are fixed.
   "Manage billing" is owner-only. Custom grids need Business Enterprise; on smaller plans the grid is read-only
   and the defaults apply. A customer is invited with a client record and sees only that client's bookings and
   invoices.
8. **Location scope.** Owner, Business Admin and Finance Officer see every location; everyone else sees their own.
   The location switcher is saved in a cookie per business (`cm_bizloc_<id>`); "All locations" clears it.
9. **Dashboard.** One call shaped by role: owner widgets for managers and up, "My day" for employees and contractors,
   the portal for customers. Every number links to the list behind it.
10. **Finance.** Client invoices only; "Mark paid" records a payment taken outside CollabMint. Clients never pay in
    the app in this batch.
11. **Not built yet.** Inventory, automation and AI toggle on and off but have no screens; timesheets is a plan
    feature without a screen. Consolidated reporting and integrations are plan labels only.

D-083's six decisions were approved as built on 2026-12-20.

### D-084: Scheduling, tasks and projects, communication (M4 batch 2, 2026-12-20)

1. **One switcher.** `WorkspaceSwitcher` is the only workspace switcher: the camp sidebar (`variant="sidebar"`), the
   HomeConnect and Staff workspace header and the BusinessConnect header. `CommunitySwitcher` and
   `HouseholdSwitcher` were removed. `GET /me/workspaces` also lists household staff workplaces
   (`/homeconnect/work/<slug>`, role "Staff"). Each shell falls back to its own list if the call fails.
2. **Rules are data.** Each business has `ScheduleRules` (Harbor & Pine: 10 h a day, 48 h a week, overtime after
   40 h, 11 h rest, 2 people per location on Mon–Fri, late after 10 min). The shift form checks them live
   (`GET /schedule/check`). The API blocks overlaps, approved leave, daily and weekly maximums, the rest gap and people
   from another location (`409 shift_conflict` with `conflicts[]`). Pending leave only warns. Every blocked attempt
   is written to the history as "blocked".
3. **Rota visibility.** People with `team.view` (managers, employees) see their locations' whole rota; contractors
   only their own shifts. Pending leave shows to managers and to the person.
4. **Clock-in.** The poster at each location carries a QR code of its check-in code (e.g. `HP-DT-7Q4K`). Scanning it
   or typing the code clocks in with method `qr`, and a code from another location is refused. **"Clock in without
   scanning" (method `app`) is also allowed. Say if a business should be able to require QR.** One open clock-in per
   person; a shift is linked when the clock-in is within an hour before its start. Shifts over 6 h get a 30 min break.
5. **Timesheets.** One per person per week (Monday to Sunday), built from clock-ins. Statuses: not sent → waiting for
   approval → approved, or sent back with a note (required). People can't approve their own. Overtime is worked hours
   over the threshold. Managers open on last week by default.
6. **Swaps.** A person asks to hand one of their future shifts to a named colleague at the same location (open offers
   are not in this batch). A manager approves it once the rules pass for the colleague; a blocking conflict disables
   approval, and the API refuses it and records the block.
7. **Tasks.** Status adds `review` ("Waiting for approval"). A task can need approval: when its assignee (or a manager
   finishing their own task) marks it done, it goes to review; another manager approves it or sends it back with a
   note (back to in progress). Every checklist item must be ticked before finishing. The board columns come from
   `BOARD_COLUMNS`. A board move happens through the task's dialog; there's no drag and drop yet.
8. **Projects.** Belong to one location, with an optional client and lead. Staff see projects they lead or have a task
   in. A project can't be finished while it has open tasks.
9. **Recurring checklists.** Daily, chosen weekdays or monthly (day 1–28). Each due date creates a task with the items
   when the tasks or checklists are next read, catching up at most 7 runs. Pausing stops new runs; resuming starts
   from today.
10. **Communication.** Kinds: channel (every staff member reads; only `team.manage` or `workspace.manage` post), group
    (chosen people), location (everyone at the location, plus owner, admin and finance), direct (two people; reopening
    returns the same thread). Only managers create groups and channels. Messages carry files and voice notes (uploads
    scope `biz:<id>`, purpose `chat_media`), replies, reactions and polls. People edit and delete their own messages;
    owners and admins can also delete. Customers have no messaging. Seeded voice notes and files are placeholders in
    mock mode.
11. **Not in this batch.** Drag-and-drop on the board, open shift offers, manager-entered clock-ins, payroll export
    beyond CSV, and message search.

Answers (2026-12-20): (1) add "Require QR to clock in", default off; done per location. (2–5) approved as built.
(3) open shift offers, manager-entered clock-ins and message search are out of M4 scope.

### D-085: Customers, services and bookings, Customer Portal, finance (M4 batch 3, 2026-12-20)

1. **QR per location.** `BusinessLocation.qrRequired` (default false). When on, `POST .../clock/in` with method `app`
   is refused (`422 qr_required` on `code`) and job check-ins at that location need the job's QR code.
2. **Estimates are quotes.** One entity, `Quote`, under Finance → Quotes, also reachable from requests and client
   profiles. Statuses: draft → sent → accepted or declined; expired after `validUntil`; invoiced after conversion.
   An accepted quote can be scheduled (creates a booking and a work order) and converted to a draft invoice.
3. **Work orders.** Statuses requested, scheduled, dispatched, in progress, completed, verified (plus cancelled).
   Allowed moves are data (`JOB_FLOW`), each with the reason it is blocked. Completing needs the required staff
   forms; verifying needs a manager who didn't work the job. The customer sign-off form is not required to complete.
4. **Dispatch.** Staff and resources for a date and time. Inactive people, another location, approved leave and
   double-booking (people or resources) are refused with `409 dispatch_conflict { conflicts[] }`; the dialog checks
   live and Save stays off while a clash exists.
5. **Appointments are not jobs.** Client meetings, calls and surveys, shown on the bookings calendar beside jobs.
6. **Recurring contracts** generate their visits (a booking and a job each) 14 days ahead; paused contracts stop.
7. **Forms.** Fields: short text, long text, yes/no, choice, number, date, signature (typed name). Attached to a
   job (staff or customer audience) or to check-in. Check-in forms must be filled before the check-in is saved
   (`409 form_required`).
8. **Invoices.** Line items with tax in basis points; totals in minor units. Status is derived: draft, sent, partly
   paid, paid, overdue (sent and past due with a balance), void (with a reason, only with no payments). Payments are
   recorded, never taken. Every change is in `history`.
9. **Expenses.** Anyone with finance or bookings.manage records them (with a receipt upload); `finance.manage`
   approves or sends back, never their own. Managers see their own; finance sees all.
10. **Pay.** Computed from approved timesheets only: regular hours, overtime over the weekly threshold at the business
    multiplier (1.5), the person's hourly rate. Unapproved timesheets are listed, not paid. Finalising locks a
    snapshot. Pay itself happens outside CollabMint.
11. **Visibility.** Managers (`bookings.manage`) see quotes and expenses without `finance.view`; invoices and pay
    need `finance.view`. The Customer Portal sees only its own client's jobs, visits, quotes, invoices and requests.
12. **Demo data.** Harbor & Pine keeps the 8 clients from Batch 1 rather than 6; Grant Dental has portal access.
13. **Not in this batch.** Online payment, drag-and-drop dispatch, signature drawing, and emailing quotes or invoices
    (sending marks them sent).

Answers (2026-12-20): all five D-085 decisions approved as built.

### D-086: Inventory, compliance, analytics, AI, recognition, directory (M4 batch 4, 2026-12-20)

1. **Harbor & Pine is on Business Pro** so Inventory and AI can be demoed; Lumen stays on Starter for the gates.
   Consolidated reporting needs Enterprise: upgrade in `/settings/billing` (mock checkout) to see it.
2. **New permissions** (data, in the role grid): `inventory.view` (staff except contractors), `inventory.manage`
   (owner, admin, manager), `purchasing.approve` (owner, admin, finance), `documents.view` (staff except
   contractors), `documents.manage` (owner, admin, manager). Employees can record stock they use.
3. **Purchase flow is data** (`PURCHASE_FLOW`): pending → approved or rejected (note required) → ordered → received
   (adds the stock); pending or approved → cancelled. Nobody approves their own request.
4. **Documents and compliance are not a switchable module.** Every plan has them. Access levels: everyone,
   managers, finance, owners. A new file is a new version; old versions stay. Certifications remind 30 days
   ahead; documents use their own reminder window. Reminders go to the certificate holder or to the owner.
5. **Analytics data.** A deterministic month of history (attendance, tasks, jobs, expenses) is seeded for
   Harbor & Pine; labour cost treats those days as approved timesheets and applies overtime over the weekly
   threshold at 1.5×. Labour and profitability need `finance.view`.
6. **AI is rule-based in mock mode.** Rota: a coverage gap in the next 7 days becomes a 08:00–16:00 shift for the
   first colleague the schedule rules allow. Summaries: sentences with "?" are questions, "booked/agreed/yes" are
   decisions, "can you/please/need to" are actions. Tasks keep the quote they came from. Reminders come from
   expiring compliance and unordered low stock. Accepting runs the normal API, with its rules.
7. **Recognition.** 100 points a month to give, up to 50 per person per recognition, never to yourself. Points buy
   rewards; a manager approves (never their own); a decline gives the points back.
8. **Directory.** Public, no sign-in, at `/directory`. Businesses opt in from Settings; services come from the
   active catalogue. Six directory-only sample businesses fill it out; Batch 5's marketplace reuses the listing.
9. **Not in this batch.** Barcode scanning, supplier emails, e-signatures for policies, real AI models.

Answers (M4 batch 5 brief): all six D-086 decisions approved as built.

### D-087: Connect Marketplace and cross-suite workflows (M4 batch 5, 2026-12-21)

1. **One marketplace, one profile.** The Connect Marketplace reads the Batch 4 directory listing (description, areas,
   contacts, active services) plus a marketplace profile (categories, visibility, photos, kind, verification). The
   public directory and both suites read the same store; nothing is copied.
2. **Individual staff stay separate.** The camp's verified household-staff listings (MKT-01..03) and household hiring
   are about people, not businesses: they keep their data and move to `/c/[camp]/marketplace/staff` as a tab of the
   one marketplace. Businesses are the Connect Marketplace.
3. **In-app requests need CollabMint.** Providers not on CollabMint (Saffron Table, Bright Path) are contact-only:
   email and phone, nothing shared from the app. Harbor & Pine and Swift Coaches take requests.
4. **Swift Coaches is a new seeded business** (Business Team, owner Yusra Haddad, 3 drivers, 3 vehicles) so the
   provider side of the transport workflow can be demoed. The Transport nav item shows for businesses whose industry is
   Transport.
5. **Consent creates the grant.** Sending a request or linking a route asks for consent to a fixed list of scopes per
   kind (`REQUEST_SCOPES`, `TRANSPORT_SCOPES`); without it the API answers 422 `consent_required`. Grants last a year
   unless revoked. Either side can revoke (source: the authoriser, a household member with `staff.manage` or a camp
   admin; destination: `workspace.manage`). After revocation the provider loses the address and route details, no
   step can be taken (409 `grant_revoked`), and both sides keep the history. The requester can still review and close
   an event budget.
6. **Who sees what.** Providers see the requester's first name and initial (residents), the household name
   (households) or the event (committees); the address only while the grant is active. Requesters see first names of
   assigned staff, never equipment, and only updates the provider marks as shared. A resident's request is private
   to them (not other residents, not camp admins); event vendor requests are shared with coordinators and camp
   admins. Transport providers get stop names, pickup times and rider counts, never names, ages, grades or guardians.
7. **Delegated limits.** A coordinator approves a vendor quote at or below their limit (`connectSpendLimits`: Samir
   AED 2,000) with no Camp Admin step; above it the step is blocked with the reason and a camp admin approves. Camp
   admins have no limit. Approving commits the quote to the event budget.
8. **Moderation.** CampConnect visibility is moderated per camp by camp admins; HomeConnect visibility and
   verification are moderated by CollabMint platform staff, who also see camp reports. Anything never moderated is
   approved. Hidden listings keep their requests and history.
9. **Bus duty is unchanged.** Enrolment, manifests, volunteer duties and notifications stay in CampConnect; the
   provider assigns a driver and a vehicle (not one that is off the road), and those are shared back under the grant.
10. **Business permissions reuse existing keys.** Marketplace requests: `bookings.view` and `bookings.manage`; profile
    and revoking: `workspace.manage`; drivers, vehicles and maintenance: `schedule.manage`.
11. **Not in this batch.** Real payments, provider messaging threads per request (updates cover it), photo uploads
    to storage (photo names only), and rider counts per day.

Answers (M4 batch 6 brief): all six D-087 decisions approved as built.

### D-088: Shared notifications, security, completion (M4 batch 6, 2026-12-21)

1. **One notification module, keyed by tenant.** `notify` (contract, mock, `features/notify`) serves all three apps.
   Inbox, mutes and preferences are stored per suite + tenant + person, and every call resolves membership first (404
   otherwise), so a person never sees another app's or tenant's notifications. Devices belong to the person and are
   listed in every app.
2. **CampConnect keeps NTF-01 and ACC-04.** The camp inbox (real-time, urgent filter, per-item mutes) and its
   preference matrix were already built on the camp notification API, so they stay. From the shared module, the camp
   gets the device list with revoke (ACC-04), the explain-first push flow and the templates and delivery log for camp
   admins (`/c/[camp]/notifications/admin`). HomeConnect and BusinessConnect use the shared inbox and settings.
3. **Push privacy.** Each template has fixed lock-screen text. Templates about children, health or location show only
   a general line ("Bus update from Stephanie"). Bus alerts are seeded only for the people on that ride (families
   with riders, volunteers, personnel and coordinators); the delivery log shows a non-rider as "Not sent".
4. **Permission flow.** "Turn on push" opens an explanation first; only "Continue" asks the browser. Blocked, offline,
   unsupported and "install first" (iOS) each have their own message and a link to `/help/notifications` (public).
5. **Two-step verification.** Required for camp admins, finance officers and platform admins, and for business
   owners, admins and finance and household owners, with 14 days' grace (a reminder on the Security page, no forced
   setup at sign-in, so existing demo logins still work). Anyone enrolled gets the code step after a password or demo
   sign-in (`/mfa`). Demo mode accepts `123456` as the authenticator code; backup codes work once. Required roles
   can't turn it off (409 `mfa_required`). Enforcement on every request is the backend's job (the session token is
   "MFA pending" until verified); the frontend only routes.
6. **Signed file links.** Files open through `SignedFileLink` / `useSignedOpen`: each click asks the server for a
   5-minute signed URL. Used for business compliance, member documents, receipts, payroll receipts, staff
   verification documents, bus approval documents, grocery receipts and committee documents.
7. **Upload scanning.** Every `FileDropzone` upload shows "Scanning for viruses…" after the bytes are sent and stays
   "uploading" for the forms that wait on it, so nothing saves before the scan passes. In demo mode a file name
   containing `eicar` fails the scan. BusinessConnect compliance uses its own simple file picker without the scan step
   (see the known-issue register).
8. **Automation module completed.** BusinessConnect Automation (Business Pro) had no screen. It now lists five
   reminders and follow-ups (booking reminder, quote follow-up, overdue invoice, certificate expiry, review request)
   with on/off and timing. They send through the shared templates and each person's quiet hours. Harbor & Pine has
   the module switched on.
9. **Accessibility review fixes.** Switches, checkboxes and radios get an invisible 44 px hit area on touch screens
   (buttons, tabs and menu items already had it). Two disabled "Parent committee" inputs got linked labels. Muted
   notifications no longer fade their text. Every icon-only button, image, input, select and radio group otherwise
   has an accessible name, and the colour tokens pass AA (muted text 5.9:1 on lavender).

## M4 acceptance demos (Batch 6)

Password `collabmint-demo` for every account. Sign in at `/login`.

| # | Criterion | Account | Steps |
|---|---|---|---|
| 1 | A business creates a standalone workspace and invites employees without any camp | Leila (`leila.rahimi@example.com`, no camp) | `/business/new` → name, industry, plan → Create. Team → Invite → email and role → Send. The workspace has no camp link anywhere. |
| 2 | A user with several memberships switches context without leaking data or permissions | Ama (`ama.osei@birch.example`) | Header switcher → Birch Hollow (resident), Osei household (owner), Harbor & Pine (Marina manager). In Harbor & Pine she sees Marina only, no billing; the household's staff and the camp's residents never appear there. Opening `/business/harbor-pine/settings/billing` shows the permission message. |
| 3 | A delegated coordinator approves vendor quotes within the limit without the Camp Admin | Hassan (`hassan@harborpine.example`), then Samir (`samir.tanaka@alder.example`) | Hassan: Marketplace → CR-2101 → Send quote AED 1,800. Samir: `/c/alder/marketplace?tab=requests` → CR-2101 → Approve quote (no admin step). A quote over AED 2,000 shows the blocked reason. |
| 4 | A household requests services and sees only approved status updates | Adjoa (`adjoa.asante@home.example`) | `/homeconnect/asante-family/services?tab=requests` → CR-2095: only updates Harbor & Pine marked as shared, staff first names only. Hassan's view of the same request shows the internal notes too. |
| 5 | A provider can't see camp member lists or unrelated household data | Hassan | `/c/alder/directory` and `/homeconnect/varga-family` show the neutral "not available" page. CR-2101 shows the event and requester, no member list; Swift Coaches (Yusra) sees rider counts only on `/business/swift-coaches/transport`. |
| 6 | A listing is published selectively to CampConnect and HomeConnect | Hassan, Noor (`noor.haddad@alder.example`), Adjoa | Hassan: Marketplace → Profile → untick HomeConnect → Save. Adjoa's Services no longer lists Harbor & Pine; Noor still sees it at `/c/alder/marketplace`. Saffron Table is CampConnect only. |
| 7 | Schedules prevent configured conflicts and record approved changes | Claire (`claire@harborpine.example`) | Schedule → Add shift for a member already on shift, or over 10 h a day → blocking conflict, can't save. Schedule → Swaps → approve a swap; Schedule → History records who approved it and when. |
| 8 | Quotes, invoices and work orders keep auditable state transitions | Claire or Priyanka (`priyanka@harborpine.example`, code `123456`) | Finance → Quotes → open one → send or accept: the history lists each change. Same on an invoice (send, mark paid, void with reason) and a job (assign, start, complete). |
| 9 | A downgrade enforces entitlements without unapproved deletion | Hassan | Settings → Plan and billing → move to Business Team → confirm the listed features (inventory, AI, automation). Those pages now show the plan gate; the banner says records are kept and exportable until the retention date. Upgrading restores them. |
| 10 | A revoked grant stops future exchange | Adjoa, then Hassan | Adjoa: Integrations → Harbor & Pine weekly clean → Revoke → reason. Status "Revoked", history kept. Hassan: CR-2095 says exchange stopped, the address is hidden, no steps. Petra (`petra.varga@home.example`) shows an already-revoked grant. |

**Agreement demos.**

- **Camp vendor workflow:** criterion 3, then Hassan assigns staff, starts and completes the job, then sends the invoice. Samir verifies, records the payment and closes the event budget.
- **Transportation workflow:** Lucas (`lucas.fernandes@alder.example`): Bus duty → Coordinator → Transport provider → link South loop (consent screen). Yusra (`yusra@swiftcoaches.example`): Transport → assign a driver and vehicle (Minibus 3 is refused while off the road) → log maintenance.
- **Household service requests:** criterion 4. Adjoa sends a new request from Services → Harbor & Pine → Request a quote (consent step).
- **Scoped grants and revocation:** criterion 10. Every grant lists source, destination, scopes, who authorised it, expiry and status, with an audit history. Ama's Osei Integrations page shows the M3 calendar grant.
- **Invoices and status updates across suites:** CR-2101 and CR-2095. Shared updates and invoices show on both sides; internal notes stay with the provider.

**Batch 6 demos.**

- **Notifications:** Adjoa → Notifications: filters, mark all read, mute Services, open an item (deep link). Settings and devices: quiet hours, daily digest (scheduled list updates), explain-first push, revoke "MacBook". Templates and log (owner only). Hassan → Notifications → Templates and log. Stephanie (`stephanie@admin.com`) → `/c/alder/notifications/admin`: the bus alert goes to riders only, and Priya is "Not sent". Priya (`priya.nair@alder.example`, House 305) has no bus alert in her inbox; Noor has it.
- **Two-step verification:** sign in as Priyanka → code step → `123456` or a backup code (`7KQ2-M9XD`). Hassan → Security → Set up → QR code → `123456` → backup codes shown once.
- **Signed links and scanning:** Hassan → Compliance → open a document (a new tab with `?expires=…&sig=…`). Any upload shows "Scanning for viruses…"; a file named `eicar.txt` fails.
- **Automation:** Hassan → Automation → switch on Review request → Timing → 2 days after.

## Frontend completion check (M2, M3, M4; Batch 6)

`npm run check:pending` is clean: every route renders a finished screen.

| Milestone | Status | Notes |
|---|---|---|
| M2 CampConnect | Done | Every screen in screens.md is built. Batch 6 adds two-step verification (ACC-06), the device list (ACC-04), notification templates and log for camp admins, signed file links and upload scanning. |
| M3 HomeConnect | Done | See the M3 checklist above. Batch 6 adds Notifications, Security and the camp calendar shown as a grant (Batch 5). |
| M4 BusinessConnect and Connect | Done | Batches 1 to 5, plus the Automation screen (it was the only module that could be switched on without a screen), Notifications and Security. |
| Cross-suite | Done | One marketplace, grants, workflows (Batch 5); one notification module and one MFA and file-link module (Batch 6). |

Not done (outside frontend scope): committing to the company GitHub, the staging deployment and the Exhibit A mapping stay with the client under the hands-off git rule; real push delivery needs the backend and a VAPID key.

## Known-issue register

| # | Area | Issue | Impact | Workaround or owner |
|---|---|---|---|---|
| K-1 | MFA | The frontend routes to `/mfa` after sign-in but doesn't block other pages until the code is entered. | Mock only; the backend must refuse an "MFA pending" token. | Backend. |
| K-2 | MFA | Demo mode accepts `123456` for any authenticator; real TOTP checking is the backend's. | Demo only. | Backend. |
| K-3 | Notifications | CampConnect has two preference stores: ACC-04 (camp API) and the shared module (used by HomeConnect and BusinessConnect). | Camp preferences don't show in other apps, which is intended per tenant. | Merge when the backend offers one notification service. |
| K-4 | Notifications | Push is mocked: "Turn on push" registers the device without a VAPID key, and nothing is delivered. | No real push in demo. | Set `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and the backend sender. |
| K-5 | Uploads | BusinessConnect compliance uploads use their own file picker without the scanning step. | The scan status isn't shown there. | Move them to `FileDropzone`. |
| K-6 | Files | Signed URLs are made by the mock with an HMAC; the mock file paths don't check the signature. | Demo only. | Backend storage. |
| K-7 | Data | The mock store lives in server memory and resets on restart (`STORE_VERSION` 11). | Demo changes don't persist. | Intended for mock mode. |
| K-8 | Tests | The e2e test for the map still clicks "Reset zoom" (now "Fit to screen", D-061). | One e2e test fails until updated. | Client (no-testing rule). |
| K-9 | Calendar | The camp calendar doesn't show the shared household feed (M3 decision 20). | Visible on the household side only. | Later. |

## D-089 — M4 final fixes (D-088 follow-up)

- D-088 items 2, 3, 4 and 6 approved as built.
- **One notification store:** the camp inbox (`/c/[camp]/notifications`) and preferences (`/c/[camp]/account/notifications`) now use the shared notify module (`NotifyCenter`, `NotifySettings`) like HomeConnect and BusinessConnect. The camp-only NotificationCenter, NotificationMatrix, MuteList, their actions and the account-domain `notificationPreferences`/`mutes` endpoints were removed. The camp bell count reads `notifyInbox`. K-5 is closed.
- **Compliance uploads:** BusinessConnect compliance documents and certifications use the shared FileDropzone ("Scanning for viruses…" before save) and signed links.
- Demo: Noor → `/c/alder/notifications` and Account → Notifications; Hassan → Compliance → Upload a document.
