/**
 * Recruitment seed: SBP's recruitment runs (some roles with a past, closed
 * run), about 100 candidates in active runs spread over the 8 stages (a
 * share of them pulled from the SBP Database), JobStreet ads and LinkedIn
 * posts in different states, about 40 unassigned SBP Database profiles (past
 * applicants and former staff) plus CSV imports, and the activity log.
 * Deterministic and relative to today.
 */
import { createRng } from "@/mocks/rng";
import { addDays, at, day, minutesAgo, today, ymd } from "@/mocks/dates";
import { branchById, entityById, positionById } from "@/mocks/data/company";
import { employees, people } from "@/mocks/data/employees";
import {
  assessmentBrief,
  assessmentQuestions,
  assessmentResult,
  cvMatchFor,
  defaultAssets,
  draftAd,
  draftLinkedInPost,
  employmentTerms,
  intakeMessage,
  intakeQuestions,
  interviewReviewFor,
  draftThreadsPost,
  linkedInApplyUrl,
  linkedInPosters,
  threadsApplyUrl,
  offerStartDate,
  relatedPositions,
  roleProfile,
  round50k,
  salaryBand,
  workEmailFor,
} from "./catalog";
import type {
  Activity,
  AdStats,
  Candidate,
  DatabaseOrigin,
  IntakeAnswer,
  JobStreetAd,
  LinkedInComment,
  LinkedInEngagement,
  PostStatus,
  SocialPost,
  Platform,
  Recruitment,
  Source,
  Stage,
} from "./types";

const rng = createRng(7_122_026);

// ── People ─────────────────────────────────────────────────────────────────
const M_FIRST = [
  "Rizky",
  "Dimas",
  "Fajar",
  "Andika",
  "Bagus",
  "Yohanes",
  "Ilham",
  "Arya",
  "Rangga",
  "Taufik",
  "Ridwan",
  "Galih",
  "Fahmi",
  "Bima",
  "Daniel",
  "Samuel",
  "Rafi",
  "Eko",
  "Yusuf",
  "Agung",
  "Septian",
  "Firman",
  "Irwan",
  "Rahmat",
  "Krisna",
  "Ferdi",
  "Alvin",
  "Hafiz",
  "Asep",
  "Dede",
];
const F_FIRST = [
  "Fitri",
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
  "Ratih",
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
  "Kurnia",
  "Hutagalung",
  "Effendi",
  "Nurjanah",
  "Sugianto",
  "Wijaya",
  "Halim",
  "Santoso",
  "Hartono",
  "Marbun",
  "Rangkuti",
  "Hasibuan",
  "Iskandar",
  "Anggraeni",
  "Puspita",
  "Nugraha",
];
const usedNames = new Set(employees.map((e) => e.fullName));

function makeName(r: typeof rng, femaleP: number): { name: string; gender: "male" | "female" } {
  for (let i = 0; i < 60; i++) {
    const gender = r.chance(femaleP) ? "female" : "male";
    const name = `${r.pick(gender === "female" ? F_FIRST : M_FIRST)} ${r.pick(LASTS)}`;
    if (!usedNames.has(name)) {
      usedNames.add(name);
      return { name, gender };
    }
  }
  const name = `${r.pick(F_FIRST)} ${r.pick(LASTS)} ${r.pick(LASTS)}`;
  usedNames.add(name);
  return { name, gender: "female" };
}

export const AREAS: Record<string, [string, string][]> = {
  "br-cikarang": [
    ["Pakuhaji", "Kabupaten Tangerang"],
    ["Teluknaga", "Kabupaten Tangerang"],
    ["Sepatan", "Kabupaten Tangerang"],
    ["Kosambi", "Kabupaten Tangerang"],
    ["Mauk", "Kabupaten Tangerang"],
    ["Neglasari", "Kota Tangerang"],
  ],
  "br-cikupa": [
    ["Kosambi", "Kabupaten Tangerang"],
    ["Teluknaga", "Kabupaten Tangerang"],
    ["Benda", "Kota Tangerang"],
    ["Neglasari", "Kota Tangerang"],
    ["Kalideres", "Jakarta Barat"],
    ["Cengkareng", "Jakarta Barat"],
  ],
  "br-kapuk": [
    ["Tambora", "Jakarta Barat"],
    ["Taman Sari", "Jakarta Barat"],
    ["Pademangan", "Jakarta Utara"],
    ["Penjaringan", "Jakarta Utara"],
    ["Grogol Petamburan", "Jakarta Barat"],
  ],
  "br-asemka": [
    ["Tambora", "Jakarta Barat"],
    ["Grogol Petamburan", "Jakarta Barat"],
    ["Kebon Jeruk", "Jakarta Barat"],
    ["Kelapa Gading", "Jakarta Utara"],
    ["Tebet", "Jakarta Selatan"],
    ["Cengkareng", "Jakarta Barat"],
  ],
  "br-kalideres": [
    ["Penjaringan", "Jakarta Utara"],
    ["Cengkareng", "Jakarta Barat"],
    ["Kalideres", "Jakarta Barat"],
  ],
};

const COMPANIES = {
  production: [
    "PT Garmen Sejahtera Abadi",
    "PT Mitra Busana Lestari",
    "CV Jahit Maju Bersama",
    "PT Sinar Tekstil Indah",
    "PT Karya Aksesori Mandiri",
  ],
  warehouse: [
    "PT Logistik Cepat Nusantara",
    "PT Gudang Prima Sentosa",
    "PT Distribusi Retail Jaya",
    "CV Ekspedisi Mandiri",
  ],
  office: [
    "PT Niaga Retail Indonesia",
    "PT Kreasi Digital Nusantara",
    "CV Toko Online Jaya",
    "PT Mode Gaya Sentosa",
  ],
};

export const FEMALE_P: Record<string, number> = {
  "pos-sewing": 0.85,
  "pos-qc": 0.6,
  "pos-picker": 0.3,
  "pos-ecom-spec": 0.6,
  "pos-ar": 0.7,
  "pos-merch": 0.65,
};

const pad = (n: number) => String(n).padStart(2, "0");

export function phoneNumber(r: typeof rng) {
  return `+62 8${r.pick(["12", "13", "21", "52", "57", "77", "78", "95"])}-${r.digits(4)}-${r.digits(4)}`;
}

function emailFor(r: typeof rng, name: string): string {
  const parts = name
    .toLowerCase()
    .replace(/[^a-z ]/g, "")
    .split(" ");
  return `${parts[0]}.${parts[parts.length - 1]}${r.int(1, 99)}@${r.pick(["gmail.com", "gmail.com", "yahoo.co.id"])}`;
}

