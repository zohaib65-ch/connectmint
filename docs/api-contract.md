# API contract

What the CollabMint UI needs from the API. **This repo is frontend only:** the backend is built by a separate
team in another repository, and this file is our list for them to compare with their API. Every endpoint the UI
calls is listed with method, path, request, response, errors and the screens that use it.

**Their spec wins.** When the backend team's API docs arrive, we update our types, mock data and the `http`
adapter to match them, and record each difference in testing-and-decisions.md. Until then the UI runs on an
in-process mock adapter that implements this list.

## Mock data and the mock adapter

- The demo data lives in `src/demo-data/` (one file per area; only the mock adapters import it). The adapters live
  in `src/lib/api/mock/` (core) and `src/lib/api/domains/*/mock.ts`: an in-memory store built from that data,
  simulated rules and real-time timers. It runs **in-process**: there are no HTTP routes in this repo. Sign-in,
  uploads (bytes handed over by a Server Action, ticket `putUrl` starts with `mock-upload:`), "Reset demo data" and
  real-time simulation (polled through a Server Action) all happen inside the adapter. Components never import it.
- Responses match the types in this file exactly. The same zod schemas validate mock and real responses, so a
  difference shows up as a contract error, not as a silent bug.
- Every call waits a random 300-800ms. Mutations update the in-memory store, which lives on the server for the
  life of the process and is reset by "Reset demo data" in the top-bar account menu.
- The mock enforces the rules the API will: 401 without a session, 403 for missing permissions, 404 for another
  camp's IDs, 409 for conflicts (full shifts, booked slots, decided approvals, passed cutoffs), 412 for stale
  versions, 422 with field errors, 423 for plan locks, and idempotency-key replays.
- Real-time topics are simulated with timers (bus status, manifest changes, new messages and posts,
  notifications, headcount) through the same client interface as the WebSocket.
- Seed: two camps, Alder Grove (`alder`, Plus plan, Asia/Dubai, AED) and Birch Hollow (`birch`, Starter plan,
  Europe/London, GBP), with houses, households, adults and children, committees, events, budgets, bus terms,
  routes, shifts, manifests, groups, wall posts, maintenance requests, household staff and tasks. Names are
  realistic and varied; no lorem ipsum or placeholder names.
- Each screen spec's "Mock scenarios" bullet lists the situations the seed must contain to exercise its states.
- Development tools in mock mode only: an account switcher (resident, guardian, committee chair, finance officer,
  camp admin, each coordinator type, bus volunteer, household staff, maintenance crew, and a Birch Hollow user),
  a "Demo data" badge in the top bar, and "Reset demo data" and "Switch account" in the account menu.
- Media the backend generates (QR images as `qrImageUrl` or `qrSvg`, PDF map and document previews as
  `previewImageUrl`) are served by the mock from static files in `public/mock/`.

## Conventions

- **Base:** `NEXT_PUBLIC_API_URL` (the external backend, including its version path, for example `…/v1`).
  Server Components and Server Actions call it through the `http` adapter, forwarding the session cookie. Paths
  below omit the base. Real-time uses the WebSocket at `NEXT_PUBLIC_WS_URL`.
- **Tenant scope:** camp-scoped resources live under `/camps/{campId}`. The API returns **404** for any ID that
  belongs to another camp, and **403** when the caller is a member but lacks permission.
- **Auth:** httpOnly session cookie. The frontend calls the API from the server (Server Components and Server
  Actions), forwarding the cookie.
- **Idempotency:** every POST, PATCH, PUT and DELETE accepts `Idempotency-Key: <uuid>`. Replays within 24h return
  the original response. Required (400 without it) on: messages, posts, comments, ticks, Not riding, check-in,
  claims, bookings, approvals, payments, reward redemptions.
- **Concurrency:** versioned records return `version` (integer) and `ETag`. Updates send `If-Match`; a stale
  version returns **412** with the current record in `problem.current`.
- **Conflicts:** business conflicts (shift full, slot booked, already approved) return **409** with a `code` and
  `detail` written for end users.
- **Errors:** RFC 9457 `application/problem+json`:
  ```json
  { "type": "https://api.collabmint.app/problems/shift-full", "title": "Shift is full",
    "status": 409, "code": "shift_full", "detail": "This shift reached its 2 volunteers.",
    "requestId": "req_01H…", "errors": [{ "field": "date", "code": "too_early", "message": "…" }],
    "current": { } }
  ```
- **Pagination:** tables use `?page=&pageSize=` (default 25, max 100) → `{ items: T[], page, pageSize, total }`.
  Chronological feeds (wall, chat, notifications) use `?cursor=&limit=` → `{ items: T[], nextCursor: string | null }`.
  Sort and filters are query parameters mirroring the screen's URL search params.
- **Money:** `{ amountMinor: integer, currency: "ISO-4217" }`. Never floats.
- **Time:** instants as ISO 8601 UTC (`2026-03-03T03:40:00Z`); local calendar dates as `YYYY-MM-DD`; times of day
  as `HH:mm` in the camp time zone, which every camp-scoped response can read from the camp record.
- **Child data:** never in list responses, URLs or query strings. Only `GET /camps/{campId}/households/{id}/children`
  (and the bus enrollment/manifest endpoints for authorised roles) return child names and ages.
- **Rate limits:** **429** with `Retry-After` (seconds).
- **Plan lock / suspension:** **423** with `code: "plan_locked" | "tenant_suspended"` and `feature`.

### Common error codes

| Status | Codes |
| --- | --- |
| 400 | `bad_request`, `idempotency_key_required` |
| 401 | `unauthenticated`, `session_expired` |
| 403 | `forbidden`, `not_verified`, `self_approval_prohibited`, `spending_limit_exceeded`, `out_of_scope`, `delegation_revoked`, `minor_restricted` |
| 404 | `not_found` (also cross-tenant) |
| 409 | `conflict`, `capacity_reached`, `slot_taken`, `shift_full`, `already_decided`, `cutoff_passed`, `duplicate` |
| 412 | `version_mismatch` |
| 422 | `validation_failed` (with `errors[]`) |
| 423 | `plan_locked`, `tenant_suspended` |
| 429 | `rate_limited` |

Below, "Errors" lists only codes specific to that endpoint beyond 401/404/422.

## Auth and session

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| POST | `/auth/sessions` | `{ email, password, remember }` | `204` + session cookie; `{ requiresVerification: boolean }` | 401 `invalid_credentials`, 423 `account_locked`, 429 | AUTH-01 |
| DELETE | `/auth/sessions/current` | — | `204`, cookies cleared | — | ACC-06, TopBar |
| GET | `/auth/sessions` | — | `{ items: Session[] }` (`id, device, ip, location?, lastActiveAt, current`) | — | AUTH-01 |
| DELETE | `/auth/sessions/{sessionId}` | — | `204` | 409 `current_session` | ACC-06 |
| POST | `/auth/password/forgot` | `{ email }` | `202` always (no account enumeration) | 429 | AUTH-02 |
| POST | `/auth/password/reset` | `{ token, password }` | `204` | 410 `token_expired`, 409 `token_used`, 422 weak password | AUTH-03 |
| PUT | `/me/password` | `{ currentPassword, newPassword }` | `204` (other sessions revoked) | 403 `invalid_password` | ACC-06 |
| POST | `/auth/register` | `{ name, email, password, acceptTerms }` | `201 { userId }` + session (unverified) | 409 `email_taken` | AUTH-06 |
| POST | `/auth/verification` | `{ code }` | `204` | 422 `invalid_code`, 410 `code_expired`, 429 | AUTH-07 |
| POST | `/auth/verification/resend` | — | `202` | 429 | AUTH-07 |
| GET | `/invitations/{token}` | — | `{ camp: { name, slug, logoUrl }, invitedEmail (masked), role, household?: { houseNumber }, expiresAt }` | 410 `invitation_expired`, 409 `invitation_used` | AUTH-04 |
| POST | `/invitations/{token}/accept` | `{ name?, password? }` (new user) or `{}` (signed in) | `{ campSlug }` + session | 409 `email_mismatch`, 410 | AUTH-04 |
| POST | `/enrollment-codes/redeem` | `{ code, houseNumber }` | `{ campSlug, status: "pending_verification" \| "active" }` | 404 `invalid_code`, 410 `code_expired`, 409 `code_exhausted` | AUTH-07 |

