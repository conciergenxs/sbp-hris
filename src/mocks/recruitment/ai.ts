/**
 * The recruitment AI: CV match scoring with per-requirement evidence, job
 * ad writing, offer letter drafting and interview summaries. Everything is
 * derived from the job and candidate records, so the explanations always
 * agree with the data shown next to them.
 */
import { branchById, entityById, positionById } from "@/mocks/data/company";
import { employeeById, people } from "@/mocks/data/employees";
import { idr, fmtDate } from "@/lib/format";
import { FAMILIES, benefitsFor, type FamilyProfile } from "./library";

/** Lowercases the first letter for mid-sentence use, unless the word is an acronym ("SMK", "5S"). */
const lf = (s: string) => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
import type {
  AiMatch,
  Candidate,
  EducationLevel,
  Interview,
  Job,
  MatchFactor,
  Offer,
  Requirement,
  RequirementCheck,
  RoleFamily,
  VideoAnswer,
} from "./types";

const EDU_RANK: Record<EducationLevel, number> = { "SMA/SMK": 1, D3: 2, S1: 3, S2: 4 };

function clamp(n: number, lo = 0, hi = 100) {
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const WEIGHTS: Record<"production" | "office", Record<MatchFactor["key"], number>> = {
  production: { experience: 25, education: 10, skills: 30, salary: 15, location: 20 },
  office: { experience: 30, education: 15, skills: 35, salary: 15, location: 5 },
};

export function buildRequirements(
  job: Pick<Job, "education" | "minExperience" | "skills" | "family" | "template">,
): Requirement[] {
  const fam = FAMILIES[job.family];
  const out: Requirement[] = [
    { id: "edu", label: `Minimum ${job.education}`, kind: "education" },
    {
      id: "exp",
      label:
        job.minExperience > 0
          ? `${job.minExperience}+ year${job.minExperience > 1 ? "s" : ""} relevant experience`
          : "Relevant experience (fresh graduates welcome)",
      kind: "experience",
    },
  ];
  job.skills
    .slice(0, 4)
    .forEach((s, i) => out.push({ id: `sk-${i}`, label: s, kind: "skill", keywords: [s] }));
  out.push({ id: "sal", label: "Expected salary within the budget", kind: "salary" });
  out.push({
    id: "loc",
    label:
      job.template === "production"
        ? "Commute under 60 minutes to site"
        : "Reasonable commute to the office",
    kind: "location",
  });
  void fam;
  return out;
}

export function scoreCandidate(job: Job, c: Candidate): AiMatch {
  const fam = FAMILIES[job.family];
  const w = WEIGHTS[job.template];
  const first = c.name.split(" ")[0];
  const relevantRole = c.history.some((h) =>
    fam.priorRoles.some((r) => h.role.toLowerCase().includes(r.split(" ")[0]!.toLowerCase())),
  );

  // Experience
  let expScore: number;
  if (c.yearsExperience >= job.minExperience + 2) expScore = 92;
  else if (c.yearsExperience >= job.minExperience)
    expScore = job.minExperience === 0 && c.yearsExperience === 0 ? 70 : 80;
  else expScore = c.yearsExperience >= job.minExperience - 1 ? 55 : 30;
  if (relevantRole) expScore += 5;
  else if (c.yearsExperience > 0) expScore -= 12;
  expScore = clamp(expScore);
  const latest = c.history[0];
  const expNote = latest
    ? `${c.yearsExperience} yr${c.yearsExperience === 1 ? "" : "s"} total; latest ${latest.role} at ${latest.company}${relevantRole ? "" : " (different field)"}`
    : "No formal work experience yet";

  // Education
  const eduGap = EDU_RANK[c.education.level] - EDU_RANK[job.education];
  const eduScore = eduGap >= 0 ? (eduGap >= 1 ? 100 : 92) : eduGap === -1 ? 58 : 30;
  const eduNote = `${c.education.level} ${c.education.major}, ${c.education.institution}`;

  // Skills
  const required = job.skills.length ? job.skills : fam.skills.slice(0, 4);
  const have = required.filter((s) => c.skills.includes(s));
  const skillScore = clamp(25 + (have.length / required.length) * 75);
  const skillNote = `${have.length} of ${required.length} key skills found in CV`;

  // Salary
  let salScore: number;
  let salNote: string;
  if (c.expectedSalary <= job.salaryMax) {
    salScore = 100;
    salNote = `Expects ${idr(c.expectedSalary)}, inside the ${idr(job.salaryMin)}–${idr(job.salaryMax)} budget`;
  } else if (c.expectedSalary <= job.salaryMax * 1.12) {
    salScore = 68;
    salNote = `Expects ${idr(c.expectedSalary)}, ${Math.round((c.expectedSalary / job.salaryMax - 1) * 100)}% above budget`;
  } else {
    salScore = 30;
    salNote = `Expects ${idr(c.expectedSalary)}, well above the ${idr(job.salaryMax)} ceiling`;
  }

  // Location
  const locScore =
    c.commuteMin <= 30 ? 100 : c.commuteMin <= 50 ? 82 : c.commuteMin <= 75 ? 58 : 30;
  const site = branchById(job.branchId)?.name ?? "site";
  const locNote = `Lives in ${c.area}, about ${c.commuteMin} min to ${site}`;

  const factors: MatchFactor[] = [
    {
      key: "experience",
      label: "Experience",
      score: expScore,
      weight: w.experience,
      note: expNote,
    },
    { key: "education", label: "Education", score: eduScore, weight: w.education, note: eduNote },
    { key: "skills", label: "Skills", score: skillScore, weight: w.skills, note: skillNote },
    { key: "salary", label: "Salary fit", score: salScore, weight: w.salary, note: salNote },
    {
      key: "location",
      label: "Location and commute",
      score: locScore,
      weight: w.location,
      note: locNote,
    },
  ];
  const total =
    factors.reduce((s, f) => s + f.score * f.weight, 0) / factors.reduce((s, f) => s + f.weight, 0);
  const jitter = (hash(c.id + job.id) % 7) - 3;
  const score = clamp(total + jitter, 12, 98);

  const checks: RequirementCheck[] = job.requirements.map((r) =>
    checkRequirement(r, job, c, fam, { expScore, eduScore, salScore, locScore }),
  );

  const strengths: string[] = [];
  const gaps: string[] = [];
  for (const s of required) {
    if (c.skills.includes(s)) strengths.push(capitalise(fam.strengthPhrases[s] ?? s));
  }
  if (latest && relevantRole)
    strengths.unshift(
      `${c.yearsExperience} yr${c.yearsExperience === 1 ? "" : "s"} as ${latest.role} at ${latest.company}`,
    );
  if (locScore >= 82) strengths.push(`Short commute from ${c.area} (${c.commuteMin} min)`);
  for (const s of required) {
    if (!c.skills.includes(s)) gaps.push(capitalise(fam.gapPhrases[s] ?? `No ${s}`));
  }
  if (salScore < 100)
    gaps.push(
      salScore < 50
        ? "Salary expectation well above budget"
        : "Salary expectation slightly above budget",
    );
  if (eduScore < 60) gaps.push(`Education below the ${job.education} requirement`);
  if (locScore <= 58) gaps.push(`Long commute from ${c.area} (${c.commuteMin} min)`);

  const verdict =
    score >= 85
      ? "is a strong match"
      : score >= 70
        ? "is a good match"
        : score >= 50
          ? "partly matches"
          : "is a weak match";
  const lead = strengths[0] ? lf(strengths[0]) : "limited relevant experience";
  const gapLine = gaps[0] ? ` Main gap: ${lf(gaps[0])}.` : " No major gaps found.";
  const summary = `${first} ${verdict} for ${job.title}: ${lead}.${gapLine}`;

  return {
    status: "done",
    score,
    summary,
    strengths: strengths.slice(0, 4),
    gaps: gaps.slice(0, 3),
    factors,
    checks,
    analyzedAt: new Date().toISOString(),
  };
}

function capitalise(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function checkRequirement(
  r: Requirement,
  job: Job,
  c: Candidate,
  fam: FamilyProfile,
  s: { expScore: number; eduScore: number; salScore: number; locScore: number },
): RequirementCheck {
  const base = { requirementId: r.id, label: r.label };
  switch (r.kind) {
    case "education":
      return {
        ...base,
        result: s.eduScore >= 90 ? "met" : s.eduScore >= 55 ? "partial" : "missing",
        evidence: `${c.education.level} ${c.education.major} (${c.education.institution}, ${c.education.year})`,
      };
    case "experience": {
      const h = c.history[0];
      return {
        ...base,
        result: s.expScore >= 75 ? "met" : s.expScore >= 50 ? "partial" : "missing",
        evidence: h
          ? `${c.yearsExperience} yr${c.yearsExperience === 1 ? "" : "s"}; ${c.history
              .map((x) => `${x.role} at ${x.company}`)
              .slice(0, 2)
              .join(", ")}`
          : "No work history in CV",
      };
    }
    case "skill": {
      const kw = r.keywords?.[0] ?? r.label;
      const has = c.skills.includes(kw);
      const where = c.history.find((h) =>
        h.summary.toLowerCase().includes(kw.split(" ")[0]!.toLowerCase()),
      );
      return {
        ...base,
        result: has ? "met" : "missing",
        evidence: has
          ? where
            ? `Mentioned in ${where.role} at ${where.company}`
            : capitalise(fam.strengthPhrases[kw] ?? `Listed under skills`)
          : capitalise(fam.gapPhrases[kw] ?? "Not found in CV"),
      };
    }
    case "salary":
      return {
        ...base,
        result: s.salScore === 100 ? "met" : s.salScore >= 60 ? "partial" : "missing",
        evidence: `Expects ${idr(c.expectedSalary)} vs budget ${idr(job.salaryMin)}–${idr(job.salaryMax)}`,
      };
    case "location":
      return {
        ...base,
        result: s.locScore >= 80 ? "met" : s.locScore >= 55 ? "partial" : "missing",
        evidence: `${c.area}, ${c.city}: about ${c.commuteMin} min`,
      };
    default:
      return { ...base, result: "partial", evidence: "Check in interview" };
  }
}

// ── Job ad writer ──────────────────────────────────────────────────────────

export interface JobContentInput {
  title: string;
  positionId: string;
  family: RoleFamily;
  entityId: string;
  branchId: string;
  employmentType: string;
  workplace: string;
  education: EducationLevel;
  minExperience: number;
  ageMin: number;
  ageMax: number;
  skills: string[];
  notes?: string;
  tone?: "Professional" | "Friendly" | "Concise";
  feedback?: string;
}

export interface JobContent {
  summary: string;
  responsibilities: string[];
  requirements: string[];
  benefits: string[];
  sellingPoints: string[];
}

export function writeJobContent(input: JobContentInput): JobContent {
  const fam = FAMILIES[input.family];
  const site = branchById(input.branchId);
  const company = entityById(input.entityId)?.legalName ?? "SBP Group";
  let summary = fam.summary(input.title, site?.name ?? "our site", company);
  if (input.tone === "Friendly")
    summary = `Looking for your next step? ${summary} We'll train you, support you and grow with you.`;
  if (input.tone === "Concise")
    summary = summary.split(". ").slice(0, 2).join(". ").replace(/\.?$/, ".");
  const requirements = [
    `Minimum ${input.education}${input.education === "SMA/SMK" ? ", all majors" : ""}`,
    `Aged ${input.ageMin}–${input.ageMax}`,
    input.minExperience > 0
      ? `At least ${input.minExperience} year${input.minExperience > 1 ? "s" : ""} of relevant experience`
      : "Fresh graduates are welcome; relevant experience is a plus",
    ...input.skills
      .slice(0, 4)
      .map(
        (s) =>
          `Experience with ${/^[A-Z][a-z0-9 ,/&-]*$/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s}`,
      ),
    `Willing to work ${input.workplace === "Hybrid" ? "hybrid from " : "on-site at "}${site?.name ?? "the site"}${site ? `, ${site.city}` : ""}`,
  ];
  if (input.notes?.trim()) requirements.push(input.notes.trim());
  const responsibilities = [...fam.responsibilities];
  if (input.feedback?.trim()) responsibilities.push(`Additional focus: ${input.feedback.trim()}`);
  const pos = positionById(input.positionId);
  void pos;
  return {
    summary,
    responsibilities,
    requirements,
    benefits: benefitsFor(fam.template),
    sellingPoints: [...fam.sellingPoints],
  };
}

// ── Offer letter ───────────────────────────────────────────────────────────

export function draftOfferLetter(
  job: Job,
  c: Candidate,
  o: Pick<
    Offer,
    | "baseSalary"
    | "allowances"
    | "employmentType"
    | "contractMonths"
    | "probationMonths"
    | "startDate"
    | "expiresAt"
  >,
): string {
  const ent = entityById(job.entityId);
  const site = branchById(job.branchId);
  const hm = employeeById(job.hiringManagerId);
  const hc = people.hcManager();
  const first = c.name.split(" ")[0];
  const allowance = o.allowances.length
    ? o.allowances.map((a) => `- ${a.label}: ${idr(a.amount)} per month`).join("\n")
    : "- No fixed allowances";
  const gross = o.baseSalary + o.allowances.reduce((s, a) => s + a.amount, 0);
  const term =
    o.employmentType === "Contract (PKWT)"
      ? `a fixed-term employment agreement (PKWT) for ${o.contractMonths ?? 12} months, renewable based on performance`
      : o.employmentType === "Internship"
        ? "an internship agreement"
        : `permanent employment (PKWTT) with a ${o.probationMonths}-month probation period`;
  return [
    `Dear ${c.name},`,
    "",
    `Thank you for the time you spent with us during the selection process. On behalf of ${ent?.legalName ?? "SBP Group"}, we are pleased to offer you the position of ${job.title} at ${site?.name ?? "our site"}, reporting to ${hm?.fullName ?? "the hiring manager"}.`,
    "",
    "Terms of employment",
    `- Employment: ${term}`,
    `- Start date: ${fmtDate(o.startDate)}`,
    `- Work location: ${site?.address ?? ""}`,
    `- Basic salary: ${idr(o.baseSalary)} per month (gross)`,
    allowance,
    `- Total fixed monthly income: ${idr(gross)}`,
    "- BPJS Kesehatan and BPJS Ketenagakerjaan per prevailing regulations",
    "- THR per Ministry of Manpower regulation, and PPh 21 withheld by the company",
    "",
    `${first}, we were impressed by your experience and are confident you will be a great addition to the team. Please confirm your acceptance by signing this letter electronically before ${fmtDate(o.expiresAt)}.`,
    "",
    "Warm regards,",
    hc?.fullName ?? "Human Capital",
    `Human Capital, ${ent?.legalName ?? "SBP Group"}`,
  ].join("\n");
}

// ── Interview summary ─────────────────────────────────────────────────────

export function interviewSummary(iv: Interview, c: Candidate): string {
  const cards = iv.scorecards;
  if (!cards.length) return "";
  const avg = cards.flatMap((s) => s.ratings.map((r) => r.score));
  const mean = avg.reduce((a, b) => a + b, 0) / Math.max(1, avg.length);
  const byCrit = new Map<string, number[]>();
  for (const s of cards)
    for (const r of s.ratings)
      byCrit.set(r.criterion, [...(byCrit.get(r.criterion) ?? []), r.score]);
  const ranked = [...byCrit.entries()]
    .map(([k, v]) => [k, v.reduce((a, b) => a + b, 0) / v.length] as const)
    .sort((a, b) => b[1] - a[1]);
  const best = ranked[0]?.[0] ?? "communication";
  const worst = ranked[ranked.length - 1]?.[0] ?? "experience";
  const recs = cards.map((s) => s.recommendation);
  const positive = recs.filter((r) => r === "Strong hire" || r === "Hire").length;
  const first = c.name.split(" ")[0];
  return `${first} averaged ${mean.toFixed(1)}/5 across ${cards.length} scorecard${cards.length > 1 ? "s" : ""}. Strongest on ${lf(best)}; weakest on ${lf(worst)}. ${positive}/${cards.length} interviewer${cards.length > 1 ? "s" : ""} recommend moving forward${positive === cards.length ? ", so the panel is aligned" : ", so the panel is split; review notes before deciding"}.`;
}

// ── Assessment ────────────────────────────────────────────────────────────

export function assessmentOutcome(
  job: Job,
  c: Candidate,
): {
  score: number;
  breakdown: { label: string; score: number }[];
  videoAnswers: VideoAnswer[];
  recommendation: string;
} {
  const base = clamp(c.ai.score * 0.7 + 22 + ((hash(c.id) % 13) - 6), 35, 97);
  const a = job.assessment;
  const labels =
    a.kind === "video"
      ? ["Marketplace knowledge", "Problem solving", "Communication"]
      : a.kind === "practical"
        ? ["Speed", "Accuracy", "Following instructions"]
        : ["Technical", "Accuracy", "Problem solving"];
  const breakdown = labels.map((label, i) => ({
    label,
    score: clamp(base + ((hash(c.id + label) % 15) - 7) - i),
  }));
  const first = c.name.split(" ")[0];
  const videoAnswers: VideoAnswer[] =
    a.kind === "video"
      ? a.questions.map((q, i) => {
          const sc = breakdown[i % breakdown.length]!.score;
          return {
            question: q,
            durationSec: 70 + (hash(c.id + q) % 50),
            transcript: VIDEO_TRANSCRIPTS[i % VIDEO_TRANSCRIPTS.length]!(first!),
            aiNote:
              sc >= 80
                ? "Structured answer with concrete numbers and a clear sequence of actions."
                : sc >= 65
                  ? "Reasonable approach; could go deeper on measurement and trade-offs."
                  : "General answer with few specifics; probe further in the interview.",
            score: sc,
          };
        })
      : [];
  const recommendation =
    base >= 80
      ? `Recommend moving ${first} to the HR interview. Scores sit in the top quartile for this assessment.`
      : base >= 65
        ? `${first} passed. Probe ${lf(breakdown.slice().sort((x, y) => x.score - y.score)[0]!.label)} in the interview.`
        : `${first} scored below the pass mark of 65. Consider rejecting or keeping in the talent pool.`;
  return { score: base, breakdown, videoAnswers, recommendation };
}

const VIDEO_TRANSCRIPTS: ((first: string) => string)[] = [
  () =>
    "I'd start six weeks out: lock the hero SKUs with merchandising, agree a voucher budget, and register for the Shopee 12.12 campaign slots. Two weeks before, we warm up with flash sales and live sessions, then on the day we run hourly stock and ads checks…",
  () =>
    "First I check whether the drop is spend or conversion. If CTR is stable but conversion fell, I look at price changes, stock-outs on the hero SKU, and whether a competitor ran a cheaper bundle. Then I'd pause the weakest ad groups…",
  () =>
    "On my last store we had a best-selling claw clip with a 1.8% conversion. I rewrote the title for search, reshot the first image on a model and added a size comparison. Conversion went to 3.1% in three weeks…",
];
