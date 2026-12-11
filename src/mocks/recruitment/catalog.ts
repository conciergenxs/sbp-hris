/**
 * Role knowledge the AI works from: what each SBP role does, what it needs,
 * the JobStreet ad and LinkedIn post it drafts, the intake questions, the assessment
 * questions, and the text it writes at each step (CV match, assessment
 * summary, interview review, messages).
 */
import {
  branchById,
  departmentById,
  entityById,
  levelById,
  positionById,
  type JobPosition,
} from "@/mocks/data/company";
import { fmtDate, idr } from "@/lib/format";
import type {
  AssessmentScores,
  AssetList,
  Candidate,
  CvMatch,
  IntakeQuestion,
  InterviewReview,
  JobStreetAd,
  OnboardingQuestion,
  Recruitment,
  ScreeningQuestion,
} from "./types";

export type RoleKind = "production" | "warehouse" | "office";

export interface RoleProfile {
  kind: RoleKind;
  intro: string;
  duties: string[];
  requirements: string[];
  skills: string[];
  ratingSkill: string;
  previousRoles: string[];
}

const PRODUCTION_DEPTS = new Set(["dep-prod", "dep-qc", "dep-mnt", "dep-ppic"]);
const WAREHOUSE_DEPTS = new Set(["dep-wh", "dep-log"]);

const SPECIFIC: Record<string, Omit<RoleProfile, "kind">> = {
  "pos-sewing": {
    intro:
      "Join the sewing lines at our garment plant, producing apparel for SBP Group's retail and wholesale brands.",
    duties: [
      "Operate single-needle, overlock and bartack machines on assigned operations",
      "Meet hourly output targets while keeping stitch quality within spec",
      "Check your own pieces and flag defects to the line leader early",
      "Keep your machine clean and report breakdowns to maintenance",
    ],
    requirements: [
      "At least 1 year as a sewing operator in a garment factory",
      "Comfortable with single-needle and overlock machines",
      "Willing to work Saturdays and meet line targets",
      "Minimum SMP, SMA/SMK preferred",
    ],
    skills: ["Single-needle", "Overlock", "Bartack", "Line balancing", "5S", "Reading spec sheets"],
    ratingSkill: "sewing speed and stitch quality",
    previousRoles: ["Sewing Operator", "Operator Jahit", "Garment Operator", "Helper Sewing"],
  },
  "pos-qc": {
    intro:
      "Keep our accessories and display products right first time, inspecting finished goods before they leave the factory.",
    duties: [
      "Inspect incoming materials and finished goods against AQL sampling plans",
      "Record defects and raise non-conformance reports",
      "Work with line leaders on the root cause of repeat defects",
      "Keep inspection records audit-ready",
    ],
    requirements: [
      "At least 1 year in quality control or inspection in manufacturing",
      "Understands AQL sampling and basic measuring tools",
      "Careful, consistent and comfortable writing reports",
      "SMA/SMK, D3 preferred",
    ],
    skills: ["AQL sampling", "Caliper and gauges", "Defect reporting", "5S", "ISO 9001", "Excel"],
    ratingSkill: "eye for detail when inspecting products",
    previousRoles: ["QC Inspector", "Quality Checker", "QC Line", "Inspector"],
  },
  "pos-picker": {
    intro:
      "Pick and pack orders for SBP Group's stores and marketplace customers at Gudang Asemka.",
    duties: [
      "Pick orders accurately with a handheld scanner",
      "Pack and label parcels for stores and marketplace couriers",
      "Keep pick faces tidy and replenished",
      "Hit daily order cut-offs with your shift team",
    ],
    requirements: [
      "Experience in a warehouse or fulfilment center is a plus",
      "Physically fit and comfortable on your feet all shift",
      "Willing to work Saturdays and overtime when needed",
      "Minimum SMA/SMK",
    ],
    skills: ["Handheld scanner", "Picking", "Packing", "Stock counting", "WMS", "FIFO"],
    ratingSkill: "speed and accuracy when picking orders",
    previousRoles: ["Picker", "Packer", "Warehouse Helper", "Admin Gudang"],
  },
  "pos-ecom-spec": {
    intro:
      "Grow SBP Group's brands on Shopee, Tokopedia, TikTok Shop and Lazada, from listings to campaigns.",
    duties: [
      "Manage product listings, pricing and stock across marketplaces",
      "Plan and run campaigns for twin dates and payday sales",
      "Read store analytics and report weekly performance",
      "Work with content and warehouse teams so campaigns ship on time",
    ],
    requirements: [
      "At least 2 years handling marketplace stores for a consumer brand",
      "Hands-on with Shopee Seller Center and TikTok Shop",
      "Comfortable with spreadsheets and campaign numbers",
      "S1 in any field",
    ],
    skills: [
      "Shopee Seller Center",
      "TikTok Shop",
      "Tokopedia",
      "Campaign planning",
      "Excel",
      "Ads management",
    ],
    ratingSkill: "marketplace campaign planning",
    previousRoles: ["Marketplace Specialist", "E-commerce Staff", "Online Store Admin"],
  },
  "pos-ar": {
    intro:
      "Keep cash flowing for SBP Group's wholesale business, from invoices to collections and reconciliation.",
    duties: [
      "Issue invoices and tax invoices for wholesale customers",
      "Follow up on overdue receivables and record collections",
      "Reconcile customer accounts and bank receipts each month",
      "Prepare aging reports for the finance manager",
    ],
    requirements: [
      "At least 1 year in accounts receivable or billing",
      "Understands e-Faktur and basic VAT",
      "Strong with Excel, ERP experience is a plus",
      "D3 or S1 in Accounting",
    ],
    skills: ["Invoicing", "e-Faktur", "Collections", "Bank reconciliation", "Excel", "ERP"],
    ratingSkill: "accounts receivable and reconciliation",
    previousRoles: ["AR Staff", "Billing Staff", "Finance Admin", "Accounting Staff"],
  },
  "pos-merch": {
    intro:
      "Bring new product ranges to life, working between designers, factories and SBP Group's sales channels.",
    duties: [
      "Plan ranges and order quantities with the sales team",
      "Follow fit approvals and production timelines with our factories",
      "Track costing, margins and sell-through per collection",
      "Coordinate photo shoots and product data for launch",
    ],
    requirements: [
      "At least 2 years in merchandising for fashion or accessories",
      "Organised, with a feel for product and margins",
      "Comfortable with Excel and costing sheets",
      "S1 in any field",
    ],
    skills: [
      "Range planning",
      "Costing",
      "Fit and swatch follow-up",
      "Excel",
      "Vendor follow-up",
      "Trend research",
    ],
    ratingSkill: "range planning and product costing",
    previousRoles: ["Merchandiser", "Junior Merchandiser", "Product Admin"],
  },
};