## Me, memberships, access

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/me` | — | `{ id, name, email, avatarUrl, verified, locale }` | — | ACC-01, TopBar |
| PATCH | `/me` | `{ name?, avatarUploadId?, phone?, bio? }` | `Me` | — | ACC-01 |
| GET | `/me/memberships` | — | `{ items: Membership[] }` — `{ campId, slug, name, logoUrl, brandColor, timeZone, currency, locale, plan, features[], status, roles[] }` | — | AUTH-08, CommunitySwitcher, camp layout |
| GET | `/camps/{campId}/me/access` | — | `Access` (see README.md § Permissions) | — | all camp routes |
| GET | `/camps/{campId}` | — | `Camp` (`id, slug, name, profile, branding, timeZone, currency, locale, plan, features[], status, graceEndsAt?`) | — | camp layout |


> **Request for the backend team (frontend additions, approved by the client, 2026-12-05):**
> - `Membership.household?: { id, houseNumber }`: the caller's household in that camp (MNT-02 "My house").
>   Household staff get none.
> - Verification is per camp (D-065). `Access.flags.isVerifiedAdult` is false while the caller's household in that
>   camp isn't verified. They can still open the camp, but writes that need verification answer
>   `403 not_verified` (wall, maintenance, committee volunteering).
> - Camp plans: the frontend reads `features[]` only. The mock adds a Starter camp (Dune Ridge) and a Premium camp
>   (Elm Crossing) so every plan lock can be seen (D-063).

## Real-time, uploads, notifications

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| POST | `/camps/{campId}/realtime/tickets` | — | `{ ticket, expiresAt, url }` | — | all camp routes |
| WS | `${NEXT_PUBLIC_WS_URL}?camp=&ticket=` | `{ op: "subscribe" \| "unsubscribe", topic, resumeFrom? }` | `{ id, topic, type, version, occurredAt, actor?, data }`; `{ op: "error", topic, code }` for denied topics | `topic_forbidden` | all camp routes |
| POST | `/camps/{campId}/uploads` | `{ purpose, fileName, contentType, size, sha256 }` | `{ uploadId, putUrl, headers, expiresAt, duplicateOf? }` | 422 `type_not_allowed`, `too_large` | any screen with FileDropzone |
| POST | `/camps/{campId}/uploads/{uploadId}/complete` | — | `{ uploadId, status: "scanning" \| "ready" \| "rejected", url? }` | 422 `infected` | any screen with FileDropzone |
| GET | `/camps/{campId}/notifications` | `?cursor&filter=unread\|all\|urgent` | `{ items: Notification[], nextCursor, unreadCount }` | — | NTF-01, NotificationBell |
| POST | `/camps/{campId}/notifications/read` | `{ ids: string[] }` or `{ all: true }` | `{ unreadCount }` | — | NTF-01, NotificationBell |
| GET / PUT | `/camps/{campId}/me/notification-preferences` | `{ categories: { [key]: { inApp, push, email, muted, mentionsOnly? } }, quietHours? }` | same | — | ACC-04 |
| POST | `/me/push-subscriptions` | `{ endpoint, keys: { p256dh, auth } }` | `201` | — | ACC-04 |
| DELETE | `/me/push-subscriptions` | `{ endpoint }` | `204` | — | ACC-04 |
| GET | `/camps/{campId}/search` | `?q&types=people,events,guide,pages` | `{ groups: [{ type, items }] }` (permission-filtered) | — | CommandSearch |

## Staging seed

The backend must load this seed on staging (and be able to reset it) so the 41 acceptance tests pass against
the real API exactly as they do on mock data. Passwords are delivered out of band as `E2E_*` environment
variables, never committed.

### Camps

| Slug | Name | Plan | Time zone | Currency | Notes |
| --- | --- | --- | --- | --- | --- |
| `alder` | Alder Grove | Plus | Asia/Dubai | AED | Main test camp: bus program with an open term, committees, events, budgets, facilities, groups, wall, maintenance, HomeConnect |
| `birch` | Birch Hollow | Plus (downgraded to Starter in test 13) | Europe/London | GBP | Second camp for tenant isolation, branding scope and AI document isolation |

### Test accounts

| Key | Env var prefix | Camp | Roles and data |
| --- | --- | --- | --- |
| `resident` | `E2E_RESIDENT` | alder | Verified adult, guardian of 2 school-age children, household enrolled in bus (AM/PM mix), has a HomeConnect staff member |
| `residentNoBus` | `E2E_RESIDENT_NOBUS` | alder | Verified adult, household with no school-age children |
| `residentDeclined` | `E2E_RESIDENT_DECLINED` | alder | Guardian whose household declined bus for the term |
| `residentB` | `E2E_RESIDENT_B` | birch | Verified adult resident |
| `multiRole` | `E2E_MULTIROLE` | alder | Resident + chair of Social committee + finance officer |
| `chair` | `E2E_CHAIR` | alder | Chair of Children's committee (submits a reimbursement) |
| `finance` | `E2E_FINANCE` | alder | Finance officer |
| `admin` | `E2E_ADMIN` | alder | Camp admin |
| `adminB` | `E2E_ADMIN_B` | birch | Camp admin |
| `socialCoord` | `E2E_SOCIAL_COORD` | alder | Social coordinator, full control, spending limit set |
| `childrenCoord` | `E2E_CHILDREN_COORD` | alder | Children's coordinator, custom permissions |
| `busCoord` | `E2E_BUS_COORD` | alder | Bus duty coordinator, full control |
| `volunteerA` | `E2E_VOLUNTEER_A` | alder | Bus volunteer with an assigned shift and one exemption-free quota |
| `volunteerB` | `E2E_VOLUNTEER_B` | alder | Bus volunteer, eligible for the same open shift as A |
| `staff` | `E2E_STAFF` | alder | Household staff employed by `resident`'s household |
| `crew` | `E2E_CREW` | alder | Maintenance crew with one assigned request |
| `groupOwner` | `E2E_GROUP_OWNER` | alder | Verified adult, owns a private group with a poll |
| `outsider` | `E2E_OUTSIDER` | alder | Verified adult, member of no groups |
| `platform` | `E2E_PLATFORM` | — | Platform admin |

### Seed situations the tests rely on

- A bus shift with exactly one open slot (tests 6, 41) and a shift whose release window has not opened (test 25).
- A pending swap between `volunteerA` and `volunteerB` awaiting coordinator approval (test 7).
- A ride before and one after its Not riding cutoff for `resident`'s children (test 27).
- A facility with one free slot that two residents will race for (test 5).
- A committee budget with allocated, committed and actual amounts, and an event ready for closeout (test 12).
- A Birch Hollow-only document indexed for AI and a Birch Hollow map (tests 11, 38).
- A test email inbox reachable by API for maintenance notifications (test 39).
- A reward earn event with a known idempotency key (test 10).

# Module endpoints

One section per module. The Screens column lists the screen IDs from [screens.md](screens.md) that call each endpoint. Where two modules list the same endpoint, the first definition is canonical (shared report, block and moderation endpoints live under Social wall; the children endpoint under Directory).

## Service-layer method index (Phase 3 batch 1)

How the endpoints below map to `CollabMintApi` methods (`src/lib/api/contract.ts` and `src/lib/api/domains/*`).
Where a built shape differs from the sections below, the built shape is listed here; the backend team's spec
still wins when it arrives.

- **Core:** `signIn` (now takes `remember`, returns `{ token, requiresVerification }`; 423 locked, 429 with
  `Retry-After`, copied into `problem.current.retryAfter` by the http adapter), `notices`, `noticeById`,
  `markNoticeRead`, `rsvpNotice` (PUT …/notices/{id}/rsvp, 409 `rsvp_closed`), `upcoming`
  (GET …/me/upcoming?days=14), `notifications` (cursor, `nextCursor`), `muteNotifications`
  (POST …/me/mutes `{ notificationId, duration: "8h"|"1w"|"forever" }` → `{ id, label, until }`; 409 for safety
  alerts), `realtimeTicket` (POST …/realtime/tickets). Real-time `user:{id}` events: `notification.created`,
  `notifications.read { unreadCount }`; `camp:headcount` updates.
- **Auth (`domains/onboarding`):** `forgotPassword`, `checkResetToken`, `resetPassword`, `register`,
  `verifyEmail`, `resendVerification`, `invitation`, `acceptInvitation`, `checkEnrollmentCode`,
  `redeemEnrollmentCode` (field errors on `code`, `houseNumber`), `pendingMemberships`.
- **Setup (`domains/setup`):** `plans`, `slugAvailability`, `createCamp`, `setupState`, `updateSetupStep`,
  `updatePlannedCommittees`, `publishCamp` (Idempotency-Key reused on retry), `campProfile`, `updateCampProfile`,
  `setupBranding`, `setupUpdateBranding`, `setupAddFacility`, `setupAddPolicy`, `setupSchool`,
  `setupUpdateSchool`, `setupFinanceSettings`, `setupUpdateFinanceSettings`, `setupCreateFiscalYear`,
  `setupAssignableRoles`, `setupInvitations`, `setupInvite`, `setupRevokeInvitation`, `setupEnrollmentCodes`,
  `setupCreateEnrollmentCode`, `setupRevokeEnrollmentCode`, `onboardingState`, `updateOnboardingStep`,
  `onboardingHousehold`, `confirmHousehold`, `onboardingCorrections`, `onboardingRequestCorrection`,
  `welcomeChecklist`, `completeWelcomeItem`, `dismissWelcomeChecklist`. `SetupRequirement` carries a `reason`.
- **Privacy and interests (shared):** `privacySettings` / `updatePrivacySettings` (If-Match, 412),
  `childrenVisibility` / `updateChildrenVisibility`, `interestCatalog`, `myInterests`, `updateMyInterests`
  (422 `unknown_interest`, `too_many` over 30).
- **Account (`domains/account`):** `profile` (GET /me: phone, bio, avatarUrl), `updateProfile` (PATCH /me,
  `avatarUploadId`, null removes), `notificationPreferences` / `updateNotificationPreferences` (categories with
  inApp, push, email, optional mentionsOnly and locked; quietHours; If-Match), `addPushSubscription` /
  `removePushSubscription` (`{ endpoint, p256dh?, auth? }`), `mutes`, `unmute`, `myHousehold`,
  `householdCorrections`, `requestCorrection`, `withdrawCorrection` (409 `already_decided`), `changePassword`
  (403 `invalid_password`; 422 `too_short`, `reused`, `breached`), `authSessions`, `revokeSession` (409
  `current_session`), `revokeOtherSessions`, `leaveCommunity` (409 `last_admin`).
- **Calendar and Explore (`domains/calendar`):** `calendar` (GET …/calendar?from&to&kinds&committeeId&mine;
  422 `range_too_large` over 42 days; items carry `holiday`), `explore`.
- **Camp Guide (`domains/guide`):** `guideCategories`, `guideArticles` (422 `query_too_short`; highlight
  `Range { start, length }`), `guideArticle` (403 audience, 404 draft or other camp), `emergencyContacts`
  (GET …/guide/emergency-contacts → `{ items: { label, phone, note? }[] }`), `guideMapEntry`.
- **Directory (`domains/directory`):** `directoryPeople`, `directoryPerson`, `directoryHouseholds`,
  `directoryHousehold` (`viewer.canViewChildren`), `directoryHouseholdChildren` (no-store; a child's `age` is
  absent when Show age is off), `directoryGroups` (`memberCount` absent for private committees the viewer isn't
  in), `directoryInviteTargets`, `directoryInvite`, `requestIntroduction` (409 `cooldown` with `retryAfter`).
  `PersonCard` carries `blocked[]`.

## Auth and onboarding

Mutations send `Idempotency-Key`; "If-Match" means a stale version returns **412** `version_mismatch`. Setup
endpoints need the camp admin role (403 `forbidden`). No response here contains child data.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| POST | `/auth/password/reset/check` | `{ token }` | `{ expiresAt }` | 404 `invalid_token`, 409 `token_used`, 410 `token_expired` | AUTH-03 |
| POST | `/enrollment-codes/check` | `{ code }` | `{ camp: { name, logoUrl }, requiresHouseNumber, requiresApproval, expiresAt }` | 404 `invalid_code`, 409 `code_exhausted`, 410 `code_expired`, 429 | AUTH-05 |
| GET | `/plans` | — | `{ items: [{ key: "starter"\|"plus"\|"premium"\|"enterprise", name, description, highlights: string[], features: string[], prices: [{ cycle: "monthly"\|"annual", amount: Money }], trialDays, selfServe, contactUrl? }] }` | — | SET-01 |
| GET | `/camps/slug-availability` | `?slug=` | `{ slug, available, suggestion? }` | 422 `invalid_slug` | SET-01 |
| POST | `/camps` | `{ name, slug, timeZone, currency, locale, planKey, billingCycle, firstAdminEmail? (PLT only) }` | `201 { campId, slug, status: "draft", trialEndsAt }` | 403 `not_verified`, `camp_limit_reached`; 409 `slug_taken` (`suggestion`); 422 `plan_not_self_serve` | SET-01 |
| PATCH | `/camps/{campId}/profile` | `{ displayName, tagline, about?, welcomeMessage?, contactEmail, contactPhone?, address? }`, If-Match | `CampProfile & { version }` | 412 | SET-02 |
| GET | `/camps/{campId}/setup` | — | `{ status: "draft"\|"published", steps: { brand, structure, invite: "not_started"\|"complete"\|"skipped" }, requirements: [{ key, label, met, required, href }], counts: { facilities, plannedCommittees, policies, invitationsHeld, enrollmentCodes }, structure: { facilities: [{ id, name, type, status }], plannedCommittees: [{ name, type, visibility }], policies: [{ id, title, category, effectiveDate }], schoolConfigured, financeConfigured }, version }` | 403 | SET-02, SET-03, SET-04, SET-05 |
| PATCH | `/camps/{campId}/setup` | `{ step: "brand"\|"structure"\|"invite", status: "complete"\|"skipped" }`, If-Match | `SetupState` | 412 | SET-02, SET-03, SET-04 |
| PUT | `/camps/{campId}/setup/planned-committees` | `{ items: [{ name, type, visibility: "public"\|"private" }] }` (max 20, names unique), If-Match | `SetupState` | 412, 422 `duplicate_name` | SET-03 |
| POST | `/camps/{campId}/setup/publish` | `{}` | `{ status: "published", publishedAt, invitationsSent, codesActivated }` | 409 `setup_incomplete` (`missing[]`), `already_published`; 423 `tenant_suspended` | SET-05 |
| POST | `/camps/{campId}/policies` | `{ title, category, body, effectiveDate, status: "draft" }` (shared with ADM-11) | `201 Policy` | 423 `plan_locked` (custom category below Enterprise) | SET-03 |
| PATCH | `/camps/{campId}/school` | `{ schools: [{ id?, name, gradeFrom, gradeTo, contactEmail?, website? }], term?: { startDate, endDate } }`, If-Match (shared with ADM-08) | `SchoolProfile & { version }` | 412, 423 `plan_locked` | SET-03 |
| POST | `/camps/{campId}/finance/fiscal-years` | `{ startDate, endDate }` (first year only; shared with finance) | `201 FiscalYear` | 409 `fiscal_year_exists`, 423 `plan_locked` | SET-03 |
| GET | `/camps/{campId}/me/onboarding` | — | `{ steps: { household, privacy, interests: "pending"\|"complete"\|"skipped" }, required: string[], completedAt? }` | — | ONB-01, ONB-02, ONB-03 |
| PATCH | `/camps/{campId}/me/onboarding` | `{ step, status }` | same | 422 `step_required` (skipping a required step) | ONB-01, ONB-02, ONB-03 |
| POST | `/camps/{campId}/me/household/confirm` | `{ version }` | `{ confirmedAt }` | 412 | ONB-01 |
| GET | `/camps/{campId}/me/welcome-checklist` | — | `{ items: [{ key, label, description, href, done, doneAt?, manual }], doneCount, total, dismissed }` | — | ONB-04, HOME-01 |
| POST | `/camps/{campId}/me/welcome-checklist/{itemKey}/complete` | — | `WelcomeChecklist` | 409 `not_manual` | ONB-04 |
| POST | `/camps/{campId}/me/welcome-checklist/dismiss` | — | `WelcomeChecklist` | — | HOME-01 |

Also used, defined elsewhere: cross-cutting auth, `/me`, memberships, uploads; admin `GET/PUT /camps/{campId}/branding`,
`GET /camps/{campId}/roles`, invitations and enrollment codes (`Invitation.status` gains `held` and
`EnrollmentCode` gains `held` and `qrImageUrl`, see AUTH-ONBOARDING-12); facilities `POST /camps/{campId}/facilities`;
finance `GET/PATCH /camps/{campId}/finance/settings`; school `GET /camps/{campId}/school`; account fragment privacy,
children visibility, interests, household and corrections; directory `GET /camps/{campId}/households/{householdId}/children`.
Cross-cutting extensions assumed: `POST /invitations/{token}/accept` 409 `account_exists`; `POST /enrollment-codes/redeem`
409 `member_exists` and 422 on `houseNumber`; `Membership.status` includes `pending_verification`.

## Home, Explore, Calendar, Notifications

No response here contains children's names or ages (these screens are cached offline). Bus items are returned only
to participating households, volunteers and `COO:bus`.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/me/today` | `?date=YYYY-MM-DD` (camp-local, default today) | `{ date, timeZone, items: [{ id, kind: "bus_ride"\|"duty_shift"\|"event"\|"meeting"\|"maintenance_visit", title, startAt, endAt?, href, location?, status?: StatusKey, busId?, direction? }] }` | — | HOME-01 |
| GET | `/camps/{campId}/notices` | `?placement=home&cursor&limit` | `{ items: [{ id, source: "camp"\|"bus"\|"announcement"\|"school", kind: "standard"\|"official"\|"urgent"\|"emergency", title, excerpt, author: { name, roleLabel }, publishedAt, expiresAt?, href, rsvp?: { enabled, myResponse?, deadline? }, readAt? }], nextCursor }` — emergency, urgent, then newest | — | HOME-01 |
| GET | `/camps/{campId}/notices/{noticeId}` | — | `{ id, source, kind, title, body (plain text), author, publishedAt, expiresAt?, attachments: [{ id, name, size, url }], eventId?, rsvp?: { enabled, myResponse?, deadline?, goingCount? }, readAt? }` | 404 (audience mismatch, withdrawn, other camp) | HOME-02 |
| POST | `/camps/{campId}/notices/{noticeId}/read` | — | `204` | — | HOME-02 |
| PUT | `/camps/{campId}/notices/{noticeId}/rsvp` | `{ response: "going"\|"not_going" }`, `Idempotency-Key` required | `{ response, respondedAt, goingCount? }` | 409 `rsvp_closed`, `rsvp_not_enabled` | HOME-02 |
| GET | `/camps/{campId}/me/upcoming` | `?days=14` | `{ obligations: [{ id, kind: "duty_shift"\|"volunteer_shift"\|"meeting"\|"consent_required"\|"rsvp_deadline"\|"task_due"\|"enrollment_deadline"\|"maintenance_visit", title, at, href, status? }], events: [{ id, title, startAt, endAt, venue?, official, myRsvp?: StatusKey, href }] }` | — | HOME-01 |
| GET | `/camps/{campId}/home/summary` | — | `{ quickLinks: [{ key, label, icon, href }] (max 8), headcount: { activeResidents, households, adults, children, updatedAt, version } \| null, map: { versionDate, type: "image"\|"pdf", previewImageUrl, pdfUrl? } \| null, setup?: { status, nextStepHref, plannedCommittees: [{ name, type, visibility }] } }` | — | HOME-01 |
| GET | `/camps/{campId}/explore` | — | `{ sections: [{ key, title, scopeLabel?, tools: [{ key, label, description, icon, href, count?: { value, label }, locked?: { feature, plan } }] }], generatedAt }` | — | EXP-01 |
| GET | `/camps/{campId}/calendar` | `?from&to` (YYYY-MM-DD, max 42 days) `&kinds=event,rsvp,meeting,school,bus_shift,booking,household_task&committeeId&mine` | `{ timeZone, items: [{ id, kind, title, startAt?, endAt?, allDay, date?, endDate?, href, status?, location?, committee?: { id, name }, mine }] }` | 422 `range_too_large` | CAL-01 |

Also used, defined elsewhere: wall `GET/POST /camps/{campId}/wall/posts`; committees `GET /camps/{campId}/committees`;
auth-onboarding welcome checklist; account `POST /camps/{campId}/me/mutes`; cross-cutting notifications, access,
uploads. Real-time payload for `camp:headcount`: the `headcount` object above.

## My Account

Camp-scoped settings under `/camps/{campId}/me`. Child data appears only in `children-visibility` (guardians only,
NetworkOnly, never cached).

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/me/privacy` | — | `{ directoryListed, visibleFields: ("photo"\|"houseNumber"\|"phone"\|"email"\|"bio"\|"interests"\|"householdMembers")[], messagePolicy: "verified_residents"\|"shared_groups"\|"admins_only", version }` | 403 (no household) | ACC-02, ONB-02 |
| PUT | `/camps/{campId}/me/privacy` | same without `version`, If-Match | same | 412 | ACC-02, ONB-02 |
| GET | `/camps/{campId}/me/children-visibility` | — | `{ children: [{ childId, firstName, age, showName, showAge }], version }` | 403 `not_guardian` | ACC-02, ONB-02 |
| PUT | `/camps/{campId}/me/children-visibility` | `{ children: [{ childId, showName, showAge }] }`, If-Match | same | 403, 412, 422 `unknown_child` | ACC-02, ONB-02 |
| GET | `/camps/{campId}/interests` | — | `{ categories: [{ key, label, interests: [{ key, label }] }] }` | — | ACC-03, ONB-03 |
| GET | `/camps/{campId}/me/interests` | — | `{ interestKeys: string[] }` | — | ACC-03, ONB-03 |
| PUT | `/camps/{campId}/me/interests` | `{ interestKeys }` (max 30) | same | 422 `unknown_interest`, `too_many` | ACC-03, ONB-03 |
| GET | `/camps/{campId}/me/household` | — | `{ id, houseNumber, membershipStatus, members: [{ personId, name, avatarUrl?, isGuardian, isMe }] (adults only), hasChildren, confirmedAt?, version }` | 404 (no household) | ACC-05, ONB-01 |
| GET | `/camps/{campId}/me/household/corrections` | — | `{ items: [{ id, field: "house_number"\|"adult_name"\|"phone"\|"membership_status"\|"add_member"\|"remove_member"\|"other", memberId?, requestedValue?, note?, status: "open"\|"approved"\|"rejected"\|"withdrawn", reason?, createdAt, decidedAt? }] }` | — | ACC-05, ONB-01 |
| POST | `/camps/{campId}/me/household/corrections` | `{ field, memberId?, requestedValue?, note? }`, `Idempotency-Key` | `201 Correction` | 409 `duplicate`, 429 | ACC-05, ONB-01 |
| DELETE | `/camps/{campId}/me/household/corrections/{correctionId}` | — | `204` (status `withdrawn`) | 409 `already_decided` | ACC-05 |
| GET | `/camps/{campId}/me/mutes` | — | `{ items: [{ id, targetType, targetId, label, until? }] }` | — | ACC-04 |
| POST | `/camps/{campId}/me/mutes` | `{ targetType: "conversation"\|"group"\|"post"\|"committee"\|"event"\|"bus_channel", targetId, until? }` | `201 Mute` | 409 `safety_unmutable`, `already_muted` | NTF-01 |
| DELETE | `/camps/{campId}/me/mutes/{muteId}` | — | `204` | — | ACC-04 |
| DELETE | `/auth/sessions/others` | — | `{ revoked: integer }` | — | ACC-06 |
| DELETE | `/camps/{campId}/me/membership` | — | `204` | 409 `last_admin`, `cannot_leave` (`detail`) | ACC-07 |

Also used, defined elsewhere: cross-cutting `/me`, memberships, access, uploads, notification preferences, push
subscriptions, sessions, password; directory `GET /camps/{campId}/households/{householdId}/children` (ACC-05, ONB-01).

## Camp Guide and map

Shapes used below:

- `GuideCategory`: `about | policies | contacts | faqs | rules | maps | local_resources`.
- `GuideArticleSummary`: `{ id, slug, title, category: GuideCategory, summary, revisedOn?: "YYYY-MM-DD",
  updatedAt, effectiveFrom?: "YYYY-MM-DD", highlights?: { title?: Range[], summary?: Range[] } }`.
- `Block`: `{ type: "heading", level: 2 | 3, text } | { type: "paragraph", spans: Span[] } | { type: "list",
  ordered, items: Span[][] } | { type: "callout", tone: "info" | "attention", spans: Span[] } | { type: "image",
  uploadId, url, alt, width, height } | { type: "document", documentId, name }`. `Span` is `{ text, bold?,
  italic?, href? }`. `href` is limited to `https:`, `mailto:`, `tel:` and in-app paths.
- `MapVersion`: `{ versionId, type: "pdf" | "image", versionDate: "YYYY-MM-DD", publishedAt, pageCount,
  width?, height?, sizeBytes, sha256, imageUrl?, previewImageUrl?, previewStatus: "ready" | "processing" |
  "failed", fileUrl, description? }`. `imageUrl` is set for image maps, and `previewImageUrl` (page 1) for PDF
  maps. All URLs are camp-scoped paths below, never public URLs.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/guide/categories` | — | `{ items: [{ key: GuideCategory, label, count }] }`. Counts cover only published articles in the caller's audience | — | GDE-01 |
| GET | `/camps/{campId}/guide/articles` | `?q` (2–100 chars) `&category` `&cursor` `&limit` (default 25, max 100) | `{ items: GuideArticleSummary[], nextCursor, total }`. Only published articles in the caller's audience. With `q`, sorted by relevance and `highlights` included | 422 `query_too_short` | GDE-01 |
| GET | `/camps/{campId}/guide/articles/{slug}` | — | `{ id, slug, title, category, revisedOn?, effectiveFrom?, revision?, updatedAt, blocks: Block[], contacts?: [{ id, name, role, phone?, email?, hours? }], faqs?: [{ id, question, answer: Block[] }], related: GuideArticleSummary[] (≤ 3), showMapLink: boolean }` + `ETag` | 403 `forbidden` (audience mismatch); 404 for unpublished, missing or another camp's article | GDE-02 |
| GET | `/camps/{campId}/map` | — | `{ map: MapVersion \| null }`. Only the current published version | — | GDE-01, GDE-02, MAP-01 |
| GET | `/camps/{campId}/map/versions/{versionId}/image` | `?page` (default 1, PDF previews only) | `200` image (`image/webp`, `image/png` or `image/jpeg`), `Cache-Control: private, max-age=86400`, `ETag`. For PDFs, a backend-rendered preview of that page | 404 for an unpublished or another camp's version, or a page out of range; 409 `preview_processing` | MAP-01 |
| GET | `/camps/{campId}/map/versions/{versionId}/file` | — (session cookie; `Range` supported) | `200` binary (`application/pdf`, `image/png`, `image/jpeg` or `image/webp`), `Cache-Control: private, max-age=86400`, `ETag`, `Content-Disposition: inline`. Only the published version is served to non-admins | 404 for an unpublished version or another camp's version | MAP-01 |

Notes:

- None of these endpoints is written to by this module. Content and map writes belong to ADM-08 and ADM-09.
- Our own service worker caches the map record and image endpoints in `cm-<userId>-<campId>-api` (NetworkFirst, 3-second timeout).
  The file is keyed by `versionId`, so republishing never serves a stale file under a new version.

## Directory

Shapes used below:

- `PersonCard`: `{ id, name, avatarUrl?, houseNumber?, memberships: [{ type: "committee" | "group", id, name,
  role? }] (≤ 2), canMessage }`. Only fields the person made visible to the caller. Adults with opt-in profiles
  only. No minors.
- `HouseholdRow`: `{ id, houseNumber, adults: [{ personId?, name?, optedIn }], adultCount, membershipStatus?:
  "active" | "pending_verification" | "moving_out" | "inactive" }`. `membershipStatus` is included only for
  `members.manage` holders on lists. It has no child data and no total member count.
- `BlockedReason`: `{ key, reason }` as in README.md (Architecture).
- Lists are paged with `?page&limit` (default 25, max 100) and return `{ items, page, total }`, so the UI can drive
  `Pagination` from URL search params.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/directory/people` | `?q` (name or house) `&house` `&interest` (repeatable, ≤ 5) `&membership` (`committee:{id}` or `group:{id}`) `&page&limit` | `{ items: PersonCard[], page, total, facets: { interests: [{ key, label }], memberships: [{ type, id, name }] } }` | 403 `forbidden` (STF, CRW) | DIR-01 |
| GET | `/camps/{campId}/directory/people/{personId}` | — | `{ person: { id, name, avatarUrl?, houseNumber?, householdId?, bio?, phone?, email?, memberSince? }, interests?: [{ key, label }], memberships: [...], viewer: { isSelf, canMessage, canInvite, canIntroduce, introductionStatus?: "pending" \| "declined", introductionRetryAfter?, blocked: BlockedReason[] } }` | 404 for opted-out, minor, missing or another camp | DIR-04 |
| GET | `/camps/{campId}/directory/households` | `?q&house&status` (`members.manage` only) `&sort=house\|-house&page&limit` | `{ items: HouseholdRow[], page, total }` | 403 `forbidden` | DIR-02 |
| GET | `/camps/{campId}/directory/households/{householdId}` | — | `{ id, houseNumber, membershipStatus, memberSince?, adults: [{ personId?, name?, avatarUrl?, optedIn, canMessage }], adultCount, viewer: { canViewChildren, isOwnHousehold } }` | 404 | DIR-05 |
| GET | `/camps/{campId}/households/{householdId}/children` | — (`Cache-Control: no-store`) | `{ items: [{ id, firstName, age }] }`. Only children whose guardian approved visibility for the caller's role. Ages in whole years, never a date of birth | 403 `forbidden` (not authorised; the UI hides the section) | DIR-05, EVT-03 |
| GET | `/camps/{campId}/directory/groups` | `?q&kind=group\|committee&category&page&limit` | `{ items: [{ type: "group" \| "committee", id, name, description?, avatarUrl?, category?, visibility: "public" \| "private", memberCount, viewerStatus: "none" \| "member" \| "pending" \| "invited" }], page, total, facets: { categories: [{ key, label }] } }`. Invite-only groups appear only for their members | 403 `forbidden` (non-RES) | DIR-03 |
| GET | `/camps/{campId}/me/invite-targets` | `?forPersonId` | `{ items: [{ type: "group" \| "committee" \| "event", id, name }] }`: groups where the caller is `GAD`, committees with `members.manage`, and the caller's published events | — | DIR-04 |
| POST | `/camps/{campId}/directory/people/{personId}/invites` | `{ targetType: "group" \| "committee" \| "event", targetId, note? (≤ 300) }` + `Idempotency-Key` | `201 { id, status: "sent" }` | 403 `invites_off`, `forbidden` (target not manageable); 409 `member_exists`, `already_invited`; 429 | DIR-04 |
| POST | `/camps/{campId}/introductions` | `{ toPersonId, note (10–300) }` + `Idempotency-Key` | `201 { id, status: "pending" }` | 403 `introductions_off`, `minor_restricted`; 409 `duplicate` (one already pending), `cooldown` (with `retryAfter` date); 429 | DIR-04 |

Uses from other modules:

- `POST /camps/{campId}/reports` (wall module, `ReportDialog`): DIR-04 with `targetType: "profile"`.
- MSG-03 `?to={personId}` (messaging module) for Message.
- Accepting or declining an introduction happens from NTF-01 (notifications). The decision endpoint
  `POST /camps/{campId}/introductions/{id}/decision { decision: "accept" | "decline" }` returning
  `{ conversationId? }` is listed here for that screen: 409 `already_decided`.


> **Request for the backend team (directory and blocking, approved 2026-12-05):**
> - One block list per camp, shared by every module (D-060). `GET /camps/{campId}/me/blocks`, `POST /camps/{campId}/me/blocks`
>   `{ personId }` and `DELETE /camps/{campId}/me/blocks/{personId}`.
>   A block in either direction stops messages, mentions, invitations and introductions. The blocker never sees
>   the other person's posts or comments.
> - `PersonCard.youBlocked: boolean` and `PersonProfile.viewer.youBlocked: boolean`. DIR-04 keeps the profile
>   visible with "You blocked this person" and Unblock.
> - Map image URLs (`imageUrl`, `previewImageUrl`, `pagePreviewUrls[]`, `fileUrl`) are camp-scoped API paths. The
>   browser loads them from the API origin with the session cookie. After a PDF is published,
>   `GET …/map/preview` may answer `409 preview_processing` until the page images are ready.

## Social wall

Shapes used below:

- `Post`: `{ id, kind: "post" | "question" | "poll" | "announcement", author: PersonRef, body, mentions: PersonRef[],
  attachments: [{ id, type: "image" | "video" | "file", url, name, size, width?, height? }], poll?: Poll,
  eventId?, pinned, edited, answerCommentId?, reactions: [{ reaction, count, mine }], commentCount, createdAt,
  updatedAt, version, viewer: { canEdit, canDelete, canModerate, canMessageAuthor } }`.
- `Poll`: `{ question, options: [{ id, label, votes? }], multiple, anonymous, closesAt?, closed, myVote: string[],
  totalVotes? }`. Counts are present only after the caller votes or the poll closes. Voter identities are
  never sent for anonymous polls.
- `Comment`: `{ id, parentId?, author, body, mentions, attachment?, reactions, edited, deleted, replyCount,
  replies?: Comment[] (≤ 3), createdAt, version }`.
- `reaction` is one of `thumbs_up | heart | laugh | wow | sad | thanks` (the client constant).
- Posts and comments by people the caller blocked are left out of every response.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/wall/posts` | `?q&kind=post\|question\|poll\|announcement\|mine&cursor&limit` (default 20) | `{ pinned: Post[] (first page, no q), items: Post[], nextCursor }` | 403 `forbidden` | WAL-01, HOME-01 |
| POST | `/camps/{campId}/wall/posts` | `{ kind, body?, mentions?: personId[], attachmentUploadIds?: string[] (≤ 10), poll?: { question, options: string[] (2–10), multiple, anonymous, closesAt? }, eventId? }` + `Idempotency-Key` (required) | `201 Post` | 403 `not_verified`, `forbidden` (announcement without `notices.send`); 409 `event_not_shareable`; 422; 429 `rate_limited` | WAL-01, HOME-01 |
| GET | `/camps/{campId}/wall/posts/{postId}` | — | `Post` + `ETag` | 404 (missing, removed or another camp) | WAL-02 |
| PATCH | `/camps/{campId}/wall/posts/{postId}` | `{ body?, mentions?, attachmentUploadIds? }` + `If-Match` | `Post` | 403; 409 `poll_has_votes` (option edits); 412 | WAL-01, WAL-02 |
| DELETE | `/camps/{campId}/wall/posts/{postId}` | `{ reason? }` (required for moderators removing others' posts) + `If-Match` | `204` | 403 | WAL-01, WAL-02 |
| POST | `/camps/{campId}/wall/posts/{postId}/pin` | — | `Post` | 403; 409 `pin_limit` | WAL-01, WAL-02 |
| DELETE | `/camps/{campId}/wall/posts/{postId}/pin` | — | `Post` | 403 | WAL-01, WAL-02 |
| PUT | `/camps/{campId}/wall/posts/{postId}/reactions/{reaction}` | — + `Idempotency-Key` | `{ reactions }` | 422 `unknown_reaction` | WAL-01, WAL-02 |
| DELETE | `/camps/{campId}/wall/posts/{postId}/reactions/{reaction}` | — | `{ reactions }` | — | WAL-01, WAL-02 |
| PUT | `/camps/{campId}/wall/posts/{postId}/poll/vote` | `{ optionIds: string[] }` + `Idempotency-Key` | `Poll` | 409 `poll_closed`; 422 `too_many_options` | WAL-01, WAL-02 |
| POST | `/camps/{campId}/wall/posts/{postId}/poll/close` | — | `Poll` | 403; 409 `already_closed` | WAL-01, WAL-02 |
| POST | `/camps/{campId}/wall/posts/{postId}/answer` | `{ commentId }` | `Post` | 403 (not the question author); 409 `not_a_question` | WAL-02 |
| DELETE | `/camps/{campId}/wall/posts/{postId}/answer` | — | `Post` | 403 | WAL-02 |
| GET | `/camps/{campId}/wall/posts/{postId}/comments` | `?cursor&limit` (default 20) | `{ items: Comment[], nextCursor, total }` | 404 | WAL-02 |
| GET | `/camps/{campId}/wall/comments/{commentId}/replies` | `?cursor&limit` | `{ items: Comment[], nextCursor }` | 404 | WAL-02 |
| POST | `/camps/{campId}/wall/posts/{postId}/comments` | `{ body?, parentId?, mentions?, attachmentUploadId? }` + `Idempotency-Key` (required) | `201 Comment` | 403 `not_verified`; 409 `post_removed`; 422; 429 | WAL-02 |
| PATCH | `/camps/{campId}/wall/comments/{commentId}` | `{ body, mentions? }` + `If-Match` | `Comment` | 403; 412 | WAL-02 |
| DELETE | `/camps/{campId}/wall/comments/{commentId}` | `{ reason? }` + `If-Match` | `204` | 403 | WAL-02 |
| PUT | `/camps/{campId}/wall/comments/{commentId}/reactions/{reaction}` | — + `Idempotency-Key` | `{ reactions }` | 422 | WAL-02 |
| DELETE | `/camps/{campId}/wall/comments/{commentId}/reactions/{reaction}` | — | `{ reactions }` | — | WAL-02 |
| GET | `/camps/{campId}/wall/mention-candidates` | `?q` (≥ 1 char) | `{ items: PersonRef[] (≤ 8) }`. Adults with wall access only, never minors or people who blocked the caller | — | WAL-01, WAL-02 |
| POST | `/camps/{campId}/reports` | `{ targetType: "wall_post" \| "wall_comment" \| "group_message" \| "feedback_idea" \| "feedback_comment" \| "profile", targetId, category: "spam" \| "harassment" \| "inappropriate" \| "misinformation" \| "safety" \| "other", details? (≤ 1000) }` + `Idempotency-Key` | `201 { id }` | 409 `duplicate` (caller already reported it); 429 | WAL-01, WAL-02, DIR-04, groups and feedback screens |
| GET | `/camps/{campId}/me/blocks` | — | `{ items: [{ person: PersonRef, blockedAt }] }` | — | WAL-01 |
| POST | `/camps/{campId}/me/blocks` | `{ personId }` + `Idempotency-Key` | `201` | 409 `duplicate`; 422 `cannot_block_self` | WAL-01, WAL-02 |
| DELETE | `/camps/{campId}/me/blocks/{personId}` | — | `204` | — | WAL-01 |
| GET | `/camps/{campId}/moderation/items` | `?status=open\|resolved&source=wall\|groups\|feedback\|directory_profile&category&safety=true&sort=-reportCount\|firstReportedAt\|-firstReportedAt&page&limit` | `{ items: [{ id, source, targetType, targetId, excerpt, author: PersonRef, reportCount, categories[], safety, firstReportedAt, status: "open" \| "kept" \| "removed" \| "escalated", contentState }], page, total, counts: { open, resolved } }` | 403 `forbidden` | WAL-03 |
| GET | `/camps/{campId}/moderation/items/{itemId}` | — | `{ ...item, content: { body, attachments }` (the reported item only; never surrounding group messages)`, reports: [{ reporter: PersonRef, category, details?, createdAt }], history: AuditEntry[], version, viewer: { canEscalate, canReopen } }` + `ETag` | 403; 404 | WAL-03 |
| POST | `/camps/{campId}/moderation/items/{itemId}/decision` | `{ action: "keep" \| "remove" \| "escalate", reason (5–500), notifyAuthor? }` + `If-Match` + `Idempotency-Key` | `{ item, history }` | 403 `forbidden`, `delegation_revoked`; 409 `already_decided`; 412 | WAL-03 |
| POST | `/camps/{campId}/moderation/items/{itemId}/reopen` | `{ reason }` + `Idempotency-Key` | `{ item, history }` | 403 (ADM only); 409 `already_open` | WAL-03 |

> **Request for the backend team:** reports with `targetType: "profile"` (from DIR-04) should land in the moderation queue with a new `source: "directory_profile"`, shown as "Directory profile" in WAL-03. The mock already does this (decision D-059). Approved by the client on 2026-12-05.

Uses from other modules:

- `GET /camps/{campId}/events/{eventId}` (events): the shared event card and `?shareEvent=`.
- `POST /camps/{campId}/uploads` and `/uploads/{uploadId}/complete` (cross-cutting): attachments.
- Realtime topic `wall` (README.md (Architecture)): `post.created`, `post.updated`, `post.deleted`, `post.pinned`,
  `post.unpinned`, `comment.created`, `comment.updated`, `comment.deleted`, `comment.count`, `reaction.changed`,
  `poll.updated`.


> **Request for the backend team (Idempotency-Key):** `POST` wall posts and comments accept `Idempotency-Key`, and
> an offline outbox replay sends the original key.

## Committees

Paths are relative to `NEXT_PUBLIC_API_URL`, and `{c}` stands for `/camps/{campId}/committees/{committeeId}`. Every mutation
accepts `Idempotency-Key`. Versioned records (committee, member, project, task, meeting, agenda, attendance,
minutes, action item, opportunity) return `version` and `ETag`, and their updates need `If-Match`. A stale
version returns `412 version_mismatch` with `current`. Committee responses never contain household details, child
data or contact fields beyond what each person's privacy settings allow. Budget figures appear only when the camp
has the `finance` feature and the caller has `finance.view` in scope. Otherwise the `budget` key is absent, never
zeroed.

Shared shapes:
- `PersonRef` = `{ id, name, avatarUrl, houseNumber? }` (`houseNumber` only when the person's directory privacy
  allows it).
- `Money` = `{ amountMinor, currency }`.
- `CommitteeSummary` = `{ id, name, type, description, icon: { kind: "icon", key } | { kind: "logo", url }, visibility, status, chair: PersonRef, memberCount?, parent?: { id, name }, myMembership: { status: "none" | "pending" | "invited" | "member", role?, invitationId? } }`.
  `memberCount` is omitted on private committees for non-members.
- `Committee` = `CommitteeSummary` + `{ coChair?, treasurer?, goals: string[], meetingSchedule?: { recurrence, startTime, durationMinutes, place? }, subcommittees: { id, name }[], budget?: { fiscalYear, allocated, committed, actual, available }, conversationId?, documentsFolderId?, version }`.
  Non-members get the summary fields plus `coChair`, and for public committees also `goals` and
  `meetingSchedule`.
- `Member` = `{ membershipId, person: PersonRef, role: "chair" | "co_chair" | "treasurer" | "member" | "invited", joinedAt?, invitationId?, version }`.
- `Project` = `{ id, title, description?, status: "not_started" | "in_progress" | "blocked" | "completed" | "archived", priority: "low" | "medium" | "high", owners: PersonRef[], deadline?: "YYYY-MM-DD", taskCounts: { done, total }, dependsOn: { id, title, status }[], neededBy: { id, title, status }[], updatedAt, version }`.
- `Task` = `{ id, title, assignee?: PersonRef, dueDate?, done, doneAt?, doneBy?, createdBy, version }`.
- `Meeting` = `{ id, title, startsAt, endsAt, place?, onlineUrl?, status: "scheduled" | "completed" | "cancelled", cancelReason?, agendaCount, attendance?: { present, apologies, absent }, minutesStatus: "none" | "draft" | "approved", openActionItems }`.
- `Opportunity` = `{ id, title, description?, date, startTime, endTime, place, needed, filled, signUps: PersonRef[], mySignUp: boolean, status: "open" | "full" | "cancelled" | "past", version }`.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/committees` | `?q&type=<csv>&visibility&status=<csv>&membership=mine&parentless=true&can=<permissionKey>&cursor&limit` (`can`, for example `event.create`, returns only committees where the caller holds that key, through a committee-scoped or camp-wide grant) | `{ items: CommitteeSummary[], nextCursor }`. Archived committees are excluded unless `status` includes `archived` | — | COM-01, COM-02, COM-04; EVT-02 (`can=event.create`) |
| POST | `/camps/{campId}/committees` | `{ name, type, description, icon: { kind: "icon", key } \| { kind: "logo", uploadId }, visibility, parentCommitteeId?, chairId, coChairId?, treasurerId?, initialMemberIds?: string[], goals?: string[], meetingSchedule?, budget?: Money }` (`budget` only with `finance.allocate` and the `finance` feature) | `201 Committee` | 403 `forbidden`, `out_of_scope` (type outside a coordinator's area), `not_verified` (officer not a verified adult); 409 `name_taken`; 422 `officer_duplicate`, `parent_not_allowed`, `budget_exceeds_unallocated`; 423 `plan_locked` (budget sent without `finance`) | COM-02 |
| GET | `/camps/{campId}/committees/member-candidates` | `?q&committeeId?&limit` (with `committeeId`: excludes current members and pending invitees) | `{ items: PersonRef[] }`. Verified adult residents only, privacy-filtered, never minors | — | COM-02, COM-04, COM-05, COM-10 |
| GET | `{c}` | — | `Committee` (role-filtered as above) | — | COM-03, COM-04, COM-05, COM-06, COM-07, COM-08, COM-09, COM-10, COM-11, COM-12 |
| PATCH | `{c}` | `If-Match`. Any `POST` field except `initialMemberIds`, plus `status?: "active" \| "paused" \| "archived"` and `statusReason?` (required when `status` changes) | `Committee` | 403 `forbidden`, `out_of_scope`, `chair_assign_forbidden` (chair change without `committee.chair.assign`), `unarchive_admin_only`; 409 `name_taken`, `has_subcommittees`; 412; 422; 423 `plan_locked` | COM-04 |
| GET | `{c}/dashboard` | — | `{ counts: { members, openProjects, overdueTasks, upcomingEvents }, nextMeeting?: Meeting }` | 403 (non-member of a private committee) | COM-03 |
| GET | `{c}/activity` | `?cursor&limit` | `{ items: { id, type, actor: PersonRef, summary, link: { kind, id }, occurredAt }[], nextCursor }` | 403 | COM-03 |
| POST | `{c}/join` | — | `201 Member` | 403 `not_verified`, `private_committee`; 409 `member_exists`, `committee_paused` | COM-01, COM-03 |
| POST | `{c}/leave` | — | `204` | 409 `last_chair` | COM-03, COM-05 |
| POST | `{c}/membership-requests` | `{ message? }` (max 500) | `201 { requestId, status: "pending", createdAt }` | 403 `not_verified`; 409 `request_pending`, `already_member`, `committee_paused` | COM-01, COM-03 |
| DELETE | `{c}/membership-requests/mine` | — | `204` | 409 `already_decided` | COM-01, COM-03 |
| GET | `{c}/membership-requests` | `?status=pending\|decided&cursor` | `{ items: { id, person: PersonRef, message?, createdAt, status, decidedBy?, decidedAt?, reason? }[], nextCursor, total }` | 403 (needs `members.manage` in scope) | COM-05 |
| POST | `{c}/membership-requests/{requestId}/decision` | `{ decision: "approve" \| "decline", reason? }` (Idempotency-Key required) | `{ request, member?: Member }` | 403; 409 `already_decided`, `committee_paused` | COM-05 |
| POST | `{c}/invitations` | `{ personIds: string[] (1–50), message? }` | `201 { invited: Member[], skipped: { personId, reason: "already_member" \| "already_invited" \| "not_eligible" }[] }` | 403; 409 `committee_paused` | COM-05 |
| DELETE | `{c}/invitations/{invitationId}` | — | `204` | 409 `already_decided` | COM-05 |
| POST | `{c}/invitations/{invitationId}/response` | `{ accept: boolean }` (invitee only) | `{ myMembership }` | 403 (not the invitee); 409 `already_decided`; 410 `invitation_expired` | COM-01, COM-03 |
| GET | `{c}/members` | `?q&role&cursor&limit` | `{ items: Member[], nextCursor, total }` | 403 (non-members, except public-committee member names in the summary) | COM-05, COM-06, COM-07, COM-09 |
| PATCH | `{c}/members/{membershipId}` | `If-Match`. `{ role: "chair" \| "co_chair" \| "treasurer" \| "member", replaceExisting?: boolean }` | `{ member: Member, displaced?: Member }` | 403 `chair_assign_forbidden`; 409 `role_taken` (held and `replaceExisting` not set), `last_chair`; 412 | COM-05 |
| DELETE | `{c}/members/{membershipId}` | `{ reason }` (5–300) | `204` | 403; 409 `last_chair` | COM-05 |
| GET | `{c}/audit` | `?category=membership\|projects\|meetings\|volunteers&cursor` | `{ items: AuditEntry[], nextCursor }` (`{ id, actor, action, before?, after?, reason?, occurredAt }`) | 403 (needs `members.manage` in scope for `membership`) | COM-05 |
| GET | `{c}/projects` | `?q&status=<csv>&priority&ownerId&deadline=overdue\|week\|none&archived=true&cursor&limit` | `{ items: Project[], nextCursor, total }` | 403 | COM-06, COM-07 |
| POST | `{c}/projects` | `{ title, description?, priority, ownerIds: string[] (1–5), deadline?, dependsOnIds?: string[] }` | `201 Project` | 403; 409 `committee_paused`; 422 `dependency_cycle`, `owner_not_member` | COM-03, COM-06 |
| GET | `{c}/projects/{projectId}` | — | `Project & { tasks: Task[], createdBy: PersonRef, createdAt }` | 403 | COM-07 |
| PATCH | `{c}/projects/{projectId}` | `If-Match`. `{ title?, description?, priority?, ownerIds?, deadline?, dependsOnIds?, status?: "not_started" \| "in_progress" }` | `Project` | 403; 412; 422 `dependency_cycle` | COM-06, COM-07 |
| POST | `{c}/projects/{projectId}/complete` | `If-Match` | `Project` | 403; 409 `dependencies_incomplete` (`detail` names them), `tasks_open`, `already_completed`; 412 | COM-06, COM-07 |
| POST | `{c}/projects/{projectId}/archive` | `If-Match` | `Project` | 403; 409 `project_in_progress` | COM-06, COM-07 |
| POST | `{c}/projects/{projectId}/restore` | `If-Match` | `Project` | 403; 409 `committee_archived` | COM-06, COM-07 |
| GET | `{c}/projects/{projectId}/activity` | `?cursor` | `{ items: AuditEntry[], nextCursor }` | 403 | COM-07 |
| POST | `{c}/projects/{projectId}/tasks` | `{ title, assigneeId?, dueDate? }` | `201 Task` | 403; 409 `project_closed`; 422 `due_after_deadline` | COM-07 |
| PATCH | `{c}/projects/{projectId}/tasks/{taskId}` | `If-Match`. `{ title?, assigneeId?, dueDate? }` | `Task` | 403; 412; 422 `due_after_deadline` | COM-07 |
| DELETE | `{c}/projects/{projectId}/tasks/{taskId}` | — | `204` | 403; 409 `project_closed` | COM-07 |
| PUT | `{c}/projects/{projectId}/tasks/{taskId}/completion` | `{ done: boolean, clientTimestamp }` (Idempotency-Key required; queued offline) | `Task` | 403 (not the assignee, an owner or a manager); 409 `project_closed`, `task_deleted` | COM-07 |
| GET | `{c}/meetings` | `?range=upcoming\|past&cursor&limit` | `{ items: Meeting[], nextCursor }` | 403 | COM-08 |
| POST | `{c}/meetings` | `{ title, date, startTime, endTime, place?, onlineUrl?, agenda?: { title }[], note? }` (local date and times in the camp time zone) | `201 Meeting` (members notified) | 403; 409 `committee_paused`; 422 `end_before_start`, `in_past`, `place_required` | COM-03, COM-08 |
| GET | `{c}/meetings/{meetingId}` | — | `Meeting & { agenda: { id, title, presenter?, minutes?, notes? }[], agendaVersion, attendance: { membershipId, person, status: "present" \| "apologies" \| "absent" \| "unrecorded" }[], attendanceVersion, minutes: { status, body?, version, approvedBy?, approvedAt?, addenda: { id, body, author, createdAt }[] }, actionItems: ActionItem[] }` | 403 | COM-09 |
| PATCH | `{c}/meetings/{meetingId}` | `If-Match`. `{ title?, date?, startTime?, endTime?, place?, onlineUrl? }` | `Meeting` (members notified on time changes) | 403; 409 `meeting_cancelled`, `meeting_completed`; 412; 422 | COM-08 |
| POST | `{c}/meetings/{meetingId}/cancel` | `{ reason }` | `Meeting` | 403; 409 `meeting_completed`, `meeting_cancelled` | COM-08 |
| PUT | `{c}/meetings/{meetingId}/agenda` | `If-Match` (agendaVersion). `{ items: { id?, title, presenterId?, minutes?, notes? }[] }` (max 20) | `{ agenda, agendaVersion }` | 403; 409 `meeting_completed`; 412 | COM-09 |
| PUT | `{c}/meetings/{meetingId}/attendance` | `If-Match` (attendanceVersion). `{ entries: { membershipId, status }[] }` | `{ attendance, attendanceVersion }` | 403; 409 `attendance_not_open` (before the meeting day), `meeting_cancelled`; 412 | COM-09 |
| PUT | `{c}/meetings/{meetingId}/minutes` | `If-Match`. `{ body }` (max 20,000) | `minutes` (status `draft`) | 403; 409 `minutes_approved`; 412 | COM-09 |
| POST | `{c}/meetings/{meetingId}/minutes/approve` | `If-Match` (Idempotency-Key required) | `minutes` (status `approved`, immutable) | 403 (needs `committee.minutes.approve`); 409 `already_decided`, `minutes_empty`, `meeting_not_started`; 412 | COM-09 |
| POST | `{c}/meetings/{meetingId}/minutes/addenda` | `{ body }` (5–2,000) | `201 { id, body, author, createdAt }` | 403; 409 `minutes_not_approved` | COM-09 |
| POST | `{c}/meetings/{meetingId}/action-items` | `{ title, assigneeId, dueDate? }` | `201 ActionItem` (`{ id, meetingId, title, assignee, dueDate?, done, version }`) | 403; 422 `due_before_meeting` | COM-09 |
| GET | `{c}/action-items` | `?status=open\|done&assigneeId&cursor` | `{ items: (ActionItem & { meeting: { id, title, startsAt } })[], nextCursor }` | 403 | COM-08 |
| PATCH | `{c}/action-items/{itemId}` | `If-Match`. `{ title?, assigneeId?, dueDate? }` | `ActionItem` | 403; 412 | COM-09 |
| PUT | `{c}/action-items/{itemId}/completion` | `{ done: boolean, clientTimestamp }` (Idempotency-Key required) | `ActionItem` | 403 | COM-09 |
| GET | `{c}/volunteer-opportunities` | `?range=upcoming\|past&cursor&limit` | `{ items: Opportunity[], nextCursor }` | 403 | COM-10 |
| POST | `{c}/volunteer-opportunities` | `{ title, description?, date, startTime, endTime, place, needed }` | `201 Opportunity` | 403; 409 `committee_paused`; 422 `end_before_start` | COM-10 |
| PATCH | `{c}/volunteer-opportunities/{opportunityId}` | `If-Match`. Same fields, all optional | `Opportunity` | 403; 409 `needed_below_signups`; 412 | COM-10 |
| POST | `{c}/volunteer-opportunities/{opportunityId}/cancel` | `{ reason }` | `Opportunity` (signed-up people notified) | 403; 409 `already_past` | COM-10 |
| POST | `{c}/volunteer-opportunities/{opportunityId}/sign-ups` | `{ personId? }` (omitted: yourself; set: needs `committee.manage`) (Idempotency-Key required) | `201 Opportunity` | 403 `not_verified`; 409 `capacity_reached`, `time_conflict`, `already_signed_up`, `opportunity_closed` | COM-10 |
| DELETE | `{c}/volunteer-opportunities/{opportunityId}/sign-ups/mine` | — | `204` | 409 `already_started` | COM-10 |
| PUT | `{c}/volunteer-opportunities/{opportunityId}/attendance` | `If-Match`. `{ entries: { personId, attended: boolean, hoursQuarter: integer }[] }` (`hoursQuarter` = hours times 4, 1–96) | `Opportunity & { attendance }` (hours verified, audited) | 403; 409 `not_past`; 412 | COM-10 |
| GET | `{c}/volunteers` | `?fiscalYear&q&cursor&limit` | `{ items: { person: PersonRef, opportunities: integer, verifiedHoursQuarter: integer, lastVolunteeredOn }[], nextCursor, total }` | 403 | COM-10 |
| GET | `{c}/reports` | `?fiscalYear` | `{ fiscalYear, members: { now, joined, left, removed }, meetings: { held, averageAttendancePercent }, projects: { completed, open, overdue, byPriority }, events: { held, items: { id, title, date, attendees, status }[] }, volunteers: { people, verifiedHoursQuarter }, budget?: { allocated, committed, actual, available }, trends?: { month, attendancePercent, volunteerHoursQuarter }[] }`. `trends` only with `reports.advanced`; `budget` as above | 403 (needs `reports.view` in scope) | COM-11 |
| POST | `{c}/reports/exports` | `{ fiscalYear, format: "csv" }` | `{ downloadUrl, expiresAt }` (no household or child data) | 403; 423 `plan_locked` (`reports.advanced`) | COM-11 |
| GET | `{c}/documents-folder` | — | `{ folderId, minutesFolderId, canManage }` | 403 (non-members) | COM-12 |

Uses from other modules (not owned here):
- Events: `GET /camps/{campId}/events?committeeId=&status=` (event history and upcoming events, including those
  shared from linked committees; COM-03, COM-10, COM-11). "New event" links to EVT-02 `?committeeId=`.
  `GET /camps/{campId}/events/{eventId}` for `volunteerRoles[]`, which COM-10 shows read-only. Event volunteer
  sign-ups (`POST` and `DELETE /camps/{campId}/events/{eventId}/volunteer-roles/{roleId}/signups[/me]`) are owned
  by events and happen on EVT-03. Committee opportunities above are never linked to an event.
- Documents: `GET /camps/{campId}/documents/folders/{folderId}` and the folder, upload, version, share and archive
  endpoints defined with DOC-01 to DOC-03, called with the committee's `folderId`.
- Finance: links to FIN-01, FIN-04, FIN-06 and FIN-11 only. No finance endpoint is called from these screens.
- Cross-cutting (api-contract.md): `POST /camps/{campId}/uploads`, `POST /camps/{campId}/uploads/{uploadId}/complete`
  (`purpose: committee_logo`), `GET /camps/{campId}/me/access`.


### Requests for the backend team (committees and meetings, approved 2026-12-05)

The frontend uses these fields and endpoints. The mock implements all of them.

- **`Committee.viewer`:** `role` (`chair | co_chair | secretary | treasurer | member | none`), `isMember`, `canManage`,
  `canManageMembers`, `canAssignChair`, `canEdit`, `canUnarchive`, `canViewBudget`, `canAllocateBudget`,
  `canRequestFunds`, `canCreateEvent`, `canDraftMinutes`, `canApproveMinutes`. Screens use these flags, not
  `/me/access`, for committee rights.
- **Secretary role (D-064):** `Committee.secretary?: PersonRef`, and `secretaryId` on create and edit. The secretary
  drafts minutes (`canDraftMinutes`). Only the chair or co-chair approves them (`canApproveMinutes`).
- **Committee fields:** `Committee.budgetPlanLocked?: boolean` (true when the camp lacks `finance`, so the budget
  card shows the plan lock). `GET /camps/{campId}/committees` also returns `total` and `canCreate`.
- **New endpoint:** `GET /camps/{campId}/committees/form-options?committeeId=`. It returns the allowed types, parent
  committees, the people list, budget rights and the unallocated amount.
- **Projects and tasks:** `Project.canEdit`, `Project.stage?` (the board column a blocked project stays in),
  `Task.canTick` and `Task.canEdit`.
- **Invitations and dashboard:** skipped invitations include `name`. `CommitteeDashboard.upcomingEvents[]` is
  `{ id, title, startsAt, place?, hostedBy }`.
- **Meetings viewer:** every meetings, volunteers, reports and documents read returns `viewer: { isMember, role,
  canManage, canDraftMinutes, canApproveMinutes, canManageDocuments, canViewReports, committeeName,
  committeeStatus, personId }`.
- **Meetings responses:** `GET {c}/meetings` adds `schedule` and `total`. `GET {c}/meetings/{id}` adds
  `attendanceOpen`, `started`, `members` and `attendanceSummary`.
- **Volunteers and reports:** `GET {c}/volunteers` and `GET {c}/reports` add `fiscalYears[]`. Reports add
  `byPriority` rows. Report trends and CSV export need `reports.advanced` (Premium).
- **Logo uploads:** they use purpose `committee_logo`. The mock accepts `logo` until the upload purposes include it.

Committees mock methods: committees, committeeFormOptions, committeeCandidates, createCommittee, committee,
updateCommittee, committeeDashboard, committeeActivity, joinCommittee, leaveCommittee,
requestCommitteeMembership, cancelCommitteeRequest, committeeMembershipRequests, decideCommitteeRequest,
inviteCommitteeMembers, cancelCommitteeInvitation, respondCommitteeInvitation, committeeMembers,
assignCommitteeRole, removeCommitteeMember, committeeAudit, committeeProjects, createCommitteeProject,
committeeProject, updateCommitteeProject, transitionCommitteeProject, committeeProjectActivity,
createCommitteeTask, updateCommitteeTask, deleteCommitteeTask, setCommitteeTaskDone.

Meetings mock methods: committeeMeetings, scheduleCommitteeMeeting, rescheduleCommitteeMeeting,
cancelCommitteeMeeting, committeeMeeting, saveMeetingAgenda, saveMeetingAttendance, saveMeetingMinutes,
approveMeetingMinutes, addMinutesAddendum, addMeetingActionItem, committeeActionItems, completeActionItem,
volunteerOpportunities, createVolunteerOpportunity, updateVolunteerOpportunity, cancelVolunteerOpportunity,
signUpVolunteer, withdrawVolunteer, recordVolunteerHours, committeeVolunteers, committeeMemberCandidates,
committeeEventVolunteerRoles, committeeReport, exportCommitteeReport, committeeDocuments,
uploadCommitteeDocument, createCommitteeFolder, deleteCommitteeDocument.

## Events

Shapes used below:

- `EventStatus`: `draft | committee_review | parallel_review | in_revision | approved | published | completed |
  financial_closeout | archived | cancelled`.
- `Stage`: `{ key: "committee" | "finance" | "facility", state: "not_started" | "in_review" | "approved" |
  "returned" | "skipped", skipReason?, decisions: [{ committeeId?, reviewer: PersonRef, decision: "approve" |
  "return", comment?, decidedAt }] }`.
- `EventSummary`: `{ id, title, status, startsAt, endsAt, venue: { type: "facility" | "other", facilityId?, name },
  hostedBy: { type: "committee" | "camp", id?, name }, official, capacity?, placesLeft?, registrationOpen,
  viewerRegistration?: { id, status } }`. It has no attendee names.
- `Event`: `EventSummary` plus `{ description, audience: "camp" | "residents" | "committee", coHostCommitteeIds[],
  registrationRequired, waitlistEnabled, registrationClosesAt?, consentRequired, consentText?, consentVersion?,
  budget?: { requested: Money, purpose, reserved?: Money, allocation?: { id, name }, state: "none" | "reserved" |
  "released" }, volunteerRoles: [{ id, name, places, filled, viewerSignedUp }], stages: Stage[], round, ownerId,
  closeout?: { reconciled: boolean }, viewer: { isOwner, canEdit, reviewableStages[], registrationId? }, version }`.
- `Registration`: `{ id, eventId, householdId, houseNumber, status: "confirmed" | "waitlisted" | "cancelled",
  waitlistPosition?, attendees: [{ attendeeId, personId, kind: "adult" | "child" }], party: { adults, children },
  consentAcceptedAt?, version }`. Attendees carry IDs only, never child names.
- `RegistrationRow`: `{ id, householdId, houseNumber, registrant: PersonRef, party: { adults, children }, status,
  waitlistPosition?, consent: "given" | "missing" | "not_required", checkedIn: { count, total }, createdAt }`.
- `Money`: `{ amountMinor, currency }`.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/events` | `?scope=upcoming\|mine\|managing&from&to&committeeId&status&q&registrationOpen&cursor&limit` | `{ items: EventSummary[], nextCursor }`. The list is filtered by audience; `managing` returns only events the caller owns or can review | — | EVT-01, COM-03, COM-04, COM-10 |
| POST | `/camps/{campId}/events` | `EventInput` (all fields optional except `title`; money as `Money` in the camp currency) | `201 Event` (`status: "draft"`) | 403 `forbidden`, `out_of_scope` (no `event.create` for `hostedBy`), 423 `plan_locked` (budget or facility venue without the feature) | EVT-02 |
| GET | `/camps/{campId}/events/{eventId}` | — | `Event` + `ETag` | 403 `forbidden` (audience mismatch) | EVT-03, EVT-04, EVT-06, EVT-07, WAL-01, WAL-02 |
| PATCH | `/camps/{campId}/events/{eventId}` | `Partial<EventInput>`; `If-Match` | `Event` | 403 `forbidden`, 409 `event_locked` (not `draft` / `in_revision`), 412 `version_mismatch`, 423 `plan_locked` | EVT-02, EVT-04 |
| DELETE | `/camps/{campId}/events/{eventId}` | `If-Match` | `204` | 403 `forbidden`, 409 `event_locked` (not a never-submitted draft) | EVT-04 |
| POST | `/camps/{campId}/events/venue-check` | `{ facilityId, startsAt, endsAt, excludeEventId? }` | `{ conflicts: [{ kind: "booking" \| "event" \| "block", label, startsAt, endsAt, confirmed }] }`. It is a read-only check and needs no `Idempotency-Key` | 423 `plan_locked` (`facilities`) | EVT-02, EVT-04 |
| POST | `/camps/{campId}/events/{eventId}/submit` | `If-Match` | `Event` (`committee_review`, or the first non-skipped stage) | 403 `forbidden`, 409 `event_locked`, `slot_taken`, 412, 422 `validation_failed` (incomplete fields in `errors[]`) | EVT-02, EVT-04 |
| POST | `/camps/{campId}/events/{eventId}/withdraw` | `If-Match` | `Event` (`draft`) | 403 `forbidden`, 409 `not_in_review`, 412 | EVT-05 |
| POST | `/camps/{campId}/events/{eventId}/publish` | `{ mode: "approved" \| "direct" }`; `If-Match` | `Event` (`published`). Direct mode also reserves the budget and confirms the facility booking | 403 `forbidden`, `out_of_scope`, `spending_limit_exceeded`, `delegation_revoked`; 409 `not_approved`, `slot_taken`, `insufficient_budget`, `event_locked`; 412 | EVT-02, EVT-04, EVT-05 |
| POST | `/camps/{campId}/events/{eventId}/reviews/{stage}/decision` | `{ decision: "approve" \| "return", comment? }` (comment required for `return`, ≤ 2,000 chars); `If-Match`; `stage` = `committee` \| `finance` \| `facility` | `Event` (next status; `approved` reserves the budget and confirms the booking; `return` → `in_revision` and releases holds) | 403 `forbidden`, `self_approval_prohibited`, `delegation_revoked`; 409 `already_decided`, `stage_not_active`, `insufficient_budget` (finance approve), `slot_taken` (facility approve); 412 | EVT-05 |
| GET | `/camps/{campId}/events/{eventId}/approval` | `?historyCursor` | `{ status, rounds: [{ round, submittedAt, submittedBy: PersonRef, stages: Stage[] }], budget?: Event["budget"], facilityHold?: { facilityId, name, startsAt, endsAt, state: "tentative" \| "booked" \| "released" }, closeout?: { reconciled, reconcileUrl? }, history: AuditEntry[], historyNextCursor }` | 403 `forbidden` | EVT-05 |
| POST | `/camps/{campId}/events/{eventId}/complete` | `If-Match` | `Event` (`completed`) | 403, 409 `not_ended`, `invalid_transition`, 412 | EVT-05 |
| POST | `/camps/{campId}/events/{eventId}/closeout/start` | `If-Match` | `Event` (`financial_closeout`) | 403 `forbidden`, 409 `invalid_transition`, `no_budget`, 412, 423 `plan_locked` | EVT-05 |
| POST | `/camps/{campId}/events/{eventId}/closeout/finish` | `If-Match` | `Event` (`archived`; unused reservation released) | 403 `forbidden`, 409 `closeout_unreconciled`, `invalid_transition`, 412 | EVT-05 |
| POST | `/camps/{campId}/events/{eventId}/archive` | `If-Match` | `Event` (`archived`) | 403, 409 `invalid_transition` (budget present → closeout required), 412 | EVT-05 |
| POST | `/camps/{campId}/events/{eventId}/cancel` | `{ reason }` (10–500 chars); `If-Match` | `Event` (`cancelled`; registrants notified, reservation and booking released, tickets invalidated) | 403 `forbidden`, 409 `invalid_transition`, 412 | EVT-05 |
| GET | `/camps/{campId}/events/{eventId}/registrations/me` | — | `{ registration: Registration \| null, eligibleAttendees: { adults: [{ personId, name }], childIds: string[] } }`. Child names are fetched from the children endpoint | 403 `forbidden` | EVT-03 |
| POST | `/camps/{campId}/events/{eventId}/registrations` | `{ attendeePersonIds: string[], joinWaitlist: boolean, consent?: { accepted: true, consentVersion } }`; `Idempotency-Key` required | `201 Registration` (`confirmed` or `waitlisted`) | 403 `forbidden`, `not_in_household`; 409 `capacity_reached` (`detail` + `placesLeft`), `registration_closed`, `already_registered`, `event_cancelled`; 422 `consent_required`, `consent_outdated` | EVT-03 |
| PATCH | `/camps/{campId}/events/{eventId}/registrations/{registrationId}` | `{ attendeePersonIds }`; `If-Match`; `Idempotency-Key` required | `Registration` | 403 `not_in_household`, 409 `capacity_reached`, `registration_closed`, 412 | EVT-03 |
| POST | `/camps/{campId}/events/{eventId}/registrations/{registrationId}/cancel` | `{ reason? }` (required when the caller isn't the registrant household); `Idempotency-Key` required | `Registration` (`cancelled`; the waitlist is promoted server-side) | 403 `forbidden`, 409 `already_cancelled`, `event_started` | EVT-03, EVT-07 |
| GET | `/camps/{campId}/events/{eventId}/registrations` | `?status=confirmed\|waitlisted\|cancelled&q&checkedIn&consent&hasChildren&sort&page&limit` | `{ items: RegistrationRow[], page, total, counts: { confirmedPeople, confirmedHouseholds, waitlistedPeople, checkedInPeople, placesLeft } }` | 403 `forbidden` (needs `event.checkin`, `CCH`, `ADM` or `COO` in scope) | EVT-06, EVT-07 |
| GET | `/camps/{campId}/events/{eventId}/registrations/{registrationId}/participants` | — | `{ items: [{ attendeeId, kind, name \| null, nameHidden: boolean, age? (children, when authorised), consent, checkIn?: { id, at, by: PersonRef } }] }`. It is filtered by `event.checkin` and guardian visibility, sent with `Cache-Control: no-store`, and never cached by our service worker | 403 `forbidden` | EVT-06, EVT-07 |
| POST | `/camps/{campId}/events/{eventId}/check-ins` | `{ ticketToken }` or `{ registrationId, attendeeIds: string[] }`; `Idempotency-Key` required | `{ registration: RegistrationRow, checkedIn: [{ attendeeId, checkInId, at }] }` | 403 `forbidden`; 404 `ticket_invalid` (shown inline); 409 `already_checked_in` (with `current` check-in), `ticket_wrong_event` (`detail` names the event), `registration_cancelled`, `registration_waitlisted`, `event_cancelled` | EVT-06 |
| DELETE | `/camps/{campId}/events/{eventId}/check-ins/{checkInId}` | `Idempotency-Key` | `204` | 403 `forbidden`, 409 `undo_window_closed` | EVT-06 |
| POST | `/camps/{campId}/events/{eventId}/volunteer-roles/{roleId}/signups` | `{}`; `Idempotency-Key` required | `201 { roleId, filled, places }` | 403 `forbidden`, `not_verified`; 409 `slot_full`, `already_signed_up`, `event_started` | EVT-03, COM-10 |
| DELETE | `/camps/{campId}/events/{eventId}/volunteer-roles/{roleId}/signups/me` | `Idempotency-Key` | `204` | 409 `event_started` | EVT-03, COM-10 |
| GET | `/camps/{campId}/tickets/{registrationId}` | — | `{ registrationId, ticketToken \| null (null unless confirmed), qrImageUrl \| null, qrSvg \| null (backend-generated QR of `ticketToken`; null unless confirmed), status, waitlistPosition?, event: { id, title, startsAt, endsAt, venueName, status }, houseNumber, party: { adults, children }, checkedInAt?, updatedAt }`. It has no attendee names, and `ticketToken` is opaque and holds no personal data | 403 `forbidden` (not the registrant household) | EVT-08 |

`EventInput`: `{ title, description, hostedBy: { type, id? }, coHostCommitteeIds[], audience, startsAt, endsAt,
venue: { type: "facility", facilityId } | { type: "other", location }, registrationRequired, capacity?,
waitlistEnabled, registrationClosesAt?, consentRequired, consentText?, budget?: { requested: Money, purpose },
volunteerRoles: [{ id?, name, places }] }`. `startsAt`/`endsAt` are UTC instants built from the camp-zone date
and time fields.

Uses from other modules:

- `GET /camps/{campId}/households/{householdId}/children`: directory module. Provides child names and ages for the
  registrant's own household in Add family (EVT-03).
- `GET /camps/{campId}/committees?can=event.create`: committees module. Provides "Hosted by" options and
  filter options (EVT-01, EVT-02, EVT-04).
- `GET /camps/{campId}/facilities`: facilities module. Provides venue options (EVT-02, EVT-04).

## Finance

Plus plan: every endpoint returns `423 plan_locked` (`feature: "finance"`) on Starter; trends also need
`reports.advanced` (Premium). All amounts are `Money` = `{ amountMinor: integer, currency: "ISO-4217" }`; base
currency equivalents are computed by the server and returned as `baseAmount`. Exchange rates are decimal
**strings** (`"3.6725"`, ≤ 8 decimal places), never floats. Every mutation requires `Idempotency-Key`
(400 `idempotency_key_required` without it) and is never queued offline. Versioned records (`FiscalYear`,
`Allocation`, `Request`, `Expense`, `Receipt`, `FinanceSettings`, `ApprovalRule`) return `version` + `ETag`;
updates and money movements on them send `If-Match` (412 `version_mismatch` with `problem.current`). Committee-
scoped callers (CCH, COO) receive only rows for committees in their scope; anyone without a finance grant gets
403, including group admins (test 19). Records from another camp return 404.

Shared shapes:
- `Balances` = `{ allocated, committed, actual, available }` (all `Money` in base currency; `available =
  allocated − committed − actual`, computed server-side).
- `FiscalYear` = `{ id, name, startDate, endDate, status: "open"|"closing"|"closed", baseCurrency, version }`.
- `Allocation` = `{ id, fiscalYearId, committee: { id, name }, name, notes?, balances: Balances, lowBalance,
  overBudget, version }`.
- `RouteStep` = `{ index, approverRole: "committee_treasurer"|"committee_chair"|"finance_officer"|"camp_admin"|
  "coordinator", required: 1-3, status: "pending"|"current"|"approved"|"rejected"|"changes_requested",
  approvals: [{ by: { id, name }, decision, comment?, at }] }`.
- `Request` = `{ id, reference, type: "spending"|"reimbursement", status: "draft"|"submitted"|"in_review"|
  "changes_requested"|"approved"|"rejected"|"withdrawn"|"partially_paid"|"paid", title, description, amount,
  baseAmount?, rate?: { value: string, effectiveOn }, committee: { id, name }, allocation: { id, name },
  payee, neededBy?, event?: { id, title }, submittedBy: { id, name }, submittedAt?, route: RouteStep[],
  receipts: ReceiptSummary[], impact?: { availableNow, availableAfter }, allowedActions: ("approve"|"reject"|
  "request_changes"|"edit"|"submit"|"withdraw"|"record_payment"|"comment")[], blockedActions: [{ action, code,
  reason }], expenseId?, paid?, outstanding?, latestChangeRequest?: { by, comment, at }, version }`.
- `ReceiptSummary` = `{ id, fileName, contentType, thumbnailUrl?, fileUrl (signed URL of the original image or PDF; frontend request), previewImageUrl? (page 1 image for PDFs), vendor, receiptDate, amount, status:
  "needs_review"|"reviewed"|"rejected", duplicate?: { ofReceiptId, reason?, matchedOn: "file"|"details" } }`.
- `Expense` = `{ id, reference, description, committee, allocation, source: { type: "request"|"event"|"direct",
  id?, reference? }, vendor, dueDate?, status: "committed"|"partially_paid"|"paid"|"partially_refunded"|
  "refunded"|"cancelled", committed, paid, refunded, outstanding, baseAmounts: { committed, paid, refunded,
  outstanding }, payments: Payment[], refunds: Refund[], receipts: ReceiptSummary[], cancellation?: { by, reason,
  at, released }, fiscalYearId, version }`.
- `Payment` = `{ id, amount, baseAmount, rate?, paidOn, method: "bank_transfer"|"card"|"cash"|"cheque"|"other",
  reference?, receiptId?, recordedBy, recordedAt, reversed: boolean, reversalEntryId? }`;
  `Refund` = `{ id, amount, baseAmount, refundedOn, reason, recordedBy, recordedAt, reversed }`.
- `AuditEntry` = `{ id, occurredAt, actor: { id, name }, action, entityType: "allocation"|"transfer"|"request"|
  "expense"|"payment"|"refund"|"cancellation"|"receipt"|"rollover"|"settings"|"rule"|"reconciliation",
  entityId, entityReference?, amountChange?: Money, before?, after?, reason?, requestId, reversible: boolean,
  reversalBlockedReason?, reversedBy?: { entryId, at }, reversalOf?: entryId }`.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/finance/fiscal-years` | — | `{ items: FiscalYear[] }` (newest first) | 403 `forbidden` | FIN-01, FIN-06, FIN-07, FIN-11 |
| GET | `/camps/{campId}/finance/summary` | `?fiscalYearId&committeeId?` (CCH and COO must pass a committee in scope) | `{ fiscalYear: FiscalYear, totals: Balances, rows: Allocation[], subtotals: [{ committeeId, balances }] }` | 403 `forbidden`, `out_of_scope` | FIN-01, FIN-06 |
| GET | `/camps/{campId}/finance/me/limits` | — | `{ canRequest, requestScopes: [{ committee: { id, name } }], spendingLimit?: { limit, used, remaining, periodStart, periodEnd, delegationId }, approvalLimit?: Money, prohibitSelfApproval, requireReceiptsForReimbursement }` | — | FIN-04 |
| GET | `/camps/{campId}/finance/allocations` | `?fiscalYearId&committeeId?` | `{ items: Allocation[] }` | 403 | FIN-04, FIN-06, FIN-07 |
| POST | `/camps/{campId}/finance/allocations` | `{ fiscalYearId, committeeId, name, amount, notes? }` (base currency) | `201 Allocation` | 403 `forbidden`; 409 `duplicate`, `fiscal_year_closed` | FIN-06 |
| POST | `/camps/{campId}/finance/allocations/{allocationId}/adjustments` | `{ direction: "increase"\|"decrease", amount, reason }` + `If-Match` | `Allocation` + `auditEntryId` | 403; 409 `below_spent` (`detail` carries the max decrease), `fiscal_year_closed`; 412 | FIN-06 |
| POST | `/camps/{campId}/finance/allocations/transfers` | `{ fromAllocationId, toAllocationId, amount, reason }` | `{ from: Allocation, to: Allocation, auditEntryId }` | 403; 409 `insufficient_funds`, `fiscal_year_closed`; 422 `same_allocation` | FIN-06 |
| POST | `/camps/{campId}/finance/fiscal-years/{fiscalYearId}/rollover/preview` | `{}` | `{ nextYear: { name, startDate, endDate, baseCurrency }, allocations: [{ allocationId, committee, name, balances }], movingCommitments: [{ expenseId, reference, outstanding }], movingRequests: [{ requestId, reference, amount }], warnings: [{ code: "receipts_unreviewed"\|"requests_undecided", count }], previewVersion }` | 403; 409 `rollover_in_progress`, `fiscal_year_closed` | FIN-06 |
| POST | `/camps/{campId}/finance/fiscal-years/{fiscalYearId}/rollover` | `{ previewVersion, confirmName, allocations: [{ allocationId, copy: boolean, carryOver: "none"\|"all"\|"custom", carryOverAmount? }] }` | `{ closedYear: FiscalYear, openedYear: FiscalYear }` | 403; 409 `rollover_in_progress`, `version_mismatch` (preview stale); 422 `confirm_name_mismatch`, `carry_over_exceeds_available` | FIN-06 |
| GET | `/camps/{campId}/finance/approvals` | `?view=mine\|pending\|decided&type&committeeId&minAmount&maxAmount&submittedFrom&submittedTo&cursor&limit` (`pending` needs FIN or ADM; amounts in base minor units) | `{ items: [Request summary: { id, reference, type, title, committee, submittedBy, amount, baseAmount, currentStep, waitingSince, status, canDecide, cannotDecideReason? }], nextCursor, total }` | 403 `forbidden` | FIN-01, FIN-02 |
| GET | `/camps/{campId}/finance/requests` | `?q&mine&status&type&committeeId&cursor&limit` | `{ items: Request summary[], nextCursor }` | 403 | FIN-05 |
| POST | `/camps/{campId}/finance/requests/preview` | `{ type, committeeId, allocationId, amount }` | `{ route: RouteStep[], availableNow, availableAfter, baseAmount?, warnings: [{ code: "would_overdraw"\|"self_excluded"\|"no_rule_fallback"\|"above_spending_limit", message }] }` | 403 `out_of_scope`; 409 `rate_missing` | FIN-04 |
| POST | `/camps/{campId}/finance/requests` | `{ type, committeeId, allocationId, title, description, amount, payee?, neededBy?, eventId?, receiptIds: string[], submit: boolean }` | `201 Request` | 403 `forbidden`, `out_of_scope`, `spending_limit_exceeded`, `delegation_revoked`; 409 `fiscal_year_closed`, `rate_missing`; 422 `receipts_required` | FIN-04 |
| GET | `/camps/{campId}/finance/requests/{requestId}` | — | `Request` (submitter, approvers on its route, FIN, ADM only) | 403 | FIN-03, FIN-04 |
| PATCH | `/camps/{campId}/finance/requests/{requestId}` | Any create field except `type` + `If-Match`; only in `draft` or `changes_requested`, by the submitter | `Request` | 403 `forbidden`, `spending_limit_exceeded`; 409 `conflict` (not editable in this status); 412 | FIN-04 |
| POST | `/camps/{campId}/finance/requests/{requestId}/submit` | `{}` + `If-Match` | `Request` (status `submitted`, route computed) | 403 `spending_limit_exceeded`, `delegation_revoked`; 409 `fiscal_year_closed`, `rate_missing`; 412; 422 `receipts_required` | FIN-03, FIN-04 |
| POST | `/camps/{campId}/finance/requests/{requestId}/withdraw` | `{}` + `If-Match` | `Request` (status `withdrawn`) | 403; 409 `already_decided` (an approval is recorded); 412 | FIN-03 |
| POST | `/camps/{campId}/finance/requests/{requestId}/decisions` | `{ decision: "approve"\|"reject"\|"request_changes", comment? }` (`comment` required for reject and request_changes) + `If-Match` | `Request` (route and status updated; on final approval `expenseId` set and funds committed) | 403 `forbidden`, `self_approval_prohibited`, `spending_limit_exceeded` (above approval limit), `delegation_revoked`; 409 `already_decided` (`detail` names who and what), `insufficient_funds` (`detail` names the shortfall), `fiscal_year_closed`, `rate_missing`; 412 | FIN-03 |
| GET | `/camps/{campId}/finance/requests/{requestId}/comments` | `?cursor` | `{ items: [{ id, author: { id, name, avatarUrl }, body, createdAt }], nextCursor }` | 403 | FIN-03 |
| POST | `/camps/{campId}/finance/requests/{requestId}/comments` | `{ body }` (≤ 2000 characters) | `201 Comment` | 403 | FIN-03 |
| GET | `/camps/{campId}/finance/receipts` | `?status=needs_review\|reviewed\|rejected&linked=true\|false&duplicate=true&mine&q&cursor&limit` (non-FIN callers get own receipts only) | `{ items: Receipt[], nextCursor, total }`; `Receipt` = `ReceiptSummary` + `{ previewImageUrl? (backend image of page 1 for PDFs), currency, taxAmount?, receiptNumber?, notes?, uploadedBy, uploadedAt, links: [{ id, targetType: "request"\|"expense", targetId, reference }], review?: { outcome, by, at, reason? }, supportsPayment: boolean, url, version }` | 403 | FIN-05, FIN-08 |
| POST | `/camps/{campId}/finance/receipts` | `{ uploadId, vendor, receiptDate, amount, taxAmount?, receiptNumber?, notes?, duplicateReason? }` | `201 Receipt` + `possibleDuplicates: [{ receiptId, vendor, receiptDate, amount, linkedReference? }]` | 409 `duplicate` (identical file kept without `duplicateReason`); 422 `upload_not_ready`, `type_not_allowed`, `too_large` | FIN-04, FIN-05 |
| GET | `/camps/{campId}/finance/receipts/{receiptId}` | — | `Receipt` + `possibleDuplicates` | 403 | FIN-05 |
| PATCH | `/camps/{campId}/finance/receipts/{receiptId}` | Metadata fields + `If-Match` (uploader while `needs_review`; FIN/ADM before reviewed) | `Receipt` | 403; 409 `conflict` (already reviewed); 412 | FIN-05 |
| DELETE | `/camps/{campId}/finance/receipts/{receiptId}` | — (uploader; unlinked and not reviewed only) | `204` | 403; 409 `conflict` (linked or reviewed) | FIN-05 |
| POST | `/camps/{campId}/finance/receipts/{receiptId}/review` | `{ outcome: "reviewed"\|"rejected", reason? }` (reason required for rejected) + `If-Match` | `Receipt` | 403 `forbidden`, `self_approval_prohibited`; 409 `already_decided`; 412 | FIN-05 |
| POST | `/camps/{campId}/finance/receipts/{receiptId}/links` | `{ targetType: "request"\|"expense", targetId }` | `201 { linkId, receipt: Receipt }` | 403; 409 `duplicate` (already linked to that target), `fiscal_year_closed` | FIN-05, FIN-08 |
| DELETE | `/camps/{campId}/finance/receipts/{receiptId}/links/{linkId}` | — | `204` | 403; 409 `conflict` (`code: "supports_payment"` in `detail`) | FIN-05 |
| GET | `/camps/{campId}/finance/expenses` | `?fiscalYearId&status&committeeId&source&currency&from&to&q&cursor&limit` | `{ items: Expense summary[], nextCursor, total, totals: { committed, paid, outstanding } }` (base currency) | 403 | FIN-05, FIN-07 |
| POST | `/camps/{campId}/finance/expenses` | `{ allocationId, description, vendor, amount, dueDate?, receiptIds? }` | `201 Expense` (status `committed`) | 403; 409 `insufficient_funds`, `fiscal_year_closed`, `rate_missing` | FIN-07 |
| GET | `/camps/{campId}/finance/expenses/{expenseId}` | — | `Expense` (FIN, ADM; CCH of the committee gets the same shape read-only) | 403 | FIN-07, FIN-08 |
| POST | `/camps/{campId}/finance/expenses/{expenseId}/payments` | `{ amount, paidOn, method, reference?, receiptId? }` + `If-Match` | `201 { payment: Payment, expense: Expense, auditEntryId }` | 403 `forbidden`, `self_approval_prohibited` (payer is the reimbursement submitter); 409 `exceeds_outstanding`, `already_cancelled`, `fiscal_year_closed`, `rate_missing`; 412 | FIN-03, FIN-08, FIN-09 |
| POST | `/camps/{campId}/finance/expenses/{expenseId}/refunds` | `{ amount, refundedOn, reason }` + `If-Match` | `201 { refund: Refund, expense: Expense, auditEntryId }` | 403; 409 `exceeds_paid`, `fiscal_year_closed`, `rate_missing`; 412 | FIN-08 |
| POST | `/camps/{campId}/finance/expenses/{expenseId}/cancellation` | `{ reason }` + `If-Match` | `{ expense: Expense, released: Money, auditEntryId }` | 403; 409 `already_cancelled`, `conflict` (fully paid), `fiscal_year_closed`; 412 | FIN-08 |
| GET | `/camps/{campId}/finance/reimbursements` | `?status=awaiting_approval\|ready_to_pay\|paid\|all&mine&committeeId&cursor&limit` | `{ items: [{ requestId, reference, submittedBy, committee, amount, paid, outstanding, submittedAt, status, expenseId?, canPay, cannotPayReason? }], nextCursor, total }` | 403 | FIN-09 |
| GET | `/camps/{campId}/finance/audit` | `?fiscalYearId&entityType&entityId&actorId&action&from&to&cursor&limit` (submitters may read entries for their own request only) | `{ items: AuditEntry[], nextCursor }` | 403 | FIN-03, FIN-05, FIN-08, FIN-10 |
| GET | `/camps/{campId}/finance/audit/{entryId}` | — | `AuditEntry` | 403 | FIN-10 |
| POST | `/camps/{campId}/finance/audit/{entryId}/reversal` | `{ reason }` (10–500 characters) | `201 { reversal: AuditEntry, original: AuditEntry }` | 403 `forbidden`, `self_approval_prohibited`; 409 `already_reversed`, `not_reversible`, `conflict` (dependent entries), `fiscal_year_closed` | FIN-10 |
| GET | `/camps/{campId}/finance/reports/budget-vs-actual` | `?fiscalYearId&committeeId?&groupBy=committee\|category` | `{ rows: [{ key, label, balances: Balances, variance: Money, percentUsed: integer (basis points) }], totals: Balances }` | 403 | FIN-11 |
| GET | `/camps/{campId}/finance/reports/trends` | `?fiscalYearId&committeeId?` | `{ months: [{ month: "YYYY-MM", series: [{ committeeId, label, actual: Money }] }] }` | 403; 423 `plan_locked` (`feature: "reports.advanced"`) | FIN-11 |
| GET | `/camps/{campId}/finance/reconciliation` | `?fiscalYearId&scope=camp\|committee\|event&scopeId?` | `{ scope, checks: [{ key: "commitments_resolved"\|"actuals_match"\|"reimbursements_paid"\|"receipts_reviewed"\|"exchange_variance", passed: boolean, detail }], totals: { committedAtApproval, paid, refunded, cancelled, outstanding, exchangeVariance }, blockingItems: [{ type: "commitment"\|"reimbursement"\|"receipt", id, reference, amount?, fix }], signOff?: { by, at, note? }, reconciliationVersion }` | 403 `forbidden`, `out_of_scope` | FIN-11 |
| POST | `/camps/{campId}/finance/reconciliation/sign-off` | `{ fiscalYearId, scope, scopeId?, note?, reconciliationVersion }` | `201 { signOff, reconciliation }` | 403; 409 `reconciliation_blocked` (items outstanding or version stale), `conflict` (already signed off) | FIN-11 |
| POST | `/camps/{campId}/finance/exports` | `{ kind: "summary"\|"audit"\|"budget_vs_actual"\|"reconciliation"\|"trends", format: "csv"\|"pdf", fiscalYearId, committeeId?, scope?, scopeId?, filters? }` | `202 { exportId, status: "queued" }` | 403; 423 `plan_locked` (trends) | FIN-01, FIN-10, FIN-11 |
| GET | `/camps/{campId}/finance/exports/{exportId}` | — | `{ exportId, status: "queued"\|"running"\|"ready"\|"failed", url?, expiresAt?, error? }` | 403 | FIN-01, FIN-10, FIN-11 |
| GET | `/camps/{campId}/finance/exchange-rates/quote` | `?from&to&amountMinor&date=YYYY-MM-DD` | `{ amount: Money, converted: Money, rate: string, effectiveOn }` | 409 `rate_missing` | FIN-04, FIN-08, FIN-09 |
| GET | `/camps/{campId}/finance/settings` | — | `FinanceSettings` = `{ baseCurrency, enabledCurrencies: string[], currenciesInUse: string[], policy: { prohibitSelfApproval, requireReceiptsForReimbursement }, version }` | 403 | FIN-12 |
| PATCH | `/camps/{campId}/finance/settings` | `{ enabledCurrencies?, policy? }` + `If-Match` | `FinanceSettings` | 403; 409 `currency_in_use`; 412; 422 `base_currency_required` | FIN-12 |
| GET | `/camps/{campId}/finance/exchange-rates` | `?currency&cursor&limit` | `{ items: [{ id, currency, baseCurrency, rate: string, effectiveOn, source?, addedBy, addedAt, used: boolean, supersededBy? }], nextCursor }` | 403 | FIN-12 |
| POST | `/camps/{campId}/finance/exchange-rates` | `{ currency, rate: string, effectiveOn, source? }` | `201 ExchangeRate` | 403; 409 `duplicate` (used rate on that date); 422 `invalid_rate` | FIN-12 |
| GET | `/camps/{campId}/finance/approval-rules` | — | `{ items: [{ id, name, position, appliesTo: ("spending"\|"reimbursement")[], committeeIds: string[], minAmount, maxAmount?, steps: [{ approverRole, required }], version }], gaps: [{ committeeId?, type, fromAmount, fallback: "finance_officer" }] }` | 403 | FIN-12 |
| POST | `/camps/{campId}/finance/approval-rules` | `{ name, appliesTo, committeeIds, minAmount, maxAmount?, steps }` | `201 ApprovalRule` | 403; 409 `rule_overlap` | FIN-12 |
| PATCH | `/camps/{campId}/finance/approval-rules/{ruleId}` | Any create field or `{ position }` + `If-Match` | `ApprovalRule` | 403; 409 `rule_overlap`; 412 | FIN-12 |
| DELETE | `/camps/{campId}/finance/approval-rules/{ruleId}` | — (archives; in-flight requests keep their route) | `204` | 403 | FIN-12 |

### Requests for the backend team (finance, approved 2026-12-06)

- **Who can open a request.** Committee chairs and treasurers can `GET /finance/requests/{requestId}` for requests
  on their own committee, not only requesters, approvers and finance roles. Requests on other committees stay 404.
- **Spending limit (FINANCE-2).** A coordinator's delegated limit counts across the whole delegation period and
  also caps any single approval: approving is blocked (`403 spending_limit_exceeded`) above `remaining`.
  `GET /finance/limits` returns `approvalLimit` equal to `spendingLimit.remaining`.
- **Receipt file URL.** `ReceiptSummary` adds `fileUrl` (signed URL of the original image or PDF) and
  `previewImageUrl?` (page 1 image for PDFs), so receipts attached to requests and expenses can be previewed.

## Messaging

Starter plan. A conversation the caller is not a member of returns **404** (never 403), as does any ID from
another camp, so membership cannot be probed (test 9). `POST` of messages requires `Idempotency-Key` (the
composer's `clientId`); replays return the original message. Message bodies are plain text with mention tokens
(`<@userId>`); the API never returns a minor's age or date of birth. Real-time events for these resources are
published on `conversation:{id}` and `user:notifications` (see README.md (Architecture) § Real-time).

Shared shapes:
- `ConversationSummary` = `{ id, kind: "direct"|"group"|"channel", title, avatarUrl?, members?: PersonRef[]
  (first 3), lastMessage?: { id, senderName, preview, kind: "text"|"image"|"file"|"deleted"|"announcement",
  sentAt }, unreadCount, mentioned: boolean, level: "all"|"mentions"|"muted", mutedUntil?, pinned }`.
- `InboxItem` = `ConversationSummary` + `{ type: "conversation" }`, or `{ type: "resident_group", groupId, title,
  avatarUrl?, lastMessage?, unreadCount, mentioned, level, pinned }`.
- `Conversation` = `ConversationSummary` + `{ members: [{ user: PersonRef, role: "owner"|"member"|"poster",
  joinedAt }], memberCount, channel?: { id, audienceLabel, postingPolicy: "managers"|"members", required },
  canPost: boolean, cannotPostReason?: "blocked_by_you"|"restricted"|"read_only_channel"|"not_member",
  canManageMembers: boolean, pinnedAnnouncement?: Message, version }`.
- `PersonRef` = `{ id, name, avatarUrl?, houseNumber? (only when the person shares it), roleLabel? }`.
- `Message` = `{ id, clientId?, conversationId, sender: PersonRef, body, mentions: string[], replyTo?: { id,
  senderName, preview }, attachments: [{ id, kind: "image"|"video"|"file", fileName, contentType, size, url,
  thumbnailUrl?, width?, height? }], reactions: [{ emoji, count, mine }], announcement?: { urgent: boolean },
  editedAt?, deletedAt?, fromBlockedUser: boolean, sentAt, version }`.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/inbox` | `?tab=all\|direct\|groups\|channels&q&cursor&limit` | `{ items: InboxItem[], nextCursor, unreadByTab: { all, direct, groups, channels } }` (pinned first, then latest activity) | — | MSG-01 |
| POST | `/camps/{campId}/conversations` | `{ kind: "direct"\|"group", recipientIds: string[], title?, firstMessage: { body, attachmentUploadIds?: string[] }, clientId }` + `Idempotency-Key` | `201 { conversation: Conversation, message: Message, existing: boolean }` (a direct conversation that already exists is reused and returns `200` with `existing: true`) | 403 `recipient_unavailable` (`detail` + `errors[]` per recipient), `minor_restricted`; 409 `capacity_reached` (over 50 members); 422 `validation_failed`; 429 `rate_limited` | MSG-03 |
| GET | `/camps/{campId}/conversations/{conversationId}` | — | `Conversation` + `ETag` | 404 (not a member) | MSG-02 |
| PATCH | `/camps/{campId}/conversations/{conversationId}` | `{ title }` + `If-Match` (group owner only) | `Conversation` | 403 `forbidden`; 412 | MSG-02 |
| GET | `/camps/{campId}/conversations/{conversationId}/messages` | `?before=messageId \| after=messageId \| around=messageId&limit` (default 50, max 100) | `{ items: Message[], hasMoreBefore, hasMoreAfter, firstUnreadId?, readState: { direct?: { seenUpTo }, group?: [{ messageId, seenCount }] } }` (only messages from the caller's join time onward) | 404 | MSG-02 |
| POST | `/camps/{campId}/conversations/{conversationId}/messages` | `{ clientId, body, attachmentUploadIds?, replyToId?, announcement?: { urgent: boolean } }` + `Idempotency-Key` (= `clientId`). `announcement` only for channel posters; `urgent` needs `notices.urgent` | `201 Message` | 403 `forbidden` (cannot post), `blocked`, `minor_restricted`; 404; 422 `validation_failed` (empty or > 4,000 characters), `upload_not_ready`; 429 `rate_limited` (`Retry-After`) | MSG-02 |
| PATCH | `/camps/{campId}/conversations/{conversationId}/messages/{messageId}` | `{ body }` + `If-Match` (sender only) | `Message` (with `editedAt`) | 403 `forbidden`; 409 `conflict` (deleted); 412 | MSG-02 |
| DELETE | `/camps/{campId}/conversations/{conversationId}/messages/{messageId}` | — (sender only) | `204`; a tombstone `message.deleted` event is published | 403 `forbidden` | MSG-02 |
| POST | `/camps/{campId}/conversations/{conversationId}/messages/{messageId}/reactions` | `{ emoji }` (one emoji from the app's emoji constant list) | `{ reactions }` | 403; 422 `invalid_emoji` | MSG-02 |
| DELETE | `/camps/{campId}/conversations/{conversationId}/messages/{messageId}/reactions/{emoji}` | — (removes the caller's reaction; `emoji` URL-encoded) | `{ reactions }` | — | MSG-02 |
| POST | `/camps/{campId}/conversations/{conversationId}/read` | `{ lastReadMessageId }` or `{ unread: true }` | `{ unreadCount }` | 404 | MSG-01, MSG-02 |
| PUT | `/camps/{campId}/conversations/{conversationId}/preferences` | `{ level?: "all"\|"mentions"\|"muted", mutedUntil?: instant \| null, pinned?: boolean }` | `{ level, mutedUntil, pinned }` | 404 | MSG-01, MSG-02 |
| GET | `/camps/{campId}/conversations/{conversationId}/search` | `?q&cursor` (q ≥ 2 characters) | `{ items: [{ message: Message, highlight }], nextCursor }` | 404; 422 `query_too_short` | MSG-02 |
| GET | `/camps/{campId}/conversations/{conversationId}/attachments` | `?kind=media\|files&cursor` | `{ items: [{ attachment, messageId, sender, sentAt }], nextCursor }` | 404 | MSG-02 |
| POST | `/camps/{campId}/conversations/{conversationId}/members` | `{ userIds: string[] }` (group owner only) | `Conversation` | 403 `forbidden`, `recipient_unavailable` (`errors[]` per user), `minor_restricted`; 409 `capacity_reached` | MSG-02 |
| DELETE | `/camps/{campId}/conversations/{conversationId}/members/{userId}` | — (group owner) | `204`; the removed user gets `member.removed` and loses access | 403 `forbidden` | MSG-02 |
| POST | `/camps/{campId}/conversations/{conversationId}/leave` | — | `204` (owner leaving transfers ownership) | 409 `conflict` (direct conversation or required channel) | MSG-02 |
| GET | `/camps/{campId}/messaging/recipients` | `?q&limit` (q may be empty for suggestions) | `{ items: [{ person: PersonRef, available: boolean, unavailableReason?: "not_accepting", existingConversationId? }] }` — already filtered by privacy, blocks, role and age rules; minors appear only to their own household | — | MSG-02, MSG-03 |
| GET | `/camps/{campId}/blocks` | — | `{ items: [{ user: PersonRef, blockedAt }] }` | — | MSG-01 |
| POST | `/camps/{campId}/blocks` | `{ userId }` | `201 { user: PersonRef, blockedAt }` | 409 `duplicate`; 422 (self) | MSG-02, GRP-03 |
| DELETE | `/camps/{campId}/blocks/{userId}` | — | `204` | — | MSG-01, MSG-02 |
| POST | `/camps/{campId}/reports` | `{ targetType: "message"\|"conversation"\|"user"\|"group_message"\|"group", targetId, conversationId? \| groupId?, category: "spam"\|"harassment"\|"inappropriate"\|"child_safety"\|"other", details?, includePreviousMessages: boolean }` + `Idempotency-Key`. Shared by `ReportDialog` across messaging, groups and the wall; reconcile with the wall module's definition at merge | `201 { reportId, routedTo: "group_moderators"\|"camp_moderation"\|"safeguarding" }` (`child_safety` always routes to `safeguarding`) | 404 (target not visible to caller); 409 `duplicate` (same reporter and target within 24h); 429 | MSG-02, GRP-03, GRP-05 |
| GET | `/camps/{campId}/channels` | `?joined=true\|false&cursor` | `{ items: [{ id, conversationId, name, description?, audienceLabel, postingPolicy, required, joined, unreadCount, archived, canManage }], nextCursor }` (audience-filtered; bus channels excluded) | — | MSG-04 |
| GET | `/camps/{campId}/announcements` | `?limit&cursor` | `{ items: [{ message: Message, channel: { id, conversationId, name } }], nextCursor }` (urgent first, then newest) | — | MSG-04 |
| POST | `/camps/{campId}/channels` | `{ name, description?, audience: { type: "all"\|"residents"\|"committee"\|"households"\|"role", committeeId?, householdIds?, role? }, postingPolicy, required }` (ADM, COO with `channels.manage`) | `201 Channel` | 403 `forbidden`, `out_of_scope`; 409 `duplicate` (name) | MSG-04 |
| PATCH | `/camps/{campId}/channels/{channelId}` | Any create field, or `{ archived: true }` + `If-Match` | `Channel` | 403 `forbidden`, `out_of_scope`; 409 `duplicate`; 412 | MSG-04 |
| POST | `/camps/{campId}/channels/{channelId}/membership` | — | `201 { joined: true }` | 403 `forbidden` (audience mismatch); 409 `conflict` (archived) | MSG-04 |
| DELETE | `/camps/{campId}/channels/{channelId}/membership` | — | `204` | 409 `conflict` (required channel) | MSG-04 |


### Messaging mock notes (batch 5)

- Service-layer methods (`src/lib/api/domains/messaging`): inbox, markConversationRead, setConversationPreferences,
  conversation, renameConversation, conversationMessages, sendMessage, editMessage, deleteMessage, toggleReaction,
  searchConversation, conversationFiles, addConversationMembers, removeConversationMember, leaveConversation,
  recipients, createConversation, channels, announcements, createChannel, updateChannel, setChannelMembership.
- The inbox merges resident-group rows from the groups mock, so the Groups tab and the groups home agree.
- Recipients: blocked people (either direction), minors outside the caller's household and crew never come back;
  people whose privacy setting excludes the caller come back with `available: false` and "Not accepting new
  messages"; an existing direct conversation comes back as `existingConversationId`.
- Spam throttle: 8 messages per 20 seconds per person, then 429 `rate_limited` with `current.retryAfter`.
- Channel managers are camp admins, or coordinators with `notices.send` (there is no `channels.manage` permission
  key yet); only camp admins post urgent announcements. A coordinator choosing a camp-wide audience gets 403
  `out_of_scope`.
- Text messages typed offline are queued in the outbox (`message` kind) and replayed with their idempotency key.
  Attachments, voice notes, edits, deletes and reactions need a connection.

### Requests for the backend team (events, approved 2026-12-05)

- **New endpoint:** `GET /camps/{campId}/events/host-options`. It returns the hosts the caller may plan for, publish
  rights and the caller's spending limit for Publish now.
- **List response:** `viewer: { canCreate, showManaging }` and `committees[]`.
- **Event viewer flags:** `canManage`, `canViewApproval`, `canPublish`, `canCheckIn`, `canSeeBudget`,
  `submittedCurrentRound` and `isResident`.
- **Event fields:** `submittedEver`, `latestReturn` (the last return-to-revision comment), `cancelReason` and
  `registeredHouseholds`.
- **Registrations:** registration counts add `checkedInHouseholds`. The registrations list adds `pageCount`.
- **Lifecycle:** the http adapter calls `POST …/events/{eventId}/{action}` with `If-Match`, where `action` is one of
  `complete`, `closeout_start`, `closeout_finish`, `archive` or `withdraw`. The mock exposes these as a single
  `eventLifecycle` method.

Events mock methods: events, eventHostOptions, eventFacilities, createEvent, event, updateEvent, deleteEvent,
eventVenueCheck, submitEvent, publishEvent, decideEventStage, eventApproval, cancelEvent, eventLifecycle,
myEventRegistration, registerForEvent, updateEventRegistration, cancelEventRegistration, eventRegistrations,
eventParticipants, eventCheckIn, undoEventCheckIn, eventVolunteerSignUp, eventVolunteerWithdraw, eventTicket.

## Resident groups

Starter plan; AI endpoints also need `ai` (Premium, 423 `plan_locked` otherwise). Callers must be verified adult
residents (403 `not_verified` / `forbidden`). Visibility rules: invite-only groups return **404** to non-members;
private groups return the group summary to anyone but **403 `not_member`** on content endpoints (messages, members,
plans, media) (test 17). IDs and invite codes from another camp return 404. No group endpoint returns or accepts
money, budgets, policies or camp-wide notices (test 19); group roles grant nothing outside the group. Message,
vote, RSVP, claim, tick and join POST/PUT/PATCH calls require `Idempotency-Key`. Real-time events go out on
`group:{groupId}`, filtered per role.

Shared shapes:
- `GroupSummary` = `{ id, name, avatarUrl?, category: { id, name }, visibility: "public"|"private"|"invite_only",
  memberCount, archived, myRole?: "admin"|"moderator"|"member", joinState: "member"|"none"|"requested"|"banned",
  unreadCount?, level? }`.
- `Group` = `GroupSummary` + `{ description?, posting: { messages: "all"|"admins", polls: "all"|"admins",
  eventsAndSignups: "all"|"admins", slowModeSeconds: 0|10|30|60|300 }, ai: { available, enabled, myConsent },
  inviteLinkVisible: boolean, canPost, cannotPostReason?, version }`.
- `GroupMessage` = messaging `Message` shape + `{ kind: "text"|"voice"|"sticker"|"poll"|"event"|"announcement",
  voice?: { url, durationSeconds }, sticker?: { id, imageUrl, alt }, poll?: Poll, eventId?, removedByModerator }`.
- `Poll` = `{ id, question, options: [{ id, text, votes? }], multiple, anonymous, allowVoteChange, deadline?,
  closedAt?, closedBy?, myVote?: string[], totalVoters, resultsVisible, createdBy }` (`votes` only when
  `resultsVisible`).
- `InviteLink` = `{ code, url, qrImageUrl, qrSvg?, enabled, expiresAt?, uses }`.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/groups` | `?tab=mine\|discover&q&category&cursor&limit` (discover excludes invite-only and archived) | `{ items: GroupSummary[], nextCursor, total }` | 403 | GRP-01 |
| GET | `/camps/{campId}/groups/categories` | — | `{ items: [{ id, name }] }` | — | GRP-01, GRP-02, GRP-06 |
| POST | `/camps/{campId}/groups` | `{ name, description?, avatarUploadId?, categoryId, visibility, inviteLinkEnabled, inviteUserIds?: string[] }` | `201 { group: Group, inviteLink?: InviteLink, invited: PersonRef[], notInvited: PersonRef[] }` (active immediately, creator is admin) | 403 `not_verified`; 422; 429 `rate_limited` | GRP-02 |
| GET | `/camps/{campId}/groups/{groupId}` | — | `Group` (non-members of public and private groups get `GroupSummary` + description) | 404 (invite-only non-member) | GRP-03, GRP-04, GRP-05, GRP-06 |
| PATCH | `/camps/{campId}/groups/{groupId}` | Any of `{ name, description, avatarUploadId, categoryId, visibility, posting }` + `If-Match` (admins) | `Group` | 403 `forbidden`; 412 | GRP-06 |
| POST | `/camps/{campId}/groups/{groupId}/archive` · `/unarchive` | — (admins) | `Group` | 403 | GRP-06 |
| DELETE | `/camps/{campId}/groups/{groupId}` | `{ confirmName }` (admins) | `204` | 403; 422 `confirm_name_mismatch` | GRP-06 |
| GET | `/camps/{campId}/groups/{groupId}/preview` | — (public groups only) | `{ group: GroupSummary, description, messages: GroupMessage[] (last 20, no attachment URLs) }` | 403 `not_member` (not public) | GRP-03 |
| POST | `/camps/{campId}/groups/{groupId}/join` | `{ message? }` | `{ joinState: "member"\|"requested", group: GroupSummary }` | 403 `banned`, `not_verified`; 404 (invite-only); 409 `conflict` (archived), `duplicate` (already requested) | GRP-01, GRP-03 |
| DELETE | `/camps/{campId}/groups/{groupId}/join-requests/mine` | — | `204` | 409 `already_decided` | GRP-01 |
| POST | `/camps/{campId}/groups/{groupId}/leave` | — | `204` | 409 `last_admin` | GRP-03 |
| GET | `/camps/{campId}/groups/{groupId}/members` | `?q&role&cursor&limit` | `{ items: [{ user: PersonRef, role, joinedAt }], nextCursor, total }` | 403 `not_member` | GRP-03, GRP-04, GRP-06 |
| PATCH | `/camps/{campId}/groups/{groupId}/members/{userId}` | `{ role }` (admins) | member | 403; 409 `last_admin` | GRP-06 |
| DELETE | `/camps/{campId}/groups/{groupId}/members/{userId}` | `{ ban: boolean }` (admins; moderators for members) | `204` | 403; 409 `last_admin` | GRP-06 |
| GET | `/camps/{campId}/groups/{groupId}/join-requests` | `?cursor` (admins, moderators) | `{ items: [{ id, user: PersonRef, message?, requestedAt }], nextCursor, total }` | 403 | GRP-06 |
| POST | `/camps/{campId}/groups/{groupId}/join-requests/{requestId}/decision` | `{ decision: "approve"\|"decline" }` | `{ status }` | 403; 409 `already_decided` (`detail` names who) | GRP-06 |
| POST | `/camps/{campId}/groups/{groupId}/invites` | `{ userIds }` | `201 { invited: PersonRef[], notInvited: [{ user, reason }] }` | 403 | GRP-06 |
| DELETE | `/camps/{campId}/groups/{groupId}/invites/{inviteId}` | — | `204` | 403 | GRP-06 |
| GET | `/camps/{campId}/groups/{groupId}/invite-link` | — | `InviteLink` + `pendingInvites: [{ id, user, invitedAt }]` | 403 | GRP-06 |
| PATCH | `/camps/{campId}/groups/{groupId}/invite-link` | `{ enabled?, expiresAt? }` (admins) | `InviteLink` | 403 | GRP-06 |
| POST | `/camps/{campId}/groups/{groupId}/invite-link/reset` | — (admins) | `InviteLink` (new code and QR image) | 403 | GRP-06 |
| GET | `/camps/{campId}/groups/invites/{inviteCode}` | — | `{ group: GroupSummary, description?, invitedBy?: PersonRef, alreadyMember }` | 403 `banned`; 404 (unknown, reset, other camp); 410 `invitation_expired` | GRP-07 |
| POST | `/camps/{campId}/groups/invites/{inviteCode}/accept` | — | `{ group: GroupSummary }` | 403 `banned`, `not_verified`; 404; 410; 409 `conflict` (archived) | GRP-07 |
| GET | `/camps/{campId}/groups/{groupId}/messages` | `?before\|after\|around&limit` | `{ items: GroupMessage[], hasMoreBefore, hasMoreAfter, firstUnreadId? }` | 403 `not_member` | GRP-03 |
| POST | `/camps/{campId}/groups/{groupId}/messages` | `{ clientId, body?, attachmentUploadIds?, voiceUploadId?, stickerId?, replyToId?, announcement?: boolean }` | `201 GroupMessage` | 403 `forbidden` (posting rules, archived); 422; 429 `rate_limited` (`Retry-After`, slow mode) | GRP-03 |
| PATCH | `/camps/{campId}/groups/{groupId}/messages/{messageId}` | `{ body }` + `If-Match` (sender) | `GroupMessage` | 403; 412 | GRP-03 |
| DELETE | `/camps/{campId}/groups/{groupId}/messages/{messageId}` | — (sender, or moderator/admin → `removedByModerator`) | `204` | 403 | GRP-03 |
| DELETE | `/camps/{campId}/groups/{groupId}/messages/{messageId}/attachments/{attachmentId}` | — (sender, moderators, admins) | `204` | 403 | GRP-05 |
| POST / DELETE | `/camps/{campId}/groups/{groupId}/messages/{messageId}/reactions` (`/{emoji}` for DELETE) | `{ emoji }` (from the app's emoji list) | `{ reactions }` | 403; 422 `invalid_emoji` | GRP-03 |
| GET | `/camps/{campId}/groups/{groupId}/messages/search` | `?q&cursor` | `{ items: [{ message, highlight }], nextCursor }` | 403; 422 `query_too_short` | GRP-03 |
| POST | `/camps/{campId}/groups/{groupId}/read` | `{ lastReadMessageId }` | `{ unreadCount }` | 403 | GRP-03 |
| GET | `/camps/{campId}/groups/{groupId}/pins` | — | `{ items: GroupMessage[] }` | 403 | GRP-03 |
| POST | `/camps/{campId}/groups/{groupId}/pins` | `{ messageId }` (admins, moderators) | `{ items }` | 403; 409 `capacity_reached` (10 pins) | GRP-03 |
| DELETE | `/camps/{campId}/groups/{groupId}/pins/{messageId}` | — | `204` | 403 | GRP-03 |
| GET | `/camps/{campId}/groups/{groupId}/scheduled-messages` | — (caller's own) | `{ items: [{ id, body, attachments, sendAt, status }] }` | 403 | GRP-03 |
| POST | `/camps/{campId}/groups/{groupId}/scheduled-messages` | `{ body, attachmentUploadIds?, sendAt }` (5 min–30 days ahead) | `201 ScheduledMessage` | 403; 422 `send_at_out_of_range` | GRP-03 |
| PATCH / DELETE | `/camps/{campId}/groups/{groupId}/scheduled-messages/{scheduledId}` | `{ body?, sendAt? }` + `If-Match` / — | `ScheduledMessage` / `204` | 403; 409 `conflict` (already sent); 412 | GRP-03 |
| POST | `/camps/{campId}/groups/{groupId}/polls` | `{ question, options: string[] (2–10, unique), multiple, anonymous, allowVoteChange, deadline? }` | `201 GroupMessage` (kind `poll`) | 403 `forbidden` (posting rules); 422 `validation_failed` | GRP-03 |
| PUT | `/camps/{campId}/groups/{groupId}/polls/{pollId}/vote` | `{ optionIds }` (exactly 1 when single choice, ≥ 1 when multiple) | `Poll` | 403; 409 `poll_closed`, `vote_change_not_allowed`; 422 `too_many_choices`, `invalid_option` | GRP-03 |
| DELETE | `/camps/{campId}/groups/{groupId}/polls/{pollId}/vote` | — | `Poll` | 409 `poll_closed`, `vote_change_not_allowed` | GRP-03 |
| POST | `/camps/{campId}/groups/{groupId}/polls/{pollId}/close` | — (creator, admins, moderators) | `Poll` | 403; 409 `poll_closed` | GRP-03 |
| GET | `/camps/{campId}/groups/{groupId}/polls/{pollId}/voters` | `?optionId` | `{ items: PersonRef[] }` | 403 `forbidden` (anonymous poll, or results not visible yet) | GRP-03 |
| PUT | `/camps/{campId}/groups/{groupId}/notification-settings` | `{ level: "all"\|"mentions"\|"muted", mutedUntil? }` | same | 403 | GRP-03 |
| GET | `/camps/{campId}/stickers` | — | `{ packs: [{ id, name, stickers: [{ id, imageUrl, alt }] }] }` | — | GRP-03 |
| GET / POST | `/camps/{campId}/groups/{groupId}/events` | GET `?from&to`; POST `{ title, date, start, end?, location?, description?, capacity?, allowGuests, rsvpBy? }` | `{ items: GroupEvent[] }` / `201 GroupEvent` = `{ id, title, date, start, end?, startsAt, location?, description?, capacity?, allowGuests, rsvpBy?, counts: { going, maybe, notGoing, guests }, myRsvp?, createdBy, cancelled, version }` | 403 `forbidden`; 422 | GRP-04 |
| PATCH / DELETE | `/camps/{campId}/groups/{groupId}/events/{eventId}` | fields + `If-Match` / — | `GroupEvent` / `204` | 403; 412 | GRP-04 |
| PUT | `/camps/{campId}/groups/{groupId}/events/{eventId}/rsvp` | `{ response: "going"\|"maybe"\|"not_going", guests: 0-10 }` | `GroupEvent` | 409 `capacity_reached`, `rsvp_closed`; 422 | GRP-04 |
| GET / POST | `/camps/{campId}/groups/{groupId}/signups` | POST `{ title, description?, slots: [{ label, date?, start?, capacity }] }` | `{ items: Signup[] }` / `201 Signup` = `{ id, title, description?, slots: [{ id, label, date?, start?, capacity, taken, people: PersonRef[], mine }], createdBy }` | 403; 422 | GRP-04 |
| POST | `/camps/{campId}/groups/{groupId}/signups/{signupId}/slots/{slotId}/claims` | — | `Signup` | 409 `slot_full`, `duplicate` | GRP-04 |
| DELETE | `/camps/{campId}/groups/{groupId}/signups/{signupId}/slots/{slotId}/claims/mine` | — | `Signup` | 404 | GRP-04 |
| GET / POST | `/camps/{campId}/groups/{groupId}/todos` | GET `?status=open\|done&mine`; POST `{ title, assigneeId?, dueAt?, reminder: "none"\|"at_due"\|"1h"\|"1d" }` | `{ items: Todo[] }` / `201 Todo` = `{ id, title, assignee?, dueAt?, reminder, done, doneBy?, createdBy, version }` | 403; 422 `reminder_needs_due` | GRP-04 |
| PATCH / DELETE | `/camps/{campId}/groups/{groupId}/todos/{todoId}` | `{ done?, title?, assigneeId?, dueAt?, reminder? }` (+ `If-Match` for edits; ticks need only `Idempotency-Key`) / — | `Todo` / `204` | 403; 412 | GRP-04 |
| GET / POST | `/camps/{campId}/groups/{groupId}/lists` | POST `{ name, kind: "checklist"\|"shopping" }` | `{ items: SharedList[] }` / `201 SharedList` = `{ id, name, kind, items: [{ id, text, quantity?, checked, checkedBy?, createdBy }], createdBy }` | 403; 422 | GRP-04 |
| DELETE | `/camps/{campId}/groups/{groupId}/lists/{listId}` | — | `204` | 403 | GRP-04 |
| POST | `/camps/{campId}/groups/{groupId}/lists/{listId}/items` | `{ text, quantity? }` | `201 item` | 403; 422 | GRP-04 |
| PATCH / DELETE | `/camps/{campId}/groups/{groupId}/lists/{listId}/items/{itemId}` | `{ checked }` / — | item / `204` | 403 | GRP-04 |
| GET | `/camps/{campId}/groups/{groupId}/media` | `?kind=media\|files\|links&cursor` | `{ items: [{ id, messageId, attachmentId?, kind, url?, thumbnailUrl?, fileName?, size?, durationSeconds?, link?: { url, title?, domain }, downloadable, sender, sentAt }], nextCursor }` | 403 `not_member` | GRP-05 |
| GET | `/camps/{campId}/groups/{groupId}/reports` | `?status=open\|closed&cursor` (admins, moderators; child-safety excluded; reporter not returned) | `{ items: [{ id, category, message?: GroupMessage, context: GroupMessage[], reportedUser?: PersonRef, createdAt, status }], nextCursor }` | 403 | GRP-06 |
| POST | `/camps/{campId}/groups/{groupId}/reports/{reportId}/actions` | `{ action: "remove_message"\|"warn_member"\|"remove_member"\|"dismiss"\|"escalate", note? }` | report | 403; 409 `already_decided` | GRP-06 |
| GET | `/camps/{campId}/groups/{groupId}/ai` | — | `{ available, enabled, myConsent, consentedCount, memberCount }` | 423 `plan_locked` | GRP-03, GRP-06 |
| PUT | `/camps/{campId}/groups/{groupId}/ai` | `{ enabled }` (admins) | same | 403; 423 | GRP-06 |
| PUT | `/camps/{campId}/groups/{groupId}/ai/consent` | `{ consented: boolean }` | same | 409 `conflict` (AI off); 423 | GRP-03 |
| POST | `/camps/{campId}/groups/{groupId}/ai/summary` | `{ sinceMessageId? }` | `{ summary, basedOnCount, excludedCount, citations: [{ messageId }] }` (visible only to caller) | 403 `consent_required`; 409 `conflict` (AI off); 423; 429 | GRP-03 |
| POST | `/camps/{campId}/groups/{groupId}/ai/suggestions` | `{ kind: "poll"\|"event_plan"\|"action_items" }` | `{ kind, draft }` (poll fields, event fields or to-do list; never saved) | 403 `consent_required`; 409; 423; 429 | GRP-03 |

### Resident groups mock notes (batch 5)

- **Backend request (approved 2026-12-08, not yet in the backend spec):** `GET /camps/{campId}/groups` also returns `invitations: [{ code, group: GroupSummary, invitedBy:
  PersonRef, invitedAt }]` (direct invitations to the caller, for the groups home), and
  `DELETE /camps/{campId}/groups/invites/{inviteCode}` declines one (`204`; 404 when it isn't the caller's). The
  inviter isn't told.
- Create rate limit: 3 groups per person per hour, then 429 `rate_limited` "You've created several groups recently.
  Try again in {minutes} minutes."
- Slow mode answers 429 `slow_mode` with `current.retryAfter`; admins and moderators are exempt. Pins cap at 10.
- Child-safety reports skip the group queue and go to camp safeguarding as a `group_message` report on the wall
  moderation queue. Group moderators only ever see reported messages and the context the reporter chose to include.
- Scheduled messages are released when the group is next read. AI needs the Premium `ai` feature (all demo camps are
  on Plus, so the screens show the plan gate) plus each member's consent; summaries count only consenting authors.
- Demo races: the second "Garden" join request was already decided by another moderator; the "Finish line timer"
  slot fills just before you claim it; invite code `EXPIRED1` answers 410.
- To-do and list ticks typed offline are queued in the outbox (`task_tick` and `checklist_tick` kinds, with a
  `scope` of `group_todo` or `group_list`) and replayed with their idempotency key.

## Facilities

Plus plan: every endpoint returns `423 plan_locked` (`feature: "facilities"`) on Starter. Times of day are `HH:mm`
in the camp time zone; dates are `YYYY-MM-DD`. Residents never receive booker identity for other households.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/facilities` | `?q&type&minCapacity&equipment[]&availableOn=YYYY-MM-DD&from=HH:mm&durationMinutes&includeInactive&page&limit` (`includeInactive` needs `facility.manage`; `from` and `durationMinutes` required with `availableOn`) | `{ items: FacilitySummary[], total }`; `FacilitySummary` = `{ id, name, type, photoUrl?, capacity, status: "active"\|"limited"\|"closed_maintenance"\|"inactive", requiresApproval, maintenanceNote?, reopensOn?, equipmentOutOfService: integer, availableForQuery?: boolean }` | 403 `forbidden` | FAC-01, FAC-04 |
| GET | `/camps/{campId}/facilities/{facilityId}` | — | `Facility` = `FacilitySummary` + `{ description?, location?, maxGuests, hours: { weekday: 1-7, closed, opens?, closes? }[], slotMinutes, rules: BookingRules, rulesText, equipment: Equipment[], upcomingBlocks: { startDate, endDate, allDay, from?, to?, reason }[], setup: { hoursSet, rulesSet }, version }`; `BookingRules` = `{ requiresApproval, approvalExpiry, minNoticeHours, maxDaysAhead, minDurationMinutes, maxDurationMinutes, bufferMinutes, maxActiveBookingsPerHousehold, cancellationCutoffHours }`; `Equipment` = `{ id, name, quantity, status: "available"\|"in_repair"\|"out_of_service", note? }`. ETag. Inactive facilities return 404 to non-managers | 403 | FAC-02, FAC-05 |
| GET | `/camps/{campId}/facilities/{facilityId}/availability` | `?from=YYYY-MM-DD&to=YYYY-MM-DD` (max 31 days) | `{ timeZone, slotMinutes, days: [{ date, open, opens?, closes?, slots: [{ start, end, state: "free"\|"booked"\|"pending"\|"blocked"\|"closed"\|"mine", bookingId? (own household or manager), booker?: { name, houseNumber } (manager only), blockReason? }] }] }` | 403, 422 `range_too_long` | FAC-02 |
| POST | `/camps/{campId}/facilities/{facilityId}/bookings` | `{ date, start, end, guests, purpose, acceptRules: true }`. `Idempotency-Key` required | `201 Booking` = `{ id, facility: { id, name }, date, start, end, startsAt, endsAt, guests, purpose, status: "confirmed"\|"pending_approval", bookedBy: { id, name }, householdId, createdAt, expiresAt?, cancellableUntil, version }` | 400 `idempotency_key_required`; 403 `forbidden`, `booking_limit_reached`; 409 `slot_taken`, `blocked_date`, `outside_hours`, `facility_closed`, `notice_too_short`, `too_far_ahead`, `duration_out_of_range`; 422 `guests_over_capacity`, `rules_not_accepted` | FAC-02 |
| GET | `/camps/{campId}/me/facility-bookings` | `?status=upcoming\|past\|cancelled&page&limit` | `{ items: Booking[], total }` — bookings of the caller's household; `cancelled` includes declined, expired and cancelled by camp, each with `reason?` | 403 (no household) | FAC-03 |
| GET | `/camps/{campId}/facility-bookings/{bookingId}` | — | `Booking` + `{ history: { status, at, actor?: { name }, reason? }[] }`. Own household or `facility.manage`; else 404 | — | FAC-02, FAC-03 |
| POST | `/camps/{campId}/facility-bookings/{bookingId}/cancel` | `{ reason? }` (required for managers cancelling another household's booking). `If-Match`, `Idempotency-Key` | `Booking` with `status: "cancelled"\|"cancelled_by_camp"` | 403 `forbidden`; 409 `cancellation_cutoff_passed`, `already_cancelled`; 412 `version_mismatch` | FAC-02, FAC-03, FAC-04 |
| GET | `/camps/{campId}/facility-bookings` | `?status=pending_approval\|confirmed\|cancelled\|declined\|all&facilityId&from&to&page&limit`. Needs `facility.manage` | `{ items: (Booking & { booker: { name, houseNumber }, overlapsPending: boolean })[], total }` | 403 | FAC-04 |
| POST | `/camps/{campId}/facility-bookings/{bookingId}/decision` | `{ decision: "approve"\|"decline", reason? (required for decline), note? }`. `If-Match`, `Idempotency-Key` | `Booking` with `status: "confirmed"\|"declined"` | 403; 409 `already_decided`, `slot_taken`, `request_expired`; 412 | FAC-04 |
| POST | `/camps/{campId}/facilities` | `{ name, type, capacity }` | `201 Facility` (`status: "inactive"`) | 403; 409 `name_taken` | FAC-04 |
| PATCH | `/camps/{campId}/facilities/{facilityId}` | `{ name?, type?, description?, location?, photoUploadId?, capacity?, maxGuests?, rules?: BookingRules, rulesText?, slotMinutes? }`. `If-Match` | `Facility` + `{ bookingsAffected: integer }` (existing bookings now outside the rules; kept) | 403; 409 `name_taken`; 412; 422 `max_guests_over_capacity` | FAC-05 |
| PUT | `/camps/{campId}/facilities/{facilityId}/hours` | `{ hours: { weekday, closed, opens?, closes? }[7] }`. `If-Match` | `{ hours, version, bookingsOutsideHours: integer }` | 403; 412; 422 `closes_before_opens` | FAC-05 |
| POST | `/camps/{campId}/facilities/{facilityId}/status` | `{ status: "active"\|"limited"\|"closed_maintenance"\|"inactive", maintenanceNote? (required for closed), reopensOn? }`. `If-Match`, `Idempotency-Key` | `Facility` + `{ bookingsInClosure?: integer }` | 403; 409 `setup_incomplete`, `has_future_bookings` (with `count`); 412 | FAC-05 |
| POST | `/camps/{campId}/facilities/{facilityId}/equipment` | `{ name, quantity, status, note? }` | `201 Equipment` | 403; 422 `note_required` | FAC-05 |
| PATCH | `/camps/{campId}/facilities/{facilityId}/equipment/{equipmentId}` | `{ name?, quantity?, status?, note? }`. `If-Match` | `Equipment` | 403; 412 | FAC-05 |
| DELETE | `/camps/{campId}/facilities/{facilityId}/equipment/{equipmentId}` | — | `204` | 403 | FAC-05 |
| GET | `/camps/{campId}/facilities/{facilityId}/activity` | `?page&limit`. Needs `facility.manage` | `{ items: AuditEntry[], total }` | 403 | FAC-05 |
| GET | `/camps/{campId}/facility-blocks` | `?from&to&facilityId&page&limit`. Needs `facility.manage` | `{ items: Block[], total }`; `Block` = `{ id, facilities: { id, name }[], startDate, endDate, allDay, from?, to?, reason: "maintenance"\|"camp_event"\|"cleaning"\|"weather"\|"other", note?, createdBy: { name }, createdAt }` | 403 | FAC-04 |
| POST | `/camps/{campId}/facility-blocks/preview` | `{ facilityIds, startDate, endDate, allDay, from?, to? }` | `{ affectedBookings: (Booking & { booker: { name, houseNumber } })[] }` | 403 | FAC-04 |
| POST | `/camps/{campId}/facility-blocks` | `{ facilityIds, startDate, endDate, allDay, from?, to?, reason, note?, cancelAffected: boolean, messageToAffected?, previewedBookingIds: string[] }`. `Idempotency-Key` | `201 Block` + `{ cancelledBookings: integer }` | 403; 409 `bookings_affected` (affected set differs from `previewedBookingIds`, or `cancelAffected` false while bookings exist; `current.affectedBookings`) | FAC-04 |
| DELETE | `/camps/{campId}/facility-blocks/{blockId}` | — | `204` (cancelled bookings are not restored) | 403 | FAC-04 |
| POST | `/camps/{campId}/uploads` | Cross-cutting (`purpose: "facility_photo"`) | see api-contract.md | — | FAC-05 |

## School

Plus plan: every endpoint returns `423 plan_locked` (`feature: "school"`) on Starter. Every response contains only
approved, published content. Notices are filtered by audience on the server; no response contains child names,
ages or dates of birth.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/school` | — | `{ school: { name, about?, contacts: { label, name?, email?, phone? }[] } \| null, currentTerm?: { name, startDate, endDate }, nextHoliday?: { name, startDate, endDate } }` (`school: null` when nothing is published) | 403 | SCH-01 |
| GET | `/camps/{campId}/school/notices` | `?filter=all\|unread\|urgent&page&limit` | `{ items: SchoolNoticeSummary[], total, unreadCount }`; `SchoolNoticeSummary` = `{ id, title, excerpt, urgent, official, audienceLabel, publishedAt, updatedAt?, read, attachmentCount }`; urgent first, then `publishedAt` desc | 403 | SCH-01 |
| GET | `/camps/{campId}/school/notices/{noticeId}` | — | `SchoolNotice` = `SchoolNoticeSummary` + `{ body (sanitised HTML from an allowlist), author: { name, roleLabel }, attachments: { id, name, contentType, size, url, urlExpiresAt }[] }`. 404 when outside the viewer's audience, withdrawn, unpublished or cross-tenant | — | SCH-02 |
| POST | `/camps/{campId}/school/notices/{noticeId}/read` | — (`Idempotency-Key` accepted) | `{ unreadCount }` | — | SCH-02 |
| GET | `/camps/{campId}/school/calendar` | `?from=YYYY-MM-DD&to=YYYY-MM-DD` (max 92 days) | `{ items: { id, kind: "term"\|"holiday"\|"school_event", title, startDate, endDate, allDay, startsAt?, endsAt?, location?, description? }[] }` | 422 `range_too_long` | SCH-01 |
| GET | `/camps/{campId}/school/activities` | `?q&grade&weekday=1-7&page&limit` | `{ items: { id, name, description, provider, grades: string[], weekdays: (1-7)[], startTime, endTime, location?, contact?: { name, email?, phone? }, termName? }[], total }` | — | SCH-01 |
| GET | `/camps/{campId}/school/documents` | `?page&limit` | `{ items: { id, name, contentType, size, updatedAt }[], total }` | — | SCH-01 |
| GET | `/camps/{campId}/school/documents/{documentId}/download` | — | `{ url, fileName, expiresAt }` (signed, 5-minute expiry) | 403 | SCH-01 |

## Documents

Starter plan. Every folder and document endpoint returns 404 when the caller has no access or the ID belongs to
another camp. `scope=committee:{committeeId}` on the root endpoint is used by COM-12. Uploads use the cross-cutting
`/uploads` endpoints with `purpose: "document"`.

`Grant` = `{ principal: { type: "everyone"|"role"|"committee"|"person", id?, label }, level: "view"|"edit"|"manage", source: "inherited"|"direct" }`.
`Access` = `{ mode: "inherit"|"custom", inheritedFrom?: { type: "folder", id, name }, grants: Grant[], effectivePeopleCount, version }`.
`DocumentSummary` = `{ id, name, contentType, size, currentVersion: integer, updatedAt, updatedBy: { id, name }, status: "processing"|"active"|"archived", folder: { id, name } }`.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/documents/root` | `?scope=camp\|committee:{id}` | `{ folders: FolderSummary[], recent: DocumentSummary[] (max 5), permissions: { canCreateFolder } }`; `FolderSummary` = `{ id, name, description?, documentCount, updatedAt, accessSummary?, myLevel, status }` | 403 | DOC-01 |
| GET | `/camps/{campId}/documents/search` | `?q&type&folderId&updatedFrom&updatedTo&status=active\|archived&page&limit` (`archived` only returns items the caller manages) | `{ items: DocumentSummary[], total }` — accessible items only | 422 `query_too_short` | DOC-01 |
| POST | `/camps/{campId}/documents/folders` | `{ parentId: string \| null, name, description?, access: { mode, grants? } }`. `Idempotency-Key` | `201 Folder` | 403 `forbidden`, `out_of_scope`; 409 `name_taken`, `last_manager` | DOC-01, DOC-02 |
| GET | `/camps/{campId}/documents/folders/{folderId}` | — | `Folder` = `FolderSummary` + `{ parentId, path: { id, name }[], accessSummary, myLevel, permissions: { canUpload, canCreateFolder, canManageAccess, canArchive }, version }`. ETag | — | DOC-02 |
| GET | `/camps/{campId}/documents/folders/{folderId}/children` | `?q&sort=name\|updated\|size&type&status=active\|archived&page&limit` | `{ folders: FolderSummary[] (first page only), items: DocumentSummary[], total }` | — | DOC-02 |
| PATCH | `/camps/{campId}/documents/folders/{folderId}` | `{ name?, description? }`. `If-Match` | `Folder` | 403; 409 `name_taken`; 412 | DOC-02 |
| GET | `/camps/{campId}/documents/folders/{folderId}/access` | — | `Access` | 403 (needs manage) | DOC-02 |
| PUT | `/camps/{campId}/documents/folders/{folderId}/access` | `{ mode, grants: { principal: { type, id? }, level }[] }`. `If-Match` | `Access` + `{ removedPeopleCount }` | 403 `out_of_scope`, `level_above_own`; 409 `last_manager`; 412 | DOC-02 |
| POST | `/camps/{campId}/documents/folders/{folderId}/archive` | — `If-Match` | `Folder` (`status: "archived"`, contents archived) | 403; 409 `already_archived`; 412 | DOC-02 |
| POST | `/camps/{campId}/documents/folders/{folderId}/restore` | — `If-Match` | `Folder` | 403; 409 `parent_archived`; 412 | DOC-02 |
| GET | `/camps/{campId}/documents/principals` | `?q&forId&forType=folder\|document` | `{ items: { type, id?, label, memberCount?, maxLevel }[] }` — only principals the caller may grant, with the highest level they may give | 403 | DOC-01, DOC-02, DOC-03 |
| POST | `/camps/{campId}/documents` | `{ folderId, uploadId, name, description? }`. `Idempotency-Key` | `201 Document` (`status: "processing"` until the scan completes) | 403; 409 `name_taken` (with `current: { documentId }`), `folder_archived`; 422 `upload_not_ready`, `infected` | DOC-02 |
| GET | `/camps/{campId}/documents/{documentId}` | — | `Document` = `DocumentSummary` + `{ description?, path: { id, name }[], currentVersionInfo: { id, number, uploadedBy, uploadedAt, size, note }, previewKind: "image"\|"pdf"\|"none", previewImageUrl?, accessSummary, myLevel, permissions: { canEdit, canShare, canManageAccess, canArchive }, version }`. ETag | — | DOC-03 |
| PATCH | `/camps/{campId}/documents/{documentId}` | `{ name?, description? }`. `If-Match` | `Document` | 403; 409 `name_taken`; 412 | DOC-03 |
| GET | `/camps/{campId}/documents/{documentId}/versions` | `?page&limit` | `{ items: { id, number, uploadedBy: { id, name }, uploadedAt, size, contentType, note, restoredFrom?: integer, current }[], total }` | — | DOC-03 |
| POST | `/camps/{campId}/documents/{documentId}/versions` | `{ uploadId, note }`. `If-Match` (document version shown), `Idempotency-Key` | `201 Version` + updated `Document` | 403; 409 `document_archived`; 412 `version_mismatch` (`current` = latest Document); 422 `upload_not_ready`, `infected` | DOC-02, DOC-03 |
| POST | `/camps/{campId}/documents/{documentId}/versions/{versionId}/restore` | `{ note? }`. `If-Match`, `Idempotency-Key` | `201 Version` (new number, `restoredFrom`) | 403; 409 `document_archived`; 412 | DOC-03 |
| GET | `/camps/{campId}/documents/{documentId}/download` | `?versionId` | `{ url, fileName, contentType, expiresAt }` (signed, 5-minute expiry) | — | DOC-02, DOC-03 |
| GET | `/camps/{campId}/documents/{documentId}/access` | — | `Access` | — (View users receive grants without person lists) | DOC-03 |
| PUT | `/camps/{campId}/documents/{documentId}/access` | `{ mode, grants }`. `If-Match` | `Access` + `{ removedPeopleCount }` | 403 `out_of_scope`, `level_above_own`; 409 `last_manager`; 412 | DOC-03 |
| POST | `/camps/{campId}/documents/{documentId}/share` | `{ grants: { principal: { type, id? }, level }[], message?, notify: boolean }`. `Idempotency-Key` | `Access` (mode becomes `custom` if it was `inherit`) | 403 `out_of_scope`, `level_above_own`; 409 `document_archived` | DOC-03 |
| POST | `/camps/{campId}/documents/{documentId}/archive` | — `If-Match` | `Document` | 403; 409 `already_archived`; 412 | DOC-02, DOC-03 |
| POST | `/camps/{campId}/documents/{documentId}/restore` | — `If-Match` | `Document` | 403; 409 `folder_archived`; 412 | DOC-03 |
| GET | `/camps/{campId}/documents/{documentId}/activity` | `?page&limit` | `{ items: AuditEntry[], total }` | — | DOC-03 |

## Rewards

Plus plan: `423 plan_locked` (`feature: "rewards"`) on Starter. Points are integers. The server guarantees one earn
entry per `(source.type, source.id)`; entries are append-only and corrections are reversal entries.

`LedgerEntry` = `{ id, personId, type: "earn"|"redemption"|"reversal"|"adjustment", points: integer (signed), balanceAfter: integer, occurredAt, source: { type: "bus_shift"|"event_volunteer"|"committee_volunteer"|"achievement"|"redemption"|"manual", id?, label, href? }, reversesEntryId?, reversedByEntryId?, reason?, actor?: { id, name } }`.
`Redemption` = `{ id, item: { id, name }, person: { id, name, houseNumber? }, pointsCost, status: "pending"|"fulfilled"|"declined"|"cancelled", requestedAt, decidedAt?, decidedBy?: { name }, reason?, note?, ledgerEntryId, version }`.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/rewards/me` | — | `{ balance: integer, heldPoints: integer, lifetimeEarned: integer }` | 403 (not a resident) | RWD-01 |
| GET | `/camps/{campId}/rewards/me/ledger` | `?type&from&to&page&limit` | `{ items: LedgerEntry[], total }` | — | RWD-01 |
| GET | `/camps/{campId}/rewards/me/achievements` | — | `{ items: { id, name, description, icon (Lucide name from an allowlist), earnedAt?, progress?: { current, target } }[] }` | — | RWD-01 |
| GET | `/camps/{campId}/rewards/me/redemptions` | `?status&page&limit` | `{ items: Redemption[], total }` | — | RWD-01 |
| GET | `/camps/{campId}/rewards/catalogue` | `?includeInactive (rewards.manage only)&page&limit` | `{ items: { id, name, description, imageUrl?, pointsCost, stock: integer \| null, perPersonLimit: integer \| null, remainingForMe: integer \| null, requiresApproval, active, available, unavailableReason?: "out_of_stock"\|"limit_reached"\|"insufficient_points", version }[], total }` | — | RWD-01, RWD-02 |
| POST | `/camps/{campId}/rewards/redemptions` | `{ itemId, expectedCost }`. `Idempotency-Key` required | `201 { redemption: Redemption, balance, heldPoints }` | 400 `idempotency_key_required`; 403 `forbidden`; 409 `insufficient_points`, `out_of_stock`, `limit_reached`, `price_changed` (`current.pointsCost`), `item_inactive` | RWD-01 |
| POST | `/camps/{campId}/rewards/redemptions/{redemptionId}/cancel` | — `If-Match`, `Idempotency-Key` | `{ redemption, balance }` (reversal entry created) | 403; 409 `already_decided`; 412 | RWD-01 |
| GET | `/camps/{campId}/rewards/rules` | — | `{ sources: { type, label, enabled, points: integer }[], version }` | — | RWD-01, RWD-02 |
| PUT | `/camps/{campId}/rewards/rules` | `{ sources: { type, enabled, points }[] }`. `If-Match` | same as GET | 403; 412 | RWD-02 |
| GET | `/camps/{campId}/rewards/redemptions` | `?status&itemId&page&limit`. Needs `rewards.manage` | `{ items: Redemption[], total }` | 403 | RWD-02 |
| POST | `/camps/{campId}/rewards/redemptions/{redemptionId}/decision` | `{ decision: "fulfil"\|"decline", reason? (required for decline), note? }`. `If-Match`, `Idempotency-Key` required | `Redemption` (decline adds a reversal entry) | 403 `forbidden`, `self_approval_prohibited`; 409 `already_decided`; 412 | RWD-02 |
| POST | `/camps/{campId}/rewards/catalogue` | `{ name, description, imageUploadId?, pointsCost, stock?, perPersonLimit?, requiresApproval, active }` | `201` catalogue item | 403 | RWD-02 |
| PATCH | `/camps/{campId}/rewards/catalogue/{itemId}` | any field of POST. `If-Match` | catalogue item | 403; 412 | RWD-02 |
| GET | `/camps/{campId}/rewards/ledger` | `?personId&type&from&to&page&limit`. Needs `rewards.manage` | `{ items: (LedgerEntry & { person: { id, name, houseNumber? } })[], total }` | 403 | RWD-02 |
| POST | `/camps/{campId}/rewards/adjustments` | `{ personId, points (non-zero integer), reason, sourceRef? }`. `Idempotency-Key` required | `201 LedgerEntry` | 403 `self_adjustment_prohibited`; 409 `duplicate` (same `sourceRef` already awarded); 422 | RWD-02 |
| POST | `/camps/{campId}/rewards/ledger/{entryId}/reverse` | `{ reason }`. `Idempotency-Key` required | `201 LedgerEntry` (`type: "reversal"`) | 403 `self_adjustment_prohibited`; 409 `already_reversed`, `not_reversible` (reversal entries) | RWD-02 |

## Marketplace

Plus plan: `423 plan_locked` (`feature: "marketplace"`) on Starter. Only verified, current listings and staff are
returned; anything else is 404. No response includes a staff member's employer household, house number, address,
personal phone or email.

`ListingSummary` = `{ id, staff: { id, displayName, photoUrl? }, headline, services: string[], languages: string[], availability: { weekdays: (1-7)[], timesOfDay: ("morning"|"afternoon"|"evening")[] }, verifiedAt, listedAt }`.
`ContactRequest` = `{ id, listing: { id, displayName, headline }, service, weekdays?: (1-7)[], startDate?, message, status: "sent"|"accepted"|"declined"|"withdrawn"|"expired", sentBy: { id, name }, sentAt, expiresAt, decidedAt?, conversationId?, version }`.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/marketplace/listings` | `?q&service[]&language[]&weekday[]&timeOfDay[]&page&limit` | `{ items: ListingSummary[], total }` | 403 | MKT-01 |
| GET | `/camps/{campId}/marketplace/listings/{listingId}` | — | `ListingSummary` + `{ about, experienceYears?, verification: { verifiedAt, verifiedByRole, checks: ("id_check"\|"reference_check"\|"right_to_work")[] }, myRequest?: ContactRequest (household's open or latest) }` | 403 | MKT-02 |
| POST | `/camps/{campId}/marketplace/listings/{listingId}/contact-requests` | `{ service, weekdays?, startDate?, message }`. `Idempotency-Key` | `201 ContactRequest` | 403 `forbidden`; 409 `duplicate` (open request exists; `current` = it), `listing_unavailable`; 422; 429 `rate_limited` | MKT-02 |
| GET | `/camps/{campId}/marketplace/contact-requests/mine` | `?status&page&limit` | `{ items: ContactRequest[], total, openCount }` — the caller's household | 403 | MKT-01 |
| POST | `/camps/{campId}/marketplace/contact-requests/{requestId}/withdraw` | — `If-Match`, `Idempotency-Key` | `ContactRequest` (`status: "withdrawn"`) | 403; 409 `already_decided`; 412 | MKT-01, MKT-02 |
| GET | `/camps/{campId}/marketplace/staff` | `?q&role&language&page&limit` | `{ items: { id, displayName, photoUrl?, roles: string[], languages: string[], verification: { verifiedAt, checks, expiresAt? (ADM only) }, listingId? }[], total }` | 403 | MKT-03 |
| POST | `/camps/{campId}/reports` | `{ targetType: "marketplace_listing" \| …, targetId, category: "safety"\|"spam"\|"inappropriate"\|"other", details? }`. `Idempotency-Key`. Shared by `ReportDialog`; keep one row when merging with other modules | `201 { reportId }` | 409 `duplicate` (already reported by caller); 429 | MKT-02 |

## Feedback

Starter plan. Ideas, comments, polls and surveys are audience-filtered; items outside the caller's audience, or pending review / hidden for non-authors, return 404. Lists use `?page=&limit=` driven by URL search params.

`IdeaSummary` = `{ id, title, excerpt, status: "open"|"under_review"|"planned"|"in_progress"|"done"|"declined"|"merged", category?, author: { id, name }, createdAt, editedAt?, voteCount, myVote: "up"|"down"|null, commentCount, moderation: "published"|"pending_review"|"hidden" }`.
`Poll` = `{ id, question, options: { id, label, count? }[], multiple, maxChoices?, anonymous, allowVoteChange, resultsVisibility: "always"|"after_vote"|"after_close", opensAt, closesAt, status: "scheduled"|"open"|"closed", myVotes: string[], totalVotes?, version }`.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/feedback/ideas` | `?sort=top\|new&status&category&q&mine&view=manage&page&limit` | `{ items: IdeaSummary[], total, page }` | 403 | FBK-01, FBK-04 |
| GET | `/camps/{campId}/feedback/ideas/similar` | `?q` (3+ chars) | `{ items: { id, title, status, voteCount }[] }` (max 5) | 422 `query_too_short` | FBK-01 |
| POST | `/camps/{campId}/feedback/ideas` | `{ title, description, category?, notDuplicateOf?: string[] }`. `Idempotency-Key` | `201 Idea` | 403; 409 `duplicate` (`current.candidates`); 429 | FBK-01 |
| GET | `/camps/{campId}/feedback/ideas/{ideaId}` | — | `Idea` = `IdeaSummary` + `{ description, updates: { status, comment, actor: { name, roleLabel }, at }[], mergedInto?: { id, title }, hiddenReason?, permissions: { canEdit, canWithdraw, canVote, voteBlockedReason?, canComment }, version }` | — | FBK-02 |
| PATCH | `/camps/{campId}/feedback/ideas/{ideaId}` | `{ title?, description?, category? }`. `If-Match` | `Idea` | 403; 409 `not_editable`; 412 | FBK-02 |
| POST | `/camps/{campId}/feedback/ideas/{ideaId}/withdraw` | — `If-Match` | `204` | 403; 409 `not_editable` | FBK-02 |
| PUT | `/camps/{campId}/feedback/ideas/{ideaId}/vote` | `{ value: "up"\|"down" }`. `Idempotency-Key` | `{ voteCount, myVote, votesRemaining: integer\|null }` | 403 `own_idea_vote_prohibited`; 409 `vote_limit_reached`, `voting_closed`, `household_already_voted`, `vote_change_not_allowed` | FBK-01, FBK-02 |
| DELETE | `/camps/{campId}/feedback/ideas/{ideaId}/vote` | — | same as PUT | 409 `vote_change_not_allowed`, `voting_closed` | FBK-01, FBK-02 |
| GET | `/camps/{campId}/feedback/ideas/{ideaId}/comments` | `?page&limit` | `{ items: { id, parentId?, author, body, createdAt, editedAt?, deleted, moderation, permissions: { canEdit, canDelete } }[], total }` | — | FBK-02 |
| POST | `/camps/{campId}/feedback/ideas/{ideaId}/comments` | `{ body, parentId? }`. `Idempotency-Key` required | `201 Comment` | 403; 409 `comments_closed`; 429 | FBK-02 |
| PATCH | `/camps/{campId}/feedback/comments/{commentId}` | `{ body }`. `If-Match` | `Comment` | 403; 412 | FBK-02 |
| DELETE | `/camps/{campId}/feedback/comments/{commentId}` | — | `204` | 403 | FBK-02 |
| POST | `/camps/{campId}/feedback/ideas/{ideaId}/status` | `{ status, comment }`. `If-Match`. Needs `feedback.manage` | `Idea` | 403; 409 `already_merged`; 412 | FBK-04 |
| POST | `/camps/{campId}/feedback/ideas/{ideaId}/merge` | `{ targetIdeaId, comment }`. `If-Match` | `{ target: Idea }` | 403; 409 `already_merged`, `invalid_target`; 412 | FBK-04 |
| GET | `/camps/{campId}/feedback/settings/effective` | — | `{ voteType: "up_only"\|"up_down", unit: "person"\|"household", maxOpenVotes: integer\|null, votesRemaining: integer\|null, allowVoteChange, allowSelfVote, categories: string[] }` | — | FBK-01 |
| GET | `/camps/{campId}/feedback/settings` | Needs `feedback.manage` | `{ voting: { voteType, unit, maxOpenVotes, allowVoteChange, allowSelfVote, closeOnStatuses: string[] }, moderation: { ideas, comments: "post_then_review"\|"review_first" }, duplicates: "off"\|"fewer"\|"more", categories: string[], version }` | 403 | FBK-04 |
| PUT | `/camps/{campId}/feedback/settings` | same shape. `If-Match` | same | 403; 412 | FBK-04 |
| GET | `/camps/{campId}/feedback/polls` | `?status&view=manage&page&limit` | `{ items: Poll[], total }` | — | FBK-01, FBK-04 |
| PUT | `/camps/{campId}/feedback/polls/{pollId}/vote` | `{ optionIds: string[] }`. `Idempotency-Key` | `Poll` | 409 `poll_closed`, `vote_change_not_allowed`; 422 `too_many_options` | FBK-01 |
| POST | `/camps/{campId}/feedback/polls` | `{ question, options: string[], multiple, maxChoices?, anonymous, allowVoteChange, resultsVisibility, audience, opensAt?, closesAt }`. `Idempotency-Key` | `201 Poll` | 403 | FBK-04 |
| POST | `/camps/{campId}/feedback/polls/{pollId}/close` | — `If-Match` | `Poll` | 403; 409 `poll_closed` | FBK-04 |
| GET | `/camps/{campId}/feedback/surveys` | `?status&view=manage&page&limit` | `{ items: { id, title, closesAt, anonymous, estimatedMinutes, questionCount, status, myStatus?: "not_started"\|"submitted", responseCount?, audienceCount? (manage) }[], total }` | — | FBK-01, FBK-04 |
| POST | `/camps/{campId}/feedback/surveys` | `{ title }` | `201 Survey` (draft) | 403 | FBK-04 |
| GET | `/camps/{campId}/feedback/surveys/{surveyId}` | `?view=manage` | `Survey` = `{ id, title, intro, anonymous, audience, opensAt, closesAt, status, questions: { id, type: "single"\|"multiple"\|"scale"\|"text", prompt, required, options?, maxChoices?, scale?: "1-5"\|"0-10", scaleLabels? }[], questionsLocked, myStatus, version }` | — | FBK-03, FBK-05 |
| PATCH | `/camps/{campId}/feedback/surveys/{surveyId}` | any Survey field. `If-Match` | `Survey` | 403; 409 `questions_locked`, `anonymity_locked`; 412 | FBK-05 |
| POST | `/camps/{campId}/feedback/surveys/{surveyId}/publish` | — `If-Match`, `Idempotency-Key` | `Survey` | 403; 412; 422 | FBK-05 |
| POST | `/camps/{campId}/feedback/surveys/{surveyId}/close` | — `If-Match` | `Survey` | 403; 409 `already_closed` | FBK-05 |
| DELETE | `/camps/{campId}/feedback/surveys/{surveyId}` | — (drafts only) | `204` | 403; 409 `not_draft` | FBK-05 |
| POST | `/camps/{campId}/feedback/surveys/{surveyId}/responses` | `{ answers: { questionId, value }[] }`. `Idempotency-Key` required | `201 { submittedAt }` (anonymous: no identity stored with answers) | 409 `already_responded`, `survey_closed`; 422 | FBK-03 |
| GET | `/camps/{campId}/feedback/surveys/{surveyId}/results` | Needs `feedback.manage` | `{ responseCount, audienceCount, suppressed, questions: { questionId, distribution?: { optionId \| value, count }[], average?, textAnswers?: { items: string[], total } }[] }` | 403 | FBK-05 |
| GET | `/camps/{campId}/audiences/options` | `?q` | `{ items: { type: "all_residents"\|"committee"\|"role"\|"house", id?, label, memberCount }[] }` | 403 | FBK-04, FBK-05 |
| POST | `/camps/{campId}/reports` | `{ targetType: "idea"\|"idea_comment"\|…, targetId, category, details? }`. `Idempotency-Key`. Shared with `ReportDialog`; keep one row when merging | `201 { reportId }` | 409 `duplicate`; 429 | FBK-02 |

## Bus duty

All paths are relative to `NEXT_PUBLIC_API_URL` and camp-scoped under `/camps/{campId}` (abbreviated `…` below). Every bus
endpoint requires the `bus` entitlement and returns:

- 423 `plan_locked` when the camp lacks the entitlement.
- 403 `bus_not_participant` for hidden households (declined, private transport, not eligible).
- 404 for IDs from another camp.

Child names, grades and schools appear only where marked "(child data)", and only for that child's guardians, the
run's assigned volunteers and `COO:bus`/`ADM`. Every mutation accepts `Idempotency-Key`. It is required on
attendance, claims, release, swaps, swap responses, assignments, check-in, manifest status, live status, notices
and decisions. Versioned records use `If-Match` and return 412 `version_mismatch` with `problem.current`. Times
are camp-zone `HH:mm`, dates are `YYYY-MM-DD` and instants are UTC.

Shared shapes:

- `ActionState`: `{ allowed: boolean, code?, reason? }`, with the codes listed in screens.md (bus) business rule 22.
- `Shift`: `{ id, termId, busId, busName, routeName, date, direction: "am"\|"pm"\|"other", templateName, start,
  end, timeZone, staffing: { required, filled }, volunteers: [{ userId, name }], status, swapPending, myActions:
  { claim?, release?, swap?: ActionState }, version }`.
- `Ride` (child data): `{ id, child: { id, firstName }, date, direction, busName?, stop: { id, name, time },
  status: "riding"\|"not_riding", late, reasonCode?, cutoffAt, blockedDate?: { reason }, version }`.
- `ManifestEntry` (child data): `{ id, childLabel ("Mia K."), grade, stopId, status: "expected"\|"not_riding"\|"boarded"\|"absent"\|"dropped_off",
  notRidingReason?, statusAt?, statusBy?, version }`.
- `LiveStatus`: `{ id, busId, date, direction, type: "heading_home"\|"five_minutes"\|"delay"\|"departed"\|"arrived"\|"route_change"\|"cancelled"\|"emergency",
  message, delayMinutes?, routeChange?, actor: { id, name }, postedAt, corrected?: { at, by, original }, retracted?:
  { at, by, reason }, eta?: { stopTime } (only for the caller's stop, only when enabled and consented), version }`.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `…/bus/dashboard` | — | `{ term, enrollment: { status, childrenCount, buses[], amStop, pmStop, duty }, todayBusIds[] }` | 403 `bus_not_participant` | BUS-01 |
| GET | `…/bus/rides` | `?from&days` (≤20) | `{ items: Ride[], nextFrom }` (child data, own household) | 403 | BUS-01 |
| PUT | `…/bus/rides/{rideId}/attendance` | `Idempotency-Key`; `{ status, reasonCode?, note?, clientRecordedAt }` | `Ride` | 403 `not_guardian`; 409 `cutoff_passed`, `blocked_date`; 422 | BUS-01 |
| GET | `…/bus/rides/{rideId}/history` | — | `{ items: [{ status, reasonCode, note?, late, actor, at }] }` | 403 | BUS-01 |
| GET | `…/bus/enrollment/options` | — | `{ term, window: { opensAt, closesAt, lateUntil? }, children: [{ id, firstName, schoolId?, grade? }] (child data), schools[], grades[], stops[], reasonCodes[], adults[], quotaPreview, termsSlug }` | 403 `not_guardian`, `not_eligible` | BUS-02, BUS-03 |
| GET | `…/bus/enrollment` | — | `Enrollment` (children with pattern `{ am: weekday[], pm: weekday[] }`, stops, exceptions, contacts, duty, status, version) (child data) | 403 | BUS-02, BUS-03 |
| PUT | `…/bus/enrollment/draft` | `If-Match` (absent on first save); `EnrollmentDraft` | `EnrollmentDraft` + `version` | 412; 422 | BUS-02 |
| POST | `…/bus/enrollment/submit` | `Idempotency-Key`; `{ draftVersion, acceptTerms: true }` | `{ status: "enrolled"\|"late_pending", enrollmentId }` | 409 `window_closed`, `late_enrollment_closed`, `capacity_reached` (enrollment kept, assignment pending), `term_not_published`; 422 | BUS-02 |
| POST | `…/bus/enrollment/decline` | `{ reason: "private_transport"\|"not_needed"\|"other", note? }` | `{ busStatus }` | 409 `window_closed`; 422 | BUS-02 |
| GET | `…/bus/enrollment/change-requests` | `?status=open\|all` | `{ items: ChangeRequest[] }` | 403 | BUS-01, BUS-03 |
| POST | `…/bus/enrollment/change-requests` | `Idempotency-Key`; `{ type: "rides"\|"stop"\|"add_child"\|"remove_child"\|"bus"\|"leave", childId?, details, effectiveDate, reason }` | `201 ChangeRequest` | 409 `request_open`, `late_enrollment_closed`; 422 | BUS-03 |
| DELETE | `…/bus/enrollment/change-requests/{requestId}` | — | `204` | 409 `already_decided` | BUS-01, BUS-03 |
| GET | `…/bus/duty` | `?from&to&busId&direction&open&mine` | `{ items: Shift[] }` | 403 `not_duty_eligible` | BUS-04 |
| GET | `…/bus/duty/summary` | — | `{ required, claimed, completed, credits: { verified, pending }, adjustments[], release: { mode, state, opensAt?, closesAt?, tier? }, nextShift?, incomingSwaps }` | 403 | BUS-01, BUS-04 |
| GET | `…/bus/shifts` | `?termId&busId&date&staffing=under&sort&page` | `{ items: Shift[], total }` | 403 | BUS-14 |
| GET | `…/bus/shifts/{shiftId}` | — | `Shift` + `{ checkIns[], credit: { status, reason?, by? }, issues[], manifestRefs[] }` | 403 `not_assigned` | BUS-05 |
| GET | `…/bus/shifts/{shiftId}/history` | — | `{ items: AuditEntry[] }` | 403 | BUS-05 |
| POST | `…/bus/shifts/{shiftId}/claims` | `Idempotency-Key`; `{ shiftVersion }` | `Shift` | 409 `shift_full`, `overlap`, `bus_conflict`, `blocked_date`, `quota_cap`, `window_not_open`, `window_closed`, `assigned_slots_only`, `coordinator_assigned`, `tier_not_eligible`, `shift_started`; 403 `not_duty_eligible` | BUS-04 |
| POST | `…/bus/shifts/{shiftId}/release` | `Idempotency-Key`; `{ reason? }` | `Shift` | 409 `below_minimum`, `replacement_deadline_passed`, `swap_pending`, `shift_started` | BUS-04 |
| GET | `…/bus/shifts/{shiftId}/swap-candidates` | `?q` | `{ items: [{ userId, name, houseNumber, eligible, reason?, shifts[] }] }` | 403 | BUS-04, BUS-05, BUS-14 |
| POST | `…/bus/shifts/{shiftId}/swaps` | `Idempotency-Key`; `{ replacementUserId, exchangeShiftId?, note? }` | `201 Swap` (`state: "awaiting_replacement"`) | 409 `swap_pending`, `replacement_ineligible`, `shift_started` | BUS-04 |
| GET | `…/bus/swaps` | `?direction=incoming\|outgoing` | `{ items: Swap[] }` | — | BUS-04 |
| POST | `…/bus/swaps/{swapId}/accept` | `Idempotency-Key` | `Swap` (`awaiting_coordinator`; original stays assigned) | 409 `replacement_ineligible`, `already_decided` | BUS-04 |
| POST | `…/bus/swaps/{swapId}/decline` | `{ reason? }` | `Swap` | 409 `already_decided` | BUS-04 |
| POST | `…/bus/swaps/{swapId}/cancel` | — | `Swap` | 409 `already_decided` | BUS-04 |
| POST | `…/bus/shifts/{shiftId}/check-in` | `Idempotency-Key` | `Shift` | 409 `outside_check_in_window`; 403 `not_assigned` | BUS-05 |
| POST | `…/bus/shifts/{shiftId}/complete` | `Idempotency-Key` | `Shift` | 409 `manifest_open`, `not_checked_in` | BUS-05 |
| POST | `…/bus/shifts/{shiftId}/issues` | `{ category, urgency, description, photoUploadIds[] }` | `201 Issue` | 422 | BUS-05 |
| POST | `…/bus/shifts/{shiftId}/credit` | `If-Match`; `{ decision: "verify"\|"decline", reason? }` | `Shift` | 403; 409 `already_decided`; 412 | BUS-05 |
| POST | `…/bus/shifts/{shiftId}/assignments` | `Idempotency-Key`; `{ userId, reason?, override? }` | `Shift` | 409 claim codes (override allowed for `quota_cap` only); 403 `delegation_revoked` | BUS-05, BUS-14 |
| DELETE | `…/bus/shifts/{shiftId}/assignments/{assignmentId}` | `{ reason, confirm? }` | `Shift` | 409 `below_minimum` (repeat with `confirm`) | BUS-14 |
| GET | `…/bus/manifests/{busId}/{date}/{direction}` | — | `{ bus, route, vehicle, capacity, rosterVersion, generatedAt, cancelled?, volunteers[], counts, stops: [{ id, name, time, entries: ManifestEntry[] }], discrepancies[], closedAt? }` (child data) | 403 `not_assigned` | BUS-06 |
| POST | `…/bus/manifests/{busId}/{date}/{direction}/entries/{entryId}/status` | `Idempotency-Key`; `{ status, rosterVersion, override?, correction?, reason? }` | `{ entry: ManifestEntry, counts, discrepancy? }` | 409 `roster_changed`, `invalid_transition`, `manifest_closed`; 422 `reason_required` | BUS-06 |
| GET | `…/bus/manifests/{busId}/{date}/{direction}/entries/{entryId}/history` | — | `{ items: AuditEntry[] }` | 403 | BUS-06 |
| GET | `…/bus/manifests/{busId}/{date}/{direction}/entries/{entryId}/emergency-contact` | — | `{ contacts: [{ name, relationship, phone }] }` (access audit-logged; never cached) | 403 | BUS-06 |
| POST | `…/bus/manifests/{busId}/{date}/{direction}/discrepancies` | `Idempotency-Key`; `{ type: "unlisted_rider"\|"headcount_mismatch", stopId?, note, headcount? }` | `201 Discrepancy` | 422 | BUS-06 |
| POST | `…/bus/manifests/{busId}/{date}/{direction}/close` | `{ rosterVersion }` | `{ closedAt, discrepancies[] }` | 409 `roster_changed`, `already_closed` | BUS-06 |
| POST | `…/bus/discrepancies/{discrepancyId}/resolve` | `{ note }` | `Discrepancy` | 409 `already_resolved` | BUS-09 |
| GET | `…/bus/buses/{busId}/status` | `?date&direction` | `{ current?: LiveStatus, items: LiveStatus[], runs: [{ direction, exists }], etaAvailable }` | 403 `not_on_bus` | BUS-01, BUS-07 |
| POST | `…/bus/buses/{busId}/status` | `Idempotency-Key`; `{ date, direction, type, message, delayMinutes?, routeChange?, templateId?, confirmDuplicate? }` | `201 LiveStatus` | 403 `not_assigned`, `type_not_allowed`; 409 `duplicate_status` (`current` = earlier post); 422 | BUS-07 |
| POST | `…/bus/buses/{busId}/status/{statusId}/correction` | `If-Match`; `{ message, delayMinutes? }` | `LiveStatus` | 403; 409 `retracted`; 412 | BUS-07 |
| POST | `…/bus/buses/{busId}/status/{statusId}/retraction` | `{ reason }` | `LiveStatus` | 403; 409 `already_retracted` | BUS-07 |
| GET | `…/bus/status-templates` | `?type` | `{ items: [{ id, type, message }] }` | — | BUS-07, BUS-16 |
| POST | `…/bus/status-templates` | `{ type, message }` | `201 Template` | 422 `unknown_placeholder` | BUS-16 |
| PATCH / DELETE | `…/bus/status-templates/{templateId}` | `If-Match`; `{ message }` | `Template` / `204` | 412 | BUS-16 |
| PUT | `…/me/consents/bus_eta` | `{ granted: boolean }` | `{ key, granted, at }` (proposed cross-cutting consent endpoint) | — | BUS-07 |
| POST | `…/bus/buses/{busId}/eta-sharing` | `{ date, direction, active }` | `{ active }` | 403 `consent_required`, `eta_disabled`, `not_assigned` | BUS-07 |
| POST | `…/bus/buses/{busId}/eta-sharing/samples` | `{ lat, lng, accuracy, recordedAt }` | `204` (never returned to other users; only the derived stop ETA is) | 403; 429 | BUS-07 |
| GET | `…/bus/buses/{busId}/channel/posts` | `?cursor&limit` | `{ items: [{ id, kind: "roster_change"\|"announcement", version?, busName, routeName, summary?, body?, urgent, author?, attachments[], createdAt }], nextCursor }` (no child data) | 403 `not_on_bus` | BUS-08 |
| POST | `…/bus/buses/{busId}/channel/posts` | `Idempotency-Key`; `{ body, urgent, attachmentUploadIds[] }` | `201 Post` | 403; 429 | BUS-08 |
| DELETE | `…/bus/buses/{busId}/channel/posts/{postId}` | — | `204` | 403; 409 `system_post` | BUS-08 |
| GET | `…/bus/coordinator/dashboard` | `?termId&grade` | `{ stats, today: Run[], discrepancies[], totals: { bySchool, byGrade, byRoute, byWeekday, byDirection }, demand: [{ busId, weekday, direction, riders, capacity }], gaps[], busRequirements[] }` (counts only) | 403 | BUS-09 |
| GET | `…/bus/terms` | — | `{ items: [{ id, name, status, startDate, endDate }] }` | 403 | BUS-09, BUS-10 |
| POST | `…/bus/terms` | `{ name, startDate, endDate }` | `201 Term` | 409 `duplicate`; 422 | BUS-10 |
| GET | `…/bus/terms/{termId}` | — | `Term` (window, lateUntil, grades, schools, cutoffs, afterCutoffPolicy, timeZone, status, version) | 403 | BUS-10 |
| PATCH | `…/bus/terms/{termId}` | `If-Match`; partial `Term` | `Term` | 409 `term_overlap`; 412; 422 | BUS-10 |
| GET | `…/bus/terms/{termId}/planning` | — | `{ grades: [{ grade, children }], demandByDay, routeCapacity, busesNeeded, busesAssigned, quotas, exemptions, readiness: [{ key, done }] }` | 403 | BUS-10 |
| POST | `…/bus/terms/{termId}/publish` | `Idempotency-Key`; `If-Match` | `Term` | 409 `term_incomplete` (`missing[]`), `already_published` | BUS-10 |
| POST | `…/bus/terms/{termId}/close` | `If-Match` | `Term` | 409 | BUS-10 |
| GET / PUT | `…/bus/terms/{termId}/rules` | PUT: `If-Match`; `Rules` | `Rules` | 412; 422 | BUS-11 |
| POST | `…/bus/terms/{termId}/rules/preview` | `Rules` | `{ householdsChanged, overClaimed, details[] }` | 422 | BUS-11 |
| GET | `…/bus/exemptions` | `?status&type&sort&page` | `{ items: Exemption[], total }` | 403 | BUS-11 |
| POST | `…/bus/exemptions` | `{ householdId, type, amount?, reasonCodeId, expiresOn, note? }` | `201 Exemption` | 409 `duplicate`; 422 | BUS-11 |
| PATCH | `…/bus/exemptions/{exemptionId}` | `If-Match`; partial | `Exemption` | 412 | BUS-11 |
| POST | `…/bus/exemptions/{exemptionId}/revoke` | `{ reason }` | `Exemption` | 409 `already_revoked` | BUS-11 |
| GET / POST | `…/bus/reason-codes` | POST: `{ name, appliesTo[], validityDays, active }` | `{ items }` / `201` | 409 `duplicate` | BUS-11, BUS-15 |
| PATCH | `…/bus/reason-codes/{codeId}` | `If-Match`; partial | `ReasonCode` | 412 | BUS-11 |
| GET | `…/bus/audit` | `?subject=rules\|exemptions\|assignments&cursor` | `{ items: AuditEntry[], nextCursor }` | 403 | BUS-11 |
| GET / POST | `…/bus/routes` | POST: `{ name, etaEnabled }` | `{ items: Route[] }` / `201 Route` | 409 `duplicate` | BUS-12 |
| PATCH / DELETE | `…/bus/routes/{routeId}` | `If-Match`; `{ name?, etaEnabled? }` | `Route` / `204` | 409 `route_in_use`; 412 | BUS-12 |
| POST | `…/bus/routes/{routeId}/stops` | `{ name, amTime?, pmTime?, landmark? }` | `201 Stop` | 422 `time_order` | BUS-12 |
| PATCH / DELETE | `…/bus/stops/{stopId}` | `If-Match`; partial | `Stop` / `204` | 409 `stop_in_use`; 412 | BUS-12 |
| PUT | `…/bus/routes/{routeId}/stops/order` | `If-Match`; `{ stopIds[] }` | `Route` | 412 | BUS-12 |
| GET / POST | `…/bus/vehicles` | POST: `{ name, plate?, seats, accessible }` | `{ items }` / `201 Vehicle` | 422 | BUS-12 |
| PATCH | `…/bus/vehicles/{vehicleId}` | `If-Match`; partial (incl. `active`) | `Vehicle` | 409 `vehicle_in_use`; 412 | BUS-12 |
| GET / POST | `…/bus/terms/{termId}/buses` | POST: `{ name, routeId, vehicleId }` | `{ items }` / `201 Bus` | 409 `vehicle_double_booked`, `duplicate` | BUS-12 |
| PATCH | `…/bus/buses/{busId}` | `If-Match`; partial | `Bus` | 409 `vehicle_double_booked`; 412 | BUS-12 |
| GET / POST / PATCH | `…/bus/terms/{termId}/assignments/proposal` | POST: `{}` (generate); PATCH: `If-Match`; `{ moves: [{ enrollmentChildId, busId }] }` | `Proposal` (per-bus capacity table, unplaced riders (child data), version) | 409 `capacity_reached`; 412 | BUS-12 |
| POST | `…/bus/terms/{termId}/assignments/proposal/confirm` | `Idempotency-Key`; `If-Match` | `{ confirmedAt, rosterVersions[] }` | 409 `proposal_stale` | BUS-12 |
| GET / PUT | `…/bus/terms/{termId}/release-settings` | PUT: `If-Match`; `{ mode, windows[], conflictRules }` | `ReleaseSettings` | 409 `window_in_progress`; 412; 422 `window_overlap` | BUS-13 |
| POST | `…/bus/terms/{termId}/release-settings/preview` | `ReleaseSettings` | `{ windows: [{ opensAt, closesAt, eligibleHouseholds }] }` | 422 | BUS-13 |
| POST | `…/bus/terms/{termId}/release-windows/{windowId}/close` | — | `ReleaseSettings` | 409 `not_open` | BUS-13 |
| GET / POST | `…/bus/terms/{termId}/shift-templates` | POST: `{ name, direction, start, end, timeZone, staffing }` | `{ items }` / `201` | 409 `duplicate`; 422 | BUS-14 |
| PATCH / DELETE | `…/bus/terms/{termId}/shift-templates/{templateId}` | `If-Match`; partial | `Template` / `204` | 409 `template_in_use`; 412 | BUS-14 |
| GET / POST | `…/bus/terms/{termId}/blackouts` | POST: `{ date, reason, confirm? }` | `{ items }` / `201` | 409 `shifts_claimed` (repeat with `confirm`), `duplicate` | BUS-14 |
| DELETE | `…/bus/terms/{termId}/blackouts/{blackoutId}` | — | `204` | — | BUS-14 |
| GET | `…/bus/terms/{termId}/holidays` | — | `{ items: [{ date, name }] }` (from school calendar) | — | BUS-14 |
| POST | `…/bus/terms/{termId}/rosters/preview` | `{ templateIds[], weekdays[], range, skipHolidays, fairRotation, strategy, staffingOverrides }` | `{ previewId, shifts, slots, gaps[], fairness, conflicts[] }` | 422 | BUS-14 |
| GET / POST | `…/bus/terms/{termId}/rosters` | POST: `Idempotency-Key`; `{ previewId }` | `{ items: RosterVersion[] }` / `201 RosterVersion` (triggers manifest versions and channel posts) | 409 `preview_stale` | BUS-14 |
| GET | `…/bus/approvals` | `?status&type&sort&page` | `{ items: Approval[], total }` | 403 | BUS-15 |
| GET | `…/bus/approvals/{approvalId}` | — | `Approval` + `{ before, after, impact, documents[], history[] }` (child data where needed) | 403 | BUS-15 |
| POST | `…/bus/approvals/{approvalId}/decision` | `Idempotency-Key`; `If-Match`; `{ decision: "approve"\|"deny", reasonCode?, note? }` | `Approval` | 409 `already_decided`, `awaiting_replacement`, `replacement_ineligible`, `capacity_reached`, `below_minimum`; 403 `delegation_revoked`; 412; 422 `reason_required` | BUS-15 |
| POST | `…/bus/notices/audience-preview` | `{ audience }` | `{ households, volunteers }` | 422 | BUS-16 |
| GET / POST | `…/bus/notices` | POST: `Idempotency-Key`; `{ audience, title, body, urgency, push, email, postToChannels }` | `{ items, total }` / `201 Notice` | 422 `empty_audience`; 429 | BUS-16 |

Real-time topics used: `bus:{busId}:manifest:{date}:{dir}`, `bus:{busId}:status`, `bus:{busId}:channel`,
`user:notifications` and `user:access`. Proposed additions: `bus:term:{termId}:duty` and `bus:coordinator` (see
BUSD-24).

### Bus duty mock notes (batch 6)

- **Backend requests (approved by the product owner on 2026-12-09 as requests for the backend team; not yet in the
  backend spec):**
  - `GET …/bus/me`: the caller's bus context (`busStatus`, guardian, coordinator, `termManager`, personnel buses,
    followed buses, current term, `aiAvailable`). Every BUS screen needs it to decide what to show.
  - `GET …/bus/notices/options`: buses, routes, stops, schools and grades for the BUS-16 audience builder.
  - `GET / PUT …/bus/supervision-rules`: `[{ underAge, adults }]`, the age-based adults-on-board rules on BUS-12.
  - `GET …/bus/terms/{termId}/assistant/suggestions` and `POST …/suggestions/{id}/decision` `{ decision:
    "accept"|"dismiss" }`: Bus Duty Assistant (Premium `ai`; 423 without it).
  - `PUT /me/consents/bus_eta` `{ granted }`: volunteer consent for ETA sharing on BUS-07.
- Real-time `bus:*` events reach only the bus's families, its authorised personnel, duty-eligible volunteers and
  coordinators. Everyone else gets none (the mock filters per bus).
- Releasing a shift inside the replacement deadline creates a `release` approval instead of releasing at once.
- A swap needs the replacement to accept (`awaiting_replacement`), then the coordinator to approve. Approving any
  change bumps the roster version of each bus involved and posts it to that bus channel; roster posts can't be deleted.
- Live status: the same type on the same run within 15 minutes answers 409 `duplicate_status` with `current`.
  Volunteers can post six types, personnel add `emergency`, coordinators can post all. ETA shows only when the route
  allows it, the volunteer consented and sharing is on.
- Manifest status changes made offline are queued (`manifest_status` outbox kind) only for volunteers checked in on
  that run. Each carries the roster version and fails with 409 `roster_changed` if the roster moved on.
- The assistant coordinator can approve, edit the roster and send notices; term, rules, routes and release settings
  are read-only for them (403 `forbidden`).
- Demo races: Bus 2 PM today has one place left; a blackout on a date with claimed shifts answers 409
  `shifts_claimed` until confirmed; assigning a volunteer over the claim limit answers 409 `quota_cap` until
  overridden with a reason.

## HomeConnect Lite and staff workspace

Household-side paths (`/home-connect/…`) derive the household from the session and never take a household ID; any
record ID from another household returns 404. Staff-side paths (`/staff/me/…`) return only records assigned to the
caller; `householdId` (an employer of the caller, from `/staff/me/employers`) selects the employer and any other
value returns 404. Callers without `home_connect.contribute` (household side) or `staff.workspace` (staff side) get
403; Manager-only endpoints return 403 `forbidden` to Contributors. Every endpoint returns 423 `plan_locked`
(`feature: "home_connect"`) below Plus; data is retained. Child data is never returned. Writes marked "Idem." require
`Idempotency-Key` (400 `idempotency_key_required` without it); ticks and check-in/out accept `clientAt` (ISO
instant) and are replayed from the offline outbox. Versioned records return `version` and `ETag`; endpoints marked
"If-Match" return 412 `version_mismatch` with `problem.current`. Money is `{ amountMinor, currency }`. Times of day
are `HH:mm` and local dates `YYYY-MM-DD` in the camp time zone. Paths are relative to `NEXT_PUBLIC_API_URL`.

Shared shapes: `Recurrence = { type: "one_time" | "daily" | "weekly" | "weekdays" | "biweekly" | "monthly" | "custom",
weekdays?: ("mon"…"sun")[], interval?: int, unit?: "day" | "week" | "month", startDate, endDate?, count?, dueTime? }`;
`LeaveRule = { mode: "skip" | "reassign", fallbackPersonId? }`; `PersonRef = { id, name, avatarUrl, kind: "member" |
"staff" }`; `Occurrence = { id, taskId, dueDate, dueTime?, assignee: PersonRef, status: "assigned" | "in_progress" |
"awaiting_verification" | "verified" | "skipped" | "overdue" | "archived", checklist?: { items: [{ id, label, required,
done, doneAt?, doneBy? }] }, timeline: [{ stage, actor?, at, note? }], allowedActions: string[], version }`.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/home-connect/summary` | — | `{ household: { houseNumber }, viewerRole: "manager" \| "contributor", counts: { dueToday, awaitingVerification, groceryToReview?, leavePending? }, today: Occurrence[] (max 8), staff: [{ person: PersonRef, jobRole, scheduledToday?: { start, end }, attendance: "checked_in" \| "checked_out" \| "not_checked_in" \| "on_leave" \| "not_scheduled", checkedInAt? }], groceries: { toReview, activeLists: [{ id, title, shopper: PersonRef, bought, total }] }, mealsToday: [{ meal, title }] }` (review and leave counts omitted for Contributors) | 403 | HCL-01 |
| GET | `/camps/{campId}/home-connect/people` | `?kind=member\|staff&status=active\|invited\|ended` | `{ items: [{ ...PersonRef, homeConnectRole?, jobRole?, status }] }` (adults and staff only) | 403 | HCL-01, HCL-04, HCL-06, HCL-07, HCL-09, HCL-10 |
| GET | `/camps/{campId}/home-connect/people/{personId}` | — | Member: `{ kind: "member", person, homeConnectRole, email?, phone?, version }`. Staff: `{ kind: "staff", person, status: "invited" \| "active" \| "ended", employment: { jobRole, jobTitle?, employmentType, startDate, endDate?, pay?: { amount: Money, frequency } }, schedule: { days: [{ weekday, start, end }] }, next14Days: [{ date, hours?, leave? }], tasks: [{ id, title, recurrence }], version }` (`pay` only for Managers) | 403 | HCL-02 |
| PATCH | `/camps/{campId}/home-connect/members/{personId}` | `{ homeConnectRole: "manager" \| "contributor" }`; If-Match | Member profile | 403 `forbidden`, 409 `last_manager`, 412 | HCL-02 |
| GET | `/camps/{campId}/home-connect/staff/candidates` | `?q=` (min 2 chars) | `{ items: [{ staffUserId?, listingId?, name, avatarUrl, jobRoles[], verified }] }` (never lists other employers) | 403 `forbidden`, 429 | HCL-03 |
| POST | `/camps/{campId}/home-connect/staff` | `{ source: "account" \| "listing" \| "invite", staffUserId?, listingId?, invite?: { name, email?, phone? }, employment: { jobRole, jobTitle?, employmentType, startDate, pay?: { amount: Money, frequency } }, schedule: { days: [{ weekday, start, end }] } }`; Idem. | `201` staff profile (status `active` or `invited`) | 403 `forbidden`, 409 `duplicate` | HCL-03 |
| PATCH | `/camps/{campId}/home-connect/staff/{staffId}` | `{ employment: { … } }` (partial); If-Match | Staff profile | 403 `forbidden`, 409 `staff_inactive`, 412 | HCL-02 |
| PUT | `/camps/{campId}/home-connect/staff/{staffId}/schedule` | `{ days: [{ weekday, start, end }] }`; If-Match | `{ schedule, outsideHours: [{ taskId, occurrenceId, dueDate, dueTime }] }` | 403 `forbidden`, 409 `staff_inactive`, 412 | HCL-02 |
| POST | `/camps/{campId}/home-connect/staff/{staffId}/end-employment` | `{ endDate, reason? }`; Idem. | Staff profile (status `ended` from `endDate`) | 403 `forbidden`, 409 `conflict` (already ended) | HCL-02 |
| POST | `/camps/{campId}/home-connect/staff/{staffId}/invitation/resend` | — ; Idem. | `202` | 403 `forbidden`, 409 `conflict` (not invited), 429 | HCL-02 |
| GET | `/camps/{campId}/home-connect/staff/{staffId}/history` | `?cursor&limit` | `{ items: AuditEntry[], nextCursor }` | 403 | HCL-02 |
| GET | `/camps/{campId}/home-connect/tasks` | `?view=today\|upcoming\|awaiting_verification\|series\|archived&assigneeId&status&recurrence&cursor&limit` | Occurrence views: `{ items: Occurrence[], nextCursor }`. Series views: `{ items: [{ id, title, assignee, recurrence, leaveRule, requiresVerification, nextDue?, archivedAt? }], nextCursor, total }` | 403 | HCL-04 |
| POST | `/camps/{campId}/home-connect/tasks` | `{ title, details?, assigneeId, recurrence: Recurrence, leaveRule?: LeaveRule, requiresVerification, checklistTemplateId?, acknowledgeOutsideHours? }`; Idem. | `201 { task, firstOccurrence: Occurrence }`; assignee notified | 403, 409 `outside_working_hours`, `staff_inactive` | HCL-01, HCL-04 |
| GET | `/camps/{campId}/home-connect/tasks/{taskId}` | `?occurrence={occurrenceId}` | `{ task: { id, title, details, assignee, recurrence, leaveRule, requiresVerification, archivedAt?, version }, occurrence: Occurrence, previous: Occurrence[] (10), next: Occurrence[] (10), viewer: "household" }` | 403 | HCL-05 |
| PATCH | `/camps/{campId}/home-connect/tasks/{taskId}` | `{ scope: "this" \| "future", occurrenceId, title?, details?, assigneeId?, recurrence?, leaveRule?, requiresVerification?, checklistTemplateId? }`; If-Match | Task detail | 403 `forbidden`, 409 `invalid_transition` (archived), 412 | HCL-05 |
| POST | `/camps/{campId}/home-connect/tasks/{taskId}/occurrences/{occurrenceId}/transitions` | `{ action: "start" \| "complete" \| "verify" \| "send_back" \| "skip", note?, clientAt? }`; Idem.; `verify`, `send_back`, `skip` never queued | Occurrence | 403 `forbidden` (verify/send_back/skip by Contributor), 409 `invalid_transition`, `checklist_incomplete` | HCL-01, HCL-04, HCL-05 |
| PUT | `/camps/{campId}/home-connect/tasks/{taskId}/occurrences/{occurrenceId}/items/{itemId}` | `{ done: boolean, clientAt }`; Idem. | `{ item, occurrenceStatus }` | 409 `invalid_transition` (occurrence verified, skipped or archived) | HCL-05 |
| POST | `/camps/{campId}/home-connect/tasks/{taskId}/occurrences/{occurrenceId}/reassign` | `{ assigneeId, scope: "this" \| "future" }`; Idem. | Occurrence | 403 `forbidden`, 409 `invalid_transition`, `staff_inactive` | HCL-04, HCL-05 |
| POST | `/camps/{campId}/home-connect/tasks/{taskId}/archive` | — ; Idem. | Task (`archivedAt` set; future occurrences removed, past kept) | 403 `forbidden`, 409 `conflict` (already archived) | HCL-04, HCL-05 |
| POST | `/camps/{campId}/home-connect/tasks/{taskId}/restore` | — ; Idem. | Task | 403 `forbidden`, 409 `conflict` (not archived) | HCL-05 |
| GET | `/camps/{campId}/home-connect/checklists` | `?status=active\|archived` | `{ items: [{ id, title, assignee, recurrence, leaveRule, today?: { done, total }, archivedAt? }] }` | 403 | HCL-06 |
| POST | `/camps/{campId}/home-connect/checklists` | `{ title, items: [{ label, required }], assigneeId, recurrence, leaveRule?, fromTemplateId? }`; Idem. | `201` checklist | 403, 409 `staff_inactive` | HCL-06 |
| GET | `/camps/{campId}/home-connect/checklists/{checklistId}` | `?date=YYYY-MM-DD` (default today) | `{ checklist: { id, title, items: [{ id, label, required }], assignee, recurrence, leaveRule, version }, run?: { date, items: [{ itemId, done, doneAt?, doneBy? }] } }` | 403 | HCL-06 |
| PATCH | `/camps/{campId}/home-connect/checklists/{checklistId}` | `{ effectiveFrom: date, title?, items?, assigneeId?, recurrence?, leaveRule? }`; If-Match | Checklist | 403 `forbidden`, 412 | HCL-06 |
| POST | `/camps/{campId}/home-connect/checklists/{checklistId}/archive` | — ; Idem. | Checklist | 403 `forbidden`, 409 `conflict` | HCL-06 |
| POST | `/camps/{campId}/home-connect/checklists/{checklistId}/restore` | — ; Idem. | Checklist | 403 `forbidden`, 409 `conflict` | HCL-06 |
| PUT | `/camps/{campId}/home-connect/checklists/{checklistId}/runs/{date}/items/{itemId}` | `{ done: boolean, clientAt }`; Idem. | `{ item, progress: { done, total } }` | 409 `conflict` (no run on that date, checklist archived) | HCL-06 |
| GET | `/camps/{campId}/home-connect/checklist-templates` | `?status=active\|archived` | `{ items: [{ id, title, itemCount, items: [{ label, required }], source: "household" \| "starter", version? }] }` | 403 | HCL-04, HCL-06 |
| POST | `/camps/{campId}/home-connect/checklist-templates` | `{ title, items: [{ label, required }] }`; Idem. | `201` template | 403 | HCL-06 |
| PATCH | `/camps/{campId}/home-connect/checklist-templates/{templateId}` | `{ title?, items? }`; If-Match | Template | 403 (starter templates are read only), 412 | HCL-06 |
| POST | `/camps/{campId}/home-connect/checklist-templates/{templateId}/archive` | — ; Idem. | Template | 403 `forbidden`, 409 `conflict` | HCL-06 |
| GET | `/camps/{campId}/home-connect/groceries/items` | `?status=requested\|approved\|rejected\|on_list\|purchased&requestedBy&store&cursor&limit` | `{ items: [{ id, name, quantity, unit, store?, category, priority: "low" \| "normal" \| "urgent", budgetLabel?, estimatedCost?: Money, mealEntry?: { weekStart, date, meal, title }, note?, status, requestedBy: PersonRef, reviewedBy?, rejectReason?, listId?, version }], nextCursor }` | 403 | HCL-07 |
| POST | `/camps/{campId}/home-connect/groceries/items` | `{ name, quantity, unit, store?, category, priority, budgetLabel?, estimatedCost?, mealEntryRef?, note? }`; Idem. | `201` item (`approved` when created by a Manager, else `requested`) | 403, 409 `duplicate` (same open item) | HCL-07 |
| PATCH | `/camps/{campId}/home-connect/groceries/items/{itemId}` | Any request field; If-Match | Item | 403 `forbidden` (not requester and not Manager), 409 `conflict` (already on a list), 412 | HCL-07 |
| POST | `/camps/{campId}/home-connect/groceries/items/review` | `{ decisions: [{ itemId, version, decision: "approve" \| "reject", reason? }] }`; Idem.; never queued | `{ items: Item[] }` (all-or-nothing) | 403 `forbidden`, 409 `already_decided` (`problem.current` lists the changed items) | HCL-07 |
| GET | `/camps/{campId}/home-connect/groceries/lists` | `?status=active\|reconciled&cursor` | `{ items: [{ id, title, shopper: PersonRef, store?, dueDate, budget?: Money, estimatedTotal: Money, actualTotal: Money, bought, total, status: "assigned" \| "shopping" \| "purchased" \| "receipt_attached" \| "reconciled" }], nextCursor }` | 403 | HCL-07 |
| POST | `/camps/{campId}/home-connect/groceries/lists` | `{ title, itemIds[], shopperId, store?, dueDate, budget? }`; Idem. | `201` list; shopper notified | 403 `forbidden`, 409 `conflict` (item no longer approved or already on a list), `staff_inactive` | HCL-07 |
| GET | `/camps/{campId}/home-connect/groceries/lists/{listId}` | — | `{ list, items: [{ ...Item, purchase?: { state: "purchased" \| "not_available", actualCost?, at, by } }], receipts: [{ id, files: [{ url, contentType }], totalPaid: Money, purchasedAt }], expense?: { id, amount, paidBy }, version }` | 403 | HCL-07 |
| PATCH | `/camps/{campId}/home-connect/groceries/lists/{listId}` | `{ title?, shopperId?, store?, dueDate?, budget?, addItemIds?, removeItemIds? }`; If-Match | List | 403 `forbidden`, 409 `list_locked`, 412 | HCL-07 |
| PUT | `/camps/{campId}/home-connect/groceries/lists/{listId}/items/{itemId}/purchase` | `{ state: "purchased" \| "not_available" \| "open", actualCost?: Money, clientAt }`; Idem. (shopper only) | `{ item, list: { bought, total, actualTotal, status } }` | 403 `forbidden` (not the shopper), 409 `list_locked` | HCL-07 |
| POST | `/camps/{campId}/home-connect/groceries/lists/{listId}/complete` | — ; Idem. (shopper only) | List (`purchased`; unticked items become `not_bought` and return to Approved) | 403 `forbidden`, 409 `list_locked`, `conflict` (nothing ticked) | HCL-07 |
| POST | `/camps/{campId}/home-connect/groceries/lists/{listId}/receipts` | `{ uploadIds[] (1–3, purpose "grocery_receipt"), totalPaid: Money, purchasedAt: date }`; Idem. | List (`receipt_attached`) | 403 `forbidden`, 409 `list_locked`, 422 `upload_not_ready` | HCL-07 |
| POST | `/camps/{campId}/home-connect/groceries/lists/{listId}/reconcile` | `{ items: [{ itemId, toInventory: boolean, location? }], expense: { amount: Money, paidBy: "household_card" \| "household_cash" \| "shopper" } }`; Idem.; If-Match; never queued | `{ list (reconciled), expense: { id, date, amount, paidBy }, inventoryEntries: [] }` | 403 `forbidden`, 409 `already_decided`, `conflict` (no receipt) | HCL-07 |
| GET | `/camps/{campId}/home-connect/inventory` | `?location&cursor` | `{ items: [{ id, name, quantity, unit, location, lastPurchasedAt?, version }], nextCursor }` (Managers only) | 403 `forbidden` | HCL-07 |
| PATCH | `/camps/{campId}/home-connect/inventory/{entryId}` | `{ quantity, location? }`; If-Match | Entry | 403 `forbidden`, 412 | HCL-07 |
| POST | `/camps/{campId}/home-connect/inventory/{entryId}/request` | `{ quantity? }`; Idem. | `201` grocery item | 403, 409 `duplicate` | HCL-07 |
| GET | `/camps/{campId}/home-connect/expenses` | `?month=YYYY-MM&cursor` | `{ items: [{ id, date, store?, listId, listTitle, paidBy, amount: Money }], total: Money, nextCursor }` (Managers only) | 403 `forbidden` | HCL-07 |
| GET | `/camps/{campId}/home-connect/meal-plans/{weekStart}` | — | `{ weekStart, entries: [{ id, date, meal: "breakfast" \| "lunch" \| "dinner" \| "snack", title?, servings?, notes?, groceryRequested: boolean }], updatedBy?, updatedAt?, version }` (empty entries when none) | 403, 422 (`weekStart` not a week start) | HCL-07, HCL-08 |
| PUT | `/camps/{campId}/home-connect/meal-plans/{weekStart}` | `{ entries: [{ date, meal, title?, servings?, notes? }] }`; If-Match (omit on first save) | Meal plan | 403, 412 | HCL-08 |
| POST | `/camps/{campId}/home-connect/meal-plans/{weekStart}/copy` | `{ sourceWeekStart }`; Idem. | Meal plan | 403, 409 `conflict` (target week not empty) | HCL-08 |
| POST | `/camps/{campId}/home-connect/meal-plans/{weekStart}/grocery-items` | `{ lines: [{ entryId, name, quantity, unit, category }] }`; Idem. | `201 { items: Item[] }` | 403, 409 `duplicate` (per line, in `problem.errors`) | HCL-08 |
| GET | `/camps/{campId}/home-connect/attendance` | `?from&to (≤ 92 days)&staffId&cursor&limit` | `{ items: [{ id, date, staff: PersonRef, scheduled?: { start, end }, checkInAt?, checkOutAt?, clientCheckInAt?, clientCheckOutAt?, status: "checked_in" \| "checked_out" \| "not_checked_in" \| "on_leave", corrections: [{ by, at, before, after, reason }], version }], nextCursor, total }` | 403 | HCL-09 |
| POST | `/camps/{campId}/home-connect/attendance/{recordId}/corrections` | `{ checkInAt?, checkOutAt?, reason }`; Idem.; If-Match | Attendance record | 403 `forbidden`, 412 | HCL-09 |
| GET | `/camps/{campId}/home-connect/leave-requests` | `?status=pending\|decided&staffId&cursor` | `{ items: [{ id, staff: PersonRef, type: "annual" \| "sick" \| "unpaid" \| "other", startDate, endDate, partOfDay: "full" \| "morning" \| "afternoon", reason?, status: "pending" \| "approved" \| "declined" \| "cancelled", decidedBy?, decidedAt?, decisionReason?, version }], nextCursor }` | 403 | HCL-09 |
| GET | `/camps/{campId}/home-connect/leave-requests/{leaveId}/impact` | — | `{ occurrences: [{ taskId, occurrenceId, title, dueDate, effect: "skip" \| "reassign", reassignTo?: PersonRef }], checklistRuns: [{ checklistId, title, date, effect, reassignTo? }] }` | 403 `forbidden` | HCL-09 |
| POST | `/camps/{campId}/home-connect/leave-requests/{leaveId}/decision` | `{ decision: "approve" \| "decline", reason? }`; Idem.; If-Match; never queued | Leave request (approval applies leave rules) | 403 `forbidden`, 409 `already_decided`, 412 | HCL-09 |
| GET | `/camps/{campId}/home-connect/recognition` | `?staffId&cursor` | `{ items: [{ id, staff: PersonRef, kind: "thank_you" \| "above_and_beyond" \| "milestone", message, givenBy: PersonRef, createdAt }], nextCursor }` | 403 | HCL-10 |
| POST | `/camps/{campId}/home-connect/recognition` | `{ staffId, kind, message }`; Idem. | `201` recognition; staff notified | 403, 409 `staff_inactive` | HCL-10 |
| GET | `/camps/{campId}/staff/me/employers` | — | `{ items: [{ householdId, houseNumber, adults: [{ id, name }], employment: { jobRole, status } }] }` (active employers only) | 403 | HCL-08, STF-01, STF-02, STF-03, STF-04, STF-05, STF-06 |
| GET | `/camps/{campId}/staff/me/workspace` | `?householdId&date` | `{ household: { id, houseNumber }, schedule?: { start, end }, attendance: { recordId?, status, checkInAt?, checkOutAt? }, onLeave: boolean, checklists: [{ id, title, run: { date, items: [{ itemId, label, required, done }] } }], dueToday: Occurrence[] (max 5), shopping: [{ listId, title, dueDate, bought, total }] }` | 403 | STF-01 |
| POST | `/camps/{campId}/staff/me/attendance/check-in` | `{ householdId, clientAt, note? }`; Idem. | `{ recordId, status: "checked_in", checkInAt, clientCheckInAt }` | 403, 409 `already_checked_in`, 422 `note_required` (not scheduled) | STF-01 |
| POST | `/camps/{campId}/staff/me/attendance/check-out` | `{ householdId, clientAt, note? }`; Idem. | `{ recordId, status: "checked_out", checkOutAt, clientCheckOutAt }` | 403, 409 `not_checked_in` | STF-01 |
| PUT | `/camps/{campId}/staff/me/checklists/{checklistId}/runs/{date}/items/{itemId}` | `{ done: boolean, clientAt }`; Idem. | `{ item, progress: { done, total } }` | 409 `conflict` (reassigned or archived) | STF-01 |
| GET | `/camps/{campId}/staff/me/calendar` | `?from&to (≤ 62 days)&householdId?` | `{ items: [{ id, kind: "work" \| "leave" \| "task" \| "shopping", start, end?, date?, title, status?, householdId, houseNumber, ref: { type, id } }] }` | 403 | STF-02 |
| GET | `/camps/{campId}/staff/me/groceries` | `?householdId` | `{ lists: [List summary where shopper = me], requests: [Item where requestedBy = me, last 30 days] }` | 403 | STF-03 |
| POST | `/camps/{campId}/staff/me/groceries/items` | `{ householdId, name, quantity, unit, store?, category, priority, note? }`; Idem. | `201` item (`requested`) | 403, 409 `duplicate` | STF-03 |
| GET | `/camps/{campId}/staff/me/groceries/lists/{listId}` | — | List detail as household endpoint, without `expense` and other households' data | 403 | STF-03 |
| PUT | `/camps/{campId}/staff/me/groceries/lists/{listId}/items/{itemId}/purchase` | `{ state, actualCost?, clientAt }`; Idem. | `{ item, list: { bought, total, actualTotal, status } }` | 409 `list_locked` | STF-03 |
| POST | `/camps/{campId}/staff/me/groceries/lists/{listId}/complete` | — ; Idem. | List | 409 `list_locked`, `conflict` | STF-03 |
| POST | `/camps/{campId}/staff/me/groceries/lists/{listId}/receipts` | `{ uploadIds[], totalPaid: Money, purchasedAt }`; Idem. | List | 409 `list_locked`, 422 `upload_not_ready` | STF-03 |
| GET | `/camps/{campId}/staff/me/leave-requests` | `?householdId&cursor` | `{ items: LeaveRequest[], nextCursor }` | 403 | STF-04 |
| POST | `/camps/{campId}/staff/me/leave-requests` | `{ householdId, type, startDate, endDate, partOfDay, reason? }`; Idem. | `201` leave request (`pending`); household Managers notified | 403, 409 `leave_overlap` | STF-04 |
| POST | `/camps/{campId}/staff/me/leave-requests/{leaveId}/cancel` | — ; Idem. | Leave request (`cancelled`) | 409 `already_decided` | STF-04 |
| GET | `/camps/{campId}/staff/me/tasks` | `?householdId&view=today\|upcoming\|done&cursor` | `{ items: Occurrence[], nextCursor }` | 403 | STF-05 |
| GET | `/camps/{campId}/staff/me/tasks/{taskId}` | `?occurrence` | `{ task (no `version`), occurrence: Occurrence, viewer: "staff", household: { houseNumber }, createdBy: PersonRef }` | 403 | HCL-05 |
| POST | `/camps/{campId}/staff/me/tasks/{taskId}/occurrences/{occurrenceId}/transitions` | `{ action: "start" \| "complete", note?, clientAt }`; Idem. | Occurrence | 409 `invalid_transition`, `checklist_incomplete` | HCL-05, STF-01, STF-05 |
| PUT | `/camps/{campId}/staff/me/tasks/{taskId}/occurrences/{occurrenceId}/items/{itemId}` | `{ done: boolean, clientAt }`; Idem. | `{ item, occurrenceStatus }` | 409 `invalid_transition` | HCL-05 |
| GET | `/camps/{campId}/staff/me/meal-plans/{weekStart}` | `?householdId` | Meal plan (read only, no `version`) | 403 | HCL-08 |
| GET | `/camps/{campId}/staff/me/recognition` | `?householdId?&cursor` | `{ items: [{ id, kind, message, givenBy: { name }, houseNumber, createdAt }], nextCursor }` | 403 | STF-06 |

Proposed real-time topic (not yet in README.md (Architecture)): `household:{householdId}:home-connect`, authorised for the
household's adults and active staff; staff receive only events about records assigned to them. Events: `task.updated`,
`checklist.run.updated`, `grocery.item.updated`, `grocery.list.updated`, `checkin.updated`, `leave.updated`;
`data` carries IDs and status only, never free text.

### HomeConnect mock notes (batch 7)

**Status (2026-12-09):** every proposed HomeConnect field and endpoint below is approved by the client as a backend request.

- **Proposed fields and endpoints (requests for the backend team):**
  - `Recurrence.skipDates: string[]`: dates a series doesn't happen on (holidays, days away).
  - `Employment.permissions: ("request_groceries" | "shop" | "view_meal_plan")[]`: what the staff member may do,
    edited with "Edit role". Without `request_groceries` the staff request endpoint answers 403; without `shop` they
    can't be a list's shopper (422 on `shopperId`).
  - `MealEntry.ingredients: Ingredient[]`: kept with the dish so "Add ingredients to groceries" can prefill lines.
  - `Occurrence.status` gains `completed` (done, no check needed). `Occurrence.assigneeOnLeave` (`approved` |
    `pending`) and `leaveNote` flag a task whose assignee is on leave and whose series has no leave rule, so the
    household sees "Reassign".
  - `GET / POST …/home-connect/house-requests`, `PATCH …/house-requests/{id}` `{ status?, assigneeId?, note? }`
    (If-Match): basic household maintenance, private to the household and separate from camp maintenance.
  - `HouseholdSummary.assistant { plan: "premium" | "locked", suggestions[] }` and
    `POST …/home-connect/assistant/suggestions/{id}/decision` `{ decision: "accept" | "dismiss" }`: Household
    Assistant (Premium `ai`; 423 without it).
  - Receipts: `allowDuplicate?: boolean` on the receipt body. A receipt whose file hash matches one already attached
    answers 409 `duplicate_receipt` unless `allowDuplicate` is true.
  - Staff check-in on a day of approved full-day leave answers 409 `on_leave`; on an unscheduled day without a note,
    422 `note_required`.
- Household endpoints derive the household from the session: another household's ids answer 404, and admins without a
  household role get 403 with the private-household copy.
- Offline: checklist ticks (`checklist_tick`), task-step ticks (`task_tick`), purchase ticks (`purchase_tick`) and
  check-ins (`staff_check_in`) are queued with the tap time (`clientAt`) and an Idempotency-Key. Every HomeConnect outbox
  item carries `domain: "home_connect"` and `staff`, so committee and group ticks (same `task_tick` kind) are never
  replayed by HomeConnect screens, or the other way round.

## Maintenance

Camp-scoped paths are relative to `/camps/{campId}`. Deep-link paths (`/maintenance-links/…`) are public and sit
outside any camp. Photo uploads use the cross-cutting `POST /camps/{campId}/uploads` (purpose
`maintenance_photo`, images only, 10 MB) and `…/uploads/{uploadId}/complete`.

Shared shapes:

- `MaintenanceRequest` — `{ id, reference ("MR-1042"), status: "submitted" | "assigned" | "in_progress" |
  "awaiting_parts_or_access" | "completed" | "closed" | "reopened" | "cancelled", category: { id, name },
  location: { type: "house" | "common", houseNumber?, areaId?, areaName?, details? }, urgency: "low" | "normal" |
  "high" | "emergency", priority?: "P1" | "P2" | "P3" | "P4", description, photos: [{ uploadId, url, thumbUrl }],
  accessTimes: { anyTime, slots: [{ weekdays: ("mon"…"sun")[], window: "morning" | "afternoon" | "evening" }] },
  someoneHome, accessNotes?, requester: { firstName, houseNumber, name? }, assignee?: { id, name, avatarUrl },
  scheduledVisit?: { date, start, end }, overdue, escalated, completedAt?, reopenUntil?, allowedTransitions[],
  allowedActions[], unreadCount, version, createdAt, updatedAt }`. The API returns a role projection: crew get
  `requester.firstName` and `houseNumber` only (no `name`, no household members, no contact fields); residents
  do not get `priority` or internal fields.
- `TimelineEntry` — `{ id, type: "status" | "assignment" | "priority" | "schedule" | "escalation" | "reopen" |
  "photo", from?, to?, note?, actor: { id, name, role }, occurredAt }` (immutable).
- `MaintenanceMessage` — `{ id, visibility: "resident" | "internal", body, attachments: [{ uploadId, url, name,
  contentType, size }], author: { id?, name, role }, via: "app" | "email", createdAt }`.
- `RoutingRule` — `{ id, name, position, isDefault, conditions: { categoryIds[], locations: ("house" |
  areaId)[], urgencies[] }, recipientIds[], inboxIds[], escalationRecipientIds[], emailTypes: ("new_request" |
  "status_change" | "escalation")[], version }`.
- `Recipient` / `Inbox` — `{ id, name | label, email, status: "pending_verification" | "verified" | "bounced" |
  "disabled", useAsReplyTo? (inbox), ruleCount, lastDeliveryAt?, version }`.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/maintenance/categories` | — | `{ items: [{ id, name, description?, active }] }` | 403 | MNT-02, MNT-04, MNT-06 |
| GET | `/camps/{campId}/maintenance/locations` | — | `{ items: [{ id, name }] }` (common areas only) | 403 | MNT-02, MNT-04, MNT-06 |
| GET | `/camps/{campId}/maintenance/households-for-staff` | — (STF caller) | `{ items: [{ householdId, houseNumber }] }` (no member names) | 403 `forbidden` (caller is not STF) | MNT-02 |
| GET | `/camps/{campId}/maintenance/requests` | `?scope=household\|assigned\|all&queue=unassigned\|open\|overdue\|escalated\|awaiting\|completed\|cancelled\|all&q&categoryId&urgency&priority&assigneeId&locationType&areaId&from&to&sort&summary=true&cursor&limit` | `{ items: MaintenanceRequest[] (list projection), nextCursor, total?, summary?: { unassigned, overdue, escalated, awaiting } }` | 403 (`scope=all` without `maintenance.manage`; `assigned` for non-CRW; STF any scope) | MNT-01, MNT-04, MNT-05 |
| POST | `/camps/{campId}/maintenance/requests` | `Idempotency-Key`; `{ householdId? (STF only), categoryId, description, location: { type, areaId?, details? }, urgency, photoUploadIds[], accessTimes, someoneHome, accessNotes? }` | `201 MaintenanceRequest` (STF receive `{ id, reference, houseNumber }` only) | 400 `idempotency_key_required`, 403 `forbidden` (household not linked to staff), 409 `upload_not_ready`, 422 `possible_access_code`, 429 `rate_limited` | MNT-02 |
| GET | `/camps/{campId}/maintenance/requests/{requestId}` | — | `MaintenanceRequest` + `ETag` | 403, 404 (other household, unassigned crew, other camp) | MNT-03 |
| PATCH | `/camps/{campId}/maintenance/requests/{requestId}` | `If-Match`; `{ description?, location.details?, accessTimes?, someoneHome?, accessNotes? }` (requester household, `submitted` only) | `MaintenanceRequest` | 409 `not_editable` (no longer Submitted), 412 `version_mismatch`, 422 `possible_access_code` | MNT-03 |
| POST | `/camps/{campId}/maintenance/requests/{requestId}/cancel` | `If-Match`; `{ reason? }` | `MaintenanceRequest` | 403, 409 `already_assigned`, 412 | MNT-03 |
| POST | `/camps/{campId}/maintenance/requests/{requestId}/status` | `If-Match`; `{ to, note?, photoUploadIds[] }` | `{ request: MaintenanceRequest, entry: TimelineEntry }` | 403 (not assigned crew or coordinator), 409 `invalid_transition`, 412, 422 `note_required` | MNT-03, MNT-05 |
| POST | `/camps/{campId}/maintenance/requests/{requestId}/assignment` | `If-Match`; `{ assigneeId \| null, note? }` | `{ request, entry }` | 403 `forbidden`, `delegation_revoked`; 409 `assignee_inactive`, `request_closed`; 412 | MNT-03, MNT-04 |
| POST | `/camps/{campId}/maintenance/requests/bulk-assign` | `Idempotency-Key`; `{ assigneeId, note?, items: [{ requestId, version }] }` | `{ results: [{ requestId, reference, ok, code?, detail? }] }` | 403, 409 `assignee_inactive`, 422 (more than 100 items) | MNT-04 |
| PATCH | `/camps/{campId}/maintenance/requests/{requestId}/triage` | `If-Match`; `{ priority?, scheduledVisit?: { date, start, end } \| null, escalated?: false }` | `{ request, entries: TimelineEntry[] }` | 403, 409 `request_closed`, 412, 422 (`date` `in_past`, `end` `before_start`) | MNT-03, MNT-04 |
| POST | `/camps/{campId}/maintenance/requests/{requestId}/escalate` | `If-Match`; `{ reason }` | `{ request, entry }` | 403, 409 `already_escalated`, 412 | MNT-03, MNT-04 |
| POST | `/camps/{campId}/maintenance/requests/{requestId}/reopen` | `If-Match`; `{ reason }` | `{ request, entry }` | 403, 409 `reopen_window_closed`, `invalid_transition`; 412 | MNT-03, MNT-04 |
| POST | `/camps/{campId}/maintenance/requests/{requestId}/confirm-resolved` | `If-Match` | `{ request, entry }` (status `closed`) | 403 (not requester household), 409 `invalid_transition`, 412 | MNT-03 |
| POST | `/camps/{campId}/maintenance/requests/{requestId}/close` | `If-Match`; `{ note? }` | `{ request, entry }` | 403, 409 `invalid_transition`, 412 | MNT-03, MNT-04 |
| GET | `/camps/{campId}/maintenance/requests/{requestId}/messages` | `?visibility=resident\|internal&cursor&limit` | `{ items: MaintenanceMessage[], nextCursor }` | 403 (`internal` for residents) | MNT-03 |
| POST | `/camps/{campId}/maintenance/requests/{requestId}/messages` | `Idempotency-Key` (required); `{ visibility, body, attachmentUploadIds[] }` | `201 MaintenanceMessage` | 400 `idempotency_key_required`, 403 (`internal` for residents), 409 `request_closed`, 429 `rate_limited` | MNT-03 |
| POST | `/camps/{campId}/maintenance/requests/{requestId}/photos` | `Idempotency-Key`; `{ photoUploadIds[] }` | `{ photos, entry }` | 403, 409 `request_closed`, `photo_limit_reached` (max 12 per request), `upload_not_ready` | MNT-03 |
| GET | `/camps/{campId}/maintenance/requests/{requestId}/timeline` | `?cursor&limit` | `{ items: TimelineEntry[], nextCursor }` (oldest first) | 403 | MNT-03 |
| GET | `/camps/{campId}/maintenance/crew` | — | `{ items: [{ id, name, avatarUrl, active, open, inProgress, overdue }] }` | 403 (requires `maintenance.manage`) | MNT-03, MNT-04 |
| GET | `/camps/{campId}/maintenance/reports` | `?from&to` (`YYYY-MM-DD`, ≤ 24 months) | `{ totals: { received, completed, openNow, overdueNow, reopened, medianMinutesToComplete }, weekly: [{ weekStart, received, completed }], byCategory: [{ categoryId, name, received, completed, medianMinutesToComplete, reopened }], byLocation: [{ key, name, received, completed }], byCrew: [{ crewId, name, assigned, completed, medianMinutesToComplete, overdueNow }] }` | 403, 422 `range_too_long` | MNT-07 |
| GET | `/camps/{campId}/maintenance/reports/export` | `?from&to` | `200 text/csv` with `Content-Disposition: attachment` (house numbers only; no names or contacts) | 403, 422 `range_too_long` | MNT-07 |
| GET | `/camps/{campId}/maintenance/routing/rules` | — | `{ items: RoutingRule[] (ordered, default last), version }` | 403 | MNT-06 |
| POST | `/camps/{campId}/maintenance/routing/rules` | `{ name, conditions, recipientIds[], inboxIds[], escalationRecipientIds[], emailTypes[] }` | `201 RoutingRule` (inserted above the default rule) | 403, 409 `duplicate` (name), 422 `recipient_unverified`, `conditions_required` | MNT-06 |
| PATCH | `/camps/{campId}/maintenance/routing/rules/{ruleId}` | `If-Match`; partial `RoutingRule` (default rule: recipients and email types only) | `RoutingRule` | 403, 409 `duplicate`, 412, 422 `recipient_unverified`, `conditions_required` | MNT-06 |
| DELETE | `/camps/{campId}/maintenance/routing/rules/{ruleId}` | `If-Match` | `204` | 403, 409 `default_rule_locked`, 412 | MNT-06 |
| PUT | `/camps/{campId}/maintenance/routing/rules/order` | `If-Match: <list version>`; `{ ruleIds: string[] }` (default rule must be last) | `{ items: RoutingRule[], version }` | 403, 409 `default_rule_locked`, 412, 422 (ids do not match the camp's rules) | MNT-06 |
| POST | `/camps/{campId}/maintenance/routing/test-match` | `{ categoryId, location: { type, areaId? }, urgency }` | `{ rule: { id, name }, recipients: [{ id, name, email, status, willSend }], inboxes: [same] }` | 403 | MNT-06 |
| POST | `/camps/{campId}/maintenance/routing/rules/{ruleId}/test-email` | `Idempotency-Key` | `202 { deliveryIds[], skipped: [{ id, reason: "unverified" \| "disabled" }] }` | 403, 409 `no_verified_recipients`, 429 | MNT-06 |
| GET | `/camps/{campId}/maintenance/routing/recipients` | `?cursor&limit&status` | `{ items: Recipient[], nextCursor, total }` | 403 | MNT-06 |
| POST | `/camps/{campId}/maintenance/routing/recipients` | `{ name, email }` | `201 Recipient` (`pending_verification`; verification email queued) | 403, 409 `duplicate`, 429 | MNT-06 |
| PATCH | `/camps/{campId}/maintenance/routing/recipients/{recipientId}` | `If-Match`; `{ name?, disabled? }` (email is immutable: remove and re-add) | `Recipient` | 403, 409 `last_recipient_on_default` (disabling), 412 | MNT-06 |
| DELETE | `/camps/{campId}/maintenance/routing/recipients/{recipientId}` | `If-Match` | `204` | 403, 409 `last_recipient_on_default`, 412 | MNT-06 |
| POST | `/camps/{campId}/maintenance/routing/recipients/{recipientId}/resend-verification` | `Idempotency-Key` | `202` | 403, 409 `already_verified`, 429 | MNT-06 |
| GET | `/camps/{campId}/maintenance/routing/inboxes` | `?cursor&limit` | `{ items: Inbox[], nextCursor, total }` | 403 | MNT-06 |
| POST | `/camps/{campId}/maintenance/routing/inboxes` | `{ label, email, useAsReplyTo }` | `201 Inbox` (`pending_verification`) | 403, 409 `duplicate`, 429 | MNT-06 |
| PATCH | `/camps/{campId}/maintenance/routing/inboxes/{inboxId}` | `If-Match`; `{ label?, useAsReplyTo?, disabled? }` | `Inbox` | 403, 409 `last_recipient_on_default`, 412 | MNT-06 |
| DELETE | `/camps/{campId}/maintenance/routing/inboxes/{inboxId}` | `If-Match` | `204` | 403, 409 `last_recipient_on_default`, 412 | MNT-06 |
| POST | `/camps/{campId}/maintenance/routing/inboxes/{inboxId}/resend-verification` | `Idempotency-Key` | `202` | 403, 409 `already_verified`, 429 | MNT-06 |
| GET | `/camps/{campId}/maintenance/routing/deliveries` | `?status&type&recipientId&requestId&from&to&cursor&limit` | `{ items: [{ id, createdAt, request?: { id, reference }, recipient: { id, email, kind: "recipient" \| "inbox" }, rule?: { id, name }, type: "new_request" \| "status_change" \| "escalation" \| "verification" \| "test", status: "queued" \| "sent" \| "delivered" \| "bounced" \| "failed" \| "skipped_unverified", error?, providerMessageId? }], nextCursor, total }` | 403 | MNT-06 |
| POST | `/camps/{campId}/maintenance/routing/deliveries/{deliveryId}/retry` | `Idempotency-Key` | `202 { deliveryId }` (new delivery row) | 403, 409 `not_retryable`, `recipient_unverified`; 429 | MNT-06 |
| GET | `/camps/{campId}/maintenance/routing/inbound` | `?status&from&to&cursor&limit` | `{ items: [{ id, receivedAt, from (masked for unknown senders), request?: { id, reference }, status: "posted" \| "rejected_unknown_sender" \| "rejected_expired_link" \| "attachment_quarantined" \| "unreadable", messageId? }], nextCursor, total }` | 403 | MNT-06 |
| GET | `/maintenance-links/{token}` | — (public; session cookie if present) | `{ kind: "request_link" \| "recipient_verification", camp: { name, slug, logoUrl }, audience: "account" \| "external", redirect?: { campSlug, requestId } (signed-in caller with access), request?: { reference, category, location: { type, houseNumber?, areaName? }, urgency, status, description, createdAt, acknowledgedAt?, acknowledgedByYou } (external audience only), signInReference? ("MR-1042", account audience when signed out), email? (masked, verification only), expiresAt }`; `Cache-Control: no-store` | 403 `forbidden` (signed in as a different account or non-member), 404 `not_found` (invalid), 409 `link_used`, 410 `link_expired`, 429 | MNT-08 |
| POST | `/maintenance-links/{token}/acknowledge` | `Idempotency-Key` | `{ acknowledgedAt }` | 404, 409 `already_acknowledged` (`current: { acknowledgedAt, by }`), 410 `link_expired`, 403 (not an external request link) | MNT-08 |
| POST | `/maintenance-links/{token}/confirm` | `Idempotency-Key` | `{ email (masked), camp: { name } }`; recipient becomes `verified` | 404, 409 `link_used`, 410 `link_expired`, 403 (not a verification link) | MNT-08 |


> **Request for the backend team (maintenance, approved 2026-12-05):** delivery log types add `confirmation`,
> `assignment` and `message_reply`. `Delivery` adds `subject` and `previewLink`. `/m/*` deep-link pages are sent with
> `Referrer-Policy: no-referrer` and `Cache-Control: no-store`.
### Batch 8 mock notes (proposed additions, requests for the backend team)

Approved by the client on 2026-12-09 as requests for the backend team (D-077).

- **Facilities:** `BookingInput.equipmentIds` and `eventId` (linked camp event); `FacilitySummary.equipment`
  (names and statuses for directory cards); `Facility.booking` (rules the form mirrors) and `Facility.linkableEvents`;
  upload purpose `facility_photo`.
- **Documents:** `DocumentRoot.shared` (documents shared with the caller from folders they can't open);
  `NewDocumentInput.allowDuplicate` with `409 duplicate_file` (instead of `uploads.duplicateOf`); `DocumentDetail.previewUrl`
  and `folderArchived`; `GET …/documents/principals?forId=root` for root-level folders. Upload purpose `document` accepts
  PDF, images, SVG, text, CSV and Office files up to 50 MB.
- **Rewards:** `Redemption.status` gains `approved` (approved, not yet handed over; points stay held). `heldPoints`
  counts pending and approved redemptions. `409 price_changed` carries `current.pointsCost`; `409 insufficient_points`
  carries `current.balance`.
- **Marketplace:** `GET /camps/{campId}/marketplace/facets` → `{ services, languages, roles }` from verified data, for
  the filter options. `429 rate_limited` carries `current.retryAfterSeconds`. Report target `marketplace_listing` is
  added to `POST /camps/{campId}/reports`.
- **Feedback:** `IdeaSummary.voteBlockedReason` (per-row reason so the list's vote control can be disabled with the
  same copy as the detail page); `EffectiveSettings.moderation`; `409 duplicate` carries `current.candidates`.
  Surveys: `Survey.estimatedMinutes`; `myStatus` on the list and detail; scale questions use `scaleLabels` for the
  end labels; survey answers are `{ questionId, value: string | string[] }`.
- **Maintenance reports (MNT-07):** `GET /camps/{campId}/maintenance/reports?from&to` → `{ from, to, totals: { received,
  completed, openNow, overdueNow, medianHours, reopened }, weeks: { weekStart, received, completed }[], byCategory,
  byLocation, byCrew }`; `GET …/reports/export?from&to` → `{ fileName, csv }` (house numbers only, no names). The spec
  says "no charting library"; the client asked for Chart.js, so the weekly chart uses `AppChart` with a data table
  under it.
- **Feedback management (FBK-04, with FBK-05 folded in):** settings add `duplicateDetection: "off" | "fewer" |
  "more"`; `GET …/feedback/settings` returns `{ voting, moderation, duplicateDetection, categories, version }`. Managed
  surveys carry `audience` as one key (`"all"` or `"committee:{id}"`), `responseCount`, `audienceCount` and
  `questionsLocked`; `409 already_published` and `409 not_published` (close or results on a draft). Managed polls
  carry `audience: string[]` and `totalVotes`. Residents never see scheduled polls or draft and scheduled surveys.
  The mock reports 180 for "All residents".
- **Rewards (RWD-02 folded into RWD-01):** `POST …/redemptions/{id}/decision` also accepts `decision: "approve"`
  (pending → approved; points stay held); `fulfil` works from pending or approved; `decline` needs a reason of 5 to
  300 characters and adds a linked reversal. A manager can't decide their own redemption (`403
  self_adjustment_prohibited`).

## Connect AI

All endpoints need the `ai` feature (423 `plan_locked` otherwise) and return only data from this camp that the
caller is allowed to see. Retrieval is filtered by tenant, by ADM-17 source audiences and by the caller's
permissions (test 11). A conversation, action, consent or transcription ID that belongs to another user or camp
returns 404. Every mutation sends `Idempotency-Key`; it is required on sending a message and on confirming an action.
Money is `{ amountMinor, currency }`. Child names and ages never appear in titles, previews or action summaries.

Shapes:

- `Agent` — `{ slug: "camp-guide" | "event-planner" | "committee-secretary" | "finance-assistant" | "bus-duty" | "household" | "welcome" | "community-insights", name, description, icon, roleGroup, canSee: string, canDo: string[], starterPrompts: string[], supportsTranscription: boolean }`
- `Conversation` — `{ id, agent, title, lastMessageAt, createdAt }`
- `AiMessage` — `{ id, role: "user" | "assistant", text, status: "complete" | "stopped" | "failed", citations: Citation[], grounding?: "sourced" | "no_authoritative_answer" | "not_applicable", actions: AiAction[], chart?: { type: "bar" | "line", series, data }, createdAt }`
- `Citation` — `{ id, sourceId, title, revisionDate (YYYY-MM-DD), href (app route), excerpt }`
- `AiAction` — `{ id, kind, category: "spending" | "emergency_alert" | "hiring" | "private_info" | "staff_schedule" | "other", title, details: { label, value, money?: Money }[], confirmLabel, status: "pending" | "confirmed" | "declined" | "expired" | "failed", expiresAt, result?: { href, label }, error?: { code, detail } }`
- Stream events (`text/event-stream`): `message.started { messageId }`, `delta { text }`, `citation { Citation }`, `grounding { status }`, `action_proposal { AiAction }`, `message.completed { AiMessage }`, `error { code, detail }`. The mock adapter emits the same events on timers.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/ai/agents` | — | `{ items: Agent[], usage?: { remainingThisMonth, allowance, resetsOn } }` (`usage` for ADM only); only agents the caller may use | 423 | AI-01 |
| GET | `/camps/{campId}/ai/agents/{agent}` | — | `Agent` | 403 `forbidden` (role does not include this agent), 404 unknown slug, 423 | AI-02 |
| GET | `/camps/{campId}/ai/conversations` | `?agent&cursor&limit` | `{ items: Conversation[], nextCursor }` (caller's own only) | 423 | AI-01, AI-02 |
| POST | `/camps/{campId}/ai/conversations` | `{ agent }` | `201 Conversation` | 403 `forbidden`, 423 | AI-02 |
| GET | `/camps/{campId}/ai/conversations/{conversationId}/messages` | `?cursor&limit` (newest first) | `{ items: AiMessage[], nextCursor }` | 423 | AI-02 |
| POST | `/camps/{campId}/ai/conversations/{conversationId}/messages` | `{ text }` (1–4,000 chars); `Idempotency-Key` required | `200 text/event-stream` (events above); a replay with the same key returns the stored `AiMessage` as JSON | 400 `idempotency_key_required`, 409 `conflict` (an answer is still streaming), 422, 423, 429 `rate_limited` / `ai_quota_reached` (with `resetsOn`) | AI-02 |
| POST | `/camps/{campId}/ai/conversations/{conversationId}/cancel` | — | `{ messageId, status: "stopped" }` | 409 `conflict` (nothing streaming) | AI-02 |
| DELETE | `/camps/{campId}/ai/conversations/{conversationId}` | — | `204` | — | AI-02 |
| POST | `/camps/{campId}/ai/actions/{actionId}/confirm` | `{}`; `Idempotency-Key` required | `AiAction` (`confirmed`, with `result`). Executed with the caller's own permissions through the domain rules | 403 `forbidden`, `self_approval_prohibited`, `spending_limit_exceeded`, `out_of_scope`, `delegation_revoked`, `consent_required`; 409 `action_expired`, `already_decided`, `shift_full`, `capacity_reached`, `slot_taken`, `cutoff_passed`, `conflict`; 423 | AI-02 |
| POST | `/camps/{campId}/ai/actions/{actionId}/decline` | — | `AiAction` (`declined`) | 409 `already_decided`, `action_expired` | AI-02 |
| GET | `/camps/{campId}/ai/transcription-meetings` | — | `{ items: [{ meetingId, committeeName, title, startsAt, canTranscribe: boolean, blockedReason? }] }` (caller's committees, last 14 days or now) | 403 | AI-02 |
| GET | `/camps/{campId}/ai/consents` | `?kind=meeting_transcription&meetingId` | `{ items: [{ id, kind, meetingId, recordedBy: { id, name }, recordedAt }] }` | 403 | AI-02 |
| POST | `/camps/{campId}/ai/consents` | `{ kind: "meeting_transcription", meetingId, everyoneAgreed: true }` | `201 Consent` | 403 `forbidden` (not chair/organiser), 409 `duplicate` (returns existing in `current`), 422 | AI-02 |
| POST | `/camps/{campId}/ai/transcriptions` | `{ meetingId, uploadId, consentId }` (upload `purpose: "meeting_audio"`) | `202 { id, status: "queued" }` | 403 `consent_required`, `forbidden`; 409 `duplicate` (already transcribing this upload); 422 `type_not_allowed`, `too_large`; 423; 429 | AI-02 |
| GET | `/camps/{campId}/ai/transcriptions/{transcriptionId}` | — | `{ id, meetingId, status: "queued" \| "processing" \| "ready" \| "failed", conversationId?, messageId?, failureReason? }` | — | AI-02 |

## Coordinator

These endpoints read the caller's own delegations. Appointing, narrowing, revoking and transferring delegations are
defined in the Admin section (`/camps/{campId}/delegations…`). A delegation ID that belongs to another user or camp
returns 404. Revocation and narrowing reach the client as `access.changed` on `user:access`. `Delegation` is the
shape defined in the Admin section; money is `{ amountMinor, currency }`.

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/me/delegations` | `?status=current\|past&cursor&limit` (default `current`: active and scheduled) | `{ items: (Delegation & { attention: { label, count, href }[] })[], nextCursor }` | — | COO-01 |
| GET | `/camps/{campId}/me/delegations/{delegationId}` | — | `Delegation & { functions: { key, label, href, count?, countLabel?, planLocked?: { feature } }[], spending?: { limit: Money, used: Money, remaining: Money }, assistants: Delegation[] }`. `functions` contains only granted keys and is empty when revoked or expired | 403 `forbidden` (not the holder) | COO-02 |
| GET | `/camps/{campId}/me/delegations/{delegationId}/activity` | `?cursor&limit` | `{ items: AuditEntry[], nextCursor }` (writes made under this delegation, kept after revocation) | 403 `forbidden` | COO-02 |

## Admin

Every mutation sends `Idempotency-Key`. "If-Match" in the Request column means the call sends `If-Match: <version>`
and returns **412** `version_mismatch` with `problem.current` when stale. Unless a row says otherwise, these
endpoints need the camp admin role (403 `forbidden` otherwise), and return **423** `tenant_suspended` for writes
while the camp is suspended. Export endpoints are the exception: they never return 423 `tenant_suspended`.
List endpoints take `?cursor=&limit=` and return `{ items, nextCursor, total }`. No response in this section
contains children's names, ages or dates of birth; child details come only from the cross-cutting
`GET /camps/{campId}/households/{householdId}/children`.

Shapes used below:

- `Headcount` — `{ activeResidents, households, adults, children, updatedAt, version }` (aggregate integers only)
- `RoleGrant` — `{ role, label, scope: { type: "camp" } | { type: "committee" | "delegation", id, label } }`
- `AdminUser` — `{ userId, name, email, avatarUrl, houseNumber?, householdId?, roles: RoleGrant[], status: "active" | "suspended" | "pending_verification", lastActiveAt, version }`
- `Invitation` — `{ id, email, role, roleLabel, houseNumber?, status: "pending" | "accepted" | "expired" | "revoked", invitedBy: { id, name }, createdAt, expiresAt }`
- `EnrollmentCode` — `{ id, label, code, joinUrl, role, houseNumber?, maxUses?, uses, requireAdminVerification, qrImageUrl, status: "active" | "exhausted" | "expired" | "revoked", expiresAt, createdBy }`
- `Household` — `{ id, houseNumber, status: "active" | "pending_verification" | "inactive", primaryContact?: { residentId, name }, adultCount, verifiedAt?, since, version }`; detail adds `adults: Resident[]`, `notes?`
- `Resident` — `{ id, firstName, lastName, email?, phone?, householdId, houseNumber, isPrimaryContact, verified, status: "active" | "pending_verification" | "inactive", version }`
- `Import` — `{ id, status: "validating" | "ready" | "committing" | "completed" | "failed" | "expired", mode: "create_only" | "create_and_update", summary: { rows, ready, warnings, errors, duplicates, newHouseholds, newResidents, updates, skipped? }, failureReason?, expiresAt, createdAt, version }`
- `ImportRow` — `{ rowNumber, houseNumber, firstName, lastName, email?, action: "create" | "update" | "skip", issues: [{ column, code, message, severity: "error" | "warning" }] }`
- `Correction` — `{ id, householdId, houseNumber, requestedBy: { id, name }, fieldKey, fieldLabel, currentValue?, requestedValue?, concernsChild: boolean, note?, status: "open" | "approved" | "rejected", decidedBy?, decidedAt?, decisionNote?, createdAt, version }` (values omitted when `concernsChild` and the caller is not authorised)
- `Branding` — `{ logoUrl?, brandColor: string | null, adjustedBrandColor: string | null, contrastRatio: number | null, version }`
- `Article` — `{ id, type: "about" | "contacts" | "faq" | "rule" | "local_resource" | "policy", title, slug, summary?, categoryId?, body, audience: Audience, status: "draft" | "published" | "archived", hasUnpublishedChanges, publishedRevision?: { number, revisionDate, publishedAt, publishedBy }, updatedAt, updatedBy, version }`
- `Audience` — `{ type: "camp" | "residents" | "roles" | "committees" | "school", roleKeys?, committeeIds?, schoolIds?, grades? }`
- `SchoolItem` — `{ id, kind: "calendar" | "notice" | "activity" | "document", title, details?, startDate?, endDate?, holiday?, audience: Audience, attachment?: { uploadId, name, url }, status: "draft" | "published" | "archived", version }`
- `MapVersion` — `{ id, label, notes?, fileType: "pdf" | "image", pageCount?, url, previewImageUrl (backend-rendered image of page 1 for PDFs; same as `url` for images), status: "processing" | "draft" | "published" | "superseded", uploadedBy, createdAt, publishedAt?, publishedBy?, version }`
- `DelegationArea` — `{ key: "social" | "children" | "youth_children" | "welcome_wagon" | "bus" | "facilities" | "community_events" | "volunteers" | "custom", label, description, permissionKeys: string[], requiresCommittee: boolean, allowsSpendingLimit: boolean }`
- `Delegation` — `{ id, appointee: { userId, name, avatarUrl }, area, areaLabel, customAreaName?, committee?: { id, name }, mode: "full" | "custom", permissions: string[], spendingLimit?: Money, spendingUsed?: Money, startsAt, expiresAt?, status: "scheduled" | "active" | "expired" | "revoked", parentDelegationId?, transferredFromId?, transferredToId?, appointedBy, revokedAt?, revokeReason?, version }`
- `StaffListing` — `{ id, staffName, avatarUrl?, services: string[], languages: string[], availability?, experience?, submittedBy: { type: "household" | "staff", houseNumber? }, documents: [{ id, name, contentType, size }], status: "pending" | "verified" | "rejected" | "suspended", history: AuditEntry[], submittedAt, version }`
- `AiSource` — `{ id, title, kind: "guide_article" | "policy" | "document" | "upload", origin?: { type, id }, revisionDate, audience: Audience, published: boolean, ingestion: { status: "queued" | "processing" | "ready" | "failed", error?, chunkCount?, lastIndexedAt? }, version }`
- `Export` — `{ id, kind, format: "csv_zip" | "json", range?: { from, to }, status: "queued" | "running" | "ready" | "failed" | "expired", requestedBy, createdAt, availableUntil?, sizeBytes? }`
- `AuditEntry` — `{ id, occurredAt, actor: { id, name, roleLabel }, action, actionLabel, category, target: { type, id, label, href? }, before?, after?, reason?, requestId, reversalOfId? }` (child fields replaced by `"redacted"`)

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/admin/overview` | — | `{ attention: { openCorrections, pendingVerifications, pendingStaffListings, openReports, expiringDelegations, failedImports }, setupIncomplete: ("brand" \| "structure" \| "invite" \| "publish")[] }` | 403 | ADM-01 |
| GET | `/camps/{campId}/admin/headcount` | — | `Headcount` | 403 | ADM-01, ADM-04 |
| GET | `/camps/{campId}/admin/users` | `?q&role&status&houseNumber&eligibleFor=delegation&cursor&limit` | `{ items: AdminUser[], nextCursor, total }` | 403 | ADM-02, ADM-14, ADM-15 |
| GET | `/camps/{campId}/admin/users/{userId}` | — | `AdminUser` + `{ committeeRoles: RoleGrant[], delegations: { id, areaLabel, status }[] }` | 403 | ADM-02 |
| GET | `/camps/{campId}/roles` | `?assignable=true` | `{ items: [{ key, label, description, scopeType: "camp" \| "household" }] }` — with `assignable`, only roles the caller may grant (ADM, or COO with `members.manage` inside scope) | 403 | ADM-02, ADM-03, ADM-22, ADM-23 |
| PUT | `/camps/{campId}/admin/users/{userId}/roles` | `{ roles: [{ role }] }` (camp-scoped roles only), If-Match | `AdminUser` | 403 `out_of_scope`, 409 `last_admin`, 412 | ADM-02 |
| POST | `/camps/{campId}/admin/users/{userId}/suspend` | `{ reason }` | `AdminUser` (sessions in this camp ended) | 409 `last_admin`, 409 `self_action` | ADM-02 |
| POST | `/camps/{campId}/admin/users/{userId}/restore` | — | `AdminUser` | 409 `conflict` (not suspended) | ADM-02 |
| GET | `/camps/{campId}/invitations` | `?status&q&cursor&limit` | `{ items: Invitation[], nextCursor, total }` (COO sees only their delegation's) | 403 | ADM-03 |
| POST | `/camps/{campId}/invitations` | `{ invites: [{ email, role, houseNumber? }], message? }` | `201 { created: Invitation[], skipped: [{ email, code: "already_member" \| "already_invited" \| "invalid_email" }] }` | 403 `out_of_scope`, 429 | ADM-03 |
| POST | `/camps/{campId}/invitations/{invitationId}/resend` | — | `Invitation` (new expiry) | 409 `invitation_used`, 410 `invitation_revoked`, 429 | ADM-03 |
| POST | `/camps/{campId}/invitations/{invitationId}/revoke` | — | `Invitation` | 409 `invitation_used` | ADM-03 |
| GET | `/camps/{campId}/enrollment-codes` | `?status` | `{ items: EnrollmentCode[] }` | 403 | ADM-03 |
| POST | `/camps/{campId}/enrollment-codes` | `{ label, role: "resident", houseNumber?, maxUses?, expiresAt (YYYY-MM-DD), requireAdminVerification }` | `201 EnrollmentCode` | 403 `out_of_scope` | ADM-03 |
| POST | `/camps/{campId}/enrollment-codes/{codeId}/revoke` | — | `EnrollmentCode` | 409 `conflict` (already revoked) | ADM-03 |
| GET | `/camps/{campId}/admin/households` | `?q&status&cursor&limit` | `{ items: Household[], nextCursor, total }` | 403 | ADM-04 |
| POST | `/camps/{campId}/admin/households` | `{ houseNumber, notes? }` | `201 Household` | 409 `duplicate` | ADM-04 |
| GET | `/camps/{campId}/admin/households/{householdId}` | — | `Household` detail | 403 | ADM-04 |
| PATCH | `/camps/{campId}/admin/households/{householdId}` | `{ notes?, primaryContactId? }`, If-Match | `Household` | 412 | ADM-04 |
| POST | `/camps/{campId}/admin/households/{householdId}/verify` | If-Match | `Household` (adults verified; headcount recalculated) | 409 `already_decided` | ADM-04 |
| POST | `/camps/{campId}/admin/households/{householdId}/move` | `{ toHouseNumber, effectiveDate }`, If-Match | `Household` | 409 `house_occupied`, 412 | ADM-04 |
| POST | `/camps/{campId}/admin/households/{householdId}/deactivate` | `{ reason, effectiveDate }`, If-Match | `Household` | 409 `last_admin`, 412 | ADM-04 |
| POST | `/camps/{campId}/admin/households/{householdId}/reactivate` | If-Match | `Household` | 409 `house_occupied` | ADM-04 |
| GET | `/camps/{campId}/admin/residents` | `?q&status&verified&householdId&cursor&limit` | `{ items: Resident[], nextCursor, total }` | 403 | ADM-04 |
| POST | `/camps/{campId}/admin/residents` | `{ firstName, lastName, email?, phone?, householdId, isPrimaryContact, sendInvite }` | `201 Resident` | 409 `duplicate` | ADM-04 |
| PATCH | `/camps/{campId}/admin/residents/{residentId}` | `{ firstName?, lastName?, email?, phone?, isPrimaryContact? }`, If-Match | `Resident` | 409 `duplicate`, 412 | ADM-04 |
| POST | `/camps/{campId}/admin/residents/{residentId}/verify` | If-Match | `Resident` | 409 `already_decided` | ADM-04 |
| POST | `/camps/{campId}/admin/residents/{residentId}/move` | `{ toHouseholdId, effectiveDate }`, If-Match | `Resident` | 409 `conflict` (inactive target), 412 | ADM-04 |
| POST | `/camps/{campId}/admin/residents/{residentId}/deactivate` | `{ reason, effectiveDate }`, If-Match | `Resident` | 409 `last_admin`, 412 | ADM-04 |
| POST | `/camps/{campId}/admin/residents/{residentId}/reactivate` | If-Match | `Resident` | 409 `conflict` (household inactive) | ADM-04 |
| GET | `/camps/{campId}/admin/residents/import-template` | — | `text/csv` with header row `house_number,first_name,last_name,email,phone,primary_contact` | 403 | ADM-05 |
| GET | `/camps/{campId}/admin/residents/imports` | `?cursor&limit` | `{ items: Import[], nextCursor }` | 403 | ADM-05 |
| POST | `/camps/{campId}/admin/residents/imports` | `{ uploadId, mode }` (upload `purpose: "resident_import"`) | `202 Import` (`status: "validating"`) | 409 `conflict` (upload not ready), 422 `type_not_allowed`, `too_many_rows` | ADM-05 |
| GET | `/camps/{campId}/admin/residents/imports/{importId}` | — | `Import` | 403 | ADM-05 |
| GET | `/camps/{campId}/admin/residents/imports/{importId}/rows` | `?filter=errors\|warnings\|duplicates\|all&cursor&limit` | `{ items: ImportRow[], nextCursor, total }` | 409 `import_not_ready` | ADM-05 |
| POST | `/camps/{campId}/admin/residents/imports/{importId}/commit` | `{ skipInvalidRows, sendInvites }`, If-Match | `202 Import` (`status: "committing"`) | 409 `import_not_ready`, `preview_expired`, `has_errors`, 412 | ADM-05 |
| DELETE | `/camps/{campId}/admin/residents/imports/{importId}` | — | `204` | 409 `import_committing` | ADM-05 |
| GET | `/camps/{campId}/admin/corrections` | `?status&cursor&limit` | `{ items: Correction[], nextCursor, total }` | 403 | ADM-06 |
| POST | `/camps/{campId}/admin/corrections/{correctionId}/approve` | `{ note? }`, If-Match | `Correction` (change applied, requester notified) | 409 `already_decided`, 412 | ADM-06 |
| POST | `/camps/{campId}/admin/corrections/{correctionId}/reject` | `{ reason }`, If-Match | `Correction` | 409 `already_decided`, 412 | ADM-06 |
| GET | `/camps/{campId}/branding` | — | `Branding` | 403 | ADM-07 |
| PUT | `/camps/{campId}/branding` | `{ logoUploadId?, removeLogo?, brandColor: "#RRGGBB" \| null }`, If-Match | `Branding` (`adjustedBrandColor` darkened until white text ≥ 4.5:1) | 412, 422 `type_not_allowed`, `too_small` | ADM-07 |
| GET | `/camps/{campId}/admin/guide/articles` | `?type&status&q&cursor&limit` (COO: only articles in scope) | `{ items: Article[] (without body), nextCursor, total }` | 403 | ADM-08, ADM-11 |
| POST | `/camps/{campId}/admin/guide/articles` | `{ type, title, slug, summary?, categoryId?, body, audience }` | `201 Article` (`status: "draft"`) | 403 `out_of_scope` (COO type `policy`), 422 `slug_taken` | ADM-22 |
| GET | `/camps/{campId}/admin/guide/articles/{articleId}` | — | `Article` (draft body when `hasUnpublishedChanges`) | 403 `out_of_scope` | ADM-23 |
| PATCH | `/camps/{campId}/admin/guide/articles/{articleId}` | any of `title, slug, summary, categoryId, body, audience`, If-Match | `Article` | 403 `out_of_scope`, 412, 422 `slug_taken`, `type_locked` | ADM-23 |
| POST | `/camps/{campId}/admin/guide/articles/{articleId}/publish` | `{ revisionDate (YYYY-MM-DD), revisionNote? }` (note required for policies), If-Match | `Article` | 409 `already_published` (no changes), 412 | ADM-08, ADM-11, ADM-22, ADM-23 |
| POST | `/camps/{campId}/admin/guide/articles/{articleId}/unpublish` | If-Match | `Article` | 409 `conflict` (not published), 412 | ADM-08, ADM-11, ADM-23 |
| POST | `/camps/{campId}/admin/guide/articles/{articleId}/archive` | If-Match | `Article` | 412 | ADM-08, ADM-11, ADM-23 |
| GET | `/camps/{campId}/admin/guide/articles/{articleId}/revisions` | — | `{ items: [{ number, revisionDate, note?, publishedAt, publishedBy }] }` | 403 | ADM-11, ADM-23 |
| POST | `/camps/{campId}/admin/guide/preview` | `{ body }` | `{ html }` (sanitised server-side, same renderer as GDE-02) | 403, 413 | ADM-22, ADM-23 |
| GET | `/camps/{campId}/admin/policy-categories` | — | `{ items: [{ id, name, custom: boolean }] }` | 403 | ADM-11, ADM-22, ADM-23 |
| POST | `/camps/{campId}/admin/policy-categories` | `{ name }` | `201 { id, name, custom: true }` | 409 `duplicate`, 423 `plan_locked` | ADM-11 |
| PATCH | `/camps/{campId}/admin/policy-categories/{categoryId}` | `{ name }` | `{ id, name, custom }` | 403 (standard category), 409 `duplicate`, 423 `plan_locked` | ADM-11 |
| GET | `/camps/{campId}/admin/school/items` | `?kind&status&cursor&limit` | `{ items: SchoolItem[], nextCursor, total }` | 423 `plan_locked` | ADM-08 |
| POST | `/camps/{campId}/admin/school/items` | `{ kind, title, details?, startDate?, endDate?, holiday?, audience, attachmentUploadId? }` | `201 SchoolItem` | 403 `out_of_scope`, 423 `plan_locked` | ADM-08 |
| PATCH | `/camps/{campId}/admin/school/items/{itemId}` | any create field, If-Match | `SchoolItem` | 412, 423 | ADM-08 |
| POST | `/camps/{campId}/admin/school/items/{itemId}/publish` | If-Match | `SchoolItem` | 409 `already_published`, 412 | ADM-08 |
| POST | `/camps/{campId}/admin/school/items/{itemId}/archive` | If-Match | `SchoolItem` | 412 | ADM-08 |
| GET | `/camps/{campId}/admin/school/audiences` | — | `{ schools: [{ id, name }], grades: [{ key, label }] }` | 423 `plan_locked` | ADM-08 |
| GET | `/camps/{campId}/map/versions` | — | `{ items: MapVersion[] }` (ADM only; residents use the MAP-01 endpoint) | 403 | ADM-09 |
| POST | `/camps/{campId}/map/versions` | `{ uploadId, label, notes? }` (upload `purpose: "camp_map"`) | `201 MapVersion` (`status: "processing"`) | 409 `duplicate` (same file hash), 422 `type_not_allowed`, `too_many_pages` | ADM-09 |
| GET | `/camps/{campId}/map/versions/{versionId}` | — | `MapVersion` | 403 | ADM-09 |
| POST | `/camps/{campId}/map/versions/{versionId}/publish` | `{ confirmNoSensitiveDetails: true }`, If-Match | `MapVersion` (`published`; previous becomes `superseded`) | 409 `version_processing`, `already_published`, 412, 422 `confirmation_required` | ADM-09 |
| DELETE | `/camps/{campId}/map/versions/{versionId}` | — | `204` | 409 `published_version` | ADM-09 |
| GET | `/camps/{campId}/admin/committees` | `?status&visibility&q&cursor&limit` | `{ items: [{ id, name, logoUrl?, visibility, status: "active" \| "inactive" \| "archived", parent?: { id, name }, chair?: { id, name }, memberCount, fiscalYearBudget?: Money }], nextCursor, total }` (`fiscalYearBudget` only with `finance`) | 403 | ADM-10, ADM-14, ADM-22, ADM-23 |
| POST | `/camps/{campId}/admin/committees/{committeeId}/archive` | `{ reason }` | `{ id, status: "archived" }` | 409 `has_open_commitments` | ADM-10 |
| POST | `/camps/{campId}/admin/committees/{committeeId}/restore` | — | `{ id, status: "active" }` | 409 `conflict` (not archived) | ADM-10 |
| GET | `/camps/{campId}/admin/permissions/matrix` | — | `{ roles: [{ key, label, memberCount }], permissions: [{ key, label, group, description, sensitive }], grants: { [roleKey]: string[] }, locked: [{ role, permission, reason }], version }` | 403 | ADM-12 |
| PUT | `/camps/{campId}/admin/permissions/matrix` | `{ grants: { [roleKey]: string[] } }`, If-Match | matrix + `{ affectedUserCount }`; emits `access.changed` to affected users | 403 `locked_cell`, 409 `lockout`, 412 | ADM-12 |
| GET | `/camps/{campId}/delegation-areas` | — | `{ items: DelegationArea[] }`. `permissionKeys` draws from `members.manage`, `event.create`, `event.publish`, `calendar.manage`, `requests.approve`, `notices.send`, `shifts.configure`, `documents.manage`, `assistants.assign`, `reports.view`, `finance.request`, plus the module keys in the routes table (`content.manage`, `facility.manage`, `moderation.manage`, `maintenance.manage`, `feedback.manage`, `committee.create`, `finance.view`) | 403 | ADM-13, ADM-14 |
| GET | `/camps/{campId}/delegations` | `?status&area&appointeeId&parentDelegationId&cursor&limit` | `{ items: Delegation[], nextCursor, total }` (ADM: all; COO: own and their assistants') | 403 | ADM-13 |
| POST | `/camps/{campId}/delegations` | `{ appointeeId, area, customAreaName?, committeeId?, mode, permissions? (custom), spendingLimit?: Money, startsAt, expiresAt?, note?, parentDelegationId? }` — `parentDelegationId` when a COO with `assistants.assign` appoints an assistant | `201 Delegation` (`active` when `startsAt` ≤ now, else `scheduled`) | 403 `out_of_scope` (key outside area set, or outside the parent's grants), 403 `spending_limit_exceeded` (assistant limit above parent's remaining), 409 `duplicate`, 422 `not_eligible` | ADM-14, COO-02 (assistants) |
| GET | `/camps/{campId}/delegations/{delegationId}` | — | `Delegation` + `{ assistants: Delegation[] }` | 403 | ADM-15 |
| PATCH | `/camps/{campId}/delegations/{delegationId}` | `{ permissions?, spendingLimit?: Money \| null, expiresAt?, reason? }`, If-Match. Narrowing: permissions a subset of current, limit not raised, expiry earlier. Extending: later `expiresAt` with `reason` | `Delegation`; emits `access.changed` to the appointee | 403 `out_of_scope` (key outside the area set or not currently held), 409 `delegation_expired`, `already_revoked`, `limit_below_used`, 412 | ADM-15 |
| POST | `/camps/{campId}/delegations/{delegationId}/activate` | If-Match | `Delegation` (`active`, `startsAt` = now); emits `access.changed` | 409 `conflict` (not scheduled), 412 | ADM-15 |
| POST | `/camps/{campId}/delegations/{delegationId}/revoke` | `{ reason }` | `Delegation` (`revoked`, immediate); revokes assistants' delegations; emits `access.changed` on `user:access` | 409 `already_revoked`, `delegation_expired` | ADM-13, ADM-15 |
| POST | `/camps/{campId}/delegations/{delegationId}/transfer` | `{ newAppointeeId, reason }` | `201 { revoked: Delegation, created: Delegation }` (one transaction) | 409 `already_revoked`, `delegation_expired`, `duplicate`, 422 `not_eligible` | ADM-15 |
| GET | `/camps/{campId}/delegations/{delegationId}/audit` | `?cursor&limit` | `{ items: AuditEntry[], nextCursor }` | 403 | ADM-15 |
| GET | `/camps/{campId}/admin/staff-listings` | `?status&q&cursor&limit` | `{ items: StaffListing[] (without history), nextCursor, total }` | 423 `plan_locked` | ADM-16 |
| GET | `/camps/{campId}/admin/staff-listings/{listingId}` | — | `StaffListing` | 423 `plan_locked` | ADM-16 |
| POST | `/camps/{campId}/admin/staff-listings/{listingId}/verify` | `{ checks: ("identity" \| "work_eligibility" \| "reference")[], note? }`, If-Match | `StaffListing` | 409 `already_decided`, 412, 422 `checks_incomplete` | ADM-16 |
| POST | `/camps/{campId}/admin/staff-listings/{listingId}/reject` | `{ reason }`, If-Match | `StaffListing` | 409 `already_decided`, 412 | ADM-16 |
| POST | `/camps/{campId}/admin/staff-listings/{listingId}/suspend` | `{ reason }`, If-Match | `StaffListing` (hidden from MKT-01 at once) | 409 `conflict` (not verified), 412 | ADM-16 |
| POST | `/camps/{campId}/admin/staff-listings/{listingId}/reinstate` | If-Match | `StaffListing` | 409 `conflict` (not suspended), 412 | ADM-16 |
| GET | `/camps/{campId}/admin/staff-listings/{listingId}/documents/{documentId}/download` | — | `{ url, expiresAt }` (5-minute link; access audited) | 403 | ADM-16 |
| GET | `/camps/{campId}/ai/sources` | `?kind&status&q&cursor&limit` | `{ items: AiSource[], nextCursor, total }` | 423 `plan_locked` | ADM-17 |
| GET | `/camps/{campId}/ai/sources/candidates` | `?q&kind` | `{ items: [{ type, id, title, revisionDate, audience }] }` (published content of this camp not yet added) | 423 `plan_locked` | ADM-17 |
| POST | `/camps/{campId}/ai/sources` | `{ origin: { type, id } }` or `{ uploadId, title, revisionDate, audience }` | `201 AiSource` (`ingestion.status: "queued"`) | 409 `duplicate`, 422 `not_published`, `type_not_allowed`, 423 | ADM-17 |
| PATCH | `/camps/{campId}/ai/sources/{sourceId}` | `{ published?, title?, revisionDate?, audience? }` (title, date and audience only for uploads), If-Match | `AiSource` | 409 `conflict` (field owned by origin), 412, 423 | ADM-17 |
| POST | `/camps/{campId}/ai/sources/{sourceId}/reindex` | — | `202 AiSource` | 409 `conflict` (already processing), 423 | ADM-17 |
| DELETE | `/camps/{campId}/ai/sources/{sourceId}` | — | `204` | 423 | ADM-17 |
| GET | `/camps/{campId}/exports` | `?cursor&limit` | `{ items: Export[], nextCursor }` | 403 | ADM-18 |
| POST | `/camps/{campId}/exports` | `{ kind: "full_archive" \| "residents_households" \| "directory" \| "committees" \| "events" \| "finance_ledger" \| "bus_enrollments" \| "audit_log", format, range?: { from, to }, filters? (audit log) }` | `202 Export` | 409 `duplicate`, 423 `plan_locked` (finance and bus kinds without the plan; never `tenant_suspended`), 429 | ADM-18, ADM-19 |
| GET | `/camps/{campId}/exports/{exportId}` | — | `Export` | 403 | ADM-18 |
| GET | `/camps/{campId}/exports/{exportId}/download` | — | `{ url, expiresAt }` (10-minute link; download audited) | 409 `conflict` (not ready), 410 `export_expired` | ADM-18 |
| GET | `/camps/{campId}/admin/audit` | `?category&actorId&action&targetType&targetId&from&to&cursor&limit` | `{ items: AuditEntry[], nextCursor, total }` | 403 | ADM-04, ADM-19 |
| GET | `/camps/{campId}/admin/audit/{entryId}` | — | `AuditEntry` | 403 | ADM-19 |
| GET | `/camps/{campId}/admin/security` | — | `{ sessionIdleMinutes, sessionMaxDays, invitationExpiryDays, enrollmentCodeExpiryDays, version }` | 403 | ADM-20 |
| PUT | `/camps/{campId}/admin/security` | same fields, If-Match | same | 412 | ADM-20 |
| POST | `/camps/{campId}/admin/security/sign-out-all` | `{ exceptCurrentUser: true, reason }` | `{ signedOutSessions }` | 429 | ADM-20 |
| GET | `/camps/{campId}/admin/security/sso` | — | `{ status: "not_configured" \| "testing" \| "active", protocol?, metadataUrl?, issuer?, clientId?, clientSecretSet: boolean, emailDomains: string[], enforce: boolean, lastTest?: { ok, detail, testedAt }, version }` | 423 `plan_locked` | ADM-20 |
| PUT | `/camps/{campId}/admin/security/sso` | `{ protocol: "saml" \| "oidc", metadataUrl?, metadataUploadId?, issuer?, clientId?, clientSecret? (write-only), emailDomains, enforce }`, If-Match | SSO settings | 409 `sso_untested` (enforce before a passing test), 412, 423 | ADM-20 |
| POST | `/camps/{campId}/admin/security/sso/test` | — | `{ ok, detail, testedAt }` | 423, 429 | ADM-20 |
| GET | `/camps/{campId}/admin/settings` | — | `{ name, description?, contactEmail, address?, timeZone, currency, currencyLocked: boolean, locale, fiscalYearStartMonth, features: [{ key, label, inPlan, enabled, requiredPlan? }], version }` | 403 | ADM-21 |
| PUT | `/camps/{campId}/admin/settings` | `{ name, description?, contactEmail, address?, timeZone, currency, locale, fiscalYearStartMonth, enabledFeatures: string[] }`, If-Match | same as GET | 409 `currency_locked`, 412, 423 `plan_locked` (enabling a feature outside the plan) | ADM-21 |

## Billing

Camp admin only (403 `forbidden` otherwise). Billing endpoints never return 423 `tenant_suspended`, so a suspended
camp can pay and recover. Money is `{ amountMinor, currency }`. Every mutation sends `Idempotency-Key`. The public
plan catalogue used during setup (`GET /plans`) is defined in the Auth and onboarding section. Data export is in the
Admin section (`/camps/{campId}/exports`).

Shapes:

- `Subscription` — `{ plan: "starter" | "plus" | "premium" | "enterprise", cycle: "monthly" | "annual", status: "trialing" | "active" | "past_due" | "grace" | "suspended" | "cancelled", price: Money, coupon?: { code, description, discount: Money | { percent } }, trialEndsAt?, currentPeriodEnd, autoRenew, graceEndsAt?, paymentMethod?: { brand, last4, expMonth, expYear }, lastPayment?: { status: "succeeded" | "failed", at, amount: Money }, features: string[], pendingChange?: { kind: "downgrade" | "cycle" | "cancel", plan?, cycle?, effectiveAt }, version }`
- `Plan` — `{ key, name, prices: { monthly: Money, annual: Money }, annualSaving: Money, trialDays, features: string[], highlights: string[], limits: { key, label, limit: number | null }[], selfServe: boolean, contactUrl? }`
- `Preview` — `{ previewId, direction: "upgrade" | "downgrade" | "cycle", effectiveAt, unlocked: { feature, label }[], locked: { feature, label, affected: { label, count }[] }[], limitsExceeded: { key, label, used, limit }[], lines: { label, amount: Money }[], dueToday: Money, nextInvoiceAt, nextInvoiceTotal: Money, requiresPayment: boolean, expiresAt }`
- `Invoice` — `{ id, number, issuedAt, periodStart, periodEnd, plan, total: Money, status: "paid" | "open" | "overdue" | "void" }`

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/camps/{campId}/billing/subscription` | — | `Subscription` | 403 | BIL-01, BIL-02 |
| PATCH | `/camps/{campId}/billing/subscription` | `{ autoRenew }`; If-Match | `Subscription` | 403, 409 `conflict` (cancelled subscription), 412 | BIL-01 |
| GET | `/camps/{campId}/billing/usage` | — | `{ items: [{ key, label, used, limit: number \| null, href? }] }` | 403 | BIL-01 |
| POST | `/camps/{campId}/billing/payment-method-session` | `{ returnPath }` | `{ url, expiresAt }` (hosted provider page) | 403, 409 `provider_unavailable` | BIL-01 |
| POST | `/camps/{campId}/billing/retry-payment` | — | `{ status: "succeeded", subscription: Subscription }` | 403, 409 `payment_failed` (with `detail`), 409 `conflict` (nothing due), 429 | BIL-01 |
| DELETE | `/camps/{campId}/billing/pending-change` | — | `Subscription` | 403, 409 `conflict` (no pending change or already effective) | BIL-01 |
| GET | `/camps/{campId}/billing/plans` | — | `{ items: Plan[], current: { plan, cycle } }` | 403 | BIL-02 |
| POST | `/camps/{campId}/billing/preview` | `{ plan, cycle, couponCode? }` | `Preview` | 403, 409 `change_pending`, 422 `coupon_invalid`, `coupon_expired`, `same_plan`, `not_self_serve` | BIL-02 |
| POST | `/camps/{campId}/billing/changes` | `{ plan, cycle, couponCode?, previewId, acknowledgeLocks? }`; Idempotency-Key required | `200 { subscription: Subscription }` or `202 { checkoutUrl }` when payment is needed. Upgrades update camp `features[]` at once; downgrades schedule `pendingChange` and never delete data | 403, 409 `preview_stale`, `change_pending`, `payment_failed`; 422 (acknowledgement missing, coupon) | BIL-02 |
| GET | `/camps/{campId}/billing/invoices` | `?status&from&to&cursor&limit` | `{ items: Invoice[], nextCursor, total }` | 403 | BIL-01, BIL-03 |
| GET | `/camps/{campId}/billing/invoices/{invoiceId}/download` | — | `{ url, expiresAt }` (short-lived PDF link) | 403, 410 `link_expired` | BIL-03 |
| POST | `/camps/{campId}/billing/invoices/{invoiceId}/payment-session` | `{ returnPath }` | `{ url, expiresAt }` | 403, 409 `conflict` (already paid or void) | BIL-03 |

## Standalone HomeConnect

Milestone 3. A household is reachable without a camp. Every endpoint checks membership first: a person who isn't a
member gets 404 `not_found` (never 403), so a URL doesn't reveal that a household exists. Role checks return 403
`forbidden` with a reason; features the plan lacks return 423 `plan_locked` with `feature`; plan limits return 409
`property_limit` or `staff_limit`. Mutations send `Idempotency-Key`; edits send `If-Match` (412 on a stale version).
Money is `{ amountMinor, currency }`.

Shapes:

- `Household` — `{ id, name, timeZone, currency, origin: "standalone" | "camp_lite", camp?: { name, slug, houseNumber }, upgradedOn?, subscription: { plan: "lite" | "home" | "family" | "estate", status, interval?, price?, renewsOn?, trialEndsOn?, paymentMethod?, limits: { properties, staff }, version }, features: string[], viewer: { personId, name, role, permissions: string[] }, counts, version }`
- `FamilyMember` — `{ personId, name, email?, relation?, role: "owner" | "manager" | "adult" | "teen" | "viewer", status: "active" | "invited", isSelf, version }`
- `RolePermissions` — `{ role, permissions: string[], editable, memberCount }`
- `Property` — `{ id, name, kind: "primary" | "holiday" | "rental" | "other", city, primary, staffIds, taskCount, version }`
- `HouseholdStaff` — `{ id, name, jobRole, jobTitle?, employmentType, status: "invited" | "active" | "on_leave" | "ended", startDate, endDate?, endReason?, leaveUntil?, pay?, email?, phone?, propertyIds, schedule, documents?, source: "lite" | "full", version }` (`pay` only with `payroll.view` and the payroll feature; `documents` only with the documents feature)
- `UpgradePreview` — `{ householdId, kept: { label, count, examples }[], camp?, plans: HouseholdPlanOption[] }`

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/households` | — | `HouseholdListItem[]` (households the caller belongs to) | 401 | HCS-01 |
| POST | `/households` | `{ name, timeZone, currency }`; Idempotency-Key | `Household` (14-day Family trial started) | 422 | HCS-03 |
| GET | `/households/{id}` | — | `Household` | 404 | all |
| GET | `/households/{id}/members` | — | `FamilyMember[]` | 404 | HCS-04 |
| POST | `/households/{id}/members` | `{ name, email, relation?, role }`; Idempotency-Key | `FamilyMember` | 403, 409 `member_exists`, 422, 423 | HCS-03, HCS-04 |
| PATCH | `/households/{id}/members/{personId}` | `{ role }`; If-Match | `FamilyMember` | 403, 412, 423 | HCS-04 |
| GET | `/households/{id}/roles` | — | `RolePermissions[]` | 404 | HCS-04 |
| PUT | `/households/{id}/roles/{role}` | `{ permissions }` | `RolePermissions` | 403, 422 (owner-only permission), 423 `hc.roles` | HCS-04 |
| GET | `/households/{id}/properties` | — | `Property[]` | 404 | HCS-08 |
| POST | `/households/{id}/properties` | `{ name, kind, city }`; Idempotency-Key | `Property` | 403, 409 `property_limit`, 422, 423 `hc.multi_property` | HCS-03, HCS-08 |
| GET | `/households/{id}/tasks` | `?property` | `HouseholdTask[]` | 404 | HCS-08 |
| PATCH | `/households/{id}/tasks/{taskId}` | `{ propertyId }`; If-Match | `HouseholdTask` | 403, 412, 422, 423 | HCS-08 |
| GET | `/households/{id}/staff` | — | `HouseholdStaff[]` | 404 | HCS-05 |
| POST | `/households/{id}/staff` | `{ name, jobRole, employmentType, email?, phone?, propertyIds }`; Idempotency-Key | `HouseholdStaff` (invited) | 403, 409 `staff_limit`, 422, 423 | HCS-03, HCS-05 |
| GET | `/households/{id}/staff/{staffId}` | — | `HouseholdStaff` | 404 | HCS-06 |
| PATCH | `/households/{id}/staff/{staffId}` | `{ jobRole?, jobTitle?, employmentType?, schedule?, propertyIds?, status?, leaveUntil?, endReason? }`; If-Match | `HouseholdStaff` | 403, 409 `staff_ended`, 412, 422, 423 | HCS-06, HCS-08 |
| GET | `/households/{id}/staff/{staffId}/messages` | — | `StaffMessage[]` | 403, 404 | HCS-06 |
| POST | `/households/{id}/staff/{staffId}/messages` | `{ body }`; Idempotency-Key | `StaffMessage` | 403, 409 `staff_ended`, 422 | HCS-06 |
| GET | `/households/{id}/billing` | — | `{ subscription, plans, invoices }` | 403 (not owner) | HCS-02 |
| GET | `/households/{id}/billing/invoices` | — | `Invoice[]` | 403 | HCS-02 |
| POST | `/households/{id}/billing/checkout` | `{ plan, interval, returnUrl }` | `{ url }` (hosted provider page) | 403, 409 `upgrade_required`, `over_limit` | HCS-02 |
| POST | `/households/{id}/billing/checkout/complete` | `{ sessionId, outcome }` (provider webhook in real mode) | `Subscription` | 403, 404 | HCS-02 |
| GET | `/households/{id}/upgrade` | — | `UpgradePreview` | 403, 409 `not_lite` | HCS-07 |
| POST | `/households/{id}/upgrade` | `{ plan, interval, returnUrl }`; Idempotency-Key | `Household` (same id, trial started) | 403, 409 `not_lite`, `already_upgraded`, 422 | HCS-07 |

## Platform console

Platform-role only (403 `forbidden` for everyone else). These paths are not camp-scoped. Responses contain tenant
metadata and aggregates only, never camp member content, household or child data. Every mutation sends
`Idempotency-Key`. Writes that change a tenant need a `reason` and are written to the platform audit log.
Versioned records send `If-Match` and return 412 `version_mismatch` when stale. Money is `{ amountMinor, currency }`.
`Preview` and `Invoice` are the shapes from the Billing section.

Shapes:

- `Tenant` — `{ id, slug, name, logoUrl?, plan, cycle, status: "draft" | "trialing" | "active" | "past_due" | "grace" | "suspended" | "cancelled", setup: { published, steps: { key, state: "complete" | "skipped" | "pending" }[] }, timeZone, currency, admins: { name, email, invitationStatus }[], usage: { residents, households, activeUsers30d, storageBytes }, trialEndsAt?, currentPeriodEnd?, createdAt, version }`
- `Entitlement` — `{ feature, label, planDefault: boolean, enabled: boolean, override?: { reason, expiresAt?, setBy, setAt } }`
- `PlatformPlan` — `Plan` (Billing) plus `{ pricesByCurrency: { currency, monthly: Money, annual: Money }[], tenantCount, version }`
- `Ticket` — `{ id, subject, tenant: { id, name }, priority: "low" | "normal" | "high" | "urgent", status: "open" | "waiting_on_camp" | "resolved", assignee?: { id, name, avatarUrl }, updatedAt, version }`; detail adds `messages: { id, author, body, internal, createdAt }[]`

| Method | Path | Request | Response | Errors | Screens |
| --- | --- | --- | --- | --- | --- |
| GET | `/platform/overview` | — | `{ tenantsByStatus: { status, count }[], attention: { key, label, count, href }[], ticketsByPriority: { priority, count }[] }` | 403 | PLT-01 |
| GET | `/platform/audit` | `?tenantId&cursor&limit` | `{ items: AuditEntry[], nextCursor }` | 403 | PLT-01 |
| GET | `/platform/tenants` | `?q&status&plan&setup&from&to&sort&cursor&limit` | `{ items: Tenant[], nextCursor, total }` | 403 | PLT-02, PLT-05 |
| GET | `/platform/tenants/{tenantId}` | — | `Tenant` | 403 | PLT-03 |
| GET | `/platform/tenants/{tenantId}/entitlements` | — | `{ items: Entitlement[], version }` | 403 | PLT-03 |
| PUT | `/platform/tenants/{tenantId}/entitlements/{feature}` | `{ enabled, reason, expiresAt? }`; If-Match | `Entitlement` (tenant `features[]` updated; data never deleted) | 403, 412, 422 | PLT-03 |
| DELETE | `/platform/tenants/{tenantId}/entitlements/{feature}` | `{ reason }`; If-Match | `Entitlement` (back to plan default) | 403, 409 `conflict` (no override), 412 | PLT-03 |
| POST | `/platform/tenants/{tenantId}/admin-invitation` | `{ reason }` | `202` | 403, 409 `conflict` (already accepted), 429 | PLT-03 |
| POST | `/platform/tenants/{tenantId}/trial-extension` | `{ trialEndsAt, reason }`; If-Match | `Tenant` | 403, 409 `conflict` (not trialing), 412, 422 | PLT-03 |
| POST | `/platform/tenants/{tenantId}/plan-preview` | `{ plan, cycle }` | `Preview` | 403, 422 `same_plan` | PLT-03 |
| POST | `/platform/tenants/{tenantId}/plan` | `{ plan, cycle, previewId, reason }`; If-Match | `Tenant` | 403, 409 `preview_stale`, `change_pending`, 412 | PLT-03 |
| POST | `/platform/tenants/{tenantId}/suspend` | `{ reason }`; If-Match | `Tenant` (`suspended`; camp becomes read-only) | 403, 409 `conflict` (already suspended), 412 | PLT-03 |
| POST | `/platform/tenants/{tenantId}/restore` | `{ reason }`; If-Match | `Tenant` | 403, 409 `conflict` (not suspended), 412 | PLT-03 |
| POST | `/platform/tenants/{tenantId}/credits` | `{ amount: Money, reason }` | `201 { id, amount: Money, createdAt }` | 403, 422 (`amount` ≤ 0 or above a year's price; currency mismatch) | PLT-03 |
| GET | `/platform/tenants/{tenantId}/audit` | `?cursor&limit` | `{ items: AuditEntry[], nextCursor }` | 403 | PLT-03 |
| GET | `/platform/plans` | — | `{ items: PlatformPlan[], features: { key, label }[] }` | 403 | PLT-04 |
| PATCH | `/platform/plans/{planKey}` | `{ pricesByCurrency?, trialDays?, limits?, features? }`; If-Match | `PlatformPlan` (prices apply to new subscriptions and renewals) | 403, 409 `feature_required`, 412, 422 | PLT-04 |
| GET | `/platform/invoices` | `?status&tenantId&currency&from&to&sort&cursor&limit` | `{ items: (Invoice & { tenant: { id, name } })[], nextCursor, total }` | 403 | PLT-03, PLT-05 |
| GET | `/platform/invoices/{invoiceId}/download` | — | `{ url, expiresAt }` | 403, 410 `link_expired` | PLT-05 |
| POST | `/platform/invoices/{invoiceId}/resend` | — | `202` | 403, 429 | PLT-05 |
| POST | `/platform/invoices/{invoiceId}/void` | `{ reason }` | `Invoice` (`void`) | 403, 409 `already_decided` (paid or void) | PLT-05 |
| GET | `/platform/support/tickets` | `?status&priority&assignee&tenantId&sort&cursor&limit` | `{ items: Ticket[], nextCursor, total }` | 403 | PLT-06 |
| GET | `/platform/support/tickets/{ticketId}` | — | `Ticket` with `messages` | 403 | PLT-06 |
| PATCH | `/platform/support/tickets/{ticketId}` | `{ assigneeId?, status? }`; If-Match | `Ticket` | 403, 412, 422 | PLT-06 |
| POST | `/platform/support/tickets/{ticketId}/messages` | `{ body, internal }` | `201 { id, author, body, internal, createdAt }` (non-internal replies are emailed to camp admins) | 403, 422 | PLT-06 |

### Connect AI mock notes (batch 9)

- Streaming: the UI reads the answer's events with `aiStream(conversationId, messageId, cursor)` (a server-side relay of
  the POST's `text/event-stream`, see D-079). One extra event, `chart { AiChart }`, carries Community Insights charts
  before `message.completed`; `AiChart` is `{ type: "bar" | "line", title, labels, series: { label, data }[], format }`.
- `AiAction` adds `doneLabel` (the toast verb), `audience` (emergency alerts) and `shares: { what: string[], with }`
  (private information). `Agent` adds `cannotDo: string[]` and `audienceLabel`, used on first use and in the role
  denial.
- `POST /camps/{campId}/ai/transcriptions` also takes `conversationId`, so the transcript lands in the conversation
  that started it.
- Proposed for ADM-17: `GET` / `PUT /camps/{campId}/ai/retention` `{ conversationDays: 30|90|180|365, meetingAudioDays:
  0|7|30, transcriptDays: 30|90|365, allowTranscription, version }` (If-Match; open question AI-6).
- Group AI summaries, Household Assistant and Bus Duty suggestions count against the same monthly allowance and
  return 429 `ai_quota_reached` with `current.resetsOn` when it is used up.


### Admin, delegations, billing and platform mock notes (batch 10)

- Delegations: `appoint`, `activate`, `update`, `transfer` and `revoke` keep the overrides module in sync (delegated
  keys and role grants), so a revoke removes the coordinator's access on the next request. Revoking a finance
  delegation also releases its unused spending limit. `myDelegations` / `myDelegation` return tiles with `href` and
  `locked` for COO-01 and COO-02.
- Billing: the payment portal URL is the mock hosted page `/provider/checkout?session&camp&return`. 423
  `tenant_suspended` is returned only by the batch 10 mocks for now.
- Platform: every `/platform/*` call returns 404 to anyone who isn't platform staff (demo account `u_plt_ops`).
  Plan contents are read-only in PLT-04 until the client confirms how plan changes reach existing tenants.

### Consolidated report and bus ETA notes (audit follow-up, 2026-12-09)

- `GET /camps/{campId}/admin/reports/consolidated?camps=` → `ConsolidatedReport` (ADM-24). Enterprise only
  (`reports.consolidated`, else 423 `plan_locked`). Covers every camp where the caller is camp admin and the plan
  includes the feature; `camps` is a comma-separated filter. Money in minor units per camp currency;
  `totalsCurrency` is null when the selected camps use different currencies.
- `GET /camps/{campId}/admin/reports/consolidated/export?camps=` → `{ csv, fileName }`; audited.
- `GET|PUT /camps/{campId}/bus/settings` → `{ locationEta, version }` (BUS-10, term managers; `PUT` takes the
  version). Off means manual statuses only: no ETA on live statuses and `eta-sharing` answers 409 `eta_disabled`.
- `LiveStatus.eta` gains `minutesAway` (whole minutes to the caller's stop), shown as "About N minutes away".
  Present only when the camp setting is on, the route allows ETA and an on-duty volunteer or personnel consented
  (`PUT /me/consents/bus_eta`) and is sharing. The mock counts down from the post and refreshes the board once a
  minute while sharing.


## Full HomeConnect for standalone households (M3 Batch 2)

Every Lite HomeConnect endpoint is also served under `/households/{id}/home-connect/...`. New endpoints (camp
households get `423` for these):

- `GET /households/{id}/home-connect/grocery-budgets?month=` · `PUT .../grocery-budgets/{category}`
- `PATCH .../inventory/{itemId}` with `lowAt`
- `GET|POST .../recurring-orders` · `PUT .../recurring-orders/{id}` · `POST .../recurring-orders/{id}/(pause|resume|run)`
- `GET .../nutrition` · `PUT .../nutrition/{personId}`
- `GET .../meal-suggestions?week=` · `POST .../meal-suggestions/{id}/accept` (`423` without `hc.ai`)
- `GET .../timesheet?from=&to=&staffId=` · `GET .../leave-balances?year=` · `POST .../leave` (record leave)
- Tasks accept `propertyId` on create, update and list filters.
- Staff documents: `POST /households/{id}/staff/{staffId}/documents` (`uploadId`, `name`, `kind`, `expiresOn?`;
  needs `Idempotency-Key`) · `DELETE /households/{id}/staff/{staffId}/documents/{documentId}` (`If-Match`).

## Household operations (M3 Batch 3)

Standalone households only (a Lite household gets `423 plan_locked` with `feature: "hc.core"`). 404 to non-members,
403 with a reason when the family role lacks the permission, `412` on a stale `If-Match`, writes take an
`Idempotency-Key`. Money is in minor units in the household currency.

- Payroll (`payroll.view`, `423` without `hc.payroll`): `GET /households/{id}/payroll` →
  `{ salaries, withoutSalary, periods, history }` · `GET .../payroll/periods/{periodId}` →
  `PayPeriod { lines: PayLine[] }` · `PUT .../payroll/salaries/{staffId}` (`basis`, `rateMinor`, `period`,
  `overtimeMultiplier`, `standardHoursPerWeek`, `effectiveFrom`; version 0 creates) · `POST .../payroll/periods`
  `{ from, to }` (≤ 31 days; 409 `period_overlap`, 409 `open_period` when two drafts are open) ·
  `POST .../periods/{id}/lines/{staffId}/adjustments` `{ kind: bonus|deduction|advance, label, amountMinor }` ·
  `DELETE .../adjustments/{adjustmentId}` · `POST .../periods/{id}/approve` (freezes the figures; 409 `too_early`,
  `empty_period`, `negative_net`) · `POST .../lines/{staffId}/payment` `{ status: paid|failed, paidOn, method,
  reference?, receipt?: { uploadId, name } }` (409 `not_approved`, `already_paid`). Drafts are recalculated on read:
  hourly base = hours × rate; salary base = monthly rate (prorated for part months and start/end dates); overtime =
  hours over the standard weekly hours × hourly rate × multiplier; net = base + overtime + bonuses − deductions −
  advances. A period is `paid` when every line is paid.
- Budgets (`budgets.view`): `GET /households/{id}/budgets?month=` → `{ categories: { category, budget, actual }[],
  history }` · `PUT .../budgets/{category}` `{ amountMinor }` · `GET .../spending?from=&to=` (≤ 366 days) →
  `{ entries, byCategory, byProperty, byMonth, total }` · `POST .../spending` (`utilities` or `other` bills only).
  Actuals: groceries = the grocery Budgets figure per month; staff = net of paid pay lines on their paid date (without
  `payroll.view`, one total per period, never per person); maintenance = job costs; utilities/other = bills.
- Maintenance (members read; `properties.manage` writes): `GET /households/{id}/maintenance` →
  `{ schedules, jobs, vendors, staff, properties }`. Schedule `state`: `overdue`, `due_soon` (within
  `remindDaysBefore`), `scheduled`, `paused`. `POST|PATCH .../maintenance/schedules[/{id}]` ·
  `POST .../schedules/{id}/complete` `{ date, assignee?, costMinor?, notes? }` (logs a job, next due = one interval
  after the done date) · `POST .../maintenance/jobs` (one-off) · `POST|PATCH .../vendors[/{id}]` (phone or email
  required) · `PATCH .../vendors/{id} { archived }` (409 `vendor_in_use` while assigned to an active schedule).
- Rewards (`staff.manage`): `GET /households/{id}/rewards` → `{ rules, candidates, bonuses, points, awards, staff,
  canApprove }` · `POST|PATCH .../rewards/rules[/{id}]` · `POST .../rewards/awards { ruleId, staffId, note? }` (adds a
  HomeConnect recognition; a rule with a bonus also creates a pending bonus) · `POST .../rewards/bonuses` ·
  `POST .../rewards/bonuses/{id}/decision { decision, reason?, version }` (needs `payroll.view` too; approved bonuses
  join the draft period covering today, or the next period created).
- Household Assistant (`423` without `hc.ai`): `GET /households/{id}/assistant` → `{ suggestions, reminders,
  basedOn }` · `POST .../assistant/ask { prompt }` → `{ text, proposals[], refusal? }` · `POST .../assistant/apply
  { proposal }` (only a proposal the server made for this household, once; 409 `already_applied`) ·
  `PATCH .../assistant/reminders/{id} { done }`. Requests to hire, dismiss or change staff schedules return a
  `refusal` with a link and no proposals.
- Staff login: `POST /households/{id}/staff/{staffId}/login-invite { via: email|phone, email?, phone? }` (sends or
  resends; 409 `already_active`, `staff_ended`). `HouseholdStaff.login` = `{ state: not_invited|invited|active, via?,
  invitedAt?, lastSignInAt? }`.

## Staff hiring, Staff workspace and CampConnect (M3 Batch 4)

New family permissions, `maintenance.view` and `assistant.use`, appear in `GET/PUT /households/{id}/roles`.
`GET /households/{id}/maintenance` needs `maintenance.view`; writing also needs `properties.manage`. The assistant
endpoints need `assistant.use`. `HouseholdStaff.pay` is removed; pay is read from `GET /households/{id}/payroll`.

- **Hiring** (`staff.manage`, `423` without `hc.roles`). Everything is household-private.
  - `GET /households/{id}/hiring/directory?q=&role=&availability=&provider=` → `{ items: WorkerListing[], providers,
    total }`, from authorized providers only. A `WorkerListing` has no contact details or reference names. Its
    `application?` is this household's own record only.
  - `GET .../hiring/listings/{listingId}` (404 when the provider isn't authorized).
  - `GET .../hiring/applications` → `ApplicationSummary[]` · `GET .../applications/{id}` → `Application`. `contact`
    is present only after consent; `checks`, `notes` and `history` are never visible to another household.
  - `POST .../listings/{listingId}/contact { message }` (409 `already_open`).
  - Stage actions (If-Match; 409 `wrong_stage` or `closed`):
    - `POST .../applications/{id}/consent { decision: granted|declined }`
    - `PUT .../interview { date, time, mode, location? }`
    - `POST .../interview/result { outcome, notes? }`: a pass creates checks from the candidate's references and
      qualifications.
    - `POST .../checks/{checkId} { status: verified|failed, detail }`
    - `POST .../offer { jobRole, employmentType, startDate, payMinor, payPer: hour|month, propertyIds }` (409
      `checks_incomplete`)
    - `POST .../offer/answer { decision }`
    - `POST .../assign` → `{ application, staffId }` (409 `staff_limit`)
    - `POST .../close`
  - `POST .../notes { body }`.
- **Staff workspace.** The caller is the staff member, not a family member.
  - `GET /me/staff-workplaces` → `StaffWorkplace[]` (one per household; `status` is active, on_leave or ended).
  - `GET /households/{id}/me/staff-profile` → `{ workplace, startDate, schedule, properties, email?, phone?,
    employers }`.
  - `GET|POST /households/{id}/me/messages` → `{ employers, messages }`. Only family members whose role includes
    `staff.message` are employers; with none, `POST` returns 403. The response is 404 if the account doesn't work
    there and 403 once the work has ended.
  - The existing HomeConnect staff endpoints (`staffWorkspace`, check-in and check-out, checklist ticks, tasks,
    calendar, groceries, leave, recognition) accept the household scope `hh:{householdId}` for standalone staff.
- **CampConnect** (standalone households only; 409 `camp_household` for a Lite household).
  - `GET /households/{id}/campconnect` → `{ connection, eligibleCamps, canManage, preview, history }`. `preview` is
    exactly what the camp receives for the next 14 days.
  - Writes need `members.manage` and that the caller is an active resident of that camp (403 otherwise):
    - `POST /households/{id}/campconnect { campId, shares }` (409 `already_connected`)
    - `PUT .../campconnect/shares { shares }` (If-Match)
    - `DELETE .../campconnect` (If-Match)
  - `shares` is a subset of `staff_schedule_times`, `staff_names` and `staff_leave`. Names and leave need
    `staff_schedule_times` (422 `needs_times`).
  - `GET .../campconnect/coordination?from=` (`staff.manage`; 409 `not_connected`) → 14 days of `{ shifts, events }`
    plus `clashCount`.
  - Backend request: the camp calendar reads the same shared feed, `GET /camps/{campId}/households/{houseId}/shared`.


## BusinessConnect (M4 Batch 1)

Mock adapter: `src/lib/api/domains/businesses/`. All paths take the business id; every call checks membership first
and answers `404` for non-members. Plan-locked calls answer `423 plan_locked` (`feature`), switched-off modules
`423 module_off`, paused locations `423 location_paused`. Writes take `version` (409 `stale`) or an
`Idempotency-Key`.

| Method and path | Purpose |
| --- | --- |
| `GET /me/workspaces` | Camps, households and businesses for the switcher |
| `GET /me/businesses`, `POST /businesses` | List mine, create (14-day Team trial) |
| `GET/PATCH /businesses/{id}`, `PUT /businesses/{id}/modules` | Details, viewer role and permissions; modules on/off |
| `GET /businesses/{id}/dashboard?location=` | Role-shaped dashboard |
| `POST /businesses/{id}/locations`, `PATCH .../locations/{lid}` | Locations |
| `GET/POST /businesses/{id}/members`, `GET/PATCH .../members/{mid}` | Team, invite, profile, role, locations |
| `PUT .../members/{mid}/onboarding/{item}`, `POST .../training`, `PATCH .../training/{tid}`, `POST/DELETE .../documents`, `POST .../reviews`, `POST .../goals` | Employee records |
| `GET /businesses/{id}/leave`, `POST .../members/{mid}/leave`, `POST .../leave/{lid}/decision` | Leave |
| `GET/PUT /businesses/{id}/roles/{role}` | Permission grid (PUT needs Enterprise) |
| `GET /businesses/{id}/shifts` | Shifts (scheduling) |
| `GET/POST /businesses/{id}/tasks`, `PATCH .../tasks/{tid}` | Tasks |
| `GET/POST /businesses/{id}/clients` | Clients |
| `GET/POST /businesses/{id}/bookings`, `PATCH .../bookings/{bid}` | Bookings and services |
| `GET /businesses/{id}/invoices`, `POST .../invoices/{iid}/paid` | Client invoices |
| `GET/POST /businesses/{id}/threads`, `GET .../threads/{tid}` (messages, members; marks read), `POST .../threads/{tid}/messages` | Team messaging: channels, groups, location threads, DMs (Batch 2) |
| `PATCH/DELETE .../messages/{mid}`, `PUT .../messages/{mid}/reactions`, `POST .../threads/{tid}/polls`, `POST .../polls/{pid}/votes` | Edit, delete, react, polls |
| `GET /businesses/{id}/schedule?from=&to=&location=`, `GET .../schedule/check?…`, `GET .../schedule/history` | Rota, live rule check, history |
| `POST /businesses/{id}/shifts`, `PATCH/DELETE .../shifts/{sid}` | Shifts; `409 shift_conflict { conflicts[] }` |
| `GET .../clock`, `POST .../clock/in { locationId, method, code }`, `POST .../clock/out`, `GET .../locations/{lid}/check-in` | Attendance and QR poster |
| `GET .../timesheets?week=&location=`, `POST .../timesheets/{tsid}/submit`, `POST .../timesheets/{tsid}/decision` | Timesheets |
| `GET/POST .../swaps`, `POST .../swaps/{wid}/decision`, `POST .../swaps/{wid}/cancel` | Shift swaps |
| `POST .../tasks/{tid}/review { outcome, note }`, `PUT .../tasks/{tid}/checklist/{item}` | Task approval and checklists |
| `GET/POST .../projects`, `PATCH .../projects/{pid}` | Projects |
| `GET/POST .../checklists`, `PATCH .../checklists/{cid}` | Recurring checklists |
| `GET /businesses/{id}/billing`, `GET .../billing/invoices`, `GET .../billing/preview?plan=` | Subscription, plans, invoices, change preview |
| `POST /businesses/{id}/billing/checkout`, `POST .../billing/checkout/complete` | Hosted checkout |
| `POST /businesses/{id}/billing/plan` | Downgrade now; nothing deleted |
| `GET/PATCH /businesses/{id}/clients/{cid}`, `POST/DELETE .../clients/{cid}/contacts[/{ctid}]`, `POST .../clients/{cid}/notes` | Client profile (Batch 3) |
| `GET/POST .../follow-ups`, `POST .../follow-ups/{fid}/done` | Follow-ups |
| `GET/POST .../inquiries`, `POST .../inquiries/{qid}/status`, `POST .../inquiries/{qid}/convert` | Inquiries |
| `GET/POST .../appointments`, `POST .../appointments/{aid}/status` | Appointments |
| `GET/POST .../services`, `PATCH .../services/{sid}`, `GET .../resources` | Service catalog, resources |
| `GET/POST .../jobs`, `GET .../jobs/{jid}`, `POST .../jobs/{jid}/status { status, note, version }` | Work orders |
| `POST .../jobs/{jid}/dispatch`, `GET .../dispatch/check`, `GET .../dispatch?date=&location=` | Dispatch; `409 dispatch_conflict { conflicts[] }` |
| `POST .../jobs/{jid}/check-in { method, code, forms }`, `POST .../jobs/{jid}/check-out`, `POST .../jobs/{jid}/forms/{fid}` | Site check-in and forms; `422 qr_required`, `409 form_required` |
| `GET/POST .../requests`, `POST .../requests/{rid}/decline`, `POST .../requests/{rid}/quote`, `POST .../requests/{rid}/schedule` | Service requests (portal and staff) |
| `GET/POST .../contracts`, `POST .../contracts/{ctid}/status` | Recurring contracts |
| `GET/POST .../forms`, `PATCH .../forms/{fid}` | Digital forms |
| `GET/POST .../quotes`, `GET/PATCH .../quotes/{qid}`, `POST .../quotes/{qid}/send`, `POST .../quotes/{qid}/decision`, `POST .../quotes/{qid}/schedule`, `POST .../quotes/{qid}/invoice` | Quotes |
| `GET/POST .../invoices`, `GET .../invoices/{iid}`, `POST .../invoices/{iid}/send`, `POST .../invoices/{iid}/payments`, `POST .../invoices/{iid}/void`, `POST .../jobs/{jid}/invoice` | Invoices and payments (`POST .../paid` removed) |
| `GET/POST .../expenses`, `POST .../expenses/{eid}/decision` | Expenses with receipts |
| `GET .../pay?week=`, `POST .../pay/{week}/finalise` | Pay from approved timesheets |
| `GET .../portal` | Customer Portal: own client, jobs, bookings, quotes, invoices, requests, forms to fill |

| `GET .../inventory?location=`, `POST .../inventory/items`, `PATCH .../inventory/items/{iid}`, `POST .../inventory/items/{iid}/movements`, `POST .../inventory/counts` | Stock (Batch 4, Business Pro) |
| `POST/PATCH .../suppliers[/{sid}]`, `POST .../purchases`, `POST .../purchases/{pid}/{approve,reject,order,receive,cancel}` | Suppliers and purchase requests (403 own approval, 409 wrong status) |
| `GET .../compliance`, `POST/PATCH .../documents[/{did}]`, `POST/PATCH .../certifications[/{cid}]`, `POST .../compliance/{kind}/{id}/remind` | Documents, versions, certifications, reminders |
| `GET .../analytics?from=&to=&location=` | Attendance, labour, tasks, profitability; `consolidated` on Enterprise |
| `GET .../ai`, `POST .../ai/summaries { threadId | notes }`, `POST .../ai/suggestions/{id}/decision { decision, edits }`, `POST/PATCH .../reminders[/{rid}]` | AI assistant (Business Pro); every action confirmed |
| `GET/POST .../recognition`, `POST .../rewards/{rid}/redeem`, `POST .../redemptions/{id}/decision` | Recognition and rewards |
| `GET /directory?q=&service=&area=`, `GET /directory/{slug}` (public), `GET/PUT /businesses/{id}/listing` | Business directory |

Money is `{ amountMinor: integer, currency }` everywhere. Quotes, invoices and jobs return `history: AuditEntry[]`
(`{ at, by, action, from?, to?, note? }`). Writes take `version` (412 on mismatch) and creates take an idempotency key.

## Connect Marketplace and integration grants (M4 Batch 5)

Every call names the caller's side: `/connect/{suite}/{tenantId}` with `suite` = `campconnect`, `homeconnect`,
`businessconnect` or `platform`. Data crosses tenants only inside a request or a grant: 404 for anything the side
can't see, 403 for a role that can't act, 409 `grant_revoked` once exchange has stopped, 422 `consent_required`
without consent. Flow and scopes are data (`src/lib/api/domains/connect/rules.ts`).

| Endpoint | Notes |
| --- | --- |
| `GET .../marketplace?q=&category=&area=&verified=`, `GET .../marketplace/{slug}` | Providers visible to this camp or HomeConnect (approved listings only); profile with reviews, the caller's own requests, `canRequest` |
| `POST .../marketplace/{slug}/reports { reason }` | Report a listing (409 `already_reported`) |
| `GET .../requests?status=open\|<status>`, `GET .../requests/{id}` | The side's own requests; the provider also gets `assign` options. Each request returns `next[{ action, blockedBy? }]` and `history` |
| `POST .../requests { providerSlug, kind, title, category, details, scope[], preferredDate, recurring, address?, event?, consent }` | Idempotency-Key. Creates the grant with `REQUEST_SCOPES[kind]` |
| `POST .../requests/{id}/{submit_quote\|decline\|cancel\|approve_quote\|decline_quote\|assign\|start\|post_update\|complete\|verify\|send_invoice\|record_payment\|close_budget\|review}` | If-Match, Idempotency-Key. `approve_quote` checks the coordinator's delegated limit (403 with the reason) |
| `GET .../grants`, `POST .../grants/{id}/revoke { reason }` | If-Match. Source, destination, scopes, who authorised, expiry, status, audit events; the M3 shared calendar appears as a grant (`manageHref`) |
| `GET .../moderation`, `POST .../moderation/{providerId}/{approve\|hide\|dismiss_reports\|verify\|reject_verification} { audience }` | Camp admins: their camp. Platform: HomeConnect, camp reports and verification |
| `GET/PUT /businesses/{id}/marketplace-profile`, `POST .../marketplace-profile/verification` | Categories (1–3), visibility, photos (≤ 6), kind; optional verification badge |
| `GET .../transport`, `POST /camps/{campId}/transport-links { routeId, providerSlug, consent }` | Camp: linked routes, providers, unlinked routes. Provider: routes (stops, times, rider counts), drivers, vehicles |
| `PUT /businesses/{id}/transport-links/{lid}/assignment { driverId, vehicleId }`, `POST /businesses/{id}/vehicles/{vid}/maintenance { kind, note, nextService, status }` | If-Match. Off-road vehicles can't be assigned |

## Notifications (M4 Batch 6)

One service for every app. `{suite}` is `campconnect`, `homeconnect` or `businessconnect`; `{tenantId}` the camp,
household or business. 404 when the caller isn't a member (nothing crosses apps or tenants), 403 on admin routes
without the admin role (camp admin, household `staff.manage`, business `workspace.manage`), 409 `stale` on an old
`If-Match`.

| Method | Path | Body / query | Returns |
|---|---|---|---|
| GET | `/notify/{suite}/{tenantId}/inbox` | `filter=all\|unread\|urgent` | `NotifyInbox` (items with category, urgent, `link` relative to the app base, read, muted; unread count excludes muted) |
| POST | `/notify/{suite}/{tenantId}/inbox/read` | `{ ids: string[] \| "all" }` | `{ unreadCount }` |
| PUT | `/notify/{suite}/{tenantId}/mutes/{category}` | `{ muted }` | `{ mutedCategories }`; 409 `locked_category` for safety |
| GET / PUT | `/notify/{suite}/{tenantId}/preferences` | categories × `inApp`, `push`, `email`; `quietHours { enabled, start, end }`; `delivery { mode: instant\|hourly\|daily, dailyAt }` | `NotifyPrefs` with `scheduled[]` (what is held and when it goes); 422 `same_time` |
| GET | `/me/devices` | | `NotifyDevice[]` (one list for the person, every app) |
| DELETE | `/me/devices/{id}` | | 204; the device gets no more push |
| GET | `/notify/{suite}/{tenantId}/admin` | | `{ templates, log, canEdit }` |
| PUT | `/notify/{suite}/{tenantId}/admin/templates/{id}` | `{ title, body, enabled }` | `NotifyTemplate` |
| GET | `/notify/businessconnect/{businessId}/automations` | | `{ items: NotifyAutomation[], canEdit }` |
| PUT | `/notify/businessconnect/{businessId}/automations/{id}` | `{ enabled, offsetHours }` (−720 to 720) | `NotifyAutomation` |

Push payloads must use the template's `lockScreen` text: templates marked `sensitive` (children, health, location)
never put names or details there. The sender resolves bus audiences per ride (families with riders on it, its
volunteers, personnel and coordinators) and logs everyone else as `suppressed`. Quiet hours hold non-urgent push and
email (`held_quiet_hours`); urgent and safety alerts always go.

## Security (M4 Batch 6)

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/me/mfa` | | `MfaStatus { enrolled, required, reasons[], method, enrolledOn, backupCodesLeft, graceDaysLeft }` |
| POST | `/me/mfa/setup` | | `{ secret, otpauthUri, account, qrDataUrl }` |
| POST | `/me/mfa/confirm` | `{ code }` | `{ status, backupCodes[] }` (shown once); 422 `invalid_code`; 409 `setup_expired` |
| POST | `/me/mfa/backup-codes` | `{ code }` | a new set; the old set stops working |
| DELETE | `/me/mfa` | `{ code }` (authenticator or backup) | 204; 409 `mfa_required` for required roles |
| GET | `/auth/mfa/challenge` | | `{ needed, status }`: `needed` while the session token is "MFA pending" |
| POST | `/auth/mfa/verify` | `{ code }` (6 digits or one backup code) | `{ verified, backupCodeUsed }`; 422 `invalid_code` |
| POST | `/files/sign` | `{ url }` | `{ url, expiresAt }`: a signed URL valid for 5 minutes, bound to the caller |

Required roles: camp admin, finance officer, platform admin; business owner, admin, finance; household owner. The
backend must refuse every other call with an "MFA pending" token (the frontend only routes to `/mfa`). Uploads:
after the bytes are stored the file is "scanning" until the malware scan passes; a failed scan returns 422
`infected` and the file can't be attached.
