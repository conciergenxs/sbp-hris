import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Globe,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Users,
  Wand2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { idr, num } from "@/lib/format";
import { branches, departmentById, jobPositions, levelById } from "@/mocks/data/company";
import {
  createJob,
  defaultsForPosition,
  suggestHiringManager,
  generateJobContent,
  getJobStreetAccount,
  hiringTeamOptions,
  hrInterviewerFor,
  JOBSTREET_CATEGORIES,
  JOBSTREET_LOCATIONS,
  type AdType,
  type Channel,
  type EducationLevel,
  type JobContent,
  type Job,
  type ScreeningQuestion,
  type WorkType,
} from "@/lib/api/recruitment";
import { AiLabel, AiThinking, ErrorText, JobStreetMark, useStreamingText } from "./shared";

const STEPS = [
  "Job details",
  "Requirements",
  "Job description",
  "Pipeline and screening",
  "Publish",
];
const POSITIONS = jobPositions.filter((p) => (levelById(p.levelId)?.rank ?? 0) >= 5);
const EDUCATION: EducationLevel[] = ["SMA/SMK", "D3", "S1", "S2"];
const WORK_TYPES: WorkType[] = ["Full time", "Contract/Temp", "Part time", "Casual/Vacation"];

interface State {
  positionId: string;
  title: string;
  entityId: string;
  branchId: string;
  employmentType: Job["employmentType"];
  contractMonths: number;
  workplace: Job["workplace"];
  headcount: number;
  salaryMin: number;
  salaryMax: number;
  closingDate: string;
  hiringManagerId: string;
  education: EducationLevel;
  minExperience: number;
  ageMin: number;
  ageMax: number;
  skills: string[];
  skillOptions: string[];
  notes: string;
  content: JobContent | null;
  tone: "Professional" | "Friendly" | "Concise";
  feedback: string;
  assessmentName: string;
  screening: ScreeningQuestion[];
  autoAdvanceOn: boolean;
  autoAdvance: number;
  autoRejectOn: boolean;
  autoReject: number;
  notify: boolean;
  channels: Channel[];
  adType: AdType;
  workType: WorkType;
  category: string;
  subcategory: string;
  location: string;
  showSalary: boolean;
  referralBonus: number;
}

