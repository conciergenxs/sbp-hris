import { useEffect, useState } from "react";
import { GraduationCap, Loader2, Plus, Trash2, Briefcase, HeartHandshake } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, LoadingBlock, Panel } from "@/components/app/page";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Field, SelectField, errorMessage } from "@/components/employees/fields";
import type { ProfileTabContext } from "@/components/employees/profile-shared";
import {
  addEducation,
  addExperience,
  addFamilyMember,
  getBackground,
  removeFamilyMember,
  type FamilyMember,
} from "@/lib/api/employees";
import { useApi, useMutation } from "@/lib/use-api";
import { age, fmtDate } from "@/lib/format";

const EDU_LEVELS = ["SD", "SMP", "SMA", "SMK", "D3", "D4", "S1", "S2", "S3"];

export function BackgroundTab({ profile, canEdit }: ProfileTabContext) {
  const id = profile.employee.id;
  const { data, loading } = useApi(() => getBackground(id), [id]);
  const [dialog, setDialog] = useState<"family" | "education" | "experience" | null>(null);
  const [removing, setRemoving] = useState<FamilyMember | null>(null);
  const remove = useMutation(removeFamilyMember);
  if (loading && !data) return <LoadingBlock />;
  if (!data) return null;
  const addBtn = (kind: "family" | "education" | "experience", label: string) =>
    canEdit ? (
      <Button size="sm" variant="outline" onClick={() => setDialog(kind)}>
        <Plus /> {label}
      </Button>
    ) : null;
  return (
    <div className="grid gap-4">
      <Panel
        title="Family"
        description="Dependants drive PTKP and BPJS Kesehatan coverage"
        flush
        actions={addBtn("family", "Add family member")}
      >
        {data.family.length ? (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5">Name</TableHead>
                  <TableHead>Relation</TableHead>
                  <TableHead>Birth date</TableHead>
                  <TableHead className="hidden md:table-cell">NIK</TableHead>
                  <TableHead className="hidden md:table-cell">Occupation</TableHead>
                  <TableHead>BPJS Kesehatan</TableHead>
                  {canEdit ? <TableHead className="w-10" /> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.family.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="pl-5 font-medium">{m.name}</TableCell>
                    <TableCell>{m.relation}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {fmtDate(m.birthDate)}{" "}
                      <span className="text-muted-foreground">({age(m.birthDate)})</span>
                    </TableCell>
                    <TableCell className="hidden tabular md:table-cell">{m.nik}</TableCell>
                    <TableCell className="hidden md:table-cell">{m.occupation}</TableCell>
                    <TableCell>
                      {m.bpjsCovered ? (
                        <StatusBadge tone="success">Covered</StatusBadge>
                      ) : (
                        <StatusBadge>Not covered</StatusBadge>
                      )}
                    </TableCell>
                    {canEdit ? (
                      <TableCell>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground"
                          aria-label={`Remove ${m.name}`}
                          onClick={() => setRemoving(m)}
                        >
                          <Trash2 />
                        </Button>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <EmptyState
            icon={HeartHandshake}
            title="No family members recorded"
            description="Add a spouse or children to register them for BPJS Kesehatan."
          />
        )}
      </Panel>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Formal education" flush actions={addBtn("education", "Add education")}>
          {data.education.length ? (
            <ul className="divide-y">
              {[...data.education]
                .sort((a, b) => b.endYear - a.endYear)
                .map((r) => (
                  <li key={r.id} className="flex items-start gap-3 px-5 py-3">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-plum">
                      <GraduationCap className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{r.institution}</p>
                      <p className="text-xs text-muted-foreground">
                        {r.level}, {r.major}
                        {r.gpa !== "-" ? `, GPA ${r.gpa}` : ""}
                      </p>
                    </div>
                    <span className="whitespace-nowrap text-xs text-muted-foreground tabular">
                      {r.startYear} to {r.endYear}
                    </span>
                  </li>
                ))}
            </ul>
          ) : (
            <EmptyState icon={GraduationCap} title="No education recorded" />
          )}
        </Panel>
        <Panel title="Working experience" flush actions={addBtn("experience", "Add experience")}>
          {data.experience.length ? (
            <ul className="divide-y">
              {data.experience.map((r) => (
                <li key={r.id} className="flex items-start gap-3 px-5 py-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-plum">
                    <Briefcase className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{r.position}</p>
                    <p className="text-xs text-muted-foreground">{r.company}</p>
                  </div>
                  <span className="whitespace-nowrap text-xs text-muted-foreground tabular">
                    {r.from} to {r.to}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={Briefcase}
              title="No previous employment"
              description="This is their first job, or none was declared."
            />
          )}
        </Panel>
      </div>

      <FamilyDialog
        open={dialog === "family"}
        onOpenChange={(v) => !v && setDialog(null)}
        employeeId={id}
      />
      <EducationDialog
        open={dialog === "education"}
        onOpenChange={(v) => !v && setDialog(null)}
        employeeId={id}
      />
      <ExperienceDialog
        open={dialog === "experience"}
        onOpenChange={(v) => !v && setDialog(null)}
        employeeId={id}
      />
      <AlertDialog open={!!removing} onOpenChange={(v) => !v && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              They'll be removed from the family list. Update PTKP and BPJS coverage separately if
              needed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (!removing) return;
                try {
                  await remove.run(id, removing.id);
                  toast.success("Family member removed");
                } catch (e) {
                  toast.error(errorMessage(e));
                }
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function FamilyDialog({
  open,
  onOpenChange,
  employeeId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  employeeId: string;
}) {
  const blank = {
    name: "",
    relation: "Child" as FamilyMember["relation"],
    gender: "Female" as FamilyMember["gender"],
    birthDate: "",
    nik: "",
    occupation: "",
    bpjsCovered: true,
  };
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, pending } = useMutation(addFamilyMember);
  useEffect(() => {
    if (open) {
      setF(blank);
      setErrors({});
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async () => {
    const errs: Record<string, string> = {};
    if (!f.name.trim()) errs.name = "Name is required.";
    if (!f.birthDate) errs.birthDate = "Birth date is required.";
    if (f.nik && !/^\d{16}$/.test(f.nik)) errs.nik = "NIK must be 16 digits.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    try {
      await run(employeeId, f);
      toast.success("Family member added");
      onOpenChange(false);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add family member</DialogTitle>
          <DialogDescription>
            Spouse and up to 3 children are covered by BPJS Kesehatan at no extra cost.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" required error={errors.name} className="sm:col-span-2">
            <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field label="Relation" required>
            <SelectField
              value={f.relation}
              onChange={(v) => setF({ ...f, relation: v as FamilyMember["relation"] })}
              options={["Spouse", "Child", "Father", "Mother", "Sibling"].map((x) => ({
                value: x,
                label: x,
              }))}
            />
          </Field>
          <Field label="Gender" required>
            <SelectField
              value={f.gender}
              onChange={(v) => setF({ ...f, gender: v as FamilyMember["gender"] })}
              options={["Male", "Female"].map((x) => ({ value: x, label: x }))}
            />
          </Field>
          <Field label="Birth date" required error={errors.birthDate}>
            <Input
              type="date"
              value={f.birthDate}
              onChange={(e) => setF({ ...f, birthDate: e.target.value })}
            />
          </Field>
          <Field label="NIK" error={errors.nik}>
            <Input
              inputMode="numeric"
              value={f.nik}
              onChange={(e) => setF({ ...f, nik: e.target.value.replace(/\D/g, "").slice(0, 16) })}
            />
          </Field>
          <Field label="Occupation" className="sm:col-span-2">
            <Input
              value={f.occupation}
              onChange={(e) => setF({ ...f, occupation: e.target.value })}
            />
          </Field>
          <div className="flex items-center gap-2 sm:col-span-2">
            <Checkbox
              id="fam-bpjs"
              checked={f.bpjsCovered}
              onCheckedChange={(v) => setF({ ...f, bpjsCovered: !!v })}
            />
            <Label htmlFor="fam-bpjs" className="font-normal">
              Register under BPJS Kesehatan
            </Label>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Add family member
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EducationDialog({
  open,
  onOpenChange,
  employeeId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  employeeId: string;
}) {
  const y = new Date().getFullYear();
  const blank = { level: "S1", institution: "", major: "", startYear: y - 4, endYear: y, gpa: "" };
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, pending } = useMutation(addEducation);
  useEffect(() => {
    if (open) {
      setF(blank);
      setErrors({});
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async () => {
    const errs: Record<string, string> = {};
    if (!f.institution.trim()) errs.institution = "Institution is required.";
    if (f.endYear < f.startYear) errs.endYear = "End year can't be before start year.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    try {
      await run(employeeId, { ...f, gpa: f.gpa || "-" });
      toast.success("Education added");
      onOpenChange(false);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add education</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Level" required>
            <SelectField
              value={f.level}
              onChange={(v) => setF({ ...f, level: v })}
              options={EDU_LEVELS.map((x) => ({ value: x, label: x }))}
            />
          </Field>
          <Field label="GPA or grade">
            <Input
              value={f.gpa}
              onChange={(e) => setF({ ...f, gpa: e.target.value })}
              placeholder="3.45"
            />
          </Field>
          <Field label="Institution" required error={errors.institution} className="sm:col-span-2">
            <Input
              value={f.institution}
              onChange={(e) => setF({ ...f, institution: e.target.value })}
            />
          </Field>
          <Field label="Field of study" className="sm:col-span-2">
            <Input value={f.major} onChange={(e) => setF({ ...f, major: e.target.value })} />
          </Field>
          <Field label="Start year" required>
            <Input
              type="number"
              value={f.startYear}
              onChange={(e) => setF({ ...f, startYear: Number(e.target.value) })}
            />
          </Field>
          <Field label="End year" required error={errors.endYear}>
            <Input
              type="number"
              value={f.endYear}
              onChange={(e) => setF({ ...f, endYear: Number(e.target.value) })}
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Add education
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ExperienceDialog({
  open,
  onOpenChange,
  employeeId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  employeeId: string;
}) {
  const blank = { company: "", position: "", from: "", to: "" };
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, pending } = useMutation(addExperience);
  useEffect(() => {
    if (open) {
      setF(blank);
      setErrors({});
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async () => {
    const errs: Record<string, string> = {};
    if (!f.company.trim()) errs.company = "Company is required.";
    if (!f.position.trim()) errs.position = "Position is required.";
    if (!f.from) errs.from = "Start month is required.";
    if (!f.to) errs.to = "End month is required.";
    else if (f.from && f.to < f.from) errs.to = "End can't be before start.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    try {
      await run(employeeId, f);
      toast.success("Experience added");
      onOpenChange(false);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add working experience</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Company" required error={errors.company} className="sm:col-span-2">
            <Input value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} />
          </Field>
          <Field label="Job position" required error={errors.position} className="sm:col-span-2">
            <Input value={f.position} onChange={(e) => setF({ ...f, position: e.target.value })} />
          </Field>
          <Field label="From" required error={errors.from}>
            <Input
              type="month"
              value={f.from}
              onChange={(e) => setF({ ...f, from: e.target.value })}
            />
          </Field>
          <Field label="To" required error={errors.to}>
            <Input type="month" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Add experience
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
