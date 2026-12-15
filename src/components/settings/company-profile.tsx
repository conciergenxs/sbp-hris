import { useRef, useState } from "react";
import { SheetActions } from "@/components/app/sheet-actions";
import { toast } from "sonner";
import { ImagePlus, Loader2, MoreHorizontal, Trash2 } from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import {
  listCompanies,
  setCompanyLogo,
  updateCompany,
  type CompanyInput,
  type CompanyProfile,
} from "@/lib/api/settings";
import { fmtDate, num } from "@/lib/format";
import { useSession } from "@/lib/session";
import { LoadingBlock, Panel, DetailList } from "@/components/app/page";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SettingsHeader } from "@/components/settings/nav";
import { Field, errorMessage } from "@/components/settings/shared";

export function CompanyProfilePage() {
  const { data, loading } = useApi(listCompanies, []);
  const session = useSession();
  const [editing, setEditing] = useState<CompanyProfile | null>(null);
  const rows = (data ?? []).filter((c) => session.entityIdsInView.includes(c.id));

  return (
    <div>
      <SettingsHeader
        title="Company profile"
        description="Legal details of each PT, used on payslips, tax slips, BPJS reports and letters."
      />
      {loading && !data ? (
        <LoadingBlock />
      ) : (
        <div className="grid gap-5 xl:grid-cols-2">
          {rows.map((c) => (
            <CompanyCard key={c.id} company={c} onEdit={() => setEditing(c)} />
          ))}
        </div>
      )}
      <EditCompanySheet company={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function Logo({ company, size = 40 }: { company: CompanyProfile; size?: number }) {
  if (company.profile.logoUrl) {
    return (
      <img
        src={company.profile.logoUrl}
        alt={`${company.legalName} logo`}
        className="shrink-0 rounded-lg border bg-white object-contain p-1"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-lg text-xs font-semibold tracking-wide"
      style={{
        width: size,
        height: size,
        background: `hsl(${company.profile.logoHue} 40% 93%)`,
        color: `hsl(${company.profile.logoHue} 45% 30%)`,
      }}
    >
      {company.code}
    </div>
  );
}

function CompanyCard({ company: c, onEdit }: { company: CompanyProfile; onEdit: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const logo = useMutation(setCompanyLogo);
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(png|jpe?g|svg\+xml)$/.test(f.type))
      return toast.error("Upload a PNG, JPG or SVG image.");
    if (f.size > 2 * 1024 * 1024) return toast.error("The logo must be 2 MB or smaller.");
    try {
      await logo.run(c.id, URL.createObjectURL(f));
      toast.success("Logo updated");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Panel bodyClassName="p-0">
      <div className="flex items-center gap-3 border-b px-6 py-4">
        <Logo company={c} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[16px] font-semibold text-foreground">{c.legalName}</h2>
          <p className="truncate text-[14px] text-muted-foreground">{c.description}</p>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            void onFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <Button variant="outline" size="sm" onClick={onEdit}>
          Edit
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label={`More actions for ${c.legalName}`}
              disabled={logo.pending}
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => fileRef.current?.click()}>
              <ImagePlus /> {c.profile.logoUrl ? "Replace logo" : "Upload logo"}
            </DropdownMenuItem>
            {c.profile.logoUrl ? (
              <DropdownMenuItem
                onSelect={async () => {
                  await logo.run(c.id, null);
                  toast.success("Logo removed");
                }}
              >
                <Trash2 /> Remove logo
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="p-5">
        <DetailList
          items={[
            { label: "Employees", value: num(c.headcount) },
            {
              label: "Locations",
              value: `${c.sites} ${c.sites === 1 ? "site" : "sites"}, est. ${fmtDate(c.profile.established)}`,
            },
            { label: "NPWP", value: <span className="tabular">{c.npwp}</span> },
            { label: "NIB", value: <span className="tabular">{c.profile.nib}</span> },
            { label: "NPP BPJS Ketenagakerjaan", value: <span className="tabular">{c.npp}</span> },
            {
              label: "BPJS Kesehatan entity code",
              value: <span className="tabular">{c.profile.bpjsKesehatanCode}</span>,
            },
            { label: "JKK risk rate", value: `${c.jkkRate.toFixed(2)}%` },
            {
              label: "Payroll date",
              value: `${c.payrollDate}th of each month, earlier on weekends and holidays`,
            },
            { label: "Payroll period", value: "1st to the last day of the month" },
            { label: "KLU", value: c.profile.klu },
            { label: "Tax signatory", value: c.profile.taxPersonName },
            { label: "Address", value: c.address },
            {
              label: "Contact",
              value: (
                <span>
                  {c.profile.phone}
                  <br />
                  {c.profile.email}
                </span>
              ),
            },
          ]}
        />
      </div>
    </Panel>
  );
}

const JKK = [0.24, 0.54, 0.89, 1.27, 1.74];

function toInput(c: CompanyProfile): CompanyInput {
  const { logoUrl: _l, logoHue: _h, ...p } = c.profile;
  return {
    legalName: c.legalName,
    shortName: c.shortName,
    description: c.description,
    npwp: c.npwp,
    address: c.address,
    npp: c.npp,
    jkkRate: c.jkkRate,
    payrollDate: c.payrollDate,
    ...p,
  };
}

function EditCompanySheet({
  company,
  onClose,
}: {
  company: CompanyProfile | null;
  onClose: () => void;
}) {
  const [form, setForm] = useState<CompanyInput | null>(null);
  const [lastId, setLastId] = useState<string | null>(null);
  if (company && company.id !== lastId) {
    setLastId(company.id);
    setForm(toInput(company));
  }
  if (!company && lastId) setLastId(null);
  const save = useMutation(updateCompany);
  const set = <K extends keyof CompanyInput>(k: K, v: CompanyInput[K]) =>
    setForm((f) => (f ? { ...f, [k]: v } : f));
  const required = form
    ? !form.legalName.trim()
      ? "Enter the legal name."
      : !form.npwp.trim()
        ? "Enter the NPWP."
        : !form.address.trim()
          ? "Enter the address."
          : null
    : null;

  const submit = async () => {
    if (!company || !form) return;
    if (required) return toast.error(required);
    try {
      await save.run(company.id, form);
      toast.success("Company profile saved");
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Sheet open={!!company} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
        <SheetHeader className="border-b px-6 py-4">
          <SheetTitle>Edit company profile</SheetTitle>
          <SheetDescription>{company?.legalName}</SheetDescription>
        </SheetHeader>
        {form ? (
          <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
            <section className="grid gap-5">
              <h3 className="text-sm font-semibold">Legal Entity</h3>
              <Field
                label="Legal name"
                htmlFor="c-legal"
                error={!form.legalName.trim() ? "Required" : null}
              >
                <Input
                  id="c-legal"
                  value={form.legalName}
                  onChange={(e) => set("legalName", e.target.value)}
                />
              </Field>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Short name" htmlFor="c-short">
                  <Input
                    id="c-short"
                    value={form.shortName}
                    onChange={(e) => set("shortName", e.target.value)}
                  />
                </Field>
                <Field label="Established" htmlFor="c-est">
                  <Input
                    id="c-est"
                    type="date"
                    value={form.established}
                    onChange={(e) => set("established", e.target.value)}
                  />
                </Field>
              </div>
              <Field label="Business description" htmlFor="c-desc">
                <Input
                  id="c-desc"
                  value={form.description}
                  onChange={(e) => set("description", e.target.value)}
                />
              </Field>
              <Field
                label="Registered address"
                htmlFor="c-addr"
                error={!form.address.trim() ? "Required" : null}
              >
                <Textarea
                  id="c-addr"
                  rows={2}
                  value={form.address}
                  onChange={(e) => set("address", e.target.value)}
                />
              </Field>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Phone" htmlFor="c-phone">
                  <Input
                    id="c-phone"
                    value={form.phone}
                    onChange={(e) => set("phone", e.target.value)}
                  />
                </Field>
                <Field label="HR email" htmlFor="c-email">
                  <Input
                    id="c-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => set("email", e.target.value)}
                  />
                </Field>
              </div>
            </section>
            <section className="grid gap-5">
              <h3 className="text-sm font-semibold">Tax</h3>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="NPWP" htmlFor="c-npwp" hint="Format 00.000.000.0-000.000">
                  <Input
                    id="c-npwp"
                    className="tabular"
                    value={form.npwp}
                    onChange={(e) => set("npwp", e.target.value)}
                  />
                </Field>
                <Field label="NITKU" htmlFor="c-nitku">
                  <Input
                    id="c-nitku"
                    className="tabular"
                    value={form.nitku}
                    onChange={(e) => set("nitku", e.target.value)}
                  />
                </Field>
                <Field label="NIB" htmlFor="c-nib">
                  <Input
                    id="c-nib"
                    className="tabular"
                    value={form.nib}
                    onChange={(e) => set("nib", e.target.value)}
                  />
                </Field>
                <Field label="KLU code" htmlFor="c-klu">
                  <Input
                    id="c-klu"
                    className="tabular"
                    value={form.klu}
                    onChange={(e) => set("klu", e.target.value)}
                  />
                </Field>
                <Field
                  label="Tax signatory"
                  htmlFor="c-taxp"
                  hint="Signs 1721-A1 and e-Bupot slips"
                >
                  <Input
                    id="c-taxp"
                    value={form.taxPersonName}
                    onChange={(e) => set("taxPersonName", e.target.value)}
                  />
                </Field>
                <Field label="Signatory NPWP" htmlFor="c-taxn">
                  <Input
                    id="c-taxn"
                    className="tabular"
                    value={form.taxPersonNpwp}
                    onChange={(e) => set("taxPersonNpwp", e.target.value)}
                  />
                </Field>
              </div>
            </section>
            <section className="grid gap-5">
              <h3 className="text-sm font-semibold">BPJS and Payroll</h3>
              <div className="grid gap-5 sm:grid-cols-2">
                {/* Issued once by BPJS Ketenagakerjaan when the company registers; it doesn't change. */}
                <Field
                  label="NPP BPJS Ketenagakerjaan"
                  htmlFor="c-npp"
                  hint="Set at registration with BPJS Ketenagakerjaan"
                >
                  <Input id="c-npp" className="tabular" value={form.npp} disabled readOnly />
                </Field>
                <Field label="BPJS Kesehatan entity code" htmlFor="c-bpjsk">
                  <Input
                    id="c-bpjsk"
                    className="tabular"
                    value={form.bpjsKesehatanCode}
                    onChange={(e) => set("bpjsKesehatanCode", e.target.value)}
                  />
                </Field>
                <Field label="JKK risk rate" hint="Set by industry risk group">
                  <Select
                    value={String(form.jkkRate)}
                    onValueChange={(v) => set("jkkRate", Number(v))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {JKK.map((r) => (
                        <SelectItem key={r} value={String(r)}>
                          {r.toFixed(2)}%
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field
                  label="Payroll date"
                  hint="Day of the month salaries are credited. Applies to runs not yet created."
                >
                  <Select
                    value={String(form.payrollDate)}
                    onValueChange={(v) => set("payrollDate", Number(v))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-h-64">
                      {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                        <SelectItem key={d} value={String(d)}>
                          {d}th of each month
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Time zone">
                  <Select
                    value={form.timezone}
                    onValueChange={(v) => set("timezone", v as CompanyInput["timezone"])}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="WIB">WIB (UTC+7)</SelectItem>
                      <SelectItem value="WITA">WITA (UTC+8)</SelectItem>
                      <SelectItem value="WIT">WIT (UTC+9)</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </div>
            </section>
          </div>
        ) : null}
        <SheetActions>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={save.pending || !!required}>
            {save.pending ? <Loader2 className="animate-spin" /> : null} Save changes
          </Button>
        </SheetActions>
      </SheetContent>
    </Sheet>
  );
}
