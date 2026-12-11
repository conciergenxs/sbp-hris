# SBP People employee app: design and build guidelines

The employee app is a mobile web app at `/app`, in this repo, sharing the dashboard's in-memory data. It is used by about 300 factory and warehouse workers on cheap Android phones, plus office staff and managers. The presenter demos it on a laptop or projector, inside a phone frame.

**The bar: a top App Store app in 2026.** Calm, confident, crafted, effortless. If a screen looks like a web dashboard squeezed onto a phone, it is wrong. Read this whole file before building a screen, and copy the patterns in `src/routes/[app].index.tsx` (Beranda), which is the quality benchmark.

`CONVENTIONS.md` still applies for data and mocks (no prototype words, deterministic data, `mockRequest`, every control does something). `UI-GUIDELINES.md` is for the desktop admin only. It does **not** apply here.

---

## 1. Where things live

| What                                                 | Path                                                              | Owner                                             |
| ---------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------- |
| Layout (frame, gate, tab bar, transitions)           | `src/routes/[app].tsx`                                            | Foundation                                        |
| Beranda                                              | `src/routes/[app].index.tsx`                                      | Foundation                                        |
| Sign-in, PIN, all menus                              | `src/routes/app.masuk.tsx`, `app.pin.tsx`, `app.menu.tsx`         | Foundation                                        |
| Component kit                                        | `src/components/mobile/**` (import from `@/components/mobile`)    | Foundation (shared, read-only for feature agents) |
| i18n, session, format, clock, request registry, `cn` | `src/lib/app/*`                                                   | Foundation (shared, read-only)                    |
| Dictionaries                                         | `src/lib/app/dict/<area>.ts`                                      | One file per area; add your own                   |
| App API                                              | `src/lib/api/app.ts` (shared). Yours: `src/lib/api/app-<area>.ts` | Per area                                          |
| App mocks                                            | `src/mocks/app/*` (shared). Yours: `src/mocks/app/<area>.ts`      | Per area                                          |
| Your screens                                         | `src/routes/app.<your-prefix>.*.tsx`                              | Per area (section 12)                             |
| Your components                                      | `src/components/mobile/<area>/**`                                 | Per area                                          |

If you need a change to a shared file, compose around it in your own area and mention it in your report. Small additive props on a kit component are fine if you need them; keep the existing API intact.

### Route files: three rules that bite

1. **Section roots that have children use `.index.tsx`**: `app.cuti.index.tsx` is `/app/cuti/`, and `app.cuti.baru.tsx` is `/app/cuti/baru`. A plain `app.cuti.tsx` would become a _layout_ for `/app/cuti/*` and swallow its children.
2. **The layout and Beranda are `[app].tsx` and `[app].index.tsx`** (bracket-escaped). The route generator names `_app.tsx` (dashboard) and `app.tsx` both `AppRoute` and the whole dev server crashes. Never create `app.tsx` or `app.index.tsx`.
3. **Never use a URL segment the dashboard uses** directly under `/app` (`employees`, `time`, `payroll`, `finance`, `inbox`, `recruitment`, `reports`, `settings`), for the same reason. Our slugs are Indonesian, so this shouldn't happen.

Every route in section 12 already exists as a placeholder (`PlaceholderScreen`). Replace the whole file.

---

## 2. Screen anatomy

```tsx
export const Route = createFileRoute("/app/cuti/baru")({ component: LeaveForm });

function LeaveForm() {
  const { t } = useT();
  const me = useMe();
  return (
    <Screen
      header={<Header title={t("screen.cuti.baru")} backTo="/app/cuti" />}
      footer={
        <PillButton block loading={pending} onClick={submit}>
          {t("leave.submit")}
        </PillButton>
      }
    >
      <ScreenBody>…fields / cards…</ScreenBody>
    </Screen>
  );
}
```