const GENERIC: Record<RoleKind, Omit<RoleProfile, "kind" | "intro">> = {
  production: {
    duties: [
      "Run your station safely and to the shift's output target",
      "Check quality at every step and report defects early",
      "Follow 5S and the plant's safety rules",
      "Support the line leader during changeovers",
    ],
    requirements: [
      "Experience in a factory is a plus",
      "Willing to work Saturdays and overtime when needed",
      "Careful, disciplined and a good team player",
      "Minimum SMA/SMK",
    ],
    skills: ["5S", "Machine operation", "Quality checks", "Safety procedures", "Line targets"],
    ratingSkill: "factory floor experience",
    previousRoles: ["Production Operator", "Factory Helper", "Operator"],
  },
  warehouse: {
    duties: [
      "Receive, store and dispatch goods accurately",
      "Keep stock records right in the warehouse system",
      "Follow FIFO and the site's safety rules",
      "Meet daily dispatch cut-offs with your shift team",
    ],
    requirements: [
      "Experience in a warehouse is a plus",
      "Willing to work Saturdays and overtime when needed",
      "Careful with counts and paperwork",
      "Minimum SMA/SMK",
    ],
    skills: ["WMS", "Stock counting", "FIFO", "Handheld scanner", "Dispatch"],
    ratingSkill: "warehouse operations",
    previousRoles: ["Warehouse Staff", "Admin Gudang", "Helper"],
  },
  office: {
    duties: [
      "Own the day-to-day work of the team and deliver on time",
      "Work with colleagues across SBP Group's companies",
      "Keep records and reports accurate and up to date",
      "Suggest improvements to how the team works",
    ],
    requirements: [
      "Relevant experience in a similar role",
      "Strong with Excel and Google Workspace",
      "Clear communicator in Bahasa Indonesia and English",
      "D3 or S1 in a related field",
    ],
    skills: ["Excel", "Google Workspace", "Reporting", "Stakeholder management", "ERP"],
    ratingSkill: "experience in this kind of role",
    previousRoles: ["Staff", "Admin", "Officer"],
  },
};

export function roleKind(position: Pick<JobPosition, "id" | "departmentId">): RoleKind {
  if (position.id === "pos-merch") return "office";
  if (PRODUCTION_DEPTS.has(position.departmentId)) return "production";
  if (WAREHOUSE_DEPTS.has(position.departmentId)) return "warehouse";
  if (position.id === "pos-driver") return "warehouse";
  return "office";
}

export function roleProfile(positionId: string): RoleProfile {
  const pos = positionById(positionId);
  const kind = pos ? roleKind(pos) : "office";
  const specific = SPECIFIC[positionId];
  if (specific) return { kind, ...specific };
  const dept = pos ? departmentById(pos.departmentId)?.name : null;
  return {
    kind,
    intro: `Join the ${dept ?? "SBP Group"} team and help SBP Group run better every day.`,
    ...GENERIC[kind],
  };
}

/**
 * Roles whose people can usually step into each other's work. The SBP
 * Database matches a recruitment against the same role first, then these.
 */
const ROLE_FAMILIES: string[][] = [
  ["pos-sewing", "pos-operator", "pos-assembly", "pos-plating", "pos-line-lead"],
  ["pos-qc", "pos-qc-spv", "pos-sewing", "pos-line-lead"],
  ["pos-picker", "pos-forklift", "pos-wh-admin", "pos-dispatch"],
  ["pos-ecom-spec", "pos-ecom-cs", "pos-live", "pos-sales-admin"],
  ["pos-content", "pos-graphic", "pos-live"],
  ["pos-ar", "pos-ap", "pos-cashier", "pos-tax"],
  ["pos-merch", "pos-designer", "pos-buyer"],
  ["pos-hr-staff", "pos-recruiter", "pos-ga-staff"],
  ["pos-it-sup", "pos-it-sys"],
  ["pos-sales-exec", "pos-sales-admin", "pos-sales-spv"],
  ["pos-ppic", "pos-wh-admin"],
];

/** Positions related to `positionId`, not including itself. */
export function relatedPositions(positionId: string): string[] {
  const out = new Set<string>();
  for (const fam of ROLE_FAMILIES) if (fam.includes(positionId)) fam.forEach((p) => out.add(p));
  out.delete(positionId);
  return [...out];
}

