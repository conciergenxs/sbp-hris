# SBP People

SBP People is the HR system for SBP Group. It is a web dashboard for HR, payroll and managers, and it covers the people work of every company in the group from one place.

| Area                | What it covers                                                                                                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core HR             | Employee directory and profiles, onboarding and offboarding, transfers and status changes, contracts and probation, reprimands (SP), the organization chart and manpower planning |
| Time and attendance | Daily attendance and live attendance with geofence and face check, shift schedules, overtime under PP 35/2021, time off and balances, and the holiday calendar                    |
| Payroll             | Monthly payroll runs with approval, lock and publish, payslips, BCA bulk transfer files, THR, PPh 21 (TER), BPJS, e-Bupot and 1721-A1, and payroll reports                        |
| Finance             | Reimbursement, cash advance and employee loans, settled through payroll                                                                                                           |
| AI recruitment      | Job openings published to JobStreet and the SBP career page, AI CV matching, assessments with video answers, interview scheduling, AI offer letters and the talent pool           |
| 360 KPI performance | Cascading goals and KPIs, 360 review cycles, calibration, the 9-box and succession                                                                                                |
| Inbox               | One place to approve requests from every module                                                                                                                                   |
| Settings            | Companies, organization, locations, approval rules, users and roles, security, the audit log and integrations                                                                     |

## Run

```bash
npm install
npm run dev        # http://localhost:8090
```

Sign in with one of these accounts. Any password of 6 or more characters works.

| Email                      | Role                                                     |
| -------------------------- | -------------------------------------------------------- |
| rina.kartika@sbpgroup.id   | Super Admin, Human Capital Manager                       |
| dewi.lestari@sbpgroup.id   | Payroll Admin                                            |
| agus.setiawan@sbpgroup.id  | HR Admin for PT Bintang Kreasi Aksesori (Factory Cikupa) |
| hendra.saputra@sbpgroup.id | Manager (Production, Cikupa), who sees only their team   |
| nabila.putri@sbpgroup.id   | HR Admin (Talent Acquisition)                            |

You can also switch accounts from the profile menu at the top right. The company switcher in the top bar filters every page to one company or to the whole group.

## Build

```bash
npm run build      # static site in dist/client
npm run preview
```

`dist/client` is a static site, so it can be deployed to any static host. `index.html` and `404.html` are both the app shell, which keeps deep links working.

## Data

The app runs entirely in the browser on an in-memory data set about SBP Group:

- 4 companies, 5 sites and about 400 employees
- Attendance, payroll history, recruitment and reviews

All dates are relative to today, so the data always looks current. Anything you change while using the app is kept until the page is reloaded; a reload resets to the starting data. Generated documents such as payslips, letters and reports open as PDFs.

**Placeholders to confirm with SBP:**

- The names of the 3 subsidiaries, in `src/mocks/data/company.ts`.
- The statutory rates (PTKP, TER, BPJS caps, UMK), in `src/mocks/payroll/statutory.ts`.

`CONVENTIONS.md` describes how the code is organised. `PROGRESS.md` tracks the build.
