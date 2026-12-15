import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Inbox } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Field, SelectField, errorMessage } from "@/components/employees/fields";
import { EditSheet, type ProfileTabContext } from "@/components/employees/profile-shared";
import {
  Fields,
  ProfileCard,
  ProfileSection,
  ProfileTable,
  SectionAction,
} from "@/components/employees/profile-layout";
import {
  secondContactOf,
  updatePersonal,
  type EmergencyContactInfo,
  type PersonalPatch,
} from "@/lib/api/employees";
import { useMutation } from "@/lib/use-api";
import { age, fmtDate, fmtPhone, fmtRelative } from "@/lib/format";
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
      <ProfileCard>
        <ProfileSection
          title="Personal data"
          action={canEdit ? <SectionAction onClick={() => setSheet("personal")} /> : null}
        >
          <Fields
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
            ]}
          />
        </ProfileSection>
        <ProfileSection
          title="Identity and contact"
          action={canEdit ? <SectionAction onClick={() => setSheet("identity")} /> : null}
        >
          <Fields
            items={[
              { label: "NIK (KTP)", value: <span className="tabular">{e.nik}</span> },
              {
                label: "Work email",
                value: (
                  <a href={`mailto:${e.email}`} className="text-primary hover:underline">
                    {e.email}
                  </a>
                ),
              },
              ...(e.personalEmail
                ? [
                    {
                      label: "Personal email",
                      value: (
                        <a
                          href={`mailto:${e.personalEmail}`}
                          className="text-primary hover:underline"
                        >
                          {e.personalEmail}
                        </a>
                      ),
                    },
                  ]
                : []),
              {
                label: "Mobile phone",
                value: (
                  <a href={`tel:${e.phone}`} className="tabular hover:text-primary">
                    {fmtPhone(e.phone)}
                  </a>
                ),
              },
              { label: "Residential address", value: e.address, span: 2 },
              { label: "City", value: e.city },
            ]}
          />
        </ProfileSection>
        <ProfileSection
          title="Emergency contacts"
          action={canEdit ? <SectionAction onClick={() => setSheet("emergency")} /> : null}
        >
          <ProfileTable
            rows={[
              { key: "Main", c: e.emergencyContact },
              ...(secondContactOf(e) ? [{ key: "Second", c: secondContactOf(e)! }] : []),
            ]}
            rowKey={(r) => r.key}
            empty="No emergency contact recorded."
            columns={[
              { header: "Name", cell: (r) => <span className="font-medium">{r.c.name}</span> },
              { header: "Relation", cell: (r) => r.c.relation },
              {
                header: "Phone",
                cell: (r) => (
                  <a href={`tel:${r.c.phone}`} className="tabular hover:text-primary">
                    {fmtPhone(r.c.phone)}
                  </a>
                ),
              },
              {
                header: "",
                className: "w-24 text-right text-[13px] text-muted-foreground",
                cell: (r) => (r.key === "Main" ? "Main contact" : ""),
              },
            ]}
          />
        </ProfileSection>
      </ProfileCard>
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
  const init = () => ({
    nik: e.nik,
    email: e.email,
    phone: e.phone,
    address: e.address,
    city: e.city,
  });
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
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) errs.email = "Enter a valid email address.";
    if (!/^(\+62|0)8\d{7,12}$/.test(f.phone.replace(/[\s-]/g, "")))
      errs.phone = "Enter a valid Indonesian mobile number.";
    if (!f.address.trim()) errs.address = "Address is required.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    void save(f, "Identity and contact updated");
  };
  return (
    <EditSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Edit identity and contact"
      onSave={submit}
      saving={pending}
    >
      <div className="grid gap-5">
        <Field label="NIK (KTP)" required error={errors.nik} hint="16 digits.">
          <Input
            inputMode="numeric"
            value={f.nik}
            onChange={(ev) => setF({ ...f, nik: ev.target.value.replace(/\D/g, "").slice(0, 16) })}
          />
        </Field>
        <Field label="Work email" required error={errors.email} hint="Used to sign in to ESS.">
          <Input
            type="email"
            value={f.email}
            onChange={(ev) => setF({ ...f, email: ev.target.value })}
          />
        </Field>
        <Field label="Mobile phone" required error={errors.phone}>
          <Input value={f.phone} onChange={(ev) => setF({ ...f, phone: ev.target.value })} />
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

const EMPTY_CONTACT: EmergencyContactInfo = { name: "", relation: "Parent", phone: "" };
const validPhone = (p: string) => /^(\+62|0)\d{8,13}$/.test(p.replace(/[\s-]/g, ""));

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
  const [s2, setS2] = useState<EmergencyContactInfo>(secondContactOf(e) ?? EMPTY_CONTACT);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { save, pending } = useSave(e.id, () => onOpenChange(false));
  useEffect(() => {
    if (open) {
      setF(e.emergencyContact);
      setS2(secondContactOf(e) ?? EMPTY_CONTACT);
      setErrors({});
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = () => {
    const errs: Record<string, string> = {};
    if (!f.name.trim()) errs.name = "Name is required.";
    if (!validPhone(f.phone)) errs.phone = "Enter a valid phone number.";
    // The second contact is optional, but a name needs a working number.
    if (s2.name.trim() && !validPhone(s2.phone)) errs.phone2 = "Enter a valid phone number.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    void save(
      { emergencyContact: f, secondContact: s2.name.trim() ? s2 : null },
      "Emergency contacts updated",
    );
  };
  return (
    <EditSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Edit emergency contacts"
      onSave={submit}
      saving={pending}
    >
      <div className="grid gap-6">
        <ContactFields
          title="Main contact"
          c={f}
          onChange={setF}
          errors={{ name: errors.name, phone: errors.phone }}
          required
        />
        <ContactFields
          title="Second contact"
          c={s2}
          onChange={setS2}
          errors={{ phone: errors.phone2 }}
        />
      </div>
    </EditSheet>
  );
}

function ContactFields({
  title,
  c,
  onChange,
  errors,
  required,
}: {
  title: string;
  c: EmergencyContactInfo;
  onChange: (c: EmergencyContactInfo) => void;
  errors: { name?: string; phone?: string };
  required?: boolean;
}) {
  return (
    <div className="grid gap-4">
      <div className="text-sm font-semibold">{title}</div>
      <Field label="Name" required={required} error={errors.name}>
        <Input value={c.name} onChange={(ev) => onChange({ ...c, name: ev.target.value })} />
      </Field>
      <Field label="Relation" required={required}>
        <SelectField
          value={c.relation}
          onChange={(v) => onChange({ ...c, relation: v })}
          options={RELATIONS.map((x) => ({ value: x, label: x }))}
        />
      </Field>
      <Field label="Phone" required={required} error={errors.phone}>
        <Input value={c.phone} onChange={(ev) => onChange({ ...c, phone: ev.target.value })} />
      </Field>
    </div>
  );
}