// ── Pay ────────────────────────────────────────────────────────────────────
export function salaryBand(positionId: string, branchId: string): { min: number; max: number } {
  const pos = positionById(positionId);
  const level = pos ? levelById(pos.levelId) : null;
  const umk = branchById(branchId)?.umk ?? 5_500_000;
  const min = Math.max(level?.salaryMin ?? umk, umk);
  const max = Math.max(level?.salaryMax ?? min, min + 400_000);
  return { min: round50k(min), max: round50k(max) };
}

export const round50k = (n: number) => Math.round(n / 50_000) * 50_000;

export function employmentTerms(positionId: string): {
  employmentType: "Contract (PKWT)" | "Permanent";
  contractMonths: number | null;
  probationMonths: number;
} {
  const pos = positionById(positionId);
  const kind = pos ? roleKind(pos) : "office";
  const rank = pos ? (levelById(pos.levelId)?.rank ?? 7) : 7;
  if (kind !== "office" || rank >= 8)
    return { employmentType: "Contract (PKWT)", contractMonths: 12, probationMonths: 0 };
  return { employmentType: "Permanent", contractMonths: null, probationMonths: 3 };
}

// ── JobStreet ad ───────────────────────────────────────────────────────────
function benefitsFor(rec: Pick<Recruitment, "positionId" | "branchId">, kind: RoleKind): string[] {
  const br = branchById(rec.branchId);
  const terms = employmentTerms(rec.positionId);
  const out = [
    "BPJS Kesehatan and BPJS Ketenagakerjaan from your first day",
    "THR and annual leave from day one of your contract",
  ];
  if (kind === "production")
    out.push(`Shift and attendance allowances, plus free meals at ${br?.name ?? "the plant"}`);
  else if (kind === "warehouse")
    out.push("Shift allowance, meal allowance and overtime paid by the hour");
  else out.push("Meal and transport allowance, plus a yearly learning budget");
  out.push(
    terms.employmentType === "Permanent"
      ? `Permanent role after a ${terms.probationMonths}-month probation`
      : "PKWT 12 months, with the chance of a permanent role",
  );
  return out;
}

const PROVINCE: Record<string, string> = {
  "Jakarta Barat": "Jakarta Raya",
  "Jakarta Utara": "Jakarta Raya",
  "Kabupaten Tangerang": "Banten",
  "Kabupaten Bekasi": "Jawa Barat",
};

/** JobStreet classification and sub-classification for a role. */
const CLASSIFICATION: Record<string, [string, string]> = {
  "pos-sewing": ["Manufacturing, Transport & Logistics", "Machine Operators"],
  "pos-qc": ["Manufacturing, Transport & Logistics", "Quality Assurance & Control"],
  "pos-picker": ["Manufacturing, Transport & Logistics", "Pickers & Packers"],
  "pos-ecom-spec": ["Marketing & Communications", "Digital & Search Marketing"],
  "pos-ar": ["Accounting", "Accounts Receivable/Credit Control"],
  "pos-merch": ["Retail & Consumer Products", "Merchandisers"],
};
const CLASSIFICATION_BY_KIND: Record<RoleKind, [string, string]> = {
  production: ["Manufacturing, Transport & Logistics", "Production, Planning & Scheduling"],
  warehouse: ["Manufacturing, Transport & Logistics", "Warehousing, Storage & Distribution"],
  office: ["Administration & Office Support", "Administrative Assistants"],
};

/** Classifications HR can pick on the JobStreet form. */
export const JOBSTREET_CLASSIFICATIONS: Record<string, string[]> = {
  Accounting: [
    "Accounts Receivable/Credit Control",
    "Accounts Payable",
    "Taxation",
    "Bookkeeping & Small Practice Accounting",
  ],
  "Administration & Office Support": [
    "Administrative Assistants",
    "Data Entry & Word Processing",
    "Receptionists",
  ],
  "Design & Architecture": ["Graphic Design", "Fashion & Textile Design"],
  "Manufacturing, Transport & Logistics": [
    "Machine Operators",
    "Pickers & Packers",
    "Production, Planning & Scheduling",
    "Quality Assurance & Control",
    "Warehousing, Storage & Distribution",
  ],
  "Marketing & Communications": ["Digital & Search Marketing", "Marketing Communications"],
  "Retail & Consumer Products": ["Merchandisers", "Buying", "Retail Assistants"],
};

export function jobStreetLocation(branchId: string): string {
  const br = branchById(branchId);
  if (!br) return "Jakarta Raya";
  return `${br.city.replace("Kabupaten ", "")}, ${PROVINCE[br.city] ?? "Jakarta Raya"}`;
}

/**
 * The JobStreet ad AI fills in from the role when a recruitment opens, in
 * JobStreet's own fields. HR checks it and posts.
 */
export function draftAd(
  rec: Pick<Recruitment, "positionId" | "branchId" | "entityId" | "role">,
): Omit<
  JobStreetAd,
  "status" | "editedAt" | "jobStreetId" | "url" | "submittedAt" | "liveAt" | "expiresAt" | "stats"
