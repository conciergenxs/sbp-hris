# SBP People: build progress

This file is the hand-off point for a new session. Read it first, then read `CONVENTIONS.md`. The research notes are in `../sbp-hris-research/`.

- **Run:** `npm run dev`, which serves on http://localhost:8090. Sign in as `rina.kartika@sbpgroup.id`; any password of 6 or more characters works.
- **Other accounts:**

  | Email                      | Role             |
  | -------------------------- | ---------------- |
  | dewi.lestari@sbpgroup.id   | Payroll Admin    |
  | agus.setiawan@sbpgroup.id  | HR Admin, Cikupa |
  | hendra.saputra@sbpgroup.id | Manager          |
  | nabila.putri@sbpgroup.id   | Recruiter        |

  You can also switch accounts from the profile menu.

## Done

- [x] Foundation:
  - Repo, brand (SBP logo and colours), design tokens, Plus Jakarta Sans.
  - Shell: sidebar, top bar with company switcher, ⌘K search, Create menu, inbox bell and profile menu with switch account.
  - Sign-in page.
  - Seed data for org and employees, accounts and roles.
  - Inbox registry, shared components (`DataTable`, `Panel`, `Metric`, `StatusBadge`, `EmployeeCell`…).
  - Placeholder routes for every sidebar page.

## Wave 1: modules, built in parallel

- [x] Employees (directory, profile, add wizard, org chart, transfers, onboarding, offboarding, MPP)
- [x] Time (attendance, live attendance, schedules, overtime, time off, calendar)
- [x] Payroll and Finance (runs, components, THR, Tax & BPJS, reports, reimbursement, cash advance, loans)
- [x] Recruitment (adapted from the nxsync hiring module, plus Talenta references and JobStreet)
- [x] ~~Performance~~ removed on 2026-12-07: phases 3 and 4 are offered only, not shown in the dashboard. The code is in git history, commit c25eb62 and earlier.
- [x] Settings (Company module dropped: out of scope)

## Wave 2: cross-module

- [x] Home dashboard widgets
- [x] Inbox page
- [x] Insights dropped (out of scope)
- [x] Cross-module tabs on the employee profile: attendance, time off, payslips, performance
- [x] Time and Payroll now use one source of truth for overtime, absence and leave (`src/mocks/time/overtime-source.ts`, `src/mocks/time/payroll-feed.ts`).
- [x] Smoke test (44 routes, 4 roles), README, production build. Typecheck is clean; lint has 0 errors.

## Recruitment rework (2026-12-07)

- [x] Recruitment now follows nxsync's flow and layout exactly, with JobStreet as the only channel. Spec: `../sbp-hris-research/07-recruitment-nxsync-flow.md`.
- [x] SBP Careers candidate pages: `/careers/apply|assessment|offer|onboarding/$token`. They open in the same tab, so they share the in-memory store.

## UI overhaul (2026-12-07)

- [x] `UI-GUIDELINES.md` is binding. Shared components were reworked, and every module had a design pass: single-line tables, one primary action, review sheets, clickable metric filters.
- [x] Recruitment Calendar and Reports removed. Performance (phase 3) removed; LMS (phase 4) never built. Both phases are offered only.
- [x] SBP Database is a sourcing platform next to JobStreet.

## Employee app (/app)

- [x] Foundation, committed 09fcfb4. The design language and route map are in `APP-GUIDELINES.md`. Route files are `src/routes/[app].*.tsx`; never create `app.tsx`.
- [x] Attendance: QR then selfie clock-in, history, corrections, schedule, change shift.
- [x] Requests: time off, overtime, reimbursement, cash advance with settlement, loan view, resignation.
- [x] Money and profile: payslip with PIN, 1721-A1, account, data change, documents, calendar, announcements, org chart, onboarding.
- [x] Inbox and manager: notifications, my requests, approvals, team. Sections committed 54b4c42.
- [x] Integration and QA: shared seeds, localised request titles, scroll restore, 360px fixes, 29 more faces (unique within teams and for the personas), approved profile photos, one document viewer. Crawled every route as each persona at 390, 360 and in the desktop frame, in both languages.

## Reminders for the user

- **Demo script.** The user postponed it on 2026-12-07 and asked to be reminded. Offer it again when the current UI work is done: a 10–15 minute click-through of phases 1 and 2.

## Open decisions

- None right now. (Reports went central; the opening inbox queue is trimmed to about 30.)

## Next ideas

- Demo script covering the dashboard and the app.
- 360 KPI (phase 3) and LMS (phase 4) are offer-only; build them only if SBP asks.
- Final copy and data review with real SBP names.

## Open questions for SBP

- Real names of the 3 subsidiaries. The current ones are placeholders in `src/mocks/data/company.ts`.
- Statutory numbers to verify before the pitch: PTKP, TER, BPJS caps, UMK 2026, the 2026 public holidays.