/** A JobStreet or LinkedIn applicant (or CSV-imported profile) for a recruitment run. */
export function makeApplicant(
  r: typeof rng,
  rec: Pick<Recruitment, "id" | "positionId" | "role" | "branchId">,
  id: string,
  appliedAt: string,
  source: Source,
  opts: { hasCv?: boolean } = {},
): Candidate {
  const { name, gender } = makeName(r, FEMALE_P[rec.positionId] ?? 0.5);
  const profile = roleProfile(rec.positionId);
  const [area, city] = r.pick(AREAS[rec.branchId] ?? AREAS["br-asemka"]!);
  const ageYears = profile.kind === "office" ? r.int(22, 34) : r.int(19, 38);
  const birth = addDays(today(), -ageYears * 365 - r.int(0, 360));
  const yearsExperience =
    profile.kind === "office"
      ? r.int(0, 6)
      : r.weighted([
          [0, 2],
          [1, 3],
          [2, 3],
          [3, 2],
          [5, 1],
        ] as const);
  const employmentStatus: Candidate["employmentStatus"] =
    yearsExperience === 0 ? "Fresh graduate" : r.chance(0.62) ? "Employed" : "Open to work";
  const band = salaryBand(rec.positionId, rec.branchId);
  const current =
    employmentStatus === "Employed"
      ? round50k(band.min * (0.88 + r.next() * 0.2))
      : employmentStatus === "Open to work" && r.chance(0.5)
        ? round50k(band.min * (0.85 + r.next() * 0.15))
        : null;
  const expected = round50k(Math.max(band.min, (current ?? band.min) * (1.05 + r.next() * 0.2)));
  const education =
    profile.kind === "office"
      ? r.weighted([
          ["S1", 6],
          ["D3", 3],
          ["SMA/SMK", 1],
        ] as const)
      : r.weighted([
          ["SMA/SMK", 7],
          ["SMP", 1],
          ["D3", 1],
        ] as const);
  const skills = r.shuffle(profile.skills).slice(0, r.int(2, Math.min(4, profile.skills.length)));
  const hasCv = opts.hasCv ?? true;
  const fileName = `CV_${name.replace(/\s+/g, "_")}.pdf`;
  return {
    id,
    recruitmentId: rec.id,
    positionId: rec.positionId,
    appliedFor: rec.role,
    name,
    email: source === "import" && r.chance(0.2) ? null : emailFor(r, name),
    phone: phoneNumber(r),
    city,
    area,
    birthDate: ymd(birth),
    gender,
    source,
    linkedinUrl: null,
    importFile: source === "import" ? "Database_kandidat_Nov.csv" : null,
    databaseOrigin: null,
    appliedAt,
    firstOpenedAt: appliedAt,
    employmentStatus,
    currentCompany:
      employmentStatus === "Employed"
        ? r.pick(COMPANIES[profile.kind])
        : yearsExperience
          ? r.pick(COMPANIES[profile.kind])
          : null,
    currentRole: yearsExperience ? r.pick(profile.previousRoles) : null,
    yearsExperience,
    education,
    skills,
    currentSalary: current,
    expectedSalary: expected,
    expectedJoin: day(r.int(7, 40)),
    photoUrl: null,
    hue: r.int(0, 359),
    cv: hasCv ? { fileName, url: `/docs/recruitment-cv/${id}` } : null,
    cvMatch: null,
    analyzing: false,
    stage: "sourced",
    stageAt: appliedAt,
    excluded: false,
    rejectionFeedback: null,
    rejectionEmailSentAt: null,
    rejectedAt: null,
    intake: null,
    assessment: null,
    interview: null,
    offer: null,
    onboarding: null,
  };
}

/** What the candidate would answer on the intake form, from their CV. */
export function answersFromProfile(c: Candidate): IntakeAnswer[] {
  const qs = intakeQuestions(c.positionId);
  const profile = roleProfile(c.positionId);
  return qs.map((q) => {
    let value: string | string[] = "";
    switch (q.mapsTo) {
      case "name":
        value = c.name;
        break;
      case "email":
        value = c.email ?? "";
        break;
      case "photo":
        value = `Photo_${c.name.split(" ")[0]}.jpg`;
        break;
      case "expectedJoin":
        value = c.expectedJoin ?? day(14);
        break;
    }
    if (!q.mapsTo) {
      if (q.type === "select" && q.label.startsWith("Highest education")) value = c.education;
      else if (q.type === "select") value = q.options[0]!;
      else if (q.type === "number") value = String(c.yearsExperience);
      else if (q.type === "rating") value = String(Math.min(10, 5 + c.yearsExperience));
      else if (q.type === "multi_select") value = c.skills.filter((s) => q.options.includes(s));
      else if (q.type === "rich_text")
        value = c.currentRole
          ? `${c.yearsExperience} year${c.yearsExperience === 1 ? "" : "s"} as ${c.currentRole}${c.currentCompany ? ` at ${c.currentCompany}` : ""}. Day to day I handle ${profile.duties[0]!.toLowerCase()}.`
          : "I recently finished school and completed a short training course. I'm keen to learn on the job.";
      else if (q.type === "url") value = "";
    }
    return { index: q.index, label: q.label, type: q.type, value };
  });
}

// ── Recruitment runs ───────────────────────────────────────────────────────
function stats(liveDaysAgo: number, applications: number, ended = false): AdStats {
  const days = Math.min(14, Math.max(1, liveDaysAgo));
  const daily = Array.from({ length: 14 }, (_, i) => {
    const age = 13 - i;
    if (age >= days) return 0;
    if (ended && age < 2) return 0;
    return Math.max(0, Math.round((applications / days) * (0.6 + rng.next() * 0.8)));
  });
  const apps = Math.max(
    applications,
    daily.reduce((a, b) => a + b, 0),
  );
  return {
    views: apps * rng.int(28, 42),
    applyStarts: Math.round(apps * (1.6 + rng.next() * 0.5)),
    applications: apps,
    daily,
    updatedAt: minutesAgo(rng.int(8, 40)),
  };
}

interface RunSpec {
  id: string;
  positionId: string;
  branchId: string;
  createdDaysAgo: number;
  closedDaysAgo?: number;
  ad: JobStreetAd["status"];
  /** The LinkedIn and Threads posts, for runs that search them. */
  linkedin?: PostStatus;
  threads?: PostStatus;
  /** HR feedback on the LinkedIn draft, and the draft number it produced. */
  feedback?: string;
  revision?: number;
  /** Defaults to JobStreet only. */
  platforms?: Platform[];
  /** The approved headcount request this run hires for (ids from src/mocks/employees/store.ts). */
  mpp?: { requestId: string; headcount: number };
}

const BOTH: Platform[] = ["jobstreet", "database"];
const ALL: Platform[] = ["jobstreet", "linkedin", "database"];

