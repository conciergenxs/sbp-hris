/**
 * One form: what it asked, how many answered, and what they said. A summary
 * card per question, every response in a table, and the questions as sent.
 */
import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ClipboardList, Download, Lock, RotateCcw, Send } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmptyState, Metric, PageHeader, Panel, Segmented } from "@/components/app/page";
import { companyColumn } from "@/components/app/company";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { DetailSheet } from "@/components/finance/shared";
import { downloadText, HeaderActions, toCsv } from "@/components/time/shared";
import { Button } from "@/components/ui/button";
import {
  audienceOf,
  FormStatusBadge,
  TYPE_ICON,
  TYPE_LABEL,
} from "@/components/productivity/forms";
import { useApi, useMutation } from "@/lib/use-api";
import {
  decideSubmission,
  getFormDetail,
  setFormStatus,
  type Form,
  type FormQuestion,
  type Submission,
} from "@/lib/api/productivity";
import { employeeById } from "@/mocks/data/employees";
import { branchById, departmentById } from "@/mocks/data/company";
import { day, daysBetween } from "@/mocks/dates";
import { fmtDate, fmtDayMonth, fmtRelative, num } from "@/lib/format";

type Tab = "summary" | "responses" | "questions";

function answerText(a: Submission["answers"][string] | undefined) {
  if (a === undefined || a === "") return "-";
  return Array.isArray(a) ? a.join(", ") : String(a);
}

