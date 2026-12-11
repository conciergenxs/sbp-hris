import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Inbox } from "lucide-react";
import { toast } from "sonner";
import { DetailList } from "@/components/app/page";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Field, SelectField, errorMessage } from "@/components/employees/fields";
import {
  EditSheet,
  SectionCard,
  type ProfileTabContext,
  SECTION_GROUP,
} from "@/components/employees/profile-shared";
import { updatePersonal, type PersonalPatch } from "@/lib/api/employees";
import { useMutation } from "@/lib/use-api";
import { age, fmtDate, fmtRelative } from "@/lib/format";
import type { Employee } from "@/mocks/data/employees";

const RELIGIONS = ["Islam", "Christian", "Catholic", "Hindu", "Buddhist", "Konghucu"];
const MARITAL = ["Single", "Married", "Divorced", "Widowed"];
const BLOOD = ["A", "B", "AB", "O"];
const RELATIONS = ["Spouse", "Parent", "Sibling", "Child", "Relative", "Friend"];

export function PersonalTab({ profile, canEdit }: ProfileTabContext) {
  const e = profile.employee;
  const [sheet, setSheet] = useState<"personal" | "identity" | "emergency" | null>(null);
  return (
    <div className="grid gap-5">
      {profile.pendingDataChanges.length ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-info/20 bg-info-soft px-4 py-3 text-sm">
          <Inbox className="h-4 w-4 text-info" />
          <span className="flex-1">
            {e.firstName} asked to update their{" "}
            {profile.pendingDataChanges.map((d) => d.kind.toLowerCase()).join(" and ")} through ESS
            ({fmtRelative(profile.pendingDataChanges[0]!.submittedAt)}).
          </span>
          <Button size="sm" variant="outline" asChild>
            <Link to="/inbox">Review in Inbox</Link>
          </Button>
        </div>
      ) : null}
      <div className={SECTION_GROUP}>
        <SectionCard
          title="Personal data"
          onEdit={canEdit ? () => setSheet("personal") : undefined}
        >
          <DetailList
            columns={3}
            items={[
              { label: "Full name", value: e.fullName },
              { label: "Gender", value: e.gender },
              {
                label: "Place and date of birth",
                value: `${e.birthPlace ? `${e.birthPlace}, ` : ""}${fmtDate(e.birthDate)} (${age(e.birthDate)} years)`,
              },
              { label: "Religion", value: e.religion },
              {
                label: "Marital status",
                value:
                  e.maritalStatus +
                  (e.children ? `, ${e.children} ${e.children === 1 ? "child" : "children"}` : ""),
              },
              { label: "Blood type", value: e.bloodType },
              {
                label: "Email",
                value: (
                  <a href={`mailto:${e.email}`} className="text-primary hover:underline">
                    {e.email}
                  </a>
                ),
              },
              {
                label: "Mobile phone",
                value: (
                  <a href={`tel:${e.phone}`} className="hover:text-primary">
                    {e.phone}
                  </a>
                ),
              },
            ]}
          />
        </SectionCard>
        <SectionCard
          title="Identity and address"
          onEdit={canEdit ? () => setSheet("identity") : undefined}
        >
          <DetailList
            columns={3}
            items={[
              { label: "NIK (KTP)", value: <span className="tabular">{e.nik}</span> },
              { label: "NPWP", value: <span className="tabular">{e.npwp || "-"}</span> },
              { label: "PTKP status", value: e.ptkp },
              { label: "Citizenship", value: "Indonesian" },
              { label: "Residential address", value: e.address },
              { label: "City", value: e.city },
            ]}
          />
        </SectionCard>
        <SectionCard
          title="Emergency contact"
          onEdit={canEdit ? () => setSheet("emergency") : undefined}
        >
          <DetailList
            columns={3}
            items={[
              { label: "Name", value: e.emergencyContact.name || "-" },
              { label: "Relation", value: e.emergencyContact.relation },
              {
                label: "Phone",
                value: e.emergencyContact.phone ? (
                  <a href={`tel:${e.emergencyContact.phone}`} className="hover:text-primary">
                    {e.emergencyContact.phone}
                  </a>
                ) : (
                  "-"
                ),
              },
            ]}
          />
        </SectionCard>
      </div>
      <PersonalSheet
        open={sheet === "personal"}
        onOpenChange={(v) => !v && setSheet(null)}
        employee={e}
      />
      <IdentitySheet
        open={sheet === "identity"}
        onOpenChange={(v) => !v && setSheet(null)}
        employee={e}
      />
      <EmergencySheet
        open={sheet === "emergency"}
        onOpenChange={(v) => !v && setSheet(null)}
        employee={e}
      />
    </div>
  );
}

