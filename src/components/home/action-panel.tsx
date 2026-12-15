/**
 * Home's first panel: everything waiting on HR, one tab per kind of work.
 * Each tab shows the oldest or most urgent items and links to the module
 * where the rest are handled.
 */
import { useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  CardEmpty,
  CardFoot,
  CardTabs,
  HomeCard,
  LI,
  LIST,
  ROW_LINK,
} from "@/components/home/card";
import { EmployeeCell, PersonAvatar } from "@/components/app/person";
import { useApi } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { listInbox } from "@/lib/api/inbox";
import { liveAttendance } from "@/lib/api/time";
import { recruitmentSummary, type HiringTodo } from "@/lib/api/recruitment";
import { employeeById } from "@/mocks/data/employees";
import { day } from "@/mocks/dates";
import { fmtRelative, fmtTime, num } from "@/lib/format";
import { titleNode } from "@/lib/title-case";

type Tab = "approvals" | "reviews" | "hiring";

const ROWS = 5;

const HIRING_KIND: Record<HiringTodo["kind"], string> = {
  ad: "Job post",
  sourced: "Sourced",
  assessment: "Assessment",
  offer: "Offer",
};

export function ActionPanel() {
  const s = useSession();
  const scope = useScope();
  const ents = scope.entityIds;
  const entKey = ents.join(",");
  const [tab, setTab] = useState<Tab>("approvals");

  const inbox = useApi(listInbox, []).data;
  const live = useApi(() => (s.can("time") ? liveAttendance() : Promise.resolve(null)), []).data;
  const recruit = useApi(
    () => (s.can("recruitment") ? recruitmentSummary(ents) : Promise.resolve(null)),
    [entKey],
  ).data;

  const approvals = useMemo(
    () =>
      scope
        .byEmployee(inbox ?? [])
        .filter((i) => i.status === "pending")
        .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt)),
    [inbox, scope],
  );
  // The hiring user's decisions (assessment, offer) are in Approvals with the
  // rest of the Inbox; Hiring keeps HR's own work: job posts and sourced CVs.
  const hiring = useMemo(
    () => (recruit?.todos ?? []).filter((t) => t.kind === "ad" || t.kind === "sourced"),
    [recruit],
  );
  const reviews = useMemo(
    () =>
      (live?.queue ?? []).filter((q) => {
        const e = employeeById(q.record.employeeId);
        return e && scope.visibleEmployee(e);
      }),
    [live, scope],
  );

  const tabs: { value: Tab; label: string; count: number | undefined; show: boolean }[] = [
    { value: "approvals", label: "Approvals", count: inbox && approvals.length, show: true },
    {
      value: "reviews",
      label: "Clock-in review",
      count: live ? reviews.length : undefined,
      show: s.can("time"),
    },
    {
      value: "hiring",
      label: "Hiring",
      count: recruit ? hiring.length : undefined,
      show: s.can("recruitment"),
    },
  ];

  return (
    <HomeCard
      title="Needs your action"
      info="Requests and hiring decisions waiting in the Inbox, clock-ins flagged by face or location, and your own recruitment work."
      actions={
        <CardTabs
          value={tab}
          onChange={setTab}
          options={tabs
            .filter((t) => t.show)
            .map((t) => ({ value: t.value, label: t.label, count: t.count }))}
        />
      }
    >
      {tab === "approvals" ? (
        <List
          ready={!!inbox}
          empty="No requests waiting for you."
          more={{ to: "/inbox", label: `View all ${num(approvals.length)} in Inbox` }}
          total={approvals.length}
        >
          {approvals.slice(0, ROWS).map((i) => {
            const e = employeeById(i.employeeId);
            return (
              <li key={i.id} className={LI}>
                <Link to="/inbox" search={{ item: i.id }} className={ROW_LINK}>
                  {i.subject ? (
                    <PersonAvatar name={i.subject.name} hue={i.subject.hue} size={28} />
                  ) : e ? (
                    <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={28} />
                  ) : null}
                  <span className="w-40 shrink-0 truncate font-medium">
                    {i.subject?.name ?? e?.fullName}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{i.title}</span>
                  <span className="hidden w-28 shrink-0 truncate text-[14px] text-muted-foreground md:block">
                    {i.category}
                  </span>
                  <span className="w-20 shrink-0 text-right text-[14px] text-muted-foreground tabular">
                    {fmtRelative(i.submittedAt)}
                  </span>
                </Link>
              </li>
            );
          })}
        </List>
      ) : tab === "reviews" ? (
        <List
          ready={!!live}
          empty="No attendance waiting for review."
          more={{
            to: "/time/attendance",
            search: { tab: "review" },
            label: `Review all ${num(reviews.length)}`,
          }}
          total={reviews.length}
        >
          {reviews.slice(0, ROWS).map(({ record: r, outside }) => {
            const p = outside[0] === "out" ? r.clockOut : r.clockIn;
            return (
              <li key={r.id} className={LI}>
                <Link to="/time/attendance" search={{ tab: "review" }} className={ROW_LINK}>
                  <EmployeeCell
                    employeeId={r.employeeId}
                    size={28}
                    link={false}
                    className="w-52 shrink-0"
                  />
                  <span className="min-w-0 flex-1 truncate">
                    {outside.length === 2
                      ? "Clock-in and clock-out"
                      : outside[0] === "out"
                        ? "Clock-out"
                        : "Clock-in"}{" "}
                    outside the area
                  </span>
                  <span className="w-32 shrink-0 text-right text-[14px] text-muted-foreground tabular">
                    {r.date === day(0) ? "Today" : "Yesterday"}, {fmtTime(p?.at)}
                  </span>
                </Link>
              </li>
            );
          })}
        </List>
      ) : (
        <List
          ready={!!recruit}
          empty="Nothing waiting for you in hiring."
          more={{
            to: "/recruitment",
            label: `View all ${num(hiring.length)} in Recruitment`,
          }}
          total={hiring.length}
        >
          {hiring.slice(0, ROWS).map((t) => (
            <li key={t.id} className={LI}>
              <Link
                to="/recruitment/jobs/$jobId"
                params={{ jobId: t.recruitmentId }}
                search={{ candidate: t.candidateId }}
                title={`${t.title}. ${t.detail}`}
                className={ROW_LINK}
              >
                <span className="min-w-0 flex-1 truncate">{t.title}</span>
                <span className="w-24 shrink-0 text-right text-[14px] text-muted-foreground">
                  {HIRING_KIND[t.kind]}
                </span>
              </Link>
            </li>
          ))}
        </List>
      )}
    </HomeCard>
  );
}

function List({
  ready,
  empty,
  more,
  total,
  children,
}: {
  ready: boolean;
  empty: string;
  more: { to: string; search?: Record<string, string>; label: string };
  total: number;
  children: ReactNode;
}) {
  if (!ready) return <div className="flex-1" />;
  if (!total) return <CardEmpty>{empty}</CardEmpty>;
  return (
    <>
      <ul className={LIST}>{children}</ul>
      <CardFoot to={more.to} search={more.search}>
        {titleNode(more.label)}
      </CardFoot>
    </>
  );
}
