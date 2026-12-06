import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import {
  Banknote,
  Briefcase,
  Clock,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  Save,
  Sparkles,
} from "lucide-react";
import { Panel, Segmented, EmptyState } from "@/components/app/page";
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
import { fmtDate, fmtRelative, idr, num, pct } from "@/lib/format";
import { CHART, axisProps } from "@/lib/chart-colors";
import { branchById, departmentById, entityById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import {
  hiringTeamOptions,
  jobAdPath,
  listActivity,
  updateJob,
  AD_COST,
  type JobRow,
} from "@/lib/api/recruitment";
import { AiLabel, ErrorText, JobStreetMark, JobStreetStatus, daysLeft, relLower } from "./shared";

export function JobAdTab({ job }: { job: JobRow }) {
  const [view, setView] = useState<"jobstreet" | "career">(job.jobstreet ? "jobstreet" : "career");
  const ent = entityById(job.entityId)!;
  const site = branchById(job.branchId)!;
  const js = job.jobstreet;
  const fromJs = js ? js.daily.reduce((a, b) => a + b, 0) : 0;
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px] [&>*]:min-w-0">
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: "jobstreet", label: "JobStreet ad" },
              { value: "career", label: "Career page" },
            ]}
          />
          <Button variant="outline" size="sm" asChild>
            <a href={jobAdPath(job.id)}>
              <Download /> Download PDF
            </a>
          </Button>
        </div>
        <article className="overflow-hidden rounded-xl border bg-card">
          {view === "jobstreet" ? (
            <div className="flex items-center justify-between gap-2 bg-[#0d3880] px-5 py-2.5 text-xs text-white/85">
              <span className="inline-flex items-center gap-2 font-semibold text-white">
                <JobStreetMark className="bg-white text-[#0d3880]" /> JobStreet by SEEK
              </span>
              <span>{js ? `${js.adType} ad` : "Not posted"}</span>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 border-b bg-secondary/60 px-5 py-2.5 text-xs text-plum">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Globe className="h-3.5 w-3.5" /> karir.sbpgroup.id
              </span>
              <span>/lowongan/{job.code.toLowerCase()}</span>
            </div>
          )}
          <div className="space-y-5 p-5 sm:p-6">
            <div className="flex items-start gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-plum text-lg font-bold text-white">
                {ent.code}
              </span>
              <div className="min-w-0">
                <h2 className="text-xl font-bold leading-tight">{job.title}</h2>
                <p className="text-sm text-muted-foreground">{ent.legalName}</p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-4 w-4" />{" "}
                    {view === "jobstreet" && js ? js.location : `${site.name}, ${site.city}`}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Briefcase className="h-4 w-4" />{" "}
                    {view === "jobstreet" && js
                      ? `${js.subcategory} (${js.category})`
                      : departmentById(job.departmentId)?.name}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-4 w-4" />{" "}
                    {view === "jobstreet" && js ? js.workType : job.employmentType}
                    {job.workplace !== "On-site" ? `, ${job.workplace}` : ""}
                  </span>
                  {!js || js.showSalary || view === "career" ? (
                    <span className="inline-flex items-center gap-1">
                      <Banknote className="h-4 w-4" /> {idr(job.salaryMin)} – {idr(job.salaryMax)}{" "}
                      per month
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
            {view === "jobstreet" && job.sellingPoints.length ? (
              <ul className="grid gap-2 sm:grid-cols-3">
                {job.sellingPoints.map((s) => (
                  <li key={s} className="rounded-lg bg-muted px-3 py-2 text-sm font-medium">
                    {s}
                  </li>
                ))}
              </ul>
            ) : null}
            {job.aiDraft ? (
              <p className="flex items-center gap-2 rounded-lg bg-secondary/60 px-3 py-2 text-sm text-plum">
                <Sparkles className="h-4 w-4" /> Written by AI. Review it in Settings before
                publishing.
              </p>
            ) : null}
            <p className="text-sm leading-relaxed">{job.summary}</p>
            <AdList title="What you'll do" items={job.responsibilities} />
            <AdList title="What we're looking for" items={job.requirementsText} />
            <AdList title="What we offer" items={job.benefits} />
            <p className="border-t pt-4 text-xs text-muted-foreground">
              {job.openedAt ? `Posted ${fmtDate(job.openedAt)}` : "Not published yet"}
              {job.closingDate ? `. Applications close ${fmtDate(job.closingDate)}` : ""}.{" "}
              {ent.legalName} is an equal opportunity employer.
            </p>
          </div>
        </article>
      </div>
      <div className="space-y-4">
        <Panel
          title="JobStreet ad performance"
          description={js?.postedAt ? `Posted ${relLower(js.postedAt)}` : undefined}
        >
          {js ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <JobStreetStatus posting={js} />
                {js.jobStreetId ? (
                  <span className="text-xs text-muted-foreground">ID {js.jobStreetId}</span>
                ) : null}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Views" value={num(js.views)} />
                <Stat label="Apply starts" value={num(js.applyStarts)} />
                <Stat label="Applied, 14 days" value={num(fromJs)} />
                <Stat
                  label="Apply rate"
                  value={js.applyStarts ? pct((fromJs / js.applyStarts) * 100, 0) : "-"}
                />
              </div>
              <div>
                <p className="mb-1 text-xs text-muted-foreground">
                  Applications per day, last 14 days
                </p>
                <div className="h-24">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={js.daily.map((v, i) => ({ d: i - 13, v }))}
                      margin={{ top: 4, right: 0, left: 0, bottom: 0 }}
                    >
                      <XAxis dataKey="d" hide />
                      <Tooltip
                        cursor={{ fill: CHART.grid }}
                        formatter={(v) => [`${v} applications`, ""]}
                        labelFormatter={(d) =>
                          Number(d) === 0 ? "Today" : `${-Number(d)} days ago`
                        }
                      />
                      <Bar dataKey="v" fill={CHART.magenta} radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <dl className="space-y-1.5 border-t pt-3 text-sm">
                <Row k="Ad type" v={`${js.adType}, ${idr(AD_COST[js.adType])}`} />
                <Row
                  k="Expires"
                  v={
                    js.expiresAt
                      ? `${fmtDate(js.expiresAt)}${(daysLeft(js.expiresAt) ?? 0) > 0 ? ` (${daysLeft(js.expiresAt)} days)` : ""}`
                      : "-"
                  }
                />
                <Row k="Salary on ad" v={js.showSalary ? "Shown" : "Hidden"} />
              </dl>
              {js.jobStreetId && js.status === "live" ? (
                <Button variant="outline" size="sm" className="w-full" asChild>
                  <a
                    href={`https://id.jobstreet.com/job/${js.jobStreetId}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink /> View on JobStreet
                  </a>
                </Button>
              ) : null}
            </div>
          ) : (
            <EmptyState
              title="Not posted to JobStreet"
              description={
                job.status === "draft"
                  ? "Publish the job to post it with one ad credit."
                  : "This job uses other channels only."
              }
              className="py-6"
            />
          )}
        </Panel>
        <Panel title="Channels">
          <ul className="space-y-2 text-sm">
            <li className="flex justify-between">
              <span>Career page</span>
              <span className="text-muted-foreground">
                {job.channels.includes("career-page")
                  ? job.status === "open"
                    ? "Listed"
                    : "Not listed"
                  : "Off"}
              </span>
            </li>
            <li className="flex justify-between">
              <span>Employee referral</span>
              <span className="text-muted-foreground">
                {job.channels.includes("referral") ? `Bonus ${idr(job.referralBonus ?? 0)}` : "Off"}
              </span>
            </li>
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function AdList({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <section>
      <h3 className="mb-1.5 text-sm font-semibold">{title}</h3>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-bold tabular">{value}</p>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="text-right font-medium">{v}</dd>
    </div>
  );
}

const toLines = (s: string) =>
  s
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);

export function JobSettingsTab({ job, readOnly }: { job: JobRow; readOnly?: boolean }) {
  const { data: team } = useApi(() => hiringTeamOptions(job.entityId), [job.entityId]);
  const save = useMutation(updateJob);
  const [f, setF] = useState(() => init(job));
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setF(init(job)), [job.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function init(j: JobRow) {
    return {
      headcount: j.headcount,
      closingDate: j.closingDate ?? "",
      salaryMin: j.salaryMin,
      salaryMax: j.salaryMax,
      hiringManagerId: j.hiringManagerId,
      advOn: j.rules.autoAdvance !== null,
      adv: j.rules.autoAdvance ?? 75,
      rejOn: j.rules.autoReject !== null,
      rej: j.rules.autoReject ?? 50,
      notify: j.rules.notify,
      summary: j.summary,
      responsibilities: j.responsibilities.join("\n"),
      requirements: j.requirementsText.join("\n"),
      benefits: j.benefits.join("\n"),
    };
  }
  const set = (k: keyof typeof f, v: unknown) => setF((x) => ({ ...x, [k]: v }));

  const submit = async () => {
    setErr(null);
    try {
      await save.run(job.id, {
        headcount: f.headcount,
        closingDate: f.closingDate || null,
        salaryMin: f.salaryMin,
        salaryMax: f.salaryMax,
        hiringManagerId: f.hiringManagerId,
        interviewerIds: Array.from(
          new Set([job.interviewerIds[0]!, f.hiringManagerId, ...job.interviewerIds.slice(2)]),
        ),
        rules: {
          autoAdvance: f.advOn ? f.adv : null,
          autoReject: f.rejOn ? f.rej : null,
          notify: f.notify,
        },
        summary: f.summary,
        responsibilities: toLines(f.responsibilities),
        requirementsText: toLines(f.requirements),
        benefits: toLines(f.benefits),
      });
      toast.success("Job settings saved", {
        description:
          job.status === "open" && job.channels.length
            ? "Changes sync to JobStreet and the career page."
            : undefined,
      });
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
      <Panel title="Opening">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label className="mb-1.5 block">Headcount needed</Label>
            <Input
              type="number"
              min={1}
              value={f.headcount}
              disabled={readOnly}
              onChange={(e) => set("headcount", Number(e.target.value))}
            />
          </div>
          <div>
            <Label className="mb-1.5 block">Closing date</Label>
            <Input
              type="date"
              value={f.closingDate}
              disabled={readOnly}
              onChange={(e) => set("closingDate", e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <Label className="mb-1.5 block">Salary range (Rp per month)</Label>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                step={50000}
                value={f.salaryMin}
                disabled={readOnly}
                onChange={(e) => set("salaryMin", Number(e.target.value))}
              />
              <span className="text-muted-foreground">to</span>
              <Input
                type="number"
                step={50000}
                value={f.salaryMax}
                disabled={readOnly}
                onChange={(e) => set("salaryMax", Number(e.target.value))}
              />
            </div>
          </div>
          <div className="sm:col-span-2">
            <Label className="mb-1.5 block">Hiring manager</Label>
            <Select
              value={f.hiringManagerId}
              onValueChange={(v) => set("hiringManagerId", v)}
              disabled={readOnly}
            >
              <SelectTrigger>
                <SelectValue placeholder={employeeById(f.hiringManagerId)?.fullName} />
              </SelectTrigger>
              <SelectContent>
                {(team ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2 text-sm">
            <p className="mb-1 text-xs text-muted-foreground">Interviewers</p>
            <p>{job.interviewerIds.map((id) => employeeById(id)?.fullName).join(", ")}</p>
            <p className="mt-2 text-xs text-muted-foreground">Recruiter</p>
            <p>{employeeById(job.recruiterId)?.fullName}</p>
            {job.requisitionId ? (
              <>
                <p className="mt-2 text-xs text-muted-foreground">Manpower requisition</p>
                <p>{job.requisitionId}, approved headcount request</p>
              </>
            ) : null}
          </div>
        </div>
      </Panel>
      <Panel
        title={
          <span className="inline-flex items-center gap-2">
            AI screening rules <AiLabel />
          </span>
        }
      >
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>Advance to AI screening at score</span>
            <span className="flex items-center gap-2">
              <Input
                type="number"
                className="h-8 w-20"
                value={f.adv}
                disabled={!f.advOn || readOnly}
                onChange={(e) => set("adv", Number(e.target.value))}
              />
              <Switch
                checked={f.advOn}
                disabled={readOnly}
                onCheckedChange={(v) => set("advOn", v)}
              />
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>Reject automatically below score</span>
            <span className="flex items-center gap-2">
              <Input
                type="number"
                className="h-8 w-20"
                value={f.rej}
                disabled={!f.rejOn || readOnly}
                onChange={(e) => set("rej", Number(e.target.value))}
              />
              <Switch
                checked={f.rejOn}
                disabled={readOnly}
                onCheckedChange={(v) => set("rejOn", v)}
              />
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span>Email auto-rejected applicants</span>
            <Switch
              checked={f.notify}
              disabled={readOnly}
              onCheckedChange={(v) => set("notify", v)}
            />
          </div>
          <div className="border-t pt-3">
            <p className="mb-1.5 text-xs text-muted-foreground">
              The AI scores every applicant against
            </p>
            <ul className="flex flex-wrap gap-1.5">
              {job.requirements.map((r) => (
                <li key={r.id} className="rounded-full border bg-card px-2.5 py-1 text-xs">
                  {r.label}
                </li>
              ))}
            </ul>
          </div>
          <div className="border-t pt-3">
            <p className="text-xs text-muted-foreground">Assessment</p>
            <p>
              {job.assessment.name}, {job.assessment.durationMin} minutes (
              {job.assessment.kind === "video"
                ? "recorded video answers"
                : job.assessment.kind === "practical"
                  ? "on-site practical"
                  : "online"}
              )
            </p>
          </div>
        </div>
      </Panel>
      <Panel
        title="Job description"
        className="lg:col-span-2"
        actions={job.aiDraft ? <AiLabel>AI draft, review before publishing</AiLabel> : null}
      >
        <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
          <div className="lg:col-span-2">
            <Label className="mb-1.5 block">Summary</Label>
            <Textarea
              rows={3}
              value={f.summary}
              disabled={readOnly}
              onChange={(e) => set("summary", e.target.value)}
            />
          </div>
          <div>
            <Label className="mb-1.5 block">Responsibilities (one per line)</Label>
            <Textarea
              rows={6}
              value={f.responsibilities}
              disabled={readOnly}
              onChange={(e) => set("responsibilities", e.target.value)}
            />
          </div>
          <div>
            <Label className="mb-1.5 block">Requirements (one per line)</Label>
            <Textarea
              rows={6}
              value={f.requirements}
              disabled={readOnly}
              onChange={(e) => set("requirements", e.target.value)}
            />
          </div>
          <div className="lg:col-span-2">
            <Label className="mb-1.5 block">Benefits (one per line)</Label>
            <Textarea
              rows={5}
              value={f.benefits}
              disabled={readOnly}
              onChange={(e) => set("benefits", e.target.value)}
            />
          </div>
        </div>
      </Panel>
      {!readOnly ? (
        <div className="flex items-center justify-end gap-3 lg:col-span-2">
          <ErrorText>{err}</ErrorText>
          <Button variant="outline" onClick={() => setF(init(job))}>
            Discard changes
          </Button>
          <Button onClick={submit} disabled={save.pending}>
            {save.pending ? <Loader2 className="animate-spin" /> : <Save />} Save changes
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function JobActivityTab({ jobId }: { jobId: string }) {
  const { data } = useApi(() => listActivity(undefined, jobId), [jobId]);
  if (!data) return null;
  if (!data.length) return <EmptyState title="No activity yet" />;
  return (
    <Panel>
      <ol className="relative space-y-4 border-l pl-5">
        {data.map((a) => (
          <li key={a.id} className="relative">
            <span className="absolute -left-[27px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full border bg-card">
              {a.kind === "ai" ? (
                <Sparkles className="h-2.5 w-2.5 text-plum" />
              ) : a.kind === "jobstreet" ? (
                <JobStreetMark className="h-3 w-3 text-[6px]" />
              ) : (
                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/60" />
              )}
            </span>
            <p className="text-sm">{a.text}</p>
            <p className="text-xs text-muted-foreground">{fmtRelative(a.at)}</p>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

export { axisProps };