function useSave(id: string, onDone: () => void) {
  const { run, pending } = useMutation(updatePersonal);
  const save = async (patch: PersonalPatch, msg = "Personal data updated") => {
    try {
      await run(id, patch);
      toast.success(msg);
      onDone();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  return { save, pending };
}

export function PersonalSheet({
  open,
  onOpenChange,
  employee: e,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  employee: Employee;
}) {
  const [f, setF] = useState(() => pick(e));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { save, pending } = useSave(e.id, () => onOpenChange(false));
  useEffect(() => {
    if (open) {
      setF(pick(e));
      setErrors({});
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = () => {
    const errs: Record<string, string> = {};
    if (!f.firstName.trim()) errs.firstName = "First name is required.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) errs.email = "Enter a valid email address.";
    if (!/^(\+62|0)8\d{7,12}$/.test(f.phone.replace(/[\s-]/g, "")))
      errs.phone = "Enter a valid Indonesian mobile number.";
    if (!f.birthDate) errs.birthDate = "Birth date is required.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const { __id, ...patch } = f;
    void save(patch);
  };
  return (
    <EditSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Edit personal data"
      description="Gender drives maternity leave, religion drives THR timing and marital status drives PTKP."
      onSave={submit}
      saving={pending}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="First name" required error={errors.firstName}>
          <Input
            value={f.firstName}
            onChange={(ev) => setF({ ...f, firstName: ev.target.value })}
          />
        </Field>
        <Field label="Last name">
          <Input value={f.lastName} onChange={(ev) => setF({ ...f, lastName: ev.target.value })} />
        </Field>
        <Field label="Email" required error={errors.email} hint="Used to sign in to ESS.">
          <Input
            type="email"
            value={f.email}
            onChange={(ev) => setF({ ...f, email: ev.target.value })}
          />
        </Field>
        <Field label="Mobile phone" required error={errors.phone}>
          <Input value={f.phone} onChange={(ev) => setF({ ...f, phone: ev.target.value })} />
        </Field>
        <Field label="Place of birth">
          <Input
            value={f.birthPlace}
            onChange={(ev) => setF({ ...f, birthPlace: ev.target.value })}
          />
        </Field>
        <Field label="Birth date" required error={errors.birthDate}>
          <Input
            type="date"
            value={f.birthDate}
            onChange={(ev) => setF({ ...f, birthDate: ev.target.value })}
          />
        </Field>
        <Field label="Gender" required>
          <SelectField
            value={f.gender}
            onChange={(v) => setF({ ...f, gender: v as Employee["gender"] })}
            options={["Male", "Female"].map((x) => ({ value: x, label: x }))}
          />
        </Field>
        <Field label="Religion" required>
          <SelectField
            value={f.religion}
            onChange={(v) => setF({ ...f, religion: v })}
            options={RELIGIONS.map((x) => ({ value: x, label: x }))}
          />
        </Field>
        <Field label="Marital status" required>
          <SelectField
            value={f.maritalStatus}
            onChange={(v) => setF({ ...f, maritalStatus: v as Employee["maritalStatus"] })}
            options={MARITAL.map((x) => ({ value: x, label: x }))}
          />
        </Field>
        <Field label="Blood type">
          <SelectField
            value={f.bloodType}
            onChange={(v) => setF({ ...f, bloodType: v })}
            options={BLOOD.map((x) => ({ value: x, label: x }))}
          />
        </Field>
      </div>
    </EditSheet>
  );
}

function pick(e: Employee) {
  return {
    __id: e.id,
    firstName: e.firstName,
    lastName: e.lastName,
    email: e.email,
    phone: e.phone,
    birthPlace: e.birthPlace,
    birthDate: e.birthDate,
    gender: e.gender,
    religion: e.religion,
    maritalStatus: e.maritalStatus,
    bloodType: e.bloodType,
  };
}

function IdentitySheet({
  open,
  onOpenChange,
  employee: e,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  employee: Employee;
}) {
  const init = () => ({ nik: e.nik, npwp: e.npwp, address: e.address, city: e.city });
  const [f, setF] = useState(init);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { save, pending } = useSave(e.id, () => onOpenChange(false));
  useEffect(() => {
    if (open) {
      setF(init());
      setErrors({});
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = () => {
    const errs: Record<string, string> = {};
    if (!/^\d{16}$/.test(f.nik)) errs.nik = "NIK must be 16 digits.";
    if (f.npwp && !/^(\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}|\d{15,16})$/.test(f.npwp))
      errs.npwp = "Use the 15-digit format 00.000.000.0-000.000 or the 16-digit NIK.";
    if (!f.address.trim()) errs.address = "Address is required.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    void save(f, "Identity and address updated");
  };
  return (
    <EditSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Edit identity and address"
      description="PTKP follows marital status and dependants; change it through Payroll info."
      onSave={submit}
      saving={pending}
    >
      <div className="grid gap-5">
        <Field
          label="NIK (KTP)"
          required
          error={errors.nik}
          hint="16 digits; also used as NPWP for 16-digit tax IDs."
        >
          <Input
            inputMode="numeric"
            value={f.nik}
            onChange={(ev) => setF({ ...f, nik: ev.target.value.replace(/\D/g, "").slice(0, 16) })}
          />
        </Field>
        <Field
          label="NPWP"
          error={errors.npwp}
          hint="Without NPWP, PPh 21 is withheld at 20% higher."
        >
          <Input value={f.npwp} onChange={(ev) => setF({ ...f, npwp: ev.target.value })} />
        </Field>
        <Field label="Residential address" required error={errors.address}>
          <Textarea
            rows={3}
            value={f.address}
            onChange={(ev) => setF({ ...f, address: ev.target.value })}
          />
        </Field>
        <Field label="City">
          <Input value={f.city} onChange={(ev) => setF({ ...f, city: ev.target.value })} />
        </Field>
      </div>
    </EditSheet>
  );
}

function EmergencySheet({
  open,
  onOpenChange,
  employee: e,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  employee: Employee;
}) {
  const [f, setF] = useState(e.emergencyContact);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { save, pending } = useSave(e.id, () => onOpenChange(false));
  useEffect(() => {
    if (open) {
      setF(e.emergencyContact);
      setErrors({});
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = () => {
    const errs: Record<string, string> = {};
    if (!f.name.trim()) errs.name = "Name is required.";
    if (!/^(\+62|0)\d{8,13}$/.test(f.phone.replace(/[\s-]/g, "")))
      errs.phone = "Enter a valid phone number.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    void save({ emergencyContact: f }, "Emergency contact updated");
  };
  return (
    <EditSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Edit emergency contact"
      onSave={submit}
      saving={pending}
    >
      <div className="grid gap-5">
        <Field label="Name" required error={errors.name}>
          <Input value={f.name} onChange={(ev) => setF({ ...f, name: ev.target.value })} />
        </Field>
        <Field label="Relation" required>
          <SelectField
            value={f.relation}
            onChange={(v) => setF({ ...f, relation: v })}
            options={RELATIONS.map((x) => ({ value: x, label: x }))}
          />
        </Field>
        <Field label="Phone" required error={errors.phone}>
          <Input value={f.phone} onChange={(ev) => setF({ ...f, phone: ev.target.value })} />
        </Field>
      </div>
    </EditSheet>
  );
}
