/**
 * Reprimand (Talenta: Employees › Reprimand): type settings, issuing and
 * editing letters, feedback and import. Listing and cancelling live in
 * employees.ts and are shared with the profile and the mobile app.
 */
import { fail, mockRequest, must } from "@/mocks/runtime";
import { employeeById } from "@/mocks/data/employees";
import { parseYmd, ymd } from "@/mocks/dates";
import { reprimands, reprimandStatus, type Reprimand } from "@/mocks/employees/store";
import {
  MAX_REPRIMAND_MONTHS,
  reprimandExtras,
  reprimandTypeByName,
  reprimandTypes,
  type ReprimandEffect,
  type ReprimandExtras,
  type ReprimandTypeDef,
} from "@/mocks/employees/reprimand-types";

export {
  MAX_REPRIMAND_MONTHS,
  NEVER_AFFECTED,
  REPRIMAND_EFFECTS,
  effectInfo,
  escalationOf,
} from "@/mocks/employees/reprimand-types";
export type {
  ReprimandEffect,
  ReprimandExtras,
  ReprimandTypeDef,
} from "@/mocks/employees/reprimand-types";

export const addMonths = (d: string, months: number) => {
  const x = parseYmd(d);
  x.setMonth(x.getMonth() + months);
  return ymd(x);
};

// ── Types ─────────────────────────────────────────────────────────────────

export interface ReprimandTypeRow extends ReprimandTypeDef {
  activeCount: number;
  totalCount: number;
}

export function listReprimandTypes(): Promise<ReprimandTypeRow[]> {
  return mockRequest(() =>
    reprimandTypes.map((t) => {
      const mine = reprimands.filter((r) => r.type === t.name);
      return {
        ...t,
        activeCount: mine.filter((r) => reprimandStatus(r) === "Active").length,
        totalCount: mine.length,
      };
    }),
  );
}

/** Active types for the create form, statutory levels first. */
export function activeReprimandTypes(): ReprimandTypeDef[] {
  return reprimandTypes
    .filter((t) => t.active)
    .sort((a, b) => (a.level ?? 99) - (b.level ?? 99) || a.name.localeCompare(b.name));
}

export function saveReprimandType(input: {
  id?: string;
  name: string;
  description: string;
  months: number;
  effects: ReprimandEffect[];
}): Promise<ReprimandTypeDef> {
  return mockRequest(() => {
    const name = input.name.trim();
    if (!name) fail("Give the type a name.");
    if (
      reprimandTypes.some((t) => t.id !== input.id && t.name.toLowerCase() === name.toLowerCase())
    )
      fail(`A type called ${name} already exists.`);
    if (!Number.isInteger(input.months) || input.months < 1)
      fail("Default duration is at least 1 month.");
    if (input.months > MAX_REPRIMAND_MONTHS)
      fail(`PP 35/2021 caps a warning at ${MAX_REPRIMAND_MONTHS} months.`);
    if (input.id) {
      const t = must(
        reprimandTypes.find((x) => x.id === input.id),
        "Type",
      );
      if (t.name !== name) {
        // Keep existing letters pointing at the renamed type.
        reprimands.filter((r) => r.type === t.name).forEach((r) => (r.type = name));
      }
      Object.assign(t, {
        name,
        description: input.description.trim(),
        months: input.months,
        effects: [...input.effects],
      });
      return t;
    }
    const code =
      name
        .replace(/\(.*?\)/g, "")
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w[0]!.toUpperCase())
        .join("")
        .slice(0, 4) || "RP";
    const t: ReprimandTypeDef = {
      id: `rt-${reprimandTypes.length + 1}-${Date.now()}`,
      name,
      code,
      description: input.description.trim(),
      months: input.months,
      level: null,
      active: true,
      effects: [...input.effects],
    };
    reprimandTypes.push(t);
    return t;
  });
}

export function setReprimandTypeActive(id: string, active: boolean): Promise<void> {
  return mockRequest(() => {
    const t = must(
      reprimandTypes.find((x) => x.id === id),
      "Type",
    );
    t.active = active;
  });
}

/** Talenta: a type is deactivated first, then deleted. */
export function deleteReprimandType(id: string): Promise<void> {
  return mockRequest(() => {
    const t = must(
      reprimandTypes.find((x) => x.id === id),
      "Type",
    );
    if (t.active) fail("Deactivate the type before deleting it.");
    if (t.level !== null) fail("The statutory levels can't be deleted.");
    const used = reprimands.filter((r) => r.type === t.name).length;
    if (used)
      fail(
        `${used} ${used === 1 ? "letter uses" : "letters use"} this type. Keep it deactivated so their history stays readable.`,
      );
    reprimandTypes.splice(reprimandTypes.indexOf(t), 1);
  });
}

// ── Reprimands ────────────────────────────────────────────────────────────

