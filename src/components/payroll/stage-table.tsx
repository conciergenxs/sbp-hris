import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  PayrollStatus,
  RUN_STEPS,
  WaitingBadge,
  type StepState,
} from "@/components/payroll/common";
import { entities } from "@/mocks/data/company";
import { idr, num } from "@/lib/format";
import { cn } from "@/lib/utils";

const shortName = (id: string) => entities.find((e) => e.id === id)?.shortName ?? id;

export type StageRow = {
  key: string;
  entityId: string;
  status: string;
  states: StepState[];
  headcount: number | null;
  amount: number | null;
  action: string;
  /** The run is with someone else: the action reads as a status, not a button. */
  waiting?: boolean;
  /** Absent when there's nothing to open yet (e.g. a run only HR can start). */
  onOpen?: () => void;
};

/** Shared by monthly payroll and THR so both read the same way. */
export function StageTable({ rows, amountLabel }: { rows: StageRow[]; amountLabel: string }) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="pl-5">Company</TableHead>
          {RUN_STEPS.map((s) => (
            <TableHead key={s} className="hidden w-24 md:table-cell">
              {s}
            </TableHead>
          ))}
          <TableHead className="md:hidden">Status</TableHead>
          <TableHead className="hidden lg:table-cell">Employees</TableHead>
          <TableHead className="hidden sm:table-cell">{amountLabel}</TableHead>
          <TableHead className="w-48 pr-5 text-right">
            <span className="sr-only">Next step</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((c) => (
          <TableRow
            key={c.key}
            className={c.onOpen ? "cursor-pointer" : undefined}
            onClick={c.onOpen}
          >
            <TableCell className="pl-5">
              <span className="font-medium text-foreground">{shortName(c.entityId)}</span>
            </TableCell>
            {c.states.map((st, i) => (
              <TableCell key={i} className="hidden md:table-cell">
                <StageMark state={st} label={`${RUN_STEPS[i]}: ${st}`} />
              </TableCell>
            ))}
            <TableCell className="md:hidden">
              <PayrollStatus status={c.status} />
            </TableCell>
            <TableCell className="hidden tabular lg:table-cell">
              {c.headcount === null ? (
                <span className="text-muted-foreground">-</span>
              ) : (
                num(c.headcount)
              )}
            </TableCell>
            <TableCell className="hidden tabular sm:table-cell">
              {c.amount === null ? <span className="text-muted-foreground">-</span> : idr(c.amount)}
            </TableCell>
            <TableCell className="pr-5 text-right" onClick={(e) => e.stopPropagation()}>
              {c.waiting ? (
                <WaitingBadge label={c.action} />
              ) : (
                <Button size="sm" variant="outline" onClick={c.onOpen}>
                  {c.action}
                </Button>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function StageMark({ state, label }: { state: StepState; label: string }) {
  return (
    <span
      title={label}
      aria-label={label}
      className={cn(
        "inline-flex h-5 w-5 items-center justify-center rounded-full",
        state === "done" && "bg-primary text-primary-foreground",
        state === "current" && "border-2 border-primary",
        state === "rejected" && "bg-danger-soft text-danger",
        state === "todo" && "border border-border",
      )}
    >
      {state === "done" ? (
        <Check className="h-3 w-3" strokeWidth={3} />
      ) : state === "rejected" ? (
        <X className="h-3 w-3" strokeWidth={3} />
      ) : state === "current" ? (
        <span className="h-1.5 w-1.5 rounded-full bg-primary" />
      ) : null}
    </span>
  );
}
