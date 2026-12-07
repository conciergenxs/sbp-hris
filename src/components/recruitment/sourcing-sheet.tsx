import { useState } from "react";
import { toast } from "sonner";
import { Check, ExternalLink, Loader2, RotateCcw } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useMutation } from "@/lib/use-api";
import { addDays, today } from "@/mocks/dates";
import { fmtDate, fmtDayMonth, fmtRelative, num, pct } from "@/lib/format";
import { CHART, axisProps } from "@/lib/chart-colors";
import {
  approveAd,
  sendAdFeedback,
  type JobStreetAd,
  type RecruitmentRow,
} from "@/lib/api/recruitment";
import { AdStatusBadge, JobStreetMark } from "./shared";

/** The ad's poster: the visual JobStreet shows on the listing and in the app. */
function AdPoster({ rec }: { rec: RecruitmentRow }) {
  const ad = rec.ad;
  return (
    <div className="relative overflow-hidden rounded-lg border bg-plum-900 p-5 text-white">
      <div
        className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-primary/40"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -bottom-16 -left-10 h-28 w-28 rounded-full bg-amber/25"
        aria-hidden
      />
      <div className="relative flex items-center gap-2">
        <img src="/brand/sbp-logo-white.png" alt="SBP Group" className="h-6 w-auto" />
        <span className="ml-auto rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-medium">
          We're hiring
        </span>
      </div>
      <p className="relative mt-5 text-2xl font-bold leading-tight tracking-[-0.02em]">
        {ad.title}
      </p>
      <p className="relative mt-1 text-sm text-white/80">{rec.entityName}</p>
      <p className="relative text-sm text-white/80">{ad.location}</p>
      <ul className="relative mt-4 space-y-1 text-sm">
        {ad.highlights.map((h) => (
          <li key={h} className="flex items-start gap-2">
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber" />
            {h}
          </li>
        ))}
      </ul>
      <div className="relative mt-4 flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-primary px-2.5 py-1 font-semibold">{ad.salaryLabel}</span>
        <span className="rounded-full bg-white/15 px-2.5 py-1">{ad.workType}</span>
        <span className="ml-auto inline-flex items-center gap-1.5 text-white/80">
          <JobStreetMark /> Apply on JobStreet
        </span>
      </div>
    </div>
  );
}

