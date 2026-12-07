/**
 * Recruitment seed: SBP's job openings, ~130 applicants with CVs, AI match
 * results, assessments, interviews and offers, plus the talent pool, the
 * JobStreet account and an activity log. Deterministic (fixed seed) and
 * relative to today.
 */
import { createRng } from "@/mocks/rng";
import { at, day, minutesAgo, weekday, parseYmd, addDays, ymd } from "@/mocks/dates";
import { branchById, entityById } from "@/mocks/data/company";
import { employees, people, type Employee } from "@/mocks/data/employees";
import { AREAS, FAMILIES, JOBSTREET_LOCATIONS, benefitsFor, commuteMinutes } from "./library";
import {
  assessmentOutcome,
  buildRequirements,
  draftOfferLetter,
  interviewSummary,
  scoreCandidate,
} from "./ai";
import type {
  Activity,
  InterviewRound,
  AdType,
  Candidate,
  CandidateSource,
  Channel,
  EducationLevel,
  Interview,
  Job,
  JobStatus,
  JobStreetAccount,
  JobStreetStatus,
  Offer,
  RoleFamily,
  Scorecard,
  Stage,
  TalentProfile,
  TimelineEntry,
  WorkHistory,
} from "./types";
import { ACTIVE_STAGES } from "./types";

const rng = createRng(6_062_026);
let tlSeq = 0;
const tl = (atIso: string, text: string, actor: string): TimelineEntry => ({
  id: `tl-${++tlSeq}`,
  at: atIso,
  text,
  actor,
});

const find = (pos: string, branch?: string): Employee =>
  employees.find((e) => e.positionId === pos && (!branch || e.branchId === branch) && e.active) ??
  employees.find((e) => e.positionId === pos)!;

export const KEY = {
  recruiter: people.recruiter(),
  hc: people.hcManager(),
  hrCikupa: people.hrCikupa(),
  hrCikarang: people.hrCikarang(),
};

/** HR interviewer for a site: the site HR supervisor, or the recruiter. */
export function hrFor(branchId: string): Employee {
  if (branchId === "br-cikupa") return KEY.hrCikupa;
  if (branchId === "br-cikarang") return KEY.hrCikarang;
  return KEY.recruiter;
}

// ── Names ─────────────────────────────────────────────────────────────────
const M_FIRST = [
  "Rizky",
  "Dimas",
  "Fajar",
  "Andika",
  "Bagus",
  "Yohanes",
  "Hendrik",
  "Ilham",
  "Arya",
  "Rangga",
  "Taufik",
  "Ridwan",
  "Galih",
  "Fahmi",
  "Bima",
  "Daniel",
  "Michael",
  "Samuel",
  "Rafi",
  "Eko",
  "Adit",
  "Yusuf",
  "Zulkifli",
  "Agung",
  "Septian",
  "Firman",
  "Irwan",
  "Dodi",
  "Rahmat",
  "Krisna",
  "Ferdi",
  "Alvin",
  "Hafiz",
  "Ucok",
  "Asep",
  "Dede",
];
const F_FIRST = [
  "Fitri",
  "Nur",
  "Ayu",
  "Siti",
  "Dewi",
  "Rahma",
  "Anisa",
  "Putri",
  "Wulan",
  "Indah",
  "Nabila",
  "Salsabila",
  "Tiara",
  "Aulia",
  "Rini",
  "Lestari",
  "Yuni",
  "Meliana",
  "Sarah",
  "Grace",
  "Cindy",
  "Natasya",
  "Devi",
  "Novita",
  "Eva",
  "Intan",
  "Riska",
  "Febri",
  "Diah",
  "Neng",
  "Ratih",
  "Kartini",
  "Zahra",
  "Dinda",
];
const LASTS = [
  "Rahmawati",
  "Hidayat",
  "Saputri",
  "Simanjuntak",
  "Sitompul",
  "Pardede",
  "Nainggolan",
  "Siregar",
  "Lubis",
  "Chaniago",
  "Piliang",
  "Tanjung",
  "Maulana",
  "Prasetyo",
  "Wicaksono",
  "Setiadi",
  "Gunadi",
  "Firdaus",
  "Kusnadi",
  "Ramadhani",
  "Aprilia",
  "Handayani",
  "Fitriani",
  "Oktaviani",
  "Permana",
  "Sopian",
  "Kurnia",
  "Hutagalung",
  "Effendi",
  "Syahrial",
  "Nurjanah",
  "Sugianto",
  "Wijaya",
  "Halim",
  "Santoso",
  "Tanoto",
  "Hartono",
  "Marbun",
  "Rangkuti",
  "Daulay",
  "Hasibuan",
  "Muharram",
  "Iskandar",
  "Anggraeni",
  "Puspita",
  "Sukmana",
  "Nugraha",
  "Yulianti",
];
const usedNames = new Set(employees.map((e) => e.fullName));

function makeName(femaleP: number): { name: string; gender: "Male" | "Female" } {
  for (let i = 0; i < 50; i++) {
    const gender = rng.chance(femaleP) ? "Female" : "Male";
    const first = rng.pick(gender === "Female" ? F_FIRST : M_FIRST);
    const last = rng.pick(LASTS);
    const twoPart = rng.chance(0.18)
      ? ` ${rng.pick(gender === "Female" ? ["Ayu", "Dwi", "Tri", "Nur", "Sri"] : ["Dwi", "Tri", "Adi", "Putra", "Eka"])}`
      : "";
    const name = `${first}${twoPart} ${last}`;
    if (!usedNames.has(name)) {
      usedNames.add(name);
      return { name, gender };
    }
  }
  const name = `${rng.pick(F_FIRST)} ${rng.pick(LASTS)} ${rng.pick(LASTS)}`;
  usedNames.add(name);
  return { name, gender: "Female" };
}

function emailFor(name: string): string {
  const parts = name
    .toLowerCase()
    .replace(/[^a-z ]/g, "")
    .split(" ");
  return `${parts[0]}.${parts[parts.length - 1]}${rng.int(1, 99)}@${rng.pick(["gmail.com", "gmail.com", "gmail.com", "yahoo.co.id"])}`;
}
const phone = () =>
  `+62 8${rng.pick(["12", "13", "21", "52", "57", "77", "78", "95", "96"])}-${rng.digits(4)}-${rng.digits(4)}`;

