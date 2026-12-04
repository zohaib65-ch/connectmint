# Design system

Direction: **calm, organised and neighbourly** — precise like a timetable, warm like a neighbours' notice board.
The interface stays quiet so that people, houses and times carry the page. Boldness is spent in one place only:
the Today strip on Home.

Tokens live in `src/app/globals.css` as CSS variables mapped into Tailwind v4 via `@theme inline`. Components use
the semantic tokens (`bg-primary`, `text-muted-foreground`), never raw hex values. The shadcn Rhea preset supplies
component structure; its default palette and Inter font are replaced.

## Palette

| Token | Hex | Role |
| --- | --- | --- |
| `pine` → `--foreground` | `#12302B` | Body and heading text, icons |
| `spruce` → `--primary` | `#1F6B5C` | Primary actions, links, focus ring, selected states |
| `mint` → `--highlight` | `#A8E6CF` | Highlights, today marker, selected chips. **Always with Pine text** |
| `mist` → `--background` | `#F5F8F7` | Page background |
| `white` → `--card`, `--popover` | `#FFFFFF` | Cards, dialogs, sheets, inputs |
| `marigold` → `--attention` | `#E8A317` | Attention: pending, waitlist, urgent notice bar. **Always with Pine text** |
| `brick` → `--destructive` | `#B42318` | Destructive actions, errors, emergency notices |
| `harbor` → `--info` | `#2563A8` | Informational notices, official announcement accent |
| `--border` | `#DCE5E2` | Card and divider borders (decorative) |
| `--input` | `#DCE5E2` | Fill of Rhea's filled controls |
| `--control-border` | `#7A8E89` | 1px boundary on inputs, selects, checkboxes, radios and unchecked switches (meets 3:1, WCAG 1.4.11); applied by `data-slot` in `globals.css` |
| `--muted-foreground` | `#5B6F6A` | Secondary text, captions, timestamps |
| `--muted` | `#EDF2F0` | Subtle fills: skeletons, hovered rows, disabled controls |

Tinted surfaces for status rows and alerts (text on them: Pine, or the matching strong colour):
`--highlight-soft #E6F6EF`, `--attention-soft #FDF3DC`, `--destructive-soft #FBE9E7`, `--info-soft #E7EFF8`.

### Measured contrast (WCAG 2.2)

Computed with `contrastRatio()` in `src/lib/format/color.ts` (unit-tested) — re-run it for any new pair and add the result here.

| Foreground | Background | Ratio | Use allowed |
| --- | --- | --- | --- |
| Pine | Mist | 13.25 | All text |
| Pine | White | 14.16 | All text |
| Pine | Mint | 10.03 | All text |
| Pine | Marigold | 6.53 | All text |
| White | Spruce | 6.33 | Button labels |
| White | Brick | 6.57 | Button labels |
| White | Harbor | 6.12 | Button labels |
| Muted | White | 5.35 | Secondary text |
| Muted | Mist | 5.00 | Secondary text |
| Spruce | White / Mist | 6.33 / 5.93 | Links, text buttons |
| Brick | White / Mist | 6.57 / 6.15 | Error text |
| Harbor | White / Mist | 6.12 / 5.73 | Info text |
| Pine / Brick / Harbor / Spruce / Muted | any `*-soft` tint | ≥ 4.56 | Status rows, alerts |
| Control border | White / Mist | 3.47 / 3.24 | Control boundaries (1.4.11) |
| **Muted** | **Mint** | **3.79 — fails** | Never. Mint carries Pine only |
| **Spruce** | **Mint** | **4.49 — fails for text** | Never as text |
| Border | White | 1.28 | Decorative dividers only, never the only boundary of a control |

### Per-camp brand colour

Each camp sets a brand colour and logo. Branding is applied by `CampThemeProvider` as inline CSS variables on the
`/c/[camp]` layout root (`--brand`, `--brand-foreground`), so it cannot leak to another camp (test 2).

- `--brand` drives: sidebar active item, the camp name lockup, primary buttons inside the camp, the Today strip
  "now" marker outline. System status colours (marigold, brick, harbor) never change with branding.
- `ensureContrast(hex)` (in `src/lib/format/color.ts`) darkens the colour in OKLCH lightness steps of 2% until
  white text on it reaches 4.5:1; the saved value is shown to the admin with the adjusted swatch
  ("We darkened your colour slightly so white text stays readable").