function AdCard({ rec }: { rec: RecruitmentRow }) {
  const ad = rec.ad;
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [text, setText] = useState("");
  const [expanded, setExpanded] = useState(false);
  const approve = useMutation(approveAd);
  const feedback = useMutation(sendAdFeedback);
  const compact = ad.status === "live" && !expanded;
  const posted = ["submitting", "in-review", "live", "expired", "deleted"].includes(ad.status);

  const submit = async () => {
    try {
      await feedback.run(rec.id, text);
      toast("Feedback sent to AI", { description: "AI is redrafting the ad." });
      setText("");
      setFeedbackOpen(false);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="space-y-3 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-semibold">JobStreet ad</div>
        <AdStatusBadge ad={ad} />
      </div>

      {ad.status === "generating" ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" /> AI is drafting the ad…
        </div>
      ) : (
        <>
          {!compact ? <AdPoster rec={rec} /> : null}
          <pre
            className={
              compact
                ? "line-clamp-3 whitespace-pre-wrap rounded-lg border bg-muted/30 p-3 font-sans text-sm leading-relaxed text-foreground/85"
                : "max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg border bg-muted/30 p-3 font-sans text-sm leading-relaxed text-foreground/85"
            }
          >
            {ad.content}
          </pre>
          {ad.status === "live" ? (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="text-xs font-medium text-primary hover:underline"
            >
              {expanded ? "Show less" : "Show full ad"}
            </button>
          ) : null}
        </>
      )}

      {ad.lastFeedback ? (
        <div className="border-l-2 border-amber py-0.5 pl-3 text-xs text-muted-foreground">
          Last feedback: "{ad.lastFeedback}"
        </div>
      ) : null}

      {posted && ad.status !== "live" && ad.jobStreetId ? (
        <p className="text-xs text-muted-foreground">JobStreet ad ID {ad.jobStreetId}</p>
      ) : null}
      {ad.status === "submitting" ? (
        <p className="text-xs text-muted-foreground">Submitting the ad to JobStreet…</p>
      ) : null}
      {ad.status === "in-review" ? (
        <p className="text-xs text-muted-foreground">
          SEEK is reviewing the ad. It goes live as soon as it's approved.
        </p>
      ) : null}

      {ad.status === "live" && ad.url ? (
        <a
          href={ad.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
        >
          View live ad <ExternalLink className="h-3 w-3" />
        </a>
      ) : null}

      {ad.status === "awaiting-approval" && !feedbackOpen ? (
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={() => setFeedbackOpen(true)}>
            <RotateCcw /> Feedback
          </Button>
          <Button
            className="flex-1"
            disabled={approve.pending}
            onClick={async () => {
              try {
                await approve.run(rec.id);
                toast.success("JobStreet ad approved", {
                  description: "Submitting to JobStreet. It goes live after SEEK review.",
                });
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}
          >
            {approve.pending ? <Loader2 className="animate-spin" /> : <Check />} Approve & post
          </Button>
        </div>
      ) : null}

      {ad.status === "awaiting-approval" && feedbackOpen ? (
        <div className="space-y-2">
          <Textarea
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="What should AI change about this draft?"
            aria-label="Feedback for AI"
            className="min-h-[80px] text-sm"
          />
          <div className="flex gap-2">
            <Button
              variant="ghost"
              className="flex-1"
              onClick={() => {
                setFeedbackOpen(false);
                setText("");
              }}
            >
              Cancel
            </Button>
            <Button className="flex-1" disabled={!text.trim() || feedback.pending} onClick={submit}>
              {feedback.pending ? <Loader2 className="animate-spin" /> : null}
              Send feedback
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function StatTile({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-lg border bg-card px-3 py-2.5">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-0.5 text-xl font-bold tabular">{value}</div>
      <div className="min-h-4 text-xs text-muted-foreground">{detail}</div>
    </div>
  );
}

/** JobStreet ad stats: views, apply starts, applications, apply rate, 14 days, expiry. */
function AdStats({ ad }: { ad: JobStreetAd }) {
  const s = ad.stats;
  if (!s)
    return (
      <p className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
        Fetching the first stats from JobStreet…
      </p>
    );
  const data = s.daily.map((n, i) => ({
    day: fmtDayMonth(addDays(today(), i - 13)),
    applications: n,
  }));
  const expiresIn = ad.expiresAt
    ? Math.ceil((new Date(ad.expiresAt).getTime() - Date.now()) / 86_400_000)
    : null;
  return (
    <div className="space-y-3 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-semibold">JobStreet ad stats</div>
        <span className="text-xs text-muted-foreground">Updated {fmtRelative(s.updatedAt)}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatTile label="Views" value={num(s.views)} />
        <StatTile label="Apply starts" value={num(s.applyStarts)} />
        <StatTile label="Applications" value={num(s.applications)} />
        <StatTile
          label="Apply rate"
          value={s.views ? pct((s.applications / s.views) * 100) : "-"}
          detail="of views"
        />
      </div>
      <div>
        <div className="mb-1 text-xs text-muted-foreground">Applications, last 14 days</div>
        <div className="h-32">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
              <XAxis
                dataKey="day"
                {...axisProps}
                interval={3}
                tick={{ ...axisProps.tick, fontSize: 10 }}
              />
              <YAxis
                allowDecimals={false}
                {...axisProps}
                tick={{ ...axisProps.tick, fontSize: 10 }}
              />
              <Tooltip cursor={{ fill: CHART.grid }} />
              <Bar
                dataKey="applications"
                name="Applications"
                fill={CHART.plum}
                radius={[3, 3, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      {ad.expiresAt ? (
        <p className="text-xs text-muted-foreground">
          {ad.status === "live"
            ? `Expires ${fmtDate(ad.expiresAt)}${expiresIn !== null ? `, in ${expiresIn} day${expiresIn === 1 ? "" : "s"}` : ""}`
            : `Ran until ${fmtDate(ad.expiresAt)}`}
        </p>
      ) : null}
    </div>
  );
}

export function SourcingSheet({
  rec,
  open,
  onOpenChange,
}: {
  rec: RecruitmentRow;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const showStats = ["live", "expired", "deleted"].includes(rec.ad.status);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader className="pr-8">
          <SheetTitle>{rec.role}</SheetTitle>
          <SheetDescription>Sourcing on JobStreet</SheetDescription>
        </SheetHeader>
        <div className="mt-4 space-y-4">
          <AdCard rec={rec} />
          {rec.ad.status === "deleted" ? (
            <p className="rounded-lg border border-danger/20 bg-danger-soft p-3 text-xs text-danger">
              This ad was taken down from JobStreet when the recruitment closed. The stats below are
              the last ones JobStreet reported.
            </p>
          ) : null}
          {showStats ? <AdStats ad={rec.ad} /> : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
