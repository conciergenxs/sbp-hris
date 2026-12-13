/**
 * Full-colour, layered icons for every feature entry in the app (Beranda's
 * quick tools, Semua menu, the Ajukan sheet, request lists): 2–3 tones, a
 * soft gradient and a small accent each, drawn on a 48×48 grid.
 * `IllustratedTile` puts one on its tinted circle.
 */
import { useId, type ReactNode } from "react";
import { cn } from "@/lib/app/cn";

export type IllustratedKey =
  | "leave"
  | "overtime"
  | "reimburse"
  | "payslip"
  | "cashAdvance"
  | "schedule"
  | "correction"
  | "all"
  | "requests"
  | "payday"
  | "team"
  | "shift"
  | "dataChange"
  | "resign"
  | "loan"
  | "clock"
  | "history"
  | "assigned"
  | "announcements"
  | "calendar"
  | "colleagues"
  | "org"
  | "approvals"
  | "teamCalendar"
  | "sick"
  | "menstrual"
  | "marriage"
  | "medical"
  | "optical"
  | "dental"
  | "transport"
  | "phone"
  | "trip"
  | "maternity"
  | "miscarriage"
  | "paternity"
  | "ceremony"
  | "bereavement"
  | "hajj"
  | "unpaid"
  | "tax"
  | "task"
  | "profile"
  | "job"
  | "family"
  | "education"
  | "emergency"
  | "bank"
  | "documents"
  | "warning"
  | "settings"
  | "help"
  | "search"
  | "shield"
  | "celebrate"
  | "cancel"
  | "signOut"
  | "language"
  | "lock"
  | "faceId"
  | "location"
  | "mail"
  | "camera"
  | "photo"
  | "trash"
  | "rocket"
  | "meal"
  | "package"
  | "store";

/** Circle tint per icon: a light top fading to a slightly deeper bottom. */
const ILLUSTRATED_TINT: Record<IllustratedKey, [string, string]> = {
  leave: ["#eef4ff", "#dbe7fd"],
  overtime: ["#f3f0ff", "#e4ddfd"],
  reimburse: ["#ebf8f1", "#d5f0e3"],
  payslip: ["#fff0f7", "#fcdcec"],
  cashAdvance: ["#fff7e3", "#fdebc0"],
  schedule: ["#e9f8f7", "#d2efed"],
  correction: ["#fff2ea", "#fde0cf"],
  all: ["#f6f3f6", "#ebe5ea"],
  requests: ["#fff7e3", "#fdebc0"],
  payday: ["#fff0f7", "#fcdcec"],
  team: ["#eaf7f1", "#d3efe2"],
  shift: ["#e9f8f7", "#d2efed"],
  dataChange: ["#f6f3f6", "#ebe5ea"],
  resign: ["#fff0f3", "#fddbe3"],
  loan: ["#f3f1f7", "#e5e0ee"],
  clock: ["#fff0f7", "#fcdcec"],
  history: ["#f8eff7", "#efdcec"],
  assigned: ["#f3f0ff", "#e4ddfd"],
  announcements: ["#fff0f7", "#fcdcec"],
  calendar: ["#ebf8f1", "#d5f0e3"],
  colleagues: ["#eef4ff", "#dbe7fd"],
  org: ["#f8eff7", "#efdcec"],
  approvals: ["#fff0f7", "#fcdcec"],
  teamCalendar: ["#f8eff7", "#efdcec"],
  sick: ["#eef4ff", "#dbe7fd"],
  menstrual: ["#fff0f3", "#fddbe3"],
  marriage: ["#fff7e3", "#fdebc0"],
  medical: ["#fff0f3", "#fddbe3"],
  optical: ["#eef4ff", "#dbe7fd"],
  dental: ["#e9f8f7", "#d2efed"],
  transport: ["#fff7e3", "#fdebc0"],
  phone: ["#f3f0ff", "#e4ddfd"],
  trip: ["#eef4ff", "#dbe7fd"],
  maternity: ["#fff0f3", "#fddbe3"],
  miscarriage: ["#f3f0ff", "#e4ddfd"],
  paternity: ["#eef4ff", "#dbe7fd"],
  ceremony: ["#e9f8f7", "#d2efed"],
  bereavement: ["#f6f3f6", "#ebe5ea"],
  hajj: ["#ebf8f1", "#d5f0e3"],
  unpaid: ["#f3f1f7", "#e5e0ee"],
  tax: ["#fff7e3", "#fdebc0"],
  task: ["#eef1ff", "#dde3fd"],
  profile: ["#f8eff7", "#efdcec"],
  job: ["#eef4ff", "#dbe7fd"],
  family: ["#eaf7f1", "#d3efe2"],
  education: ["#f3f0ff", "#e4ddfd"],
  emergency: ["#fff2ea", "#fde0cf"],
  bank: ["#f3f1f7", "#e5e0ee"],
  documents: ["#fff7e3", "#fdebc0"],
  warning: ["#fff0f3", "#fddbe3"],
  settings: ["#f6f3f6", "#ebe5ea"],
  help: ["#ebf8f1", "#d5f0e3"],
  search: ["#eef4ff", "#dbe7fd"],
  shield: ["#ebf8f1", "#d5f0e3"],
  celebrate: ["#fff7e3", "#fdebc0"],
  cancel: ["#fff0f3", "#fddbe3"],
  signOut: ["#fff0f3", "#fddbe3"],
  language: ["#e9f8f7", "#d2efed"],
  lock: ["#f3f1f7", "#e5e0ee"],
  faceId: ["#f3f0ff", "#e4ddfd"],
  location: ["#fff0f3", "#fddbe3"],
  mail: ["#eef4ff", "#dbe7fd"],
  camera: ["#f6f3f6", "#ebe5ea"],
  photo: ["#ebf8f1", "#d5f0e3"],
  trash: ["#fff0f3", "#fddbe3"],
  rocket: ["#fff2ea", "#fde0cf"],
  meal: ["#fff2ea", "#fde0cf"],
  package: ["#fff7e3", "#fdebc0"],
  store: ["#e9f8f7", "#d2efed"],
};

function useIds(n: number) {
  const base = useId().replace(/[^a-zA-Z0-9]/g, "");
  return Array.from({ length: n }, (_, i) => `${base}-${i}`);
}

function Svg({ size, children }: { size: number; children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden>
      {children}
    </svg>
  );
}

function LeaveIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5b9bff" />
          <stop offset="1" stopColor="#2a5db0" />
        </linearGradient>
      </defs>
      <circle cx="38" cy="10.5" r="5.5" fill="#ffc53d" />
      <circle cx="36.6" cy="9.2" r="1.8" fill="#ffe08a" />
      <ellipse cx="24" cy="41" rx="16" ry="4.2" fill="#f6d68a" />
      <ellipse cx="20" cy="40" rx="7" ry="1.6" fill="#fbe7b4" />
      <g transform="rotate(-14 24 26)">
        <rect x="22.8" y="22" width="2.4" height="19" rx="1.2" fill="#6b5a7a" />
        <path
          d="M7 24A17 15 0 0 1 41 24Q37 21.5 33.5 24Q29 21.5 24 24Q19 21.5 14.5 24Q11 21.5 7 24Z"
          fill={`url(#${g})`}
        />
        <path d="M24 9C18 11 14.5 17 14.5 24Q19 21.5 24 24Z" fill="#eaf1ff" />
        <path d="M24 9C33 9.5 40 16 41 24Q37 21.5 33.5 24C33.5 17 30 11 24 9Z" fill="#eaf1ff" />
        <circle cx="24" cy="8.6" r="1.4" fill="#6b5a7a" />
      </g>
    </Svg>
  );
}

function OvertimeIcon({ size }: { size: number }) {
  const [g, m] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#9b86f5" />
          <stop offset="1" stopColor="#5a3ec2" />
        </linearGradient>
        <mask id={m}>
          <rect width="48" height="48" fill="white" />
          <circle cx="41" cy="7.6" r="5.2" fill="black" />
        </mask>
      </defs>
      <rect x="20.5" y="6" width="7" height="4.5" rx="1.6" fill="#5a3ec2" />
      <circle cx="24" cy="27" r="15" fill={`url(#${g})`} />
      <circle cx="24" cy="27" r="11.5" fill="#fff" />
      {[
        [24, 17.8],
        [33.2, 27],
        [24, 36.2],
        [14.8, 27],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.1" fill="#c9bff5" />
      ))}
      <path d="M24 27V19.5" stroke="#3b2a7a" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M24 27L29.5 30" stroke="#f0a820" strokeWidth="2.3" strokeLinecap="round" />
      <circle cx="24" cy="27" r="2" fill="#3b2a7a" />
      <circle cx="37.5" cy="10.5" r="6" fill="#ffc53d" mask={`url(#${m})`} />
    </Svg>
  );
}

function ReimburseIcon({ size }: { size: number }) {
  const [g, c] = useIds(2);
  const paper =
    "M12 6H30A3 3 0 0 1 33 9V40L30 38L27 40L24 38L21 40L18 38L15 40L12 38L9 40V9A3 3 0 0 1 12 6Z";
  return (
    <Svg size={size}>
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#45c693" />
          <stop offset="1" stopColor="#12805c" />
        </linearGradient>
        <linearGradient id={c} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd96b" />
          <stop offset="1" stopColor="#f0a020" />
        </linearGradient>
      </defs>
      <path d={paper} fill="#12805c" opacity="0.16" transform="translate(1.2 1.6)" />
      <path d={paper} fill="#fff" />
      <path d="M12 6H30A3 3 0 0 1 33 9V13H9V9A3 3 0 0 1 12 6Z" fill={`url(#${g})`} />
      <rect x="13" y="18" width="14" height="2.4" rx="1.2" fill="#bfe8d5" />
      <rect x="13" y="23" width="9" height="2.4" rx="1.2" fill="#bfe8d5" />
      <rect x="13" y="28" width="11" height="2.4" rx="1.2" fill="#bfe8d5" />
      <circle cx="34.5" cy="34" r="9" fill={`url(#${c})`} />
      <circle cx="34.5" cy="34" r="6.8" stroke="#fff3c4" strokeWidth="1.1" />
      <text
        x="34.5"
        y="36.7"
        textAnchor="middle"
        fontSize="7.4"
        fontWeight="800"
        fill="#8a5200"
        fontFamily="inherit"
      >
        Rp
      </text>
    </Svg>
  );
}

function PayslipIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff63b9" />
          <stop offset="1" stopColor="#c4007a" />
        </linearGradient>
      </defs>
      <rect x="7" y="17" width="34" height="23" rx="4" fill="#9d005f" />
      <rect x="12" y="6.5" width="24" height="23" rx="2.5" fill="#fff" />
      <path
        d="M14.5 6.5H33.5A2.5 2.5 0 0 1 36 9V11.5H12V9A2.5 2.5 0 0 1 14.5 6.5Z"
        fill="#ffd1e8"
      />
      <text
        x="24"
        y="21.5"
        textAnchor="middle"
        fontSize="8.5"
        fontWeight="800"
        fill="#c4007a"
        fontFamily="inherit"
      >
        Rp
      </text>
      <path d="M7 21L24 31L41 21V36A4 4 0 0 1 37 40H11A4 4 0 0 1 7 36Z" fill={`url(#${g})`} />
      <path
        d="M7.5 21.3L24 31L40.5 21.3"
        stroke="#ff9ad2"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function CashAdvanceIcon({ size }: { size: number }) {
  const [c] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <linearGradient id={c} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe08a" />
          <stop offset="1" stopColor="#f0a020" />
        </linearGradient>
      </defs>
      {[40, 34.5, 29].map((y) => (
        <g key={y}>
          <ellipse cx="16" cy={y} rx="9" ry="3.2" fill="#d98a10" />
          <rect x="7" y={y - 3.6} width="18" height="3.6" fill="#e39a1c" />
          <ellipse cx="16" cy={y - 3.6} rx="9" ry="3.2" fill="#ffc94d" />
        </g>
      ))}
      <circle cx="32" cy="28" r="11" fill={`url(#${c})`} />
      <circle cx="32" cy="28" r="8.3" stroke="#fff3c4" strokeWidth="1.2" />
      <text
        x="32"
        y="31"
        textAnchor="middle"
        fontSize="8.5"
        fontWeight="800"
        fill="#8a5200"
        fontFamily="inherit"
      >
        Rp
      </text>
      <path
        d="M40 7L41.3 10.2L44.5 11.5L41.3 12.8L40 16L38.7 12.8L35.5 11.5L38.7 10.2Z"
        fill="#ff9f1c"
      />
    </Svg>
  );
}

function ScheduleIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3fc0ba" />
          <stop offset="1" stopColor="#0c7472" />
        </linearGradient>
      </defs>
      <rect x="8.2" y="11.6" width="34" height="31" rx="6" fill="#0c7472" opacity="0.16" />
      <rect x="7" y="10" width="34" height="31" rx="6" fill="#fff" />
      <path d="M13 10H35A6 6 0 0 1 41 16V19H7V16A6 6 0 0 1 13 10Z" fill={`url(#${g})`} />
      <rect x="14.5" y="6.5" width="3.2" height="7.5" rx="1.6" fill="#0a5c5a" />
      <rect x="30.3" y="6.5" width="3.2" height="7.5" rx="1.6" fill="#0a5c5a" />
      {[0, 1, 2].map((r) =>
        [0, 1, 2, 3].map((c) => (
          <rect
            key={`${r}-${c}`}
            x={11 + c * 7}
            y={23 + r * 6}
            width="5"
            height="4"
            rx="1.3"
            fill={r === 1 && c === 2 ? "#f0782f" : "#cdeceb"}
          />
        )),
      )}
    </Svg>
  );
}

function CorrectionIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff9a5c" />
          <stop offset="1" stopColor="#d0570f" />
        </linearGradient>
      </defs>
      <rect x="10.2" y="9.6" width="24" height="32" rx="4" fill="#bd4e0b" opacity="0.15" />
      <rect x="9" y="8" width="24" height="32" rx="4" fill="#fff" />
      <rect x="15" y="5.5" width="12" height="6" rx="2.5" fill={`url(#${g})`} />
      <rect x="13" y="17" width="16" height="2.4" rx="1.2" fill="#ffd9c2" />
      <rect x="13" y="22" width="11" height="2.4" rx="1.2" fill="#ffd9c2" />
      <rect x="13" y="27" width="13" height="2.4" rx="1.2" fill="#ffd9c2" />
      <g transform="rotate(38 34 30)">
        <rect x="30.5" y="14" width="7" height="3.8" rx="1.4" fill="#ff8fb0" />
        <rect x="30.5" y="17.5" width="7" height="18.5" fill="#f0782f" />
        <rect x="30.5" y="17.5" width="2.4" height="18.5" fill="#ffa36b" />
        <path d="M30.5 36L34 42L37.5 36Z" fill="#ffe2c7" />
        <path d="M33 40.3L34 42L35 40.3Z" fill="#3b2a2a" />
      </g>
    </Svg>
  );
}

function AllIcon({ size }: { size: number }) {
  return (
    <Svg size={size}>
      <rect x="8" y="8" width="14" height="14" rx="4.5" fill="#5b8def" />
      <rect x="26" y="8" width="14" height="14" rx="4.5" fill="#ec4aa6" />
      <rect x="8" y="26" width="14" height="14" rx="4.5" fill="#3dbb8a" />
      <circle cx="33" cy="33" r="7.4" fill="#f7b733" />
      <rect x="10" y="10" width="6" height="2.4" rx="1.2" fill="#fff" opacity="0.45" />
      <rect x="28" y="10" width="6" height="2.4" rx="1.2" fill="#fff" opacity="0.45" />
      <rect x="10" y="28" width="6" height="2.4" rx="1.2" fill="#fff" opacity="0.45" />
    </Svg>
  );
}

function RequestsIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c98a1a" />
          <stop offset="1" stopColor="#8a5200" />
        </linearGradient>
      </defs>
      <path
        d="M14 9H34V12C34 18 27 21 27 24C27 27 34 30 34 36V39H14V36C14 30 21 27 21 24C21 21 14 18 14 12Z"
        fill="#9a6200"
        opacity="0.16"
        transform="translate(1 1.4)"
      />
      <path
        d="M14 9H34V12C34 18 27 21 27 24C27 27 34 30 34 36V39H14V36C14 30 21 27 21 24C21 21 14 18 14 12Z"
        fill="#fff"
      />
      <path d="M17 13H31C30.5 17 26 19.5 24 21.5C22 19.5 17.5 17 17 13Z" fill="#ffc94d" />
      <rect x="23.3" y="21" width="1.4" height="9" rx="0.7" fill="#ffc94d" />
      <path d="M16.5 37C17 33 21.5 31 24 29.5C26.5 31 31 33 31.5 37Z" fill="#f0a020" />
      <rect x="11" y="6" width="26" height="4.5" rx="2.2" fill={`url(#${g})`} />
      <rect x="11" y="37.5" width="26" height="4.5" rx="2.2" fill={`url(#${g})`} />
    </Svg>
  );
}

function PaydayIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff63b9" />
          <stop offset="1" stopColor="#a8006a" />
        </linearGradient>
      </defs>
      <rect
        x="12"
        y="7"
        width="22"
        height="14"
        rx="2.5"
        fill="#3dbb8a"
        transform="rotate(-8 23 14)"
      />
      <circle cx="23" cy="14" r="3" fill="#bdf0d9" transform="rotate(-8 23 14)" />
      <rect x="7" y="15" width="34" height="25" rx="6" fill={`url(#${g})`} />
      <path d="M7 21H41V19A4 4 0 0 0 37 15H11A4 4 0 0 0 7 19Z" fill="#8a0057" opacity="0.35" />
      <rect x="29" y="24" width="14" height="10" rx="4" fill="#ffd1e8" />
      <circle cx="34" cy="29" r="2.2" fill="#c4007a" />
    </Svg>
  );
}

function TeamIcon({ size }: { size: number }) {
  const [a, b] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <linearGradient id={a} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#45c693" />
          <stop offset="1" stopColor="#12805c" />
        </linearGradient>
        <linearGradient id={b} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5b9bff" />
          <stop offset="1" stopColor="#2a5db0" />
        </linearGradient>
      </defs>
      <circle cx="31.5" cy="15" r="5.5" fill="#ffd2b0" />
      <path d="M21.5 37A10 10 0 0 1 41.5 37V40H21.5Z" fill={`url(#${a})`} />
      <circle cx="18.5" cy="19" r="6.5" fill="#ffc9a0" />
      <path d="M6.5 41A12 11 0 0 1 30.5 41V42H6.5Z" fill={`url(#${b})`} />
      <circle cx="38" cy="31" r="6" fill="#fff" />
      <path
        d="M35.3 31.2L37.2 33.1L40.8 29.3"
        stroke="#12805c"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function Grad({ id, from, to, diag }: { id: string; from: string; to: string; diag?: boolean }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2={diag ? "1" : "0"} y2="1">
      <stop offset="0" stopColor={from} />
      <stop offset="1" stopColor={to} />
    </linearGradient>
  );
}

/** A gold coin with "Rp", the shared money accent. */
function Coin({ cx, cy, r, id }: { cx: number; cy: number; r: number; id: string }) {
  return (
    <>
      <circle cx={cx} cy={cy} r={r} fill={`url(#${id})`} />
      <circle cx={cx} cy={cy} r={r * 0.76} stroke="#fff3c4" strokeWidth="1.1" />
      <text
        x={cx}
        y={cy + r * 0.3}
        textAnchor="middle"
        fontSize={r * 0.82}
        fontWeight="800"
        fill="#8a5200"
        fontFamily="inherit"
      >
        Rp
      </text>
    </>
  );
}

