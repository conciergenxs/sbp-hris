import { createFileRoute } from "@tanstack/react-router";
import { IllustratedTile, type IllustratedKey } from "@/components/mobile/illustrated-icons";

export const Route = createFileRoute("/board/ikon")({ component: Board });

const KEYS: IllustratedKey[] = [
  "leave",
  "overtime",
  "correction",
  "shift",
  "reimburse",
  "cashAdvance",
  "dataChange",
  "resign",
  "clock",
  "history",
  "schedule",
  "assigned",
  "payslip",
  "loan",
  "announcements",
  "calendar",
  "colleagues",
  "org",
  "team",
  "approvals",
  "teamCalendar",
  "requests",
  "payday",
  "all",
];

function Board() {
  return (
    <div className="sbp-app min-h-screen bg-white p-10">
      <div className="grid grid-cols-8 gap-x-4 gap-y-8">
        {KEYS.map((k) => (
          <div key={k} className="flex flex-col items-center gap-2">
            <IllustratedTile name={k} size={110} />
            <span className="text-[13px] text-app-ink-2">{k}</span>
          </div>
        ))}
      </div>
      <div className="mt-12 flex items-center gap-4">
        {KEYS.map((k) => (
          <IllustratedTile key={k} name={k} size={40} />
        ))}
      </div>
    </div>
  );
}