const RUN_SPECS: RunSpec[] = [
  {
    id: "rec-sew-2",
    positionId: "pos-sewing",
    branchId: "br-cikarang",
    createdDaysAgo: 18,
    ad: "live",
    platforms: BOTH,
    mpp: { requestId: "mpr-011", headcount: 5 },
  },
  {
    id: "rec-qc-2",
    positionId: "pos-qc",
    branchId: "br-cikupa",
    createdDaysAgo: 12,
    ad: "live",
    threads: "awaiting-approval",
    platforms: ["jobstreet", "threads", "database"],
    mpp: { requestId: "mpr-005", headcount: 3 },
  },
  {
    id: "rec-mkt-1",
    positionId: "pos-ecom-spec",
    branchId: "br-asemka",
    createdDaysAgo: 15,
    ad: "live",
    linkedin: "live",
    platforms: ["jobstreet", "linkedin", "ecommurz"],
  },
  {
    id: "rec-pick-1",
    positionId: "pos-picker",
    branchId: "br-kapuk",
    createdDaysAgo: 9,
    ad: "live",
    threads: "live",
    platforms: ["jobstreet", "threads", "database"],
  },
  {
    id: "rec-ar-1",
    positionId: "pos-ar",
    branchId: "br-asemka",
    createdDaysAgo: 1,
    ad: "draft",
    linkedin: "awaiting-approval",
    revision: 2,
    feedback: "Mention e-Faktur experience and keep it short",
    platforms: ALL,
  },
  {
    id: "rec-merch-1",
    positionId: "pos-merch",
    branchId: "br-asemka",
    createdDaysAgo: 0,
    ad: "in-review",
    linkedin: "live",
    platforms: ALL,
  },
  {
    id: "rec-sew-1",
    positionId: "pos-sewing",
    branchId: "br-cikarang",
    createdDaysAgo: 104,
    closedDaysAgo: 58,
    ad: "expired",
  },
  {
    id: "rec-qc-1",
    positionId: "pos-qc",
    branchId: "br-cikupa",
    createdDaysAgo: 92,
    closedDaysAgo: 49,
    ad: "deleted",
  },
];

/** A run's LinkedIn post. Engagement is filled in once the candidates exist. */
function buildPost(
  s: RunSpec,
  base: Parameters<typeof draftAd>[0],
  platform: "linkedin" | "threads",
): SocialPost {
  const status = s[platform]!;
  const linkedin = platform === "linkedin";
  const revision = linkedin ? (s.revision ?? 1) : 1;
  const feedback = linkedin ? (s.feedback ?? null) : null;
  const applyUrl = linkedin ? linkedInApplyUrl(s.id) : threadsApplyUrl(s.id);
  const generating = status === "generating";
  const posted = status === "live" || status === "deleted";
  const posters = linkedInPosters(base);
  return {
    status,
    content: generating
      ? ""
      : linkedin
        ? draftLinkedInPost(base, revision - 1, feedback, applyUrl)
        : draftThreadsPost(base, revision - 1, feedback, applyUrl),
    posterUrls: generating ? [] : linkedin ? posters : posters.slice(0, 1),
    lastFeedback: feedback,
    revision,
    applyUrl,
    url: posted
      ? linkedin
        ? `https://www.linkedin.com/feed/update/urn:li:activity:72${(hashStr(s.id) % 10 ** 9).toString().padStart(9, "0")}`
        : `https://www.threads.net/@sbpgroup.id/post/C${hashStr(s.id) % 999_999}sbp`
      : null,
    postedAt: posted
      ? s.createdDaysAgo === 0
        ? minutesAgo(100)
        : at(-(s.createdDaysAgo - 1), linkedin ? 10 : 12, 5)
      : null,
    deletedAt: status === "deleted" && s.closedDaysAgo ? at(-s.closedDaysAgo, 16) : null,
    engagement: null,
  };
}

function hashStr(v: string): number {
  let h = 0;
  for (let i = 0; i < v.length; i++) h = (h * 31 + v.charCodeAt(i)) >>> 0;
  return h;
}

function buildRun(s: RunSpec): Recruitment {
  const pos = positionById(s.positionId)!;
  const br = branchById(s.branchId)!;
  const createdAt = s.createdDaysAgo === 0 ? minutesAgo(140) : at(-s.createdDaysAgo, 9, 30);
  const base = {
    positionId: s.positionId,
    role: pos.name,
    entityId: br.entityId,
    branchId: br.id,
    departmentId: pos.departmentId,
  };
  const drafted = draftAd({ ...base });
  const liveDays = s.createdDaysAgo - 1;
  const live = s.ad === "live" || s.ad === "expired" || s.ad === "deleted";
  const ad: JobStreetAd = {
    ...drafted,
    status: s.ad,
    editedAt: null,
    jobStreetId: live || s.ad === "in-review" ? `${80_000_000 + rng.int(100_000, 999_999)}` : null,
    url: null,
    submittedAt: live ? at(-s.createdDaysAgo, 11) : s.ad === "in-review" ? minutesAgo(95) : null,
    liveAt: live ? at(-liveDays, 8, 15) : null,
    expiresAt: live ? at(-liveDays + 30, 8, 15) : null,
    stats: null,
  };
  if (ad.jobStreetId && live) ad.url = `https://id.jobstreet.com/job/${ad.jobStreetId}`;
  return {
    id: s.id,
    ...base,
    status: s.closedDaysAgo ? "closed" : "open",
    createdAt,
    closedAt: s.closedDaysAgo ? at(-s.closedDaysAgo, 16) : null,
    openedById: (s.branchId === "br-cikarang" ? people.hrBtp() : people.recruiter()).id,
    platforms: s.platforms ?? ["jobstreet"],
    lastSyncAt: live && !s.closedDaysAgo ? minutesAgo(rng.int(30, 300)) : null,
    lastDatabaseSyncAt: null,
    lastLinkedInSyncAt: null,
    lastThreadsSyncAt: null,
    lastEcommurzSyncAt: null,
    ad,
    linkedin: s.linkedin ? buildPost(s, base, "linkedin") : null,
    threads: s.threads ? buildPost(s, base, "threads") : null,
    threadsComments: [],
    ...(s.mpp ? { mppRequestId: s.mpp.requestId, headcount: s.mpp.headcount } : {}),
  };
}

export const recruitments: Recruitment[] = RUN_SPECS.map(buildRun);
export const candidates: Candidate[] = [];
export const activity: Activity[] = [];

// ── Candidates per run ─────────────────────────────────────────────────────
type Slot =
  | "src-review"
  | "src-low"
  | "src-nocv"
  | "src-new"
  | "src-rejected"
  | "short-sent"
  | "short-new"
  | "asm-invited"
  | "asm-progress"
  | "asm-rejected"
  | "rev-review"
  | "rev-rejected"
  | "iv-invite"
  | "iv-booking"
  | "iv-scheduled"
  | "ivd-decide"
  | "ivd-decide-reject"
  | "ivd-rejected"
  | "off-hr"
  | "off-sent"
  | "onb-form"
  | "onb-mid"
  | "onb-done";

const rep = (slot: Slot, n: number): Slot[] => Array.from({ length: n }, () => slot);