function ShiftIcon({ size }: { size: number }) {
  const [a, b] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={a} from="#3fc0ba" to="#0c7472" diag />
        <Grad id={b} from="#ffa36b" to="#d0570f" diag />
      </defs>
      <rect x="6.8" y="9.4" width="20" height="16" rx="4" fill="#0c7472" opacity="0.16" />
      <rect x="22.8" y="25.4" width="20" height="16" rx="4" fill="#0c7472" opacity="0.16" />
      <rect x="5.5" y="8" width="20" height="16" rx="4" fill="#fff" />
      <path d="M9.5 8H21.5A4 4 0 0 1 25.5 12V13.5H5.5V12A4 4 0 0 1 9.5 8Z" fill={`url(#${a})`} />
      <rect x="9" y="17" width="9" height="2.4" rx="1.2" fill="#cdeceb" />
      <rect x="21.5" y="24" width="20" height="16" rx="4" fill="#fff" />
      <path
        d="M25.5 24H37.5A4 4 0 0 1 41.5 28V29.5H21.5V28A4 4 0 0 1 25.5 24Z"
        fill={`url(#${b})`}
      />
      <rect x="25" y="33" width="9" height="2.4" rx="1.2" fill="#ffd9c2" />
      <path
        d="M29 14H33A4.5 4.5 0 0 1 37.5 18.5V20.5"
        stroke="#0c7472"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M34.6 18.6L37.5 21.6L40.4 18.6"
        stroke="#0c7472"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M18 34H14A4.5 4.5 0 0 1 9.5 29.5V27.5"
        stroke="#d0570f"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M6.6 29.4L9.5 26.4L12.4 29.4"
        stroke="#d0570f"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function DataChangeIcon({ size }: { size: number }) {
  const [g, p] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#8d7f8b" to="#4f414d" />
        <Grad id={p} from="#ffd96b" to="#f0a020" />
      </defs>
      <rect x="5.2" y="11.6" width="32" height="25" rx="4.5" fill="#5d4f5b" opacity="0.16" />
      <rect x="4" y="10" width="32" height="25" rx="4.5" fill="#fff" />
      <rect x="8" y="14" width="11" height="17" rx="3" fill="#f3eef2" />
      <circle cx="13.5" cy="20" r="3.6" fill="#ffc9a0" />
      <path d="M8 31V29.5A5.5 5 0 0 1 19 29.5V31Z" fill={`url(#${g})`} />
      <rect x="22" y="16" width="10" height="2.4" rx="1.2" fill="#e3dce2" />
      <rect x="22" y="21" width="7" height="2.4" rx="1.2" fill="#e3dce2" />
      <g transform="rotate(40 35 30)">
        <rect x="32" y="15" width="6" height="3.6" rx="1.4" fill="#ff8fb0" />
        <rect x="32" y="18.3" width="6" height="16.5" fill={`url(#${p})`} />
        <rect x="32" y="18.3" width="2" height="16.5" fill="#ffe7a3" />
        <path d="M32 34.8L35 40L38 34.8Z" fill="#ffe2c7" />
        <path d="M34.1 38.4L35 40L35.9 38.4Z" fill="#3b2a2a" />
      </g>
    </Svg>
  );
}

function ResignIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#ff7a96" to="#be2848" diag />
      </defs>
      <ellipse cx="20" cy="42.5" rx="14" ry="2" fill="#be2848" opacity="0.15" />
      <rect x="7" y="5.5" width="24" height="37" rx="3.5" fill="#fff" />
      <rect x="10.5" y="9" width="17" height="33.5" rx="1.5" fill="#5e1428" />
      <path d="M10.5 9L21.5 12.5V44.5L10.5 42.5Z" fill={`url(#${g})`} />
      <circle cx="19" cy="28" r="1.4" fill="#ffd96b" />
      <path d="M26 26H41" stroke="#f5a524" strokeWidth="3.2" strokeLinecap="round" />
      <path
        d="M36.5 21.3L41.2 26L36.5 30.7"
        stroke="#f5a524"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function LoanIcon({ size }: { size: number }) {
  const [g, c] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#8a7aa6" to="#4a3d63" />
        <Grad id={c} from="#ffd96b" to="#f0a020" />
      </defs>
      <path d="M22 4.5L39 13.5H5Z" fill={`url(#${g})`} strokeLinejoin="round" />
      <circle cx="22" cy="10.5" r="2" fill="#ffd96b" />
      <rect x="5" y="13.5" width="34" height="3" rx="1" fill="#4a3d63" />
      {[8, 15, 22.5, 30].map((x) => (
        <rect key={x} x={x} y="18" width="5" height="15" rx="1.2" fill="#fff" />
      ))}
      <rect x="4" y="33" width="36" height="4" rx="1.5" fill={`url(#${g})`} />
      <rect x="2.5" y="37" width="39" height="3.5" rx="1.5" fill="#4a3d63" />
      <Coin cx={38} cy={34} r={8.2} id={c} />
    </Svg>
  );
}

function ClockInIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#ff63b9" to="#c4007a" />
      </defs>
      <ellipse cx="24" cy="42.5" rx="10" ry="2.6" fill="#c4007a" opacity="0.18" />
      <path
        d="M24 42C24 42 9.5 29.5 9.5 19A14.5 14.5 0 0 1 38.5 19C38.5 29.5 24 42 24 42Z"
        fill={`url(#${g})`}
      />
      <circle cx="24" cy="19" r="9" fill="#fff" />
      <path d="M24 19V13.8" stroke="#9d005f" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M24 19L27.6 21.2" stroke="#f0a020" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="24" cy="19" r="1.7" fill="#9d005f" />
      <path
        d="M40 4.5L41.2 7.6L44.3 8.8L41.2 10L40 13.1L38.8 10L35.7 8.8L38.8 7.6Z"
        fill="#ffc53d"
      />
    </Svg>
  );
}

function HistoryIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#b565ae" to="#652761" diag />
      </defs>
      <path
        d="M8.5 25A16.5 16.5 0 1 1 13.5 36.8"
        stroke="#ec4aa6"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M4.8 21.6L8.6 25.8L12.4 21.6"
        stroke="#ec4aa6"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="25" cy="25" r="12" fill={`url(#${g})`} />
      <circle cx="25" cy="25" r="9.2" fill="#fff" />
      <path d="M25 25V19" stroke="#652761" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M25 25L29 27.4" stroke="#f0a020" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="25" cy="25" r="1.7" fill="#652761" />
    </Svg>
  );
}

function AssignedIcon({ size }: { size: number }) {
  const [g, c] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#9b86f5" to="#5a3ec2" diag />
        <Grad id={c} from="#ffd96b" to="#f0a020" />
      </defs>
      <rect x="8.2" y="9.6" width="25" height="32" rx="4" fill="#5a3ec2" opacity="0.15" />
      <rect x="7" y="8" width="25" height="32" rx="4" fill="#fff" />
      <rect x="13.5" y="5.5" width="12" height="6" rx="2.5" fill={`url(#${g})`} />
      {[16.5, 23.5, 30.5].map((y, i) => (
        <g key={y}>
          <rect
            x="11"
            y={y}
            width="4.4"
            height="4.4"
            rx="1.3"
            fill={i < 2 ? "#7b61e6" : "#e4ddfd"}
          />
          <rect x="18" y={y + 1} width="10" height="2.4" rx="1.2" fill="#e4ddfd" />
        </g>
      ))}
      <rect x="34" y="22.4" width="3.4" height="3" rx="1" fill="#d98a10" />
      <circle cx="35.7" cy="33.5" r="8.5" fill={`url(#${c})`} />
      <circle cx="35.7" cy="33.5" r="6.2" fill="#fff" />
      <path d="M35.7 33.5V29.6" stroke="#8a5200" strokeWidth="2" strokeLinecap="round" />
      <path d="M35.7 33.5L38.3 35" stroke="#8a5200" strokeWidth="1.8" strokeLinecap="round" />
    </Svg>
  );
}

function AnnouncementsIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#ff63b9" to="#c4007a" diag />
      </defs>
      <path
        d="M14 28.5H19.5L21.6 38A1.8 1.8 0 0 1 19.8 40.2H17.4A1.8 1.8 0 0 1 15.7 38.8Z"
        fill="#8a0057"
      />
      <rect x="5" y="18.5" width="8" height="11" rx="2.6" fill="#9d005f" />
      <path d="M11 19L31 9.5V38.5L11 29Z" fill={`url(#${g})`} />
      <ellipse cx="31" cy="24" rx="3.6" ry="14.5" fill="#ffd1e8" />
      <ellipse cx="31" cy="24" rx="1.6" ry="5" fill="#ff8fc9" />
      <path d="M38 17.5Q41 24 38 30.5" stroke="#f5a524" strokeWidth="2.4" strokeLinecap="round" />
      <path
        d="M41.8 13.5Q46.6 24 41.8 34.5"
        stroke="#ffc53d"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </Svg>
  );
}

function CalendarIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#45c693" to="#12805c" diag />
      </defs>
      <rect x="8.2" y="11.6" width="34" height="31" rx="6" fill="#12805c" opacity="0.16" />
      <rect x="7" y="10" width="34" height="31" rx="6" fill="#fff" />
      <path d="M13 10H35A6 6 0 0 1 41 16V19H7V16A6 6 0 0 1 13 10Z" fill={`url(#${g})`} />
      <rect x="14.5" y="6.5" width="3.2" height="7.5" rx="1.6" fill="#0d6b4c" />
      <rect x="30.3" y="6.5" width="3.2" height="7.5" rx="1.6" fill="#0d6b4c" />
      <text
        x="24"
        y="36"
        textAnchor="middle"
        fontSize="14"
        fontWeight="800"
        fill="#e0435f"
        fontFamily="inherit"
      >
        17
      </text>
      <path
        d="M39.5 31L40.6 33.8L43.4 34.9L40.6 36L39.5 38.8L38.4 36L35.6 34.9L38.4 33.8Z"
        fill="#ffc53d"
      />
    </Svg>
  );
}

function ColleaguesIcon({ size }: { size: number }) {
  const [a, b, c] = useIds(3);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={a} from="#9b86f5" to="#5a3ec2" />
        <Grad id={b} from="#45c693" to="#12805c" />
        <Grad id={c} from="#5b9bff" to="#2a5db0" />
      </defs>
      <circle cx="12.5" cy="17" r="5" fill="#ffd2b0" />
      <path d="M3.5 36A9 9 0 0 1 21.5 36V38H3.5Z" fill={`url(#${a})`} />
      <circle cx="35.5" cy="17" r="5" fill="#e8b48a" />
      <path d="M26.5 36A9 9 0 0 1 44.5 36V38H26.5Z" fill={`url(#${b})`} />
      <circle cx="24" cy="20.5" r="6.5" fill="#ffc9a0" stroke="#fff" strokeWidth="1.5" />
      <path
        d="M12 42.5A12 11 0 0 1 36 42.5V43H12Z"
        fill={`url(#${c})`}
        stroke="#fff"
        strokeWidth="1.5"
      />
    </Svg>
  );
}

function OrgIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#b565ae" to="#652761" diag />
      </defs>
      <path
        d="M24 16V22M12 22H36M12 22V28M36 22V28M24 22V28"
        stroke="#c9a3c5"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="17" y="5.5" width="14" height="11" rx="3.2" fill={`url(#${g})`} />
      <circle cx="24" cy="11" r="2.6" fill="#ffd1e8" />
      {[
        [12, "#5b8def"],
        [24, "#ec4aa6"],
        [36, "#3dbb8a"],
      ].map(([cx, fill]) => (
        <g key={cx}>
          <rect
            x={(cx as number) - 5.5 + 1}
            y="29.4"
            width="11"
            height="11"
            rx="3"
            fill="#652761"
            opacity="0.14"
          />
          <rect x={(cx as number) - 5.5} y="28" width="11" height="11" rx="3" fill="#fff" />
          <circle cx={cx} cy="33.5" r="2.6" fill={fill as string} />
        </g>
      ))}
    </Svg>
  );
}

function ApprovalsIcon({ size }: { size: number }) {
  const [g, c] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#ff63b9" to="#c4007a" diag />
        <Grad id={c} from="#45c693" to="#12805c" />
      </defs>
      <rect x="9.2" y="9.6" width="25" height="32" rx="4" fill="#c4007a" opacity="0.14" />
      <rect x="8" y="8" width="25" height="32" rx="4" fill="#fff" />
      <rect x="14.5" y="5.5" width="12" height="6" rx="2.5" fill={`url(#${g})`} />
      <rect x="13" y="17" width="15" height="2.4" rx="1.2" fill="#ffd1e8" />
      <rect x="13" y="22" width="10" height="2.4" rx="1.2" fill="#ffd1e8" />
      <rect x="13" y="27" width="12" height="2.4" rx="1.2" fill="#ffd1e8" />
      <circle cx="35" cy="34" r="9" fill={`url(#${c})`} />
      <path
        d="M30.8 34.2L33.8 37.2L39.2 31.6"
        stroke="#fff"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function TeamCalendarIcon({ size }: { size: number }) {
  const [g, b] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#b565ae" to="#652761" diag />
        <Grad id={b} from="#5b9bff" to="#2a5db0" />
      </defs>
      <rect x="6.2" y="10.6" width="31" height="29" rx="5.5" fill="#652761" opacity="0.15" />
      <rect x="5" y="9" width="31" height="29" rx="5.5" fill="#fff" />
      <path
        d="M10.5 9H30.5A5.5 5.5 0 0 1 36 14.5V17H5V14.5A5.5 5.5 0 0 1 10.5 9Z"
        fill={`url(#${g})`}
      />
      <rect x="11.5" y="5.8" width="3" height="6.8" rx="1.5" fill="#4d1d4a" />
      <rect x="26.5" y="5.8" width="3" height="6.8" rx="1.5" fill="#4d1d4a" />
      {[0, 1, 2].map((r) =>
        [0, 1, 2].map((c) => (
          <rect
            key={`${r}-${c}`}
            x={9 + c * 7}
            y={21 + r * 5.5}
            width="5"
            height="3.6"
            rx="1.2"
            fill={r === 1 && c === 1 ? "#ec4aa6" : "#eedbea"}
          />
        )),
      )}
      <circle cx="36" cy="34.5" r="8.5" fill="#fff" />
      <circle cx="36" cy="34.5" r="7" fill="#eef4ff" />
      <circle cx="36" cy="32" r="2.8" fill="#ffc9a0" />
      <path d="M31.2 39.5A4.8 4.4 0 0 1 40.8 39.5A7 7 0 0 1 31.2 39.5Z" fill={`url(#${b})`} />
    </Svg>
  );
}

function SickIcon({ size }: { size: number }) {
  const [r, c] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={r} from="#ff7a96" to="#d0234b" />
        <Grad id={c} from="#5b9bff" to="#2a5db0" />
      </defs>
      <g transform="rotate(35 22 24)">
        <rect x="17.5" y="4" width="9" height="30" rx="4.5" fill="#fff" />
        <rect x="17.5" y="4" width="9" height="30" rx="4.5" stroke="#d8e2f5" strokeWidth="1.2" />
        <rect x="20.2" y="14" width="3.6" height="22" rx="1.8" fill={`url(#${r})`} />
        <circle cx="22" cy="37" r="6.2" fill={`url(#${r})`} />
        <circle cx="20.4" cy="35.4" r="1.6" fill="#ffc2cf" />
        {[9, 13, 17, 21].map((y) => (
          <rect key={y} x="24" y={y} width="2.5" height="1.2" rx="0.6" fill="#b9c8e6" />
        ))}
      </g>
      <g transform="rotate(-30 36 33)">
        <rect x="28" y="28.5" width="16" height="9" rx="4.5" fill="#fff" />
        <path d="M32.5 28.5H36V37.5H32.5A4.5 4.5 0 0 1 32.5 28.5Z" fill={`url(#${c})`} />
        <rect x="28" y="28.5" width="16" height="9" rx="4.5" stroke="#cfdcf5" strokeWidth="1" />
      </g>
    </Svg>
  );
}

function MenstrualIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#ff8aa5" to="#d0234b" diag />
      </defs>
      <ellipse cx="22" cy="42" rx="9" ry="2.2" fill="#be2848" opacity="0.15" />
      <path
        d="M22 5C22 5 9 19.5 9 28.5A13 13 0 0 0 35 28.5C35 19.5 22 5 22 5Z"
        fill={`url(#${g})`}
      />
      <path
        d="M15.5 27C15.5 23 18 19 20 16.5"
        stroke="#ffd1dc"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="36.5" cy="33.5" r="7.5" fill="#fff" />
      <path
        d="M36.5 38.2C36.5 38.2 32.4 35.3 32.4 32.6A2.2 2.2 0 0 1 36.5 31.4A2.2 2.2 0 0 1 40.6 32.6C40.6 35.3 36.5 38.2 36.5 38.2Z"
        fill="#ec4aa6"
      />
      <path
        d="M39 6.5L40.1 9.4L43 10.5L40.1 11.6L39 14.5L37.9 11.6L35 10.5L37.9 9.4Z"
        fill="#ffc53d"
      />
    </Svg>
  );
}

function MarriageIcon({ size }: { size: number }) {
  const [g, d] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#ffd96b" to="#e39a1c" diag />
        <Grad id={d} from="#e6f3ff" to="#7fb6f5" />
      </defs>
      <circle cx="18" cy="29" r="10" stroke={`url(#${g})`} strokeWidth="4.2" />
      <circle cx="30" cy="29" r="10" stroke={`url(#${g})`} strokeWidth="4.2" />
      <path d="M26.2 20.3A10 10 0 0 1 27 37.8" stroke="#ffe59a" strokeWidth="1.4" />
      <path d="M26.5 14.5L30 10.5L33.5 14.5L30 19Z" fill={`url(#${d})`} />
      <path d="M26.5 14.5H33.5L30 19Z" fill="#5b9bff" opacity="0.35" />
      <path d="M40 6L41 8.6L43.6 9.6L41 10.6L40 13.2L39 10.6L36.4 9.6L39 8.6Z" fill="#ff9f1c" />
      <path
        d="M12 10L12.7 11.8L14.5 12.5L12.7 13.2L12 15L11.3 13.2L9.5 12.5L11.3 11.8Z"
        fill="#ec4aa6"
      />
    </Svg>
  );
}

function MedicalIcon({ size }: { size: number }) {
  const [g, c] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#ff7a96" to="#d0234b" diag />
        <Grad id={c} from="#5b9bff" to="#2a5db0" />
      </defs>
      <path
        d="M18 13V10.5A2.5 2.5 0 0 1 20.5 8H27.5A2.5 2.5 0 0 1 30 10.5V13"
        stroke="#a3183a"
        strokeWidth="2.6"
      />
      <rect
        x="6"
        y="13"
        width="36"
        height="26"
        rx="6"
        fill="#be2848"
        opacity="0.16"
        transform="translate(1 1.4)"
      />
      <rect x="6" y="13" width="36" height="26" rx="6" fill={`url(#${g})`} />
      <rect x="20.5" y="18.5" width="7" height="15" rx="1.8" fill="#fff" />
      <rect x="16.5" y="22.5" width="15" height="7" rx="1.8" fill="#fff" />
      <g transform="rotate(-30 38 36)">
        <rect x="31" y="31.5" width="15" height="8.4" rx="4.2" fill="#fff" />
        <path d="M35.2 31.5H38.5V39.9H35.2A4.2 4.2 0 0 1 35.2 31.5Z" fill={`url(#${c})`} />
        <rect x="31" y="31.5" width="15" height="8.4" rx="4.2" stroke="#cfdcf5" strokeWidth="1" />
      </g>
    </Svg>
  );
}

function OpticalIcon({ size }: { size: number }) {
  const [l] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={l} from="#eaf3ff" to="#9cc6f7" />
      </defs>
      <path
        d="M6.5 22L4.5 15.5M41.5 22L43.5 15.5"
        stroke="#4a3a5a"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <rect
        x="4.5"
        y="19.5"
        width="17"
        height="14"
        rx="6.5"
        fill={`url(#${l})`}
        stroke="#4a3a5a"
        strokeWidth="2.6"
      />
      <rect
        x="26.5"
        y="19.5"
        width="17"
        height="14"
        rx="6.5"
        fill={`url(#${l})`}
        stroke="#4a3a5a"
        strokeWidth="2.6"
      />
      <path d="M21.5 24Q24 21.6 26.5 24" stroke="#4a3a5a" strokeWidth="2.6" strokeLinecap="round" />
      <path
        d="M8.5 25L11.5 22.5M30.5 25L33.5 22.5"
        stroke="#fff"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M38 5.5L39.1 8.4L42 9.5L39.1 10.6L38 13.5L36.9 10.6L34 9.5L36.9 8.4Z"
        fill="#ffc53d"
      />
    </Svg>
  );
}

function DentalIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#ffffff" to="#d8ecea" />
      </defs>
      <path
        d="M15 8C10.5 8 7.5 11.5 7.5 16.5C7.5 21 9.5 23.5 10.5 27C11.5 31 12 41 16 41C19.5 41 19.5 31.5 24 31.5C28.5 31.5 28.5 41 32 41C36 41 36.5 31 37.5 27C38.5 23.5 40.5 21 40.5 16.5C40.5 11.5 37.5 8 33 8C29 8 28 10 24 10C20 10 19 8 15 8Z"
        fill={`url(#${g})`}
        stroke="#7cc4bd"
        strokeWidth="1.6"
      />
      <path
        d="M13 17C13 14 14.6 12.4 17 12.2"
        stroke="#fff"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M40.5 4.5L41.6 7.4L44.5 8.5L41.6 9.6L40.5 12.5L39.4 9.6L36.5 8.5L39.4 7.4Z"
        fill="#1fb5a8"
      />
      <path d="M8 34L8.7 35.8L10.5 36.5L8.7 37.2L8 39L7.3 37.2L5.5 36.5L7.3 35.8Z" fill="#ffc53d" />
    </Svg>
  );
}

function TransportIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#ffb547" to="#e8780c" />
      </defs>
      <ellipse cx="24" cy="39.5" rx="18" ry="2.2" fill="#c06000" opacity="0.15" />
      <path
        d="M5 31V25.5C5 23.8 6.2 22.4 7.9 22.1L12.5 21.3L16.8 15.4C17.7 14.2 19.1 13.5 20.6 13.5H30.2C31.7 13.5 33.1 14.2 34 15.4L38.4 21.4L40.6 21.9C42 22.3 43 23.6 43 25.1V31C43 32.1 42.1 33 41 33H7C5.9 33 5 32.1 5 31Z"
        fill={`url(#${g})`}
      />
      <path d="M17.8 21.3L21 16.9C21.4 16.3 22 16 22.7 16H26V21.3Z" fill="#fff4dc" />
      <path d="M28.2 16H30.1C30.8 16 31.4 16.3 31.8 16.9L35 21.3H28.2Z" fill="#fff4dc" />
      <rect x="38.5" y="24" width="4.5" height="2.6" rx="1.3" fill="#fff3a8" />
      <circle cx="13.5" cy="33" r="5.2" fill="#3d3050" />
      <circle cx="13.5" cy="33" r="2.2" fill="#d9d0e2" />
      <circle cx="34.5" cy="33" r="5.2" fill="#3d3050" />
      <circle cx="34.5" cy="33" r="2.2" fill="#d9d0e2" />
    </Svg>
  );
}

function PhoneIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#8f74f5" to="#5a3ec2" diag />
      </defs>
      <rect x="12" y="5" width="22" height="38" rx="5.5" fill={`url(#${g})`} />
      <rect x="14.6" y="9.5" width="16.8" height="27.5" rx="2.6" fill="#f3f0ff" />
      <rect x="19.5" y="6.8" width="7" height="1.4" rx="0.7" fill="#c9bcf7" />
      <circle cx="23" cy="40" r="1.3" fill="#c9bcf7" />
      <path
        d="M16.8 22A8.8 8.8 0 0 1 29.2 22"
        stroke="#7a5cf0"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path
        d="M19.4 25A5 5 0 0 1 26.6 25"
        stroke="#7a5cf0"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <circle cx="23" cy="28.6" r="1.8" fill="#7a5cf0" />
      <circle cx="37.5" cy="12" r="7" fill="#ec4aa6" />
      <rect x="34.3" y="13" width="1.7" height="2.6" rx="0.8" fill="#fff" />
      <rect x="36.7" y="10.8" width="1.7" height="4.8" rx="0.8" fill="#fff" />
      <rect x="39.1" y="8.6" width="1.7" height="7" rx="0.8" fill="#fff" />
    </Svg>
  );
}

function TripIcon({ size }: { size: number }) {
  const [g, t] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#5b9bff" to="#2a5db0" />
        <Grad id={t} from="#ffd96b" to="#f0a020" />
      </defs>
      <path
        d="M17 13V10A2.5 2.5 0 0 1 19.5 7.5H26.5A2.5 2.5 0 0 1 29 10V13"
        stroke="#2a4f8f"
        strokeWidth="2.6"
      />
      <rect x="6" y="13" width="34" height="25" rx="5.5" fill={`url(#${g})`} />
      <rect x="13" y="13" width="3" height="25" fill="#fff" opacity="0.28" />
      <rect x="30" y="13" width="3" height="25" fill="#fff" opacity="0.28" />
      <circle cx="12.5" cy="40.5" r="2.2" fill="#3d3050" />
      <circle cx="33.5" cy="40.5" r="2.2" fill="#3d3050" />
      <g transform="rotate(-18 37 29)">
        <path
          d="M31 24.5H41A2.2 2.2 0 0 1 43.2 26.7V32.3A2.2 2.2 0 0 1 41 34.5H31L27.5 29.5Z"
          fill={`url(#${t})`}
        />
        <circle cx="31" cy="29.5" r="1.3" fill="#fff" />
        <rect x="34" y="28.2" width="6" height="1.4" rx="0.7" fill="#b86e00" opacity="0.55" />
        <rect x="34" y="30.6" width="4" height="1.4" rx="0.7" fill="#b86e00" opacity="0.55" />
      </g>
    </Svg>
  );
}

// ── The rarer leave types ─────────────────────────────────────────────────

/** Cuti melahirkan: a pram. */
function MaternityIcon({ size }: { size: number }) {
  const [b, h] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={b} from="#ff8aa5" to="#d0234b" diag />
        <Grad id={h} from="#ffb3c4" to="#ec5a7c" />
      </defs>
      <ellipse cx="24" cy="44" rx="15" ry="1.8" fill="#be2848" opacity="0.14" />
      <path d="M38 21L43 13.5" stroke="#8a1c36" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M7 21H39A16 14 0 0 1 7 21Z" fill={`url(#${b})`} />
      <path d="M7 21A16 16 0 0 1 23 5V21Z" fill={`url(#${h})`} />
      <path d="M11 17A12 12 0 0 1 19.5 9" stroke="#ffe0e8" strokeWidth="2" strokeLinecap="round" />
      <path d="M12 27H34" stroke="#ffd1dc" strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />
      {[14, 32].map((x) => (
        <g key={x}>
          <circle cx={x} cy="39" r="4.4" fill="#4a1745" />
          <circle cx={x} cy="39" r="1.6" fill="#fff" />
        </g>
      ))}
      <path d="M40 3.5L41 6.1L43.6 7.1L41 8.1L40 10.7L39 8.1L36.4 7.1L39 6.1Z" fill="#ffc53d" />
    </Svg>
  );
}

/** Cuti keguguran: a heart held in a hand, quiet colours. */
function MiscarriageIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#b7a6fa" to="#6b4fd6" diag />
      </defs>
      <path
        d="M25 30C25 30 11.5 22.5 11.5 14.5A6.8 6.8 0 0 1 25 11.6A6.8 6.8 0 0 1 38.5 14.5C38.5 22.5 25 30 25 30Z"
        fill={`url(#${g})`}
      />
      <path
        d="M16 15A3.4 3.4 0 0 1 19.5 12"
        stroke="#ece6ff"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M10 31.5C14 31 18 32.5 21 34.5H29.5A2.8 2.8 0 0 1 29.5 40.1H20.5"
        stroke="#e7a983"
        strokeWidth="1.2"
      />
      <path
        d="M10 31.5C14 31 18 32.5 21 34.5H29.5A2.8 2.8 0 0 1 29.5 40.1H18L10 38.5Z"
        fill="#ffd2b0"
      />
      <path d="M29.5 34.5L38 31A2.6 2.6 0 0 1 40.4 35.6L30 41" fill="#ffd2b0" />
      <rect x="4" y="29.5" width="7" height="12" rx="2" fill="#4a1745" />
      <path d="M40 4L41 6.6L43.6 7.6L41 8.6L40 11.2L39 8.6L36.4 7.6L39 6.6Z" fill="#ffc53d" />
    </Svg>
  );
}

/** Cuti ayah: a baby bottle. */
function PaternityIcon({ size }: { size: number }) {
  const [c, m] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={c} from="#5b9bff" to="#2a5db0" />
        <Grad id={m} from="#ffffff" to="#e9f1ff" />
      </defs>
      <rect x="18.2" y="18.6" width="14" height="25" rx="5" fill="#2a5db0" opacity="0.15" />
      <path d="M20.5 11C20.5 6.5 27.5 6.5 27.5 11V13H20.5Z" fill="#ffb867" />
      <rect x="17" y="12" width="14" height="5.5" rx="1.8" fill={`url(#${c})`} />
      <rect x="17.5" y="17" width="13" height="25" rx="5" fill="#cfe0fb" />
      <path d="M17.5 27H30.5V37A5 5 0 0 1 25.5 42H22.5A5 5 0 0 1 17.5 37Z" fill={`url(#${m})`} />
      {[21, 25, 29, 33].map((y) => (
        <rect key={y} x="26" y={y} width="3" height="1.3" rx="0.65" fill="#5b8fd6" />
      ))}
      <path
        d="M38.5 21.5C38.5 21.5 34.3 18.5 34.3 15.8A2.2 2.2 0 0 1 38.5 14.6A2.2 2.2 0 0 1 42.7 15.8C42.7 18.5 38.5 21.5 38.5 21.5Z"
        fill="#ec4aa6"
      />
    </Svg>
  );
}

/** Khitanan atau baptis anak: a gift for the family occasion. */
function CeremonyIcon({ size }: { size: number }) {
  const [b, l] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={b} from="#4fd1c5" to="#0f8a80" />
        <Grad id={l} from="#2bb3a7" to="#0b6e66" />
      </defs>
      <rect x="10.2" y="22.6" width="30" height="20" rx="3.5" fill="#0b6e66" opacity="0.16" />
      <rect x="9" y="21" width="30" height="20" rx="3.5" fill={`url(#${b})`} />
      <rect x="7" y="15" width="34" height="8" rx="2.8" fill={`url(#${l})`} />
      <rect x="21.5" y="15" width="5" height="26" fill="#ff7aa8" />
      <path d="M24 15C19 15 14 13 16 9.5C18 6.5 22 10 24 15Z" fill="#ec4aa6" />
      <path d="M24 15C29 15 34 13 32 9.5C30 6.5 26 10 24 15Z" fill="#ec4aa6" />
      <circle cx="24" cy="15" r="2.2" fill="#c2186b" />
      <path d="M41 4L42 6.6L44.6 7.6L42 8.6L41 11.2L40 8.6L37.4 7.6L40 6.6Z" fill="#ffc53d" />
    </Svg>
  );
}

