/** Recruitment domain types, shared by the store, the API and the UI. */
import type { InboxStep } from "@/mocks/inbox";

export type JobStatus = "draft" | "open" | "on-hold" | "closed";
export type Channel = "jobstreet" | "career-page" | "referral";
export type CandidateSource =
  "jobstreet" | "career-page" | "referral" | "talent-pool" | "walk-in" | "import";
export type PipelineTemplate = "production" | "office";
export type RoleFamily =
  | "assembly"
  | "sewing"
  | "qc"
  | "warehouse"
  | "inventory"
  | "merchandiser"
  | "marketplace"
  | "finance"
  | "design"
  | "maintenance";

/**
 * The hiring pipeline, end to end: sourced from a channel, shortlisted after
 * the AI CV match, assessment sent and reviewed, interview booked by the
 * candidate and held, offer approved and signed, then handed to onboarding.
 */
export type Stage =
  | "sourced"
  | "shortlisted"
  | "assessment"
  | "assessment-review"
  | "interview-scheduled"
  | "interviewed"
  | "offer"
  | "onboarding"
  | "rejected"
  | "withdrawn";

export const ACTIVE_STAGES: Stage[] = [
  "sourced",
  "shortlisted",
  "assessment",
  "assessment-review",
  "interview-scheduled",
  "interviewed",
  "offer",
  "onboarding",
];
export const FINAL_STAGES: Stage[] = ["rejected", "withdrawn"];

