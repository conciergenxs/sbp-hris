# SBP People: UI guidelines

The people who use this app are HR admins, payroll staff and managers. They run the same tasks every day under time pressure, so every screen should answer two questions at a glance: what needs my attention, and what do I do next. Calm, dense and predictable beats decorative.

These rules override earlier habits in the codebase. If a screen breaks one, fix the screen.

## 1. Page structure

- **Header.** The title goes left and **one** primary action goes right. Secondary actions go into an outline button or a `⋯` overflow menu, never as three or more equal buttons.
  - The description is optional. Keep it to one short line (at most about 90 characters) and drop it when the title already says it all.
- **Order.** The header comes first, then the view switch (tabs), then a filter row, then content. Nothing decorative sits between them.
- **One tab style everywhere.** A muted rounded track with the active tab raised in white (`Segmented`, `CardTabs`, or `TAB_LIST` + `tabItem` from `components/app/page.tsx`). A count in the active tab sits in a soft magenta circle with magenta text (`TabCount`); counts in other tabs stay plain muted. No underline tabs. A second level directly under tabs (e.g. Personal / Employment under General) uses `SubTabs`: no track, the active item on a soft grey chip. Never stack two tab tracks.
- **Employee profile.** A header across the top (photo, name, status, role, one line of key facts, Edit and Actions), then Needs attention, then one row of tabs. Each section stays its own card. Inside `InsetDividers`, lines in a card (under the header, between rows) stop 24px short of the card edges.
- **Metrics only when they drive an action.** Use at most 4. Hide a metric that would read 0 or "-" unless zero is the point, as in "0 pending".
  - Clicking a metric should filter the table below.
  - Prefer one slim summary strip over a row of big cards on list pages. Big metric cards belong on Home and on report or run-detail pages.
- **Alerts.** Use at most one alert per page: a single sentence with one action. Compliance warnings go in the list itself, as a filterable view, rather than as a banner if possible.
- **No nested cards.** A panel holds tables, lists or a grid divided by lines, not more bordered cards. Where items must be cards (for example per-company payroll), they sit directly on the page, not inside another panel.

## 2. Tables

- **One line per row.** Never stack two lines of text in a cell (name above email, position above department, request number above date). The fix is to:
  - give the secondary fact its own column, if people scan or sort by it, or
  - drop it, if it isn't needed to act on the row (it stays in the detail view), or
  - merge it inline in muted text on the same line only when it is very short (for example "BKA-0012").
- **Rows are 48px high.** Text is 15px. Muted text uses `text-muted-foreground`. Tables run 24px from the panel edge, matching the panel header.
- **Person column:** a 28px avatar and the full name, one line. Nothing under it.
- **About 7 columns at most.** Put the most identifying column first and the status near the end. Actions come last and are right-aligned.
- **Tables must fit at 1440px without scrolling.** Cap long text columns with the column's `maxWidth` (the rest is cut with an ellipsis and shown on hover), or hide a low-value column below `2xl`.
- **Every column is left-aligned**, headers and cells alike, numbers and money included (they stay tabular). Only an unlabelled action column at the end sits right. `DataTable` enforces this; hand-built tables must not add `text-right` or `text-center` to data columns. **Numbers and dates** use tabular digits. Dates use the short form ("20 Mar 2023"). Money uses the full rupiah format in tables (`idr`), and the short format (`idrShort`) only in metrics and charts.
- **Sorting** works on click. The sort icon shows only on the active column or on hover.
- **Row actions:**
  - At most one clear text button per row, for the obvious next step (e.g. "Review").
  - Everything else goes in a `⋯` menu.
  - Never use ambiguous icon-only actions such as thumbs.
  - Approve and reject happen in the detail sheet, or through bulk selection.
- **Clicking a row opens its detail.** The pointer cursor and hover background signal that.
- **Filters:** one row containing search plus up to 3 filters. Anything more goes behind a "Filters" button showing a count, and active filters appear as removable chips. The search placeholder must fit, e.g. "Search employees".

## 3. Status and colour

- **A badge marks a state worth noticing:** pending, late, rejected, overdue, ending soon. Normal or default states are plain text, or are omitted (Permanent, On time, Active, Paid on a past row).
- **Badges are small and borderless:** 13px text and a soft background. Show a dot only when the status is live, for example "Waiting approval".
- **Colour carries meaning, not decoration.** Magenta is for primary actions, the active nav and links. Status colours appear only on status. Plum and amber are brand accents for the shell and charts.
- **Numbers are never coloured** unless they are a status (overdue amount, a negative delta).

## 4. Typography and spacing

- Page titles are 26px and 700 weight. Section titles are 17px and 600. Body text is 15px. Meta text is 13–14px muted.
  - The scale lives in `src/styles.css` (`--text-xs` 13px, `--text-sm` 15px, `--text-base` 17px, `--text-2xl` 26px), so `text-sm` is body and `text-xs` is meta. The employee app has its own sizes and isn't affected.
- Use at most two text weights in any one component.
- Spacing follows a 4px grid:
  - 28px between page sections
  - 20px gaps in grids (metric rows, card grids, form grids)
  - 24px panel padding; metric cards 20px across and 16px down
- Panels have a 12px radius. Inputs and buttons have 8px. Badges are fully rounded.
- Buttons come in two sizes:
  - Default (36px) for page actions.
  - Small (32px) inside tables and panels.
  - Header actions are never larger than default.

## 5. Copy

- Use sentence case and active verbs. A button says exactly what happens ("Approve 3 requests", "Run payroll").
- Don't explain the UI in prose. If a screen needs a paragraph to be usable, the screen is wrong.
- Indonesian HR terms stay as they are: THR, BPJS, PPh 21, PKWT, SP, UMK.
- Empty states are one sentence, plus the action that fills them.

## 6. Interaction

- Every list has a detail view (sheet or page) that carries the full information and the actions.
- Destructive or irreversible actions ask for confirmation, and the confirmation names the object.
- After an action, show a toast naming what happened and update the list in place. Don't make people navigate away.
- Keyboard: Esc closes, Enter submits, and focus rings stay visible.
