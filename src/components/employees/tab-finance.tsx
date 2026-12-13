/**
 * Finance on the employee profile (Talenta: profile › Finance): this year's
 * reimbursement balances and claims, and company loans, for one person. Amounts are hidden from managers looking at someone else.
 */
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Landmark, Plus, Receipt } from "lucide-react";
import type { ProfileTabContext } from "@/components/employees/profile-shared";
import { EmptyState, LoadingBlock, Panel, SubTabs } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { TEXT_LINK, TextLinkChevron } from "@/components/home/card";
import { useApi } from "@/lib/use-api";
import {
  getBalances,
  listLoans,
  listReimbursements,
  reimbursementPolicies,
  type LoanRow,
  type ReimbursementRow,
} from "@/lib/api/finance";
import { fmtDate, fmtMonth, idr } from "@/lib/format";
import { cn } from "@/lib/utils";

type View = "reimbursement" | "loan";

const REIMB_TONE: Record<string, Tone> = {
  Pending: "warning",
  Approved: "info",
  Paid: "success",
  Rejected: "danger",
  Cancelled: "neutral",
};
const LOAN_TONE: Record<string, Tone> = {
  Pending: "warning",
  Active: "info",
  "Paid off": "success",
  Rejected: "danger",
  Terminated: "neutral",
};
const label = (s: string) => (s === "Pending" ? "Waiting for approval" : s);

export function FinanceTab(ctx: ProfileTabContext) {
  const e = ctx.profile.employee;
  const isSelf = ctx.session.employee.id === e.id;
  const showMoney = isSelf || ctx.canSeePayroll || ctx.session.can("finance");
  const money = (n: number | null | undefined) => (showMoney ? idr(n) : "Hidden");

  const reimb = useApi(listReimbursements, []);
  const loans = useApi(listLoans, []);
  const balances = useApi(() => getBalances(e.id), [e.id]);

  const claims = useMemo(
    () =>
      reimb.data
        ?.filter((r) => r.employeeId === e.id)
        .sort((a, b) => b.requestDate.localeCompare(a.requestDate)),
    [reimb.data, e.id],
  );
  const myLoans = useMemo(
    () => loans.data?.filter((l) => l.employeeId === e.id),
    [loans.data, e.id],
  );

  const [view, setView] = useState<View>("reimbursement");

  return (
    <div className="space-y-5">
      <SubTabs
        value={view}
        onChange={setView}
        options={[
          { value: "reimbursement", label: "Reimbursement", count: claims?.length },
          { value: "loan", label: "Loan", count: myLoans?.length },
        ]}
      />
      {view === "reimbursement" ? (
        <ReimbursementView
          claims={claims}
          loading={reimb.loading || balances.loading}
          balances={balances.data}
          money={money}
          showMoney={showMoney}
          active={e.active}
        />
      ) : (
        <LoanView loans={myLoans} loading={loans.loading} money={money} />
      )}
    </div>
  );
}

function OpenLink({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} className={TEXT_LINK}>
      {children}
      <TextLinkChevron />
    </Link>
  );
}

