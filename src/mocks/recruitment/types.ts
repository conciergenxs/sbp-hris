/**
 * Recruitment domain types, shared by the store, the API and the UI.
 *
 * One flow, end to end: HR opens a recruitment for a role, AI fills in the
 * JobStreet ad and drafts the LinkedIn post, HR reviews and posts them,
 * applicants arrive and get an AI CV match,
 * strong matches are shortlisted automatically, then intake form, recorded
 * video assessment, HR review, interview, AI interview review, offer and
 * onboarding.
 */

export type Stage =
  | "sourced"
  | "shortlisted"
  | "assessment"
  | "assessment-review"
  | "interview-scheduled"
  | "interviewed"
  | "offer"
  | "onboarding";

export const STAGES: Stage[] = [
  "sourced",
  "shortlisted",
  "assessment",
  "assessment-review",
  "interview-scheduled",
  "interviewed",
  "offer",
  "onboarding",
];

export const STAGE_LABEL: Record<Stage, string> = {
  sourced: "Sourced",
  shortlisted: "Shortlisted",
  assessment: "Assessment",
  "assessment-review": "Assessment review",
  "interview-scheduled": "Interview scheduled",
  interviewed: "Interviewed",
  offer: "Offer",
  onboarding: "Onboarding",
};

/** At or above this AI CV match score, a candidate is shortlisted automatically. */
export const SHORTLIST_THRESHOLD = 70;

/** Where HR can search when opening a recruitment. */
export type Platform = "jobstreet" | "linkedin" | "threads" | "ecommurz" | "database";
export const PLATFORMS: Platform[] = ["jobstreet", "linkedin", "threads", "ecommurz", "database"];
/** Platforms with a job post HR approves before applicants arrive. */
export type PostPlatform = "linkedin" | "threads";

/** Where a candidate came from. */
export type Source = "jobstreet" | "linkedin" | "threads" | "ecommurz" | "database" | "import";
export const SOURCES: Source[] = [
  "jobstreet",
  "linkedin",
  "threads",
  "ecommurz",
  "database",
  "import",
];
export const SOURCE_LABEL: Record<Source, string> = {
  jobstreet: "JobStreet",
  linkedin: "LinkedIn",
  threads: "Threads",
  ecommurz: "Ecommurz",
  database: "SBP Database",
  import: "CSV import",
};

/** How a profile got into the SBP Database before it was pulled into a run. */
export type DatabaseOriginKind = "past-applicant" | "former-employee" | "csv-import";
export interface DatabaseOrigin {
  kind: DatabaseOriginKind;
  /** For example "Past applicant, QC Inspector 2025" or "Former employee, Sewing Operator 2021 to 2026". */
  label: string;
  /** When the profile was first recorded. */
  recordedAt: string;
}

/**
 * JobStreet ad lifecycle. AI fills in the posting from the role ("draft"),
 * HR checks it and posts; SEEK may review it before it goes live.
 */
export type AdStatus = "draft" | "submitting" | "in-review" | "live" | "expired" | "deleted";

export interface AdStats {
  views: number;
  applyStarts: number;
  applications: number;
  /** Applications per day, oldest first, last 14 days. */
  daily: number[];
  updatedAt: string;
}

export type WorkType = "Full time" | "Part time" | "Contract/Temp" | "Casual/Vacation";
export const WORK_TYPES: WorkType[] = [
  "Full time",
  "Part time",
  "Contract/Temp",
  "Casual/Vacation",
];
export type WorkArrangement = "On-site" | "Hybrid" | "Remote";
export const WORK_ARRANGEMENTS: WorkArrangement[] = ["On-site", "Hybrid", "Remote"];

/**
 * JobStreet posting tiers in Indonesia. Lite is free; Basic and Advanced are paid
 * upgrades that add branding and reach. With the real SEEK API the list and prices
 * come from SEEK (advertisementProducts), not from here.
 */
export type AdType = "lite" | "basic" | "advanced";
export const AD_TYPES: { id: AdType; label: string; detail: string }[] = [
  { id: "lite", label: "Lite", detail: "Free. Listed in search, for roles with many candidates." },
  { id: "basic", label: "Basic", detail: "Paid. Adds the logo and key selling points." },
  {
    id: "advanced",
    label: "Advanced",
    detail: "Paid. Basic, plus more search visibility and recommendations.",
  },
];

/** A screening question applicants answer when they apply on JobStreet. */
export interface ScreeningQuestion {
  question: string;
  options: string[];
  /** The answer HR wants to see; applicants who give another one rank lower. */
  preferred: string | null;
}

