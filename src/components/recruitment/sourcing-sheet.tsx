/**
 * Job posts for one recruitment run: the JobStreet ad (JobStreet's own
 * posting fields, filled in by AI, checked and posted by HR, then its
 * performance), and the LinkedIn and Threads posts (drafted by AI, approved
 * by HR, then LinkedIn's stats, reactions and comments with AI replies, and
 * Threads' comments).
 */
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Check, ExternalLink, Loader2, Pencil, RotateCcw } from "lucide-react";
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
import { Segmented } from "@/components/app/page";
import { SheetActions } from "@/components/app/sheet-actions";
import { Banner, Facts, Section, type BannerTone } from "@/components/time/detail-sheet";
import { useMutation } from "@/lib/use-api";
import { addDays, today } from "@/mocks/dates";
import { cn } from "@/lib/utils";
import {
  fmtDate,
  fmtDateTime,
  fmtDayMonth,
  fmtRelative,
  idr,
  initials,
  num,
  pct,
} from "@/lib/format";
import { CHART, axisProps } from "@/lib/chart-colors";
import {
  AD_TYPES,
  approvePost,
  postAd,
  sendPostFeedback,
  type JobStreetAd,
  type LinkedInEngagement,
  type SocialPost,
  type ThreadsComment,
  type LinkedInReactionType,
  type RecruitmentRow,
} from "@/lib/api/recruitment";
import { AdStatusBadge, JobStreetMark, LinkedInMark, PostStatusBadge, ThreadsMark } from "./shared";
import { EditAdDialog } from "./edit-ad-dialog";
import { titleNode } from "@/lib/title-case";

export type PostPlatform = "jobstreet" | "linkedin" | "threads";
type Social = "linkedin" | "threads";
const NAME: Record<PostPlatform, string> = {
  jobstreet: "JobStreet",
  linkedin: "LinkedIn",
  threads: "Threads",
};

const adTypeLabel = (t: JobStreetAd["adType"]) => AD_TYPES.find((x) => x.id === t)?.label ?? t;
const payRange = (ad: Pick<JobStreetAd, "payMin" | "payMax">) =>
  `${idr(ad.payMin)} – ${idr(ad.payMax)} per month`;
const daysLeft = (iso: string) => Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);

// ── JobStreet ──────────────────────────────────────────────────────────────