> {
  const profile = roleProfile(rec.positionId);
  const br = branchById(rec.branchId);
  const ent = entityById(rec.entityId);
  const band = salaryBand(rec.positionId, rec.branchId);
  const terms = employmentTerms(rec.positionId);
  const benefits = benefitsFor(rec, profile.kind);
  const [classification, subClassification] =
    CLASSIFICATION[rec.positionId] ?? CLASSIFICATION_BY_KIND[profile.kind];
  const bullets = (items: string[]) => items.map((i) => `• ${i}`).join("\n");
  const description = [
    `${ent?.legalName ?? "SBP Group"} is hiring a ${rec.role} at ${br?.name ?? "our site"}. ${profile.intro}`,
    "",
    "What you'll do",
    bullets(profile.duties),
    "",
    "What we're looking for",
    bullets(profile.requirements),
    "",
    "What we offer",
    bullets(benefits),
  ].join("\n");
  const questions: ScreeningQuestion[] = [
    {
      question: `How many years of experience do you have as a ${rec.role}?`,
      options: ["None", "Less than 1 year", "1 to 2 years", "3 years or more"],
      preferred: profile.kind === "office" ? "1 to 2 years" : "Less than 1 year",
    },
    {
      question: `Can you start work at ${br?.name ?? "our site"} within a month?`,
      options: ["Yes", "No"],
      preferred: "Yes",
    },
  ];
  if (profile.kind !== "office")
    questions.push({
      question: "Are you willing to work in shifts, including Saturdays?",
      options: ["Yes", "No"],
      preferred: "Yes",
    });
  return {
    title: rec.role,
    location: jobStreetLocation(rec.branchId),
    classification,
    subClassification,
    workType: terms.employmentType === "Permanent" ? "Full time" : "Contract/Temp",
    workArrangement: "On-site",
    payMin: band.min,
    payMax: band.max,
    showPay: true,
    payDescription:
      profile.kind === "office"
        ? "Plus meal and transport allowance"
        : "Plus shift allowance and paid overtime",
    adType: profile.kind === "office" ? "branded" : "basic",
    summary: `${profile.intro.split(".")[0]}. ${terms.employmentType === "Permanent" ? "Permanent role" : "PKWT 12 months"} at ${br?.name ?? "SBP Group"}.`,
    description,
    sellingPoints: [
      "BPJS Kesehatan and Ketenagakerjaan from day one",
      profile.kind === "office" ? "Meal and transport allowance" : "Shuttle from nearby areas",
      terms.employmentType === "Permanent"
        ? "Permanent after probation"
        : "Chance of a permanent role",
    ],
    questions,
  };
}

/** The AI-drafted LinkedIn post, with the application link at the end. */
export function draftLinkedInPost(
  rec: Pick<Recruitment, "positionId" | "branchId" | "entityId" | "role">,
  revision: number,
  feedback: string | null,
  applyUrl: string,
): string {
  const profile = roleProfile(rec.positionId);
  const br = branchById(rec.branchId);
  const ent = entityById(rec.entityId);
  const terms = employmentTerms(rec.positionId);
  const fb = (feedback ?? "").toLowerCase();
  const shorter = /short|concise|ringkas|too long/.test(fb);
  const bahasa = /bahasa|indonesian|indonesia/.test(fb);
  const duties = profile.duties.slice(0, shorter ? 2 : 3);
  const reqs = profile.requirements.slice(0, shorter ? 2 : 3);
  const where = `${br?.name ?? "SBP Group"}, ${br?.city.replace("Kabupaten ", "") ?? "Jakarta"}`;
  const openers = [
    `We're hiring: ${rec.role} at ${where}`,
    `Join ${ent?.legalName ?? "SBP Group"} as our next ${rec.role}`,
    `Looking for your next step as a ${rec.role}? We're hiring at ${where}.`,
  ];
  const bullets = (items: string[]) => items.map((i) => `• ${i}`).join("\n");
  let content = bahasa
    ? [
        `${ent?.legalName ?? "SBP Group"} membuka lowongan ${rec.role} di ${where}.`,
        "",
        "Tanggung jawab",
        bullets(duties),
        "",
        "Kualifikasi",
        bullets(reqs),
        "",
        `${terms.employmentType === "Permanent" ? "Karyawan tetap" : "PKWT 12 bulan"}, BPJS sejak hari pertama.`,
        "",
        `Lamar lewat link ini: ${applyUrl}`,
        "",
        "#lowongankerja #SBPGroup",
      ]
    : [
        openers[revision % openers.length]!,
        "",
        profile.intro,
        "",
        "What you'll do",
        bullets(duties),
        "",
        "What we're looking for",
        bullets(reqs),
        "",
        `${terms.employmentType === "Permanent" ? "Permanent role" : "PKWT 12 months"}, BPJS from your first day.`,
        "",
        `Apply here: ${applyUrl}`,
        "",
        "#hiring #lowongankerja #SBPGroup",
      ];
  if (feedback && !shorter && !bahasa) {
    const i = content.indexOf("");
    content = [
      ...content.slice(0, i + 1),
      feedback.replace(/\.$/, "") + ".",
      "",
      ...content.slice(i + 1),
    ];
  }
  return content.join("\n");
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Wraps text into lines of at most `max` characters. */
function wrap(text: string, max: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const w of text.split(" ")) {
    if ((line + " " + w).trim().length > max) {
      out.push(line.trim());
      line = w;
    } else line += " " + w;
  }
  if (line.trim()) out.push(line.trim());
  return out;
}