export function FormDetail({ formId }: { formId: string }) {
  const navigate = useNavigate();
  const detail = useApi(() => getFormDetail(formId), [formId]).data;
  const setStatus = useMutation(setFormStatus);
  const [tab, setTab] = useState<Tab | null>(null);
  const f = detail?.form;
  const subs = detail?.submissions ?? [];
  const current: Tab = tab ?? (f?.status === "Draft" ? "questions" : "summary");

  if (!detail || !f) return null;

  const change = async (status: Form["status"], msg: string) => {
    await setStatus.run(f.id, status);
    toast.success(msg);
  };
  const exportCsv = () => {
    const rows = [
      [
        "Employee",
        "Employee ID",
        "Department",
        "Site",
        "Submitted",
        ...f.questions.map((q) => q.text),
      ],
      ...subs.map((s) => {
        const e = employeeById(s.employeeId);
        return [
          e?.fullName ?? "",
          e?.employeeId ?? "",
          departmentById(e?.departmentId ?? "")?.name ?? "",
          branchById(e?.branchId ?? "")?.name ?? "",
          s.submittedAt.slice(0, 16).replace("T", " "),
          ...f.questions.map((q) => answerText(s.answers[q.id])),
        ];
      }),
    ];
    downloadText(`${f.name}.csv`, toCsv(rows));
  };

  const scale = f.questions.find((q) => q.type === "scale");
  const scaleAvg = scale ? average(subs, scale.id) : null;
  const daysLeft = f.deadline ? daysBetween(day(0), f.deadline) : null;

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {f.name} <FormStatusBadge status={f.status} />
          </span>
        }
        description={f.description}
        breadcrumb={[{ label: "Forms & surveys", to: "/forms" }, { label: f.name }]}
        actions={
          f.status === "Draft" ? (
            <>
              <Button
                variant="outline"
                onClick={() => navigate({ to: "/forms/new", search: { edit: f.id } })}
              >
                Edit draft
              </Button>
              <Button onClick={() => change("Open", `${f.name} is open for answers`)}>
                <Send /> Publish form
              </Button>
            </>
          ) : (
            <HeaderActions
              primary={{ label: "Export responses", icon: Download, onClick: exportCsv }}
              more={[
                f.status === "Open"
                  ? {
                      label: "Close form",
                      icon: Lock,
                      onClick: () => change("Closed", "Form closed"),
                    }
                  : {
                      label: "Reopen form",
                      icon: RotateCcw,
                      onClick: () => change("Open", "Form reopened"),
                    },
              ]}
            />
          )
        }
      />

      <div className="mb-6 grid gap-5 sm:grid-cols-3">
        <Metric
          label="Responses"
          value={num(subs.length)}
          foot={
            f.employeeIds
              ? "From leavers this year"
              : f.status === "Draft"
                ? `Goes to ${num(detail.respondents)} employees`
                : `Of ${num(detail.respondents)} sent, ${Math.round((subs.length / Math.max(1, detail.respondents)) * 100)}%`
          }
        />
        <Metric
          label="Deadline"
          value={f.deadline ? fmtDayMonth(f.deadline) : "None"}
          foot={
            f.status === "Closed"
              ? "Closed"
              : daysLeft === null
                ? "Stays open"
                : daysLeft < 0
                  ? "Passed"
                  : daysLeft === 0
                    ? "Today"
                    : `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`
          }
        />
        {f.status === "Draft" || !subs.length ? (
          <Metric
            label="Questions"
            value={num(f.questions.length)}
            foot={`${num(f.questions.filter((q) => q.required).length)} required`}
          />
        ) : scale && scaleAvg !== null ? (
          <Metric
            label="Average rating"
            value={scaleAvg.toFixed(1)}
            foot={`Out of 5, question ${f.questions.indexOf(scale) + 1}`}
          />
        ) : (
          <Metric
            label="Last response"
            value={subs[0] ? fmtRelative(subs[0].submittedAt) : "-"}
            foot={subs[0] ? employeeById(subs[0].employeeId)?.fullName : "No responses yet"}
          />
        )}
      </div>

      <Segmented
        className="mb-6"
        value={current}
        onChange={setTab}
        options={[
          { value: "summary", label: "Summary" },
          { value: "responses", label: "Responses", count: subs.length || undefined },
          { value: "questions", label: "Questions", count: f.questions.length },
        ]}
      />

      {current === "summary" ? (
        subs.length ? (
          <div className="grid gap-5 xl:grid-cols-2">
            {f.questions.map((q, i) => (
              <QuestionSummary
                key={q.id}
                n={i + 1}
                q={q}
                subs={subs}
                onAll={() => setTab("responses")}
              />
            ))}
          </div>
        ) : (
          <Panel>
            <EmptyState
              icon={ClipboardList}
              title="No responses yet"
              description={
                f.status === "Draft"
                  ? "Publish the form to start collecting answers."
                  : `Sent to ${audienceOf(f).toLowerCase()}. Answers show here as they come in.`
              }
            />
          </Panel>
        )
      ) : current === "responses" ? (
        <Responses form={f} subs={subs} />
      ) : (
        <Panel flush>
          <ol className="divide-y">
            {f.questions.map((q, i) => {
              const Icon = TYPE_ICON[q.type];
              return (
                <li key={q.id} className="flex items-start gap-4 px-6 py-4">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-[13px] font-semibold tabular">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{q.text}</p>
                    {q.options?.length ? (
                      <p className="mt-1 text-[14px] text-muted-foreground">
                        {q.options.join(", ")}
                      </p>
                    ) : null}
                  </div>
                  <span className="flex shrink-0 items-center gap-1.5 text-[14px] text-muted-foreground">
                    <Icon className="h-4 w-4" /> {TYPE_LABEL[q.type]}
                  </span>
                  <span className="w-20 shrink-0 text-right text-[14px] text-muted-foreground">
                    {q.required ? "Required" : "Optional"}
                  </span>
                </li>
              );
            })}
          </ol>
        </Panel>
      )}
    </>
  );
}

function average(subs: Submission[], qid: string) {
  const nums = subs.map((s) => s.answers[qid]).filter((a) => typeof a === "number") as number[];
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
}