- Hues between 250° and 310° (indigo/purple) are allowed for a camp's own brand, because it is their identity,
  but ConnectMint's own chrome never uses them.
- No camp brand → Spruce.
- Light theme only. No dark-mode tokens are shipped.

## Typography

| Use | Font | Size / line height (mobile → desktop) | Weight |
| --- | --- | --- | --- |
| Page title (`h1`) | Red Hat Display | 24/30 → 28/34 | 600 |
| Section title (`h2`) | Red Hat Display | 18/24 → 20/26 | 600 |
| Card / group title (`h3`) | Red Hat Display | 16/22 | 600 |
| Body | Red Hat Text | 16/24 mobile, 15/22 desktop | 400 |
| UI label, button | Red Hat Text | 15/20 (16 inside inputs on mobile) | 500 |
| Caption, meta | Red Hat Text | 13/18 | 400 |

- Both fonts load through `next/font/google` with `display: swap`, exposed as `--font-heading` and `--font-sans`.
- `tabular-nums` (`.tabular` utility) on money, counts, times, house numbers, versions and dates in tables.
- Inputs, selects and textareas use 16px on viewports under 768px, so iOS does not zoom.
- Sentence case everywhere. No ALL-CAPS, no letter-spaced eyebrow labels above headings.
- Max line length 72ch for reading content (guide articles, notices).

## Spacing and layout

- 4px base. Allowed steps: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64.
- Page gutter: 16px (< 768), 24px (768–1279), 32px (≥ 1280). Content max width 1200px; reading pages 720px.
- Vertical rhythm between sections: 32px mobile, 40px desktop. Inside a card: 16px.
- Content is left-aligned. Centring is only for the content of an `Empty` block and single-field auth cards.
- Breakpoints (Tailwind defaults): `sm` 640, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1536. Test widths: 360, 390,
  768, 1024, 1280, 1440.
- App shell: Sidebar (256px, collapsible to 56px icons) at `lg` and up; BottomNav (5 items, 64px tall plus safe
  area) below `lg`.

## Radius

Radius follows hierarchy — the bigger the surface, the rounder:

| Surface | Radius | Token |
| --- | --- | --- |
| Controls: buttons, inputs, selects, chips, badges | 8px | `rounded-control` (Rhea's `rounded-2xl` is remapped to 8px) |
| Cards, list groups, table wrappers | 12px | `rounded-card` |
| Dialogs, drawers, sheets, popovers | 16px | `rounded-overlay` (Rhea's `rounded-3xl` / `rounded-4xl` are remapped to 16px) |
| Avatars, HouseChip dot, status dot | full | `rounded-full` |

Our components use the semantic names `rounded-control`, `rounded-card` and `rounded-overlay`. Rhea's own scale is remapped in `globals.css` (`2xl` 8px for controls, `xl` 6px for inner menu items, `3xl` and `4xl` 16px for overlays) so CLI output follows the hierarchy without edits. Rhea's `Card` defaults to the overlay radius and a shadow; use `SectionCard` or pass `rounded-card shadow-none` when a Card is needed.

## Surfaces and elevation

- Static surfaces (cards, tables, list groups, sidebars) use a 1px `--border`, **no shadow**.
- Shadows only on floating layers, and they differ by layer:
  - `--shadow-popover`: menus, popovers, comboboxes, tooltips — `0 4px 12px rgb(18 48 43 / 0.10)`
  - `--shadow-overlay`: dialogs, drawers, sheets — `0 12px 32px rgb(18 48 43 / 0.16)`
  - `--shadow-toast`: toasts and the "new posts" pill — `0 6px 16px rgb(18 48 43 / 0.14)`
- Overlay scrim: Pine at 40%. No blur.
- Cards are only for real objects (an event, a bus, a request, a household). Collections are `Item` rows inside one
  bordered group, or tables. Never a card inside a card.
- Official announcements: White card with a 4px Harbor left border, a Harbor `Megaphone` icon and the label
  "Official". Urgent notices: Marigold-soft background, Marigold left border, `TriangleAlert` icon, placed first.
  Emergency (bus emergency notice, safety): Brick-soft background, Brick border.

## Status colours (StatusBadge)

`StatusBadge` maps every domain status to one of five tones. Feature code passes a status key, never a colour.

| Tone | Badge style | Examples |
| --- | --- | --- |
| `neutral` | Muted fill, Pine text | Draft, Archived, Closed, Expected |
| `info` | Info-soft, Harbor text | Submitted, Committee review, Scheduled, Heading home |
| `attention` | Attention-soft, Pine text, Marigold dot | Pending approval, Waitlisted, Awaiting parts, Delay, Waiting to sync |
| `success` | Highlight-soft, Spruce text | Approved, Published, Boarded, Completed, Paid |
| `danger` | Destructive-soft, Brick text | Rejected, Cancelled, Absent, Overdue, Emergency |

A status always carries text, never colour alone.

## HouseChip

House numbers always render through `HouseChip`: a compact 8px-radius chip with a `House` Lucide icon, the word
"House" and the number in tabular numerals — **"House 214"**. Never "#214", "H214" or a bare number.

## Today strip (signature element)

The one bold element. A horizontal timeline of the signed-in user's day on Home:

- A 24-hour rail clipped to 06:00–22:00 by default, scrolled so "now" sits one-third from the left on load.
- A Mint "now" marker line with a Pine time label. Past items use a dashed border and muted fill (not opacity, which failed contrast) and drop their live status.
- Items are 12px-radius blocks sized by duration (min 120px wide), coloured by kind with a left stripe:
  bus ride (brand), duty shift (Spruce), event (Harbor), meeting (Pine outline), maintenance visit (Marigold).
- Bus rides show live status from the real-time feed in a `StatusBadge` ("5 minutes away").
- Horizontal Scroll Area with snap points on mobile; arrow keys move between items; each item is a link.
- Empty day: a single line "Nothing scheduled today" with links to Calendar and Events.

## Iconography

- Lucide only, via `lucide-react`. Default size 16px in controls, 20px in navigation, 24px in empty states.
  Stroke 1.75.
- Every icon-only button has an `aria-label` and a shadcn `Tooltip`.
- No emoji as icons, no pasted SVG, no other icon set. `Sparkles` is reserved for the AI assistant entry point
  and nowhere else (never decorative).
- Key mappings: Home `House`, Explore `Compass`, Calendar `CalendarDays`, Messages `MessageSquare`,
  Account `CircleUser`, bus `BusFront`, duty `ClipboardCheck`, facility `Building2`, committee `UsersRound`,
  finance `Wallet`, maintenance `Wrench`, map `Map`, notice `Megaphone`, urgent `TriangleAlert`.

## Motion

- Motion only in response to a user action: opening overlays, expanding rows, toggling, toasts, drag.
- Duration 120–240ms; easing `cubic-bezier(0.2, 0, 0, 1)` (ease-out). Tokens: `--motion-fast 120ms`,
  `--motion-base 180ms`, `--motion-slow 240ms`.
- `prefers-reduced-motion: reduce` → all transitions drop to 0ms except opacity fades of 80ms on overlays.
- No entrance animations on page load, no scroll-triggered fades, no hover lift, no parallax, no skeleton shimmer
  (skeletons are a static Muted fill).

## Copy

- Sentence case, plain words, active voice, second person ("You're riding on Bus 2").
- Buttons say what happens: "Publish event", "Claim shift", "Send request". Toasts reuse the verb:
  "Event published", "Shift claimed".
- Errors say what happened and how to fix it: "This shift is now full. Pick another time or join the waitlist."
- Empty states: what the area is, why it's empty, the next action.
  "Bookings show here. You haven't booked a facility yet. Browse facilities".
- Dates: "Tue 3 Mar", "Today, 07:40", "In 5 min". Always in the camp time zone, with the zone shown when the
  viewer's device zone differs.
- Money: `Intl.NumberFormat` with the camp locale and the record's currency. Negative values use a minus sign,
  not brackets.
- Every visible string for a feature lives in `features/<feature>/copy.ts`.
- Toasts come from the shadcn `Toast`.

## Components: the shadcn-only rule

Every visible element is a shadcn component from `src/components/ui`, or a project component in
`src/components/{layout,shared,forms}` / `src/features/*/components` composed only of shadcn components.

- `src/components/ui` contains CLI output only. Change it only by re-running the CLI or with a minimal, commented
  patch logged in testing-and-decisions.md. Brand styling goes in tokens, not in edited component files.
- Base UI composition uses the `render` prop: `<Button render={<Link href="/c/x/events" />}>Events</Button>`.
  `asChild` does not exist in this setup and must not be reintroduced.

### Native → shadcn mapping

| Need | Use | Never |
| --- | --- | --- |
| Button / button set | `Button`, `ButtonGroup` | `<button>` |
| Text input | `Input`, `InputGroup` (icons, prefixes, suffixes) | `<input>` |
| Multi-line text | `Textarea` | `<textarea>` |
| Pick one, short list (≤ 7) | `Select` | `<select>`, `NativeSelect` |
| Pick from long / searchable / many | `Combobox` | `<datalist>` |
| On/off setting | `Switch` | checkbox for a setting |
| Consent, agreement, row selection | `Checkbox` | `<input type=checkbox>` |
| Options with descriptions | `RadioGroup` rendered as cards (`RadioCardGroup`) | `<input type=radio>` |
| Segmented choice (AM/PM, views, weekdays) | `ToggleGroup` | radio buttons |
| Date | `DateField` (Popover + `Calendar`) | `<input type=date>` |
| Time | `TimeField` (`Select` of 15-minute slots in camp time zone) | `<input type=time>` |
| Verification code | `InputOTP` | separate inputs |
| Colour | `BrandColorField` (hex `Input` + preset swatches) | `<input type=color>` |
| File upload | `FileDropzone` (`Button` + `Item` + `Progress` + `Attachment`; hidden native input) | visible `<input type=file>` |
| Number / range | `Input` with `inputMode="numeric"`, or `Slider` for ranges | `<input type=range>` |
| Confirmation | `ConfirmDialog` (`AlertDialog`) | `confirm()` |
| Feedback | `toast()` from the shadcn `Toast`, `Alert` | `alert()` |
| Prompt for a value | `ResponsiveDialog` with a form | `prompt()` |
| Hint | `Tooltip` | `title=""` |
| Modal | `ResponsiveDialog` (`Dialog` ≥ 768px, `Drawer` below) | custom overlays |
| Filters | `FilterSheet` (`Sheet`) | inline filter walls |
| Menus | `DropdownMenu` | custom popovers |
| Navigation | `Sidebar`, `Tabs`, `Breadcrumb`, `Pagination` | custom nav |
| Global search | `CommandSearch` (`Command` in `Dialog`, ⌘K / Ctrl+K) | |
| Lists | `Item` groups, `Table`, `DataTableView` | `<ul>` styled by hand |
| Empty | `EmptyState` (`Empty`) | free text |
| Loading | `Skeleton`, `Spinner`, `Progress` | custom spinners |
| Chat | `MessageScroller`, `Message`, `Bubble`, `Marker`, `Attachment` | |
| AI | AI Elements copied as project components (`Conversation`, `PromptInput`, `InlineCitation`, `Sources`, `Confirmation`, `Suggestion`) | `ai` SDK |
| Survey / multi-step questions | `Questionnaire` (shadcn, D-004) | |
| Scrolling panel | `ScrollArea` | `overflow-auto` on visible panels |
| People | `Avatar` | `<img>` |
| Status | `StatusBadge` (wraps `Badge`) | coloured text |

### Banned, and how it is enforced

| Banned | Enforcement |
| --- | --- |
| Raw `button`, `input`, `select`, `textarea` JSX outside `components/ui` | ESLint `no-restricted-syntax` on JSX element names |
| `NativeSelect` import | ESLint `no-restricted-imports` |
| `alert()`, `confirm()`, `prompt()` | ESLint `no-alert` |
| `title` attribute on JSX outside `components/ui` | ESLint `no-restricted-syntax` |
| Native validation bubbles | Every `<form>` gets `noValidate` (lint rule) |
| Any package outside the policy | `scripts/check-deps.mjs` allowlist, ESLint `no-restricted-imports` |
| Browser PDF viewer (`<iframe>`/`<embed>`/`<object>` for PDFs) | ESLint `no-restricted-syntax` |
| Emoji in UI copy under `src/` | `scripts/check-copy.mjs` (the chat emoji constant is the one exemption) |
| `asChild` | ESLint `no-restricted-syntax` on the JSX attribute |
| `fetch(` in components | ESLint `no-restricted-globals` in `src/features/*/components`, `src/components` |

## Form standard

Every form follows the same shape (wrappers in `src/components/forms/`):

```tsx
const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues, mode: "onTouched" })

<form onSubmit={form.handleSubmit(onSubmit)} noValidate>
  <FieldGroup>
    <Controller
      name="title"
      control={form.control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={field.name}>Event title</FieldLabel>
          <Input {...field} id={field.name} aria-invalid={fieldState.invalid} />
          <FieldDescription>Shown on the calendar and invitations.</FieldDescription>
          {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
        </Field>
      )}
    />
  </FieldGroup>
  <SubmitButton pending={isPending}>Save draft</SubmitButton>   {/* isPending from useTransition around the Server Action */}
</form>
```

- Schemas live in `features/<feature>/schemas.ts` and are shared between the form and the API response parser
  where the shapes match.
- `data-invalid` on `Field`, `aria-invalid` on the control, `FieldError` linked through `aria-describedby`.
- `SubmitButton` shows a `Spinner`, sets `disabled` and `aria-busy`, and ignores repeat submits while pending.
- Forms submit to a Server Action. Validation errors (`422` problem with `errors: [{ field, code, message }]`)
  map to fields with `applyServerErrors(form, problem)`; errors without a field show in an `Alert` above the actions.
- Focus moves to the first invalid field on submit.
- Field wrappers: `TextField`, `TextareaField`, `SelectField`, `ComboboxField`, `CheckboxField`, `SwitchField`,
  `RadioCardField`, `ToggleGroupField`, `DateField`, `DateRangeField`, `TimeField`, `MoneyField`,
  `RecurrenceField`, `FileField`, `OtpField`, `BrandColorField`, `HouseNumberField`, `PersonField`.
- Unsaved changes on long forms (builders, wizards) prompt with `ConfirmDialog` before navigation.

## Code standards

- **Server Components by default.** `"use client"` only on interactive leaves. Pages compose server-rendered shells
  with client islands.
- **No `fetch` in components.** Server Components and Server Actions call `features/<f>/api.ts`, which calls
  the service layer in `lib/api` (mock or http adapter). Client components get data as props or from small
  custom hooks; they never import `lib/api/mock`.
- **Validate at the boundary.** Every API response is parsed with its zod schema in `api.ts`; a parse failure is
  reported and rendered as the server error state, never passed through.
- **Files ≤ ~250 lines.** Repeated JSX becomes a component; repeated logic becomes a hook.
- **Naming:** components `PascalCase.tsx`, hooks `use-thing.ts`, other files `kebab-case.ts`. One component per
  file. Feature folders: `components/`, `hooks/`, `api.ts`, `schemas.ts`, `types.ts`, `copy.ts`.
- **Imports:** `@/` alias for `src/`. Features may import from `components`, `lib` and their own folder; a feature
  never imports another feature's internals (only its `index.ts` public exports). Forms used by more than one
  feature live in a feature of their own, e.g. `features/profile-forms` (privacy, child visibility, interests,
  correction request) for My Account and onboarding. The caller passes the Server Action, footer and success
  handler.
- **Money:** integer minor units + ISO 4217 currency code (`{ amountMinor: 12500, currency: "AED" }`). Never a
  float. Format with `MoneyText` / `formatMoney`. Arithmetic uses integers only.
- **Dates:** API sends ISO 8601 UTC instants and `YYYY-MM-DD` local dates; display in the camp time zone through
  `DateText` / `formatInCampZone`. Never `new Date().toLocaleString()` in components.
- **IDs and secrets:** no child data, dates of birth or tokens in URLs (except one-time tokens on auth routes),
  query strings, logs, analytics or push payloads.
- **Accessibility:** WCAG 2.2 AA. Keyboard reachable, visible focus ring (2px Spruce, 2px offset), 44px touch
  targets, labels on every control, `aria-live` for real-time updates, axe-clean pages.
- **Errors:** handle 401, 403, 404, 409, 422, 429 and 5xx on every screen (see README.md § Architecture).
- **Mock data only through the adapter.** Seed data lives in `src/lib/api/mock/` and is reachable only through the
  service layer; the final audit build runs with `NEXT_PUBLIC_API_MODE=real`.
- **Lint and types are gates:** `npm run lint`, `npm run typecheck`, `npm test` must pass before a commit lands on main.

## Shared components

Project components composed only of shadcn primitives from `src/components/ui`. Each has unit tests for its
variants and states and is covered by component tests. Props are TypeScript-level contracts; anything
not listed is passed through to the root shadcn element.

Status column: `planned` → `built`. Components still `planned` are built in Phase 2 or with the first screen that needs them (for example chat, polls, the map viewer and QR scanning).

`ButtonLink` (built): a Next `Link` styled with `buttonVariants`. Use it for every navigation that looks like a button; `<Button render={<Link />}>` is banned by lint because Base UI adds `role="button"` to the anchor.

### Shell and navigation — `src/components/layout`

| Component | Props | Variants / behaviour | Built from | Status |
| --- | --- | --- | --- | --- |
| `AppShell` | `children`, `camp: CampSummary`, `nav: NavModel` | Sidebar ≥ `lg`, BottomNav below; skip link "Skip to content"; renders `OfflineBanner` and suspension banner slots | `SidebarProvider`, `SidebarInset` | built |
| `AppSidebar` | `nav: NavModel`, `camp` | Primary five items, then "Your tools" grouped by role, then admin; collapsible to icons; camp logo lockup | `Sidebar*`, `Tooltip` | built |
| `TopBar` | `title?`, `actions?` | Mobile: camp logo, CommandSearch trigger, NotificationBell. Desktop: breadcrumb slot, search, bell, account menu | `Button`, `DropdownMenu`, `Avatar` | built |
| `BottomNav` | `items: NavItem[5]`, `activeHref` | Exactly 5 items, 64px + safe area, active item uses brand colour and label stays visible, unread dot on Messages | `Button` (render `Link`) | built |
| `CommunitySwitcher` | `memberships: Membership[]`, `currentSlug` | Shows only the user's memberships; search when > 6; "Open community" / current marked | `DropdownMenu` or `Combobox`, `Avatar` | built |
| `CommandSearch` | `campId` | ⌘K / Ctrl+K; groups: Pages (role-filtered), People, Events, Guide; debounced server search | `CommandDialog` | built |
| `NotificationBell` | `campId` | Unread count badge (tabular, caps at "99+"), popover with latest 5 and "Open notifications" | `Popover`, `Badge`, `Item` | planned |
| `PageHeader` | `title`, `description?`, `breadcrumbs?`, `actions?`, `backHref?` | Actions collapse into a `DropdownMenu` on mobile beyond the primary action | `Breadcrumb`, `Button` | built |
| `WizardShell` | `steps`, `current`, `children` | Setup and onboarding chrome without AppShell | `StepperHeader` | planned |

`NavModel` is computed server-side from `access` + entitlements (`lib/permissions/nav.ts`), so hidden tools are
never rendered. In mock mode `TopBar` also shows the "Demo data" badge and the account switcher.

### States — `src/components/shared/states`

| Component | Props | Notes | Status |
| --- | --- | --- | --- |
| `PageState` | `result` (`{ ok, data }` or `{ ok: false, problem }` from the service layer), `skeleton`, `empty`, `isEmpty(data)`, `children(data)` | One switch for loading / empty / success / denied / offline / server error. Maps 401/403/404/423 automatically | planned |
| `EmptyState` | `icon`, `title`, `description`, `action?` | Says what the area is, why it's empty, the next action | built |
| `ErrorState` | `title`, `description`, `requestId?`, `onRetry` | Never "Something went wrong" alone; shows cause and fix | built |
| `PermissionDenied` | `reason?`, `variant: "role" \| "tenant" \| "plan"` | Tenant variant uses neutral copy (does not confirm the camp exists) | built |
| `OfflineBanner` | — | Reads `useOffline()` + outbox count: "You're offline. 3 changes waiting to sync." | built |
| `PendingSyncBadge` | `state: "queued" \| "syncing" \| "failed"`, `onRetry?` | "Waiting to sync" / "Syncing" / "Couldn't sync — Retry" | built |
| `Toaster` / `toast()` | `title`, `description?`, `action?`, `tone` | shadcn Toast (`@/components/ui/toast`); one region, polite announcements | built |
| `SuspensionBanner` | `status`, `graceEndsAt?` | Grace / suspended copy with data export link | planned |

### Display — `src/components/shared/display`

| Component | Props | Variants | Status |
| --- | --- | --- | --- |
| `StatusBadge` | `status: StatusKey`, `size?: "sm" \| "md"` | Five tones (see design-system.md); text always present | built |
| `HouseChip` | `number: string`, `href?` | Renders "House 214"; link variant to household profile when permitted | built |
| `MoneyText` | `value: Money`, `signDisplay?`, `emphasis?` | tabular-nums; negative with minus sign; currency from value | built |
| `DateText` | `value: string`, `format: "date" \| "time" \| "datetime" \| "relative" \| "range"`, `end?` | Camp time zone; `<time dateTime>`; zone suffix when device zone differs | built |
| `PersonName` | `person`, `showHouse?`, `showAvatar?` | Respects privacy (shows "Resident" when name hidden) | planned |
| `MetaList` | `items: { label, value }[]` | Replaces "A · B · C" strings with labelled items | built |

### Overlays and inputs — `src/components/shared/overlays`, `src/components/forms`

| Component | Props | Notes | Status |
| --- | --- | --- | --- |
| `ResponsiveDialog` | `open`, `onOpenChange`, `title`, `description?`, `children`, `footer?` | `Dialog` ≥ 768px, `Drawer` below | built |
| `ConfirmDialog` | `title`, `description`, `confirmLabel`, `tone: "default" \| "destructive"`, `onConfirm: () => Promise`, `requireText?` | Pending state on confirm; optional typed confirmation for destructive actions | built |
| `FileDropzone` | `accept`, `maxSize`, `maxFiles`, `value`, `onChange`, `uploader` | Hidden native input, drag and drop, per-file `Progress`, `Attachment` rows, remove, retry, validation messages | planned |
| `VoiceRecorder` | `maxSeconds`, `onComplete(blob)` | MediaRecorder; record / pause / discard / send; level meter with `Progress`; mic permission messaging | planned |
| `MediaViewer` | `items`, `index`, `onIndexChange` | Full screen images/videos, swipe, keyboard, download where permitted | planned |
| `QrScanner` | `onResult(text)`, `onError` | Native `BarcodeDetector`; camera permission states; manual code entry when unsupported or denied | planned |
| `QrCodeCard` | `value`, `title`, `description?` | Renders the backend's `qrImageUrl` / `qrSvg` (no QR generated in the browser); Copy link, Download | planned |
| `BrandColorField` | `value`, `onChange`, `presets` | Hex `Input` with validation + swatches (`ToggleGroup`), shows adjusted colour after contrast fix | built |
| Field wrappers | `name`, `control`, `label`, `description?`, field-specific props | Built: `TextField`, `TextareaField`, `SelectField`, `SwitchField`, `CheckboxField`, `DateField`, `TimeField`, `MoneyField`, `BrandColorField`. Planned with their screens: the rest of  `TextareaField`, `SelectField`, `ComboboxField`, `CheckboxField`, `SwitchField`, `RadioCardField`, `ToggleGroupField`, `DateField`, `DateRangeField`, `TimeField`, `MoneyField`, `RecurrenceField`, `FileField`, `OtpField`, `HouseNumberField`, `PersonField` | planned |
| `SubmitButton` | `pending`, `children`, `disabledReason?` | Spinner, `aria-busy`, blocks double submit | built |
| `Questionnaire` (shadcn) | `questions: Question[]`, `onSubmit`, `mode: "paged" \| "single"` | Multi-step survey: single/multi choice, scale, text; `Progress`; resumable draft | planned |

### Data and layout — `src/components/shared/data`

| Component | Props | Notes | Status |
| --- | --- | --- | --- |
| `DataTableView` | `columns`, `data`, `mobileRow(row)`, `page`, `pageSize`, `total`, `sort?`, `selection?`, `toolbar?` | `Table` in `ScrollArea` ≥ `md`; `Item` rows on mobile via `mobileRow`; sort, filter and page in URL search params | planned |
| `FilterSheet` | `filters` schema, `value`, `onChange` | `Sheet` from the right on desktop, bottom on mobile; active filter count; "Clear filters" | built |
| `StepperHeader` | `steps`, `current`, `onStepClick?` | Numbered steps; completed steps clickable; mobile shows "Step 2 of 6" + `Progress` | built |
| `TodayStrip` | `items: TodayItem[]`, `now`, `timeZone` | Signature timeline (design-system.md § Today strip); live bus status | built |
| `CalendarGrid` | `view: "month" \| "week" \| "agenda"`, `items`, `range`, `onRangeChange`, `onItemClick` | Month/week desktop, agenda mobile; colour by kind; keyboard grid navigation | planned |
| `ApprovalTimeline` | `stages: Stage[]` | Supports parallel stages (Finance + Facility review) and rejection loops with comments | built |
| `AuditTimeline` | `entries: AuditEntry[]`, `loadMore?` | Immutable entries: actor, action, before/after, reason, timestamp; reversal entries linked | built |
| `StatGroup` | `stats: { label, value, href }[]` | Real counts only; each stat links to its list (no fake KPIs) | planned |
| `SectionCard` | `title`, `action?`, `children` | Card for real objects / home sections; no nested cards | built |

### Feeds and chat — `src/components/shared/feeds`

| Component | Props | Notes | Status |
| --- | --- | --- | --- |
| `ChatThread` | `conversationId`, `topic`, `permissions` | `MessageScroller` + `Message` + `Bubble` + `Marker` (day dividers, unread marker); replies, reactions, edit/delete, pins, read states; "New messages" pill | planned |
| `Composer` | `onSend`, `allowAttachments`, `allowVoice`, `allowPolls`, `mentions`, `scheduled?` | Textarea with mentions (Combobox), emoji picker (short emoji constant), attachments, voice, schedule; offline queue | planned |
| `PollCard` | `poll`, `onVote`, `onClose?` | Single/multi, anonymous, deadline, vote change, results, closed state | planned |
| `EventCard` | `event`, `variant: "compact" \| "full"` | Date block, venue, capacity, RSVP status, official badge | planned |
| `MapViewer` | `map: { url, type: "pdf" \| "image", versionDate }` | Image viewer (PDF maps show the backend `previewImageUrl` plus "Open PDF"); zoom, pan, pinch, full screen, version date | planned |
| `FeedNewItemsPill` | `count`, `onReveal` | Floating pill; never jumps scroll | planned |
| `PostCard` | `post`, `variant: "official" \| "urgent" \| "default"` | Wall post with reactions, comments count, menu (edit, delete, report, block) | planned |
| `ReportDialog` | `targetType`, `targetId` | Report / safeguarding concern with categories | planned |

### Safety — `src/components/shared/safety`

- `EmergencyContactsNote` — the camp's emergency contacts (from the Camp Guide) as `tel:` links with 44px targets, or
  exactly "Contact your local emergency services and the camp's security office." when none are set. Used by
  `ReportDialog` and the emergency-contacts guide page. Never hardcode a phone number.
- `TenantDenied` (`src/components/layout`) — rendered by a page when its camp doesn't resolve: the neutral
  tenant denial, or the load error.

### Gating — `src/components/shared/gating`

| Component | Props | Notes | Status |
| --- | --- | --- | --- |
| `Can` | `permission`, `scope?`, `fallback: "hide" \| "disable"`, `children` | Disabled controls show the blocked reason | built |
| `PlanGate` | `feature`, `children`, `variant: "page" \| "inline"` | Locked explanation; admin sees upgrade link | built |
| `ConsentGate` | `consentKey`, `title`, `description`, `children` | Asks for consent before the gated action (recording, AI summaries, ETA, event consent) | planned |
| `OnlineOnly` | `children`, `reason` | Disables a control offline with an explanation | planned |

## The six states (plus server error)

Every screen implements these, through `PageState` where the whole page depends on one load, or per section.

| State | What the user sees |
| --- | --- |
| Loading | A static `Skeleton` shaped like the real layout (same rows, cards and columns). No spinners for page loads, no shimmer. |
| Empty | `EmptyState`: what the area is, why it's empty, the next action as a button. |
| Success | The content; after a mutation, a toast reusing the button's verb ("Shift claimed") and the refreshed data. |
| Validation error | Field errors under each field (`FieldError`, `aria-invalid`), focus on the first invalid field, unmapped errors in an `Alert` above the actions. |
| Permission denied | `PermissionDenied` with the reason and a way back. Tenant variant uses neutral copy. Plan locks show `PlanGate`. |
| Offline | `OfflineBanner`; cached screens stay readable; allowed writes queue with "Waiting to sync"; other controls disabled with "You're offline. Connect to ...". |
| Server error | `ErrorState` with what happened, the request id and "Try again". Never "Something went wrong" alone. |

## Never do

- Gradients, glows, glassmorphism, blobs, noise textures
- Purple or indigo accents in ConnectMint chrome
- Emoji anywhere in the UI
- ALL-CAPS text or eyebrow labels
- "A · B · C" meta strings — use separate labelled items or line breaks instead
- Arrows in button text ("Continue →")
- Monospace for data labels or numbers (use `tabular-nums`)
- Identical card grids, cards inside cards, the same shadow on everything
- Fake KPI tiles or decorative charts — every number links to its source list and every chart answers a
  question someone asked
- Fade-in section animations, hover-lift cards
- Centred body text
- The stock shadcn look: default neutral palette, Inter, Geist
- Lorem ipsum or placeholder people
- "Something went wrong" without a cause and a fix
- Decorative Sparkles icons
- Native `title` tooltips or browser validation bubbles