const PLAN: Record<string, { slots: Slot[]; imports?: number }> = {
  "rec-sew-2": {
    slots: [
      ...rep("src-review", 3),
      ...rep("src-low", 2),
      "src-nocv",
      "src-new",
      ...rep("src-rejected", 2),
      ...rep("short-sent", 2),
      "short-new",
      ...rep("asm-invited", 2),
      "asm-progress",
      ...rep("rev-review", 3),
      "rev-rejected",
      "iv-invite",
      "iv-booking",
      "iv-scheduled",
      "ivd-decide",
      "ivd-rejected",
      "off-hr",
      "off-sent",
      "onb-mid",
      "onb-form",
      "src-review",
      "short-sent",
      "asm-invited",
      "rev-review",
    ],
    imports: 2,
  },
  "rec-qc-2": {
    slots: [
      ...rep("src-review", 2),
      "src-low",
      "src-new",
      "src-rejected",
      "short-sent",
      ...rep("asm-invited", 2),
      "asm-rejected",
      ...rep("rev-review", 2),
      "rev-rejected",
      "iv-booking",
      "iv-scheduled",
      "ivd-decide-reject",
      "ivd-decide",
      "off-sent",
      "src-review",
      "src-low",
      "short-sent",
      "rev-review",
    ],
    imports: 1,
  },
  "rec-mkt-1": {
    slots: [
      ...rep("src-review", 2),
      "src-low",
      ...rep("src-rejected", 2),
      "short-sent",
      "asm-progress",
      ...rep("rev-review", 2),
      "iv-invite",
      "iv-scheduled",
      "ivd-rejected",
      "off-hr",
      "onb-form",
      "src-review",
      "src-nocv",
      "asm-invited",
      "rev-review",
    ],
  },
  "rec-pick-1": {
    slots: [
      ...rep("src-review", 3),
      "src-low",
      "src-nocv",
      "src-rejected",
      ...rep("short-sent", 2),
      ...rep("asm-invited", 2),
      "rev-review",
      "iv-booking",
      "ivd-decide",
      "off-sent",
      "src-review",
      "short-sent",
      "asm-progress",
      "rev-review",
    ],
  },
  "rec-ar-1": { slots: ["src-review", "src-low", "short-sent"], imports: 2 },
  "rec-merch-1": { slots: ["src-review", "src-low", "short-sent"] },
  "rec-sew-1": {
    slots: [
      ...rep("src-rejected", 4),
      ...rep("asm-rejected", 2),
      ...rep("rev-rejected", 3),
      ...rep("ivd-rejected", 2),
      ...rep("onb-done", 2),
    ],
  },
  "rec-qc-1": {
    slots: [
      ...rep("src-rejected", 3),
      ...rep("rev-rejected", 3),
      ...rep("ivd-rejected", 2),
      "onb-done",
    ],
  },
};

const STAGE_OF: Record<string, Stage> = {
  src: "sourced",
  short: "shortlisted",
  asm: "assessment",
  rev: "assessment-review",
  iv: "interview-scheduled",
  ivd: "interviewed",
  off: "offer",
  onb: "onboarding",
};
const STAGE_INDEX: Record<Stage, number> = {
  sourced: 0,
  shortlisted: 1,
  assessment: 2,
  "assessment-review": 3,
  "interview-scheduled": 4,
  interviewed: 5,
  offer: 6,
  onboarding: 7,
};

let seq = 0;
export const nextCandidateId = () => `cand-${String(++seq).padStart(3, "0")}`;
let tokenSeq = 0;
/** Opaque, URL-safe token for a candidate-facing link. */
export function seedToken(): string {
  tokenSeq++;
  return `${rng.int(0x10000000, 0x7fffffff).toString(36)}${tokenSeq.toString(36)}`;
}

const REJECT_NOTES: Partial<Record<Stage, string[]>> = {
  sourced: [
    "No relevant experience for this role.",
    "Lives too far from the site for shift work.",
    "Expected salary well above the band.",
  ],
  assessment: ["Did not complete the assessment within 5 days."],
  "assessment-review": [
    "Answers stayed general, no real examples.",
    "Weak on quality checks compared to other candidates.",
    "Candidate withdrew after the assessment.",
  ],
  interviewed: [
    "AI interview review flagged gaps in core duties, agreed.",
    "Accepted another offer before ours.",
  ],
};

/** Moment `stepsBack` steps (hours) before `stageAt`, never before applying. */
function between(a: string, b: string, f: number): string {
  const ta = new Date(a).getTime();
  const tb = new Date(b).getTime();
  return new Date(ta + (tb - ta) * f).toISOString();
}