/** Cuti duka: a white lily. */
function BereavementIcon({ size }: { size: number }) {
  const [p, s] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={p} from="#ffffff" to="#ece6f2" />
        <Grad id={s} from="#7bc79a" to="#2f8a58" />
      </defs>
      <path
        d="M24 26C24 32 23 38 21 44"
        stroke={`url(#${s})`}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path d="M22.5 36C17 36 13 33 12 29C17 28.5 21 31 22.5 36Z" fill="#4fae79" />
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse
          key={a}
          cx="24"
          cy="10.5"
          rx="5"
          ry="9"
          fill={`url(#${p})`}
          stroke="#c9bdd8"
          strokeWidth="1"
          transform={`rotate(${a} 24 19)`}
        />
      ))}
      <circle cx="24" cy="19" r="3.4" fill="#ffc53d" />
      <circle cx="23" cy="18" r="1" fill="#fff3c4" />
    </Svg>
  );
}

/** Haji atau umrah: a mosque dome with the crescent. */
function HajjIcon({ size }: { size: number }) {
  const [d] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={d} from="#45c693" to="#12805c" diag />
      </defs>
      <rect x="9.2" y="31.6" width="30" height="11" rx="2.5" fill="#12805c" opacity="0.16" />
      <path d="M24 3.5V9" stroke="#e39a1c" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M26.6 4.2A3 3 0 1 1 22.4 2.2A2.4 2.4 0 1 0 26.6 4.2Z" fill="#ffc53d" />
      <path d="M11 31C11 21 17 14 24 10C31 14 37 21 37 31Z" fill={`url(#${d})`} />
      <path
        d="M16 26C16.5 21.5 19 18 22 15.5"
        stroke="#bff0d9"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect x="8" y="30" width="32" height="11.5" rx="2.5" fill="#fff" />
      <path d="M20.5 41.5V36.5A3.5 3.5 0 0 1 27.5 36.5V41.5Z" fill="#12805c" />
      <rect x="11.5" y="33.5" width="4" height="4.5" rx="2" fill="#bfe6d2" />
      <rect x="32.5" y="33.5" width="4" height="4.5" rx="2" fill="#bfe6d2" />
    </Svg>
  );
}

/** Bukti potong pajak: a form with a stamped percent seal. */
function TaxIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#ffd96b" to="#f0a020" />
      </defs>
      <rect x="10.2" y="6.6" width="24" height="32" rx="3.5" fill="#9a6200" opacity="0.16" />
      <rect x="9" y="5" width="24" height="32" rx="3.5" fill="#fff" />
      <rect x="13" y="10" width="11" height="2.6" rx="1.3" fill="#f0a020" />
      <rect x="13" y="16" width="16" height="2.2" rx="1.1" fill="#efe4cf" />
      <rect x="13" y="21" width="13" height="2.2" rx="1.1" fill="#efe4cf" />
      <rect x="13" y="26" width="9" height="2.2" rx="1.1" fill="#efe4cf" />
      <circle cx="32" cy="32" r="9" fill={`url(#${g})`} />
      <circle cx="32" cy="32" r="6.6" fill="none" stroke="#fff3c9" strokeWidth="1" />
      <circle cx="29.4" cy="29.4" r="1.5" fill="#fff" />
      <circle cx="34.6" cy="34.6" r="1.5" fill="#fff" />
      <path d="M35.2 28.8L28.8 35.2" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
    </Svg>
  );
}

/** Tugas: a clipboard checklist, two items ticked, one still open. */
function TaskIcon({ size }: { size: number }) {
  const [g, c] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#7b8cff" to="#4a55d6" diag />
        <Grad id={c} from="#5ad19a" to="#1f9e66" />
      </defs>
      <rect x="10.2" y="8.6" width="28" height="33" rx="5" fill="#3a3fa8" opacity="0.16" />
      <rect x="9" y="7" width="28" height="33" rx="5" fill="#fff" />
      <rect x="16" y="4.5" width="14" height="6.5" rx="2.6" fill={`url(#${g})`} />
      <rect x="14" y="16" width="6" height="6" rx="2" fill={`url(#${c})`} />
      <path
        d="M15.4 19L16.6 20.2L18.7 17.9"
        stroke="#fff"
        strokeWidth="1.5"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="23" y="17.8" width="10" height="2.4" rx="1.2" fill="#d6dbfb" />
      <rect x="14" y="25" width="6" height="6" rx="2" fill={`url(#${c})`} />
      <path
        d="M15.4 28L16.6 29.2L18.7 26.9"
        stroke="#fff"
        strokeWidth="1.5"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="23" y="26.8" width="8" height="2.4" rx="1.2" fill="#d6dbfb" />
      <rect
        x="14.6"
        y="34"
        width="4.8"
        height="4.8"
        rx="1.6"
        fill="none"
        stroke="#a9b2f5"
        strokeWidth="1.4"
      />
      <rect x="23" y="35.2" width="9" height="2.4" rx="1.2" fill="#e6e9fc" />
      <circle cx="37" cy="36" r="6.6" fill={`url(#${g})`} />
      <path
        d="M37 32.6V36L39.2 37.4"
        stroke="#fff"
        strokeWidth="1.6"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Cuti tanpa gaji: a wallet with a minus badge. */
function UnpaidIcon({ size }: { size: number }) {
  const [w, f] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={w} from="#9a8fb3" to="#5e5277" />
        <Grad id={f} from="#b6abcb" to="#7d7096" />
      </defs>
      <rect x="7.2" y="14.6" width="33" height="25" rx="6" fill="#4a3f63" opacity="0.16" />
      <rect x="6" y="13" width="33" height="25" rx="6" fill={`url(#${w})`} />
      <path d="M10 13L30 7.5A3 3 0 0 1 33.7 10.3V13Z" fill={`url(#${f})`} />
      <rect x="26" y="20.5" width="13" height="10" rx="3.5" fill="#d8d1e6" />
      <circle cx="31" cy="25.5" r="2" fill="#5e5277" />
      <circle cx="37.5" cy="37" r="7" fill="#fff" />
      <circle cx="37.5" cy="37" r="5.4" fill="#e0435f" />
      <rect x="34.5" y="36" width="6" height="2" rx="1" fill="#fff" />
    </Svg>
  );
}

// ── Account ───────────────────────────────────────────────────────────────

function ProfileIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#c46bb8" to="#652761" />
      </defs>
      <ellipse cx="24" cy="43" rx="13" ry="2" fill="#652761" opacity="0.15" />
      <path d="M9 42A15 13 0 0 1 39 42V43H9Z" fill={`url(#${g})`} />
      <path d="M20.5 29.5H27.5L24 34Z" fill="#fff" opacity="0.9" />
      <circle cx="24" cy="18" r="9" fill="#ffc9a0" />
      <path
        d="M15 17.5C15 11 19 8 24 8S33 11 33 17.5C30 14.5 26 13.5 21 14.5C18.5 15 16.5 16.2 15 17.5Z"
        fill="#4a2a3e"
      />
    </Svg>
  );
}

function JobIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#5b9bff" to="#2a5db0" />
      </defs>
      <ellipse cx="24" cy="42.5" rx="17" ry="2" fill="#2a5db0" opacity="0.15" />
      <path
        d="M17.5 14V11.5A3.5 3.5 0 0 1 21 8H27A3.5 3.5 0 0 1 30.5 11.5V14"
        stroke="#1d3f7a"
        strokeWidth="3"
      />
      <rect x="5" y="14" width="38" height="27" rx="5" fill={`url(#${g})`} />
      <path
        d="M5 23.5C11 27 17.5 28.5 24 28.5S37 27 43 23.5V19A5 5 0 0 0 38 14H10A5 5 0 0 0 5 19Z"
        fill="#7fb2ff"
      />
      <rect x="20.5" y="25" width="7" height="6.5" rx="1.8" fill="#ffd96b" />
    </Svg>
  );
}

function FamilyIcon({ size }: { size: number }) {
  const [a, b, c] = useIds(3);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={a} from="#45c693" to="#12805c" />
        <Grad id={b} from="#ffa36b" to="#d0570f" />
        <Grad id={c} from="#ff8fb0" to="#d6336c" />
      </defs>
      <circle cx="14" cy="14" r="5.5" fill="#ffd2b0" />
      <path d="M4.5 38A9.5 10 0 0 1 23.5 38V41H4.5Z" fill={`url(#${a})`} />
      <circle cx="34" cy="14" r="5.5" fill="#e8b48a" />
      <path d="M24.5 38A9.5 10 0 0 1 43.5 38V41H24.5Z" fill={`url(#${b})`} />
      <circle cx="24" cy="26" r="4.6" fill="#ffc9a0" stroke="#fff" strokeWidth="1.5" />
      <path
        d="M16.5 43A7.5 8 0 0 1 31.5 43V44H16.5Z"
        fill={`url(#${c})`}
        stroke="#fff"
        strokeWidth="1.5"
      />
    </Svg>
  );
}

function EducationIcon({ size }: { size: number }) {
  const [g, d] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#9b86f5" to="#5a3ec2" />
        <Grad id={d} from="#7a62e0" to="#3f2a99" />
      </defs>
      <ellipse cx="24" cy="42" rx="13" ry="2" fill="#5a3ec2" opacity="0.15" />
      <path d="M12 21V31C12 35 17.5 38 24 38S36 35 36 31V21Z" fill={`url(#${d})`} />
      <path d="M24 8L45 18L24 28L3 18Z" fill={`url(#${g})`} />
      <path d="M24 10.5L39.5 18L24 25.5L8.5 18Z" fill="#b3a4fa" opacity="0.5" />
      <path d="M24 18L39 22.5V33" stroke="#f5a524" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="39" cy="34.5" r="2.6" fill="#ffc53d" />
    </Svg>
  );
}

function EmergencyIcon({ size }: { size: number }) {
  const [g, r] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#ffa36b" to="#d0570f" diag />
        <Grad id={r} from="#ff6b6b" to="#c8322a" />
      </defs>
      <rect x="10.2" y="5.6" width="22" height="38" rx="5" fill="#d0570f" opacity="0.15" />
      <rect x="9" y="4" width="22" height="38" rx="5" fill={`url(#${g})`} />
      <rect x="11.5" y="8" width="17" height="27" rx="2.5" fill="#fff" />
      <circle cx="20" cy="16.5" r="3.6" fill="#ffc9a0" />
      <path d="M14 27.5A6 5.5 0 0 1 26 27.5V28.5H14Z" fill="#ffb37f" />
      <rect x="16.5" y="37.2" width="7" height="2" rx="1" fill="#ffe2cf" />
      <circle cx="35" cy="33" r="8.5" fill={`url(#${r})`} stroke="#fff" strokeWidth="2" />
      <path d="M35 28.6V37.4M30.6 33H39.4" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </Svg>
  );
}