function QuestionSummary({
  n,
  q,
  subs,
  onAll,
}: {
  n: number;
  q: FormQuestion;
  subs: Submission[];
  onAll: () => void;
}) {
  const answered = subs.filter((s) => {
    const a = s.answers[q.id];
    return a !== undefined && a !== "" && !(Array.isArray(a) && !a.length);
  });
  let body: React.ReactNode;
  if (q.type === "scale") {
    const avg = average(subs, q.id) ?? 0;
    body = (
      <>
        <p className="flex items-baseline gap-2">
          <span className="text-[1.75rem] font-semibold tracking-[-0.02em] tabular">
            {avg.toFixed(1)}
          </span>
          <span className="text-sm text-muted-foreground">out of 5</span>
        </p>
        <Bars
          rows={[5, 4, 3, 2, 1].map((v) => ({
            label: String(v),
            count: answered.filter((s) => s.answers[q.id] === v).length,
          }))}
          total={answered.length}
          narrow
        />
      </>
    );
  } else if (q.type === "option" || q.type === "checkboxes") {
    body = (
      <Bars
        rows={(q.options ?? [])
          .map((o) => ({
            label: o,
            count: answered.filter((s) => {
              const a = s.answers[q.id];
              return Array.isArray(a) ? a.includes(o) : a === o;
            }).length,
          }))
          .sort((a, b) => b.count - a.count)}
        total={answered.length}
      />
    );
  } else if (q.type === "number") {
    const nums = answered.map((s) => Number(s.answers[q.id]));
    body = (
      <p className="flex items-baseline gap-2">
        <span className="text-[1.75rem] font-semibold tracking-[-0.02em] tabular">
          {(nums.reduce((a, b) => a + b, 0) / Math.max(1, nums.length)).toFixed(1)}
        </span>
        <span className="text-sm text-muted-foreground">
          average, from {num(Math.min(...nums))} to {num(Math.max(...nums))}
        </span>
      </p>
    );
  } else {
    body = answered.length ? (
      <ul className="divide-y">
        {answered
          .filter((s, i, all) => all.findIndex((x) => x.answers[q.id] === s.answers[q.id]) === i)
          .slice(0, 4)
          .map((s) => {
            const e = employeeById(s.employeeId);
            return (
              <li key={s.id} className="py-3 first:pt-0">
                <p className="text-sm">{answerText(s.answers[q.id])}</p>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  {e?.fullName}, {fmtRelative(s.submittedAt)}
                </p>
              </li>
            );
          })}
      </ul>
    ) : (
      <p className="text-sm text-muted-foreground">Nobody answered this one.</p>
    );
  }
  const more = (q.type === "text" || q.type === "long") && answered.length > 4;
  return (
    <Panel
      title={`${n}. ${q.text}`}
      description={`${TYPE_LABEL[q.type]}, ${num(answered.length)} ${answered.length === 1 ? "answer" : "answers"}`}
      className="flex flex-col"
      bodyClassName="flex-1"
    >
      {body}
      {more ? (
        <button
          type="button"
          onClick={onAll}
          className="mt-3 cursor-pointer text-sm font-medium text-primary hover:underline"
        >
          See all {num(answered.length)} answers
        </button>
      ) : null}
    </Panel>
  );
}

function Bars({
  rows,
  total,
  narrow,
}: {
  rows: { label: string; count: number }[];
  total: number;
  narrow?: boolean;
}) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="mt-3 space-y-2.5">
      {rows.map((r) => {
        const pct = total ? Math.round((r.count / total) * 100) : 0;
        return (
          <li key={r.label} className="flex items-center gap-3 text-sm">
            <span
              className={narrow ? "w-4 shrink-0 tabular" : "w-40 shrink-0 truncate"}
              title={r.label}
            >
              {r.label}
            </span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
              <span
                className="block h-full rounded-full bg-plum/75"
                style={{ width: `${(r.count / max) * 100}%` }}
              />
            </span>
            <span className="w-10 shrink-0 text-right tabular">{num(r.count)}</span>
            <span className="w-10 shrink-0 text-right text-muted-foreground tabular">{pct}%</span>
          </li>
        );
      })}
    </ul>
  );
}