function buildCandidate(
  rec: Recruitment,
  slot: Slot,
  idx: number,
  total: number,
  source: Source = "jobstreet",
): Candidate {
  const [prefix, variant] = [slot.split("-")[0]!, slot.slice(slot.indexOf("-") + 1)];
  const stage = STAGE_OF[prefix]!;
  const closed = rec.status === "closed";
  const created = new Date(rec.createdAt).getTime();
  const runEnd = closed
    ? new Date(rec.closedAt!).getTime() - 5 * 86_400_000
    : Date.now() - 3_600_000;
  // A run opened today only has candidates from the SBP Database search at launch.
  const runStart = Math.min(created + 26 * 3_600_000, Math.max(created + 60_000, runEnd - 60_000));
  // Later stages applied earlier.
  const stageFrac = 1 - STAGE_INDEX[stage] / 8;
  const jitter = rng.next() * 0.25;
  const appliedTs =
    runStart +
    (runEnd - runStart) * Math.max(0.02, Math.min(0.98, stageFrac * 0.85 - jitter + 0.1));
  const appliedAt = new Date(
    variant === "new" ? Date.now() - rng.int(2, 9) * 3_600_000 : appliedTs,
  ).toISOString();
  const id = nextCandidateId();
  const c = makeApplicant(rng, rec, id, appliedAt, source, { hasCv: variant !== "nocv" });
  const endTs = closed
    ? new Date(rec.closedAt!).getTime() - 86_400_000
    : Date.now() - rng.int(1, 20) * 3_600_000;
  const stageAt = new Date(
    Math.max(new Date(appliedAt).getTime() + 3_600_000, endTs - rng.int(0, 3) * 86_400_000),
  ).toISOString();
  const t = (f: number) => between(appliedAt, stageAt, f);

  // AI CV match: shortlisted and beyond scored 70+, sourced below.
  const idxStage = STAGE_INDEX[stage];
  let score: number;
  if (variant === "nocv") score = 0;
  else if (idxStage >= 1 || (stage === "sourced" && variant === "rejected" && rng.chance(0.2)))
    score = rng.int(71, 94);
  else if (variant === "low" || variant === "rejected") score = rng.int(31, 52);
  else score = rng.int(54, 69);
  if (variant !== "nocv") c.cvMatch = cvMatchFor(c, score, t(0.02), rec.branchId);
  c.stage = stage;
  c.stageAt = stageAt;
  if (variant === "new") c.firstOpenedAt = null;
  else c.firstOpenedAt = t(0.05);

  const ent = entityById(rec.entityId)!;
  if (idxStage >= 1) {
    const sentAt = t(0.12);
    const submitted = idxStage >= 2;
    c.intake = {
      status: submitted ? "submitted" : "sent",
      token: seedToken(),
      message: intakeMessage(c, ent.legalName, "x"),
      sentAt,
      openedAt: submitted ? t(0.2) : null,
      submittedAt: submitted ? t(0.25) : null,
      answers: submitted ? answersFromProfile(c) : [],
    };
    c.intake.message = intakeMessage(c, ent.legalName, c.intake.token);
    if (variant === "new" && stage === "shortlisted") c.firstOpenedAt = null;
  }
  if (idxStage >= 2) {
    const completed = idxStage >= 3 || variant === "rejected";
    const qs = assessmentQuestions(c.positionId);
    const res = assessmentResult(c, score - rng.int(0, 12));
    const doneAt = t(0.5);
    c.assessment = {
      status: completed ? "completed" : variant === "progress" ? "in-progress" : "not-started",
      token: seedToken(),
      brief: assessmentBrief(c.positionId),
      invite: { status: "sent", sentAt: t(0.27), attempts: 1 },
      openedAt: completed || variant === "progress" ? t(0.4) : null,
      startedAt: completed || variant === "progress" ? t(0.42) : null,
      completedAt: completed && stage !== "assessment" ? doneAt : null,
      answers:
        completed && stage !== "assessment"
          ? qs.map((q, i) => ({
              index: i,
              question: q,
              url: `/files/recruitment-answer/${c.id}-${i}`,
              durationSec: rng.int(55, 118),
              recordedAt: doneAt,
              method: "camera" as const,
            }))
          : [],
      scores: null,
      summary: null,
      tags: [],
      composite: null,
      recommendation: null,
    };
    if (stage === "assessment" && variant === "rejected") {
      c.assessment.status = "not-started";
      c.assessment.openedAt = null;
      c.assessment.startedAt = null;
    }
    if (c.assessment.completedAt) Object.assign(c.assessment, res);
  }
  if (idxStage >= 4) {
    const fmt = rng.chance(0.5) ? "online" : "offline";
    const br = branchById(rec.branchId)!;
    const hasInvite = variant !== "invite";
    if (hasInvite) {
      const booked = variant !== "booking";
      const startsAt =
        stage === "interview-scheduled"
          ? at(rng.int(1, 4), rng.pick([9, 10, 13, 14, 15]))
          : t(0.75);
      c.interview = {
        status: booked ? "scheduled" : "awaiting-booking",
        bookingLink: `https://calendar.app.google/sbp-${rec.branchId.replace("br-", "")}-interview`,
        format: fmt,
        location: fmt === "online" ? "Google Meet" : `${br.name}, ${br.address}`,
        invitedAt: t(0.62),
        startsAt: booked ? startsAt : null,
        meetLink:
          booked && fmt === "online"
            ? `https://meet.google.com/${seedToken().slice(0, 3)}-${seedToken().slice(0, 4)}-${seedToken().slice(0, 3)}`
            : null,
        completedAt: idxStage >= 5 ? t(0.78) : null,
        review: null,
      };
      if (idxStage >= 5) {
        const review = interviewReviewFor(c, rec.branchId, t(0.8));
        if (variant === "decide-reject" || (variant === "rejected" && rng.chance(0.6))) {
          review.verdict = "reject";
          review.approvedSalary = null;
          review.summary = `${c.name.split(" ")[0]} couldn't give concrete examples for the core duties and was unsure about the shift pattern. Not a fit for this opening.`;
        } else if (review.verdict === "reject") {
          const band = salaryBand(c.positionId, rec.branchId);
          review.verdict = "pass";
          review.approvedSalary = round50k(
            Math.min(Math.max(c.expectedSalary ?? band.min, band.min), band.max),
          );
          review.summary = `${c.name.split(" ")[0]} gave practical, specific answers and fits the team's way of working. Approved at ${review.approvedSalary.toLocaleString("id-ID")} rupiah a month.`;
        }
        c.interview.review = review;
      }
    }
  }
  if (idxStage >= 6) {
    const terms = employmentTerms(c.positionId);
    const salary =
      c.interview?.review?.approvedSalary ?? salaryBand(c.positionId, rec.branchId).min;
    const sent = variant !== "hr";
    const signed = idxStage >= 7;
    c.offer = {
      status: signed ? "signed" : sent ? "sent" : "awaiting-hr",
      salary,
      ...terms,
      startDate: offerStartDate(c, t(0.85)),
      feedback: null,
      revision: 1,
      token: seedToken(),
      draftedAt: t(0.86),
      sentAt: sent ? t(0.9) : null,
      openedAt: signed ? t(0.92) : null,
      signedAt: signed ? t(0.95) : null,
      signature: signed ? { name: c.name, imageUrl: null } : null,
    };
    if (closed && signed)
      c.offer.startDate = ymd(new Date(new Date(rec.closedAt!).getTime() - 2 * 86_400_000));
  }
  if (idxStage >= 7) {
    const done = variant === "done";
    const mid = variant === "mid";
    const submitted = done || mid || rng.chance(0.5);
    c.onboarding = {
      formSent: true,
      formToken: seedToken(),
      formSentAt: t(0.96),
      formOpenedAt: submitted ? t(0.97) : null,
      formSubmittedAt: submitted ? t(0.98) : null,
      formAnswers: submitted ? onboardingAnswersFor(c) : {},
      documents: submitted
        ? [
            {
              key: "ktp",
              fileName: `KTP_${c.name.split(" ")[0]}.jpg`,
              url: `/docs/recruitment-doc/${c.id}-ktp`,
            },
            {
              key: "kk",
              fileName: `KK_${c.name.split(" ")[0]}.pdf`,
              url: `/docs/recruitment-doc/${c.id}-kk`,
            },
          ]
        : [],
      profileCreated: done,
      workEmail: done ? workEmailFor(c.name) : null,
      employeeId: null,
      employeeNumber: null,
      assets:
        mid || done
          ? defaultAssets(c.positionId)
          : { uniform: [], idCard: [], apd: [], laptop: [] },
      assetsDone: mid || done,
      welcomeSent: done,
      completedAt: done ? stageAt : null,
    };
  }

  // Rejected in stage.
  if (variant === "rejected") {
    c.excluded = true;
    c.rejectedAt = stageAt;
    c.rejectionFeedback = rng.pick(REJECT_NOTES[stage] ?? REJECT_NOTES.sourced!);
    // A few recent rejections without an email can still be undone.
    const recent = !closed && idx % 3 === 0;
    c.rejectionEmailSentAt = recent ? null : stageAt;
  }
  void total;
  return c;
}

export function onboardingAnswersFor(c: Candidate): Record<string, string> {
  const r = createRng(c.id.length * 7919 + c.name.length);
  const prov =
    c.city?.startsWith("Kabupaten Bekasi") || c.city === "Kota Bekasi"
      ? "32"
      : c.city?.includes("Tangerang")
        ? "36"
        : "31";
  const bd = c.birthDate ?? "1998-01-01";
  const [y, m, d] = bd.split("-");
  const dd = c.gender === "female" ? String(Number(d) + 40) : d!;
  return {
    nik: `${prov}${pad(r.int(1, 20))}${pad(r.int(1, 30))}${dd}${m}${y!.slice(2)}${r.digits(4)}`,
    birthPlace: r.pick([
      "Jakarta",
      "Bekasi",
      "Tangerang",
      "Bogor",
      "Cirebon",
      "Medan",
      "Semarang",
      "Brebes",
    ]),
    birthDate: bd,
    maritalStatus: r.chance(0.4) ? "Married" : "Single",
    religion: r.weighted([
      ["Islam", 8],
      ["Kristen", 2],
      ["Katolik", 1],
      ["Buddha", 1],
    ] as const),
    bloodType: r.pick(["A", "B", "O", "AB"]),
    address: `Jl. ${r.pick(["Melati", "Kenanga", "Mawar", "Anggrek", "Flamboyan", "Cempaka"])} No. ${r.int(2, 88)}, ${c.area ?? ""}, ${c.city ?? ""}`,
    children: "0",
    emergencyName: `${r.pick(F_FIRST)} ${c.name.split(" ").slice(-1)[0]}`,
    emergencyRelation: r.pick(["Parent", "Sibling", "Spouse"]),
    emergencyPhone: phoneNumber(r),
    bankName: r.pick(["BCA", "Mandiri", "BRI", "BNI"]),
    accountNumber: r.digits(10),
    npwp: r.chance(0.5)
      ? `${r.digits(2)}.${r.digits(3)}.${r.digits(3)}.${r.digits(1)}-${r.digits(3)}.000`
      : "",
    bpjsKesehatan: r.chance(0.6) ? `000${r.digits(10)}` : "",
    bpjsKetenagakerjaan: "",
  };
}

