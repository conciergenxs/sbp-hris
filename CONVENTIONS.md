# SBP People: build conventions

SBP People is the HRIS admin dashboard for SBP Group: a holding company and 3 subsidiaries, with about 400 staff across 5 sites. The pitch is to replace Mekari Talenta with a custom system, so every feature mirrors what Talenta does. The app is frontend-only and runs on in-memory mock data, but **it must read as a finished, real product**.

## Scope

The pitch scope is SBP's 4 phases:

1. Core HR, Attendance and Payroll
2. AI Recruitment with the JobStreet API
3. 360 KPI Performance, **offered only** (not in the dashboard; the earlier build is in git history before the "Remove Performance" commit)
4. LMS, **offered only**

The sidebar has these modules: Home, Inbox, Employees, Time, Payroll, Finance (supports payroll), Recruitment and Settings. There is **no** Company module and **no** Insights module, so don't link to them.

## Non-negotiables

- **No prototype language anywhere in the UI.** That means no "demo", "mock", "sample", "placeholder", "coming soon", "prototype" or "lorem". Empty states and copy speak like production software.
- **The UI is in English.** Indonesian domain terms stay as they are: THR, BPJS Kesehatan, BPJS Ketenagakerjaan, PPh 21, PTKP, NPWP, NIK, UMK, SP (surat peringatan), PKWT/PKWTT, e-Bupot, 1721-A1.
- **Every control does something.** A button either mutates state (and persists for the session), navigates, opens a dialog or sheet, or downloads a generated file. Nothing is dead.
- **Copy is sentence case, in active voice, and names exactly what happens.** The "Approve" button produces the toast "Request approved". Don't write ALL-CAPS labels, eyebrow labels, or labels joined with " · ".
- **Brand is restrained.** Primary actions use magenta (`bg-primary`). Plum and amber are accents. The brand gradient appears only where the shell already uses it, so don't add gradients.

## Stack and commands

- The stack is TanStack Start (SPA mode), TanStack Router file routes, React 19, Tailwind 4, shadcn/Radix (`src/components/ui`), lucide icons, sonner toasts and recharts.
- The dev server is already running on http://localhost:8090 and regenerates `src/routeTree.gen.ts` automatically. Don't start another one, and don't run `npm run build`.
- Typecheck with `npx tsc --noEmit -p .` and keep it clean for your files.
- Screenshots are useful for checking your work:
  - Script: `node /private/tmp/claude-501/s/981074272388/scratchpad/shots/shot.mjs http://localhost:8090 @login /your/path=name`
  - It logs in as the Super Admin and writes `name.png` into the current directory. Run it from a scratch directory of your own and look at the PNGs.
  - It also prints page errors.
- Don't commit. The lead integrates and commits.

## Who owns which files

Each module owns only these paths, where `<m>` is the module name:

- `src/routes/_app.<m>.*.tsx`. Placeholder route files already exist for every page in the sidebar. Replace them, and add more routes under your prefix if needed.
- `src/components/<m>/**`
- `src/lib/api/<m>.ts` (you may split it into `src/lib/api/<m>-*.ts`)
- `src/mocks/<m>/**`, including `src/mocks/<m>/inbox.ts` for approvals

**Shared files are read-only for module agents:**

- `src/components/app/*`, `src/components/ui/*`, `src/lib/{session,use-api,format,nav,chart-colors,utils}.ts*`
- `src/mocks/{runtime,dates,rng,files,pdf,inbox}.ts`, `src/mocks/data/*`
- `src/routes/__root.tsx`, `src/routes/_app.tsx`, `src/styles.css`

If you need a change there, work around it inside your module (for example, compose your own component) and mention it in your final report. A new shadcn primitive is the exception: you may add a new file to `src/components/ui/`.

## Data

- **Organisation**, in `src/mocks/data/company.ts`: `entities` (4 PTs), `branches` (5 sites with geo, geofence radius and UMK), `departments` (with cost centres), `jobLevels` (9, with grade and salary band) and `jobPositions`.
- **People**, in `src/mocks/data/employees.ts`: `employees` (about 400, deterministic), `employeeById` and `activeEmployees()`.
  - `people.*` gives fixed key people such as the CEO, HC manager, payroll supervisor, recruiter, HR site supervisors and production manager.
  - Each employee has a `managerId` (reporting line), a `scheduleId` (`SCHEDULES`), a `basicSalary`, a `ptkp`, a bank account, BPJS numbers, a status (Permanent, Contract, Probation or Internship), and `contractEnd` / `probationEnd`. About 26 are leavers, with `active: false` and a `resignDate`.