/** The next statutory level after the highest one still active. */
export function suggestedType(employeeId: string): string {
  const levels = reprimands
    .filter((r) => r.employeeId === employeeId && reprimandStatus(r) === "Active")
    .map((r) => reprimandTypeByName(r.type)?.level ?? 0);
  const top = Math.max(0, ...levels);
  const ladder = reprimandTypes
    .filter((t) => t.level !== null && t.active)
    .sort((a, b) => a.level! - b.level!);
  return (ladder.find((t) => t.level! > top) ?? ladder[ladder.length - 1])?.name ?? "SP1";
}

export function activeReprimandsOf(employeeId: string, exceptId?: string): Reprimand[] {
  return reprimands.filter(
    (r) => r.employeeId === employeeId && r.id !== exceptId && reprimandStatus(r) === "Active",
  );
}

export interface ReprimandInput {
  employeeId: string;
  type: string;
  effectiveDate: string;
  endDate: string;
  reason: string;
  notes: string;
  attachmentName?: string;
  notifyManager: boolean;
  notifyApprovers: boolean;
  byId: string;
}

function check(input: Omit<ReprimandInput, "byId">, editing?: Reprimand) {
  const e = must(employeeById(input.employeeId), "Employee");
  if (!editing && !e.active) fail(`${e.fullName} is no longer active.`);
  const t = reprimandTypeByName(input.type);
  if (!t) fail("Choose a reprimand type.");
  if (!t.active && editing?.type !== t.name) fail(`${t.name} is deactivated.`);
  if (!input.reason.trim()) fail("Describe the violation.");
  if (!input.effectiveDate || !input.endDate) fail("Set the effective and end dates.");
  if (input.endDate <= input.effectiveDate) fail("End date must be after the effective date.");
  if (input.endDate > addMonths(input.effectiveDate, MAX_REPRIMAND_MONTHS))
    fail(`A warning can be valid for at most ${MAX_REPRIMAND_MONTHS} months (PP 35/2021).`);
  return t;
}

function nextNumber(code: string, effectiveDate: string) {
  const prefix = `${code}/${effectiveDate.slice(0, 4)}/${effectiveDate.slice(5, 7)}/`;
  const n = reprimands.filter((r) => r.number.startsWith(`${code}/`)).length + 31;
  return `${prefix}${String(n).padStart(4, "0")}`;
}

export function issueReprimand(input: ReprimandInput): Promise<Reprimand> {
  return mockRequest(() => {
    const t = check(input);
    const r: Reprimand = {
      id: `sp-${Date.now()}-${Math.round(Math.random() * 1e4)}`,
      number: nextNumber(t.code, input.effectiveDate),
      employeeId: input.employeeId,
      type: t.name,
      reason: input.reason.trim(),
      notes: input.notes.trim(),
      effectiveDate: input.effectiveDate,
      endDate: input.endDate,
      issuedById: input.byId,
      issuedAt: new Date().toISOString(),
      cancelled: false,
    };
    reprimands.push(r);
    reprimandExtras.set(r.id, {
      attachmentName: input.attachmentName,
      notifyManager: input.notifyManager,
      notifyApprovers: input.notifyApprovers,
    });
    return r;
  });
}

/** Talenta allows editing while the reprimand is active. */
export function updateReprimand(id: string, input: ReprimandInput): Promise<Reprimand> {
  return mockRequest(() => {
    const r = must(
      reprimands.find((x) => x.id === id),
      "Reprimand",
    );
    if (reprimandStatus(r) !== "Active") fail("Only active reprimands can be edited.");
    check(input, r);
    Object.assign(r, {
      type: input.type,
      reason: input.reason.trim(),
      notes: input.notes.trim(),
      effectiveDate: input.effectiveDate,
      endDate: input.endDate,
    });
    const x = reprimandExtras.get(id) ?? {};
    reprimandExtras.set(id, {
      ...x,
      attachmentName: input.attachmentName ?? x.attachmentName,
      notifyManager: input.notifyManager,
      notifyApprovers: input.notifyApprovers,
      editedAt: new Date().toISOString(),
      editedById: input.byId,
    });
    return r;
  });
}

export function setReprimandFeedback(id: string, text: string, byId: string): Promise<void> {
  return mockRequest(() => {
    must(
      reprimands.find((x) => x.id === id),
      "Reprimand",
    );
    const x = reprimandExtras.get(id) ?? {};
    reprimandExtras.set(id, {
      ...x,
      feedback: text.trim() ? { text: text.trim(), byId, at: new Date().toISOString() } : undefined,
    });
  });
}

export function reprimandExtrasOf(id: string): ReprimandExtras {
  return reprimandExtras.get(id) ?? {};
}

/** Import keeps going past bad rows; the flow already filtered them out. */
export async function importReprimands(items: ReprimandInput[]): Promise<number> {
  let n = 0;
  for (const it of items) {
    await issueReprimand(it);
    n += 1;
  }
  return n;
}
