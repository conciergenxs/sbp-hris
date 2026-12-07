import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  BookOpen,
  FileBadge,
  FileSignature,
  FileText,
  FileWarning,
  FolderOpen,
  GraduationCap,
  IdCard,
  LockKeyhole,
  Receipt,
  ScrollText,
  ShieldCheck,
  Upload,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useT, type TFn } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi, useMutation } from "@/lib/use-api";
import {
  myDocuments,
  uploadMyDocument,
  type CompanyFile,
  type EmployeeDocument,
} from "@/lib/api/app-account";
import {
  AttachField,
  BottomSheet,
  EmptyState,
  Header,
  ListGroup,
  ListRow,
  PillButton,
  Screen,
  ScreenBody,
  SegmentedPills,
  SelectField,
  SkeletonList,
  TextField,
  appToast,
  type Attachment,
  type TileTone,
} from "@/components/mobile";
import { DocViewerProvider } from "@/components/mobile/account/doc-viewer";
import { useDocViewer } from "@/components/mobile/account/doc-context";
import { LoadError } from "@/components/mobile/account/bits";
import { tOr } from "@/components/mobile/account/text";

export const Route = createFileRoute("/app/dokumen")({
  validateSearch: (s: Record<string, unknown>): { tab?: "saya" | "perusahaan" } => ({
    tab: s.tab === "perusahaan" ? "perusahaan" : undefined,
  }),
  component: () => (
    <DocViewerProvider>
      <Documents />
    </DocViewerProvider>
  ),
});

type Cat = EmployeeDocument["category"];
const CAT: Record<Cat, { icon: LucideIcon; tone: TileTone; order: number }> = {
  Contract: { icon: FileSignature, tone: "plum", order: 0 },
  "Decree (SK)": { icon: FileBadge, tone: "plum", order: 1 },
  Identity: { icon: IdCard, tone: "blue", order: 2 },
  Tax: { icon: Receipt, tone: "amber", order: 3 },
  Education: { icon: GraduationCap, tone: "violet", order: 4 },
  Certificate: { icon: ShieldCheck, tone: "green", order: 5 },
  Reprimand: { icon: FileWarning, tone: "rose", order: 6 },
  Other: { icon: FileText, tone: "slate", order: 7 },
};
const UPLOAD_CATS: Cat[] = ["Identity", "Tax", "Education", "Certificate", "Other"];

/** Localised document name; HR stores them in English. */
function docName(d: EmployeeDocument, t: TFn): string {
  const dip = d.name.match(/^Diploma \((.+)\)$/);
  if (dip) return t("doc.name.diploma", { level: dip[1]! });
  const sp = d.name.match(/^Warning letter (SP\d)$/);
  if (sp) return t(`sp.type.${sp[1]}`);
  const sk = d.name.match(/^(.+) decree \(SK\)$/);
  if (sk) return t("doc.name.decree", { type: tOr(t, `doc.transfer.${sk[1]}`, sk[1]!) });
  return tOr(t, `doc.name.${d.name}`, d.name);
}

function Documents() {
  const me = useMe();
  const { t } = useT();
  const search = Route.useSearch();
  const [tab, setTab] = useState<"saya" | "perusahaan">(search.tab ?? "saya");
  const [upload, setUpload] = useState(false);
  const q = useApi(() => myDocuments(me.id), [me.id]);
  return (
    <Screen
      onRefresh={q.reload}
      header={<Header title={t("screen.dokumen")} large backTo="/app/akun" />}
      footer={
        tab === "saya" ? (
          <PillButton block icon={Upload} onClick={() => setUpload(true)}>
            {t("doc.upload")}
          </PillButton>
        ) : undefined
      }
    >
      <ScreenBody className="pt-0">
        <SegmentedPills
          value={tab}
          onChange={setTab}
          options={[
            { value: "saya", label: t("doc.tab.mine") },
            { value: "perusahaan", label: t("doc.tab.company") },
          ]}
        />
        {q.error ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <SkeletonList rows={5} />
        ) : tab === "saya" ? (
          <Mine docs={q.data.mine} hasPayslips={q.data.payslips.length > 0} />
        ) : (
          <Company files={q.data.company} />
        )}
      </ScreenBody>
      <UploadSheet open={upload} onClose={() => setUpload(false)} />
    </Screen>
  );
}

