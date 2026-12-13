import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Camera, UserPen } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi, useMutation } from "@/lib/use-api";
import {
  myDataChanges,
  reviewerFor,
  submitDataChange,
  type ChangeKind,
} from "@/lib/api/app-account";
import { day } from "@/mocks/dates";
import type { DataChange } from "@/mocks/employees/store";
import type { Employee, MaritalStatus } from "@/mocks/data/employees";
import {
  AttachField,
  DateField,
  Header,
  NumberStepper,
  PillButton,
  Screen,
  ScreenBody,
  SelectField,
  SuccessScreen,
  TextAreaField,
  TextField,
  appToast,
  type Attachment,
} from "@/components/mobile";
import { Note } from "@/components/mobile/account/bits";
import { maskTail, valueT } from "@/components/mobile/account/text";
import { PhotoSheet } from "@/components/mobile/account/photo-sheet";

/**
 * Ubah data, as plain as Talenta's: pick the data, type what it should be,
 * attach a proof if there is one. HR approves it in the Inbox; the change is
 * written onto the profile then.
 */
type Jenis = "bank" | "alamat" | "status" | "hp";
const JENIS: Record<Jenis, string> = {
  bank: "bank",
  alamat: "address",
  status: "maritalStatus",
  hp: "phone",
};

export const Route = createFileRoute("/app/profil/ubah-data")({
  validateSearch: (s: Record<string, unknown>): { jenis?: Jenis } => ({
    jenis: typeof s.jenis === "string" && s.jenis in JENIS ? (s.jenis as Jenis) : undefined,
  }),
  component: ChangeData,
});

type Input = "text" | "digits" | "date" | "select" | "address" | "stepper" | "bank" | "photo";

interface Item {
  /** The employee field, or "bank" / "photo" for the two composite items. */
  key: string;
  kind: ChangeKind;
  input: Input;
  /** For selects: the stored values, shown through `val.<group>.*`. */
  options?: string[];
  group?: string;
}

const BANKS = ["BCA", "Mandiri", "BRI", "BNI", "BSI", "CIMB Niaga", "Permata", "Danamon"];
const MARITAL: MaritalStatus[] = ["Single", "Married", "Divorced", "Widowed"];

/** In the order Talenta lists them. */
const ITEMS: Item[] = [
  { key: "firstName", kind: "personal", input: "text" },
  { key: "lastName", kind: "personal", input: "text" },
  { key: "nik", kind: "personal", input: "digits" },
  { key: "npwp", kind: "personal", input: "text" },
  { key: "address", kind: "address", input: "address" },
  { key: "city", kind: "address", input: "text" },
  { key: "birthPlace", kind: "personal", input: "text" },
  { key: "birthDate", kind: "personal", input: "date" },
  {
    key: "gender",
    kind: "personal",
    input: "select",
    options: ["Male", "Female"],
    group: "gender",
  },
  { key: "maritalStatus", kind: "marital", input: "select", options: MARITAL, group: "marital" },
  { key: "children", kind: "marital", input: "stepper" },
  { key: "bloodType", kind: "personal", input: "select", options: ["A", "B", "AB", "O"] },
  {
    key: "religion",
    kind: "personal",
    input: "select",
    options: ["Islam", "Christian", "Catholic", "Hindu", "Buddhist", "Konghucu"],
    group: "religion",
  },
  { key: "phone", kind: "phone", input: "digits" },
  { key: "bpjsKetenagakerjaan", kind: "personal", input: "digits" },
  { key: "bpjsKesehatan", kind: "personal", input: "digits" },
  { key: "bank", kind: "bank", input: "bank" },
  { key: "photo", kind: "personal", input: "photo" },
];

const STORE_LABEL: Record<string, string> = {
  firstName: "First name",
  lastName: "Last name",
  nik: "NIK",
  npwp: "NPWP",
  address: "Address",
  city: "City",
  birthPlace: "Place of birth",
  birthDate: "Birth date",
  gender: "Gender",
  maritalStatus: "Marital status",
  children: "Children",
  bloodType: "Blood type",
  religion: "Religion",
  phone: "Mobile phone",
  bpjsKetenagakerjaan: "BPJS Ketenagakerjaan",
  bpjsKesehatan: "BPJS Kesehatan",
};

function ptkpFor(m: MaritalStatus, kids: number) {
  return `${m === "Married" ? "K" : "TK"}/${Math.min(3, kids)}`;
}

