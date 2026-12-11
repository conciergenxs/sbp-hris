/**
 * New joiners who signed and start in January. Their employee record exists
 * already (as when Recruitment creates the profile from a signed offer), so
 * HR can prepare onboarding before day one. Starting next month keeps this
 * month's payroll and attendance untouched.
 */
import { employees, type Employee } from "@/mocks/data/employees";
import { branchById, entityById } from "@/mocks/data/company";
import { createRng } from "@/mocks/rng";
import { addDays, parseYmd, today, ymd } from "@/mocks/dates";

interface Spec {
  first: string;
  last: string;
  gender: Employee["gender"];
  positionId: string;
  branchId: string;
  /** Days from the first working Monday of next month. */
  offset: number;
  status: Employee["status"];
  birth: string;
  birthPlace: string;
}

const SPECS: Spec[] = [
  {
    first: "Rizky",
    last: "Aditya",
    gender: "Male",
    positionId: "pos-operator",
    branchId: "br-cikupa",
    offset: 0,
    status: "Contract",
    birth: "2003-04-17",
    birthPlace: "Tangerang",
  },
  {
    first: "Dinda",
    last: "Maharani",
    gender: "Female",
    positionId: "pos-qc",
    branchId: "br-cikupa",
    offset: 0,
    status: "Contract",
    birth: "2001-09-02",
    birthPlace: "Serang",
  },
  {
    first: "Fajar",
    last: "Nugraha",
    gender: "Male",
    positionId: "pos-picker",
    branchId: "br-kapuk",
    offset: 7,
    status: "Contract",
    birth: "2002-01-25",
    birthPlace: "Jakarta",
  },
  {
    first: "Sekar",
    last: "Ayuningtyas",
    gender: "Female",
    positionId: "pos-ecom-spec",
    branchId: "br-asemka",
    offset: 14,
    status: "Probation",
    birth: "1999-11-08",
    birthPlace: "Yogyakarta",
  },
];

function firstMondayNextMonth(): Date {
  const t = today();
  const d = new Date(t.getFullYear(), t.getMonth() + 1, 1);
  while (d.getDay() !== 1) d.setDate(d.getDate() + 1);
  return d;
}

function nextId(prefix: string) {
  const max = employees
    .filter((e) => e.employeeId.startsWith(prefix + "-"))
    .reduce((m, e) => Math.max(m, Number(e.employeeId.split("-")[1]) || 0), 0);
  return `${prefix}-${String(max + 1).padStart(4, "0")}`;
}

/** Employee ids of the pre-joiners, in start order. */
export const preJoinerIds: string[] = [];

function seed() {
  const r = createRng(1_01_2027);
  const start = firstMondayNextMonth();
  for (const [i, s] of SPECS.entries()) {
    const br = branchById(s.branchId);
    const like =
      employees.find(
        (e) => e.active && e.positionId === s.positionId && e.branchId === s.branchId,
      ) ?? employees.find((e) => e.active && e.positionId === s.positionId);
    if (!br || !like) continue;
    const prefix = entityById(br.entityId)?.employeeIdPrefix ?? "SBP";
    const join = ymd(addDays(start, s.offset));
    const end = ymd(addDays(parseYmd(join), s.status === "Probation" ? 90 : 364));
    const fullName = `${s.first} ${s.last}`;
    const email = `${s.first}.${s.last}`.toLowerCase() + "@gmail.com";
    const e: Employee = {
      ...structuredClone(like),
      id: `emp-pre-${i + 1}`,
      employeeId: nextId(prefix),
      firstName: s.first,
      lastName: s.last,
      fullName,
      gender: s.gender,
      email,
      phone: `08${r.digits(10)}`,
      birthPlace: s.birthPlace,
      birthDate: s.birth,
      maritalStatus: "Single",
      children: 0,
      ptkp: "TK/0",
      nik: `36${r.digits(14)}`,
      npwp: "",
      entityId: br.entityId,
      branchId: br.id,
      city: br.city,
      status: s.status,
      joinDate: join,
      contractEnd: s.status === "Probation" ? null : end,
      probationEnd: s.status === "Probation" ? end : null,
      bank: { name: "BCA", accountNumber: r.digits(10), accountHolder: fullName.toUpperCase() },
      bpjsKesehatan: "",
      bpjsKetenagakerjaan: "",
      emergencyContact: { name: `Ibu ${s.last}`, relation: "Parent", phone: `08${r.digits(10)}` },
      active: true,
      resignDate: null,
      resignReason: null,
      avatarHue: r.int(0, 359),
    };
    employees.push(e);
    preJoinerIds.push(e.id);
  }
}
seed();