/** The JobStreet job ad for one recruitment run, in JobStreet's own fields. */
export interface JobStreetAd {
  status: AdStatus;
  title: string;
  /** JobStreet location, for example "Kosambi, Banten". */
  location: string;
  classification: string;
  subClassification: string;
  workType: WorkType;
  workArrangement: WorkArrangement;
  /** Monthly pay range in rupiah. */
  payMin: number;
  payMax: number;
  /** Whether applicants see the pay range on the ad. */
  showPay: boolean;
  /** Extra pay detail shown on the ad, for example allowances. */
  payDescription: string;
  adType: AdType;
  /** The short summary shown in search results. */
  summary: string;
  /** The full job description. */
  description: string;
  /** Three key selling points, shown in search results. */
  sellingPoints: string[];
  questions: ScreeningQuestion[];
  /** When HR last changed the posting (null while it's still the AI draft). */
  editedAt: string | null;
  jobStreetId: string | null;
  url: string | null;
  submittedAt: string | null;
  liveAt: string | null;
  expiresAt: string | null;
  stats: AdStats | null;
}

export type PostStatus = "generating" | "awaiting-approval" | "live" | "deleted";
/** @deprecated use PostStatus */
export type LinkedInPostStatus = PostStatus;

export type LinkedInReactionType =
  "LIKE" | "PRAISE" | "EMPATHY" | "INTEREST" | "APPRECIATION" | "ENTERTAINMENT";

export interface LinkedInComment {
  id: string;
  author: { name: string; headline: string | null };
  text: string;
  createdAt: string;
  /** The AI reply posted under the comment from the SBP Group page. */
  reply: { status: "replying" } | { status: "replied"; text: string; createdAt: string } | null;
}

/** Live stats, reactions and comments on the LinkedIn post; null until the first fetch. */
export interface LinkedInEngagement {
  updatedAt: string;
  stats: {
    impressions: number;
    uniqueImpressions: number;
    clicks: number;
    reactions: number;
    comments: number;
    reposts: number;
  };
  reactions: { type: LinkedInReactionType; count: number }[];
  comments: LinkedInComment[];
}

/** A comment on the Threads post. Read-only: applicants come through the link in the post. */
export interface ThreadsComment {
  username: string;
  text: string;
  postedAt: string;
}

/**
 * The AI-drafted job post for one recruitment run, posted from the SBP Group
 * account on LinkedIn or Threads.
 */
export interface SocialPost {
  status: PostStatus;
  content: string;
  /** Images attached to the post, in carousel order. */
  posterUrls: string[];
  lastFeedback: string | null;
  revision: number;
  /** The public application form linked in the post. Each submission is a new candidate. */
  applyUrl: string;
  url: string | null;
  postedAt: string | null;
  /** Set when the post was taken down (the recruitment closed); fetching stops. */
  deletedAt: string | null;
  /** LinkedIn only: stats, reactions and comments. */
  engagement: LinkedInEngagement | null;
}
export type LinkedInPost = SocialPost;

export interface Recruitment {
  id: string;
  positionId: string;
  role: string;
  entityId: string;
  branchId: string;
  departmentId: string;
  status: "open" | "closed";
  createdAt: string;
  closedAt: string | null;
  openedById: string;
  /** The platforms HR chose to search when opening the run. */
  platforms: Platform[];
  lastSyncAt: string | null;
  lastDatabaseSyncAt: string | null;
  /** Last time LinkedIn applications were pulled in. */
  lastLinkedInSyncAt: string | null;
  lastThreadsSyncAt: string | null;
  lastEcommurzSyncAt: string | null;
  /** The JobStreet ad. Only used when the run searches JobStreet. */
  ad: JobStreetAd;
  /** The LinkedIn post, when the run searches LinkedIn. */
  linkedin: SocialPost | null;
  /** The Threads post, when the run searches Threads. */
  threads: SocialPost | null;
  /** Comments on the live Threads post. */
  threadsComments: ThreadsComment[];
  /** The approved headcount request (Manpower planning) this run hires for, if any. */
  mppRequestId?: string | null;
  /** Positions that request asks for. */
  headcount?: number | null;
}

export interface CvMatch {
  score: number;
  summary: string;
  strengths: string[];
  gaps: string[];
  analyzedAt: string;
}

export type QuestionType =
  | "title"
  | "email"
  | "rich_text"
  | "number"
  | "rating"
  | "select"
  | "multi_select"
  | "url"
  | "date"
  | "files";

/** Core candidate fields an intake answer can fill. */
export type CoreField =
  | "name"
  | "email"
  | "birthDate"
  | "phone"
  | "city"
  | "currentSalary"
  | "expectedSalary"
  | "cv"
  | "photo"
  | "expectedJoin";

export interface IntakeQuestion {
  index: number;
  label: string;
  type: QuestionType;
  required: boolean;
  options: string[];
  placeholder?: string;
  help?: string;
  mapsTo?: CoreField;
}

export interface IntakeAnswer {
  index: number;
  label: string;
  type: QuestionType;
  value: string | string[];
  /** For file answers: where the upload can be opened. */
  fileUrl?: string;
}