function initial(entityId: string): State {
  const branch = branches.find((b) => b.entityId === entityId) ?? branches[0]!;
  const closing = new Date();
  closing.setDate(closing.getDate() + 30);
  return {
    positionId: "",
    title: "",
    entityId: branch.entityId,
    branchId: branch.id,
    employmentType: "Contract (PKWT)",
    contractMonths: 12,
    workplace: "On-site",
    headcount: 1,
    salaryMin: branch.umk,
    salaryMax: Math.round((branch.umk * 1.1) / 50_000) * 50_000,
    closingDate: closing.toISOString().slice(0, 10),
    hiringManagerId: "",
    education: "SMA/SMK",
    minExperience: 0,
    ageMin: 18,
    ageMax: 35,
    skills: [],
    skillOptions: [],
    notes: "",
    content: null,
    tone: "Professional",
    feedback: "",
    assessmentName: "",
    screening: [],
    autoAdvanceOn: true,
    autoAdvance: 75,
    autoRejectOn: true,
    autoReject: 50,
    notify: true,
    channels: ["jobstreet", "career-page"],
    adType: "Classic",
    workType: "Contract/Temp",
    category: "Manufacturing, Transport & Logistics",
    subcategory: "Production, Planning & Scheduling",
    location: JOBSTREET_LOCATIONS[branch.id] ?? "Jakarta Raya",
    showSalary: true,
    referralBonus: 500_000,
  };
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
const lines = (s: string) =>
  s
    .split("\n")
    .map((x) => x.replace(/^[-•]\s*/, "").trim())
    .filter(Boolean);

export function CreateJobDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const session = useSession();
  const navigate = useNavigate();
  const defaultEntity =
    session.entityId !== "all" ? session.entityId : session.allowedEntities[0]!.id;
  const [s, setS] = useState<State>(() => initial(defaultEntity));
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [streamSource, setStreamSource] = useState<JobContent | null>(null);
  const gen = useMutation(generateJobContent);
  const save = useMutation(createJob);
  const { data: team } = useApi(() => hiringTeamOptions(s.entityId), [s.entityId]);
  const { data: js } = useApi(() => getJobStreetAccount(), [open]);

  useEffect(() => {
    if (open) {
      setS(initial(defaultEntity));
      setStep(0);
      setErrors({});
      setStreamSource(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = <K extends keyof State>(k: K, v: State[K]) => setS((x) => ({ ...x, [k]: v }));
  const branch = branches.find((b) => b.id === s.branchId)!;
  const position = jobPositions.find((p) => p.id === s.positionId);
  const level = position ? levelById(position.levelId) : null;
  const sites = branches.filter((b) => session.allowedEntities.some((e) => e.id === b.entityId));

  const pickPosition = (id: string) => {
    const p = jobPositions.find((x) => x.id === id)!;
    const d = defaultsForPosition(p.id, p.departmentId);
    const lv = levelById(p.levelId)!;
    const min = Math.max(branch.umk, lv.salaryMin);
    setS((x) => ({
      ...x,
      positionId: id,
      title: p.name,
      hiringManagerId:
        x.hiringManagerId || suggestHiringManager(team ?? [], p.departmentId, x.branchId),
      education: d.education,
      minExperience: d.minExperience,
      skills: d.skills,
      skillOptions: d.skillOptions,
      ageMax: d.template === "production" ? 35 : 32,
      employmentType: lv.rank >= 8 ? "Contract (PKWT)" : "Permanent",
      workType: lv.rank >= 8 ? d.jobstreet.workType : "Full time",
      salaryMin: Math.round(min / 50_000) * 50_000,
      salaryMax:
        Math.round(Math.max(min * 1.08, Math.min(lv.salaryMax, min * 1.35)) / 50_000) * 50_000,
      assessmentName: d.assessment.name,
      screening: d.screening.map((q, i) => ({ ...q, id: `new-${i}` })),
      category: d.jobstreet.category,
      subcategory: d.jobstreet.subcategory,
      showSalary: d.template === "production",
      content: null,
    }));
    setStreamSource(null);
  };

  const pickBranch = (id: string) => {
    const b = branches.find((x) => x.id === id)!;
    setS((x) => ({
      ...x,
      branchId: id,
      entityId: b.entityId,
      location: JOBSTREET_LOCATIONS[id] ?? x.location,
      salaryMin: Math.max(x.salaryMin, b.umk),
      salaryMax: Math.max(x.salaryMax, b.umk),
      hiringManagerId: b.entityId === x.entityId ? x.hiringManagerId : "",
    }));
  };

  const validate = (i: number): boolean => {
    const e: Record<string, string> = {};
    if (i === 0) {
      if (!s.positionId) e.positionId = "Choose the position you're hiring for.";
      if (!s.title.trim()) e.title = "Enter the title shown on the ad.";
      if (s.headcount < 1) e.headcount = "At least 1.";
      if (s.salaryMin < branch.umk)
        e.salary = `Minimum is below the ${branch.city} UMK (${idr(branch.umk)}).`;
      else if (s.salaryMax < s.salaryMin) e.salary = "The maximum must be at least the minimum.";
      if (!s.hiringManagerId)
        e.hiringManagerId = "Choose the hiring manager who approves the hire.";
    }
    if (i === 1) {
      if (!s.skills.length)
        e.skills = "Pick at least one key skill. The AI scores applicants against these.";
      if (s.ageMin > s.ageMax) e.age = "Check the age range.";
    }
    if (i === 2) {
      if (!s.content) e.content = "Generate the description with AI or write it yourself.";
      else if (!s.content.summary.trim() || !s.content.requirements.length)
        e.content = "The description needs a summary and requirements.";
    }
    if (i === 4) {
      if (!s.channels.length) e.channels = "Choose at least one channel.";
      if (s.channels.includes("jobstreet") && !s.content?.benefits.length)
        e.channels = "JobStreet requires at least one benefit.";
      if (s.channels.includes("jobstreet") && js && js.credits[s.adType] < 1)
        e.channels = `No ${s.adType} credits left.`;
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const next = () => {
    if (!validate(step)) return;
    setStep((x) => Math.min(STEPS.length - 1, x + 1));
  };

  const generate = async () => {
    try {
      const content = await gen.run({
        title: s.title,
        positionId: s.positionId,
        family: defaultsForPosition(s.positionId, position?.departmentId ?? "").family,
        entityId: s.entityId,
        branchId: s.branchId,
        employmentType: s.employmentType,
        workplace: s.workplace,
        education: s.education,
        minExperience: s.minExperience,
        ageMin: s.ageMin,
        ageMax: s.ageMax,
        skills: s.skills,
        notes: s.notes,
        tone: s.tone,
        feedback: s.feedback,
      });
      setStreamSource(content);
      set("content", null);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const submit = async (publish: boolean) => {
    if (!validate(0)) return setStep(0);
    if (publish) {
      for (const i of [1, 2, 4]) if (!validate(i)) return setStep(i);
    }
    const content: JobContent = s.content ?? {
      summary: "",
      responsibilities: [],
      requirements: [],
      benefits: [],
      sellingPoints: [],
    };
    try {
      const job = await save.run(
        {
          title: s.title,
          positionId: s.positionId,
          entityId: s.entityId,
          branchId: s.branchId,
          departmentId: position!.departmentId,
          employmentType: s.employmentType,
          contractMonths: s.employmentType === "Contract (PKWT)" ? s.contractMonths : null,
          workplace: s.workplace,
          headcount: s.headcount,
          salaryMin: s.salaryMin,
          salaryMax: s.salaryMax,
          closingDate: s.closingDate || null,
          hiringManagerId: s.hiringManagerId,
          recruiterId: session.employee.id,
          interviewerIds: Array.from(new Set([hrInterviewerFor(s.branchId), s.hiringManagerId])),
          education: s.education,
          minExperience: s.minExperience,
          ageMin: s.ageMin,
          ageMax: s.ageMax,
          skills: s.skills,
          content,
          screeningQuestions: s.screening,
          rules: {
            autoAdvance: s.autoAdvanceOn ? s.autoAdvance : null,
            autoReject: s.autoRejectOn ? s.autoReject : null,
            notify: s.notify,
          },
          assessmentName: s.assessmentName,
          channels: s.channels,
          jobstreet: s.channels.includes("jobstreet")
            ? {
                adType: s.adType,
                workType: s.workType,
                category: s.category,
                subcategory: s.subcategory,
                location: s.location,
                showSalary: s.showSalary,
              }
            : null,
          referralBonus: s.channels.includes("referral") ? s.referralBonus : null,
          requisitionId: null,
        },
        publish,
        session.employee.id,
      );
      toast.success(publish ? `${job.title} published` : `${job.title} saved as draft`, {
        description:
          publish && job.jobstreet
            ? "Submitted to JobStreet. You'll be notified when the ad is live."
            : undefined,
      });
      onOpenChange(false);
      navigate({ to: "/recruitment/jobs/$jobId", params: { jobId: job.id } });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="border-b px-6 pb-4 pt-5">
          <DialogTitle>Create job opening</DialogTitle>
          <DialogDescription>
            Step {step + 1} of {STEPS.length}: {STEPS[step]}
          </DialogDescription>
          <ol className="mt-3 flex gap-1.5">
            {STEPS.map((label, i) => (
              <li key={label} className="flex-1">
                <button
                  type="button"
                  onClick={() => (i < step ? setStep(i) : undefined)}
                  className={cn(
                    "block h-1.5 w-full rounded-full transition-colors",
                    i <= step ? "bg-primary" : "bg-muted",
                    i < step && "cursor-pointer",
                  )}
                  aria-label={label}
                />
                <span
                  className={cn(
                    "mt-1.5 hidden text-[11px] sm:block",
                    i === step ? "font-medium text-foreground" : "text-muted-foreground",
                  )}
                >
                  {label}
                </span>
              </li>
            ))}
          </ol>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {step === 0 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Position" error={errors.positionId} className="sm:col-span-2">
                <Select value={s.positionId} onValueChange={pickPosition}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a position" />
                  </SelectTrigger>
                  <SelectContent>
                    {POSITIONS.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}{" "}
                        <span className="text-muted-foreground">
                          ({departmentById(p.departmentId)?.name})
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Title on the ad" error={errors.title} className="sm:col-span-2">
                <Input
                  value={s.title}
                  onChange={(e) => set("title", e.target.value)}
                  placeholder="e.g. QC Inspector (Jewelry)"
                />
              </Field>
              <Field label="Work location">
                <Select value={s.branchId} onValueChange={pickBranch}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {sites.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Company">
                <Input
                  value={session.allowedEntities.find((e) => e.id === s.entityId)?.legalName ?? ""}
                  disabled
                />
              </Field>
              <Field label="Employment type">
                <Select
                  value={s.employmentType}
                  onValueChange={(v) => set("employmentType", v as Job["employmentType"])}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Contract (PKWT)">Contract (PKWT)</SelectItem>
                    <SelectItem value="Permanent">Permanent (PKWTT)</SelectItem>
                    <SelectItem value="Internship">Internship</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              {s.employmentType === "Contract (PKWT)" ? (
                <Field label="Contract length (months)">
                  <Input
                    type="number"
                    min={1}
                    max={60}
                    value={s.contractMonths}
                    onChange={(e) => set("contractMonths", Number(e.target.value))}
                  />
                </Field>
              ) : (
                <Field label="Workplace">
                  <Select
                    value={s.workplace}
                    onValueChange={(v) => set("workplace", v as Job["workplace"])}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="On-site">On-site</SelectItem>
                      <SelectItem value="Hybrid">Hybrid</SelectItem>
                      <SelectItem value="Remote">Remote</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              )}
              <Field label="Headcount needed" error={errors.headcount}>
                <Input
                  type="number"
                  min={1}
                  value={s.headcount}
                  onChange={(e) => set("headcount", Number(e.target.value))}
                />
              </Field>
              <Field label="Closing date">
                <Input
                  type="date"
                  value={s.closingDate}
                  onChange={(e) => set("closingDate", e.target.value)}
                />
              </Field>
              <Field
                label="Monthly salary range (Rp)"
                error={errors.salary}
                hint={
                  level
                    ? `${level.name} band ${idr(level.salaryMin)} – ${idr(level.salaryMax)}. UMK ${branch.city}: ${idr(branch.umk)}`
                    : `UMK ${branch.city}: ${idr(branch.umk)}`
                }
                className="sm:col-span-2"
              >
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    step={50000}
                    value={s.salaryMin}
                    onChange={(e) => set("salaryMin", Number(e.target.value))}
                  />
                  <span className="text-muted-foreground">to</span>
                  <Input
                    type="number"
                    step={50000}
                    value={s.salaryMax}
                    onChange={(e) => set("salaryMax", Number(e.target.value))}
                  />
                </div>
              </Field>
              <Field
                label="Hiring manager"
                error={errors.hiringManagerId}
                className="sm:col-span-2"
                hint="Approves the offer before Human Capital. Also runs the user interview."
              >
                <Select value={s.hiringManagerId} onValueChange={(v) => set("hiringManagerId", v)}>
                  <SelectTrigger>
                    <SelectValue
                      placeholder={team ? "Choose the hiring manager" : "Loading people"}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {(team ?? []).map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}{" "}
                        <span className="text-muted-foreground">
                          ({jobPositions.find((x) => x.id === p.positionId)?.name})
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Minimum education">
                <Select
                  value={s.education}
                  onValueChange={(v) => set("education", v as EducationLevel)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EDUCATION.map((e) => (
                      <SelectItem key={e} value={e}>
                        {e}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Minimum experience (years)">
                <Input
                  type="number"
                  min={0}
                  max={20}
                  value={s.minExperience}
                  onChange={(e) => set("minExperience", Number(e.target.value))}
                />
              </Field>
              <Field label="Age range" error={errors.age} className="sm:col-span-2">
                <div className="flex items-center gap-2 sm:w-1/2">
                  <Input
                    type="number"
                    value={s.ageMin}
                    onChange={(e) => set("ageMin", Number(e.target.value))}
                  />
                  <span className="text-muted-foreground">to</span>
                  <Input
                    type="number"
                    value={s.ageMax}
                    onChange={(e) => set("ageMax", Number(e.target.value))}
                  />
                </div>
              </Field>
              <Field
                label="Key skills"
                error={errors.skills}
                className="sm:col-span-2"
                hint="The AI match score weighs applicants against these skills."
              >
                <SkillPicker
                  value={s.skills}
                  options={s.skillOptions}
                  onChange={(v) => set("skills", v)}
                />
              </Field>
              <Field label="Anything else the AI should know" className="sm:col-span-2">
                <Textarea
                  rows={3}
                  value={s.notes}
                  onChange={(e) => set("notes", e.target.value)}
                  placeholder="e.g. Must be comfortable standing for long periods. Shuttle available from Balaraja."
                />
              </Field>
            </div>
          ) : null}

          {step === 2 ? (
            <DescriptionStep
              s={s}
              set={set}
              error={errors.content}
              generating={gen.pending}
              streamSource={streamSource}
              onStreamDone={(c) => {
                set("content", c);
                setStreamSource(null);
              }}
              onGenerate={generate}
            />
          ) : null}

          {step === 3 ? <PipelineStep s={s} set={set} /> : null}

          {step === 4 ? (
            <div className="space-y-4">
              <ErrorText>{errors.channels}</ErrorText>
              <ChannelCard
                icon={<JobStreetMark className="h-6 w-6 rounded-md text-xs" />}
                title="JobStreet by SEEK"
                description={js ? `Connected as ${js.advertiserName}` : "Checking connection"}
                checked={s.channels.includes("jobstreet")}
                onChange={(v) =>
                  set(
                    "channels",
                    v ? [...s.channels, "jobstreet"] : s.channels.filter((c) => c !== "jobstreet"),
                  )
                }
              >
                <div className="grid gap-3 sm:grid-cols-3">
                  {(["Classic", "StandOut", "Premium"] as AdType[]).map((t) => (
                    <button
                      type="button"
                      key={t}
                      onClick={() => set("adType", t)}
                      className={cn(
                        "rounded-lg border bg-card p-3 text-left transition-colors",
                        s.adType === t
                          ? "border-primary ring-1 ring-primary"
                          : "hover:border-primary/40",
                      )}
                    >
                      <span className="block text-sm font-semibold">{t}</span>
                      <span className="block text-xs text-muted-foreground">
                        {js ? `${idr(js.adCost[t])} per ad` : ""}
                      </span>
                      <span
                        className={cn(
                          "mt-1 block text-xs font-medium",
                          js && js.credits[t] < 3 ? "text-warning" : "text-success",
                        )}
                      >
                        {js ? `${num(js.credits[t])} credits left` : ""}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field label="Work type">
                    <Select
                      value={s.workType}
                      onValueChange={(v) => set("workType", v as WorkType)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {WORK_TYPES.map((w) => (
                          <SelectItem key={w} value={w}>
                            {w}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="JobStreet location">
                    <Input value={s.location} onChange={(e) => set("location", e.target.value)} />
                  </Field>
                  <Field label="Category">
                    <Select
                      value={s.category}
                      onValueChange={(v) =>
                        setS((x) => ({
                          ...x,
                          category: v,
                          subcategory: JOBSTREET_CATEGORIES[v]![0]!,
                        }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.keys(JOBSTREET_CATEGORIES).map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="Subcategory">
                    <Select value={s.subcategory} onValueChange={(v) => set("subcategory", v)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(JOBSTREET_CATEGORIES[s.category] ?? []).map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
                <label className="mt-3 flex items-center justify-between gap-3 text-sm">
                  <span>
                    Show salary on the ad{" "}
                    <span className="text-muted-foreground">
                      ({idr(s.salaryMin)} – {idr(s.salaryMax)})
                    </span>
                  </span>
                  <Switch checked={s.showSalary} onCheckedChange={(v) => set("showSalary", v)} />
                </label>
                <p className="mt-3 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
                  Publishing uses 1 {s.adType} ad credit. SEEK reviews every ad before it goes live;
                  most ads pass within minutes and always within 24 hours.
                </p>
              </ChannelCard>
              <ChannelCard
                icon={<Globe className="h-5 w-5 text-plum" />}
                title="SBP career page"
                description={`karir.sbpgroup.id/lowongan/${slug(s.title || "job")}`}
                checked={s.channels.includes("career-page")}
                onChange={(v) =>
                  set(
                    "channels",
                    v
                      ? [...s.channels, "career-page"]
                      : s.channels.filter((c) => c !== "career-page"),
                  )
                }
              />
              <ChannelCard
                icon={<Users className="h-5 w-5 text-primary" />}
                title="Employee referral"
                description="Shared with employees in SBP People mobile. The referrer is paid after the hire passes probation."
                checked={s.channels.includes("referral")}
                onChange={(v) =>
                  set(
                    "channels",
                    v ? [...s.channels, "referral"] : s.channels.filter((c) => c !== "referral"),
                  )
                }
              >
                <Field label="Referral bonus (Rp)">
                  <Input
                    type="number"
                    step={50000}
                    value={s.referralBonus}
                    onChange={(e) => set("referralBonus", Number(e.target.value))}
                    className="sm:w-48"
                  />
                </Field>
              </ChannelCard>
              <div className="rounded-xl border bg-muted/40 p-4 text-sm">
                <p className="font-semibold">{s.title || "Untitled job"}</p>
                <p className="mt-0.5 text-muted-foreground">
                  {branch.name}, {s.employmentType}, {s.headcount}{" "}
                  {s.headcount === 1 ? "hire" : "hires"}, {idr(s.salaryMin)} – {idr(s.salaryMax)}
                </p>
                <p className="mt-1 text-muted-foreground">
                  AI screening: {s.autoAdvanceOn ? `advance at ${s.autoAdvance}+` : "manual review"}
                  {s.autoRejectOn ? `, reject below ${s.autoReject}` : ""}. Assessment:{" "}
                  {s.assessmentName}.
                </p>
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-card px-6 py-3">
          <Button
            variant="ghost"
            onClick={() => (step === 0 ? onOpenChange(false) : setStep(step - 1))}
          >
            <ChevronLeft /> {step === 0 ? "Cancel" : "Back"}
          </Button>
          <div className="flex gap-2">
            <Button
              variant="outline"
              disabled={save.pending || !s.positionId}
              onClick={() => submit(false)}
            >
              Save as draft
            </Button>
            {step < STEPS.length - 1 ? (
              <Button onClick={next} disabled={step === 2 && (gen.pending || !!streamSource)}>
                Continue <ChevronRight />
              </Button>
            ) : (
              <Button onClick={() => submit(true)} disabled={save.pending}>
                {save.pending ? <Loader2 className="animate-spin" /> : <Check />} Publish job
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  error,
  hint,
  className,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <Label className="mb-1.5 block">{label}</Label>
      {children}
      {hint && !error ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

function SkillPicker({
  value,
  options,
  onChange,
}: {
  value: string[];
  options: string[];
  onChange: (v: string[]) => void;
}) {
  const [custom, setCustom] = useState("");
  const all = Array.from(new Set([...options, ...value]));
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {all.map((o) => {
          const on = value.includes(o);
          return (
            <button
              key={o}
              type="button"
              onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                on
                  ? "border-primary/30 bg-magenta-soft text-primary"
                  : "bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {on ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
              {o}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex gap-2">
        <Input
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          placeholder="Add another skill"
          className="h-8 sm:w-64"
          onKeyDown={(e) => {
            if (e.key === "Enter" && custom.trim()) {
              e.preventDefault();
              onChange([...value, custom.trim()]);
              setCustom("");
            }
          }}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!custom.trim()}
          onClick={() => {
            onChange([...value, custom.trim()]);
            setCustom("");
          }}
        >
          Add
        </Button>
      </div>
    </div>
  );
}

function formatContent(c: JobContent) {
  return [
    c.summary,
    "",
    "Responsibilities",
    ...c.responsibilities.map((x) => `• ${x}`),
    "",
    "Requirements",
    ...c.requirements.map((x) => `• ${x}`),
    "",
    "Benefits",
    ...c.benefits.map((x) => `• ${x}`),
  ].join("\n");
}

function DescriptionStep({
  s,
  set,
  error,
  generating,
  streamSource,
  onStreamDone,
  onGenerate,
}: {
  s: State;
  set: <K extends keyof State>(k: K, v: State[K]) => void;
  error?: string;
  generating: boolean;
  streamSource: JobContent | null;
  onStreamDone: (c: JobContent) => void;
  onGenerate: () => void;
}) {
  const text = useMemo(() => (streamSource ? formatContent(streamSource) : null), [streamSource]);
  const { shown, done } = useStreamingText(text, 9);
  useEffect(() => {
    if (streamSource && done) onStreamDone(streamSource);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, streamSource]);

  const c = s.content;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-plum/15 bg-secondary/40 p-4">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm font-semibold text-plum">
            <Wand2 className="h-4 w-4" /> Write with AI
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Uses the position, site, requirements and SBP's standard benefits for{" "}
            {s.employmentType === "Permanent" ? "office" : "operational"} roles.
          </p>
        </div>
        <Select value={s.tone} onValueChange={(v) => set("tone", v as State["tone"])}>
          <SelectTrigger className="h-9 w-36 bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="Professional">Professional</SelectItem>
            <SelectItem value="Friendly">Friendly</SelectItem>
            <SelectItem value="Concise">Concise</SelectItem>
          </SelectContent>
        </Select>
        <Button onClick={onGenerate} disabled={generating || !!streamSource}>
          {generating ? <Loader2 className="animate-spin" /> : c ? <RefreshCw /> : <Sparkles />}
          {c ? "Regenerate" : "Generate with AI"}
        </Button>
      </div>
      {c ? (
        <div>
          <Label className="mb-1.5 block text-xs">Feedback for the next version (optional)</Label>
          <Input
            value={s.feedback}
            onChange={(e) => set("feedback", e.target.value)}
            placeholder="e.g. Mention the shuttle from Balaraja and night-shift allowance"
          />
        </div>
      ) : null}
      <ErrorText>{error}</ErrorText>

      {generating ? (
        <AiThinking
          steps={[
            "Reading the role and requirements",
            `Checking SBP benefits for ${s.title || "this role"}`,
            "Writing the job description",
            "Checking JobStreet ad rules",
          ]}
        />
      ) : streamSource ? (
        <div className="rounded-xl border bg-card p-4">
          <div className="mb-2 flex items-center gap-2">
            <AiLabel>Writing</AiLabel>
          </div>
          <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-foreground">
            {shown}
            <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-primary align-middle" />
          </pre>
        </div>
      ) : c ? (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <AiLabel>Generated</AiLabel>
            <span className="text-xs text-muted-foreground">
              Review and edit before publishing.
            </span>
          </div>
          <EditBlock
            label="Summary"
            value={c.summary}
            onChange={(v) => set("content", { ...c, summary: v })}
            rows={4}
          />
          <EditBlock
            label="Responsibilities (one per line)"
            value={c.responsibilities.join("\n")}
            onChange={(v) => set("content", { ...c, responsibilities: lines(v) })}
          />
          <EditBlock
            label="Requirements (one per line)"
            value={c.requirements.join("\n")}
            onChange={(v) => set("content", { ...c, requirements: lines(v) })}
          />
          <EditBlock
            label="Benefits (one per line)"
            value={c.benefits.join("\n")}
            onChange={(v) => set("content", { ...c, benefits: lines(v) })}
          />
          <EditBlock
            label="JobStreet selling points (up to 3)"
            value={c.sellingPoints.join("\n")}
            onChange={(v) => set("content", { ...c, sellingPoints: lines(v).slice(0, 3) })}
            rows={3}
          />
        </div>
      ) : (
        <div className="rounded-xl border border-dashed p-6 text-center">
          <p className="text-sm font-medium">No description yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Generate a first draft with AI, or start from a blank template.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() =>
              set("content", {
                summary: "",
                responsibilities: [],
                requirements: [],
                benefits: [],
                sellingPoints: [],
              })
            }
          >
            Write it myself
          </Button>
        </div>
      )}
    </div>
  );
}

function EditBlock({
  label,
  value,
  onChange,
  rows = 5,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
}) {
  return (
    <div>
      <Label className="mb-1.5 block text-xs">{label}</Label>
      <Textarea
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="text-sm"
      />
    </div>
  );
}

function PipelineStep({
  s,
  set,
}: {
  s: State;
  set: <K extends keyof State>(k: K, v: State[K]) => void;
}) {
  const d = s.positionId
    ? defaultsForPosition(
        s.positionId,
        jobPositions.find((p) => p.id === s.positionId)!.departmentId,
      )
    : null;
  const template = d?.template ?? "production";
  const stages =
    template === "production"
      ? [
          "Applied",
          "AI screening",
          s.assessmentName || "Practical test",
          "HR interview",
          "User interview",
          "Offer",
          "Hired",
        ]
      : [
          "Applied",
          "AI screening",
          s.assessmentName || "Online assessment",
          "HR interview",
          "User interview",
          "Offer",
          "Hired",
        ];
  const [q, setQ] = useState("");
  const ASSESSMENTS = Array.from(
    new Set(
      [
        d?.assessment.name ?? "",
        "Basic numeracy and accuracy",
        "Excel for finance",
        "AI video screening",
        "Operational readiness test",
      ].filter(Boolean),
    ),
  );
  return (
    <div className="space-y-5">
      <section>
        <h3 className="text-sm font-semibold">Hiring stages</h3>
        <p className="text-xs text-muted-foreground">
          SBP {template === "production" ? "production and warehouse" : "office"} template.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {stages.map((st, i) => (
            <span key={st} className="inline-flex items-center gap-1.5">
              <span
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs font-medium",
                  i === 1 ? "border-plum/20 bg-secondary text-plum" : "bg-card",
                )}
              >
                {st}
              </span>
              {i < stages.length - 1 ? (
                <ChevronRight className="h-3 w-3 text-muted-foreground" />
              ) : null}
            </span>
          ))}
        </div>
      </section>
      <section className="grid gap-4 sm:grid-cols-2">
        <Field label="Assessment">
          <Select value={s.assessmentName} onValueChange={(v) => set("assessmentName", v)}>
            <SelectTrigger>
              <SelectValue placeholder="Choose an assessment" />
            </SelectTrigger>
            <SelectContent>
              {ASSESSMENTS.map((a) => (
                <SelectItem key={a} value={a}>
                  {a}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </section>
      <section className="rounded-xl border bg-card p-4">
        <div className="mb-3 flex items-center gap-2">
          <h3 className="text-sm font-semibold">AI screening rules</h3>
          <AiLabel />
        </div>
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>Advance to AI screening when the match score is at least</span>
            <span className="flex items-center gap-2">
              <Input
                type="number"
                className="h-8 w-20"
                value={s.autoAdvance}
                disabled={!s.autoAdvanceOn}
                onChange={(e) => set("autoAdvance", Number(e.target.value))}
              />
              <Switch checked={s.autoAdvanceOn} onCheckedChange={(v) => set("autoAdvanceOn", v)} />
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>Reject automatically when the match score is below</span>
            <span className="flex items-center gap-2">
              <Input
                type="number"
                className="h-8 w-20"
                value={s.autoReject}
                disabled={!s.autoRejectOn}
                onChange={(e) => set("autoReject", Number(e.target.value))}
              />
              <Switch checked={s.autoRejectOn} onCheckedChange={(v) => set("autoRejectOn", v)} />
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span>Email candidates when they're rejected automatically</span>
            <Switch checked={s.notify} onCheckedChange={(v) => set("notify", v)} />
          </div>
        </div>
      </section>
      <section>
        <h3 className="text-sm font-semibold">Screening questions</h3>
        <p className="text-xs text-muted-foreground">
          Asked on JobStreet and the career page. A knockout answer flags the applicant.
        </p>
        <ul className="mt-2 divide-y rounded-lg border bg-card">
          {s.screening.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
              <span className="min-w-0 flex-1">{x.question}</span>
              <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                {x.type === "yes-no"
                  ? "Yes/No"
                  : x.type === "number"
                    ? "Number"
                    : x.type === "choice"
                      ? "Choice"
                      : "Short answer"}
              </span>
              {x.type === "yes-no" ? (
                <Select
                  value={x.knockout ?? "none"}
                  onValueChange={(v) =>
                    set(
                      "screening",
                      s.screening.map((y) =>
                        y.id === x.id
                          ? { ...y, knockout: v === "none" ? null : (v as "Yes" | "No") }
                          : y,
                      ),
                    )
                  }
                >
                  <SelectTrigger className="h-7 w-36 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No knockout</SelectItem>
                    <SelectItem value="No">Knockout if No</SelectItem>
                    <SelectItem value="Yes">Knockout if Yes</SelectItem>
                  </SelectContent>
                </Select>
              ) : null}
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                aria-label="Remove question"
                onClick={() =>
                  set(
                    "screening",
                    s.screening.filter((y) => y.id !== x.id),
                  )
                }
              >
                <Trash2 />
              </Button>
            </li>
          ))}
          {!s.screening.length ? (
            <li className="px-3 py-3 text-sm text-muted-foreground">No screening questions.</li>
          ) : null}
        </ul>
        <div className="mt-2 flex gap-2">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Add a yes/no question"
            className="h-9"
          />
          <Button
            variant="outline"
            className="h-9"
            disabled={!q.trim()}
            onClick={() => {
              set("screening", [
                ...s.screening,
                { id: `new-${Date.now()}`, question: q.trim(), type: "yes-no", knockout: null },
              ]);
              setQ("");
            }}
          >
            <Plus /> Add
          </Button>
        </div>
      </section>
    </div>
  );
}

function ChannelCard({
  icon,
  title,
  description,
  checked,
  onChange,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn("rounded-xl border bg-card", checked && "border-primary/30")}>
      <label className="flex cursor-pointer items-center gap-3 px-4 py-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{title}</span>
          <span className="block truncate text-xs text-muted-foreground">{description}</span>
        </span>
        <Switch checked={checked} onCheckedChange={onChange} />
      </label>
      {checked && children ? <div className="border-t px-4 py-4">{children}</div> : null}
    </div>
  );
}