const year = (iso: string) => iso.slice(0, 4);

/** How a profile in a run's SBP Database share first got into the database. */
function originFor(positionId: string, sourcedAt: string): DatabaseOrigin {
  const recordedAt = new Date(
    new Date(sourcedAt).getTime() - rng.int(90, 640) * 86_400_000,
  ).toISOString();
  if (rng.chance(0.25))
    return {
      kind: "csv-import",
      label: "CSV import, Database_kandidat_2025.csv",
      recordedAt,
    };
  const role = positionById(rng.pick([positionId, positionId, ...relatedPositions(positionId)]));
  return {
    kind: "past-applicant",
    label: `Past applicant, ${role?.name ?? "SBP Group"} ${year(recordedAt)}`,
    recordedAt,
  };
}

for (const rec of recruitments) {
  const plan = PLAN[rec.id] ?? { slots: [] };
  const searchesDatabase = rec.platforms.includes("database");
  // Until the JobStreet ad goes live, every candidate comes from the SBP Database.
  const onlyDatabase = !rec.ad.liveAt;
  plan.slots.forEach((slot, i) => {
    const fromDatabase = searchesDatabase && (onlyDatabase || i % 4 === 2);
    const c = buildCandidate(
      rec,
      slot,
      i,
      plan.slots.length,
      fromDatabase ? "database" : "jobstreet",
    );
    if (fromDatabase) {
      c.databaseOrigin = originFor(rec.positionId, c.appliedAt);
      if (c.intake) {
        const ent = entityById(rec.entityId)!;
        c.intake.message = intakeMessage(c, ent.legalName, c.intake.token);
      }
    }
    candidates.push(c);
  });
  // Profiles from the November CSV import, pulled in by the SBP Database search.
  for (let i = 0; i < (plan.imports ?? 0); i++) {
    const c = buildCandidate(rec, i === 0 ? "src-review" : "src-low", i, 1, "database");
    c.importFile = "Database_kandidat_Nov.csv";
    c.databaseOrigin = {
      kind: "csv-import",
      label: "CSV import, Database_kandidat_Nov.csv",
      recordedAt: at(-rng.int(25, 40), 10),
    };
    candidates.push(c);
  }
  if (searchesDatabase) {
    const pulled = candidates
      .filter((c) => c.recruitmentId === rec.id && c.source === "database")
      .map((c) => c.appliedAt)
      .sort();
    rec.lastDatabaseSyncAt = pulled[pulled.length - 1] ?? rec.createdAt;
  }
}

// ── SBP Database pool ──────────────────────────────────────────────────────
// Past applicants who were never hired, kept on file and not in any active
// recruitment. Opening a run or syncing the SBP Database pulls from here.
const PAST_APPLICANTS: [string, string, number][] = [
  ["pos-sewing", "br-cikarang", 6],
  ["pos-qc", "br-cikupa", 5],
  ["pos-picker", "br-kapuk", 5],
  ["pos-ecom-spec", "br-asemka", 4],
  ["pos-ar", "br-asemka", 4],
  ["pos-merch", "br-asemka", 4],
  ["pos-operator", "br-cikupa", 2],
  ["pos-forklift", "br-kapuk", 2],
  ["pos-ecom-cs", "br-asemka", 1],
  ["pos-graphic", "br-asemka", 1],
];
for (const [positionId, branchId, n] of PAST_APPLICANTS) {
  const pos = positionById(positionId)!;
  for (let i = 0; i < n; i++) {
    const recordedAt = at(-rng.int(45, 620), rng.pick([9, 10, 13, 15]));
    const c = makeApplicant(
      rng,
      { id: "", positionId, role: pos.name, branchId },
      nextCandidateId(),
      recordedAt,
      "database",
      { hasCv: rng.chance(0.85) },
    );
    c.recruitmentId = null;
    c.databaseOrigin = {
      kind: "past-applicant",
      label: `Past applicant, ${pos.name} ${year(recordedAt)}`,
      recordedAt,
    };
    candidates.push(c);
  }
}

// Former staff who left on good terms and are open to coming back.
const POOL_FORMER = new Set(["pos-sewing", "pos-picker", "pos-assembly", "pos-operator"]);
employees
  .filter((e) => !e.active && e.resignDate && POOL_FORMER.has(e.positionId))
  .filter((e) => !/termin|dismiss|misconduct|sp ?3/i.test(e.resignReason ?? ""))
  .filter(
    (e) => new Date(e.resignDate!).getTime() - new Date(e.joinDate).getTime() > 180 * 86_400_000,
  )
  .filter((e, i, all) => all.slice(0, i).filter((x) => x.positionId === e.positionId).length < 2)
  .forEach((e) => {
    const pos = positionById(e.positionId)!;
    const c = makeApplicant(
      rng,
      { id: "", positionId: e.positionId, role: pos.name, branchId: e.branchId },
      nextCandidateId(),
      `${e.resignDate}T10:00:00.000Z`,
      "database",
    );
    const years = Math.max(
      1,
      Math.round(
        (new Date(e.resignDate!).getTime() - new Date(e.joinDate).getTime()) / (365 * 86_400_000),
      ),
    );
    Object.assign(c, {
      recruitmentId: null,
      name: e.fullName,
      gender: e.gender === "Female" ? "female" : "male",
      birthDate: e.birthDate,
      phone: e.phone,
      employmentStatus: "Open to work",
      currentRole: pos.name,
      currentCompany: entityById(e.entityId)?.legalName ?? null,
      yearsExperience: years,
      cv: {
        fileName: `CV_${e.fullName.replace(/\s+/g, "_")}.pdf`,
        url: `/docs/recruitment-cv/${c.id}`,
      },
      databaseOrigin: {
        kind: "former-employee",
        label:
          year(e.joinDate) === year(e.resignDate!)
            ? `Former employee, ${pos.name} ${year(e.joinDate)}`
            : `Former employee, ${pos.name} ${year(e.joinDate)} to ${year(e.resignDate!)}`,
        recordedAt: `${e.resignDate}T10:00:00.000Z`,
      },
    } satisfies Partial<Candidate>);
    c.email = emailFor(rng, c.name);
    candidates.push(c);
  });

