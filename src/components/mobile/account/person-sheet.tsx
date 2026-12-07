/** Colleague quick card (org chart, directory): who, where, and how to reach them. */
import { Mail, Network, UserRound } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { positionOf, siteOf } from "@/lib/api/app";
import { workEmailOf } from "@/lib/api/app-account";
import { departmentById } from "@/mocks/data/company";
import type { Employee } from "@/mocks/data/employees";
import { Avatar } from "@/components/mobile/avatar";
import { BottomSheet } from "@/components/mobile/bottom-sheet";
import { AppLink } from "@/components/mobile/app-link";

export function PersonSheet({
  person,
  onClose,
  onFocus,
}: {
  person: Employee | null;
  onClose: () => void;
  /** Re-centre the org chart on this person. */
  onFocus?: (id: string) => void;
}) {
  const { t } = useT();
  return (
    <BottomSheet open={!!person} onOpenChange={(o) => !o && onClose()} label={person?.fullName}>
      {person && (
        <div className="flex flex-col items-center pb-2 text-center">
          <Avatar
            employee={person}
            size={88}
            className="shadow-app-raised ring-4 ring-app-surface"
          />
          <h2 className="mt-4 text-app-title2 text-app-ink">{person.fullName}</h2>
          <p className="mt-0.5 text-app-callout text-app-ink-2">{positionOf(person)}</p>
          <p className="text-app-subhead text-app-ink-3">
            {departmentById(person.departmentId)?.name}, {siteOf(person)}
          </p>
          <div className="mt-6 grid w-full grid-cols-3 gap-2.5">
            <a
              href={`mailto:${workEmailOf(person)}`}
              className="app-press flex flex-col items-center gap-1.5 rounded-[20px] bg-app-sunken py-3.5 text-[13px] font-semibold text-app-ink"
            >
              <Mail size={20} className="text-app-plum" />
              {t("org.email")}
            </a>
            {onFocus ? (
              <button
                type="button"
                onClick={() => {
                  onFocus(person.id);
                  onClose();
                }}
                className="app-press flex flex-col items-center gap-1.5 rounded-[20px] bg-app-sunken py-3.5 text-[13px] font-semibold text-app-ink"
              >
                <Network size={20} className="text-app-plum" />
                {t("org.centre")}
              </button>
            ) : (
              <AppLink
                to={`/app/org?fokus=${person.id}`}
                className="app-press flex flex-col items-center gap-1.5 rounded-[20px] bg-app-sunken py-3.5 text-[13px] font-semibold text-app-ink"
              >
                <Network size={20} className="text-app-plum" />
                {t("org.centre")}
              </AppLink>
            )}
            <AppLink
              to={`/app/org/${person.id}`}
              className="app-press flex flex-col items-center gap-1.5 rounded-[20px] bg-app-sunken py-3.5 text-[13px] font-semibold text-app-ink"
            >
              <UserRound size={20} className="text-app-plum" />
              {t("org.profile")}
            </AppLink>
          </div>
          <p className="mt-4 w-full truncate text-app-footnote text-app-ink-3">
            {workEmailOf(person)}
          </p>
        </div>
      )}
    </BottomSheet>
  );
}