- **Accounts**, in `src/mocks/data/users.ts`:
  - Rina Kartika is Super Admin.
  - Dewi Lestari is Payroll Admin.
  - Agus Setiawan is HR Admin for PT Bintang Kreasi Aksesori only.
  - Hendra Saputra is a Manager (team-scoped).
  - Nabila Putri (Recruiter) and Yuliani Rahayu are HR Admins.
- **Dates are always relative to today.** Use the helpers in `src/mocks/dates.ts` (`day(offset)`, `at(offset,h,m)`, `monthKey(offset)`…) so the data never goes stale.
- **Randomness must be deterministic.** Use `createRng(<your own fixed seed>)` from `src/mocks/rng.ts`.
- **Each module keeps its own mutable in-memory store** in `src/mocks/<m>/`. Expose it through `src/lib/api/<m>.ts`, where every function returns `mockRequest(() => ...)` from `src/mocks/runtime.ts`. It adds latency, returns a deep copy, and throws `fail(message)` for validation errors. Mutations change the store in place, so state persists until reload.
- **Generated documents** (payslips, letters, reports) go through `registerMockFile(path, () => ({ kind: "pdf", title, subtitle, sections }))` with `docPath(kind, id)` from `src/mocks/files.ts`. A plain `<a href={path}>` then opens the PDF. For CSV exports, `DataTable`'s `exportName` already handles it.

## React patterns

- `useApi(fetcher, deps)` and `useMutation(fn)` come from `src/lib/use-api.ts`. A mutation automatically refetches every mounted `useApi`, which keeps the Inbox badge and lists in sync.
- `useSession()` gives you `employee`, `role`, `can(module)` and `entityId`. `useScope()` gives you `visibleEmployee(e)` and `byEmployee(rows)`.
  - Lists must respect the company switcher in the top bar, and a Manager's team scope. Filter rows with `useScope()`.
- Use the shared building blocks in `src/components/app`:
  - `PageHeader`, `Panel`, `Metric`, `EmptyState`, `LoadingBlock`, `DetailList`, `Segmented`
  - `DataTable` (search, filters, sort, pagination, selection with bulk actions, CSV export)
  - `StatusBadge` (common status words are auto-coloured)
  - `EmployeeCell` and `PersonAvatar`
- Helpers:
  - Formatting, from `src/lib/format.ts`: `idr`, `idrShort`, `num`, `pct`, `fmtDate`, `fmtDateTime`, `fmtMonth`, `fmtTenure`, `fmtDuration`, `fmtRelative`.
  - Chart colours: `src/lib/chart-colors.ts`.
- Forms go in `Dialog` or `Sheet` with proper labels, validation messages and disabled or loading states on submit. Confirm destructive actions with `AlertDialog`.
- Layout:
  - Pages sit inside the shell's `main`, which is already padded, with a max width of 1440.
  - Tables go inside `<Panel flush>`.
  - Use `grid gap-4` for metric rows.
  - Pages must still work at 390px wide (tables scroll horizontally).

## Inbox (approvals)

Approvals live in your module. To show them in the shared Inbox:

- Create `src/mocks/<m>/inbox.ts`, which calls `registerInboxSource({ key, category, list, approve, reject })` from `src/mocks/inbox.ts`. It's loaded automatically.
- `list()` returns `InboxItem`s:
  - `id` is `${key}:${recordId}`.
  - It carries the employee, title, summary, details, multi-step `steps` and status.
  - `href` optionally points to your page.
- Use `applyStep()` for multi-layer chains. The approval line is usually the employee's manager, then HR (Rina Kartika, or the site's HR supervisor).
- Seed a realistic mix:
  - Some items pending (several waiting today, so the badge isn't empty).
  - Some approved or rejected in the past weeks, with notes.

## Research to follow

The research notes are in `/Users/iqbal/Documents/hercules/sbp-hris-research/`. Read your module's file and follow its MUST items, then its SHOULD items where time allows.

**SBP names in the research notes are outdated.** They were invented separately and are superseded by `src/mocks/data/company.ts`.