export const STAGE_LABEL: Record<Stage, string> = {
  sourced: "Sourced",
  shortlisted: "Shortlisted",
  assessment: "Assessment",
  "assessment-review": "Assessment review",
  "interview-scheduled": "Interview scheduled",
  interviewed: "Interviewed",
  offer: "Offer",
  onboarding: "Onboarding",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

/** Interview rounds: HR first, then the hiring manager ("user"). */
export type InterviewRound = "hr" | "user";
export const ROUND_LABEL: Record<InterviewRound, string> = {
  hr: "HR interview",
  user: "User interview",
};

export type JobStreetStatus = "submitting" | "pending-review" | "live" | "expired" | "removed";
export type AdType = "Classic" | "StandOut" | "Premium";
export type WorkType = "Full time" | "Contract/Temp" | "Part time" | "Casual/Vacation";

export interface JobStreetPosting {
  status: JobStreetStatus;
  adType: AdType;
  jobStreetId: string | null;
  workType: WorkType;
  category: string;
  subcategory: string;
  location: string;
  showSalary: boolean;
  postedAt: string | null;
  expiresAt: string | null;
  views: number;
  applyStarts: number;
  /** Applications per day, oldest first (last 14 days). */
  daily: number[];
}

export interface ScreeningQuestion {
  id: string;
  question: string;
  type: "yes-no" | "short" | "number" | "choice";
  options?: string[];
  /** Answer that disqualifies (yes-no only). */
  knockout?: "Yes" | "No" | null;
}

export interface Requirement {
  id: string;
  label: string;
  kind: "education" | "experience" | "skill" | "location" | "salary" | "other";
  keywords?: string[];
}

export interface AssessmentConfig {
  name: string;
  kind: "practical" | "online" | "video";
  durationMin: number;
  questions: string[];
}

export interface Job {
  id: string;
  code: string;
  title: string;
  positionId: string;
  family: RoleFamily;
  entityId: string;
  branchId: string;
  departmentId: string;
  employmentType: "Contract (PKWT)" | "Permanent" | "Internship";
  contractMonths: number | null;
  workplace: "On-site" | "Hybrid" | "Remote";
  headcount: number;
  salaryMin: number;
  salaryMax: number;
  education: EducationLevel;
  minExperience: number;
  ageMin: number;
  ageMax: number;
  skills: string[];
  summary: string;
  responsibilities: string[];
  requirementsText: string[];
  benefits: string[];
  sellingPoints: string[];
  requirements: Requirement[];
  status: JobStatus;
  createdAt: string;
  openedAt: string | null;
  closedAt: string | null;
  closingDate: string | null;
  createdById: string;
  recruiterId: string;
  hiringManagerId: string;
  interviewerIds: string[];
  template: PipelineTemplate;
  assessment: AssessmentConfig;
  screeningQuestions: ScreeningQuestion[];
  rules: { autoAdvance: number | null; autoReject: number | null; notify: boolean };
  channels: Channel[];
  jobstreet: JobStreetPosting | null;
  referralBonus: number | null;
  requisitionId: string | null;
  /** True when the description was produced by the AI writer and not yet reviewed. */
  aiDraft: boolean;
}

export type EducationLevel = "SMA/SMK" | "D3" | "S1" | "S2";
export const EDUCATION_LEVELS: EducationLevel[] = ["SMA/SMK", "D3", "S1", "S2"];

export interface MatchFactor {
  key: "experience" | "education" | "skills" | "salary" | "location";
  label: string;
  score: number;
  weight: number;
  note: string;
}

export interface RequirementCheck {
  requirementId: string;
  label: string;
  result: "met" | "partial" | "missing";
  evidence: string;
}

export interface AiMatch {
  status: "pending" | "done";
  score: number;
  summary: string;
  strengths: string[];
  gaps: string[];
  factors: MatchFactor[];
  checks: RequirementCheck[];
  analyzedAt: string | null;
}

export interface WorkHistory {
  company: string;
  role: string;
  start: string;
  end: string | null;
  summary: string;
}

export interface TimelineEntry {
  id: string;
  at: string;
  text: string;
  /** "ai", "system", "candidate" or an employee id. */
  actor: string;
}

export interface Note {
  id: string;
  authorId: string;
  text: string;
  at: string;
}

export interface VideoAnswer {
  question: string;
  durationSec: number;
  transcript: string;
  aiNote: string;
  score: number;
}

export interface AssessmentResult {
  status: "invited" | "in-progress" | "completed" | "expired";
  name: string;
  kind: AssessmentConfig["kind"];
  sentAt: string;
  dueAt: string;
  completedAt: string | null;
  score: number | null;
  breakdown: { label: string; score: number }[];
  videoAnswers: VideoAnswer[];
  recommendation: string | null;
  location: string | null;
}

export type OfferStatus =
  | "drafting"
  | "draft"
  | "pending-approval"
  | "approved"
  | "sent"
  | "viewed"
  | "signed"
  | "declined"
  | "rejected";

export interface Offer {
  id: string;
  status: OfferStatus;
  baseSalary: number;
  allowances: { label: string; amount: number }[];
  employmentType: Job["employmentType"];
  contractMonths: number | null;
  probationMonths: number;
  startDate: string;
  expiresAt: string;
  letter: string;
  steps: InboxStep[];
  submittedAt: string | null;
  sentAt: string | null;
  viewedAt: string | null;
  signedAt: string | null;
  declinedReason: string | null;
  createdAt: string;
}

export interface Candidate {
  id: string;
  jobId: string;
  name: string;
  email: string;
  phone: string;
  gender: "Male" | "Female";
  birthDate: string;
  area: string;
  city: string;
  commuteMin: number;
  education: { level: EducationLevel; institution: string; major: string; year: number };
  history: WorkHistory[];
  yearsExperience: number;
  skills: string[];
  currentSalary: number | null;
  expectedSalary: number;
  availability: string;
  source: CandidateSource;
  referredById: string | null;
  appliedAt: string;
  stage: Stage;
  /** Furthest active stage reached, kept after a rejection or withdrawal. */
  furthestStage: Stage;
  stageChangedAt: string;
  opened: boolean;
  ai: AiMatch;
  screeningAnswers: { question: string; answer: string; flagged: boolean }[];
  assessment: AssessmentResult | null;
  offer: Offer | null;
  rejection: { reason: string; note: string; emailSent: boolean; at: string; byAi: boolean } | null;
  withdrawnReason: string | null;
  hired: { joinDate: string; at: string; welcomeEmail: boolean; newJoinerForm: boolean } | null;
  notes: Note[];
  timeline: TimelineEntry[];
  tags: string[];
  hue: number;
  /** Set when the candidate came in through a CSV import. */
  importFile?: string;
}

export type InterviewStatus = "awaiting-booking" | "scheduled" | "completed" | "cancelled";

export interface Scorecard {
  interviewerId: string;
  ratings: { criterion: string; score: number }[];
  recommendation: "Strong hire" | "Hire" | "Hold" | "No hire";
  notes: string;
  at: string;
}

export interface Interview {
  id: string;
  candidateId: string;
  jobId: string;
  round: InterviewRound;
  status: InterviewStatus;
  mode: "onsite" | "online";
  location: string;
  meetLink: string | null;
  startsAt: string | null;
  durationMin: number;
  interviewerIds: string[];
  proposedSlots: string[];
  invitedAt: string;
  bookedAt: string | null;
  note: string;
  scorecards: Scorecard[];
  aiSummary: string | null;
}

export interface TalentProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  gender: "Male" | "Female";
  area: string;
  city: string;
  education: Candidate["education"];
  lastRole: string;
  lastCompany: string;
  yearsExperience: number;
  skills: string[];
  expectedSalary: number;
  tags: string[];
  family: RoleFamily;
  previousJobTitle: string;
  previousStage: Stage;
  pooledAt: string;
  reason: string;
  entityId: string;
  hue: number;
  addedToJobIds: string[];
  /** Where the profile came from: a past application, or a CSV import. */
  origin: "application" | "import";
  importFile?: string;
}

export interface Activity {
  id: string;
  at: string;
  text: string;
  jobId: string | null;
  candidateId: string | null;
  kind: "ai" | "jobstreet" | "pipeline" | "interview" | "offer" | "job";
}

export interface JobStreetAccount {
  connected: boolean;
  hirerId: string;
  advertiserName: string;
  connectedById: string;
  connectedAt: string;
  credits: Record<AdType, number>;
  lastSyncAt: string;
  autoImport: boolean;
  autoScreen: boolean;
  syncLog: { id: string; at: string; jobId: string; imported: number; duplicates: number }[];
}

export const AD_COST: Record<AdType, number> = {
  Classic: 650_000,
  StandOut: 1_150_000,
  Premium: 1_950_000,
};