/** The stored value of a simple field, as a string. */
function rawOf(me: Employee, key: string): string {
  const v = (me as unknown as Record<string, unknown>)[key];
  return v == null ? "" : String(v);
}

/** Where "Ubah ke" starts: what is there now, so a small fix is a small edit. */
function startOf(me: Employee, key: string): { value: string; bank: string | null } {
  const i = ITEMS.find((x) => x.key === key);
  if (!i || i.input === "photo") return { value: "", bank: null };
  if (i.input === "bank") return { value: "", bank: me.bank.name };
  if (i.input === "stepper") return { value: String(me.children), bank: null };
  return { value: rawOf(me, key), bank: null };
}

function ChangeData() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const { jenis } = Route.useSearch();
  const existing = useApi(() => myDataChanges(me.id), [me.id]);
  const send = useMutation(submitDataChange);
  const reviewer = useMemo(() => reviewerFor(me.id), [me.id]);

  const [key, setKey] = useState<string | null>(jenis ? JENIS[jenis] : null);
  const [value, setValue] = useState(() => (jenis ? startOf(me, JENIS[jenis]).value : ""));
  const [bank, setBank] = useState<string | null>(() =>
    jenis ? startOf(me, JENIS[jenis]).bank : null,
  );
  const [files, setFiles] = useState<Attachment[]>([]);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const item = ITEMS.find((i) => i.key === key) ?? null;
  const labelOf = (i: Item) =>
    i.input === "bank" || i.input === "photo"
      ? t(`change.item.${i.key}`)
      : t(`change.field.${i.key}`);
  const shown = (i: Item, raw: string) =>
    i.group ? valueT(t, i.group, raw) : i.input === "date" && raw ? f.date(raw) : raw;

  const current = !item
    ? ""
    : item.input === "bank"
      ? `${me.bank.name} ${maskTail(me.bank.accountNumber)}`
      : item.input === "stepper"
        ? t("change.kids", { n: me.children })
        : shown(item, rawOf(me, item.key));

  // A change to the same data still waiting for HR blocks another.
  const blocked =
    !!item &&
    (existing.data ?? []).some(
      (r) =>
        r.status === "pending" &&
        r.changes.some((c) =>
          item.input === "bank" ? c.field.startsWith("bank.") : c.field === item.key,
        ),
    );

  const pick = (k: string) => {
    const s = startOf(me, k);
    setKey(k);
    setValue(s.value);
    setBank(s.bank);
    setError(null);
  };

  const changes = (): DataChange[] | string => {
    if (!item) return t("change.kindRequired");
    const v = value.trim();
    if (item.input === "bank") {
      const acct = v.replace(/\D/g, "");
      if (!bank || acct.length < 8) return t("change.accountInvalid");
      const out: DataChange[] = [];
      if (bank !== me.bank.name)
        out.push({ field: "bank.name", label: "Bank", from: me.bank.name, to: bank });
      if (acct !== me.bank.accountNumber)
        out.push({
          field: "bank.accountNumber",
          label: "Account number",
          from: me.bank.accountNumber,
          to: acct,
        });
      return out.length ? out : t("change.errSame");
    }
    if (!v) return t("change.errTo");
    const from = rawOf(me, item.key);
    if (v === from) return t("change.errSame");
    if (item.key === "phone" && v.replace(/\D/g, "").length < 10) return t("change.phoneInvalid");
    if (item.key === "nik" && v.replace(/\D/g, "").length !== 16) return t("change.nikInvalid");
    if (item.input === "address" && v.length < 12) return t("change.addressInvalid");
    const out: DataChange[] = [{ field: item.key, label: STORE_LABEL[item.key]!, from, to: v }];
    // Marital status and children decide PTKP; it follows on 1 January.
    if (item.key === "maritalStatus" || item.key === "children") {
      const m = item.key === "maritalStatus" ? (v as MaritalStatus) : me.maritalStatus;
      const kids = item.key === "children" ? Number(v) : me.children;
      const p = ptkpFor(m, kids);
      if (p !== me.ptkp) out.push({ field: "ptkp", label: "PTKP status", from: me.ptkp, to: p });
    }
    return out;
  };

  const submit = async () => {
    const c = changes();
    if (typeof c === "string") {
      setError(c);
      return;
    }
    try {
      await send.run({
        employeeId: me.id,
        kind: item!.kind,
        changes: c,
        note: "",
        attachment: files[0] ?? null,
      });
      setDone(true);
    } catch (err) {
      appToast.error((err as Error).message);
    }
  };

  if (done)
    return (
      <SuccessScreen
        title={t("change.sent")}
        message={t("change.sentBody", { name: reviewer.fullName })}
        primary={{
          label: t("common.done"),
          onClick: () => navigate({ to: "/app/akun", replace: true }),
        }}
        secondary={{
          label: t("change.viewRequests"),
          onClick: () =>
            navigate({
              to: "/app/kotak-masuk",
              search: { tab: "pengajuan" } as never,
              replace: true,
            }),
        }}
      />
    );

  const photo = item?.input === "photo";
  return (
    <Screen
      header={<Header title={t("screen.profil.ubah-data")} backTo="/app/akun" />}
      footer={
        photo ? (
          <PillButton block icon={Camera} onClick={() => setPhotoOpen(true)}>
            {t("change.photoOpen")}
          </PillButton>
        ) : (
          <PillButton
            block
            icon={UserPen}
            loading={send.pending}
            disabled={blocked}
            onClick={submit}
          >
            {t("change.submit")}
          </PillButton>
        )
      }
    >
      <ScreenBody className="gap-5">
        <SelectField
          label={t("change.data")}
          placeholder={t("change.dataPh")}
          sheetTitle={t("change.dataSheet")}
          value={key}
          onChange={pick}
          hint={item && !photo ? t("change.now", { v: current || "–" }) : undefined}
          error={!item ? error : null}
          options={ITEMS.map((i) => ({ value: i.key, label: labelOf(i) }))}
        />

        {photo && <Note>{t("change.photoGo")}</Note>}
        {blocked && <Note tone="warning">{t("change.pendingField")}</Note>}

        {item && !photo && !blocked && (
          <>
            <NewValue
              item={item}
              value={value}
              bank={bank}
              error={error}
              onValue={(v) => {
                setValue(v);
                setError(null);
              }}
              onBank={(b) => {
                setBank(b);
                setError(null);
              }}
            />
            <AttachField
              label={t("change.attach")}
              hint={t("change.attachHint")}
              optional
              value={files}
              onChange={setFiles}
              max={1}
            />
          </>
        )}
      </ScreenBody>
      <PhotoSheet open={photoOpen} onOpenChange={setPhotoOpen} />
    </Screen>
  );
}