/** Lowercases a skill for use mid-sentence, leaving names like "Shopee Seller Center" or "5S" alone. */
export function lowerFirst(s: string): string {
  return /^[A-Z][a-z0-9 ,/&-]*$/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

// ── Jobs ──────────────────────────────────────────────────────────────────
interface Spec {
  code: string;
  title: string;
  positionId: string;
  family: RoleFamily;
  branchId: string;
  departmentId: string;
  headcount: number;
  salary: [number, number];
  employmentType: Job["employmentType"];
  workplace: Job["workplace"];
  status: JobStatus;
  openedDaysAgo: number;
  closedDaysAgo?: number;
  closingIn: number | null;
  channels: Channel[];
  adType: AdType;
  js: JobStreetStatus | null;
  jsExpiresIn?: number;
  n: number;
  hm: Employee;
  extraInterviewer?: Employee;
  filled: number;
  offers: number;
  offerStatus?: Offer["status"];
  requisitionId?: string;
  referralBonus?: number;
  ageMax?: number;
}

const SPECS: Spec[] = [
  {
    code: "JOB-2026-031",
    title: "Production Operator (Assembly)",
    positionId: "pos-assembly",
    family: "assembly",
    branchId: "br-cikupa",
    departmentId: "dep-prod",
    headcount: 10,
    salary: [5_550_000, 5_900_000],
    employmentType: "Contract (PKWT)",
    workplace: "On-site",
    status: "open",
    openedDaysAgo: 24,
    closingIn: 21,
    channels: ["jobstreet", "career-page", "referral"],
    adType: "StandOut",
    js: "live",
    n: 26,
    hm: people.prodManagerCikupa(),
    extraInterviewer: find("pos-prod-spv", "br-cikupa"),
    filled: 3,
    offers: 1,
    offerStatus: "sent",
    requisitionId: "REQ-2026-041",
    referralBonus: 500_000,
  },
  {
    code: "JOB-2026-033",
    title: "QC Inspector",
    positionId: "pos-qc",
    family: "qc",
    branchId: "br-cikupa",
    departmentId: "dep-qc",
    headcount: 3,
    salary: [5_650_000, 6_400_000],
    employmentType: "Contract (PKWT)",
    workplace: "On-site",
    status: "open",
    openedDaysAgo: 18,
    closingIn: 26,
    channels: ["jobstreet"],
    adType: "Classic",
    js: "live",
    n: 16,
    hm: find("pos-qc-spv", "br-cikupa"),
    filled: 0,
    offers: 1,
    offerStatus: "draft",
    requisitionId: "REQ-2026-044",
  },
  {
    code: "JOB-2026-029",
    title: "Picker Packer",
    positionId: "pos-picker",
    family: "warehouse",
    branchId: "br-kapuk",
    departmentId: "dep-wh",
    headcount: 6,
    salary: [5_750_000, 6_200_000],
    employmentType: "Contract (PKWT)",
    workplace: "On-site",
    status: "open",
    openedDaysAgo: 27,
    closingIn: 3,
    channels: ["jobstreet", "career-page"],
    adType: "Classic",
    js: "live",
    jsExpiresIn: 3,
    n: 19,
    hm: people.warehouseManager(),
    extraInterviewer: find("pos-wh-spv", "br-kapuk"),
    filled: 2,
    offers: 1,
    offerStatus: "signed",
  },
  {
    code: "JOB-2026-035",
    title: "Merchandiser",
    positionId: "pos-merch",
    family: "merchandiser",
    branchId: "br-asemka",
    departmentId: "dep-md",
    headcount: 1,
    salary: [7_500_000, 9_500_000],
    employmentType: "Permanent",
    workplace: "On-site",
    status: "open",
    openedDaysAgo: 15,
    closingIn: 30,
    channels: ["jobstreet", "referral"],
    adType: "StandOut",
    js: "live",
    n: 11,
    hm: find("pos-md-mgr"),
    filled: 0,
    offers: 1,
    offerStatus: "pending-approval",
    referralBonus: 1_500_000,
  },
  {
    code: "JOB-2026-036",
    title: "Marketplace Specialist",
    positionId: "pos-ecom-spec",
    family: "marketplace",
    branchId: "br-asemka",
    departmentId: "dep-ecom",
    headcount: 2,
    salary: [8_000_000, 11_000_000],
    employmentType: "Permanent",
    workplace: "Hybrid",
    status: "open",
    openedDaysAgo: 12,
    closingIn: 33,
    channels: ["jobstreet", "career-page"],
    adType: "Premium",
    js: "live",
    n: 15,
    hm: find("pos-ecom-mgr"),
    filled: 0,
    offers: 1,
    offerStatus: "pending-approval",
  },
  {
    code: "JOB-2026-034",
    title: "AR & Billing Staff",
    positionId: "pos-ar",
    family: "finance",
    branchId: "br-asemka",
    departmentId: "dep-fin",
    headcount: 1,
    salary: [6_800_000, 8_500_000],
    employmentType: "Permanent",
    workplace: "On-site",
    status: "open",
    openedDaysAgo: 9,
    closingIn: 35,
    channels: ["jobstreet"],
    adType: "Classic",
    js: "live",
    n: 10,
    hm: people.financeManager(),
    filled: 0,
    offers: 0,
  },
  {
    code: "JOB-2026-037",
    title: "Sewing Operator",
    positionId: "pos-sewing",
    family: "sewing",
    branchId: "br-cikarang",
    departmentId: "dep-prod",
    headcount: 8,
    salary: [6_000_000, 6_400_000],
    employmentType: "Contract (PKWT)",
    workplace: "On-site",
    status: "open",
    openedDaysAgo: 6,
    closingIn: 38,
    channels: ["jobstreet", "career-page", "referral"],
    adType: "Classic",
    js: "live",
    n: 13,
    hm: find("pos-prod-mgr", "br-cikarang"),
    filled: 0,
    offers: 0,
    requisitionId: "REQ-2026-047",
    referralBonus: 500_000,
  },
  {
    code: "JOB-2026-038",
    title: "Inventory Admin",
    positionId: "pos-wh-admin",
    family: "inventory",
    branchId: "br-kapuk",
    departmentId: "dep-wh",
    headcount: 1,
    salary: [6_000_000, 7_000_000],
    employmentType: "Contract (PKWT)",
    workplace: "On-site",
    status: "draft",
    openedDaysAgo: 0,
    closingIn: null,
    channels: ["jobstreet"],
    adType: "Classic",
    js: null,
    n: 0,
    hm: people.warehouseManager(),
    filled: 0,
    offers: 0,
  },
  {
    code: "JOB-2026-032",
    title: "Maintenance Technician",
    positionId: "pos-mnt",
    family: "maintenance",
    branchId: "br-cikupa",
    departmentId: "dep-mnt",
    headcount: 1,
    salary: [6_500_000, 7_800_000],
    employmentType: "Permanent",
    workplace: "On-site",
    status: "on-hold",
    openedDaysAgo: 20,
    closingIn: 10,
    channels: ["jobstreet"],
    adType: "Classic",
    js: "removed",
    n: 5,
    hm: people.plantGm(),
    filled: 0,
    offers: 0,
  },
  {
    code: "JOB-2026-022",
    title: "Graphic Designer (Packaging)",
    positionId: "pos-graphic",
    family: "design",
    branchId: "br-asemka",
    departmentId: "dep-mkt",
    headcount: 1,
    salary: [7_000_000, 10_000_000],
    employmentType: "Permanent",
    workplace: "Hybrid",
    status: "closed",
    openedDaysAgo: 64,
    closedDaysAgo: 22,
    closingIn: null,
    channels: ["jobstreet"],
    adType: "Classic",
    js: "expired",
    n: 9,
    hm: find("pos-mkt-mgr"),
    filled: 1,
    offers: 0,
  },
  {
    code: "JOB-2026-019",
    title: "Plating Operator",
    positionId: "pos-plating",
    family: "assembly",
    branchId: "br-cikupa",
    departmentId: "dep-prod",
    headcount: 4,
    salary: [5_550_000, 5_850_000],
    employmentType: "Contract (PKWT)",
    workplace: "On-site",
    status: "closed",
    openedDaysAgo: 58,
    closedDaysAgo: 30,
    closingIn: null,
    channels: ["jobstreet", "career-page", "referral"],
    adType: "Classic",
    js: "expired",
    n: 11,
    hm: people.prodManagerCikupa(),
    filled: 4,
    offers: 0,
    referralBonus: 500_000,
  },
];

function makeJob(s: Spec, idx: number): Job {
  const fam = FAMILIES[s.family];
  const branch = branchById(s.branchId)!;
  const ent = entityById(branch.entityId)!;
  const recruiter = s.branchId === "br-cikarang" ? KEY.hrCikarang : KEY.recruiter;
  const skills = fam.skills.slice(0, 4);
  const base = {
    education: fam.education,
    minExperience: fam.minExperience,
    skills,
    family: s.family,
    template: fam.template,
  };
  const live = s.js && s.js !== "submitting";
  const posted = s.openedDaysAgo;
  const expires = s.jsExpiresIn ?? 30 - posted;
  return {
    id: `job-${String(idx + 1).padStart(2, "0")}`,
    code: s.code,
    title: s.title,
    positionId: s.positionId,
    family: s.family,
    entityId: ent.id,
    branchId: s.branchId,
    departmentId: s.departmentId,
    employmentType: s.employmentType,
    contractMonths: s.employmentType === "Contract (PKWT)" ? 12 : null,
    workplace: s.workplace,
    headcount: s.headcount,
    salaryMin: s.salary[0],
    salaryMax: s.salary[1],
    education: fam.education,
    minExperience: fam.minExperience,
    ageMin: 18,
    ageMax: fam.template === "production" ? 35 : 32,
    skills,
    summary: fam.summary(s.title, branch.name, ent.legalName),
    responsibilities: [...fam.responsibilities],
    requirementsText: [...fam.requirements],
    benefits: benefitsFor(fam.template),
    sellingPoints: [...fam.sellingPoints],
    requirements: buildRequirements(base),
    status: s.status,
    createdAt: at(-posted - 2, 10, 15),
    openedAt: s.status === "draft" ? null : at(-posted, 9, 0),
    closedAt: s.closedDaysAgo ? at(-s.closedDaysAgo, 16, 0) : null,
    closingDate:
      s.closingIn === null ? (s.closedDaysAgo ? day(-s.closedDaysAgo) : null) : day(s.closingIn),
    createdById: recruiter.id,
    recruiterId: recruiter.id,
    hiringManagerId: s.hm.id,
    interviewerIds: [
      hrFor(s.branchId).id,
      s.hm.id,
      ...(s.extraInterviewer ? [s.extraInterviewer.id] : []),
    ],
    template: fam.template,
    assessment: { ...fam.assessment, questions: [...fam.assessment.questions] },
    screeningQuestions: fam.screening.map((q, i) => ({ ...q, id: `sq-${idx}-${i}` })),
    rules: { autoAdvance: 75, autoReject: 50, notify: true },
    channels: s.channels,
    jobstreet: s.js
      ? {
          status: s.js,
          adType: s.adType,
          jobStreetId: live ? `${rng.int(780, 799)}${rng.digits(5)}` : null,
          workType: s.employmentType === "Permanent" ? "Full time" : fam.jobstreet.workType,
          category: fam.jobstreet.category,
          subcategory: fam.jobstreet.subcategory,
          location: JOBSTREET_LOCATIONS[s.branchId] ?? "Jakarta Raya",
          showSalary: fam.template === "production",
          postedAt: at(-posted, 9, 40),
          expiresAt: at(s.closedDaysAgo ? -(s.closedDaysAgo - 1) : expires, 23, 59),
          views: 0,
          applyStarts: 0,
          daily: [],
        }
      : null,
    referralBonus: s.referralBonus ?? null,
    requisitionId: s.requisitionId ?? null,
    aiDraft: s.status === "draft",
  };
}

export const jobs: Job[] = SPECS.map(makeJob);

// ── Candidates ────────────────────────────────────────────────────────────
const UNRELATED: [string, string][] = [
  ["Cashier", "Toko Swalayan Sinar Jaya"],
  ["Waiter", "Rumah Makan Padang Sederhana Rasa"],
  ["Sales Promotion Girl", "PT Promosi Kreatif Mandiri"],
  ["Online Driver", "Freelance"],
  ["Admin Toko", "Toko Bangunan Maju Jaya"],
  ["Barista", "Kopi Senja Coffee"],
  ["Security Guard", "PT Jaga Aman Sentosa"],
];

const FEMALE_P: Record<RoleFamily, number> = {
  assembly: 0.75,
  sewing: 0.85,
  qc: 0.7,
  warehouse: 0.15,
  inventory: 0.5,
  merchandiser: 0.7,
  marketplace: 0.6,
  finance: 0.65,
  design: 0.5,
  maintenance: 0.05,
};

function nearbyArea(branchId: string, spread: "near" | "mid" | "far") {
  const b = branchById(branchId)!;
  const sorted = [...AREAS].sort((x, y) => commuteMinutes(x, b) - commuteMinutes(y, b));
  const slice =
    spread === "near"
      ? sorted.slice(0, 4)
      : spread === "mid"
        ? sorted.slice(3, 10)
        : sorted.slice(10, 22);
  const a = rng.pick(slice);
  return { area: a.name, city: a.city, commuteMin: commuteMinutes(a, b) };
}

function sourceFor(job: Job): CandidateSource {
  const options: [CandidateSource, number][] = [["jobstreet", 62]];
  if (job.channels.includes("career-page")) options.push(["career-page", 16]);
  if (job.channels.includes("referral")) options.push(["referral", 20]);
  if (job.template === "production") options.push(["walk-in", 6]);
  options.push(["talent-pool", 4]);
  return rng.weighted(options);
}

const AVAIL = ["Immediately", "Immediately", "2 weeks notice", "1 month notice"];

/** A fresh applicant for a job, tier 0 (weak) to 2 (strong). */
export function makeApplicant(
  job: Job,
  id: string,
  tier: 0 | 1 | 2,
  appliedAt: string,
  source?: CandidateSource,
): Candidate {
  const fam = FAMILIES[job.family];
  const { name, gender } = makeName(FEMALE_P[job.family]);
  const prod = job.template === "production";
  const age = prod ? rng.int(19, tier === 2 ? 33 : 30) : rng.int(22, 34);
  const birth = new Date(new Date().getFullYear() - age, rng.int(0, 11), rng.int(1, 28));
  const loc = nearbyArea(
    job.branchId,
    tier === 2
      ? rng.pick(["near", "near", "mid"] as const)
      : tier === 1
        ? rng.pick(["near", "mid", "mid"] as const)
        : rng.pick(["mid", "far", "far"] as const),
  );
  const years =
    tier === 2
      ? job.minExperience + rng.int(1, 4)
      : tier === 1
        ? Math.max(0, job.minExperience + rng.int(-1, 2))
        : rng.int(0, Math.max(0, job.minExperience));
  const eduLevel: EducationLevel = prod
    ? tier === 0
      ? "SMA/SMK"
      : rng.weighted([
          ["SMA/SMK", 85],
          ["D3", 15],
        ] as const)
    : job.education === "D3"
      ? rng.weighted([
          ["D3", 55],
          ["S1", 45],
        ] as const)
      : tier === 0
        ? rng.weighted([
            ["D3", 60],
            ["S1", 40],
          ] as const)
        : rng.weighted([
            ["S1", 90],
            ["S2", 4],
            ["D3", 6],
          ] as const);
  const gradYear =
    birth.getFullYear() +
    (eduLevel === "SMA/SMK" ? 18 : eduLevel === "D3" ? 21 : eduLevel === "S1" ? 22 : 25);
  const skillCount = tier === 2 ? rng.int(3, 5) : tier === 1 ? rng.int(2, 3) : rng.int(0, 1);
  const pool = rng.shuffle(fam.skills);
  const core = job.skills.length ? job.skills : fam.skills.slice(0, 4);
  const skills =
    tier === 2
      ? Array.from(
          new Set([...rng.shuffle(core).slice(0, Math.min(4, skillCount)), ...pool]),
        ).slice(0, skillCount)
      : pool.slice(0, skillCount);

  const history: WorkHistory[] = [];
  let remaining = years;
  let endOffset = rng.int(0, 2) * 30;
  const relevant = tier > 0 || rng.chance(0.4);
  while (remaining > 0 && history.length < 3) {
    const span = Math.min(remaining, rng.int(1, 3));
    const [role, company] =
      relevant && (history.length === 0 || rng.chance(0.7))
        ? [rng.pick(fam.priorRoles), rng.pick(fam.priorCompanies)]
        : rng.pick(UNRELATED);
    const end = endOffset === 0 && history.length === 0 && rng.chance(0.5) ? null : day(-endOffset);
    const start = day(-(endOffset + span * 365));
    const used = skills.slice(history.length, history.length + 2);
    history.push({
      company,
      role,
      start,
      end,
      summary: used.length
        ? `Day to day: ${used.map(lowerFirst).join(" and ")}.`
        : "General duties in a small team.",
    });
    remaining -= span;
    endOffset += span * 365 + rng.int(0, 3) * 30;
  }

  const mid = (job.salaryMin + job.salaryMax) / 2;
  const expected =
    tier === 2
      ? rng.step(job.salaryMin, job.salaryMax * (rng.chance(0.25) ? 1.08 : 0.98), 50_000)
      : tier === 1
        ? rng.step(job.salaryMin, job.salaryMax * 1.05, 50_000)
        : rng.step(mid, job.salaryMax * 1.3, 50_000);
  const src = source ?? sourceFor(job);
  const referrer =
    src === "referral"
      ? rng.pick(
          employees.filter(
            (e) => e.entityId === job.entityId && e.active && e.id !== job.hiringManagerId,
          ),
        )
      : null;

  const c: Candidate = {
    id,
    jobId: job.id,
    name,
    email: emailFor(name),
    phone: phone(),
    gender,
    birthDate: ymd(birth),
    area: loc.area,
    city: loc.city,
    commuteMin: loc.commuteMin,
    education: {
      level: eduLevel,
      institution: rng.pick(fam.institutions),
      major: rng.pick(fam.majors),
      year: gradYear,
    },
    history,
    yearsExperience: years,
    skills,
    currentSalary:
      history.length && history[0]!.end === null
        ? Math.round((expected * rng.int(82, 95)) / 100 / 50_000) * 50_000
        : null,
    expectedSalary: expected,
    availability:
      history[0]?.end === null ? rng.pick(["2 weeks notice", "1 month notice"]) : rng.pick(AVAIL),
    source: src,
    referredById: referrer?.id ?? null,
    appliedAt,
    stage: "sourced",
    furthestStage: "sourced",
    stageChangedAt: appliedAt,
    opened: true,
    ai: {
      status: "done",
      score: 0,
      summary: "",
      strengths: [],
      gaps: [],
      factors: [],
      checks: [],
      analyzedAt: null,
    },
    screeningAnswers: [],
    assessment: null,
    offer: null,
    rejection: null,
    withdrawnReason: null,
    hired: null,
    notes: [],
    timeline: [],
    tags: [],
    hue: rng.int(0, 359),
  };
  c.ai = scoreCandidate(job, c);
  c.ai.analyzedAt = new Date(new Date(appliedAt).getTime() + 4 * 60_000).toISOString();
  c.screeningAnswers = job.screeningQuestions.map((q) => {
    let answer: string;
    if (q.type === "yes-no") {
      const bad = q.knockout ?? (rng.chance(0.5) ? "No" : "Yes");
      answer =
        tier === 0 && q.knockout && rng.chance(0.35)
          ? bad
          : q.knockout
            ? q.knockout === "Yes"
              ? "No"
              : "Yes"
            : rng.chance(0.7)
              ? "Yes"
              : "No";
    } else if (q.type === "number")
      answer = q.question.includes("GMV")
        ? String(rng.step(150_000_000, 1_500_000_000, 50_000_000))
        : String(Math.max(0, years + (q.question.includes("1–5") ? 1 : 0)));
    else if (q.type === "choice") answer = rng.pick(q.options ?? ["-"]);
    else
      answer = q.question.includes("Portfolio")
        ? `behance.net/${name.split(" ")[0]!.toLowerCase()}design`
        : rng.pick(["Accurate", "Jurnal", "Excel only", "SAP Business One"]);
    return { question: q.question, answer, flagged: !!q.knockout && answer === q.knockout };
  });
  if (c.ai.score >= 88) c.tags.push("Top match");
  if (src === "referral") c.tags.push("Referral");
  if (src === "talent-pool") c.tags.push("Previous applicant");
  const via = SOURCE_VIA[src];
  c.timeline.push(tl(appliedAt, `Applied ${via}`, "candidate"));
  c.timeline.push(tl(c.ai.analyzedAt!, `AI match score ${c.ai.score}. ${c.ai.summary}`, "ai"));
  return c;
}

export const SOURCE_VIA: Record<CandidateSource, string> = {
  jobstreet: "via JobStreet (SEEK Optimised Apply)",
  "career-page": "via the SBP career page",
  referral: "through an employee referral",
  "talent-pool": "from the talent pool",
  "walk-in": "at a walk-in interview day",
  import: "through a CSV import",
};

export const candidates: Candidate[] = [];
export const interviews: Interview[] = [];
let candSeq = 0;
let ivSeq = 0;
let offerSeq = 0;
export const nextCandidateId = () => `cand-${String(++candSeq).padStart(3, "0")}`;
export const nextInterviewId = () => `iv-${String(++ivSeq).padStart(3, "0")}`;
export const nextOfferId = () => `off-${String(++offerSeq).padStart(3, "0")}`;

const MEET = () =>
  `https://meet.google.com/${rng.pick(["sbp", "hrd", "rec"])}-${rng.digits(4)}-${String.fromCharCode(97 + rng.int(0, 25))}${String.fromCharCode(97 + rng.int(0, 25))}${String.fromCharCode(97 + rng.int(0, 25))}`;

export function interviewLocation(job: Job, mode: "onsite" | "online"): string {
  const b = branchById(job.branchId)!;
  if (mode === "online") return "Google Meet";
  return b.kind === "office" ? `${b.name}, meeting room 2` : `${b.name}, HR office`;
}

function scorecard(job: Job, interviewerId: string, strength: number, atIso: string): Scorecard {
  const crits = FAMILIES[job.family].interviewCriteria;
  const ratings = crits.map((criterion) => ({
    criterion,
    score: Math.max(2, Math.min(5, strength + rng.int(-1, 1))),
  }));
  const mean = ratings.reduce((s, r) => s + r.score, 0) / ratings.length;
  return {
    interviewerId,
    ratings,
    recommendation:
      mean >= 4.4 ? "Strong hire" : mean >= 3.6 ? "Hire" : mean >= 3 ? "Hold" : "No hire",
    notes:
      mean >= 4
        ? "Clear, confident answers with real examples. Comfortable with the schedule and the site."
        : mean >= 3.4
          ? "Solid basics. Needs coaching on speed but attitude is good."
          : "Answers were vague; not convinced on commitment to shift work.",
    at: atIso,
  };
}

function addInterview(
  job: Job,
  c: Candidate,
  round: InterviewRound,
  status: Interview["status"],
  startsAt: string | null,
  strength: number,
): Interview {
  const mode: "onsite" | "online" =
    job.template === "office" && (round === "hr" || rng.chance(0.4)) ? "online" : "onsite";
  const hr = hrFor(job.branchId);
  const interviewerIds =
    round === "hr" ? [hr.id] : [job.hiringManagerId, ...job.interviewerIds.slice(2, 3)];
  const invited = startsAt
    ? new Date(new Date(startsAt).getTime() - 3 * 86_400_000).toISOString()
    : at(-1, 11, 0);
  const iv: Interview = {
    id: nextInterviewId(),
    candidateId: c.id,
    jobId: job.id,
    round,
    status,
    mode,
    location: interviewLocation(job, mode),
    meetLink: mode === "online" ? MEET() : null,
    startsAt,
    durationMin: round === "hr" ? 45 : 60,
    interviewerIds,
    proposedSlots: [],
    invitedAt: invited,
    bookedAt: startsAt ? new Date(new Date(invited).getTime() + 3 * 3_600_000).toISOString() : null,
    note:
      mode === "onsite"
        ? "Bring your KTP, latest CV and a pen. Report to security on arrival."
        : "Join 5 minutes early from a quiet place with a stable connection.",
    scorecards: [],
    aiSummary: null,
  };
  if (status === "awaiting-booking") {
    iv.proposedSlots = [weekday(1), weekday(2), weekday(2)].map((d, i) => {
      const dt = parseYmd(d);
      dt.setHours([10, 14, 9][i]!, i === 2 ? 30 : 0, 0, 0);
      return dt.toISOString();
    });
  }
  if (status === "completed" && startsAt) {
    const cardAt = new Date(new Date(startsAt).getTime() + 2 * 3_600_000).toISOString();
    iv.scorecards = interviewerIds.map((id) => scorecard(job, id, strength, cardAt));
    iv.aiSummary = interviewSummary(iv, c);
  }
  interviews.push(iv);
  const who = interviewerIds
    .map((id) => employees.find((e) => e.id === id)?.fullName)
    .filter(Boolean)
    .join(", ");
  const label = round === "hr" ? "HR" : "User";
  c.timeline.push(
    tl(
      invited,
      `${label} interview invitation sent (${mode === "online" ? "online" : "on-site"}) with ${who}`,
      job.recruiterId,
    ),
  );
  if (startsAt)
    c.timeline.push(
      tl(
        iv.bookedAt!,
        `Booked ${round === "hr" ? "HR" : "user"} interview for ${new Date(startsAt).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`,
        "candidate",
      ),
    );
  if (status === "completed")
    c.timeline.push(
      tl(
        iv.scorecards[0]!.at,
        `${label} interview completed: ${iv.scorecards.map((s) => s.recommendation).join(", ")}`,
        interviewerIds[0]!,
      ),
    );
  return iv;
}

function dt(offsetDays: number, h: number, m = 0) {
  return at(offsetDays, h, m);
}

/** A weekday timestamp `offset` working days ahead (0 = today if weekday). */
function wdAt(offset: number, h: number, m = 0): string {
  let d = parseYmd(day(0));
  while (d.getDay() === 0 || d.getDay() === 6) d = addDays(d, 1);
  let k = offset;
  while (k > 0) {
    d = addDays(d, 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) k -= 1;
  }
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}
function wdPast(offset: number, h: number, m = 0): string {
  let d = addDays(parseYmd(day(0)), -offset);
  while (d.getDay() === 0 || d.getDay() === 6) d = addDays(d, -1);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

function makeOffer(job: Job, c: Candidate, status: Offer["status"], createdDaysAgo: number): Offer {
  const base = Math.min(
    job.salaryMax,
    Math.max(job.salaryMin, Math.round(c.expectedSalary / 50_000) * 50_000),
  );
  const allowances =
    job.template === "production"
      ? [
          { label: "Meal allowance", amount: 330_000 },
          { label: "Transport allowance", amount: 250_000 },
        ]
      : [{ label: "Meal and transport allowance", amount: 750_000 }];
  const o: Offer = {
    id: nextOfferId(),
    status,
    baseSalary: base,
    allowances,
    employmentType: job.employmentType,
    contractMonths: job.contractMonths,
    probationMonths: job.employmentType === "Permanent" ? 3 : 0,
    startDate: weekday(14),
    expiresAt: day(5 - Math.min(4, createdDaysAgo)),
    letter: "",
    steps: [
      { approverId: job.hiringManagerId, status: "waiting" },
      { approverId: KEY.hc.id, status: "waiting" },
    ],
    submittedAt: null,
    sentAt: null,
    viewedAt: null,
    signedAt: null,
    declinedReason: null,
    createdAt: dt(-createdDaysAgo, 10, 20),
  };
  o.letter = draftOfferLetter(job, c, o);
  const submitted = dt(-createdDaysAgo, 11, 5);
  if (status !== "draft") o.submittedAt = submitted;
  const approve = (i: number, hoursAfter: number, note?: string) => {
    o.steps[i] = {
      ...o.steps[i]!,
      status: "approved",
      actedAt: new Date(new Date(submitted).getTime() + hoursAfter * 3_600_000).toISOString(),
      note,
    };
  };
  if (status === "pending-approval" && createdDaysAgo >= 1)
    approve(0, 3, "Good fit for the team. Approved.");
  if (["approved", "sent", "viewed", "signed", "declined"].includes(status)) {
    approve(0, 2, "Approved.");
    approve(1, 5, "Within band. Approved.");
  }
  if (status === "rejected") {
    approve(0, 2);
    o.steps[1] = {
      ...o.steps[1]!,
      status: "rejected",
      actedAt: new Date(new Date(submitted).getTime() + 6 * 3_600_000).toISOString(),
      note: "Base salary is above the band for this level. Revise to the midpoint.",
    };
  }
  if (["sent", "viewed", "signed", "declined"].includes(status))
    o.sentAt = new Date(new Date(submitted).getTime() + 8 * 3_600_000).toISOString();
  if (["viewed", "signed", "declined"].includes(status))
    o.viewedAt = new Date(new Date(o.sentAt!).getTime() + 2 * 3_600_000).toISOString();
  if (status === "signed")
    o.signedAt = new Date(new Date(o.viewedAt!).getTime() + 20 * 3_600_000).toISOString();
  if (status === "declined") o.declinedReason = "Accepted another offer closer to home.";
  c.timeline.push(tl(o.createdAt, "AI drafted the offer letter", "ai"));
  if (o.submittedAt)
    c.timeline.push(tl(o.submittedAt, "Offer submitted for approval", job.recruiterId));
  if (o.steps[1]!.status === "approved")
    c.timeline.push(tl(o.steps[1]!.actedAt!, "Offer approved by Human Capital", KEY.hc.id));
  if (o.sentAt) c.timeline.push(tl(o.sentAt, "Offer sent for e-signature", job.recruiterId));
  if (o.signedAt) c.timeline.push(tl(o.signedAt, "Offer signed", "candidate"));
  if (o.declinedReason)
    c.timeline.push(
      tl(
        new Date(new Date(o.viewedAt!).getTime() + 30 * 3_600_000).toISOString(),
        `Offer declined: ${o.declinedReason}`,
        "candidate",
      ),
    );
  return o;
}

interface AdvanceOpts {
  scheduledOffset?: number;
  offerStatus?: Offer["status"];
  assessmentState?: "invited" | "in-progress";
  /** For interview stages: which round is current (scheduled) or last held. */
  round?: InterviewRound;
}

/** Moves `c.furthestStage` forward only. */
function reach(c: Candidate, s: Stage) {
  if (ACTIVE_STAGES.indexOf(s) > ACTIVE_STAGES.indexOf(c.furthestStage)) c.furthestStage = s;
}

function advance(
  job: Job,
  c: Candidate,
  target: Stage,
  appliedDaysAgo: number,
  opts: AdvanceOpts = {},
) {
  const tIdx = ACTIVE_STAGES.indexOf(target);
  const strength = c.ai.score >= 85 ? 5 : c.ai.score >= 72 ? 4 : 3;
  const round = opts.round ?? "hr";
  let cursor = appliedDaysAgo;
  const step = (n: number) => (cursor = Math.max(0, cursor - n));
  // Shortlist after the AI CV match
  if (tIdx >= 1) {
    const autoAdv = c.ai.score >= (job.rules.autoAdvance ?? 101);
    c.timeline.push(
      tl(
        new Date(new Date(c.ai.analyzedAt!).getTime() + 60_000).toISOString(),
        autoAdv ? "Auto-shortlisted by AI (match score above 75)" : "Shortlisted",
        autoAdv ? "ai" : job.recruiterId,
      ),
    );
    reach(c, "shortlisted");
    step(1);
  }
  // Assessment, then review once it's completed
  if (tIdx >= 2) {
    step(rng.int(1, 2));
    const sentAt = dt(-cursor, 9, 30);
    const state = target === "assessment" ? (opts.assessmentState ?? "invited") : "completed";
    const out = assessmentOutcome(job, c);
    const done = state === "completed";
    c.assessment = {
      status: state,
      name: job.assessment.name,
      kind: job.assessment.kind,
      sentAt,
      dueAt: new Date(new Date(sentAt).getTime() + 3 * 86_400_000).toISOString(),
      completedAt: done ? dt(-Math.max(0, cursor - 1), 15, 10) : null,
      score: done ? out.score : null,
      breakdown: done ? out.breakdown : [],
      videoAnswers: done ? out.videoAnswers : [],
      recommendation: done ? out.recommendation : null,
      location:
        job.assessment.kind === "practical"
          ? `${branchById(job.branchId)!.name}, training room`
          : null,
    };
    c.timeline.push(tl(sentAt, `${job.assessment.name} invitation sent`, job.recruiterId));
    if (done)
      c.timeline.push(
        tl(
          c.assessment.completedAt!,
          `Completed ${job.assessment.name}: ${out.score}/100`,
          "candidate",
        ),
      );
    reach(c, done ? "assessment-review" : "assessment");
  }
  // HR interview
  if (tIdx >= 4) {
    step(rng.int(1, 3));
    const current = target === "interview-scheduled" && round === "hr";
    if (current) {
      const off = opts.scheduledOffset;
      if (off === undefined) addInterview(job, c, "hr", "awaiting-booking", null, strength);
      else
        addInterview(
          job,
          c,
          "hr",
          "scheduled",
          wdAt(off, rng.pick([9, 10, 13, 14, 15]), rng.pick([0, 30])),
          strength,
        );
    } else
      addInterview(
        job,
        c,
        "hr",
        "completed",
        wdPast(cursor, rng.pick([9, 10, 13, 14]), 0),
        strength,
      );
    reach(c, current ? "interview-scheduled" : "interviewed");
  }
  // User interview with the hiring manager
  if (tIdx >= 6 || (tIdx >= 4 && round === "user")) {
    step(rng.int(1, 3));
    const current = target === "interview-scheduled";
    if (current) {
      const off = opts.scheduledOffset;
      if (off === undefined) addInterview(job, c, "user", "awaiting-booking", null, strength);
      else
        addInterview(
          job,
          c,
          "user",
          "scheduled",
          wdAt(off, rng.pick([10, 11, 14, 15]), rng.pick([0, 30])),
          strength,
        );
    } else
      addInterview(
        job,
        c,
        "user",
        "completed",
        wdPast(cursor, rng.pick([10, 11, 14]), 0),
        Math.max(4, strength),
      );
    reach(c, current ? "interview-scheduled" : "interviewed");
  }
  if (tIdx >= 6) {
    step(1);
    c.offer = makeOffer(
      job,
      c,
      target === "offer" ? (opts.offerStatus ?? "draft") : "signed",
      cursor,
    );
    reach(c, "offer");
  }
  if (tIdx >= 7) {
    step(2);
    const at0 = dt(-cursor, 16, 0);
    c.hired = {
      joinDate: day(Math.max(-cursor + 7, -cursor)),
      at: at0,
      welcomeEmail: true,
      newJoinerForm: true,
    };
    c.timeline.push(tl(at0, "Marked as hired and handed over to onboarding", job.recruiterId));
    reach(c, "onboarding");
  }
  c.stage = target;
  c.stageChangedAt = dt(-cursor, 14, 0);
}

const REJECT_REASONS: Record<string, string> = {
  shortlisted: "Not shortlisted after CV review",
  "assessment-review": "Did not pass the assessment",
  interviewed: "Not a fit after the interview",
};

function reject(job: Job, c: Candidate, at0: string, byAi: boolean, stageReached: Stage) {
  c.stage = "rejected";
  c.stageChangedAt = at0;
  c.rejection = {
    reason: byAi
      ? `AI match score below ${job.rules.autoReject}`
      : (REJECT_REASONS[stageReached] ?? "Profile does not match the requirements"),
    note: "",
    emailSent: true,
    at: at0,
    byAi,
  };
  c.timeline.push(
    tl(
      at0,
      byAi
        ? `Auto-rejected by AI screening (score ${c.ai.score}). Rejection email sent.`
        : `Rejected: ${c.rejection.reason}. Rejection email sent.`,
      byAi ? "ai" : job.recruiterId,
    ),
  );
}

let scheduledCount = 0;
function seedJob(job: Job, spec: Spec) {
  if (!spec.n) return;
  const opened = spec.openedDaysAgo;
  const closed = job.status === "closed";
  const list: Candidate[] = [];
  for (let i = 0; i < spec.n; i++) {
    const tier = rng.weighted([
      [2, 26],
      [1, 44],
      [0, 30],
    ] as const) as 0 | 1 | 2;
    const daysAgo = rng.int(0, Math.max(1, opened - 1));
    list.push(
      makeApplicant(job, nextCandidateId(), tier, dt(-daysAgo, rng.int(6, 22), rng.int(0, 59))),
    );
  }
  list.sort((a, b) => b.ai.score - a.ai.score);

  if (closed) {
    // Earliest strong applicants were hired; one declined the offer; the rest were rejected along the way.
    list.forEach((c, i) => {
      const appliedDays = rng.int(spec.closedDaysAgo! + 8, opened - 1);
      c.appliedAt = dt(-appliedDays, rng.int(7, 21), rng.int(0, 59));
      c.timeline[0]!.at = c.appliedAt;
      c.ai.analyzedAt = new Date(new Date(c.appliedAt).getTime() + 5 * 60_000).toISOString();
      c.timeline[1]!.at = c.ai.analyzedAt;
      if (i < spec.filled) {
        advance(job, c, "onboarding", appliedDays);
      } else if (i === spec.filled) {
        advance(job, c, "offer", appliedDays, { offerStatus: "declined" });
        c.stage = "withdrawn";
        c.withdrawnReason = "Declined the offer";
        c.timeline.push(tl(c.offer!.viewedAt!, "Withdrawn: declined the offer", job.recruiterId));
      } else {
        const reached: Stage =
          c.ai.score < job.rules.autoReject!
            ? "sourced"
            : rng.pick(["shortlisted", "assessment-review", "interviewed"] as const);
        if (reached !== "sourced")
          advance(job, c, reached, appliedDays, { round: rng.pick(["hr", "user"] as const) });
        reject(
          job,
          c,
          dt(-(spec.closedDaysAgo! + rng.int(0, 5)), 15, 0),
          reached === "sourced",
          reached,
        );
      }
    });
    candidates.push(...list);
    return;
  }

  const n = list.length;
  const plan: Stage[] = [];
  for (let i = 0; i < spec.filled; i++) plan.push("onboarding");
  for (let i = 0; i < spec.offers; i++) plan.push("offer");
  const iv = Math.max(n >= 8 ? 1 : 0, Math.round(n * 0.07));
  const is = Math.max(1, Math.round(n * 0.11));
  const ar = Math.max(1, Math.round(n * 0.07));
  const as = Math.max(1, Math.round(n * 0.08));
  const sc = Math.max(1, Math.round(n * 0.15));
  for (let i = 0; i < iv; i++) plan.push("interviewed");
  for (let i = 0; i < is; i++) plan.push("interview-scheduled");
  for (let i = 0; i < ar; i++) plan.push("assessment-review");
  for (let i = 0; i < as; i++) plan.push("assessment");
  for (let i = 0; i < sc; i++) plan.push("shortlisted");

  let interviewedCount = 0;
  let asCount = 0;
  list.forEach((c, i) => {
    const target = plan[i];
    const idxStage = target ? ACTIVE_STAGES.indexOf(target) : 0;
    // Later stages applied earlier.
    const minAgo = Math.min(opened - 1, [0, 2, 4, 6, 8, 11, 13, 16][idxStage] ?? 0);
    const appliedDays = rng.int(minAgo, Math.max(minAgo, opened - 1));
    c.appliedAt = dt(-appliedDays, rng.int(6, 22), rng.int(0, 59));
    c.timeline[0]!.at = c.appliedAt;
    c.ai.analyzedAt = new Date(new Date(c.appliedAt).getTime() + 4 * 60_000).toISOString();
    c.timeline[1]!.at = c.ai.analyzedAt;
    c.stageChangedAt = c.appliedAt;
    if (target && target !== "sourced") {
      const opts: AdvanceOpts = {};
      if (target === "interview-scheduled") {
        // Most are booked (some today), a few still waiting for the candidate to pick a slot.
        opts.scheduledOffset =
          scheduledCount % 4 === 1
            ? undefined
            : [1, 2, 0, 3, 4, 1, 2, 5, 3, 0, 4][scheduledCount % 11];
        opts.round = scheduledCount % 3 === 2 ? "user" : "hr";
        scheduledCount += 1;
      }
      if (target === "interviewed") {
        opts.round = interviewedCount % 2 === 0 ? "hr" : "user";
        interviewedCount += 1;
      }
      if (target === "offer") opts.offerStatus = spec.offerStatus;
      if (target === "assessment") {
        opts.assessmentState = (["invited", "in-progress"] as const)[asCount % 2];
        asCount += 1;
      }
      advance(job, c, target, appliedDays, opts);
    } else if (c.ai.score < (job.rules.autoReject ?? 0)) {
      reject(
        job,
        c,
        new Date(new Date(c.ai.analyzedAt).getTime() + 60_000).toISOString(),
        true,
        "sourced",
      );
    } else {
      const flagged = c.screeningAnswers.some((a) => a.flagged);
      if (flagged && rng.chance(0.6)) {
        reject(job, c, dt(-Math.max(0, appliedDays - 1), 10, 0), false, "shortlisted");
        c.rejection!.reason = "Knockout answer on screening questions";
        c.timeline[c.timeline.length - 1]!.text =
          "Rejected: knockout answer on screening questions. Rejection email sent.";
      } else if (c.ai.score < 62 && appliedDays > 3 && rng.chance(0.6)) {
        reject(job, c, dt(-Math.max(0, appliedDays - 2), 11, 0), false, "shortlisted");
      } else {
        c.opened = appliedDays > 2 || rng.chance(0.4);
      }
    }
  });
  // One withdrawal in bigger pipelines.
  if (n >= 12) {
    const w = list.find((c) => c.stage === "shortlisted" || c.stage === "assessment");
    if (w) {
      w.furthestStage = w.stage;
      w.stage = "withdrawn";
      w.withdrawnReason = "Accepted another job";
      w.stageChangedAt = dt(-1, 11, 0);
      w.timeline.push(tl(w.stageChangedAt, "Withdrawn: accepted another job", "candidate"));
    }
  }
  candidates.push(...list);
}

SPECS.forEach((s, i) => seedJob(jobs[i]!, s));

// ── Hand-tuned story lines for the walkthrough ────────────────────────────
function rename(c: Candidate | undefined, name: string, gender: "Male" | "Female") {
  if (!c) return;
  c.name = name;
  c.gender = gender;
  c.email = emailFor(name);
  const job = jobs.find((j) => j.id === c.jobId)!;
  const fresh = scoreCandidate(job, c);
  c.ai = { ...fresh, analyzedAt: c.ai.analyzedAt };
  if (c.offer) c.offer.letter = draftOfferLetter(job, c, c.offer);
}

const byJob = (code: string) => {
  const j = jobs.find((x) => x.code === code)!;
  return { job: j, list: candidates.filter((c) => c.jobId === j.id) };
};

(function stories() {
  // Marketplace Specialist: the offer waits on Human Capital, a finished video screening waits for review.
  const ecom = byJob("JOB-2026-036");
  const ecomOffer = ecom.list.find((c) => c.stage === "offer");
  rename(ecomOffer, "Fitri Rahmawati", "Female");
  if (ecomOffer?.offer) {
    ecomOffer.offer.status = "pending-approval";
    ecomOffer.offer.submittedAt = wdPast(1, 10, 5);
    ecomOffer.offer.steps[0] = {
      approverId: ecom.job.hiringManagerId,
      status: "approved",
      actedAt: wdPast(1, 16, 40),
      note: "Strong on Shopee campaigns. Approved.",
    };
    ecomOffer.offer.steps[1] = { approverId: KEY.hc.id, status: "waiting" };
  }
  const ecomAsm = ecom.list.find((c) => c.stage === "assessment-review");
  rename(ecomAsm, "Salsabila Nur Chaniago", "Female");
  if (ecomAsm) {
    const out = assessmentOutcome(ecom.job, ecomAsm);
    Object.assign(ecomAsm.assessment!, {
      score: out.score,
      breakdown: out.breakdown,
      videoAnswers: out.videoAnswers,
      recommendation: out.recommendation,
    });
    ecomAsm.opened = false;
  }

  // Picker Packer: signed offer, ready to mark as hired.
  const pick = byJob("JOB-2026-029");
  const pickOffer = pick.list.find((c) => c.stage === "offer");
  rename(pickOffer, "Yohanes Simanjuntak", "Male");

  // Production Operator: offer sent, waiting for the candidate's signature.
  const op = byJob("JOB-2026-031");
  const opOffer = op.list.find((c) => c.stage === "offer");
  rename(opOffer, "Nur Aini Lubis", "Female");

  // Merchandiser: offer waiting on the hiring manager.
  const merch = byJob("JOB-2026-035");
  const merchOffer = merch.list.find((c) => c.stage === "offer");
  rename(merchOffer, "Kevin Wijaya", "Male");
  if (merchOffer?.offer) {
    merchOffer.offer.status = "pending-approval";
    merchOffer.offer.submittedAt = minutesAgo(3 * 60);
    merchOffer.offer.steps = [
      { approverId: merch.job.hiringManagerId, status: "waiting" },
      { approverId: KEY.hc.id, status: "waiting" },
    ];
  }

  // QC Inspector: draft offer, AI letter ready for review.
  const qc = byJob("JOB-2026-033");
  const qcOffer = qc.list.find((c) => c.stage === "offer");
  rename(qcOffer, "Dewi Anggraeni", "Female");

  // A few fresh JobStreet applicants nobody has opened yet.
  for (const j of [op, qc, pick, ecom]) {
    j.list
      .filter((c) => c.stage === "sourced")
      .slice(0, 2)
      .forEach((c, i) => {
        c.opened = false;
        c.source = "jobstreet";
        c.appliedAt = minutesAgo(40 + i * 95);
        c.stageChangedAt = c.appliedAt;
        c.timeline[0] = {
          ...c.timeline[0]!,
          at: c.appliedAt,
          text: `Applied ${SOURCE_VIA.jobstreet}`,
        };
        c.ai.analyzedAt = minutesAgo(36 + i * 95);
        c.timeline[1] = { ...c.timeline[1]!, at: c.ai.analyzedAt };
      });
  }

  // Notes from the hiring team.
  const notable = [ecomOffer, opOffer, merchOffer].filter(Boolean) as Candidate[];
  notable.forEach((c, i) => {
    const job = jobs.find((j) => j.id === c.jobId)!;
    c.notes.push({
      id: `note-${i}`,
      authorId: job.hiringManagerId,
      text:
        i === 0
          ? "Her 12.12 plan was the most concrete of all candidates. Let's move fast before she takes another offer."
          : i === 1
            ? "Ready to start on the next intake. Can join the shuttle from Balaraja."
            : "Good eye for trends. Check whether he can start before the Lebaran range kick-off.",
      at: minutesAgo((i + 1) * 300),
    });
  });
})();

// Restricted candidate example (blacklisted NIK from a previous no-show).
(function restricted() {
  const c = candidates.find((x) => x.stage === "rejected" && !x.rejection?.byAi);
  if (c) c.tags.push("Restricted");
})();

// Sort candidates' timelines.
for (const c of candidates) c.timeline.sort((a, b) => a.at.localeCompare(b.at));

// ── JobStreet ad stats ────────────────────────────────────────────────────
for (const j of jobs) {
  if (!j.jobstreet) continue;
  const fromJs = candidates.filter((c) => c.jobId === j.id && c.source === "jobstreet");
  const daily = Array.from({ length: 14 }, () => 0);
  for (const c of fromJs) {
    const ago = Math.floor((Date.now() - new Date(c.appliedAt).getTime()) / 86_400_000);
    if (ago < 14) daily[13 - ago]! += 1;
  }
  j.jobstreet.daily = daily;
  const apps = fromJs.length;
  const mult =
    j.jobstreet.adType === "Premium" ? 140 : j.jobstreet.adType === "StandOut" ? 110 : 85;
  j.jobstreet.views = apps * mult + rng.int(40, 260);
  j.jobstreet.applyStarts = Math.round(apps * (4.2 + rng.next() * 1.2));
}

// ── Talent pool ───────────────────────────────────────────────────────────
const POOL_REASONS = [
  "Runner-up for the role; strong second choice",
  "Kept for future roles",
  "Withdrew for timing; interested again next quarter",
  "Overqualified for the opening at the time",
  "Referral from an employee, no matching opening",
  "Strong assessment, salary above budget at the time",
];
const POOL_TAGS = [
  "Runner-up",
  "Kept for future roles",
  "Available immediately",
  "Strong communicator",
  "Referral",
  "Previous applicant",
  "Shift-ready",
  "Has motorcycle",
];

export const talentPool: TalentProfile[] = [];
(function seedPool() {
  const fams: RoleFamily[] = [
    "assembly",
    "assembly",
    "qc",
    "warehouse",
    "warehouse",
    "warehouse",
    "sewing",
    "merchandiser",
    "marketplace",
    "marketplace",
    "finance",
    "design",
    "inventory",
    "maintenance",
  ];
  const jobByFam = (f: RoleFamily) => jobs.find((j) => j.family === f)!;
  for (let i = 0; i < 26; i++) {
    const fam = fams[i % fams.length]!;
    const job = jobByFam(fam);
    const tier = rng.weighted([
      [2, 55],
      [1, 45],
    ] as const) as 1 | 2;
    const tmp = makeApplicant(job, `tmp-${i}`, tier, dt(-rng.int(40, 220), 10, 0));
    const tags = rng.shuffle(POOL_TAGS).slice(0, rng.int(1, 3));
    if (FAMILIES[fam].template === "production" && !tags.includes("Shift-ready"))
      tags.push("Shift-ready");
    talentPool.push({
      id: `tp-${String(i + 1).padStart(3, "0")}`,
      name: tmp.name,
      email: tmp.email,
      phone: tmp.phone,
      gender: tmp.gender,
      area: tmp.area,
      city: tmp.city,
      education: tmp.education,
      lastRole: tmp.history[0]?.role ?? "Fresh graduate",
      lastCompany: tmp.history[0]?.company ?? "-",
      yearsExperience: tmp.yearsExperience,
      skills: tmp.skills.length ? tmp.skills : FAMILIES[fam].skills.slice(0, 2),
      expectedSalary: tmp.expectedSalary,
      tags,
      family: fam,
      previousJobTitle: job.title,
      previousStage: rng.pick([
        "interviewed",
        "interview-scheduled",
        "assessment-review",
        "offer",
        "shortlisted",
      ] as const),
      pooledAt: day(-rng.int(20, 200)),
      reason: rng.pick(POOL_REASONS),
      entityId: job.entityId,
      hue: tmp.hue,
      addedToJobIds: [],
      origin: "application",
    });
  }
})();

// ── JobStreet account ─────────────────────────────────────────────────────
const liveJobs = jobs.filter((j) => j.jobstreet?.status === "live");
export const jobstreetAccount: JobStreetAccount = {
  connected: true,
  hirerId: "SEEK-HIRER-384217",
  advertiserName: "SBP Group (PT Sumber Bintang Perkasa)",
  connectedById: KEY.hc.id,
  connectedAt: at(-212, 14, 10),
  credits: { Classic: 42, StandOut: 9, Premium: 3 },
  lastSyncAt: minutesAgo(3),
  autoImport: true,
  autoScreen: true,
  syncLog: [3, 18, 33, 48, 63, 78, 93, 108].map((m, i) => {
    const j = liveJobs[i % liveJobs.length]!;
    return {
      id: `sync-${i}`,
      at: minutesAgo(m + i * 40),
      jobId: j.id,
      imported: i % 3 === 2 ? 0 : rng.int(1, 4),
      duplicates: rng.int(0, 2),
    };
  }),
};

// ── Activity log ──────────────────────────────────────────────────────────
export const activity: Activity[] = [];
let actSeq = 0;
export const nextActivityId = () => `act-${++actSeq}`;
(function seedActivity() {
  const push = (
    mins: number,
    kind: Activity["kind"],
    text: string,
    jobId: string | null = null,
    candidateId: string | null = null,
  ) =>
    activity.push({ id: nextActivityId(), at: minutesAgo(mins), kind, text, jobId, candidateId });
  const j = (code: string) => jobs.find((x) => x.code === code)!;
  const named = (n: string) => candidates.find((c) => c.name === n);
  push(
    3,
    "jobstreet",
    `JobStreet sync: 3 applicants imported for ${j("JOB-2026-031").title}, 1 duplicate skipped`,
    j("JOB-2026-031").id,
  );
  push(
    4,
    "ai",
    `AI screened 3 new applicants for ${j("JOB-2026-031").title}; 1 auto-advanced`,
    j("JOB-2026-031").id,
  );
  push(
    38,
    "ai",
    `AI auto-rejected 2 applicants below score 45 for ${j("JOB-2026-033").title}`,
    j("JOB-2026-033").id,
  );
  push(
    95,
    "offer",
    `Offer for Kevin Wijaya submitted for approval`,
    j("JOB-2026-035").id,
    named("Kevin Wijaya")?.id ?? null,
  );
  push(
    140,
    "interview",
    `Interview scheduled: ${candidates.find((c) => c.stage === "interview-scheduled")?.name ?? "candidate"}, HR interview`,
  );
  push(
    210,
    "pipeline",
    `Salsabila Nur Chaniago completed the AI video screening`,
    j("JOB-2026-036").id,
    named("Salsabila Nur Chaniago")?.id ?? null,
  );
  push(
    260,
    "jobstreet",
    `JobStreet ad for ${j("JOB-2026-029").title} expires in 3 days`,
    j("JOB-2026-029").id,
  );
  push(
    420,
    "ai",
    `AI generated the job description for ${j("JOB-2026-038").title}`,
    j("JOB-2026-038").id,
  );
  push(
    600,
    "offer",
    `Offer sent to Nur Aini Lubis for e-signature`,
    j("JOB-2026-031").id,
    named("Nur Aini Lubis")?.id ?? null,
  );
  push(
    1200,
    "offer",
    `Clarissa Wibowo approved the offer for Fitri Rahmawati`,
    j("JOB-2026-036").id,
    named("Fitri Rahmawati")?.id ?? null,
  );
  push(
    1500,
    "jobstreet",
    `JobStreet ad for ${j("JOB-2026-037").title} is live (StandOut placement not used)`,
    j("JOB-2026-037").id,
  );
  push(
    2900,
    "pipeline",
    `Yohanes Simanjuntak signed the offer`,
    j("JOB-2026-029").id,
    named("Yohanes Simanjuntak")?.id ?? null,
  );
  push(
    4300,
    "job",
    `${j("JOB-2026-032").title} put on hold by ${people.plantGm().fullName}: budget review`,
    j("JOB-2026-032").id,
  );
  push(
    8600,
    "job",
    `${j("JOB-2026-037").title} published to JobStreet, career page and employee referral`,
    j("JOB-2026-037").id,
  );
  push(
    12900,
    "job",
    `${j("JOB-2026-036").title} published to JobStreet (Premium) and career page`,
    j("JOB-2026-036").id,
  );
  push(31700, "job", `${j("JOB-2026-022").title} closed: 1 of 1 hired`, j("JOB-2026-022").id);
  push(43200, "job", `${j("JOB-2026-019").title} closed: 4 of 4 hired`, j("JOB-2026-019").id);
  activity.sort((a, b) => b.at.localeCompare(a.at));
})();