/** How the ad reads in JobStreet search results. */
function JobStreetListing({ rec }: { rec: RecruitmentRow }) {
  const ad = rec.ad;
  const branded = ad.adType !== "basic";
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="text-[17px] font-semibold leading-snug text-[#0d3880]">{ad.title}</p>
          <p className="text-sm">{rec.entityName}</p>
        </div>
        {branded ? (
          <img
            src="/brand/sbp-logo.png"
            alt="SBP Group"
            className="h-9 w-auto shrink-0 object-contain"
          />
        ) : null}
      </div>
      <div className="mt-3 space-y-0.5 text-sm text-muted-foreground">
        <p>
          {ad.location} ({ad.workArrangement})
        </p>
        <p>
          {ad.subClassification} ({ad.classification})
        </p>
        <p>{ad.workType}</p>
        {ad.showPay ? <p className="text-foreground">{payRange(ad)}</p> : null}
      </div>
      {branded && ad.sellingPoints.length ? (
        <ul className="mt-3 list-disc space-y-0.5 pl-5 text-sm">
          {ad.sellingPoints.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : null}
      <p className="mt-3 text-sm">{ad.summary}</p>
    </div>
  );
}

function Description({ text, collapsed }: { text: string; collapsed?: boolean }) {
  const [open, setOpen] = useState(!collapsed);
  return (
    <div className="space-y-2">
      <pre
        className={cn(
          "whitespace-pre-wrap rounded-lg bg-muted/50 p-3 font-sans text-sm leading-relaxed",
          !open && "line-clamp-4",
        )}
      >
        {text}
      </pre>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="text-sm font-medium text-primary hover:underline"
      >
        {open ? "Show less" : "Show all"}
      </button>
    </div>
  );
}

function adBanner(ad: JobStreetAd): { tone: BannerTone; text: string } {
  switch (ad.status) {
    case "draft":
      return {
        tone: "action",
        text: ad.editedAt
          ? "Edited. Post it to JobStreet when it's ready."
          : "AI filled in the ad from the role. Check it and post it to JobStreet.",
      };
    case "submitting":
      return { tone: "wait", text: "Submitting the ad to JobStreet." };
    case "in-review":
      return { tone: "wait", text: "JobStreet is reviewing the ad. It goes live once approved." };
    case "live": {
      const left = ad.expiresAt ? daysLeft(ad.expiresAt) : null;
      return {
        tone: "done",
        text: `Live since ${fmtDate(ad.liveAt)}. Expires ${fmtDate(ad.expiresAt)}${left !== null ? `, in ${left} day${left === 1 ? "" : "s"}` : ""}.`,
      };
    }
    case "expired":
      return { tone: "off", text: `Expired on ${fmtDate(ad.expiresAt)}.` };
    case "deleted":
      return {
        tone: "bad",
        text: "Taken down when the recruitment closed. These are the last stats JobStreet reported.",
      };
  }
}

function StatTile({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="bg-card px-3 py-2.5">
      <div className="text-xs text-muted-foreground">{titleNode(label)}</div>
      <div className="mt-0.5 text-xl font-semibold tabular">{value}</div>
      {detail ? <div className="text-xs text-muted-foreground">{detail}</div> : null}
    </div>
  );
}

/** JobStreet ad stats: views, apply starts, applications, apply rate, last 14 days. */
function AdPerformance({ ad }: { ad: JobStreetAd }) {
  const s = ad.stats;
  if (!s)
    return (
      <p className="text-sm text-muted-foreground">Fetching the first stats from JobStreet…</p>
    );
  const data = s.daily.map((n, i) => ({
    day: fmtDayMonth(addDays(today(), i - 13)),
    applications: n,
  }));
  return (
    <Section title="Ad performance" aside={`Updated ${fmtRelative(s.updatedAt)}`}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-4">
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
      </div>
    </Section>
  );
}

function JobStreetPanel({ rec }: { rec: RecruitmentRow }) {
  const ad = rec.ad;
  const banner = adBanner(ad);
  const posted = ad.status !== "draft";
  return (
    <>
      <Banner tone={banner.tone}>{banner.text}</Banner>
      <Section title="Listing preview" aside={`${adTypeLabel(ad.adType)} ad`}>
        <JobStreetListing rec={rec} />
      </Section>
      <Section title="Posting details">
        <Facts
          items={[
            {
              label: "Classification",
              value: `${ad.classification}, ${ad.subClassification}`,
              wide: true,
            },
            { label: "Work type", value: ad.workType },
            { label: "Work arrangement", value: ad.workArrangement },
            {
              label: "Pay",
              value: (
                <>
                  {payRange(ad)}
                  <span className="block text-[13px] text-muted-foreground">
                    {ad.showPay ? "Shown on the ad" : "Hidden from applicants"}
                    {ad.payDescription ? `. ${ad.payDescription}` : ""}
                  </span>
                </>
              ),
              wide: true,
            },
            { label: "Ad type", value: adTypeLabel(ad.adType) },
            { label: "Apply method", value: "Apply on JobStreet" },
            ...(ad.jobStreetId ? [{ label: "JobStreet ad ID", value: ad.jobStreetId }] : []),
            ...(ad.submittedAt ? [{ label: "Posted", value: fmtDateTime(ad.submittedAt) }] : []),
          ]}
        />
      </Section>
      <Section title="Screening questions" aside={`${ad.questions.length}`}>
        {ad.questions.length ? (
          <ol className="divide-y rounded-lg border text-sm">
            {ad.questions.map((q, i) => (
              <li key={q.question} className="px-4 py-2.5">
                <p>
                  {i + 1}. {q.question}
                </p>
                <p className="mt-0.5 text-[13px] text-muted-foreground">
                  {q.options.map((o, j) => (
                    <span key={o}>
                      {j ? ", " : ""}
                      <span
                        className={o === q.preferred ? "font-medium text-foreground" : undefined}
                      >
                        {o}
                        {o === q.preferred ? " (preferred)" : ""}
                      </span>
                    </span>
                  ))}
                </p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">No screening questions.</p>
        )}
      </Section>
      <Section title="Job description">
        <Description text={ad.description} collapsed={posted} />
      </Section>
      {["live", "expired", "deleted"].includes(ad.status) ? <AdPerformance ad={ad} /> : null}
    </>
  );
}

// ── LinkedIn and Threads ───────────────────────────────────────────────────

const REACTION: Record<LinkedInReactionType, { emoji: string; label: string }> = {
  LIKE: { emoji: "👍", label: "Like" },
  PRAISE: { emoji: "👏", label: "Celebrate" },
  EMPATHY: { emoji: "❤️", label: "Love" },
  INTEREST: { emoji: "💡", label: "Insightful" },
  APPRECIATION: { emoji: "🤝", label: "Support" },
  ENTERTAINMENT: { emoji: "😄", label: "Funny" },
};

function postBanner(post: SocialPost, platform: Social): { tone: BannerTone; text: string } {
  const where = platform === "linkedin" ? "the SBP Group page" : "the SBP Group Threads account";
  switch (post.status) {
    case "generating":
      return {
        tone: "wait",
        text: post.lastFeedback
          ? "AI is redrafting the post with your feedback."
          : "AI is drafting the post.",
      };
    case "awaiting-approval":
      return {
        tone: "action",
        text: `Approve the post to publish it on ${where}, or tell AI what to change.`,
      };
    case "live":
      return {
        tone: "done",
        text: `Live on ${where} since ${fmtDateTime(post.postedAt)}.${platform === "linkedin" ? " AI replies to comments." : ""}`,
      };
    case "deleted":
      return {
        tone: "bad",
        text: `Deleted on ${fmtDate(post.deletedAt)} when the recruitment closed.${post.engagement ? " Below is the last data fetched." : ""}`,
      };
  }
}

/** The post as it reads on LinkedIn or Threads: account, text, images. */
function PostPreview({ post, platform }: { post: SocialPost; platform: Social }) {
  const [expanded, setExpanded] = useState(false);
  const compact = post.status !== "awaiting-approval" && !expanded;
  return (
    <div className="rounded-lg border bg-card">
      <div className="flex items-center gap-2.5 px-4 pt-3.5">
        <img
          src="/brand/sbp-mark.png"
          alt=""
          className="h-9 w-9 rounded border object-contain p-1"
        />
        <div className="min-w-0">
          <p className="text-sm font-semibold">
            {platform === "linkedin" ? "SBP Group" : "sbpgroup.id"}
          </p>
          <p className="text-xs text-muted-foreground">
            {post.postedAt ? fmtRelative(post.postedAt) : "Not posted yet"}
          </p>
        </div>
      </div>
      <pre
        className={cn(
          "whitespace-pre-wrap px-4 pt-3 font-sans text-sm leading-relaxed",
          compact && "line-clamp-4",
        )}
      >
        {post.content}
      </pre>
      {post.status !== "awaiting-approval" ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="px-4 pt-1 text-sm font-medium text-primary hover:underline"
        >
          {expanded ? "Show less" : "Show full post"}
        </button>
      ) : null}
      {post.posterUrls.length ? (
        <div className="mt-3 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-4">
          {post.posterUrls.map((url, i) => (
            <img
              key={i}
              src={url}
              alt={`Job post image ${i + 1} of ${post.posterUrls.length}`}
              className={cn(
                "shrink-0 snap-start rounded-md border object-cover",
                post.posterUrls.length > 1 ? "w-[78%]" : "w-full",
              )}
            />
          ))}
        </div>
      ) : (
        <div className="pb-4" />
      )}
    </div>
  );
}

function Avatar({ name, page }: { name: string; page?: boolean }) {
  if (page)
    return (
      <img
        src="/brand/sbp-mark.png"
        alt=""
        className="h-8 w-8 shrink-0 rounded-full border object-contain p-1"
      />
    );
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-[11px] font-semibold text-plum">
      {initials(name)}
    </span>
  );
}

function Engagement({ e }: { e: LinkedInEngagement }) {
  const [tab, setTab] = useState<"stats" | "reactions" | "comments">("comments");
  const s = e.stats;
  const total = Math.max(
    1,
    e.reactions.reduce((a, r) => a + r.count, 0),
  );
  return (
    <Section title="Engagement" aside={`Updated ${fmtRelative(e.updatedAt)}`}>
      <div className="space-y-3">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "comments", label: "Comments", count: s.comments },
            { value: "reactions", label: "Reactions", count: s.reactions },
            { value: "stats", label: "Stats" },
          ]}
        />
        {tab === "stats" ? (
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-3">
            <StatTile label="Impressions" value={num(s.impressions)} />
            <StatTile label="Members reached" value={num(s.uniqueImpressions)} />
            <StatTile
              label="Clicks"
              value={num(s.clicks)}
              detail={`${pct((s.clicks / Math.max(1, s.impressions)) * 100)} of impressions`}
            />
            <StatTile label="Reactions" value={num(s.reactions)} />
            <StatTile label="Comments" value={num(s.comments)} />
            <StatTile label="Reposts" value={num(s.reposts)} />
          </div>
        ) : null}
        {tab === "reactions" ? (
          <ul className="space-y-2.5">
            {e.reactions.map((r) => (
              <li key={r.type} className="flex items-center gap-3 text-sm">
                <span className="w-28 shrink-0">
                  {REACTION[r.type].emoji} {REACTION[r.type].label}
                </span>
                <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                  <span
                    className="block h-full rounded-full bg-plum"
                    style={{ width: `${(r.count / total) * 100}%` }}
                  />
                </span>
                <span className="w-8 shrink-0 text-right tabular">{num(r.count)}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {tab === "comments" ? (
          e.comments.length ? (
            <ul className="divide-y rounded-lg border">
              {e.comments.map((c) => (
                <li key={c.id} className="space-y-2.5 px-4 py-3">
                  <div className="flex gap-2.5">
                    <Avatar name={c.author.name} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="truncate font-medium">{c.author.name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {fmtRelative(c.createdAt)}
                        </span>
                      </p>
                      {c.author.headline ? (
                        <p className="truncate text-xs text-muted-foreground">
                          {c.author.headline}
                        </p>
                      ) : null}
                      <p className="mt-1 text-sm">{c.text}</p>
                    </div>
                  </div>
                  {c.reply ? (
                    <div className="ml-10 flex gap-2.5 rounded-lg bg-muted/50 px-3 py-2">
                      <Avatar name="SBP Group" page />
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="flex items-baseline justify-between gap-2">
                          <span className="font-medium">SBP Group</span>
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {c.reply.status === "replied"
                              ? `AI reply, ${fmtRelative(c.reply.createdAt)}`
                              : null}
                          </span>
                        </p>
                        {c.reply.status === "replied" ? (
                          <p className="mt-0.5">{c.reply.text}</p>
                        ) : (
                          <p className="mt-0.5 inline-flex items-center gap-1.5 text-muted-foreground">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> AI is replying…
                          </p>
                        )}
                      </div>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No comments yet.</p>
          )
        ) : null}
      </div>
    </Section>
  );
}

function ThreadsComments({ comments }: { comments: ThreadsComment[] }) {
  return (
    <Section title="Comments" aside={`${num(comments.length)}, applicants come through the link`}>
      {comments.length ? (
        <ul className="divide-y rounded-lg border">
          {comments.map((c, i) => (
            <li key={i} className="flex gap-2.5 px-4 py-2.5 text-sm">
              <Avatar name={c.username.replace(/[._]/g, " ")} />
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-medium">{c.username}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {fmtRelative(c.postedAt)}
                  </span>
                </p>
                <p className="mt-0.5">{c.text}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No comments yet.</p>
      )}
    </Section>
  );
}

function PostPanel({
  rec,
  platform,
  applied,
}: {
  rec: RecruitmentRow;
  platform: Social;
  applied: number;
}) {
  const post = rec[platform]!;
  const banner = postBanner(post, platform);
  const synced = platform === "linkedin" ? rec.lastLinkedInSyncAt : rec.lastThreadsSyncAt;
  return (
    <>
      <Banner tone={banner.tone}>{banner.text}</Banner>
      {post.status === "generating" ? (
        <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" /> Drafting the text and images…
        </p>
      ) : (
        <Section title="Post">
          <PostPreview post={post} platform={platform} />
        </Section>
      )}
      {post.lastFeedback ? (
        <div className="border-l-2 border-amber py-0.5 pl-3 text-sm text-muted-foreground">
          Your last feedback: "{post.lastFeedback}"
        </div>
      ) : null}
      <Facts
        items={[
          {
            label: "Application link",
            value: <span className="break-all">{post.applyUrl}</span>,
            wide: true,
          },
          ...(post.postedAt
            ? [
                { label: "Applied through the link", value: num(applied) },
                { label: "Last synced", value: synced ? fmtRelative(synced) : "Not yet" },
              ]
            : []),
        ]}
      />
      {platform === "linkedin" ? (
        post.engagement ? (
          <Engagement e={post.engagement} />
        ) : post.status === "live" ? (
          <p className="text-sm text-muted-foreground">
            Fetching comments, reactions and stats from LinkedIn…
          </p>
        ) : null
      ) : post.postedAt ? (
        <ThreadsComments comments={rec.threadsComments} />
      ) : null}
    </>
  );
}

// ── Sheet ──────────────────────────────────────────────────────────────────

export function SourcingSheet({
  rec,
  open,
  onOpenChange,
  platform,
  applied = {},
}: {
  rec: RecruitmentRow;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** The tab to open on. */
  platform?: PostPlatform;
  /** Candidates who applied through each post's link. */
  applied?: Partial<Record<Social, number>>;
}) {
  const tabs = (["jobstreet", "linkedin", "threads"] as const).filter((p) =>
    p === "jobstreet" ? rec.platforms.includes("jobstreet") : !!rec[p],
  );
  const [tab, setTab] = useState<PostPlatform>(platform ?? tabs[0] ?? "jobstreet");
  useEffect(() => {
    if (open) setTab(platform && tabs.includes(platform) ? platform : (tabs[0] ?? "jobstreet"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, platform]);
  const [editing, setEditing] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedback, setFeedback] = useState("");
  const post = useMutation(postAd);
  const approve = useMutation(approvePost);
  const revise = useMutation(sendPostFeedback);

  const run = async (p: Promise<unknown>, ok: string, description?: string) => {
    try {
      await p;
      toast.success(ok, description ? { description } : undefined);
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    }
  };

  let footer: ReactNode = null;
  let note: ReactNode = null;
  if (tab === "jobstreet") {
    if (rec.ad.status === "draft")
      footer = (
        <>
          <Button variant="outline" onClick={() => setEditing(true)}>
            <Pencil /> Edit
          </Button>
          <Button
            disabled={post.pending}
            onClick={() =>
              run(
                post.run(rec.id),
                "JobStreet ad posted",
                "JobStreet reviews it before it goes live.",
              )
            }
          >
            {post.pending ? <Loader2 className="animate-spin" /> : <JobStreetMark />} Post to
            JobStreet
          </Button>
        </>
      );
    else if (rec.ad.status === "live" && rec.ad.url)
      footer = (
        <Button asChild variant="outline">
          <a href={rec.ad.url} target="_blank" rel="noreferrer">
            View on JobStreet <ExternalLink />
          </a>
        </Button>
      );
  } else if (rec[tab]) {
    const social = tab;
    const li = rec[social]!;
    if (li.status === "awaiting-approval" && feedbackOpen) {
      note = (
        <div className="space-y-1.5">
          <label htmlFor="li-feedback" className="text-sm font-medium">
            What should AI change?
          </label>
          <Textarea
            id="li-feedback"
            autoFocus
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="For example mention the shuttle from Kosambi"
            className="min-h-[72px] text-sm"
          />
        </div>
      );
      footer = (
        <>
          <Button
            variant="outline"
            onClick={() => {
              setFeedbackOpen(false);
              setFeedback("");
            }}
          >
            Cancel
          </Button>
          <Button
            disabled={!feedback.trim() || revise.pending}
            onClick={async () => {
              if (
                await run(
                  revise.run(rec.id, social, feedback),
                  "Feedback sent",
                  "AI is redrafting the post.",
                )
              ) {
                setFeedback("");
                setFeedbackOpen(false);
              }
            }}
          >
            {revise.pending ? <Loader2 className="animate-spin" /> : null} Send feedback
          </Button>
        </>
      );
    } else if (li.status === "awaiting-approval")
      footer = (
        <>
          <Button variant="outline" onClick={() => setFeedbackOpen(true)}>
            <RotateCcw /> Feedback
          </Button>
          <Button
            disabled={approve.pending}
            onClick={() => run(approve.run(rec.id, social), `${NAME[social]} post published`)}
          >
            {approve.pending ? <Loader2 className="animate-spin" /> : <Check />} Approve and post
          </Button>
        </>
      );
    else if (li.status === "live" && li.url)
      footer = (
        <Button asChild variant="outline">
          <a href={li.url} target="_blank" rel="noreferrer">
            View live post <ExternalLink />
          </a>
        </Button>
      );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="flex w-full flex-col gap-0 p-0 sm:max-w-xl"
      >
        <SheetHeader className="space-y-3 border-b px-6 pb-4 pt-5 text-left">
          <div className="pr-10">
            <SheetTitle className="text-lg">{rec.role}</SheetTitle>
            <SheetDescription>
              {rec.entityName}, {rec.branchName}
            </SheetDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {tabs.length > 1 ? (
              <Segmented
                value={tab}
                onChange={(v) => {
                  setTab(v);
                  setFeedbackOpen(false);
                }}
                options={tabs.map((p) => ({
                  value: p,
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      {p === "jobstreet" ? (
                        <JobStreetMark />
                      ) : p === "linkedin" ? (
                        <LinkedInMark />
                      ) : (
                        <ThreadsMark />
                      )}
                      {NAME[p]}
                    </span>
                  ),
                }))}
              />
            ) : null}
            <span className="ml-auto">
              {tab === "jobstreet" ? (
                <AdStatusBadge ad={rec.ad} />
              ) : rec[tab] ? (
                <PostStatusBadge post={rec[tab]!} platform={tab} />
              ) : null}
            </span>
          </div>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {tab === "jobstreet" ? (
            <JobStreetPanel key={`js-${rec.ad.status}`} rec={rec} />
          ) : rec[tab] ? (
            <PostPanel rec={rec} platform={tab} applied={applied[tab] ?? 0} />
          ) : null}
        </div>
        {footer ? <SheetActions note={note}>{footer}</SheetActions> : null}
      </SheetContent>
      <EditAdDialog rec={rec} open={editing} onOpenChange={setEditing} />
    </Sheet>
  );
}