/** "Ubah ke": the input that fits the data. */
function NewValue({
  item,
  value,
  bank,
  error,
  onValue,
  onBank,
}: {
  item: Item;
  value: string;
  bank: string | null;
  error: string | null;
  onValue: (v: string) => void;
  onBank: (b: string) => void;
}) {
  const { t } = useT();
  const label = t("change.to");
  switch (item.input) {
    case "bank":
      return (
        <div className="flex flex-col gap-3">
          <SelectField
            label={label}
            value={bank}
            onChange={onBank}
            options={BANKS.map((b) => ({ value: b, label: b }))}
          />
          <TextField
            aria-label={t("change.newAccount")}
            inputMode="numeric"
            placeholder={t("change.newAccount")}
            value={value}
            onChange={(e) => onValue(e.target.value.replace(/\D/g, ""))}
            error={error}
          />
        </div>
      );
    case "select":
      return (
        <SelectField
          label={label}
          value={value || null}
          onChange={onValue}
          error={error}
          options={item.options!.map((o) => ({
            value: o,
            label: item.group ? valueT(t, item.group, o) : o,
          }))}
        />
      );
    case "date":
      return (
        <DateField
          label={label}
          value={value || null}
          onChange={onValue}
          max={day(0)}
          error={error}
        />
      );
    case "stepper":
      return (
        <div>
          <NumberStepper
            label={label}
            value={Number(value) || 0}
            onChange={(n) => onValue(String(n))}
            min={0}
            max={10}
          />
          {error && (
            <p role="alert" className="mt-2 px-1 text-app-footnote font-medium text-app-danger">
              {error}
            </p>
          )}
        </div>
      );
    case "address":
      return (
        <TextAreaField
          label={label}
          value={value}
          maxLength={160}
          placeholder={t("change.toPh")}
          onChange={(e) => onValue(e.target.value)}
          error={error}
        />
      );
    default:
      return (
        <TextField
          label={label}
          inputMode={item.input === "digits" ? "numeric" : undefined}
          placeholder={t("change.toPh")}
          value={value}
          onChange={(e) =>
            onValue(
              item.input === "digits" ? e.target.value.replace(/[^\d+]/g, "") : e.target.value,
            )
          }
          error={error}
        />
      );
  }
}