function BankIcon({ size }: { size: number }) {
  const [g, c] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#8a7aa6" to="#4a3d63" diag />
        <Grad id={c} from="#ffd96b" to="#f0a020" />
      </defs>
      <g transform="rotate(-10 24 24)">
        <rect x="7" y="9" width="34" height="22" rx="4" fill="#c9bfdb" />
      </g>
      <rect x="5" y="16" width="36" height="24" rx="4.5" fill={`url(#${g})`} />
      <rect x="5" y="21" width="36" height="4.5" fill="#2f2542" />
      <rect x="10" y="30" width="8" height="5.5" rx="1.5" fill={`url(#${c})`} />
      <rect x="21" y="32" width="14" height="2.2" rx="1.1" fill="#b8acd0" />
    </Svg>
  );
}

function DocumentsIcon({ size }: { size: number }) {
  const [g, b] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#ffd96b" to="#f0a020" />
        <Grad id={b} from="#f6b93b" to="#d48806" />
      </defs>
      <ellipse cx="24" cy="42.5" rx="17" ry="2" fill="#d48806" opacity="0.15" />
      <path
        d="M5 13A4 4 0 0 1 9 9H18L22 13H39A4 4 0 0 1 43 17V36A4 4 0 0 1 39 40H9A4 4 0 0 1 5 36Z"
        fill={`url(#${b})`}
      />
      <rect x="10" y="13" width="24" height="18" rx="2" fill="#fff" transform="rotate(-6 22 22)" />
      <rect x="14" y="15" width="24" height="18" rx="2" fill="#fff" />
      <rect x="18" y="19.5" width="12" height="2" rx="1" fill="#f3e3c0" />
      <path
        d="M5 21A4 4 0 0 1 9 17H39A4 4 0 0 1 43 21V36A4 4 0 0 1 39 40H9A4 4 0 0 1 5 36Z"
        fill={`url(#${g})`}
      />
      <rect x="19" y="26" width="10" height="2.4" rx="1.2" fill="#fff4d0" />
    </Svg>
  );
}

function WarningIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#ff7a96" to="#be2848" />
      </defs>
      <rect x="7.2" y="5.6" width="26" height="34" rx="4" fill="#be2848" opacity="0.14" />
      <rect x="6" y="4" width="26" height="34" rx="4" fill="#fff" />
      <rect x="11" y="10" width="16" height="2.4" rx="1.2" fill="#f3dbe1" />
      <rect x="11" y="15.5" width="12" height="2.4" rx="1.2" fill="#f3dbe1" />
      <rect x="11" y="21" width="14" height="2.4" rx="1.2" fill="#f3dbe1" />
      <path
        d="M33 22.5L43.5 41H22.5Z"
        fill={`url(#${g})`}
        stroke="#fff"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M33 29V34" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="33" cy="37.6" r="1.5" fill="#fff" />
    </Svg>
  );
}

/** A gear outline: `n` teeth between radii `r` and `R`. */
function gear(cx: number, cy: number, R: number, r: number, n: number) {
  const pts: string[] = [];
  for (let i = 0; i < n * 4; i++) {
    const a = ((i + 0.5) / (n * 4)) * Math.PI * 2;
    const rad = i % 4 < 2 ? R : r;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(2)} ${(cy + rad * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
}

const GEAR_BIG = gear(20, 22, 15, 11.5, 8);
const GEAR_SMALL = gear(36.5, 35.5, 8.5, 6.4, 6);

function SettingsIcon({ size }: { size: number }) {
  const [g, m] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#8d7f8b" to="#4f414d" diag />
        <Grad id={m} from="#ff6fb5" to="#c4007a" diag />
      </defs>
      <path d={GEAR_BIG} fill={`url(#${g})`} strokeLinejoin="round" />
      <circle cx="20" cy="22" r="5" fill="#fff" />
      <path
        d={GEAR_SMALL}
        fill={`url(#${m})`}
        stroke="#fff"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="36.5" cy="35.5" r="2.6" fill="#fff" />
    </Svg>
  );
}

function HelpIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#45c693" to="#12805c" />
      </defs>
      <path d="M30 13H40A4 4 0 0 1 44 17V30A4 4 0 0 1 40 34H38.5V39L33 34H30Z" fill="#bfe9d6" />
      <path
        d="M8 6H30A5 5 0 0 1 35 11V27A5 5 0 0 1 30 32H17L10 39V32H8A5 5 0 0 1 3 27V11A5 5 0 0 1 8 6Z"
        fill={`url(#${g})`}
      />
      <path
        d="M15 15.5A4 4 0 0 1 23 15.5C23 18.5 19 18.5 19 22"
        stroke="#fff"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="19" cy="26.3" r="1.7" fill="#fff" />
    </Svg>
  );
}

// ── General ───────────────────────────────────────────────────────────────

function SearchIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#5b9bff" to="#2a5db0" diag />
      </defs>
      <rect x="6" y="6" width="24" height="30" rx="4" fill="#fff" />
      <rect x="10" y="12" width="14" height="2.4" rx="1.2" fill="#dbe7fd" />
      <rect x="10" y="17.5" width="10" height="2.4" rx="1.2" fill="#dbe7fd" />
      <path d="M33.5 33.5L41.5 41.5" stroke="#1d3f7a" strokeWidth="5" strokeLinecap="round" />
      <circle cx="28" cy="28" r="9" fill="#eaf1ff" stroke={`url(#${g})`} strokeWidth="4" />
      <path
        d="M24.5 24.5L31.5 31.5M31.5 24.5L24.5 31.5"
        stroke="#2a5db0"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </Svg>
  );
}

function ShieldIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#45c693" to="#12805c" />
      </defs>
      <ellipse cx="24" cy="43" rx="12" ry="2" fill="#12805c" opacity="0.15" />
      <path
        d="M24 4L39 9.5V21C39 31 32.5 38.5 24 42C15.5 38.5 9 31 9 21V9.5Z"
        fill={`url(#${g})`}
      />
      <path d="M24 4L39 9.5V21C39 31 32.5 38.5 24 42Z" fill="#fff" opacity="0.14" />
      <path
        d="M17.5 22.5L22 27L31 17.5"
        stroke="#fff"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function CelebrateIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#ffd96b" to="#f0a020" diag />
      </defs>
      <path d="M6 42L15 15L33 33Z" fill={`url(#${g})`} />
      <path d="M10.5 28.5L19.5 37.5M13 21L27 35" stroke="#fff4d0" strokeWidth="2.2" />
      <path
        d="M22 12C24 8 22 5 22 5M30 10C34 9 36 6 36 6M34 18C38 18 41 20 41 20"
        stroke="#c4007a"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="38" cy="28" r="2.2" fill="#5b9bff" />
      <circle cx="27" cy="5.5" r="1.8" fill="#45c693" />
      <rect x="40" y="10" width="4" height="4" rx="1" fill="#9b86f5" transform="rotate(20 42 12)" />
    </Svg>
  );
}

function CancelIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#ff7a96" to="#be2848" />
      </defs>
      <rect x="7.2" y="5.6" width="26" height="34" rx="4" fill="#be2848" opacity="0.14" />
      <rect x="6" y="4" width="26" height="34" rx="4" fill="#fff" />
      <rect x="11" y="10" width="16" height="2.4" rx="1.2" fill="#f3dbe1" />
      <rect x="11" y="15.5" width="12" height="2.4" rx="1.2" fill="#f3dbe1" />
      <circle cx="33" cy="33" r="10" fill={`url(#${g})`} stroke="#fff" strokeWidth="2" />
      <path
        d="M29.2 29.2L36.8 36.8M36.8 29.2L29.2 36.8"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </Svg>
  );
}

function SignOutIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#ff7a96" to="#be2848" diag />
      </defs>
      <rect x="6" y="6" width="22" height="36" rx="4" fill={`url(#${g})`} />
      <rect x="10" y="10" width="14" height="28" rx="2" fill="#fff" opacity="0.22" />
      <path d="M22 24H41" stroke="#be2848" strokeWidth="3.4" strokeLinecap="round" />
      <path
        d="M35.5 18.5L41.2 24L35.5 29.5"
        stroke="#be2848"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function LanguageIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#3fc0ba" to="#0c7472" />
      </defs>
      <path
        d="M8 6H26A4 4 0 0 1 30 10V22A4 4 0 0 1 26 26H15L9 31V26H8A4 4 0 0 1 4 22V10A4 4 0 0 1 8 6Z"
        fill={`url(#${g})`}
      />
      <text
        x="17"
        y="21"
        textAnchor="middle"
        fontSize="12"
        fontWeight="800"
        fill="#fff"
        fontFamily="inherit"
      >
        A
      </text>
      <path
        d="M22 18H40A4 4 0 0 1 44 22V34A4 4 0 0 1 40 38H39V43L33 38H22A4 4 0 0 1 18 34V22A4 4 0 0 1 22 18Z"
        fill="#fff"
      />
      <text
        x="31"
        y="33"
        textAnchor="middle"
        fontSize="11"
        fontWeight="800"
        fill="#0c7472"
        fontFamily="inherit"
      >
        文
      </text>
    </Svg>
  );
}

function LockIcon({ size }: { size: number }) {
  const [g, c] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#8a7aa6" to="#4a3d63" />
        <Grad id={c} from="#ffd96b" to="#f0a020" />
      </defs>
      <ellipse cx="24" cy="43" rx="14" ry="2" fill="#4a3d63" opacity="0.15" />
      <path d="M15.5 21V15.5A8.5 8.5 0 0 1 32.5 15.5V21" stroke="#b8acd0" strokeWidth="4" />
      <rect x="9" y="20" width="30" height="21" rx="5" fill={`url(#${g})`} />
      <circle cx="24" cy="29" r="3.4" fill={`url(#${c})`} />
      <rect x="22.6" y="30" width="2.8" height="6" rx="1.4" fill={`url(#${c})`} />
    </Svg>
  );
}

function FaceIdIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#9b86f5" to="#5a3ec2" />
      </defs>
      <path
        d="M6 15V11A5 5 0 0 1 11 6H15M33 6H37A5 5 0 0 1 42 11V15M42 33V37A5 5 0 0 1 37 42H33M15 42H11A5 5 0 0 1 6 37V33"
        stroke={`url(#${g})`}
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <circle cx="24" cy="24" r="11" fill="#ffc9a0" />
      <circle cx="20" cy="22" r="1.6" fill="#4a2a3e" />
      <circle cx="28" cy="22" r="1.6" fill="#4a2a3e" />
      <path
        d="M20 28C22.5 30 25.5 30 28 28"
        stroke="#4a2a3e"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </Svg>
  );
}

function LocationIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#ff7a96" to="#be2848" />
      </defs>
      <ellipse cx="24" cy="40" rx="13" ry="4" fill="#be2848" opacity="0.16" />
      <ellipse cx="24" cy="40" rx="6" ry="1.8" fill="#be2848" opacity="0.2" />
      <path
        d="M24 40C24 40 37 27.5 37 18A13 13 0 0 0 11 18C11 27.5 24 40 24 40Z"
        fill={`url(#${g})`}
      />
      <circle cx="24" cy="18" r="5" fill="#fff" />
    </Svg>
  );
}

function MailIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#5b9bff" to="#2a5db0" />
      </defs>
      <ellipse cx="24" cy="42" rx="17" ry="2" fill="#2a5db0" opacity="0.15" />
      <rect x="5" y="11" width="38" height="28" rx="5" fill={`url(#${g})`} />
      <path
        d="M7 14L24 27L41 14"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="39" cy="11" r="5" fill="#ff5a8a" stroke="#fff" strokeWidth="2" />
    </Svg>
  );
}

function CameraIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#8d7f8b" to="#4f414d" />
      </defs>
      <ellipse cx="24" cy="42" rx="17" ry="2" fill="#4f414d" opacity="0.15" />
      <path d="M17 11L19.5 7H28.5L31 11Z" fill="#4f414d" />
      <rect x="5" y="11" width="38" height="28" rx="6" fill={`url(#${g})`} />
      <circle cx="24" cy="25" r="9" fill="#fff" />
      <circle cx="24" cy="25" r="6" fill="#5b9bff" />
      <circle cx="22" cy="23" r="2" fill="#dbe7fd" />
      <circle cx="37" cy="16.5" r="1.8" fill="#ffd96b" />
    </Svg>
  );
}

function PhotoIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#45c693" to="#12805c" />
      </defs>
      <rect x="6.2" y="9.6" width="36" height="30" rx="5" fill="#12805c" opacity="0.15" />
      <rect x="5" y="8" width="36" height="30" rx="5" fill="#fff" />
      <path d="M9 34L18 22L25 30L30 24L37 34Z" fill={`url(#${g})`} />
      <circle cx="31" cy="16" r="3.5" fill="#ffc53d" />
    </Svg>
  );
}

function TrashIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#ff7a96" to="#be2848" />
      </defs>
      <ellipse cx="24" cy="43" rx="12" ry="2" fill="#be2848" opacity="0.15" />
      <rect x="19" y="5" width="10" height="5" rx="2" fill="#7a1a30" />
      <rect x="7" y="9" width="34" height="5" rx="2.5" fill="#7a1a30" />
      <path
        d="M10 14H38L35.5 39A3.5 3.5 0 0 1 32 42H16A3.5 3.5 0 0 1 12.5 39Z"
        fill={`url(#${g})`}
      />
      <path
        d="M19 20V35M24 20V35M29 20V35"
        stroke="#fff"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.85"
      />
    </Svg>
  );
}

function RocketIcon({ size }: { size: number }) {
  const [g, f] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#ffa36b" to="#d0570f" diag />
        <Grad id={f} from="#ffd96b" to="#f0a020" />
      </defs>
      <path d="M14 34C10 36 8 42 8 42S14 40 16 36Z" fill={`url(#${f})`} />
      <path d="M13 28L7 27L13 20H19Z" fill="#d0570f" />
      <path d="M22 37L23 43L30 37V31Z" fill="#d0570f" />
      <path d="M17 33L15 31C19 19 28 8 42 6C40 20 29 29 17 33Z" fill="#fff" />
      <path d="M42 6C40 20 29 29 17 33L15.5 31.5C26 25 34 17 42 6Z" fill={`url(#${g})`} />
      <circle cx="31" cy="17" r="4" fill="#5b9bff" stroke="#dbe7fd" strokeWidth="1.6" />
    </Svg>
  );
}

function MealIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#ffa36b" to="#d0570f" />
      </defs>
      <ellipse cx="24" cy="31" rx="19" ry="8" fill="#d0570f" opacity="0.15" />
      <path d="M5 26H43A19 13 0 0 1 5 26Z" fill="#fff" />
      <path d="M8 26H40A16 10 0 0 1 8 26Z" fill="#fde0cf" />
      <path d="M11 26C11 18 17 13 24 13S37 18 37 26Z" fill={`url(#${g})`} />
      <circle cx="18" cy="20" r="2" fill="#ffd96b" />
      <circle cx="27" cy="18" r="1.8" fill="#45c693" />
      <circle cx="30" cy="22.5" r="1.6" fill="#ffd96b" />
      <path
        d="M17 9C17 6.5 19 6.5 19 4M24 9C24 6.5 26 6.5 26 4M31 9C31 6.5 33 6.5 33 4"
        stroke="#d0570f"
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.5"
      />
    </Svg>
  );
}

function PackageIcon({ size }: { size: number }) {
  const [g, t] = useIds(2);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#f6c26b" to="#c98a2a" />
        <Grad id={t} from="#ffe0a3" to="#f0b45a" />
      </defs>
      <ellipse cx="24" cy="43" rx="16" ry="2" fill="#c98a2a" opacity="0.15" />
      <path d="M24 6L41 14V33L24 41L7 33V14Z" fill={`url(#${g})`} />
      <path d="M24 6L41 14L24 22L7 14Z" fill={`url(#${t})`} />
      <path d="M24 22V41" stroke="#a86f1c" strokeWidth="1.4" opacity="0.5" />
      <path
        d="M15.5 10L32.5 18V25"
        stroke="#fff"
        strokeWidth="3"
        strokeLinejoin="round"
        opacity="0.85"
      />
    </Svg>
  );
}

function StoreIcon({ size }: { size: number }) {
  const [g] = useIds(1);
  return (
    <Svg size={size}>
      <defs>
        <Grad id={g} from="#3fc0ba" to="#0c7472" />
      </defs>
      <ellipse cx="24" cy="43" rx="17" ry="2" fill="#0c7472" opacity="0.15" />
      <rect x="8" y="18" width="32" height="23" rx="2" fill="#fff" />
      <rect x="20" y="28" width="8" height="13" rx="1.5" fill="#0c7472" />
      <rect x="11.5" y="23" width="6" height="6" rx="1.2" fill="#d2efed" />
      <rect x="30.5" y="23" width="6" height="6" rx="1.2" fill="#d2efed" />
      <path
        d="M8 7H40L44 17A5 5 0 0 1 34 17A5 5 0 0 1 24 17A5 5 0 0 1 14 17A5 5 0 0 1 4 17Z"
        fill={`url(#${g})`}
      />
      <path d="M14 17L16 7M24 17V7M34 17L32 7" stroke="#fff" strokeWidth="1.6" opacity="0.6" />
    </Svg>
  );
}

const ICONS: Record<IllustratedKey, (p: { size: number }) => ReactNode> = {
  leave: LeaveIcon,
  overtime: OvertimeIcon,
  reimburse: ReimburseIcon,
  payslip: PayslipIcon,
  cashAdvance: CashAdvanceIcon,
  schedule: ScheduleIcon,
  correction: CorrectionIcon,
  all: AllIcon,
  requests: RequestsIcon,
  payday: PaydayIcon,
  team: TeamIcon,
  shift: ShiftIcon,
  dataChange: DataChangeIcon,
  resign: ResignIcon,
  loan: LoanIcon,
  clock: ClockInIcon,
  history: HistoryIcon,
  assigned: AssignedIcon,
  announcements: AnnouncementsIcon,
  calendar: CalendarIcon,
  colleagues: ColleaguesIcon,
  org: OrgIcon,
  approvals: ApprovalsIcon,
  teamCalendar: TeamCalendarIcon,
  sick: SickIcon,
  menstrual: MenstrualIcon,
  marriage: MarriageIcon,
  medical: MedicalIcon,
  optical: OpticalIcon,
  dental: DentalIcon,
  transport: TransportIcon,
  phone: PhoneIcon,
  trip: TripIcon,
  maternity: MaternityIcon,
  miscarriage: MiscarriageIcon,
  paternity: PaternityIcon,
  ceremony: CeremonyIcon,
  bereavement: BereavementIcon,
  hajj: HajjIcon,
  unpaid: UnpaidIcon,
  tax: TaxIcon,
  task: TaskIcon,
  profile: ProfileIcon,
  job: JobIcon,
  family: FamilyIcon,
  education: EducationIcon,
  emergency: EmergencyIcon,
  bank: BankIcon,
  documents: DocumentsIcon,
  warning: WarningIcon,
  settings: SettingsIcon,
  help: HelpIcon,
  search: SearchIcon,
  shield: ShieldIcon,
  celebrate: CelebrateIcon,
  cancel: CancelIcon,
  signOut: SignOutIcon,
  language: LanguageIcon,
  lock: LockIcon,
  faceId: FaceIdIcon,
  location: LocationIcon,
  mail: MailIcon,
  camera: CameraIcon,
  photo: PhotoIcon,
  trash: TrashIcon,
  rocket: RocketIcon,
  meal: MealIcon,
  package: PackageIcon,
  store: StoreIcon,
};

export function IllustratedIcon({ name, size = 36 }: { name: IllustratedKey; size?: number }) {
  const Icon = ICONS[name];
  return <Icon size={size} />;
}

/** The icon on its tinted circle, with an optional badge ("Baru"). */
export function IllustratedTile({
  name,
  size = 60,
  badge,
  className,
}: {
  name: IllustratedKey;
  size?: number;
  badge?: string;
  className?: string;
}) {
  const [from, to] = ILLUSTRATED_TINT[name];
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-full",
        className,
      )}
      style={{
        width: size,
        height: size,
        background: `linear-gradient(180deg, ${from}, ${to})`,
        boxShadow: "inset 0 1px 0 rgb(255 255 255 / 0.9)",
      }}
    >
      <IllustratedIcon name={name} size={Math.round(size * 0.62)} />
      {badge && (
        <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-app-magenta px-2 py-[1px] text-[11px] leading-4 font-bold whitespace-nowrap text-white ring-2 ring-white">
          {badge}
        </span>
      )}
    </span>
  );
}
