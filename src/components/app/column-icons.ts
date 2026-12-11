/**
 * The small icon before a table column's title. Picked from the header text
 * so every table gets one without each page listing them; a column can set
 * its own (or `null` for none).
 */
import {
  AlignLeft,
  BriefcaseBusiness,
  Building2,
  Calendar,
  CalendarCheck,
  CircleDot,
  Clock3,
  FileText,
  Globe,
  Hash,
  Landmark,
  Mail,
  MapPin,
  MessageSquare,
  Monitor,
  Percent,
  Phone,
  Send,
  ShieldCheck,
  Tag,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

const RULES: [RegExp, LucideIcon][] = [
  [
    /^(employee id|nik|id|no\.?|number|request|ticket|run|thr run|reference|next number|transaction id|request id)$/i,
    Hash,
  ],
  [
    /^(employee|employee name|user|assignee|approver|manager|requester|created by|reported by|assigned to|admin|project admin|candidate|swap with|delegate)$/i,
    UserRound,
  ],
  [/^(employees|members|people|headcount|respondents|new joiners?|participants)$/i, Users],
  [/^(status|employment status|result|stage|state)$/i, CircleDot],
  [/^(site|location|branch|work location|address|birth place|joins at|leaves from)$/i, MapPin],
  [/^(position|job position|job level|level|role|job|grade)$/i, BriefcaseBusiness],
  [/^(department|company|entity|organization)$/i, Building2],
  [/^(type|category|categories|policy|method|benefit|kind|day type|channel|source)$/i, Tag],
  [
    /(amount|pay$|net pay|gross|cost|wage|salary|taxable|pph|thr|total thr|reimbursement|allowance|deduction|bpjs|loan|balance due|outstanding)/i,
    Wallet,
  ],
  [
    /(date|submitted|added|join|last day|period|valid until|start|deadline|due|ends?$|edited|when|created|month|week|day$|dates)/i,
    Calendar,
  ],
  [/(time|hours|overtime|worked|duration|late|tracked|shift|clock)/i, Clock3],
  [/^(attendance|workdays?|present)$/i, CalendarCheck],
  [/(document|template|form|file|letter)/i, FileText],
  [/^(email)$/i, Mail],
  [/^(phone|phone number|mobile phone)$/i, Phone],
  [/^(gender|religion|marital status|ptkp status)$/i, UserRound],
  [/^(device)$/i, Monitor],
  [/^(ip address)$/i, Globe],
  [/(two-factor|security|access)/i, ShieldCheck],
  [/^(bank|account)$/i, Landmark],
  [
    /^(reason|note|notes|description|task|title|issue|detail|details|violation|change)$/i,
    AlignLeft,
  ],
  [/^(responses|answers|comments)$/i, MessageSquare],
  [/^(sent to)$/i, Send],
  [/(share|rate|ratio|%|turnover)/i, Percent],
];

export function columnIcon(header: unknown): LucideIcon | null {
  if (typeof header !== "string" || !header.trim()) return null;
  const h = header.trim();
  for (const [re, icon] of RULES) if (re.test(h)) return icon;
  return null;
}

/** Headers whose cells are an identifier (a request or run number): shown as a strong link-coloured code. */
export function isIdColumn(header: unknown) {
  return (
    typeof header === "string" &&
    /^(request|number|no\.?|ticket|run|reference|id|transaction id|request id)$/i.test(
      header.trim(),
    )
  );
}
