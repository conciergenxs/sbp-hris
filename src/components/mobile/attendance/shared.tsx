/**
 * Components shared by the Kehadiran and Jadwal screens: stored photos
 * (selfies) and the request status timeline.
 */
import { useEffect, useState } from "react";
import { cn } from "@/lib/app/cn";
import { ApprovalTimeline } from "@/components/mobile/requests/timeline";
import { resolveMockFileUrl } from "@/mocks/files";
import type { Employee } from "@/mocks/data/employees";
import type { InboxStatus, InboxStep } from "@/mocks/inbox";

// ── Stored photo ─────────────────────────────────────────────────────────

/** An image from the file store (a selfie), with a soft placeholder while it loads. */
export function StoredPhoto({
  path,
  alt,
  className,
  mirrored,
}: {
  path: string | null | undefined;
  alt: string;
  className?: string;
  mirrored?: boolean;
}) {
  const [url, setUrl] = useState<{ path: string; url: string } | null>(null);
  useEffect(() => {
    if (!path) return;
    let live = true;
    void resolveMockFileUrl(path).then((u) => live && setUrl({ path, url: u }));
    return () => {
      live = false;
    };
  }, [path]);
  if (!url || url.path !== path)
    return <span aria-label={alt} className={cn("block app-skeleton", className)} />;
  return (
    <img
      src={url.url}
      alt={alt}
      draggable={false}
      className={cn("block object-cover", mirrored && "-scale-x-100", className)}
    />
  );
}

// ── Status timeline ──────────────────────────────────────────────────────

/**
 * The request status, newest first: the same tracker as Cuti, Lembur and
 * Reimburse so every request in the app reads the same way.
 */
export function StatusTimeline({
  requester,
  submittedAt,
  status,
  steps,
}: {
  requester: Employee;
  submittedAt: string;
  status: InboxStatus;
  steps: InboxStep[];
}) {
  return (
    <ApprovalTimeline
      submittedAt={submittedAt}
      submitterId={requester.id}
      steps={steps}
      status={status}
    />
  );
}