- **`Screen`** owns scrolling. Content scrolls under a sticky header that is transparent at the top and frosted once scrolled. It reserves room for the tab bar on tab roots and for the `footer`. `onRefresh` gives pull to refresh. `statusBar="light"` on dark screens. `background="surface" | "night"` when needed.
- **`Header`**: a round back button, a centred title and an optional `action` (an `IconButton` or a short text link). Use `large` on tab roots and on list or overview screens: a big title that collapses into the bar on scroll. Use the plain header on forms and details. Set `backTo` to the parent route, which is used when the screen was deep-linked. `onBack` overrides the button (a multi-step form going back a step).
- **Scroll:** a pushed screen starts at the top; Back returns to where the person left it (the `Screen` remembers each history entry's position).
- **`ScreenBody`**: a single column with 20px gutters and 28px between sections. Nothing sits side by side except bento pairs and stat strips.
- **The footer** pins the screen's **one** primary action above the home indicator, over a fade. A secondary action goes under it as `variant="ghost"`.
- Tab roots (`/app`, `/app/kehadiran`, `/app/kotak-masuk`, `/app/akun`) show the tab bar automatically. Every other route is a stack screen without it.

**Kinds of screen:**

| Kind                             | Anatomy                                                                                                                                                                                                                                                                     |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tab root / overview              | `Header large`, then an optional summary (hero or bento), then sections (`SectionTitle` with "Lihat semua" plus a `ListGroup`)                                                                                                                                              |
| List                             | `Header large` with an action, `SegmentedPills` when there are 2–4 views, then grouped `ListGroup`s by month or status. The primary "Ajukan …" button goes in the footer                                                                                                    |
| Detail                           | Plain `Header`. A summary card at the top (icon tile, big title, the key number, `RequestStatusPill`), then `ListGroup` of `DetailRow`s, then a status timeline. Footer: the next step. Cancel is a destructive `ListRow` or a ghost button that opens a confirmation sheet |
| Form                             | Plain `Header`, fields in order, live summary card, footer primary "Kirim / Ajukan …". On success: `SuccessScreen`                                                                                                                                                          |
| Flow step (location, selfie, PIN) | Full bleed, `background="night"`, `statusBar="light"`, no header, or `Header tone="light"`                                                                                                                                                                                  |

---

## 3. Design tokens

All tokens are Tailwind utilities prefixed `app-` (defined in `src/components/mobile/mobile.css`). **Use them; don't invent hex values in feature code.** Always import `cn` from `@/lib/app/cn`: the shared one drops `text-app-title1` when it is combined with a text colour.

### Colour

| Token                                                               | Hex                                        | Use                                                                                  |
| ------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------ |
| `app-canvas`                                                        | `#F5F1F4`                                  | Screen background: a soft mauve tint, not cream                                      |
| `app-surface`                                                       | `#FFFFFF`                                  | Cards, lists, sheets, inputs                                                         |
| `app-sunken`                                                        | `#EFE9EE`                                  | Pressed rows, search fields, segmented track, close buttons                          |
| `app-line`                                                          | `#E9E1E7`                                  | Hairlines and input borders                                                          |
| `app-ink` / `-2` / `-3`                                             | `#1E1220` / `#6A5B68` / `#A093A0`          | Text: primary, secondary, tertiary (placeholders, meta)                              |
| `app-plum`                                                          | `#652761`                                  | Active tab, selection (switch on, selected date, chosen option), brand accents       |
| `app-plum-deep` / `-night`                                          | `#3A1236` / `#2A0D27`                      | Hero card, night screens (sign-in, PIN, camera)                                      |
| `app-plum-tint`                                                     | `#F4EAF3`                                  | Secondary buttons, selected rows                                                     |
| `app-magenta`                                                       | `#C4007A`                                  | **Primary actions only**, links ("Lihat semua"), badges                              |
| `app-amber`                                                         | `#F3B719`                                  | Tiny highlights: the hero glow, the thread on the shift seam, sparks in empty states |
| Status: `success`, `warning`, `danger`, `info` (each has a `-tint`) | `#12805C`, `#A35F00`, `#C8322A`, `#2A5DB0` | **Only** for status: chips, live dots, error text                                    |

**Icon tile tones** (`IconTile`, `QuickActionTile`, `TILE_TONES`): `plum`, `magenta`, `amber`, `green`, `blue`, `teal`, `orange`, `rose`, `violet`, `slate`. Each request type has a fixed tone so people learn it by colour: Cuti blue, Lembur violet, Koreksi orange, Tukar shift teal, Reimburse green, Kasbon amber, Slip gaji magenta, Pinjaman and Ubah data slate, Resign rose (`src/lib/app/requests.ts`). Reuse these; never pick a new tone for an existing type.

**Gradient:** the brand glow lives only in `HeroCard` (`.app-hero-surface`), on the night screens (`.app-night-surface`), on the centre (+) button and on the success check. Nowhere else.

### Type scale (Plus Jakarta Sans)

| Class               | Size / line | Weight  | Use                                                           |
| ------------------- | ----------- | ------- | ------------------------------------------------------------- |
| `text-app-display`  | 44 / 48     | 750     | Big numbers (balances, totals)                                |
| `text-app-title1`   | 28 / 34     | 750     | Large titles, success titles                                  |
| `text-app-title2`   | 22 / 28     | 700     | Sheet titles with an icon, the name on Beranda                |
| `text-app-title3`   | 18 / 24     | 700     | Section titles, sheet titles                                  |
| `text-app-headline` | 16 / 22     | 650     | Card titles                                                   |
| `text-app-body`     | 16 / 24     | 400–500 | Body, inputs (16px means no iOS zoom)                         |
| `text-app-callout`  | 15 / 21     | 400–600 | Secondary body, descriptions                                  |
| `text-app-subhead`  | 14 / 20     | 400–500 | Row subtitles                                                 |
| `text-app-footnote` | 13 / 18     | 500     | Meta, hints, errors. **The minimum for anything people read** |
| `text-app-caption`  | 12 / 16     | 600     | Only tab labels, badges and tiny chips                        |

Numbers are `tabular-nums`. Big numbers get tight tracking (`tracking-[-0.04em]`) and pair with a small unit in `ink-2` ("6 hari"). Use at most two weights in one component.

### Spacing, radii and shadows

- 4px grid. Screen gutter 20px (`px-5`). 28px between sections. 12px between bento cards. Card padding 20px (16px in bento). Rows at least 64px tall; every tap target at least 44px (primary buttons 56px).
- Radii: hero `rounded-app-hero` (28), card and list `rounded-app-card` (24), tiles 18–20, inputs `rounded-app-field` (16), sheet top `rounded-t-app-sheet` (32), buttons and chips fully round. **Nested elements get a smaller radius than their parent.**
- Shadows are plum-tinted and layered: `shadow-app-card` (resting cards), `shadow-app-raised` (floating things), `shadow-app-hero`, `shadow-app-fab`, `shadow-app-sheet`. Never `shadow-md` or grey `rgba(0,0,0,.1)`. No borders on cards; inputs have a hairline border.

### Motion

- Easing: `ease-app-spring` (`cubic-bezier(.32,.72,0,1)`, the iOS sheet curve) for anything that moves; `ease-app-out` for fades and rises.
- **Press:** every tappable element has `app-press` (scale 0.97). Rows use `app-press-row` (sunken background). Buttons call `haptic()` on meaningful taps (keypad, toggles, choices); `haptic("success")` on success.
- Screen transitions are automatic: push slides in from the right, back slides from the left, tab switches cross-fade.
- Sheets rise with the spring and can be dragged down to dismiss.
- One orchestrated moment per flow: the `SuccessScreen` (the check draws itself, then a confetti burst), the clock ticking on the hero, the needle on the shift seam. **Don't** add fade-in-on-mount to every section or card.
- `prefers-reduced-motion` is respected globally.

---

## 4. The component kit (`@/components/mobile`)

| Component                                                        | Use                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Screen`, `ScreenBody`, `Header`, `useGoBack`                    | Screen anatomy (section 2)                                                                                                                                                                                                                           |
| `HeroCard`                                                       | The deep-plum surface with the glow. At most one per screen                                                                                                                                                                                          |
| `TodayCard`, `TodayCardSkeleton`                                 | Today's shift, live clock and clock action. Shared by Beranda and Kehadiran                                                                                                                                                                          |
| `Card`                                                           | A white surface. `to` or `onClick` makes it pressable; `padded={false}` for full-bleed content                                                                                                                                                       |
| `ListGroup`, `ListRow`, `DetailRow`                              | iOS grouped lists. `ListRow`: `icon` + `tone` (or `leading`), `title`, `subtitle`, `meta` (a third line, e.g. `<LiveStatus>`), `value`, `trailing`, `to`/`onClick`, `destructive`                                                                    |
| `SectionTitle`                                                   | A section heading with an optional count and a "Lihat semua" link                                                                                                                                                                                    |
| `QuickActionGrid`, `QuickActionTile`                             | Shortcut tiles, 4 per row, with optional badge                                                                                                                                                                                                       |
| `IconTile`, `TILE_TONES`                                         | Tinted icon squares (sizes sm, md, lg, xl)                                                                                                                                                                                                           |
| `PillButton`, `pillButtonClass`, `IconButton`                    | Buttons. Variants: `primary` (magenta, one per screen), `secondary` (plum tint), `ghost`, `destructive`, `light` and `glass` (on dark). Sizes: `lg` 56px (default, footers), `md` 48px, `sm` 36px. `loading` shows a spinner and disables the button |
| `SegmentedPills`                                                 | 2–4 views of one screen (tabs). Never for navigation. Tightens, then scrolls sideways, when the labels don't fit                                                                                                                                     |
| `BottomSheet`, `SheetOption`                                     | Sheets with a grabber, drag-to-dismiss and a focus trap. `icon` gives the centred detail header; `footer` pins the action. A sheet that draws its own header passes `label` (its accessible name)                                                    |
| `RequestSheet`                                                   | The Ajukan (+) sheet, driven by `REQUEST_TYPES`                                                                                                                                                                                                      |
| `StatusPill`, `RequestStatusPill`, `LiveStatus`                  | Status chips. `RequestStatusPill status="pending"` gives "Menunggu" with a live dot. `LiveStatus` is the inline row version ("Menunggu Wawan Rahayu")                                                                                                |
| `EmptyState`                                                     | Icon art, a title, one sentence and the action that fills it                                                                                                                                                                                         |
| `Skeleton`, `SkeletonCard`, `SkeletonList`                       | Loading states (never a lone spinner)                                                                                                                                                                                                                |
| `AppToaster`, `appToast`                                         | Toasts: a dark pill at the top of the phone. **Use `appToast.success/error/info`**, not sonner's `toast` (that one goes to the dashboard)                                                                                                            |
| `Field`, `TextField`, `MoneyField`, `TextAreaField`, `TimeField` | Inputs: label above, error or hint below, 56px tall                                                                                                                                                                                                  |
| `SelectField`                                                    | Opens a sheet of options (with search past 8 options)                                                                                                                                                                                                |
| `DateField`                                                      | Opens a calendar sheet. Single date, or `range`; also `min`, `max`, `disabled(date)`                                                                                                                                                                 |
| `AttachField`                                                    | Camera, gallery or file, with thumbnails and count and size checks. Returns `Attachment[]` (name, size, type, blob URL)                                                                                                                              |
| `NumberStepper`, `Toggle`                                        | Steppers ("30 menit") and the iOS switch (plum when on)                                                                                                                                                                                              |
| `SuccessScreen`                                                  | The full-screen celebration after every submit, approve or settle                                                                                                                                                                                    |
| `PinDots`, `PinPad`                                              | The PIN UI (sign-in, payslip unlock). Keys scale with the screen height, so no local workarounds                                                                                                                                                     |
| `Avatar`, `AvatarStack`                                          | The employee's face (`facePhoto`), falling back to initials                                                                                                                                                                                          |
| `AppLink`                                                        | `<Link>` for string routes ("/app/cuti/lv-123")                                                                                                                                                                                                      |
| `useDocViewer`                                                   | Opens a document (payslip, contract, receipt, attachment) in the full-screen viewer: `useDocViewer()({ path, title })`. The provider is in the app layout                                                                                            |
| `useAppViewport`, `useStatusBar`                                 | Portal container (sheets and overlays must render inside the phone) and the status bar tone                                                                                                                                                          |
| `haptic`                                                         | A short vibration on Android                                                                                                                                                                                                                         |

Icons are **lucide**. Sizes: 20 in rows and buttons, 25 in tiles and the tab bar, 16 inside chips. Default stroke 2.

---

## 5. Patterns

**Forms.** Short forms (up to 4 inputs: a reject note, a line item, a delegate, an emergency contact) open in a `BottomSheet` with the action in `footer`. Request forms (Ajukan cuti, lembur, reimburse, kasbon, koreksi, resign) are their own route, so the Ajukan sheet can deep-link to them. Inside them every chooser is a sheet (`SelectField`, `DateField`, `AttachField`). Validate inline under the field when the person submits, not while they type. Show a live summary card above the footer ("3 hari kerja, sisa 3 hari setelah ini"). Disable the button only while sending (`loading`).

**Success.** Every successful submit or approval ends in `SuccessScreen`: title in the past tense ("Cuti diajukan", "Pengajuan disetujui"), one sentence on what happens next ("Wawan Rahayu akan meninjau…"), primary "Selesai" (back to the list or Beranda, `replace`), secondary "Lihat pengajuan". Small actions (mark as read, send a birthday wish, copy) get an `appToast` instead.

**Confirmations** are a `BottomSheet` with `icon` (rose tone for destructive actions), a title that names the object ("Batalkan cuti 21–22 Des?"), a `destructive` primary and a ghost "Batal". Never `window.confirm`.

**Lists.** Group by month or status with `ListGroup`. Each row has an icon tile, a title, one subtitle, and the status as `meta` (`LiveStatus`) or a `RequestStatusPill` in `trailing`. A row never has more than 3 lines. Use `describeRequest(item, t, f)` (`src/lib/app/describe.ts`) for localised titles of any Inbox item: dashboard titles are English. `CATEGORY_META` gives the icon and tone; `myRequestPath(item)` and `approvalPath(item)` give the routes.

**Detail.** The status timeline is a vertical list of steps: avatar, name, decision and time, with the note shown below in a sunken bubble. The waiting step has a live dot.

**Loading, empty and error.** Loading shows skeletons shaped like the content. Empty is an `EmptyState` with one sentence and the action ("Belum ada pengajuan cuti" plus "Ajukan cuti"). Errors are an inline card "Gagal memuat. Coba lagi." with a retry button. Mutation errors (the `ApiError` message) go to `appToast.error`.

**Money and privacy.** Amounts use `f.money()` ("Rp 7.298.885"). Pay is masked ("Rp ••••••") until tapped. Never show the AI face or background scores to employees.

**The app clock.** Use `appNow()` / `useAppNow()` from `src/lib/app/clock.ts` for "now" anywhere in the app. It matches `attendanceNow()`, so the status bar, the hero clock and the attendance data agree.

**Data.** Use `useApi(fetcher, deps)` and `useMutation(fn)` from `src/lib/use-api.ts` (a mutation refetches every mounted query, which keeps badges in sync). `useMe()` is the signed-in `Employee`. New reads and writes go in `src/lib/api/app-<area>.ts` through `mockRequest`, mutating the owning module's store so the dashboard sees the change in the same tab. `todayCardSync()` in `src/lib/api/app.ts` drives the Today card; the attendance agent owns its logic from here on.

---

## 6. Copy and i18n

All app copy goes through `t()`: `const { t, lang, setLang } = useT()`. Dictionaries live in `src/lib/app/dict/<area>.ts`:

```ts
import { defineDict } from "@/lib/app/i18n";
export default defineDict({
  id: { "leave.submit": "Ajukan cuti", "leave.daysLeft": "Sisa {n} hari" },
  en: { "leave.submit": "Request time off", "leave.daysLeft": "{n} days left" },
});
```

- Files are picked up automatically; `defineDict` makes TypeScript check that `en` has every key `id` has.
- Namespace keys by area (`attendance.*`, `leave.*`, `payslip.*`, `inbox.*`). Shared words are already in `common.ts`: `common.*`, `status.*`, `request.*`, `fields.*`, `shift.*` (shift names by code). A key must live in one file only: a duplicate silently overrides the other. Screen titles are in `screens.ts`: `screen.cuti.baru`. Policy names are in `policies.ts`: `policy.lp-annual`. Holidays use `holidayName()`.
- Use `{var}` placeholders, or a function value for plurals. Format with `useFmt()`: `time` "07:24", `dayMonth` "8 Des", `weekdayDate` "Selasa, 8 Desember", `range` "21–22 Des", `money`, `days` "3 hari", `duration` "2 j 30 m" (compact, in stats), `durationLong` "3 jam" / "1 jam 20 menit" (in sentences: "Terlambat 3 jam"), `relative` "2 jam lalu". Times always use a colon ("07:30"); `TimeField` is a picker sheet, not the native input, for that reason.
- Data the dashboard stores in English (policy names, holidays, reasons typed by admins) must be mapped through a dictionary, or shown as data, never as UI copy.

**Tone in Bahasa Indonesia:** friendly and plain, as in Gojek or Tokopedia. Use "Anda" (not "kamu") and short sentences. Use the active voice and say exactly what happens: "Ajukan cuti", "Kirim koreksi", "Setujui 3 pengajuan", "Cuti diajukan", "Gagal memuat. Coba lagi.". Use the spec's vocabulary (section 6.3 of `08-mobile-app.md`): clock in / clock out, cuti, lembur, kasbon, slip gaji, Menunggu persetujuan, Perlu persetujuan. Keep HR terms as they are: BPJS, PPh 21, THR, SP, 1721-A1.

**English:** the same structure in plain, sentence-case English: "Request time off", "Time off requested".

**Rules for both:** sentence case; no ALL CAPS, eyebrow labels or "A · B" joins; no "→" in buttons; no exclamation marks except birthday wishes. **No prototype words** (demo, mock, sample, coming soon, placeholder, lorem) anywhere in the UI.

---

## 7. Do and don't

**Do**

- One primary (magenta) action per screen, in the footer or the hero.
- Use a single column, big type, big numbers and generous space. Let the canvas breathe between cards.
- Use sheets for choices, confirmations and short forms; use a full-screen celebration on success.
- Make every tap go somewhere: a route, a sheet or a toast that names what happened.
- On Beranda, use the full-colour icons in `illustrated-icons.tsx` (quick tools on tinted circles, Ringkasan cards). Everywhere else keeps the Lucide line icons on `IconTile`. No badges on the quick tools.
- Give every list an empty state and skeletons; keep pull to refresh on overview screens.
- Show who a request is waiting on, by name, on the detail screen. In lists the status is just "Menunggu".
- Put a row's status or value on the right (`ListRow` does this), so rows are at most two lines. Use `metaBelow` only when the title would be cut.
- Test at 390×844 inside the frame **and** at 360×640 full screen.

**Don't**

- Use web-dashboard patterns: tables, data grids, breadcrumbs, hover-only affordances, dropdown menus, tooltips, pagination, or toolbars of small buttons.
- Use text under 13px (except tab labels and badges at 12), or more than 3 lines in a row.
- Put cards inside cards, give every element the same radius, or use grey flat shadows or borders on cards.
- Use colour for decoration: status colours only for status, magenta only for actions, gradients only on the hero. Exception: Beranda's payday card (plum, like OVO Cash) is the one gradient card on the white sheet.
- Add side-by-side columns (except bento pairs and stat strips) or horizontal scrolling for anything but carousels and chip rows.
- Use native `alert`, `confirm` or `<select>`, or the dashboard's shadcn `Dialog`, `Sheet` or `DropdownMenu`. Use the kit.
- Use sonner's `toast` directly, the `@/lib/utils` `cn`, or `new Date()` for "now" (use `appNow()`).
- Show raw ids, English dashboard strings or AI scores to employees.
- Explain the screen. No subtitles under titles that describe what the screen is for, no form hints that restate the label, no policy paragraphs (legal bases such as UU 13/2003 or PP 35/2021, pay formulas, accrual rules), no pep talk ("Catatan Anda bersih. Pertahankan."). If people need a rule, it belongs in the detail sheet or the Help screen.
- Show internal codes: no shift codes (FD, FDS); use the shift name, its hours or a colour dot.
- Decorate: no dots, orbits, dashed rings or tilted tiles around icons. Empty states are one tinted icon, one line, and an optional action.
- Make the time on Beranda huge or let anything outshine the attendance block: on the dark top, the clock is the largest thing and Clock in the only filled button.

---

## 8. Shell behaviour

- **Desktop (> 500px wide):** a centred phone (390×844 screen, titanium bezel, Dynamic Island, status bar with the app clock, home indicator) on a deep-plum backdrop, scaled to fit the window.
- **Phone (≤ 500px):** full screen with `env(safe-area-inset-*)` and no fake status bar.
- The CSS variables `--app-sat` and `--app-sab` are the top and bottom insets; the kit already uses them.
- **Gate:** no session sends you to `/app/masuk`; a session that is still locked goes to `/app/pin?next=…`; once unlocked, the auth routes redirect to `/app`.
- **Session:** `sbp.app.session` (localStorage) holds `{ employeeId, pin, biometric, signedInAt }`. The unlock flag is `sbp.app.unlocked` (sessionStorage), and the language is `sbp.app.lang`. It is separate from the dashboard's `sbp.session`.
- **Tab bar:** Beranda, Kehadiran (a dot while today's clock-in is flagged, `useAttendanceDot`), (+) Ajukan (opens `RequestSheet`), Inbox (unread notifications, `useInboxBadge`), Akun. The Inbox tab opens Kotak masuk.
- **Sign-in:** any active employee, by email or Employee ID, with any password of 6+ characters. **Long-press the logo**, or tap the small "Pilih akun" link, to open the account picker.
- **PIN:** created on the first sign-in (entered twice), followed by an opt-in sheet for Face ID or fingerprint. Unlock offers the simulated Face ID straight away when it is on. Five wrong PINs sign the person out.

## 9. Demo accounts

All of them are real employees from `src/mocks/data/employees.ts`. Password: anything of 6+ characters (the picker uses `sbp2026`). The first sign-in on a device creates the PIN.

| Person                         | Login                                   | Role                                                      | Why                                                                                                                                                                                                  |
| ------------------------------ | --------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dewi Nugroho** (`emp-161`)   | `BKA-0045` / dewinugroho48@gmail.com    | Production operator, Factory Cikupa, FD shift 07:30–15:30 | The factory worker story. Her requests go to line leader Wawan Rahayu, then site HR (Agus Setiawan). Has pending annual leave and overtime                                                           |
| **Doni Pratama** (`emp-076`)   | `SBP-0076` / donipratama90@gmail.com    | Picker packer, Distribution Center Kapuk                  | The warehouse story. Pending overtime and a medical reimbursement                                                                                                                                    |
| **Wulan Santoso** (`emp-007`)  | `SBP-0007` / wulan.santoso@sbpgroup.id  | AR and billing staff, Head Office Asemka, OFC 08:30–17:30 | The office story. Pending annual leave and a transport reimbursement                                                                                                                                 |
| **Hendra Saputra** (`emp-118`) | `BKA-0002` / hendra.saputra@sbpgroup.id | Production manager, Factory Cikupa, 19 direct reports     | The manager story. Nine team requests waiting on him (leave, overtime, an optical reimbursement, a forgotten clock-out, a shift change, a cash advance and a bank-account change), plus Tim hari ini |

Each persona has a face of their own that no colleague shares (`RESERVED` in `src/mocks/time/photos.ts`); faces are dealt so that nobody shares one with their manager or direct teammates.

The seeds start at `seedAppState()` in `src/mocks/app/seed.ts`, which also runs `seedRequestsState()` (`src/mocks/app/requests.ts`) and `seedInboxState()` (`src/mocks/app/seed-inbox.ts`). The root route calls it once on load (after the Inbox has trimmed its opening queue), so the dashboard and the app see the same records from the first screen; every later call is a no-op. Add a new area's opening state as a `seed-<area>.ts` called from `seedAppState()`.

### Presenter script

**Demo time.** The demo always runs on a working day in working hours, whatever the real day and time: today takes a normal weekday shift (also on weekends and public holidays), and outside 10:30–15:00 the clock starts at 10:30 when the page loads and ticks from there. To pick the start time, long-press the time in the phone frame's status bar: **07:22 Sebelum shift** (clock in on time), **10:30 Jam kerja**, **15:32 Jam pulang** (clock out on time), or **Otomatis**. On a real phone, add `?jam=07:22` to the URL (`?jam=auto` to go back). The choice lasts for the browser tab and applies to the dashboard too; picking one reloads the page and clears punches made so far.

1. **Sign in.** Open `/app` (laptop: the phone frame). Type `BKA-0045` and any password of 6+ characters, or long-press the logo and pick Dewi. Create a PIN (any 6 digits, twice), then skip or turn on Face ID.
2. **Clock-in by location (Talenta's Live Attendance).** Beranda shows "Belum clock in". Tap **Clock in**. The map opens on Dewi's site (Factory Cikupa, 250 m circle) and finds her about 1.4 seconds later, inside the area. Tap **Ambil selfie**, take it, add a note if you like, tap **Kirim clock in**. The result screen shows the time, any lateness, where it was taken and the note; Beranda, Kehadiran, and the dashboard's Time › Attendance and Live attendance (map and table) update in the same tab.
3. **Outside the area.** Open `/app/kehadiran/lokasi?luar=1` instead: the phone is placed about 2 km away, the card turns amber ("Di luar area kantor"), and the note becomes required before sending. The punch records, the result says "Sedang ditinjau HR", and Time › Live attendance › Needs review lists it with the map, the distance and the note; accept it there.
   Covering the front camera for a dark selfie still fails the face check the same way.
4. **Errors (spec T6).** Each opens an error sheet. Copy is in `err.<code>.*` (`src/lib/app/dict/attendance.ts`):

| Try                                        | Error                                            |
| ------------------------------------------ | ------------------------------------------------ |
| Outside the area with no note              | `noteRequired`: "Tulis catatan dulu"             |
| GPS off or denied                          | `noLocation`: "Lokasi tidak terdeteksi"          |
| Before 06:30 (Dewi's shift starts 07:30)   | E8 `tooEarly`: "Belum waktunya clock in"         |
| After the window, or a second clock-out    | E9 `tooLate`, E10 `outClosed`, E14 `alreadyDone` |
| Weekend or leave day                       | E11 `dayOff`, E12 `onLeave`                      |
| Camera blocked, or 2 minutes on the selfie | `camera`, `timeout` (a failing front camera falls back to the back one) |

Each site's pin and radius are set in Settings › Locations (dashboard). Map tiles load from CARTO (OpenStreetMap data); offline, the circle and pins still draw on a plain ground.

5. **Requests.** Tap (+), pick Cuti, choose dates, submit: the success screen names Wawan Rahayu as the next approver, and the request appears in the dashboard Inbox.
6. **Manager.** Sign out (Akun › Pengaturan), sign in as `BKA-0002` (Hendra). Beranda shows "Perlu persetujuan" with nine requests and Tim hari ini; approve one, or select several in Persetujuan and approve them together.
7. **Profile photo.** As any persona, Akun › Foto profil › choose a photo and send it. Approve it in the dashboard Inbox (Employee data); the new photo shows in the app for the rest of the session.

---

## 10. Quality checklist (run before you hand off)

1. Screenshots at 1440×900 (in the frame) and 390×844 (full screen), signed in through `/app/masuk`. A script to start from: `/private/tmp/claude-501/s/981074272388/scratchpad/shots/appshot.mjs <desk|phone> <loginId> <prefix> home /app/your/route`.
2. Compare against Beranda: spacing, radii, type scale and one primary action. Would this pass App Store review as a polished app?
3. Switch to English (`localStorage["sbp.app.lang"]="en"`): nothing should overflow or stay in Indonesian.
4. Check the empty, loading and error states, and that every tap leads somewhere.
5. `npx tsc --noEmit -p .` must be clean, `npm run lint` must report 0 errors, and run `npx prettier --write` on your files.

---

## 11. Notes for each feature agent

- **Attendance.** You own `todayCardSync()` (`src/lib/api/app.ts`) and the punch store [N1]. The featured accounts currently show a seeded clock-in from the deterministic data. For a live demo, make their today start "Belum clock in" until they punch in the app; that is your call. The Clock in button links to `/app/kehadiran/lokasi`. Reuse `TodayCard` on the Kehadiran tab.
- **Requests.** The Ajukan sheet routes come from `REQUEST_TYPES`; keep the paths in section 12. Use `describeRequest` for history rows. Every submit ends in `SuccessScreen`.
- **Money and profile.** Gate payslips with `PinDots` and `PinPad` against `session.pin` (use `useAppSession()`). The language toggle lives in Akun › Pengaturan (`setLang`). Sign-out calls `signOut()` and then goes to `/app/masuk`. Announcements are already seeded (`listAnnouncements`, `getAnnouncement`).
- **Inbox and manager.** `myApprovals(me)` (first waiting step is mine), `myRequests(me)`, `waitingOn(item)`, `approveInboxItem` and `rejectInboxItem` (`@/lib/api/inbox`). Repoint `useInboxBadge` to your notification feed. Beranda links to `/app/persetujuan`, `/app/tim?status=late` and `/app/kotak-masuk?tab=pengajuan`; support those search params.

---

## 12. Route map (74 screens)

IDs refer to `08-mobile-app.md` section 2.5. `$x` is a path parameter. Files are in `src/routes/`.

### Foundation (built)

| Route        | File              | Screen                                        |
| ------------ | ----------------- | --------------------------------------------- |
| `/app`       | `[app].index.tsx` | H1 Beranda                                    |
| `/app/menu`  | `app.menu.tsx`    | H2 All menus                                  |
| `/app/masuk` | `app.masuk.tsx`   | A2 Sign in (A8 forgot password is a sheet)    |
| `/app/pin`   | `app.pin.tsx`     | A4 Create PIN, A5 biometric opt-in, A7 Unlock |

### Attendance agent: `kehadiran/*`, `jadwal/*`

| Route                             | File                                 | Screen                           |
| --------------------------------- | ------------------------------------ | -------------------------------- |
| `/app/kehadiran`                  | `app.kehadiran.index.tsx`            | T1 Attendance tab (tab root)     |
| `/app/kehadiran/lokasi`           | `app.kehadiran.lokasi.tsx`           | T2 Location (map)                |
| `/app/kehadiran/selfie`           | `app.kehadiran.selfie.tsx`           | T3 Selfie camera                 |
| `/app/kehadiran/kirim`            | `app.kehadiran.kirim.tsx`            | T4 Confirm and submit            |
| `/app/kehadiran/hasil`            | `app.kehadiran.hasil.tsx`            | T5 Result (T6 errors are sheets) |
| `/app/kehadiran/riwayat`          | `app.kehadiran.riwayat.index.tsx`    | T7 Attendance log                |
| `/app/kehadiran/riwayat/$tanggal` | `app.kehadiran.riwayat.$tanggal.tsx` | T8 Day detail                    |
| `/app/kehadiran/koreksi`          | `app.kehadiran.koreksi.index.tsx`    | T10 My corrections               |
| `/app/kehadiran/koreksi/baru`     | `app.kehadiran.koreksi.baru.tsx`     | T9 Correction form               |
| `/app/kehadiran/koreksi/$id`      | `app.kehadiran.koreksi.$id.tsx`      | T10 Correction detail            |
| `/app/jadwal`                     | `app.jadwal.index.tsx`               | S1 My schedule (S2 is a sheet)   |
| `/app/jadwal/tukar`               | `app.jadwal.tukar.tsx`               | S3 Change-shift form             |
| `/app/jadwal/pengajuan`           | `app.jadwal.pengajuan.index.tsx`     | S4 My shift requests             |
| `/app/jadwal/pengajuan/$id`       | `app.jadwal.pengajuan.$id.tsx`       | S4 Shift request detail          |

### Requests agent: `ajukan`, `cuti/*`, `lembur/*`, `reimburse/*`, `kasbon/*`, `pinjaman/*`, `resign/*`

| Route                                | File                                    | Screen                             |
| ------------------------------------ | --------------------------------------- | ---------------------------------- |
| `/app/ajukan`                        | `app.ajukan.tsx`                        | All request types, full page       |
| `/app/cuti`                          | `app.cuti.index.tsx`                    | L1 Time off overview               |
| `/app/cuti/saldo`                    | `app.cuti.saldo.tsx`                    | L2 Balance detail                  |
| `/app/cuti/baru`                     | `app.cuti.baru.tsx`                     | L3 Request form (with block leave) |
| `/app/cuti/delegasi`                 | `app.cuti.delegasi.tsx`                 | L5 Delegated to me                 |
| `/app/cuti/$id`                      | `app.cuti.$id.tsx`                      | L4 Request detail                  |
| `/app/lembur`                        | `app.lembur.index.tsx`                  | O1 Overtime overview               |
| `/app/lembur/baru`                   | `app.lembur.baru.tsx`                   | O2 Request form                    |
| `/app/lembur/ditugaskan`             | `app.lembur.ditugaskan.index.tsx`       | O3 Assigned overtime               |
| `/app/lembur/ditugaskan/$planId`     | `app.lembur.ditugaskan.$planId.tsx`     | O4 Claim form                      |
| `/app/lembur/$id`                    | `app.lembur.$id.tsx`                    | O5 Request detail                  |
| `/app/reimburse`                     | `app.reimburse.index.tsx`               | R1 Overview                        |
| `/app/reimburse/baru`                | `app.reimburse.baru.tsx`                | R2 Request form (R3 item sheet)    |
| `/app/reimburse/$id`                 | `app.reimburse.$id.tsx`                 | R4 Detail                          |
| `/app/kasbon`                        | `app.kasbon.index.tsx`                  | C1 My cash advances                |
| `/app/kasbon/baru`                   | `app.kasbon.baru.tsx`                   | C2 Request form                    |
| `/app/kasbon/$id`                    | `app.kasbon.$id.index.tsx`              | C3 Detail                          |
| `/app/kasbon/$id/pertanggungjawaban` | `app.kasbon.$id.pertanggungjawaban.tsx` | C4 Settlement form                 |
| `/app/pinjaman`                      | `app.pinjaman.index.tsx`                | N1 My loans (view only)            |
| `/app/pinjaman/$id`                  | `app.pinjaman.$id.tsx`                  | N2 Loan detail and schedule        |
| `/app/resign`                        | `app.resign.index.tsx`                  | X1 Resignation form                |
| `/app/resign/status`                 | `app.resign.status.tsx`                 | X2 Resignation status              |
| `/app/resign/offboarding`            | `app.resign.offboarding.tsx`            | X3 Offboarding checklist           |

### Money and profile agent: `slip-gaji/*`, `akun/*`, `profil/*`, `dokumen`, `kalender`, `pengumuman/*`, `org/*`, `onboarding/*`

| Route                            | File                                  | Screen                                             |
| -------------------------------- | ------------------------------------- | -------------------------------------------------- |
| `/app/slip-gaji`                 | `app.slip-gaji.index.tsx`             | P1 Unlock and P2 Payslip list                      |
| `/app/slip-gaji/$runId`          | `app.slip-gaji.$runId.tsx`            | P3 Payslip detail                                  |
| `/app/slip-gaji/pajak`           | `app.slip-gaji.pajak.tsx`             | P4 Tax slips (1721-A1)                             |
| `/app/akun`                      | `app.akun.index.tsx`                  | U1 Account tab (tab root)                          |
| `/app/akun/pengaturan`           | `app.akun.pengaturan.tsx`             | U10 Settings (language, PIN, biometrics, sign-out) |
| `/app/akun/surat-peringatan`     | `app.akun.surat-peringatan.index.tsx` | U11 Reprimands                                     |
| `/app/akun/surat-peringatan/$id` | `app.akun.surat-peringatan.$id.tsx`   | U12 Reprimand detail                               |
| `/app/profil/pribadi`            | `app.profil.pribadi.tsx`              | U2 Personal info                                   |
| `/app/profil/pekerjaan`          | `app.profil.pekerjaan.tsx`            | U3 Employment info                                 |
| `/app/profil/keluarga`           | `app.profil.keluarga.tsx`             | U4 Family                                          |
| `/app/profil/kontak-darurat`     | `app.profil.kontak-darurat.tsx`       | U5 Emergency contacts                              |
| `/app/profil/pendidikan`         | `app.profil.pendidikan.tsx`           | U6 Education and experience                        |
| `/app/profil/gaji`               | `app.profil.gaji.tsx`                 | U7 Pay and tax info                                |
| `/app/profil/ubah-data`          | `app.profil.ubah-data.tsx`            | U8 Change-data form                                |
| `/app/profil/foto`               | `app.profil.foto.tsx`                 | U9 Profile and face photo                          |
| `/app/dokumen`                   | `app.dokumen.tsx`                     | U13 / K5 Documents                                 |
| `/app/kalender`                  | `app.kalender.tsx`                    | K1 Calendar                                        |
| `/app/pengumuman`                | `app.pengumuman.index.tsx`            | K2 Announcements                                   |
| `/app/pengumuman/$id`            | `app.pengumuman.$id.tsx`              | K2 Announcement detail                             |
| `/app/org`                       | `app.org.index.tsx`                   | K4 Org chart                                       |
| `/app/org/rekan-kerja`           | `app.org.rekan-kerja.tsx`             | K3 Directory                                       |
| `/app/org/$employeeId`           | `app.org.$employeeId.tsx`             | Colleague profile                                  |
| `/app/onboarding`                | `app.onboarding.index.tsx`            | J1 Onboarding home                                 |
| `/app/onboarding/$taskId`        | `app.onboarding.$taskId.tsx`          | J2 Task detail                                     |
| `/app/onboarding/formulir`       | `app.onboarding.formulir.tsx`         | J3 Onboarding form                                 |

### Inbox and manager agent: `kotak-masuk/*`, `persetujuan/*`, `tim/*`

| Route                  | File                        | Screen                                                                      |
| ---------------------- | --------------------------- | --------------------------------------------------------------------------- |
| `/app/kotak-masuk`     | `app.kotak-masuk.index.tsx` | I1 Inbox: Notifikasi, Pengajuan saya, Perlu persetujuan (`?tab=`; tab root) |
| `/app/kotak-masuk/$id` | `app.kotak-masuk.$id.tsx`   | I3 Notification or request detail (generic)                                 |
| `/app/persetujuan`     | `app.persetujuan.index.tsx` | Needs my approval (M2 bulk sheet inside)                                    |
| `/app/persetujuan/$id` | `app.persetujuan.$id.tsx`   | M1 Approval detail (`$id` is the encoded InboxItem id)                      |
| `/app/tim`             | `app.tim.index.tsx`         | M3 Team today (`?status=present\|late\|notIn\|leave`)                       |
| `/app/tim/$employeeId` | `app.tim.$employeeId.tsx`   | M4 Team member month                                                        |
| `/app/tim/kalender`    | `app.tim.kalender.tsx`      | M5 Team calendar                                                            |

Not built (later proposals, per the user's decisions): A1 intro slides, A3 OTP, A6 permission primers, N3 loan request, and phase-2 Q1–Q6 (referral, MPP, interview review).
