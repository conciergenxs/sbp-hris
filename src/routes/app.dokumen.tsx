import { createFileRoute } from "@tanstack/react-router";
import { FileHeart, FolderOpen, Glasses } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { leaveOverview, reimburseOverview } from "@/lib/api/app-requests";
import { registerMockFile } from "@/mocks/files";
import {
  EmptyState,
  Header,
  ListGroup,
  ListRow,
  Screen,
  ScreenBody,
  SkeletonList,
} from "@/components/mobile";
import { useDocViewer } from "@/components/mobile/doc-context";
import { LoadError } from "@/components/mobile/account/bits";

/**
 * Dokumen saya: the files the employee has handed in, newest first, in one
 * list. Doctor's notes come from sick leave and eyeglass receipts from
 * optical claims. A row opens the file itself, not the request it came with.
 */
export const Route = createFileRoute("/app/dokumen")({
  component: Documents,
});

interface FileRow {
  id: string;
  kind: "sick" | "optical";
  date: string;
  title: string;
  subtitle: string;
  path: string;
  fileName: string;
}

/** "PDF", "JPG": the file's type, in place of its file name. */
const fileType = (name: string) => (name.split(".").pop() ?? "").toUpperCase();

function Documents() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const open = useDocViewer();
  const leave = useApi(() => leaveOverview(me.id), [me.id]);
  const claims = useApi(() => reimburseOverview(me.id), [me.id]);
  const error = (leave.error && !leave.data) || (claims.error && !claims.data);

  const sick: FileRow[] = (leave.data?.requests ?? [])
    .filter(
      (r) =>
        r.policyId === "lp-sick" &&
        r.attachmentName &&
        r.status !== "rejected" &&
        r.status !== "cancelled",
    )
    .map((r) => {
      const when =
        r.startDate === r.endDate
          ? f.date(r.startDate)
          : `${f.range(r.startDate, r.endDate)} ${r.endDate.slice(0, 4)}`;
      const path = `/docs/sick-note/${r.id}`;
      // The note as a viewable file; the demo keeps only its name.
      registerMockFile(path, () => ({
        kind: "pdf",
        title: "Surat Keterangan Sakit",
        subtitle: r.attachmentName!,
        sections: [
          {
            lines: [
              `Nama: ${me.fullName}`,
              `Perlu istirahat ${r.days} hari: ${when}`,
              `Keterangan: ${r.reason}`,
            ],
          },
        ],
      }));
      return {
        id: r.id,
        kind: "sick" as const,
        date: r.startDate,
        title: t("doc.file.sick"),
        subtitle: `${when} · ${fileType(r.attachmentName!)}`,
        path,
        fileName: r.attachmentName!,
      };
    });

  const optical: FileRow[] = (claims.data?.requests ?? [])
    .filter(
      (r) =>
        r.policyId === "rp-optical" &&
        r.receipts[0] &&
        r.status !== "Rejected" &&
        r.status !== "Cancelled",
    )
    .map((r) => ({
      id: r.id,
      kind: "optical" as const,
      date: r.expenseDate,
      title: t("doc.file.optical"),
      subtitle: `${f.date(r.expenseDate)} · ${r.receipts[0]!.merchant}`,
      path: r.receipts[0]!.path,
      fileName: `kuitansi-kacamata-${r.expenseDate}.pdf`,
    }));

  const files = [...sick, ...optical].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <Screen
      onRefresh={async () => {
        await Promise.all([leave.reload(), claims.reload()]);
      }}
      header={<Header title={t("screen.dokumen")} large backTo="/app/akun" />}
    >
      <ScreenBody>
        {error ? (
          <LoadError
            onRetry={() => {
              leave.reload();
              claims.reload();
            }}
          />
        ) : !leave.data || !claims.data ? (
          <SkeletonList rows={5} />
        ) : files.length ? (
          <ListGroup>
            {files.map((d) => (
              <ListRow
                key={d.id}
                icon={d.kind === "sick" ? FileHeart : Glasses}
                tone={d.kind === "sick" ? "rose" : "blue"}
                title={d.title}
                subtitle={d.subtitle}
                onClick={() =>
                  open({ path: d.path, title: d.title, meta: d.subtitle, fileName: d.fileName })
                }
              />
            ))}
          </ListGroup>
        ) : (
          <EmptyState icon={FolderOpen} tone="orange" title={t("doc.file.empty")} />
        )}
      </ScreenBody>
    </Screen>
  );
}