export interface Intake {
  status: "sending" | "sent" | "submitted";
  token: string;
  message: string;
  sentAt: string | null;
  openedAt: string | null;
  submittedAt: string | null;
  answers: IntakeAnswer[];
}

export interface RecordedAnswer {
  index: number;
  question: string;
  /** A blob: URL for an answer recorded in this browser, or a file path. */
  url: string;
  durationSec: number;
  recordedAt: string;
  method: "camera" | "upload" | "phone";
}

export interface AssessmentScores {
  technical: number;
  problemSolving: number;
  communication: number;
}

export interface Assessment {
  status: "not-started" | "in-progress" | "completed";
  token: string;
  brief: string;
  invite: { status: "pending" | "sent"; sentAt: string | null; attempts: number };
  openedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  answers: RecordedAnswer[];
  scores: AssessmentScores | null;
  summary: string | null;
  tags: string[];
  composite: number | null;
  recommendation: string | null;
}

export interface InterviewReview {
  verdict: "pass" | "reject";
  summary: string;
  approvedSalary: number | null;
  reviewedAt: string;
}

export interface Interview {
  status: "awaiting-booking" | "scheduled" | "reschedule-requested";
  bookingLink: string;
  format: "online" | "offline";
  location: string;
  invitedAt: string;
  startsAt: string | null;
  meetLink: string | null;
  completedAt: string | null;
  review: InterviewReview | null;
}

export interface Offer {
  status: "generating" | "awaiting-hr" | "sent" | "signed";
  salary: number;
  employmentType: "Contract (PKWT)" | "Permanent";
  contractMonths: number | null;
  probationMonths: number;
  startDate: string;
  feedback: string | null;
  revision: number;
  token: string;
  draftedAt: string | null;
  sentAt: string | null;
  openedAt: string | null;
  signedAt: string | null;
  signature: { name: string; imageUrl: string | null } | null;
}

export type AssetGroup = "uniform" | "idCard" | "apd" | "laptop";
export const ASSET_GROUPS: AssetGroup[] = ["uniform", "idCard", "apd", "laptop"];
export const ASSET_GROUP_LABEL: Record<AssetGroup, string> = {
  uniform: "Uniform",
  idCard: "ID card",
  apd: "APD",
  laptop: "Laptop",
};
export type AssetList = Record<AssetGroup, string[]>;

export type OnboardingDocKey = "ktp" | "npwp" | "kk";
export const ONBOARDING_DOC_LABEL: Record<OnboardingDocKey, string> = {
  ktp: "KTP",
  npwp: "NPWP card",
  kk: "Kartu Keluarga (KK)",
};

export interface Onboarding {
  formSent: boolean;
  formToken: string;
  formSentAt: string | null;
  formOpenedAt: string | null;
  formSubmittedAt: string | null;
  formAnswers: Record<string, string>;
  documents: { key: OnboardingDocKey; fileName: string; url: string }[];
  profileCreated: boolean;
  workEmail: string | null;
  employeeId: string | null;
  employeeNumber: string | null;
  assets: AssetList;
  assetsDone: boolean;
  welcomeSent: boolean;
  completedAt: string | null;
}

export interface Candidate {
  id: string;
  recruitmentId: string | null;
  positionId: string;
  appliedFor: string;
  name: string;
  email: string | null;
  phone: string | null;
  city: string | null;
  area: string | null;
  birthDate: string | null;
  gender: "male" | "female" | null;
  source: Source;
  /** LinkedIn profile: LinkedIn applicants, and the only contact for Ecommurz profiles. */
  linkedinUrl: string | null;
  importFile: string | null;
  /** Set for profiles in the SBP Database: how they got there. */
  databaseOrigin: DatabaseOrigin | null;
  appliedAt: string;
  firstOpenedAt: string | null;
  employmentStatus: "Employed" | "Open to work" | "Fresh graduate";
  currentCompany: string | null;
  currentRole: string | null;
  yearsExperience: number;
  education: string;
  skills: string[];
  currentSalary: number | null;
  expectedSalary: number | null;
  expectedJoin: string | null;
  photoUrl: string | null;
  hue: number;
  cv: { fileName: string; url: string } | null;
  cvMatch: CvMatch | null;
  analyzing: boolean;
  stage: Stage;
  stageAt: string;
  excluded: boolean;
  rejectionFeedback: string | null;
  rejectionEmailSentAt: string | null;
  rejectedAt: string | null;
  intake: Intake | null;
  assessment: Assessment | null;
  interview: Interview | null;
  offer: Offer | null;
  onboarding: Onboarding | null;
}

export interface Activity {
  id: string;
  at: string;
  title: string;
  detail: string;
  recruitmentId: string | null;
  candidateId: string | null;
}

export interface OnboardingQuestion {
  key: string;
  section: string;
  label: string;
  type: "text" | "select" | "date" | "number";
  options?: string[];
  required: boolean;
  help?: string;
  placeholder?: string;
}
