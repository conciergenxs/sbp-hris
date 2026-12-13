import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { DetailList } from "@/components/app/page";
import { SheetActions } from "@/components/app/sheet-actions";
import { StatusBadge } from "@/components/app/status-badge";
import { useApi } from "@/lib/use-api";
import { useScope } from "@/lib/session";
import { fmtMonth, idr, num } from "@/lib/format";
import { componentUsage, type PayrollComponent } from "@/lib/api/payroll";
import { levelById } from "@/mocks/data/company";
import { amountEditable, describe, levelTable } from "@/components/payroll/component-info";

/** One component: how it's paid, who gets it, its settings and what it paid last month. */
export function ComponentSheet({
  component: c,
  onOpenChange,
  onEdit,
  onDelete,
}: {
  component: PayrollComponent | null;
  onOpenChange: (v: boolean) => void;
  onEdit: (c: PayrollComponent) => void;
  onDelete: (c: PayrollComponent) => void;
}) {
  const scope = useScope();
  const usage = useApi(
    () => (c ? componentUsage(c.id, scope.entityIds) : Promise.resolve(null)),
    [c?.id, scope.entityIds.join()],
  );
  const d = c ? describe(c) : null;
  const table = c ? levelTable(c) : null;
  const canEdit = !!c && (amountEditable(c) || !c.statutory);
  const yes = (v: boolean) => (v ? "Yes" : "No");

  return (
    <Sheet open={!!c} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        {c && d ? (
          <>
            <SheetHeader className="space-y-1 border-b px-6 pb-5 pt-5 text-left">
              <div className="flex items-center gap-2 pr-8">
                <StatusBadge
                  tone={
                    c.type === "Deduction" ? "danger" : c.type === "Benefit" ? "info" : "success"
                  }
                >
                  {c.type}
                </StatusBadge>
                {!c.active ? <StatusBadge>Inactive</StatusBadge> : null}
              </div>
              <SheetTitle className="text-lg">{c.name}</SheetTitle>
              <SheetDescription className="text-[15px] text-foreground">{d.how}</SheetDescription>
            </SheetHeader>

            <div className="flex-1 space-y-7 overflow-y-auto px-6 py-5">
              <section className="space-y-2">
                <h3 className="text-[15px] font-semibold">How It&apos;s Calculated</h3>
                {/* Skip the rule when the line under the title already says it. */}
                {c.rule.toLowerCase() !== d.how.toLowerCase() ? (
                  <p className="text-sm text-muted-foreground">{c.rule}.</p>
                ) : null}
                {d.kind === "Regulation" ? (
                  <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
                    Set by regulation. The rate only changes when the law does.
                  </p>
                ) : null}
              </section>

              {table ? (
                <section className="space-y-2">
                  <h3 className="text-[15px] font-semibold">Amount per Job Level</h3>
                  <dl className="divide-y rounded-lg border text-sm">
                    {table.map((row) => (
                      <div key={row.level} className="flex justify-between px-4 py-2.5">
                        <dt className="text-muted-foreground">{row.level}</dt>
                        <dd className="tabular font-medium">{idr(row.amount)}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ) : null}

              {!c.builtIn && c.method !== "level" ? (
                <section className="space-y-2">
                  <h3 className="text-[15px] font-semibold">Who Gets It</h3>
                  <p className="text-sm">
                    {c.levelIds?.length
                      ? c.levelIds.map((l) => levelById(l)?.name).join(", ")
                      : "Every employee"}
                  </p>
                </section>
              ) : null}

              <section className="space-y-3">
                <h3 className="text-[15px] font-semibold">Settings</h3>
                <DetailList
                  items={[
                    { label: "Taxable", value: yes(c.taxable) },
                    { label: "Part of BPJS Wage", value: yes(c.bpjsBase) },
                    { label: "Prorated for Joiners and Leavers", value: yes(c.prorate) },
                    { label: "GL Account", value: c.glAccount },
                  ]}
                />
              </section>

              {usage.data ? (
                <section className="space-y-2">
                  <h3 className="text-[15px] font-semibold">{fmtMonth(usage.data.month)}</h3>
                  {usage.data.employees ? (
                    <p className="text-sm">
                      <span className="font-semibold tabular">{idr(usage.data.total)}</span>{" "}
                      <span className="text-muted-foreground">
                        to {num(usage.data.employees)} employees
                      </span>
                    </p>
                  ) : (
                    <p className="text-sm text-muted-foreground">Not paid to anyone that month.</p>
                  )}
                </section>
              ) : null}
            </div>

            {canEdit || !c.builtIn ? (
              <SheetActions>
                {!c.builtIn ? (
                  <Button
                    variant="outline"
                    className="text-danger hover:text-danger"
                    onClick={() => onDelete(c)}
                  >
                    Delete
                  </Button>
                ) : null}
                {canEdit ? <Button onClick={() => onEdit(c)}>Edit Component</Button> : null}
              </SheetActions>
            ) : null}
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
