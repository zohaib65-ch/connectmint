# Design system

Direction: **calm, organised and neighbourly** — precise like a timetable, warm like a neighbours' notice board.
The interface stays quiet so that people, houses and times carry the page. Boldness is spent in one place only:
the Today strip on Home.

Tokens live in `src/app/globals.css` as CSS variables mapped into Tailwind v4 via `@theme inline`. Components use
the semantic tokens (`bg-primary`, `text-muted-foreground`), never raw hex values. The shadcn Rhea preset supplies
component structure; its default palette and Inter font are replaced.

## Palette

The client brand: royal purple, gold, lavender, white and ink. It applies to every screen, including future ones.

| Token | Hex | Role |
| --- | --- | --- |
| `ink` → `--foreground` | `#2A1546` | Body and heading text, icons on light surfaces |
| `royal` → `--brand` → `--primary`, `--ring` | `#542B83` | Primary buttons, links, active nav, focus ring, section headings ("Coming up"), the top bar |
| `gold` → `--highlight` | `#D4AF37` | Accent, only in the places listed under Gold rules. **Always a fill with Ink text, or on purple** |
| `gold-soft` → `--highlight-soft` | `#F9EFCF` | Gold tint behind a dark icon or Ink text (today's date block, Bus duty tile, selected highlights) |
| `lavender` → `--background`, `--accent` | `#F2ECF9` | Page background, icon tiles, date blocks, subtle surfaces |
| `lavender-strong` → `--secondary`, `--sidebar-accent` | `#E7DCF3` | Secondary buttons, the active nav pill |
| `white` → `--card`, `--popover`, `--input`, `--sidebar` | `#FFFFFF` | Cards, sidebar, dialogs, sheets, inputs |
| `ink-muted` → `--muted-foreground` | `#655478` | Secondary text, captions, timestamps |
| `--muted` | `#EDE6F6` | Skeletons, hovered rows, disabled controls |
| `--border` | `#E4DBEF` | Light lavender-grey card and divider borders (decorative) |
| `--control-border` | `#857499` | 1px boundary on inputs, selects, checkboxes, radios and unchecked switches (3:1, WCAG 1.4.11); applied by `data-slot` in `globals.css` |
| `brick` → `--destructive` | `#B42318` | Destructive actions, errors, emergency notices |
| `harbor` → `--info` | `#1B5A9E` | Informational notices, official announcement accent |
| `leaf` → `--success` | `#1E6B43` | Success text and dot |
| `--attention` | `#E08A1E` | Attention borders and dots only, never text |
| `amber` → `--attention-foreground` | `#8F4500` | Attention text |
| `--brand-muted-foreground` | `#F2ECF9` | Secondary text on the purple band ("CollabMint Community") |

Tinted surfaces for status badges, rows and alerts: `--success-soft #E2F3E9`, `--attention-soft #FCEBD5`,
`--info-soft #E3EDF9`, `--destructive-soft #FBE7E5`, `--highlight-soft #F9EFCF`.

### Gold rules

Gold appears only where the client design uses it. The complete list:

| Where | Treatment | Code |
| --- | --- | --- |
| Notification bell | Gold icon on the purple top bar (4.87:1) | `TopBar` |
| Current time | Gold "Now" pill with Ink text on the Today strip | `TodayStrip` |
| Today | Gold fill, Ink number (calendar month); Gold-soft header (week); Gold-soft day (date picker) | `CalendarGrid`, `ui/calendar` |
| Today's or a highlighted event's date block | Gold-soft tile, Ink text | `DateBlock` (Coming up, event cards) |
| Bus duty tile | Gold-soft icon square, Royal icon | Quick access in `HomeSections` |
| Selected highlights | Gold-soft fill: pressed reactions, a just-added comment, request or member row | `ReactionBar`, `ReactionList`, `PostScreen`, maintenance `RequestRow`, committee `Members` |

Anywhere else gold is a bug. Gold on white is 2.10:1 and on lavender 1.82:1, so never gold text, icons or thin
lines on light surfaces; a gold fill always carries Ink text (7.72:1). Charts don't use gold (`--chart-3` is Leaf).

### Amber is for status only

Amber/orange (`--attention`, `--attention-soft`, `--attention-foreground`) means "needs attention" and nothing
else: urgent notices (home banner, urgent wall posts), pending, waitlist, delay and waiting badges, warning alerts
(conflicts, unsaved or failed sync, guide warning callouts) and the grace-period banner. The urgent banner is calm:
a light Attention-soft tint, a 3px Attention left border, a dark Amber icon, Ink text and compact padding.
Decorative uses are not allowed (calendar holiday stripes are Leaf, bookings and maintenance visits use the
control-border grey, demo badges are Lavender).

### No hardcoded colours

Colours come only from the CSS variables in `src/app/globals.css`. Raw hex, `rgb()`/`hsl()`/`oklch()` values and
Tailwind palette classes (`green-*`, `amber-*`, `white`, `black` and so on) fail lint outside `globals.css` and
`src/components/ui`. Where CSS can't reach (web manifest, viewport theme colour, contrast maths on a camp's chosen
colour, SVGs built as strings in the mock), use `BRAND` from `src/lib/brand-colors.ts`, a literal mirror of the
variables. Kept on purpose, with an eslint-disable reason: the white QR code backgrounds (scanners need a white
quiet zone) and the black photo viewer backdrop (photos aren't tinted). Status badges use the status tokens
(success, attention, info, destructive). Demo map images use the brand palette (lavender ground, white blocks,
purple labels, gold only for Gate 2); maps a camp uploads are shown exactly as uploaded.

### Measured contrast (WCAG 2.2)

Computed with `contrastRatio()` in `src/lib/format/color.ts` (unit-tested). Re-run it for any new pair and add the result here.

| Foreground | Background | Ratio | Use allowed |
| --- | --- | --- | --- |
| Ink | White / Lavender | 16.2 / 14.0 | All text |
| Ink | Lavender-strong / Gold-soft | 12.31 / 14.1 | All text |
| Ink | Gold | 7.72 | All text on a gold fill |
| White | Royal | 10.2 | Button labels, band text |
| Lavender | Royal | 8.85 | Secondary text on the band |
| Gold | Royal | 4.87 | Bell icon, accents on purple |
| Royal | White / Lavender | 10.2 / 8.85 | Links, headings, outline and text buttons |
| Royal | Lavender-strong / Muted / Gold-soft | 7.77 / 8.41 / 8.91 | Active nav pill, secondary buttons, icon tiles |
| Muted | White / Lavender / Muted fill | 6.79 / 5.87 / 5.58 | Secondary text |
| Leaf | Success-soft / White | 5.63 / 6.48 | Success badge |
| Amber | Attention-soft / White | 5.96 / 6.96 | Attention badge |
| Harbor | Info-soft / White | 5.91 / 6.99 | Info badge |
| Brick | Destructive-soft / White / Lavender | 5.53 / 6.57 / 5.68 | Danger badge, error text |
| White | Brick | 6.57 | Destructive button labels |
| Control border | White / Lavender | 4.2 / 3.66 | Control boundaries (1.4.11) |
| **Gold** | **White / Lavender** | **2.10 / 1.82 — fails** | Never as text, icon or line |
| Border | White | 1.34 | Decorative dividers only, never the only boundary of a control |

### Per-camp brand colour

Each camp sets a brand colour and logo. `AppShell` applies the colour as an inline `--brand` on the camp shell, so
it cannot leak to another camp. `--primary`, `--ring` and the nav and heading colours all follow `--brand`.

- Without a camp colour the brand is Royal `#542B83`. The demo camps use Royal except Birch (`#2563A8`), which
  stays blue on purpose to show the override.
- `ensureContrast(hex, "#E7DCF3")` (in `src/lib/format/color.ts`) darkens the colour in OKLCH lightness steps
  until it reaches 4.5:1 against Lavender-strong, the darkest light surface, which also guarantees 4.5:1 with white text on it and as text on white or Lavender. The
  admin sees the adjusted swatch ("We darkened your colour slightly so white text stays readable").
- Gold, Lavender, Ink and the status colours never change with branding.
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
- Full width: no centred max-width container. Page gutter 16px (< 768), 24px (768–1279), 32px (≥ 1024 `lg`).
- Main list + side panel pages (Camp Guide, Social wall, event detail, meetings, crew, maintenance console and
  routing, project detail) share `mainSideGrid` (`components/shared/layout-classes.ts`): the main column fills
  the space (`minmax(0,1fr)`), the side column is 320px (360px from `2xl`), 24–32px gap, no max-width on the
  main column, no `justify-between`. Below 1024px the side panel stacks with the main column. Search fields and
  tabs span the main column; rows and cards stretch to it, while long text inside keeps `.measure`.
- Wide screens get more columns (Quick access 4 → 8 tiles, Coming up 1 → 2 columns at `xl`, side panels from `xl`).
- Long reading text (post bodies, notice detail, minutes) keeps about 72 characters per line with the `.measure`
  utility. Long forms and detail pages cap at 960px but stay left-aligned.
- Vertical rhythm between sections: 32px mobile, 40px desktop. Inside a card: 16px.
- Content is left-aligned. Centring is only for the content of an `Empty` block and the auth and deep-link cards outside the shell.
- Breakpoints (Tailwind defaults): `sm` 640, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1536. Test widths: 360, 390,
  768, 1024, 1280, 1440.
- App shell: Sidebar (256px, collapsible to 56px icons) at `lg` and up; BottomNav (5 items, 64px tall plus safe
  area) below `lg`.

## Radius

Radius follows hierarchy — the bigger the surface, the rounder:

| Surface | Radius | Token |
| --- | --- | --- |
| Controls: buttons, inputs, selects, chips, badges | 8px | `rounded-control` (Rhea's `rounded-2xl` is remapped to 8px) |
| Cards, list groups, table wrappers | 14px | `rounded-card` |
| Icon tiles, date blocks, camp logo tile | 12px | `rounded-tile` |
| Dialogs, drawers, sheets, popovers | 16px | `rounded-overlay` (Rhea's `rounded-3xl` / `rounded-4xl` are remapped to 16px) |
| Avatars, HouseChip dot, status dot | full | `rounded-full` |

Our components use the semantic names `rounded-control`, `rounded-card` and `rounded-overlay`. Rhea's own scale is remapped in `globals.css` (`2xl` 8px for controls, `xl` 6px for inner menu items, `3xl` and `4xl` 16px for overlays) so CLI output follows the hierarchy without edits. Rhea's `Card` defaults to the overlay radius and a shadow; use `SectionCard` or pass `rounded-card shadow-none` when a Card is needed.

## Surfaces and elevation

- Cards are white with a 1px light `--border` and a soft purple-tinted `--shadow-card`
  (`0 1px 2px rgb(42 21 70 / 0.04), 0 4px 16px rgb(42 21 70 / 0.05)`), applied to `[data-slot=card]` and the
  `shadow-card` utility. The sidebar and inputs are white with no shadow.
- Floating layers have stronger, distinct shadows: `--shadow-popover` (menus, popovers, tooltips),
  `--shadow-overlay` (dialogs, drawers, sheets), `--shadow-toast` (toasts and the "new posts" pill), all tinted
  with Ink.
- Overlay scrim: Ink at 40%. No blur.
- Cards are only for real objects (an event, a bus, a request, a household). Collections are `Item` rows inside one
  bordered group, or tables. Never a card inside a card.
- Official announcements: White card with a 4px Harbor left border, a Harbor `Megaphone` icon and the label
  "Official". Urgent notices: Attention-soft background, Attention left border, `TriangleAlert` icon, placed first.
  Emergency (bus emergency notice, safety): Brick-soft background, Brick border.

## Status colours (StatusBadge)

`StatusBadge` maps every domain status to one of five tones. Feature code passes a status key, never a colour.

| Tone | Badge style | Examples |
| --- | --- | --- |
| `neutral` | Muted fill, Ink text | Draft, Archived, Closed, Expected |
| `info` | Info-soft, Harbor text | Submitted, Committee review, Scheduled, Heading home |
| `attention` | Attention-soft, Amber text, Attention dot | Pending approval, Waitlisted, Awaiting parts, Delay, Waiting to sync |
| `success` | Success-soft, Leaf text, Leaf dot | Approved, Published, Boarded, Completed, Paid |
| `danger` | Destructive-soft, Brick text | Rejected, Cancelled, Absent, Overdue, Emergency |

Green, orange, blue and red keep their meaning under every camp brand. A status always carries text, never colour alone.

## HouseChip

House numbers always render through `HouseChip`: a compact 8px-radius chip with a `House` Lucide icon, the word
"House" and the number in tabular numerals — **"House 214"**. Never "#214", "H214" or a bare number.

## Today strip (signature element)

The one bold element: the signed-in user's day on Home, as time cards (redesigned 2026-12-09 at the client's request; same colours).

- Header: "Today" with the date and a "View calendar →" link.
- Desktop and tablet: one row of white cards (16px radius, soft shadow) that scrolls sideways with snap. Each card has a
  time chip (start–end), a Lucide icon in a lavender circle (bus, duty, event, meeting, booking, maintenance, task),
  the title, the place on its own line and a status badge.
- A gold "Now 14:32" pill. The running item has a gold ring and a "Now" badge; the next upcoming item has a purple ring,
  a "Next" badge and is scrolled into view. Past items fade slightly (80% opacity, full on hover) and drop their live status.
- Phones: a vertical timeline. Times on the left, a thin lavender line with dots (gold for now, purple for next), cards on
  the right.
- Bus rides show live status from the real-time feed in a `StatusBadge` ("5 minutes away"); a change fades in
  (`motion-safe` only, so reduced motion gets no animation).
- One `TimelineItem` component renders every item from the data array; each item is a link.
- Empty day: a sun icon, "Nothing scheduled today" and a link to Events.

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
- No exclamation marks, with one exception: the Home welcome "Welcome home, [first name]!".
- No arrows in link or button text, except the section links "View calendar →" and "View all →" in section headers.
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

## Brand components

These patterns apply to every screen, including future ones.

- **Section headings:** `h2` inside `#main` is Royal, semibold (global rule in `globals.css`); `SectionCard`
  titles follow it. Red Hat Display and Red Hat Text stay.
- **Top bar** (`TopBar`, `src/components/layout`): one compact Royal bar on every screen, 64px (72px from
  `lg`). Desktop (sidebar visible; the sidebar already shows the camp): on Home "Welcome home, [first name]!"
  with "Stay connected with your community." in Lavender below; elsewhere the page's section title. Mobile (no
  sidebar): the camp logo tile and camp name, with the welcome line below on Home, or the section title on other
  pages. Right side: search, the gold bell, the avatar, and in mock mode a small "Demo data" badge (also in the
  user menu). Home keeps a screen-reader `h1`.
- **Camp logo tile** (`CampLogoTile`, `src/components/layout`): white, `rounded-tile`, a light border; the camp
  logo, or the initials in Royal. Used in the mobile top bar and the camp switcher.
- **Date block** (`DateBlock`, `src/components/shared/feeds`): the day number large over the month, on a Lavender
  tile with Royal text, or Gold-soft with Ink text for today or a highlighted (official) event.
- **Coming up cards:** a section header with a Royal heading and "View calendar →". Each card is a whole-card
  link: date block, title, "day · time · place" on one line, a status badge and a chevron. One column on mobile,
  two from `xl`.
- **Quick access tiles:** white card tiles with a Lavender icon square and a Royal Lucide icon (Gold-soft square
  for Bus duty). Four per row on mobile, eight from `md`. Tiles: Bus duty, Household, Camp guide, Camp map,
  Directory, Social wall, Groups, Committees, filtered by the person's access and the camp plan. The header ends
  with "View all →" to Explore.
- **Bottom nav:** a white bar; the active item is a Lavender-strong pill with a Royal icon and a Royal label.
- **Sidebar:** white; the active item is a Lavender-strong rounded pill with Royal icon and text. The camp
  switcher uses the logo tile.
- **Cards:** white, `rounded-card` (14px), light border, `shadow-card`.
- **Buttons:** primary is Royal with white text. Secondary is white with a Royal border and Royal text
  (`outline`), or Lavender-strong with Royal text (`secondary`). Destructive is Brick with white text.
- **Tabs:** every tab bar looks the same, styled once in `ui/tabs-styles.ts` (used by `ui/tabs.tsx`). No grey
  track: the list sits on a thin lavender bottom border; the active tab has Royal text and a 2px Royal underline;
  inactive tabs are muted and turn Royal on hover. 40px tall, labels never wrap; on narrow screens the list
  scrolls sideways with no visible scrollbar and the active tab scrolls into view. Royal focus ring. Counts are
  small Lavender badges with Royal text (`tabsCountClassName`, "Policies [3]"). In-page panels use shadcn
  `Tabs`; tabs that change the URL use `NavTabs` (`components/shared/data`), which renders links with
  `aria-current` and reuses the same classes. Don't override tab sizes per page.
- **List rows:** linked `Item` rows (and the current row, `aria-current`) get a light Lavender fill with a
  3px Royal left edge on hover, never a grey block. Set once in `ui/item.tsx`.
- **Meta lines:** separate elements with a gap (`MetaLine`, `components/shared/display`), or a small badge plus
  text ("About" badge, "Updated 20 November 2026"). Never "·" separators; the one exception is the Coming up
  card's "day · time · place" line from the client design.
- **Side panel cards:** each block in a side panel is a card with a title (Camp map, Contacts). Contacts shows
  the camp's first three contacts with tap-to-call and "View all contacts", never a lone outline button.
- **Side nav** (Account): Lavender-strong pill for the active page, like the sidebar.
- **Dates and times:** `DatePicker` / `DateField` (Popover + Calendar) and `TimeSelect` / `TimeField` (Select of
  slots) from `components/forms/fields-advanced.tsx`. Never a native date or time input.
- **Pagination:** `Pager` (`components/shared/data`) on shadcn `Pagination`; tables use `DataTableView`.
- **Today markers:** the calendar month view's today number is a gold fill with Ink text; the week view's today
  header is Gold-soft; the Today strip time label is a gold fill with Ink text.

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
| Raw `button`, `input`, `select`, `option`, `textarea`, `table` (and `thead`/`tbody`/`tr`/`td`/`th`) JSX outside `components/ui` | ESLint `no-restricted-syntax` on JSX element names |
| Hand-built tabs (`role="tab"`, `"tablist"`, `"tabpanel"`) | ESLint `no-restricted-syntax`; use `Tabs` or `NavTabs` |
| Native date and time inputs (`type="date"`, `"time"`, `"datetime-local"`, `"month"`, `"week"`) | ESLint `no-restricted-syntax`; use `DatePicker` / `TimeSelect` |
| Clickable `a`, `div`, `span` or `li` (`onClick`) | ESLint `no-restricted-syntax`; use `Button` or `ButtonLink` |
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
- **Accessibility:** WCAG 2.2 AA. Keyboard reachable, visible focus ring (2px brand, 2px offset), 44px touch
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

## Charts and data-driven UI

### Charts: Chart.js through `AppChart` only

Every chart uses `AppChart` from `components/shared/charts`, wrapped in `ChartCard`. `AppChart` is the only code
that touches Chart.js (`AppChartCanvas.tsx`, loaded with a dynamic import so pages without charts don't ship it).
ESLint blocks `chart.js` and `react-chartjs-2` imports anywhere else, and `recharts` everywhere.

- **One theme** (`charts/theme.ts`): series colours read from `--chart-1`…`--chart-5`, text, grid and tooltip
  colours from the theme tokens, the app font, bottom legend, responsive sizing, and no animation under
  `prefers-reduced-motion`. Screens never pass Chart.js options.
- **Values** are raw numbers (money in integer minor units). `format` picks the formatter for ticks and tooltips:
  `{ kind: "money", currency }`, `"number"`, `"percent"` or `"hours"`.
- **States**: `ChartCard` takes `state` = `ready | loading | empty | error | offline | denied`, with optional copy.
- **Accessibility**: pass a short `ariaLabel`, and show the same figures in a `DataTable` next to the chart.

```tsx
<ChartCard title="Which committees are close to their budget?" state={rows.length ? "ready" : "empty"}>
  <AppChart
    type="bar"
    horizontal
    labels={rows.map((r) => r.label)}
    datasets={[
      { label: "Allocated", data: rows.map((r) => r.allocated.amountMinor) },
      { label: "Actual plus committed", data: rows.map((r) => r.used.amountMinor) },
    ]}
    format={{ kind: "money", currency }}
    ariaLabel="Allocated against spending by committee. The table lists the figures."
  />
</ChartCard>
```

### Tables: one `DataTable`

`components/shared/data/DataTable` is the only table. A screen passes `columns` and `rows`. Sorting (URL `?sort=`
or in-memory with `sortMode="client"` and `sortValue`), URL pagination, the empty and loading states, an optional
total row (`footer`) and the phone layout (Item rows, or `mobile="table"` for matrices) all live inside it.

```tsx
const columns: DataColumn<Receipt>[] = [
  { id: "vendor", header: "Vendor", cell: (r) => r.vendor, sortable: true },
  { id: "amount", header: "Amount", align: "end", cell: (r) => <MoneyText value={r.amount} />, sortable: true },
  { id: "status", header: "Status", cell: (r) => <StatusBadge {...receiptStatusBadge[r.status]} /> },
];

<DataTable columns={columns} rows={items} getRowId={(r) => r.id} page={page} pageSize={20} total={total} empty={<EmptyState … />} />
```

Grouped tables (committee subtotals) are one row union (`{ kind: "group" } | { kind: "line" }`) through the same
component, as `features/finance/components/shared/AllocationTable` does.

### Arrays and `.map()` for anything repeated

- Lists, cards, stat tiles, quick-access tiles, tabs, nav items, filters, option lists and badge mappings are arrays
  or config objects rendered with `.map()` through a shared component. Never write the same JSX block by hand
  several times.
- Status maps (status → label, colour token, icon) live in one `labels.ts` per feature, not in `if/else` chains
  spread across screens.
- No copy-pasted components with small changes: make one component with props or variants.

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
- Gold text, gold icons or thin gold lines on white or lavender
- Emoji anywhere in the UI
- ALL-CAPS text or eyebrow labels
- "A · B · C" meta strings — use separate labelled items or line breaks instead
- Arrows in button text ("Continue →"); only section links "View calendar →" and "View all →" carry one
- Monospace for data labels or numbers (use `tabular-nums`)
- Cards inside cards, or heavy shadows on static cards
- Fake KPI tiles or decorative charts — every number links to its source list and every chart answers a
  question someone asked
- Fade-in section animations, hover-lift cards
- Centred body text
- The stock shadcn look: default neutral palette, Inter, Geist
- A centred max-width page container inside the app shell
- Lorem ipsum or placeholder people
- "Something went wrong" without a cause and a fix
- Decorative Sparkles icons
- Native `title` tooltips or browser validation bubbles
