/**
 * Company announcements for the dashboard Home. The same list feeds the
 * employee app, so a post made here shows up on employees' phones.
 */
import {
  announcements,
  type Announcement,
  type AnnouncementCategory,
} from "@/mocks/app/announcements";
import { mockRequest, must, newId } from "@/mocks/runtime";

export type { Announcement, AnnouncementCategory };

export const CATEGORY_LABEL: Record<AnnouncementCategory, string> = {
  general: "General",
  hr: "HR",
  safety: "Safety",
  holiday: "Holiday",
  payroll: "Payroll",
};

/** Pinned first, then newest. Filtered by category when given. */
export function listCompanyAnnouncements(category?: AnnouncementCategory) {
  return mockRequest(() =>
    announcements
      .filter((a) => !category || a.category === category)
      .sort(
        (a, b) => Number(b.pinned) - Number(a.pinned) || b.publishedAt.localeCompare(a.publishedAt),
      ),
  );
}

export interface AnnouncementInput {
  title: string;
  body: string;
  category: AnnouncementCategory;
  /** Site ids; empty = everyone. */
  branchIds: string[];
  pinned: boolean;
  author: string;
  /** One file shown under the message (a PDF or an image). */
  attachment?: { name: string; path: string } | null;
}

export function postAnnouncement(input: AnnouncementInput) {
  return mockRequest(() => {
    const paragraphs = input.body
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    const summary = paragraphs[0] ?? input.title;
    const a: Announcement = {
      id: newId("ann"),
      category: input.category,
      pinned: input.pinned,
      publishedAt: new Date().toISOString(),
      author: input.author,
      branchIds: input.branchIds,
      attachment: input.attachment ?? null,
      // HR writes one version; both languages show it.
      title: { id: input.title, en: input.title },
      summary: { id: summary, en: summary },
      body: { id: paragraphs, en: paragraphs },
    };
    announcements.unshift(a);
    return a;
  }, 300);
}

export function deleteAnnouncement(id: string) {
  return mockRequest(() => {
    const i = announcements.findIndex((a) => a.id === id);
    must(announcements[i], "Announcement");
    announcements.splice(i, 1);
  });
}
