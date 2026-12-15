import { mockRequest, must } from "@/mocks/runtime";
import "@/mocks/inbox-sources";
import { inboxSources, visibleInboxSources, type InboxItem } from "@/mocks/inbox";
import { synced } from "@/lib/sync";

export type { InboxItem, InboxStatus, InboxCategory, InboxStep } from "@/mocks/inbox";

export function listInbox(): Promise<InboxItem[]> {
  return mockRequest(() =>
    visibleInboxSources()
      .flatMap((s) => s.list())
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
  );
}

function sourceOf(itemId: string) {
  const [key] = itemId.split(":");
  return must(
    // Every source, so the (hidden) manpower planning page can still decide its own requests.
    inboxSources().find((s) => s.key === key),
    "Request type",
  );
}

function approveInboxItemAction(itemId: string, approverId: string, note?: string): Promise<void> {
  return mockRequest(() => {
    const src = sourceOf(itemId);
    src.approve(itemId.slice(src.key.length + 1), approverId, note);
  });
}

function rejectInboxItemAction(itemId: string, approverId: string, note: string): Promise<void> {
  return mockRequest(() => {
    const src = sourceOf(itemId);
    src.reject(itemId.slice(src.key.length + 1), approverId, note);
  });
}

function bulkApproveAction(itemIds: string[], approverId: string): Promise<number> {
  return mockRequest(() => {
    for (const id of itemIds) {
      const src = sourceOf(id);
      src.approve(id.slice(src.key.length + 1), approverId);
    }
    return itemIds.length;
  }, 300);
}

// Shared with the other open tabs (see src/lib/sync.ts).
export const approveInboxItem = synced("approveInboxItem", approveInboxItemAction);
export const rejectInboxItem = synced("rejectInboxItem", rejectInboxItemAction);
export const bulkApprove = synced("bulkApprove", bulkApproveAction);