// Talent pool: imported profiles not attached to a run yet.
const POOL_ROLES: [string, string][] = [
  ["pos-sewing", "br-cikarang"],
  ["pos-picker", "br-kapuk"],
  ["pos-qc", "br-cikupa"],
  ["pos-ecom-spec", "br-asemka"],
  ["pos-graphic", "br-asemka"],
];
POOL_ROLES.forEach(([positionId, branchId], i) => {
  const pos = positionById(positionId)!;
  const c = makeApplicant(
    rng,
    { id: "", positionId, role: pos.name, branchId },
    nextCandidateId(),
    at(-rng.int(20, 60), 10),
    "import",
    { hasCv: i % 2 === 0 },
  );
  c.recruitmentId = null;
  c.importFile = "Database_kandidat_2026.csv";
  candidates.push(c);
});

// ── LinkedIn engagement ────────────────────────────────────────────────────
const HEADLINES = [
  "Sewing operator at a garment factory",
  "Fresh graduate, Universitas Tarumanagara",
  "Admin staff | Open to work",
  "Digital marketing enthusiast",
  "Finance & accounting, 3 years",
  "HR Business Partner",
  "Looking for new opportunities",
  null,
];
const QUESTIONS: [string, string][] = [
  [
    "Is this open for fresh graduates?",
    "Hi {first}, yes. Fresh graduates are welcome to apply through the link in the post.",
  ],
  [
    "Interested! How do I apply?",
    "Thanks {first}! Apply through the link in the post. It takes about five minutes.",
  ],
  [
    "Is there a shuttle from Tangerang?",
    "Hi {first}, there's a shuttle from the main areas near the site. Details come with the intake form.",
  ],
  [
    "What are the working hours?",
    "Hi {first}, Monday to Friday 08:00 to 17:00, with some Saturdays. Apply through the link to see the details.",
  ],
  [
    "Can I send my CV by email instead?",
    "Hi {first}, please apply through the link in the post so we receive your CV and answers together.",
  ],
  ["Interested", "Thanks {first}! Apply through the link in the post and we'll get back to you."],
];

/** Builds a deterministic engagement snapshot for a post live for `hours`. */
export function buildEngagement(
  r: ReturnType<typeof createRng>,
  rec: Pick<Recruitment, "role">,
  postedAt: string,
  hours: number,
  applied: number,
): LinkedInEngagement {
  const days = hours / 24;
  const impressions = Math.round(180 + days * r.int(260, 420) + applied * 60);
  const clicks = Math.max(applied * 3, Math.round(impressions * (0.025 + r.next() * 0.02)));
  const reactionTotal = Math.max(3, Math.round(impressions * (0.012 + r.next() * 0.01)));
  const commentCount = Math.min(
    QUESTIONS.length + 2,
    Math.max(1, Math.round(days * 0.8) + r.int(1, 3)),
  );
  const comments: LinkedInComment[] = [];
  const start = new Date(postedAt).getTime();
  for (let i = 0; i < commentCount; i++) {
    const female = r.chance(0.5);
    const name = `${r.pick(female ? F_FIRST : M_FIRST)} ${r.pick(LASTS)}`;
    const [text, reply] = QUESTIONS[i % QUESTIONS.length]!;
    const createdAt = new Date(
      start + ((i + 1) / (commentCount + 1)) * hours * 3_600_000,
    ).toISOString();
    comments.push({
      id: `${rec.role.slice(0, 3).toLowerCase()}-c${i + 1}`,
      author: { name, headline: r.pick(HEADLINES) },
      text,
      createdAt,
      reply: {
        status: "replied",
        text: reply.replace("{first}", name.split(" ")[0]!),
        createdAt: new Date(new Date(createdAt).getTime() + r.int(2, 9) * 60_000).toISOString(),
      },
    });
  }
  comments.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const like = Math.round(reactionTotal * 0.6);
  const praise = Math.round(reactionTotal * 0.2);
  const support = Math.round(reactionTotal * 0.12);
  return {
    updatedAt: minutesAgo(r.int(3, 20)),
    stats: {
      impressions,
      uniqueImpressions: Math.round(impressions * 0.72),
      clicks,
      reactions: reactionTotal,
      comments: comments.length,
      reposts: r.int(0, Math.max(1, Math.round(days))),
    },
    reactions: [
      { type: "LIKE" as const, count: like },
      { type: "PRAISE" as const, count: praise },
      { type: "APPRECIATION" as const, count: support },
      { type: "INTEREST" as const, count: Math.max(0, reactionTotal - like - praise - support) },
    ].filter((x) => x.count > 0),
    comments,
  };
}

/** A LinkedIn profile link for a candidate's name. */
export function linkedInProfile(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z ]/g, "")
    .trim()
    .replace(/\s+/g, "-");
  return `https://www.linkedin.com/in/${slug}-${(hashStr(name) % 9000) + 1000}`;
}

// LinkedIn applicants: every third candidate on a run with a live LinkedIn
// post applied through the post's link. Reassigned after the fact so the
// other seeded data stays the same.
for (const rec of recruitments) {
  if (!rec.linkedin?.postedAt) continue;
  const postedAt = rec.linkedin.postedAt;
  candidates
    .filter((c) => c.recruitmentId === rec.id && !c.importFile && c.appliedAt >= postedAt)
    .filter((c) => c.source === "jobstreet" || (!rec.ad.liveAt && c.source === "database"))
    .forEach((c, i) => {
      if (i % 3 !== 1) return;
      c.source = "linkedin";
      c.databaseOrigin = null;
      c.linkedinUrl = linkedInProfile(c.name);
      if (c.intake)
        c.intake.message = intakeMessage(c, entityById(rec.entityId)!.legalName, c.intake.token);
    });
  const li = candidates
    .filter((c) => c.recruitmentId === rec.id && c.source === "linkedin")
    .map((c) => c.appliedAt)
    .sort();
  rec.lastLinkedInSyncAt = li[li.length - 1] ?? null;
}

// Threads applicants: every fourth JobStreet applicant on a run with a live
// Threads post applied through its link instead.
const THREADS_COMMENTS: [string, string][] = [
  ["dimas.prtm", "Masih buka kak? Lokasinya di mana ya"],
  ["rina_aulia", "Info gaji berapa kak?"],
  ["bagus.setiawan_", "Sudah daftar lewat link ya kak 🙏"],
  ["yuni.kartika", "Lulusan SMK bisa daftar?"],
  ["arya.wijaya21", "Shift malam ada kak?"],
];
for (const rec of recruitments) {
  if (!rec.threads?.postedAt) continue;
  const postedAt = rec.threads.postedAt;
  candidates
    .filter((c) => c.recruitmentId === rec.id && !c.importFile && c.appliedAt >= postedAt)
    .filter((c) => c.source === "jobstreet")
    .forEach((c, i) => {
      if (i % 4 !== 2) return;
      c.source = "threads";
      if (c.intake)
        c.intake.message = intakeMessage(c, entityById(rec.entityId)!.legalName, c.intake.token);
    });
  const th = candidates
    .filter((c) => c.recruitmentId === rec.id && c.source === "threads")
    .map((c) => c.appliedAt)
    .sort();
  rec.lastThreadsSyncAt = th[th.length - 1] ?? null;
  const start = new Date(postedAt).getTime();
  const span = Date.now() - start;
  rec.threadsComments = THREADS_COMMENTS.map(([username, text], i) => ({
    username,
    text,
    postedAt: new Date(start + ((i + 1) / (THREADS_COMMENTS.length + 1)) * span).toISOString(),
  })).reverse();
}