function ReimbursementView({
  claims,
  balances,
  loading,
  money,
  showMoney,
  active,
}: {
  claims: ReimbursementRow[] | undefined;
  balances: Awaited<ReturnType<typeof getBalances>> | undefined;
  loading: boolean;
  money: (n: number | null | undefined) => string;
  showMoney: boolean;
  active: boolean;
}) {
  const year = new Date().getFullYear();
  const capped = (balances ?? []).filter((b) => b.limit !== null || b.used > 0 || b.pending > 0);

  const columns: Column<ReimbursementRow>[] = [
    {
      key: "code",
      header: "Request",
      cell: (r) => <span className="whitespace-nowrap">{r.code}</span>,
      sort: (r) => r.code,
    },
    {
      key: "policy",
      header: "Benefit",
      cell: (r) => <span className="whitespace-nowrap">{r.policyName}</span>,
      sort: (r) => r.policyName,
    },
    {
      key: "date",
      header: "Expense date",
      cell: (r) => <span className="whitespace-nowrap tabular">{fmtDate(r.expenseDate)}</span>,
      sort: (r) => r.expenseDate,
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      cell: (r) => <span className="whitespace-nowrap">{money(r.amount)}</span>,
      sort: (r) => r.amount,
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => (
        <StatusBadge tone={REIMB_TONE[r.status] ?? "neutral"} dot={r.status === "Pending"}>
          {label(r.status)}
        </StatusBadge>
      ),
      sort: (r) => r.status,
    },
  ];

  return (
    <>
      <Panel
        title={`Benefit balance ${year}`}
        description="What is left of each yearly limit, after approved and waiting claims."
        actions={
          active ? (
            <Button size="sm" variant="outline" asChild>
              <Link to="/finance/reimbursement" search={{ new: true }}>
                <Plus /> Request reimbursement
              </Link>
            </Button>
          ) : null
        }
      >
        {loading && !balances ? (
          <LoadingBlock />
        ) : !capped.length ? (
          <p className="text-sm text-muted-foreground">
            No benefit policy applies to this employee.
          </p>
        ) : (
          <ul className="grid gap-x-8 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
            {capped.map((b) => {
              const name =
                reimbursementPolicies.find((p) => p.id === b.policyId)?.name ?? b.policyId;
              const total = b.limit ?? 0;
              const usedPct = total ? Math.min(100, (b.used / total) * 100) : 0;
              const pendPct = total ? Math.min(100 - usedPct, (b.pending / total) * 100) : 0;
              return (
                <li key={b.policyId} className="min-w-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-sm font-medium">{name}</span>
                    <span className="shrink-0 text-sm tabular">
                      {b.limit === null ? (
                        <span className="text-muted-foreground">No limit</span>
                      ) : (
                        <>
                          {money(b.remaining)}
                          <span className="text-muted-foreground"> left</span>
                        </>
                      )}
                    </span>
                  </div>
                  {b.limit !== null ? (
                    <>
                      <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-muted">
                        <span className="h-full bg-plum-chart" style={{ width: `${usedPct}%` }} />
                        <span className="h-full bg-amber/70" style={{ width: `${pendPct}%` }} />
                      </div>
                      <p className="mt-1.5 text-[13px] text-muted-foreground">
                        {showMoney ? (
                          <>
                            {idr(b.used)} used
                            {b.pending ? `, ${idr(b.pending)} waiting` : ""} of {idr(b.limit)}
                          </>
                        ) : (
                          `${Math.round(usedPct)}% used`
                        )}
                      </p>
                    </>
                  ) : (
                    <p className="mt-1.5 text-[13px] text-muted-foreground">
                      {showMoney ? `${idr(b.used)} claimed this year` : "Claimed as needed"}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel
        flush
        title="Claims"
        actions={<OpenLink to="/finance/reimbursement">Open reimbursement</OpenLink>}
      >
        {loading && !claims ? (
          <LoadingBlock />
        ) : !claims?.length ? (
          <EmptyState
            icon={Receipt}
            title="No claims yet"
            description="Medical, glasses and other benefit claims this employee submits show up here."
          />
        ) : (
          <DataTable
            rows={claims}
            columns={columns}
            rowKey={(r) => r.id}
            pageSize={8}
            initialSort={{ key: "date", dir: "desc" }}
          />
        )}
      </Panel>
    </>
  );
}

function LoanView({
  loans,
  loading,
  money,
}: {
  loans: LoanRow[] | undefined;
  loading: boolean;
  money: (n: number | null | undefined) => string;
}) {
  const columns: Column<LoanRow>[] = [
    {
      key: "code",
      header: "Reference",
      cell: (l) => <span className="whitespace-nowrap">{l.code}</span>,
      sort: (l) => l.code,
    },
    {
      key: "policy",
      header: "Loan type",
      cell: (l) => (
        <span className="block leading-tight">
          <span className="block whitespace-nowrap">{l.policyName}</span>
          <span className="block max-w-[220px] truncate text-[13px] text-muted-foreground">
            {l.purpose}
          </span>
        </span>
      ),
      sort: (l) => l.policyName,
    },
    {
      key: "principal",
      header: "Principal",
      align: "right",
      cell: (l) => <span className="whitespace-nowrap">{money(l.principal)}</span>,
      sort: (l) => l.principal,
    },
    {
      key: "installment",
      header: "Monthly",
      align: "right",
      cell: (l) => <span className="whitespace-nowrap">{money(l.monthlyInstallment)}</span>,
      sort: (l) => l.monthlyInstallment,
    },
    {
      key: "progress",
      header: "Paid",
      cell: (l) => {
        const p = l.tenor ? Math.round((l.paidCount / l.tenor) * 100) : 0;
        return (
          <span className="flex items-center gap-2.5 whitespace-nowrap">
            <span className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
              <span
                className={cn(
                  "block h-full rounded-full",
                  l.status === "Paid off" ? "bg-success" : "bg-plum-chart",
                )}
                style={{ width: `${p}%` }}
              />
            </span>
            <span className="text-[13px] text-muted-foreground tabular">
              {l.paidCount} of {l.tenor}
            </span>
          </span>
        );
      },
      sort: (l) => l.paidCount / Math.max(1, l.tenor),
    },
    {
      key: "remaining",
      header: "Remaining",
      align: "right",
      cell: (l) => (
        <span className="block whitespace-nowrap leading-tight">
          {money(l.remaining)}
          {l.endMonth && l.status === "Active" ? (
            <span className="block text-[13px] text-muted-foreground">
              until {fmtMonth(l.endMonth)}
            </span>
          ) : null}
        </span>
      ),
      sort: (l) => l.remaining,
    },
    {
      key: "status",
      header: "Status",
      cell: (l) => (
        <StatusBadge tone={LOAN_TONE[l.status] ?? "neutral"} dot={l.status === "Pending"}>
          {label(l.status)}
        </StatusBadge>
      ),
      sort: (l) => l.status,
    },
  ];
  const active = (loans ?? []).filter((l) => l.status === "Active");

  return (
    <Panel
      flush
      title="Company loans"
      description={
        active.length
          ? `${active.length} active, ${money(active.reduce((s, l) => s + l.remaining, 0))} still to repay through payroll.`
          : "Installments are deducted from payroll each month."
      }
      actions={<OpenLink to="/finance/loans">Open loans</OpenLink>}
    >
      {loading && !loans ? (
        <LoadingBlock />
      ) : !loans?.length ? (
        <EmptyState
          icon={Landmark}
          title="No loans"
          description="Company loans and their payroll installments show up here."
          action={
            <Button size="sm" variant="outline" asChild>
              <Link to="/finance/loans">Go to loans</Link>
            </Button>
          }
        />
      ) : (
        <DataTable
          rows={loans}
          columns={columns}
          rowKey={(l) => l.id}
          pageSize={8}
          initialSort={{ key: "status", dir: "asc" }}
        />
      )}
    </Panel>
  );
}
