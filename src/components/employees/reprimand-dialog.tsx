/**
 * Create or edit a reprimand, and create or edit a reprimand type, following
 * Talenta's forms: Assign to, Reprimand type, Effective / End date, Notes,
 * notify manager or approval line, attachment.
 */
import { useEffect, useRef, useState } from "react";

import { Loader2, Paperclip, ShieldAlert, X } from "lucide-react";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmployeePicker, Field, SelectField, errorMessage } from "@/components/employees/fields";
import { DateField } from "@/components/time/shared";
import { useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import {
  activeReprimandsOf,
  activeReprimandTypes,
  addMonths,
  issueReprimand,
  MAX_REPRIMAND_MONTHS,
  reprimandExtrasOf,
  escalationOf,
  REPRIMAND_EFFECTS,
  saveReprimandType,
  suggestedType,
  updateReprimand,
  type ReprimandEffect,
  type ReprimandTypeDef,
} from "@/lib/api/employees-reprimand";
import type { Reprimand } from "@/lib/api/employees";
import { reprimandTypeByName } from "@/mocks/employees/reprimand-types";
import { employeeById } from "@/mocks/data/employees";
import { ReprimandEffects } from "@/components/employees/reprimand-effects";
import { day } from "@/mocks/dates";
import { fmtDate } from "@/lib/format";

export function ReprimandDialog({
  open,
  onOpenChange,
  employeeId: presetId,
  reprimand,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  employeeId?: string;
  /** Edit this reprimand instead of creating one. */
  reprimand?: Reprimand;
}) {
  const session = useSession();
  const editing = !!reprimand;
  const fileRef = useRef<HTMLInputElement>(null);
  const [employeeId, setEmployeeId] = useState<string | null>(null);
  const [type, setType] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(day(0));
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [notifyManager, setNotifyManager] = useState(true);
  const [notifyApprovers, setNotifyApprovers] = useState(false);
  const [attachment, setAttachment] = useState<string | undefined>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const create = useMutation(issueReprimand);
  const update = useMutation(updateReprimand);
  const types = activeReprimandTypes();

  useEffect(() => {
    if (!open) return;
    if (reprimand) {
      const x = reprimandExtrasOf(reprimand.id);
      setEmployeeId(reprimand.employeeId);
      setType(reprimand.type);
      setEffectiveDate(reprimand.effectiveDate);
      setEndDate(reprimand.endDate);
      setReason(reprimand.reason);
      setNotes(reprimand.notes);
      setNotifyManager(x.notifyManager ?? true);
      setNotifyApprovers(x.notifyApprovers ?? false);
      setAttachment(x.attachmentName);
    } else {
      setEmployeeId(presetId ?? null);
      setType(presetId ? suggestedType(presetId) : "");
      setEffectiveDate(day(0));
      setEndDate("");
      setReason("");
      setNotes("");
      setNotifyManager(true);
      setNotifyApprovers(false);
      setAttachment(undefined);
    }
    setErrors({});
  }, [open, presetId, reprimand]);

  // A new employee gets the next level; a type sets the default end date.
  const pickEmployee = (id: string | null) => {
    setEmployeeId(id);
    if (id && !editing) applyType(suggestedType(id), effectiveDate);
  };
  const applyType = (t: string, eff: string) => {
    setType(t);
    const months = reprimandTypeByName(t)?.months;
    if (months && eff) setEndDate(addMonths(eff, months));
  };

  const active = employeeId ? activeReprimandsOf(employeeId, reprimand?.id) : [];
  const typeDef = reprimandTypeByName(type);
  const typeOptions: ReprimandTypeDef[] =
    typeDef && !types.includes(typeDef) ? [typeDef, ...types] : types;

  const submit = async () => {
    const errs: Record<string, string> = {};
    if (!employeeId) errs.employee = "Choose an employee.";
    if (!type) errs.type = "Choose a reprimand type.";
    if (!effectiveDate) errs.eff = "Set the effective date.";
    if (!endDate || endDate <= effectiveDate)
      errs.end = "End date must be after the effective date.";
    else if (endDate > addMonths(effectiveDate, MAX_REPRIMAND_MONTHS))
      errs.end = `At most ${MAX_REPRIMAND_MONTHS} months (PP 35/2021).`;
    if (!reason.trim()) errs.reason = "Describe the violation.";
    setErrors(errs);
    if (Object.keys(errs).length || !employeeId) return;
    const input = {
      employeeId,
      type,
      effectiveDate,
      endDate,
      reason,
      notes,
      attachmentName: attachment,
      notifyManager,
      notifyApprovers,
      byId: session.employee.id,
    };
    try {
      if (reprimand) {
        await update.run(reprimand.id, input);
        toast.success(`${reprimand.number} updated`);
      } else {
        const r = await create.run(input);
        toast.success(`${r.number} issued`, {
          description:
            notifyManager || notifyApprovers
              ? `Emailed to the ${[notifyManager ? "manager" : null, notifyApprovers ? "approval line" : null].filter(Boolean).join(" and ")}.`
              : undefined,
        });
      }
      onOpenChange(false);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const busy = create.pending || update.pending;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? `Edit ${reprimand.number}` : "Create reprimand"}</DialogTitle>
          <DialogDescription>
            {editing
              ? "Changes update the letter. The employee keeps the version they acknowledged in the app."
              : "The letter is generated as a PDF and sent to the employee's app."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Assign to" required error={errors.employee} className="sm:col-span-2">
            <EmployeePicker
              value={employeeId}
              onChange={pickEmployee}
              disabled={!!presetId || editing}
              invalid={!!errors.employee}
            />
          </Field>

          {active.length ? (
            <div className="flex gap-3 rounded-lg border border-amber/40 bg-amber/10 px-4 py-3 text-sm sm:col-span-2">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <p className="font-medium">
                  Already has{" "}
                  {active.length === 1
                    ? "an active reprimand"
                    : `${active.length} active reprimands`}
                </p>
                <ul className="mt-0.5 text-[13px] text-muted-foreground">
                  {active.map((a) => (
                    <li key={a.id}>
                      {a.type}, until {fmtDate(a.endDate)}: {a.reason}
                    </li>
                  ))}
                </ul>
                {!editing && typeDef?.level ? (
                  <p className="mt-1 text-[13px]">Next level suggested: {type}.</p>
                ) : null}
              </div>
            </div>
          ) : null}

          <Field label="Reprimand type" required error={errors.type} className="sm:col-span-2">
            <SelectField
              value={type}
              onChange={(v) => applyType(v, effectiveDate)}
              invalid={!!errors.type}
              placeholder="Choose type"
              options={typeOptions.map((t) => ({
                value: t.name,
                label: `${t.name}, ${t.months} ${t.months === 1 ? "month" : "months"}`,
              }))}
            />
          </Field>
          <Field label="Effective date" required error={errors.eff}>
            <DateField
              value={effectiveDate}
              onChange={(d) => {
                setEffectiveDate(d);
                if (typeDef) setEndDate(addMonths(d, typeDef.months));
              }}
            />
          </Field>
          <Field
            label="End date"
            required
            error={errors.end}
            hint={typeDef ? `Default ${typeDef.months} months for ${typeDef.name}` : undefined}
          >
            <DateField value={endDate} onChange={setEndDate} min={effectiveDate} />
          </Field>
          {typeDef ? (
            <div className="rounded-lg border bg-muted/30 px-4 py-3.5 sm:col-span-2">
              <p className="mb-2.5 text-sm font-medium">
                {employeeId
                  ? `What changes for ${employeeById(employeeId)?.firstName}`
                  : "What changes"}
                {endDate ? ` until ${fmtDate(endDate)}` : ""}
              </p>
              <ReprimandEffects type={typeDef} compact />
            </div>
          ) : null}
          <Field label="Violation" required error={errors.reason} className="sm:col-span-2">
            <Textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="For example: absent without notice for 2 consecutive days"
            />
          </Field>
          <Field label="Notes" className="sm:col-span-2">
            <Textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Corrective action agreed, follow-up date"
            />
          </Field>

          <div className="space-y-2 sm:col-span-2">
            <p className="text-xs font-medium">Email an update to</p>
            <label className="flex items-center gap-2.5 text-sm">
              <Checkbox checked={notifyManager} onCheckedChange={(v) => setNotifyManager(!!v)} />
              Their Manager
            </label>
            <label className="flex items-center gap-2.5 text-sm">
              <Checkbox
                checked={notifyApprovers}
                onCheckedChange={(v) => setNotifyApprovers(!!v)}
              />
              Their Approval Line
            </label>
          </div>

          <div className="sm:col-span-2">
            <p className="mb-1.5 text-xs font-medium">Attachment</p>
            {attachment ? (
              <div className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
                <Paperclip className="h-4 w-4 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">{attachment}</span>
                <button
                  type="button"
                  aria-label="Remove attachment"
                  onClick={() => setAttachment(undefined)}
                  className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileRef.current?.click()}
              >
                <Paperclip /> Choose file
              </Button>
            )}
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setAttachment(f.name);
                e.target.value = "";
              }}
            />
            <p className="mt-1 text-[12px] text-muted-foreground">
              Minutes of the meeting (berita acara) or evidence, PDF or image.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : null}
            {editing ? "Save changes" : "Create reprimand"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ReprimandTypeDialog({
  open,
  onOpenChange,
  type,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Edit this type instead of creating one. */
  type?: ReprimandTypeDef;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [months, setMonths] = useState("3");
  const [effects, setEffects] = useState<ReprimandEffect[]>([]);
  const save = useMutation(saveReprimandType);
  const statutory = type?.level != null;

  useEffect(() => {
    if (!open) return;
    setName(type?.name ?? "");
    setDescription(type?.description ?? "");
    setMonths(String(type?.months ?? 3));
    setEffects(type?.effects ?? []);
  }, [open, type]);
  const escalation = type ? escalationOf(type) : null;

  const submit = async () => {
    try {
      const t = await save.run({
        id: type?.id,
        name,
        description,
        months: Number(months),
        // Kept in the catalogue's order, so every list reads the same.
        effects: REPRIMAND_EFFECTS.map((x) => x.key).filter((k) => effects.includes(k)),
      });
      toast.success(type ? `${t.name} updated` : `${t.name} added`);
      onOpenChange(false);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{type ? "Edit type" : "Create type"}</DialogTitle>
          <DialogDescription>
            Types set the default validity of a letter. PP 35/2021 allows up to{" "}
            {MAX_REPRIMAND_MONTHS} months.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-5">
          <Field
            label="Type name"
            required
            hint={statutory ? "Statutory level: the name is fixed." : undefined}
          >
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={statutory}
              placeholder="For example: Safety warning (K3)"
            />
          </Field>
          <Field label="Description">
            <Textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="When this type is used"
            />
          </Field>
          <Field label="Default duration" required>
            <div className="relative w-40">
              <Input
                type="number"
                min={1}
                max={MAX_REPRIMAND_MONTHS}
                value={months}
                onChange={(e) => setMonths(e.target.value)}
                className="pr-16 tabular"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-muted-foreground">
                months
              </span>
            </div>
          </Field>
          <div className="space-y-2">
            <p className="text-sm font-medium">While a letter is active</p>
            <div className="divide-y rounded-lg border">
              {REPRIMAND_EFFECTS.map((x) => (
                <label key={x.key} className="flex cursor-pointer gap-3 px-3.5 py-3">
                  <Checkbox
                    className="mt-0.5"
                    checked={effects.includes(x.key)}
                    onCheckedChange={(v) =>
                      setEffects((cur) => (v ? [...cur, x.key] : cur.filter((k) => k !== x.key)))
                    }
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{x.label}</span>
                    <span className="block text-[13px] text-muted-foreground">{x.description}</span>
                  </span>
                </label>
              ))}
            </div>
            <p className="text-[13px] text-muted-foreground">
              {escalation ? `${escalation} ` : ""}Base salary, THR and BPJS are never cut.
            </p>
          </div>
          {!type ? (
            <p className="text-[13px] text-muted-foreground">
              New types sit outside the verbal warning, SP1, SP2, SP3 ladder, so they don't change
              the next level suggested for an employee.
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={save.pending}>
            {save.pending ? <Loader2 className="animate-spin" /> : null}
            {type ? "Save changes" : "Create type"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