// Ecommurz profiles: on runs that search Ecommurz, a few JobStreet applicants
// are recast as Ecommurz finds (name and LinkedIn link only) at different stages.
for (const rec of recruitments) {
  if (!rec.platforms.includes("ecommurz")) continue;
  const pool = candidates.filter(
    (c) => c.recruitmentId === rec.id && c.source === "jobstreet" && !c.excluded,
  );
  const sourced = pool.filter((c) => c.stage === "sourced").slice(0, 2);
  const shortlisted = pool.find((c) => c.stage === "shortlisted" && c.intake?.status === "sent");
  const assessed = pool.find((c) => c.stage === "assessment");
  for (const c of sourced) {
    asEcommurzProfile(c);
    c.firstOpenedAt = null;
  }
  if (shortlisted) {
    const keepIntake = shortlisted.intake!;
    asEcommurzProfile(shortlisted);
    keepIntake.sentAt = null;
    keepIntake.openedAt = null;
    keepIntake.message = intakeMessage(
      shortlisted,
      entityById(rec.entityId)!.legalName,
      keepIntake.token,
    );
  }
  if (assessed) {
    // Filled in the intake form, so their contact details and CV are on file now.
    assessed.source = "ecommurz";
    assessed.linkedinUrl = linkedInProfile(assessed.name);
  }
  const found = [...sourced, shortlisted, assessed].filter(Boolean).map((c) => c!.appliedAt);
  rec.lastEcommurzSyncAt = found.sort().reverse()[0] ?? rec.createdAt;
}

function asEcommurzProfile(c: Candidate) {
  c.source = "ecommurz";
  c.linkedinUrl = linkedInProfile(c.name);
  c.email = null;
  c.phone = null;
  c.cv = null;
  c.cvMatch = null;
  c.currentSalary = null;
  c.expectedSalary = null;
  c.expectedJoin = null;
  c.birthDate = null;
  c.databaseOrigin = null;
}

// JobStreet ad stats follow the applicants each live run received.
for (const rec of recruitments) {
  if (!rec.ad.liveAt) continue;
  const n = candidates.filter((c) => c.recruitmentId === rec.id && c.source === "jobstreet").length;
  const liveDays = Math.round((Date.now() - new Date(rec.ad.liveAt).getTime()) / 86_400_000);
  rec.ad.stats = stats(rec.status === "closed" ? 14 : liveDays, n, rec.status === "closed");
}

// LinkedIn engagement on live posts, from its own random stream.
for (const rec of recruitments) {
  const post = rec.linkedin;
  if (!post?.postedAt) continue;
  const applied = candidates.filter(
    (c) => c.recruitmentId === rec.id && c.source === "linkedin",
  ).length;
  const hours = Math.max(1, (Date.now() - new Date(post.postedAt).getTime()) / 3_600_000);
  post.engagement = buildEngagement(createRng(hashStr(rec.id)), rec, post.postedAt, hours, applied);
}

// ── Activity log ───────────────────────────────────────────────────────────
let actSeq = 0;
function act(
  atIso: string,
  title: string,
  detail: string,
  recId: string | null,
  candId: string | null,
) {
  activity.push({
    id: `act-${++actSeq}`,
    at: atIso,
    title,
    detail,
    recruitmentId: recId,
    candidateId: candId,
  });
}
for (const rec of recruitments.filter((r) => r.status === "open")) {
  act(
    rec.createdAt,
    "Recruitment opened",
    `${rec.role}, ${branchById(rec.branchId)!.name}`,
    rec.id,
    null,
  );
  if (rec.threads?.status === "awaiting-approval")
    act(
      minutesAgo(35),
      "Generated Threads post",
      `${rec.role}, awaiting your approval`,
      rec.id,
      null,
    );
  if (rec.threads?.postedAt)
    act(rec.threads.postedAt, "Published Threads post", rec.role, rec.id, null);
  if (rec.lastEcommurzSyncAt)
    act(rec.lastEcommurzSyncAt, "Synced Ecommurz", `${rec.role}, profiles found`, rec.id, null);
  if (rec.linkedin?.status === "awaiting-approval")
    act(
      minutesAgo(50),
      "Generated LinkedIn post",
      `${rec.role}, awaiting your approval`,
      rec.id,
      null,
    );
  if (rec.linkedin?.postedAt)
    act(rec.linkedin.postedAt, "Published LinkedIn post", rec.role, rec.id, null);
  if (rec.lastLinkedInSyncAt) {
    const n = candidates.filter(
      (c) => c.recruitmentId === rec.id && c.source === "linkedin",
    ).length;
    act(
      rec.lastLinkedInSyncAt,
      "Synced LinkedIn applicants",
      `${rec.role}, ${n} applied through the post`,
      rec.id,
      null,
    );
  }
  if (rec.ad.status === "in-review")
    act(
      rec.ad.submittedAt!,
      "Posted to JobStreet",
      `${rec.role}, submitted for review`,
      rec.id,
      null,
    );
  if (rec.ad.liveAt) act(rec.ad.liveAt, "JobStreet post live", rec.role, rec.id, null);
  if (rec.lastDatabaseSyncAt) {
    const n = candidates.filter(
      (c) => c.recruitmentId === rec.id && c.source === "database",
    ).length;
    act(
      rec.lastDatabaseSyncAt,
      "Synced SBP Database",
      `${rec.role}, ${n} new candidate${n === 1 ? "" : "s"}`,
      rec.id,
      null,
    );
  }
  if (rec.lastSyncAt) {
    const n = candidates.filter((c) => c.recruitmentId === rec.id && c.stage === "sourced").length;
    act(
      rec.lastSyncAt,
      "Synced JobStreet applicants",
      `${rec.role}, ${n} in Sourced`,
      rec.id,
      null,
    );
  }
}
for (const c of candidates.filter((x) => x.recruitmentId && !x.excluded)) {
  const recOpen = recruitments.find((r) => r.id === c.recruitmentId)?.status === "open";
  if (!recOpen) continue;
  const label = `${c.name}, ${c.appliedFor}`;
  if (c.stage === "shortlisted" && c.intake?.sentAt)
    act(c.intake.sentAt, "Sent welcome message and intake form", label, c.recruitmentId, c.id);
  if (c.stage === "assessment" && c.assessment?.invite.sentAt)
    act(c.assessment.invite.sentAt, "Sent assessment invite", label, c.recruitmentId, c.id);
  if (c.stage === "interview-scheduled" && c.interview?.startsAt)
    act(c.interview.invitedAt, "Interview booked", label, c.recruitmentId, c.id);
  if (c.stage === "offer" && c.offer?.draftedAt)
    act(c.offer.draftedAt, "Offer letter drafted", label, c.recruitmentId, c.id);
  if (c.stage === "onboarding" && c.offer?.signedAt)
    act(c.offer.signedAt, "Offer signed", label, c.recruitmentId, c.id);
}
for (const c of candidates.filter((x) => x.excluded && x.rejectedAt).slice(0, 6)) {
  act(c.rejectedAt!, "Candidate rejected", `${c.name}, ${c.appliedFor}`, c.recruitmentId, c.id);
}
activity.sort((a, b) => b.at.localeCompare(a.at));