function Mine({ docs, hasPayslips }: { docs: EmployeeDocument[]; hasPayslips: boolean }) {
  const { t } = useT();
  const f = useFmt();
  const open = useDocViewer();
  const groups = useMemo(() => {
    const m = new Map<string, EmployeeDocument[]>();
    for (const d of [...docs].sort((a, b) => CAT[a.category].order - CAT[b.category].order)) {
      const g = d.category === "Decree (SK)" ? "Contract" : d.category;
      m.set(g, [...(m.get(g) ?? []), d]);
    }
    return [...m];
  }, [docs]);
  if (!docs.length && !hasPayslips)
    return (
      <EmptyState
        icon={FolderOpen}
        tone="blue"
        title={t("doc.emptyTitle")}
        body={t("doc.emptyBody")}
      />
    );
  return (
    <>
      {hasPayslips && (
        <ListGroup>
          <ListRow
            icon={Wallet}
            tone="magenta"
            title={t("screen.slip-gaji")}
            subtitle={t("doc.payslipsHint")}
            to="/app/slip-gaji"
            trailing={<LockKeyhole size={16} className="shrink-0 text-app-ink-3" />}
          />
        </ListGroup>
      )}
      {groups.map(([cat, list]) => (
        <ListGroup key={cat} title={t(`doc.cat.${cat}`)}>
          {list.map((d) => {
            const meta = CAT[d.category];
            const name = docName(d, t);
            return (
              <ListRow
                key={d.id}
                icon={meta.icon}
                tone={meta.tone}
                title={name}
                subtitle={`${d.size}, ${f.date(d.uploadedAt)}`}
                onClick={() =>
                  open({ path: d.path, title: name, meta: d.fileName, fileName: d.fileName })
                }
              />
            );
          })}
        </ListGroup>
      ))}
    </>
  );
}

const KIND_ICON: Record<CompanyFile["kind"], LucideIcon> = {
  regulation: ScrollText,
  sop: FileText,
  handbook: BookOpen,
  form: FileText,
};

function Company({ files }: { files: CompanyFile[] }) {
  const { t, lang } = useT();
  const f = useFmt();
  const open = useDocViewer();
  const kinds = (["regulation", "sop", "handbook"] as const).filter((k) =>
    files.some((x) => x.kind === k),
  );
  return (
    <>
      {kinds.map((k) => (
        <ListGroup key={k} title={t(`doc.kind.${k}`)}>
          {files
            .filter((x) => x.kind === k)
            .map((x) => (
              <ListRow
                key={x.id}
                icon={KIND_ICON[k]}
                tone={k === "regulation" ? "plum" : k === "sop" ? "teal" : "amber"}
                title={x.title[lang]}
                subtitle={x.summary[lang]}
                meta={
                  <span className="font-medium text-app-ink-3">
                    {t("doc.updated", { version: x.version, date: f.date(x.updatedAt) })}
                  </span>
                }
                onClick={() =>
                  open({
                    path: x.path,
                    title: x.title[lang],
                    meta: t("doc.pages", { n: x.pages, size: x.size }),
                    fileName: `${x.id}.pdf`,
                  })
                }
              />
            ))}
        </ListGroup>
      ))}
    </>
  );
}

function UploadSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const me = useMe();
  const { t } = useT();
  const m = useMutation(uploadMyDocument);
  const [name, setName] = useState("");
  const [cat, setCat] = useState<Cat | null>(null);
  const [files, setFiles] = useState<Attachment[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const submit = async () => {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = t("doc.nameRequired");
    if (!cat) e.cat = t("doc.catRequired");
    if (!files.length) e.files = t("doc.fileRequired");
    setErrors(e);
    if (Object.keys(e).length) return;
    try {
      await m.run(me.id, { name, category: cat!, file: files[0]! });
      appToast.success(t("doc.uploaded"));
      onClose();
      setName("");
      setCat(null);
      setFiles([]);
    } catch (err) {
      appToast.error((err as Error).message);
    }
  };
  return (
    <BottomSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={t("doc.upload")}
      footer={
        <PillButton block loading={m.pending} onClick={submit}>
          {t("doc.uploadSubmit")}
        </PillButton>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <TextField
          label={t("doc.name")}
          placeholder={t("doc.namePlaceholder")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
        />
        <SelectField
          label={t("doc.category")}
          value={cat}
          onChange={setCat}
          error={errors.cat}
          options={UPLOAD_CATS.map((c) => ({
            value: c,
            label: t(`doc.cat.${c}`),
            icon: CAT[c].icon,
            tone: CAT[c].tone,
          }))}
        />
        <AttachField
          label={t("doc.file")}
          value={files}
          onChange={setFiles}
          max={1}
          error={errors.files}
        />
      </div>
    </BottomSheet>
  );
}