/** The post's images: a hiring card and a what-we-offer card, in SBP colours. */
export function linkedInPosters(
  rec: Pick<Recruitment, "positionId" | "branchId" | "entityId" | "role">,
): string[] {
  const br = branchById(rec.branchId);
  const ent = entityById(rec.entityId);
  const profile = roleProfile(rec.positionId);
  const benefits = benefitsFor(rec, profile.kind).slice(0, 4);
  const defs = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#652761"/><stop offset="0.65" stop-color="#8a1f6e"/><stop offset="1" stop-color="#EC008B"/></linearGradient></defs>`;
  const font = `font-family="Helvetica, Arial, sans-serif"`;
  const role = wrap(rec.role, 18)
    .map(
      (l, i) =>
        `<text x="72" y="${330 + i * 78}" font-size="68" font-weight="700" fill="#fff">${esc(l)}</text>`,
    )
    .join("");
  const hiring = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080" ${font}>${defs}<rect width="1080" height="1080" fill="url(#g)"/><circle cx="980" cy="90" r="240" fill="#F3B719" opacity="0.18"/><circle cx="90" cy="1010" r="170" fill="#EC008B" opacity="0.35"/><text x="72" y="120" font-size="34" font-weight="700" fill="#fff">SBP Group</text><rect x="72" y="190" width="250" height="56" rx="28" fill="#F3B719"/><text x="197" y="228" font-size="28" font-weight="700" fill="#3b1238" text-anchor="middle">We're hiring</text>${role}<text x="72" y="${430 + Math.max(0, wrap(rec.role, 18).length - 1) * 78}" font-size="32" fill="#fff" opacity="0.85">${esc(ent?.legalName ?? "SBP Group")}</text><text x="72" y="${480 + Math.max(0, wrap(rec.role, 18).length - 1) * 78}" font-size="32" fill="#fff" opacity="0.85">${esc(br?.name ?? "")}, ${esc(br?.city.replace("Kabupaten ", "") ?? "")}</text><text x="72" y="980" font-size="30" fill="#fff" opacity="0.9">Apply at ${CAREERS_HOST}</text></svg>`;
  const items = benefits
    .map(
      (b, i) =>
        wrap(b, 34)
          .map(
            (l, j) =>
              `<text x="${j ? 140 : 140}" y="${330 + i * 150 + j * 44}" font-size="36" fill="#fff">${esc(l)}</text>`,
          )
          .join("") + `<circle cx="100" cy="${318 + i * 150}" r="12" fill="#F3B719"/>`,
    )
    .join("");
  const offer = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080" ${font}>${defs}<rect width="1080" height="1080" fill="url(#g)"/><circle cx="1000" cy="1000" r="220" fill="#F3B719" opacity="0.16"/><text x="72" y="120" font-size="34" font-weight="700" fill="#fff">SBP Group</text><text x="72" y="230" font-size="60" font-weight="700" fill="#fff">What we offer</text>${items}<text x="72" y="980" font-size="30" fill="#fff" opacity="0.9">${esc(rec.role)}, apply at ${CAREERS_HOST}</text></svg>`;
  return [hiring, offer].map(
    (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
  );
}

/** The short, casual Threads post, with the application link. */
export function draftThreadsPost(
  rec: Pick<Recruitment, "positionId" | "branchId" | "role">,
  revision: number,
  feedback: string | null,
  applyUrl: string,
): string {
  const br = branchById(rec.branchId);
  const terms = employmentTerms(rec.positionId);
  const where = br?.name ?? "SBP Group";
  const fb = (feedback ?? "").toLowerCase();
  const english = /english|inggris/.test(fb);
  const openers = english
    ? [
        `We're hiring a ${rec.role} at ${where}!`,
        `Looking for work near ${br?.city.replace("Kabupaten ", "") ?? "Jakarta"}? We're hiring a ${rec.role}.`,
      ]
    : [
        `Lagi buka lowongan ${rec.role} di ${where} nih!`,
        `Cari kerja di sekitar ${br?.city.replace("Kabupaten ", "") ?? "Jakarta"}? SBP Group lagi butuh ${rec.role}.`,
      ];
  const perks = english
    ? `${terms.employmentType === "Permanent" ? "Permanent role" : "PKWT 12 months"}, BPJS from day one.`
    : `${terms.employmentType === "Permanent" ? "Karyawan tetap" : "Kontrak 12 bulan"}, BPJS dari hari pertama.`;
  const lines = [
    openers[revision % openers.length]!,
    perks,
    feedback && !english ? feedback.replace(/\.$/, "") + "." : null,
    "",
    english ? `Apply here: ${applyUrl}` : `Daftar di sini: ${applyUrl}`,
  ].filter((l) => l !== null);
  return lines.join("\n");
}

/** The public application link in a run's Threads post. */
export const threadsApplyUrl = (recId: string) => `${CAREERS_HOST}/jobs/${recId}?via=threads`;

/** The public application link in a run's LinkedIn post. */
export const linkedInApplyUrl = (recId: string) => `${CAREERS_HOST}/jobs/${recId}`;

// ── Intake form ────────────────────────────────────────────────────────────
export function intakeQuestions(positionId: string): IntakeQuestion[] {
  const p = roleProfile(positionId);
  const role = positionById(positionId)?.name ?? "this role";
  const qs: Omit<IntakeQuestion, "index">[] = [
    {
      label: "Full name, as on your KTP",
      type: "title",
      required: true,
      options: [],
      mapsTo: "name",
    },
    { label: "Email address", type: "email", required: true, options: [], mapsTo: "email" },
    {
      label: "Upload a recent photo",
      type: "files",
      required: true,
      options: [],
      help: "A clear, front-facing photo. JPG or PNG.",
      mapsTo: "photo",
    },
    {
      label: "Highest education",
      type: "select",
      required: true,
      options: ["SMP", "SMA/SMK", "D3", "S1", "S2"],
    },
    {
      label: `Years of experience as ${role} or similar`,
      type: "number",
      required: true,
      options: [],
      placeholder: "0",
    },
    {
      label: `How would you rate your ${p.ratingSkill}?`,
      type: "rating",
      required: true,
      options: [],
      help: "1 is beginner, 10 is expert.",
    },
    {
      label: "Which of these have you worked with?",
      type: "multi_select",
      required: false,
      options: p.skills,
    },
    p.kind === "office"
      ? {
          label: "Preferred working arrangement",
          type: "select",
          required: true,
          options: ["On-site", "Hybrid"],
        }
      : {
          label: "Are you willing to work overtime when needed?",
          type: "select",
          required: true,
          options: ["Yes", "Weekdays only", "No"],
        },
    {
      label: "Tell us about your most relevant work experience",
      type: "rich_text",
      required: true,
      options: [],
      placeholder: "Where you worked, what you did, and what you're proud of.",
    },
    ...(p.kind === "office"
      ? [
          {
            label: "LinkedIn or portfolio link",
            type: "url" as const,
            required: false,
            options: [],
            placeholder: "https://",
          },
        ]
      : []),
    {
      label: "I can start working on",
      type: "date",
      required: true,
      options: [],
      mapsTo: "expectedJoin",
    },
  ];
  return qs.map((q, index) => ({ ...q, index }));
}

/** Core fields no role question asks; the intake form asks these itself. */
export const INTAKE_CORE_FIELDS = [
  "birthDate",
  "phone",
  "city",
  "currentSalary",
  "expectedSalary",
  "cv",
] as const;

// ── Assessment ─────────────────────────────────────────────────────────────
export const ASSESSMENT_QUESTIONS: Record<RoleKind, string[]> = {
  production: [
    "Walk us through how you check your own work before it goes to the next station.",
    "Your line is behind target an hour before the shift ends. What do you do?",
    "Tell us about a time you followed a safety rule even though it slowed you down.",
  ],
  warehouse: [
    "How do you make sure you pick the right item and quantity when orders are busy?",
    "A delivery has to leave in 30 minutes and two orders are still missing items. What do you do?",
    "Tell us about a time you spotted a safety risk at work. What did you do about it?",
  ],
  office: [
    "Tell us about a piece of work where the numbers changed your plan. What did you do?",
    "A colleague from another SBP company asks for something outside your scope late on a Friday. Walk us through your response.",
    "What is one thing you learned in the last three months, and how did you use it?",
  ],
};

export const ANSWER_SECONDS = 120;

export function assessmentQuestions(positionId: string): string[] {
  return ASSESSMENT_QUESTIONS[roleProfile(positionId).kind];
}

export function assessmentBrief(positionId: string): string {
  const kind = roleProfile(positionId).kind;
  const topic =
    kind === "production"
      ? "quality, line targets and safety"
      : kind === "warehouse"
        ? "accuracy, deadlines and safety"
        : "problem solving, collaboration and learning";
  return `Three recorded video questions on ${topic}, 2 minutes each, served one at a time. The candidate can re-record before saving each answer.`;
}

// ── AI text ────────────────────────────────────────────────────────────────
/** Small deterministic hash so generated text is stable per candidate. */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const pickN = <T>(items: T[], n: number, seed: number): T[] => {
  const out: T[] = [];
  for (let i = 0; i < items.length && out.length < n; i++) {
    const item = items[(seed + i * 3) % items.length]!;
    if (!out.includes(item)) out.push(item);
  }
  return out;
};

export function cvMatchFor(
  c: Candidate,
  score: number,
  at: string,
  branchId = "br-asemka",
): CvMatch {
  const p = roleProfile(c.positionId);
  const h = hash(c.id + c.name);
  const first = c.name.split(" ")[0];
  const exp =
    c.yearsExperience > 0
      ? `${c.yearsExperience} year${c.yearsExperience === 1 ? "" : "s"} as ${c.currentRole ?? p.previousRoles[0]}`
      : "no direct work experience yet";
  const strong = score >= 70;
  const summary = strong
    ? `${first} brings ${exp}${c.currentCompany ? ` at ${c.currentCompany}` : ""} and covers most of the ${c.appliedFor} requirements.`
    : score >= 50
      ? `${first} has ${exp} and partly matches the ${c.appliedFor} requirements. Worth a closer look at the gaps.`
      : `${first} has ${exp}. The CV shows few of the core ${c.appliedFor} requirements.`;
  const strengths = pickN(
    [
      ...c.skills.slice(0, 3).map((s) => `Hands-on with ${s}`),
      c.yearsExperience >= 2
        ? `${c.yearsExperience} years of relevant experience`
        : "Quick learner, recent training",
      c.area ? `Lives in ${c.area}, a short commute to the site` : "Available to start soon",
      `${c.education} education meets the requirement`,
    ],
    strong ? 3 : score >= 50 ? 2 : 1,
    h,
  );
  const gaps = pickN(
    [
      `No ${p.skills[(h + 2) % p.skills.length]} experience on the CV`,
      c.yearsExperience < 1 ? "Less experience than the role asks for" : "Gaps between recent jobs",
      c.expectedSalary && c.expectedSalary > salaryBand(c.positionId, branchId).max
        ? "Expected salary is above the band"
        : "No references listed",
      p.kind === "office" ? "English level not clear from the CV" : "Shift availability not stated",
    ],
    strong ? 1 : 2,
    h + 1,
  );
  return { score, summary, strengths, gaps, analyzedAt: at };
}

export function assessmentResult(
  c: Candidate,
  base: number,
): {
  scores: AssessmentScores;
  summary: string;
  tags: string[];
  composite: number;
  recommendation: string;
} {
  const h = hash(c.id);
  const clamp = (n: number) => Math.max(35, Math.min(97, Math.round(n)));
  const scores = {
    technical: clamp(base + ((h % 13) - 5)),
    problemSolving: clamp(base + (((h >> 4) % 15) - 8)),
    communication: clamp(base + (((h >> 8) % 17) - 6)),
  };
  const composite = Math.round(
    scores.technical * 0.4 + scores.problemSolving * 0.3 + scores.communication * 0.3,
  );
  const first = c.name.split(" ")[0];
  const p = roleProfile(c.positionId);
  const best =
    scores.technical >= scores.problemSolving && scores.technical >= scores.communication
      ? "technical"
      : scores.problemSolving >= scores.communication
        ? "problemSolving"
        : "communication";
  const bestText = {
    technical: `clear, practical answers on ${p.kind === "office" ? "the work itself" : "quality and procedures"}`,
    problemSolving: "a calm, step-by-step way of handling pressure",
    communication: "clear and confident communication",
  }[best];
  const summary =
    composite >= 75
      ? `${first} gave ${bestText}. Answers were specific, with real examples from past work. Strong fit for an interview.`
      : composite >= 60
        ? `${first} showed ${bestText}, but some answers stayed general. Probe for concrete examples in the interview.`
        : `${first}'s answers were short and general. ${best === "communication" ? "Communication was clear" : "Some practical knowledge showed"}, but the examples didn't match the role well.`;
  const tagPool = {
    production: [
      "Safety-minded",
      "Detail-oriented",
      "Target-driven",
      "Team player",
      "Needs coaching",
    ],
    warehouse: ["Accurate", "Works fast", "Safety-minded", "Team player", "Needs coaching"],
    office: ["Analytical", "Clear communicator", "Organised", "Proactive", "Needs coaching"],
  }[p.kind];
  const tags = composite >= 60 ? pickN(tagPool.slice(0, 4), 3, h) : [tagPool[4]!, tagPool[h % 4]!];
  const recommendation =
    composite >= 80
      ? "Strong match, recommend interview"
      : composite >= 65
        ? "Recommend interview"
        : "Borderline, review the answers";
  return { scores, summary, tags, composite, recommendation };
}

export function interviewReviewFor(c: Candidate, branchId: string, at: string): InterviewReview {
  const composite = c.assessment?.composite ?? c.cvMatch?.score ?? 65;
  const h = hash(`${c.id}-iv`);
  const pass = composite + ((h % 11) - 4) >= 62;
  const first = c.name.split(" ")[0];
  const band = salaryBand(c.positionId, branchId);
  const ask = c.expectedSalary ?? band.min;
  const approved = round50k(Math.min(Math.max(ask, band.min), band.max));
  const summary = pass
    ? `${first} answered the role questions with concrete examples and fits how the team works. ${
        ask > band.max
          ? `The ask of ${idr(ask)} is above the band, so the approved salary is capped at ${idr(approved)}.`
          : `The ask of ${idr(ask)} sits within the band, approved at ${idr(approved)}.`
      }`
    : `${first} struggled with the practical questions and couldn't give examples for the core duties of the ${c.appliedFor} role. Not a fit for this opening.`;
  return {
    verdict: pass ? "pass" : "reject",
    summary,
    approvedSalary: pass ? approved : null,
    reviewedAt: at,
  };
}

// ── Messages ───────────────────────────────────────────────────────────────
export const CAREERS_HOST = "karir.sbpgroup.id";

export function intakeMessage(
  c: Pick<Candidate, "name" | "appliedFor"> & Partial<Pick<Candidate, "source" | "databaseOrigin">>,
  entityName: string,
  token: string,
) {
  const first = c.name.split(" ")[0];
  if (c.source === "database") {
    const past =
      c.databaseOrigin?.kind === "former-employee"
        ? "you worked with SBP Group before"
        : c.databaseOrigin?.kind === "past-applicant"
          ? "you applied to SBP Group before"
          : "your profile is in our candidate database";
    return `Hi ${first}, ${past}, and we're now hiring a ${c.appliedFor} at ${entityName}. Your profile is a strong match, so we'd like to invite you to apply.

Please apply with your own application link. Once you submit it, we'll email you a link to a short video assessment: ${CAREERS_HOST}/apply/${token}

SBP Group Talent Acquisition`;
  }
  if (c.source === "ecommurz")
    return `Hi ${first}, hope you're well. We're hiring a ${c.appliedFor} at ${entityName} and your profile caught our attention, so I wanted to share the opening in case it interests you.

If it does, you can apply here. It takes about five minutes: ${CAREERS_HOST}/apply/${token}

SBP Group Talent Acquisition`;
  const via =
    c.source === "threads"
      ? " through Threads"
      : c.source === "linkedin"
        ? " through LinkedIn"
        : c.source === "jobstreet"
          ? " through JobStreet"
          : "";
  return `Hi ${first}, thank you for applying for ${c.appliedFor} at ${entityName}${via}. Your profile is a strong match and we'd like to get to know you better.

Please fill in this short intake form. Once you submit it, we'll email you a link to a short video assessment: ${CAREERS_HOST}/apply/${token}

SBP Group Talent Acquisition`;
}

export function workEmailFor(name: string): string {
  const parts = name
    .toLowerCase()
    .replace(/[^a-z ]/g, "")
    .split(" ")
    .filter(Boolean);
  return `${parts[0]}.${parts[parts.length - 1]}@sbpgroup.id`;
}

// ── Onboarding ─────────────────────────────────────────────────────────────
export const ONBOARDING_QUESTIONS: OnboardingQuestion[] = [
  {
    key: "nik",
    section: "Personal details",
    label: "NIK (from your KTP)",
    type: "text",
    required: true,
    placeholder: "16 digits",
  },
  {
    key: "birthPlace",
    section: "Personal details",
    label: "Place of birth",
    type: "text",
    required: true,
  },
  {
    key: "birthDate",
    section: "Personal details",
    label: "Date of birth",
    type: "date",
    required: true,
  },
  {
    key: "maritalStatus",
    section: "Personal details",
    label: "Marital status",
    type: "select",
    options: ["Single", "Married", "Divorced", "Widowed"],
    required: true,
  },
  {
    key: "religion",
    section: "Personal details",
    label: "Religion",
    type: "select",
    options: ["Islam", "Kristen", "Katolik", "Hindu", "Buddha", "Konghucu"],
    required: true,
  },
  {
    key: "bloodType",
    section: "Personal details",
    label: "Blood type",
    type: "select",
    options: ["A", "B", "AB", "O", "Not sure"],
    required: false,
  },
  {
    key: "address",
    section: "Personal details",
    label: "Address as on your KTP",
    type: "text",
    required: true,
  },
  {
    key: "children",
    section: "Family and emergency contact",
    label: "Number of children",
    type: "number",
    required: true,
  },
  {
    key: "emergencyName",
    section: "Family and emergency contact",
    label: "Emergency contact name",
    type: "text",
    required: true,
  },
  {
    key: "emergencyRelation",
    section: "Family and emergency contact",
    label: "Relationship",
    type: "select",
    options: ["Spouse", "Parent", "Sibling", "Child", "Relative"],
    required: true,
  },
  {
    key: "emergencyPhone",
    section: "Family and emergency contact",
    label: "Emergency contact phone",
    type: "text",
    required: true,
  },
  {
    key: "bankName",
    section: "Bank and tax",
    label: "Bank for your salary",
    type: "select",
    options: ["BCA", "Mandiri", "BRI", "BNI", "CIMB Niaga"],
    required: true,
  },
  {
    key: "accountNumber",
    section: "Bank and tax",
    label: "Account number",
    type: "text",
    required: true,
  },
  {
    key: "npwp",
    section: "Bank and tax",
    label: "NPWP number",
    type: "text",
    required: false,
    help: "Leave empty if you don't have one yet.",
  },
  {
    key: "bpjsKesehatan",
    section: "BPJS",
    label: "BPJS Kesehatan number",
    type: "text",
    required: false,
    help: "If you already have one.",
  },
  {
    key: "bpjsKetenagakerjaan",
    section: "BPJS",
    label: "BPJS Ketenagakerjaan number",
    type: "text",
    required: false,
    help: "If you already have one.",
  },
];

export function defaultAssets(positionId: string): AssetList {
  const kind = roleProfile(positionId).kind;
  return {
    uniform: kind === "office" ? ["Polo shirt (2)"] : ["Work uniform (2 sets)"],
    idCard: ["Employee ID card with access"],
    apd:
      kind === "production"
        ? ["Safety shoes", "Mask", "Ear plugs"]
        : kind === "warehouse"
          ? ["Safety shoes", "Safety vest", "Gloves"]
          : [],
    laptop: kind === "office" ? ["Laptop with SBP accounts"] : [],
  };
}

export function offerStartDate(c: Pick<Candidate, "expectedJoin">, fromIso: string): string {
  const min = new Date(fromIso);
  min.setDate(min.getDate() + 14);
  const join = c.expectedJoin ? new Date(c.expectedJoin) : min;
  const d = join > min ? join : min;
  if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function offerLetterLines(
  c: Candidate,
  rec: Recruitment | undefined,
): { heading?: string; lines: string[] }[] {
  const o = c.offer!;
  const ent = rec ? entityById(rec.entityId) : null;
  const br = rec ? branchById(rec.branchId) : null;
  const dept = rec ? departmentById(rec.departmentId) : null;
  const kind = roleProfile(c.positionId).kind;
  const meal = kind === "office" ? 750_000 : 600_000;
  const transport = kind === "office" ? 500_000 : 350_000;
  const sections: { heading?: string; lines: string[] }[] = [
    {
      lines: [
        `Dear ${c.name},`,
        "",
        `We are pleased to offer you the position of ${c.appliedFor} at ${ent?.legalName ?? "SBP Group"}, based at ${br?.name ?? "our site"} (${br?.address ?? ""}).`,
        `This letter sets out the main terms of your employment.${o.revision > 1 ? ` Revision ${o.revision}.` : ""}`,
      ],
    },
    {
      heading: "Position",
      lines: [
        `Job title: ${c.appliedFor}`,
        `Department: ${dept?.name ?? "-"}`,
        `Employment: ${o.employmentType}${o.contractMonths ? `, ${o.contractMonths} months` : ""}${o.probationMonths ? `, ${o.probationMonths}-month probation` : ""}`,
        `Start date: ${fmtDate(o.startDate)}`,
      ],
    },
    {
      heading: "Pay and benefits",
      lines: [
        `Basic salary: ${idr(o.salary)} per month`,
        `Meal allowance: ${idr(meal)} per month`,
        `Transport allowance: ${idr(transport)} per month`,
        "THR: one month's salary, paid before Idul Fitri, pro rata in the first year",
        "BPJS Kesehatan and BPJS Ketenagakerjaan (JHT, JKK, JKM, JP) from your start date",
        "PPh 21 is withheld by the company under the TER method",
      ],
    },
    {
      heading: "Working time",
      lines: [
        kind === "office"
          ? "Monday to Friday, 08.30 to 17.30"
          : "Monday to Friday 07.30 to 15.30 and Saturday 07.30 to 12.30, 40 hours a week, overtime paid under PP 35/2021",
        "12 days of annual leave a year, accrued from your start date",
      ],
    },
  ];
  if (o.feedback) {
    sections.push({ heading: "Additional terms", lines: [o.feedback] });
  }
  sections.push({
    heading: "Acceptance",
    lines: o.signedAt
      ? [
          `Signed electronically by ${o.signature?.name ?? c.name} on ${fmtDate(o.signedAt)}.`,
          "This signed copy is the binding agreement between both parties.",
        ]
      : [
          "Please review, sign and return this letter within 7 days.",
          "",
          "For the company: Human Capital, SBP Group",
          "Candidate signature: ______________________",
        ],
  });
  return sections;
}