function Responses({ form: f, subs }: { form: Form; subs: Submission[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = subs.find((s) => s.id === openId) ?? null;
  const decide = useMutation(decideSubmission);

  const columns = useMemo<Column<Submission>[]>(
    () => [
      {
        key: "employee",
        header: "Employee",
        cell: (s) => <EmployeeCell employeeId={s.employeeId} size={28} />,
        sort: (s) => employeeById(s.employeeId)?.fullName ?? "",
        csv: (s) => employeeById(s.employeeId)?.fullName ?? "",
      },
      companyColumn<Submission>((s) => employeeById(s.employeeId)?.entityId),
      {
        key: "department",
        header: "Department",
        cell: (s) => (
          <span className="text-muted-foreground">
            {departmentById(employeeById(s.employeeId)?.departmentId ?? "")?.name}
          </span>
        ),
        sort: (s) => departmentById(employeeById(s.employeeId)?.departmentId ?? "")?.name ?? "",
        hideOnMobile: true,
      },
      {
        key: "submitted",
        header: "Submitted",
        cell: (s) => <span className="text-muted-foreground">{fmtRelative(s.submittedAt)}</span>,
        sort: (s) => s.submittedAt,
      },
      ...(f.needsApproval
        ? [
            {
              key: "status",
              header: "Status",
              cell: (s: Submission) =>
                s.status === "Submitted" ? (
                  <StatusBadge tone="warning" dot>
                    Waiting for approval
                  </StatusBadge>
                ) : (
                  <StatusBadge
                    tone={
                      s.status === "Approved"
                        ? "success"
                        : s.status === "Rejected"
                          ? "danger"
                          : "neutral"
                    }
                  >
                    {s.status}
                  </StatusBadge>
                ),
              sort: (s: Submission) => s.status,
            },
          ]
        : []),
      {
        key: "actions",
        header: "",
        align: "right",
        cell: (s) => (
          <Button
            size="sm"
            variant="outline"
            className="h-7"
            onClick={(e) => {
              e.stopPropagation();
              setOpenId(s.id);
            }}
          >
            {f.needsApproval && s.status === "Submitted" ? "Review" : "Details"}
          </Button>
        ),
      },
    ],
    [f.needsApproval],
  );

  const act = async (status: "Approved" | "Rejected") => {
    if (!open) return;
    await decide.run(open.id, status);
    toast.success(status === "Approved" ? "Response approved" : "Response rejected");
    setOpenId(null);
  };

  const e = open ? employeeById(open.employeeId) : undefined;
  return (
    <>
      <Panel flush>
        <DataTable
          rows={subs}
          columns={columns}
          rowKey={(s) => s.id}
          searchText={(s) => employeeById(s.employeeId)?.fullName ?? ""}
          searchPlaceholder="Search employees"
          initialSort={{ key: "submitted", dir: "desc" }}
          onRowClick={(s) => setOpenId(s.id)}
          emptyTitle="No responses yet"
        />
      </Panel>
      <DetailSheet
        open={!!open}
        onOpenChange={(o) => !o && setOpenId(null)}
        title={e?.fullName}
        description={open ? `Answered ${fmtDate(open.submittedAt)}` : undefined}
        primary={
          f.needsApproval && open?.status === "Submitted" ? (
            <Button size="sm" onClick={() => act("Approved")}>
              Approve
            </Button>
          ) : null
        }
        secondary={
          f.needsApproval && open?.status === "Submitted" ? (
            <Button size="sm" variant="outline" onClick={() => act("Rejected")}>
              Reject
            </Button>
          ) : null
        }
      >
        {open ? (
          <ol className="space-y-5">
            {f.questions.map((q, i) => (
              <li key={q.id}>
                <p className="text-[13px] text-muted-foreground">
                  {i + 1}. {q.text}
                </p>
                {answerText(open.answers[q.id]) === "-" ? (
                  <p className="mt-1 text-sm text-muted-foreground">Skipped</p>
                ) : (
                  <p className="mt-1 text-sm font-medium">
                    {q.type === "scale" && typeof open.answers[q.id] === "number"
                      ? `${open.answers[q.id]} out of 5`
                      : answerText(open.answers[q.id])}
                  </p>
                )}
              </li>
            ))}
          </ol>
        ) : null}
      </DetailSheet>
    </>
  );
}
