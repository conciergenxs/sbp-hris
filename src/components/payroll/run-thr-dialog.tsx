import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, Play } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { fmtDate, plural } from "@/lib/format";
import { runThr, thrOptions } from "@/lib/api/payroll";
import { CompanySelect, Field } from "@/components/payroll/common";
import { cn } from "@/lib/utils";
import type { ThrKind } from "@/mocks/payroll/statutory";

/** Twin of Run Payroll: pick a company and a holiday, set the payday, run. */
export function RunThrDialog({
  open,
  onOpenChange,
  initialEntityId,
  initialKind,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initialEntityId?: string;
  initialKind?: ThrKind;
}) {
  const s = useSession();
  const navigate = useNavigate();
  const [entityId, setEntityId] = useState(initialEntityId ?? s.entityIdsInView[0]!);
  const [kind, setKind] = useState<ThrKind | null>(null);
  const [paymentDate, setPaymentDate] = useState("");

  useEffect(() => {
    if (open) setEntityId(initialEntityId ?? s.entityIdsInView[0]!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Every holiday with its own status, so one that can't be run says why up front.
  const list = useApi(() => (open ? thrOptions(entityId) : Promise.resolve([])), [entityId, open]);
  const options = list.data?.length ? list.data : null;
  useEffect(() => {
    if (!options) return;
    const pick =
      options.find((o) => o.kind === initialKind && !o.blocker) ?? options.find((o) => !o.blocker);
    setKind(pick?.kind ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options]);
  const o = options?.find((x) => x.kind === kind) ?? null;
  useEffect(() => {
    if (o) setPaymentDate(o.paymentDate);
  }, [o]);
  const ready = !!o && !o.blocker && !!o.runId;

  const run = useMutation(runThr);
  const go = async () => {
    if (!o?.runId) return;
    try {
      await run.run(o.runId, paymentDate, s.employee.id);
      toast.success(`THR ${o.name} calculated for ${plural(o.employees, "employee")}`);
      onOpenChange(false);
      void navigate({ to: "/payroll/thr/$runId", params: { runId: o.runId } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "THR couldn't be calculated.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !run.pending && onOpenChange(v)}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Run THR</DialogTitle>
          <DialogDescription>
            Calculates each employee&apos;s THR for their own religious holiday. You check it on the
            THR page before sending it for approval.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <Field label="Company">
            <CompanySelect
              value={entityId}
              onChange={setEntityId}
              entityIds={s.entityIdsInView}
              className="h-10 w-full"
            />
          </Field>

          <div className="space-y-1.5">
            <div className="text-sm font-medium">Holiday</div>
            {!options ? (
              <div className="flex h-[15rem] items-center justify-center rounded-lg border text-sm text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Checking holidays
              </div>
            ) : (
              <div role="radiogroup" className="divide-y rounded-lg border">
                {options.map((x) => {
                  const on = x.kind === kind;
                  const off = !!x.blocker;
                  return (
                    <button
                      key={x.kind}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      disabled={off}
                      onClick={() => setKind(x.kind)}
                      className={cn(
                        "flex w-full items-center gap-3 px-4 py-3 text-left text-sm transition-colors first:rounded-t-lg last:rounded-b-lg",
                        off ? "cursor-not-allowed" : "cursor-pointer hover:bg-muted/40",
                        on && "bg-magenta-soft/40 hover:bg-magenta-soft/40",
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                          on && "border-primary",
                          off && "bg-muted",
                        )}
                      >
                        {on ? <span className="h-2 w-2 rounded-full bg-primary" /> : null}
                      </span>
                      <span
                        className={cn(
                          "w-40 font-medium",
                          off ? "text-muted-foreground" : "text-foreground",
                        )}
                      >
                        {x.name}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">
                        {x.blocker ??
                          `${plural(x.employees, "employee")}, pay by ${fmtDate(x.payBy)}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            {options && !options.some((x) => !x.blocker) ? (
              <p className="text-xs text-muted-foreground">
                Nothing to run for this company right now.
              </p>
            ) : null}
          </div>

          {ready ? (
            <Field
              label="Payday"
              htmlFor="thr-pay-date"
              hint={`At the latest ${fmtDate(o.payBy)}, 7 days before the holiday.`}
            >
              <Input
                id="thr-pay-date"
                type="date"
                value={paymentDate}
                max={o.payBy}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="h-10 sm:w-56"
              />
            </Field>
          ) : null}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={run.pending}>
            Cancel
          </Button>
          <Button disabled={!ready || !paymentDate || run.pending} onClick={go}>
            {run.pending ? <Loader2 className="animate-spin" /> : <Play />}
            {ready ? `Run THR for ${plural(o.employees, "Employee")}` : "Run THR"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
