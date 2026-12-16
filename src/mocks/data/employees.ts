/**
 * The SBP Group workforce, about 400 people across 5 sites. Generated
 * deterministically: the same roster on every load. Key people (HR, payroll,
 * managers who appear in approval chains) are fixed by hand at the top.
 */
import { createRng } from "@/mocks/rng";
import { addDays, day, parseYmd, today, ymd } from "@/mocks/dates";
import {
  branchById,
  branches,
  entityById,
  jobLevels,
  jobPositions,
  levelById,
  positionById,
  type EmploymentStatus,
} from "@/mocks/data/company";

export type Gender = "Male" | "Female";
export type MaritalStatus = "Single" | "Married" | "Divorced" | "Widowed";
export type Ptkp = "TK/0" | "TK/1" | "TK/2" | "TK/3" | "K/0" | "K/1" | "K/2" | "K/3";

export interface Employee {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  fullName: string;
  gender: Gender;
  /** Work email: the ESS username. */
  email: string;
  /** Where the ESS invitation went before their work mailbox existed. */
  personalEmail?: string;
  phone: string;
  birthPlace: string;
  birthDate: string;
  maritalStatus: MaritalStatus;
  children: number;
  religion: string;
  bloodType: string;
  nik: string;
  npwp: string;
  ptkp: Ptkp;
  address: string;
  city: string;
  entityId: string;
  branchId: string;
  departmentId: string;
  positionId: string;
  levelId: string;
  grade: string;
  status: EmploymentStatus;
  joinDate: string;
  contractEnd: string | null;
  probationEnd: string | null;
  managerId: string | null;
  scheduleId: ScheduleId;
  basicSalary: number;
  bank: { name: string; accountNumber: string; accountHolder: string };
  bpjsKesehatan: string;
  bpjsKetenagakerjaan: string;
  education: { level: string; institution: string; major: string };
  emergencyContact: { name: string; relation: string; phone: string };
  active: boolean;
  resignDate: string | null;
  resignReason: string | null;
  avatarHue: number;
}

/**
 * Work schedule patterns, by id and name. HR can add patterns and rename
 * them (Time › Schedules › Settings); the Time module holds their cycles.
 */
export type ScheduleId = string;

export const SCHEDULES: { id: ScheduleId; name: string; active: boolean }[] = [
  { id: "sch-office", name: "Normal shift (Mon–Fri)", active: true },
  { id: "sch-morning", name: "Morning shift (Mon–Fri)", active: true },
  { id: "sch-afternoon", name: "Afternoon shift (Mon–Fri)", active: true },
  { id: "sch-night", name: "Night shift (Mon–Fri)", active: true },
  { id: "sch-rotate", name: "3-shift rotation (weekly)", active: true },
];

/**
 * Salaries are paid by KlikBCA Bisnis Multi Payroll, BCA to BCA, so every
 * employee's salary account is at BCA (10-digit account number).
 */
export const SALARY_BANK = "BCA";
export const isBcaAccount = (n: string) => /^\d{10}$/.test(n);

/** Patterns that can be picked for an employee. */
export const activeSchedules = () => SCHEDULES.filter((s) => s.active);

const rng = createRng(20261206);

const MALE = [
  "Agus",
  "Andi",
  "Ahmad",
  "Arif",
  "Bayu",
  "Budi",
  "Dedi",
  "Dimas",
  "Eko",
  "Fajar",
  "Hadi",
  "Iwan",
  "Joko",
  "Rizki",
  "Rudi",
  "Slamet",
  "Taufik",
  "Wahyu",
  "Yusuf",
  "Irfan",
  "Ilham",
  "Reza",
  "Rian",
  "Sandi",
  "Teguh",
  "Yoga",
  "Aditya",
  "Bagas",
  "Doni",
  "Fikri",
  "Galang",
  "Haris",
  "Indra",
  "Lukman",
  "Mulyadi",
  "Nanang",
  "Oki",
  "Rendi",
  "Suryadi",
  "Toni",
  "Wawan",
  "Zaki",
  "Asep",
  "Ujang",
  "Dadang",
  "Fauzi",
  "Hendri",
  "Imam",
  "Jaka",
  "Kiki",
  "Rahmat",
  "Satria",
  "Yudi",
  "Rizal",
  "Ardi",
  "Gilang",
];
const FEMALE = [
  "Ani",
  "Ayu",
  "Dewi",
  "Dian",
  "Eka",
  "Fitri",
  "Indah",
  "Lia",
  "Maya",
  "Nur",
  "Novi",
  "Putri",
  "Ratna",
  "Sari",
  "Siti",
  "Sri",
  "Tika",
  "Wulan",
  "Yuni",
  "Anisa",
  "Citra",
  "Desi",
  "Endah",
  "Fani",
  "Intan",
  "Linda",
  "Mega",
  "Nadia",
  "Nining",
  "Puspita",
  "Rahma",
  "Rini",
  "Septi",
  "Tuti",
  "Umi",
  "Vina",
  "Winda",
  "Yanti",
  "Euis",
  "Neneng",
  "Siska",
  "Ika",
  "Lilis",
  "Mira",
  "Rosa",
  "Hana",
  "Dina",
  "Ela",
  "Kurnia",
  "Nita",
  "Oktavia",
  "Reni",
  "Susi",
  "Wati",
  "Yeni",
];
const LAST = [
  "Saputra",
  "Pratama",
  "Setiawan",
  "Hidayat",
  "Kurniawan",
  "Nugroho",
  "Santoso",
  "Rahman",
  "Hakim",
  "Firmansyah",
  "Ramadhan",
  "Syahputra",
  "Hasan",
  "Sulistyo",
  "Purnomo",
  "Wibowo",
  "Utami",
  "Lestari",
  "Rahayu",
  "Permata",
  "Anggraini",
  "Puspitasari",
  "Maharani",
  "Safitri",
  "Kusuma",
  "Siregar",
  "Nasution",
  "Simanjuntak",
  "Harahap",
  "Manurung",
  "Suherman",
  "Sukmawati",
  "Ramdani",
  "Hermawan",
  "Fauziah",
  "Kartika",
  "Wahyuni",
  "Susanti",
  "Hutapea",
];
const CHINESE_FIRST_M = [
  "Kevin",
  "Steven",
  "Hartono",
  "Teddy",
  "Rudy",
  "Andrew",
  "Felix",
  "Wilson",
  "Jonathan",
  "Hendrik",
];
const CHINESE_FIRST_F = [
  "Melisa",
  "Clarissa",
  "Vivian",
  "Jessica",
  "Fransiska",
  "Cynthia",
  "Stephanie",
  "Grace",
  "Natalia",
  "Olivia",
];
const CHINESE_LAST = [
  "Tanoto",
  "Halim",
  "Lim",
  "Tan",
  "Wijaya",
  "Gunawan",
  "Susanto",
  "Hartanto",
  "Salim",
  "Tjandra",
  "Liem",
  "Kosasih",
  "Sugiarto",
];

const AREAS: Record<string, string[]> = {
  "br-asemka": [
    "Tambora",
    "Grogol Petamburan",
    "Tanjung Duren",
    "Cengkareng",
    "Kebon Jeruk",
    "Pademangan",
    "Taman Sari",
  ],
  "br-kapuk": ["Tambora", "Pinangsia", "Glodok", "Taman Sari", "Jembatan Lima"],
  "br-cikupa": ["Kosambi", "Dadap", "Teluknaga", "Salembaran", "Sepatan", "Pakuhaji"],
  "br-kalideres": ["Penjaringan", "Kamal Muara", "Kapuk Muara", "Pejagalan", "Pluit"],
  "br-cikarang": ["Pakuhaji", "Teluknaga", "Kosambi", "Sepatan", "Mauk"],
};
const BIRTHPLACES = [
  "Jakarta",
  "Tangerang",
  "Bekasi",
  "Bandung",
  "Serang",
  "Brebes",
  "Cirebon",
  "Semarang",
  "Kuningan",
  "Garut",
  "Tegal",
  "Medan",
  "Lampung",
  "Surabaya",
  "Solo",
  "Pekalongan",
];
const STREETS = [
  "Jl. Melati",
  "Jl. Kenanga",
  "Jl. Mawar",
  "Jl. Flamboyan",
  "Jl. Anggrek",
  "Jl. Cempaka",
  "Jl. Dahlia",
  "Jl. Raya",
  "Jl. Masjid",
  "Gg. Haji",
];

/** Site headcount plan: [positionId, count]. */
const PLAN: Record<string, [string, number][]> = {
  "br-asemka": [
    ["pos-ceo", 1],
    ["pos-dir-ops", 1],
    ["pos-dir-com", 1],
    ["pos-fin-mgr", 1],
    ["pos-fin-spv", 1],
    ["pos-tax", 1],
    ["pos-ar", 2],
    ["pos-ap", 2],
    ["pos-cashier", 1],
    ["pos-hc-mgr", 1],
    ["pos-payroll-spv", 1],
    ["pos-recruiter", 1],
    ["pos-hr-staff", 2],
    ["pos-ga-spv", 1],
    ["pos-ga-staff", 2],
    ["pos-driver", 3],
    ["pos-it-mgr", 1],
    ["pos-it-sys", 1],
    ["pos-it-sup", 2],
    ["pos-sales-mgr", 1],
    ["pos-sales-spv", 2],
    ["pos-sales-exec", 6],
    ["pos-sales-admin", 2],
    ["pos-ecom-mgr", 1],
    ["pos-ecom-spec", 4],
    ["pos-ecom-cs", 4],
    ["pos-live", 3],
    ["pos-mkt-mgr", 1],
    ["pos-content", 2],
    ["pos-graphic", 2],
    ["pos-md-mgr", 1],
    ["pos-designer", 2],
    ["pos-merch", 3],
    ["pos-pur-spv", 1],
    ["pos-buyer", 2],
  ],
  "br-kapuk": [
    ["pos-wh-mgr", 1],
    ["pos-wh-spv", 2],
    ["pos-wh-admin", 4],
    ["pos-picker", 30],
    ["pos-forklift", 4],
    ["pos-log-spv", 1],
    ["pos-dispatch", 5],
    ["pos-driver", 4],
    ["pos-ga-staff", 1],
    ["pos-hr-staff", 1],
  ],
  "br-cikupa": [
    ["pos-gm-plant", 1],
    ["pos-prod-mgr", 1],
    ["pos-prod-spv", 4],
    ["pos-line-lead", 8],
    ["pos-operator", 48],
    ["pos-plating", 20],
    ["pos-assembly", 30],
    ["pos-ppic-spv", 1],
    ["pos-ppic", 3],
    ["pos-qc-spv", 1],
    ["pos-qc", 12],
    ["pos-mnt", 4],
    ["pos-wh-spv", 1],
    ["pos-wh-admin", 2],
    ["pos-picker", 8],
    ["pos-hr-spv", 1],
    ["pos-hr-staff", 2],
    ["pos-ga-staff", 2],
    ["pos-ap", 1],
    ["pos-cashier", 1],
    ["pos-designer", 2],
    ["pos-merch", 1],
    ["pos-buyer", 2],
  ],
  "br-kalideres": [
    ["pos-prod-spv", 1],
    ["pos-line-lead", 2],
    ["pos-operator", 14],
    ["pos-assembly", 8],
    ["pos-qc", 2],
    ["pos-designer", 1],
    ["pos-merch", 1],
    ["pos-sales-exec", 3],
    ["pos-sales-admin", 1],
    ["pos-wh-admin", 1],
    ["pos-picker", 3],
    ["pos-hr-staff", 1],
    ["pos-ap", 1],
  ],
  "br-cikarang": [
    ["pos-prod-mgr", 1],
    ["pos-prod-spv", 2],
    ["pos-line-lead", 4],
    ["pos-sewing", 36],
    ["pos-operator", 10],
    ["pos-ppic-spv", 1],
    ["pos-ppic", 2],
    ["pos-qc-spv", 1],
    ["pos-qc", 6],
    ["pos-mnt", 2],
    ["pos-wh-spv", 1],
    ["pos-picker", 5],
    ["pos-hr-spv", 1],
    ["pos-hr-staff", 1],
    ["pos-buyer", 1],
    ["pos-ar", 1],
  ],
};

/** People who must exist with these names (approvers, HR, the login users). */
const FIXED: Record<string, { first: string; last: string; gender: Gender; chinese?: boolean }[]> =
  {
    "br-asemka|pos-ceo": [{ first: "Hartono", last: "Wijaya", gender: "Male", chinese: true }],
    "br-asemka|pos-dir-ops": [{ first: "Lukman", last: "Hakim", gender: "Male" }],
    "br-asemka|pos-dir-com": [
      { first: "Fransiska", last: "Halim", gender: "Female", chinese: true },
    ],
    "br-asemka|pos-fin-mgr": [{ first: "Steven", last: "Tanoto", gender: "Male", chinese: true }],
    "br-asemka|pos-hc-mgr": [{ first: "Rina", last: "Kartika", gender: "Female" }],
    "br-asemka|pos-payroll-spv": [{ first: "Dewi", last: "Lestari", gender: "Female" }],
    "br-asemka|pos-recruiter": [{ first: "Nabila", last: "Putri", gender: "Female" }],
    "br-asemka|pos-it-mgr": [{ first: "Kevin", last: "Pratama", gender: "Male", chinese: true }],
    "br-asemka|pos-sales-mgr": [
      { first: "Melisa", last: "Anggraini", gender: "Female", chinese: true },
    ],
    "br-asemka|pos-ecom-mgr": [
      { first: "Clarissa", last: "Wibowo", gender: "Female", chinese: true },
    ],
    "br-asemka|pos-mkt-mgr": [{ first: "Jessica", last: "Lim", gender: "Female", chinese: true }],
    "br-asemka|pos-md-mgr": [{ first: "Vivian", last: "Susanto", gender: "Female", chinese: true }],
    "br-kapuk|pos-wh-mgr": [{ first: "Bambang", last: "Kurniawan", gender: "Male" }],
    "br-cikupa|pos-gm-plant": [{ first: "Teddy", last: "Gunawan", gender: "Male", chinese: true }],
    "br-cikupa|pos-prod-mgr": [{ first: "Hendra", last: "Saputra", gender: "Male" }],
    "br-cikupa|pos-hr-spv": [{ first: "Agus", last: "Setiawan", gender: "Male" }],
    "br-cikupa|pos-qc-spv": [{ first: "Sri", last: "Wahyuni", gender: "Female" }],
    "br-cikarang|pos-prod-mgr": [
      { first: "Rudy", last: "Hartanto", gender: "Male", chinese: true },
    ],
    "br-cikarang|pos-hr-spv": [{ first: "Yuliani", last: "Rahayu", gender: "Female" }],
    "br-kalideres|pos-prod-spv": [{ first: "Wahyu", last: "Nugroho", gender: "Male" }],
  };

const FEMALE_HEAVY = new Set([
  "pos-assembly",
  "pos-plating",
  "pos-sewing",
  "pos-qc",
  "pos-ecom-cs",
  "pos-live",
  "pos-sales-admin",
  "pos-cashier",
  "pos-designer",
  "pos-merch",
]);
const MALE_HEAVY = new Set([
  "pos-picker",
  "pos-forklift",
  "pos-driver",
  "pos-mnt",
  "pos-dispatch",
  "pos-it-sup",
]);

const usedNames = new Set<string>();

function makeName(positionId: string, levelRank: number) {
  const femaleP = FEMALE_HEAVY.has(positionId) ? 0.8 : MALE_HEAVY.has(positionId) ? 0.08 : 0.5;
  const gender: Gender = rng.chance(femaleP) ? "Female" : "Male";
  const chinese = levelRank <= 6 && rng.chance(0.22);
  for (let tries = 0; tries < 40; tries++) {
    const first = chinese
      ? rng.pick(gender === "Male" ? CHINESE_FIRST_M : CHINESE_FIRST_F)
      : rng.pick(gender === "Male" ? MALE : FEMALE);
    const single = !chinese && levelRank >= 8 && rng.chance(0.18);
    const last = single ? "" : chinese ? rng.pick(CHINESE_LAST) : rng.pick(LAST);
    const key = `${first} ${last}`;
    if (!usedNames.has(key)) {
      usedNames.add(key);
      return { first, last, gender };
    }
  }
  const first = rng.pick(gender === "Male" ? MALE : FEMALE);
  const last = `${rng.pick(LAST)} ${rng.pick(LAST)}`;
  usedNames.add(`${first} ${last}`);
  return { first, last, gender };
}

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z]/g, "");
}

function ptkpOf(marital: MaritalStatus, children: number): Ptkp {
  const k = Math.min(children, 3);
  return (marital === "Married" ? `K/${k}` : `TK/${marital === "Single" ? 0 : k}`) as Ptkp;
}

const EDU_UNI = [
  "Universitas Tarumanagara",
  "Universitas Bina Nusantara",
  "Universitas Trisakti",
  "Universitas Indonesia",
  "Universitas Pelita Harapan",
  "Universitas Mercu Buana",
  "Universitas Gunadarma",
  "Politeknik Negeri Jakarta",
  "Universitas Padjadjaran",
  "Universitas Atma Jaya",
];
const EDU_MAJOR: Record<string, string> = {
  "dep-fin": "Accounting",
  "dep-hc": "Psychology",
  "dep-ga": "Management",
  "dep-it": "Information Systems",
  "dep-sales": "Management",
  "dep-ecom": "Business Administration",
  "dep-mkt": "Visual Communication Design",
  "dep-md": "Fashion Design",
  "dep-pur": "Management",
  "dep-prod": "Industrial Engineering",
  "dep-ppic": "Industrial Engineering",
  "dep-qc": "Industrial Engineering",
  "dep-mnt": "Mechanical Engineering",
  "dep-wh": "Logistics Management",
  "dep-log": "Logistics Management",
  "dep-bod": "Business Administration",
};

const RESIGN_REASONS = [
  "Better offer elsewhere",
  "Continuing education",
  "Family relocation",
  "Health reasons",
  "Contract not renewed",
  "Career change",
];

const seqByEntity: Record<string, number> = {};

function build(): Employee[] {
  const out: Employee[] = [];
  const t = today();
  for (const branch of branches) {
    const plan = PLAN[branch.id] ?? [];
    for (const [positionId, count] of plan) {
      const position = positionById(positionId)!;
      const level = levelById(position.levelId)!;
      for (let i = 0; i < count; i++) {
        const fixed = FIXED[`${branch.id}|${positionId}`]?.[i];
        const nm = fixed ?? makeName(positionId, level.rank);
        if (fixed) usedNames.add(`${fixed.first} ${fixed.last}`);
        const prefix = entityById(branch.entityId)?.employeeIdPrefix ?? "SBP";
        seqByEntity[prefix] = (seqByEntity[prefix] ?? 0) + 1;

        // Tenure: seniors have been around longer.
        const maxYears = level.rank <= 3 ? 16 : level.rank <= 5 ? 12 : level.rank <= 7 ? 8 : 6;
        const minDays = level.rank <= 3 ? 700 : 20;
        const tenureDays = rng.int(minDays, maxYears * 365);
        const joinDate = ymd(addDays(t, -tenureDays));

        let status: EmploymentStatus;
        if (level.rank <= 5) status = "Permanent";
        else if (tenureDays < 92) status = "Probation";
        else if (level.rank >= 8)
          status = rng.weighted([
            ["Contract", 55],
            ["Permanent", 45],
          ] as const);
        else
          status = rng.weighted([
            ["Permanent", 72],
            ["Contract", 24],
            ["Internship", 4],
          ] as const);
        // Interns are picked after the build (see markInterns); keep this draw so the seed stays put.
        if (status === "Internship") status = "Contract";

        let contractEnd: string | null = null;
        if (status === "Contract") {
          // Contracts renew yearly; end date is the next anniversary.
          const join = parseYmd(joinDate);
          const end = new Date(join);
          while (end <= t) end.setFullYear(end.getFullYear() + 1);
          contractEnd = ymd(end);
        }
        const probationEnd = status === "Probation" ? ymd(addDays(parseYmd(joinDate), 90)) : null;

        const age =
          level.rank <= 3 ? rng.int(38, 56) : level.rank <= 5 ? rng.int(30, 45) : rng.int(20, 38);
        const birth = new Date(t.getFullYear() - age, rng.int(0, 11), rng.int(1, 28));
        const marital: MaritalStatus =
          age < 24
            ? "Single"
            : rng.weighted([
                ["Married", age > 30 ? 75 : 40],
                ["Single", age > 30 ? 18 : 58],
                ["Divorced", 4],
                ["Widowed", 1],
              ] as const);
        const children =
          marital === "Single"
            ? 0
            : rng.weighted([
                [0, 20],
                [1, 35],
                [2, 30],
                [3, 15],
              ] as const);

        const salary =
          level.rank === 9
            ? Math.max(branch.umk, rng.step(branch.umk, branch.umk * 1.08, 25_000))
            : rng.step(level.salaryMin, level.salaryMax, 50_000);

        const area = rng.pick(AREAS[branch.id] ?? [branch.city]);
        const office =
          level.rank <= 7 || !["factory", "warehouse", "workshop"].includes(branch.kind);
        const first = nm.first;
        const last = nm.last;
        const fullName = last ? `${first} ${last}` : first;
        const email = office
          ? `${slug(first)}${last ? "." + slug(last) : ""}@sbpgroup.id`
          : `${slug(first)}${slug(last)}${rng.int(10, 99)}@gmail.com`;
        const bankName = rng.weighted([
          ["BCA", 72],
          ["Mandiri", 12],
          ["BRI", 10],
          ["BNI", 6],
        ] as const);
        const eduLevel =
          level.rank <= 3
            ? rng.pick(["S1", "S2"])
            : level.rank <= 7
              ? rng.pick(["S1", "S1", "D3"])
              : rng.pick(["SMA", "SMK", "SMK"]);

        out.push({
          id: `emp-${String(out.length + 1).padStart(3, "0")}`,
          employeeId: `${prefix}-${String(seqByEntity[prefix]).padStart(4, "0")}`,
          firstName: first,
          lastName: last,
          fullName,
          gender: nm.gender,
          email,
          phone: `08${rng.pick(["11", "12", "13", "21", "22", "52", "56", "57", "77", "78", "95", "96"])}${rng.digits(8)}`,
          birthPlace: rng.pick(BIRTHPLACES),
          birthDate: ymd(birth),
          maritalStatus: marital,
          children,
          religion:
            fixed?.chinese ||
            (!fixed && nm.first && CHINESE_FIRST_M.concat(CHINESE_FIRST_F).includes(first))
              ? rng.weighted([
                  ["Buddhist", 40],
                  ["Christian", 35],
                  ["Catholic", 20],
                  ["Konghucu", 5],
                ] as const)
              : rng.weighted([
                  ["Islam", 86],
                  ["Christian", 8],
                  ["Catholic", 4],
                  ["Hindu", 2],
                ] as const),
          bloodType: rng.pick(["A", "B", "AB", "O", "O", "B"]),
          nik: `3${rng.pick(["171", "173", "603", "671", "216"])}${rng.digits(12)}`,
          npwp: `${rng.digits(2)}.${rng.digits(3)}.${rng.digits(3)}.${rng.digits(1)}-${rng.digits(3)}.000`,
          ptkp: ptkpOf(marital, children),
          address: `${rng.pick(STREETS)} No. ${rng.int(1, 120)}, RT 0${rng.int(1, 9)}/RW 0${rng.int(1, 12)}, ${area}`,
          city: branch.city,
          entityId: branch.entityId,
          branchId: branch.id,
          departmentId: position.departmentId,
          positionId,
          levelId: level.id,
          grade: level.grade,
          status,
          joinDate,
          contractEnd,
          probationEnd,
          managerId: null,
          scheduleId: "sch-office",
          basicSalary: salary,
          // The draws stay as they were so the rest of the generated data
          // doesn't shift; everyone is paid into a BCA account.
          bank: {
            name: SALARY_BANK,
            accountNumber: (bankName === "BCA" ? rng.digits(10) : rng.digits(13)).slice(0, 10),
            accountHolder: fullName.toUpperCase(),
          },
          bpjsKesehatan: `000${rng.digits(10)}`,
          bpjsKetenagakerjaan: `${rng.digits(11)}`,
          education: {
            level: eduLevel,
            institution:
              eduLevel.startsWith("S") || eduLevel === "D3"
                ? rng.pick(EDU_UNI)
                : `${eduLevel} Negeri ${rng.int(1, 30)} ${rng.pick(["Tangerang", "Jakarta", "Bekasi", "Serang"])}`,
            major:
              eduLevel.startsWith("S") || eduLevel === "D3"
                ? (EDU_MAJOR[position.departmentId] ?? "Management")
                : rng.pick(["IPA", "IPS", "Tata Busana", "Teknik Mesin", "Akuntansi"]),
          },
          emergencyContact: {
            name: `${rng.pick(nm.gender === "Male" ? FEMALE : MALE)} ${rng.pick(LAST)}`,
            relation: marital === "Married" ? "Spouse" : rng.pick(["Parent", "Sibling"]),
            phone: `08${rng.pick(["12", "13", "21", "57", "77"])}${rng.digits(8)}`,
          },
          active: true,
          resignDate: null,
          resignReason: null,
          avatarHue: rng.int(0, 359),
        });
      }
    }
  }
  return out;
}

export const employees: Employee[] = build();

// ── Interns (pemagangan) ───────────────────────────────────────────────
// Operators and junior staff who joined in the last year on a 6- or 12-month
// internship (Permenaker 6/2020 allows at most a year). They're picked
// after the build from their own random stream so the rest of the seed, the
// app's demo accounts included, stays exactly as it was. Interns get an
// allowance (uang saku) rather than a wage, set here below the site's UMK.
const DEMO_ACCOUNTS = new Set(["emp-161", "emp-076", "emp-007"]);

(function markInterns() {
  const ar = createRng(20261210);
  const t = ymd(today());
  for (const e of employees) {
    if (!e.active || DEMO_ACCOUNTS.has(e.id)) continue;
    if (e.levelId !== "lv-8" && e.levelId !== "lv-9") continue;
    const days = Math.round((today().getTime() - parseYmd(e.joinDate).getTime()) / 86_400_000);
    if (days < 20 || days > 330) continue;
    if (!ar.chance(0.45)) continue;
    // Five to six months in: a six-month internship about to end, so the
    // Contract & probation list always has one to decide on.
    const months = days > 185 ? 12 : days >= 150 ? 6 : ar.chance(0.6) ? 6 : 12;
    const end = parseYmd(e.joinDate);
    end.setMonth(end.getMonth() + months);
    if (ymd(end) <= t) continue;
    e.status = "Internship";
    e.contractEnd = ymd(end);
    e.probationEnd = null;
    const umk = branches.find((b) => b.id === e.branchId)?.umk ?? 5_000_000;
    e.basicSalary = Math.round((umk * 0.8) / 100_000) * 100_000;
  }
})();

// Most people work the normal shift. On factory and warehouse floors, part of
// the staff runs the three shifts, split by employee number: about a sixth
// each on morning and afternoon and a twelfth on night. In the factories
// another twelfth rotates through all three, a week each. The app's floor
// demo accounts are on the morning shift.
(function splitFloorShifts() {
  const floor = new Set(["lv-7", "lv-8", "lv-9"]);
  for (const e of employees) {
    if (branches.find((b) => b.id === e.branchId)?.kind === "office") continue;
    if (DEMO_ACCOUNTS.has(e.id) || e.id === "emp-118") {
      e.scheduleId = "sch-morning";
      continue;
    }
    if (!floor.has(e.levelId)) continue;
    const k = Number(e.id.slice(4)) % 12;
    if (k < 2) e.scheduleId = "sch-morning";
    else if (k < 4) e.scheduleId = "sch-afternoon";
    else if (k < 5) e.scheduleId = "sch-night";
    else if (k < 6 && branches.find((b) => b.id === e.branchId)?.kind === "factory")
      e.scheduleId = "sch-rotate";
  }
})();

// ── Reporting lines ────────────────────────────────────────────────────────
function assignManagers() {
  const byId = (pos: string) => employees.find((e) => e.positionId === pos)!;
  const ceo = byId("pos-ceo");
  const dirOps = byId("pos-dir-ops");
  const dirCom = byId("pos-dir-com");
  const commercial = new Set(["dep-sales", "dep-ecom", "dep-mkt", "dep-md"]);
  const rankOf = (e: Employee) => levelById(e.levelId)!.rank;

  for (const e of employees) {
    if (e.id === ceo.id) continue;
    if (e.departmentId === "dep-bod") {
      e.managerId = ceo.id;
      continue;
    }
    // Closest senior in the same site and department; then same entity; then directors.
    const rank = rankOf(e);
    const pool = (filter: (x: Employee) => boolean) =>
      employees
        .filter((x) => x.id !== e.id && filter(x) && rankOf(x) < rank)
        .sort((a, b) => rankOf(b) - rankOf(a));
    const sameSite = pool((x) => x.branchId === e.branchId && x.departmentId === e.departmentId);
    // Line operators report to a line leader / supervisor on their site.
    const prodSite = ["dep-prod"].includes(e.departmentId)
      ? pool((x) => x.branchId === e.branchId && x.departmentId === "dep-prod")
      : [];
    const sameEntity = pool((x) => x.entityId === e.entityId && x.departmentId === e.departmentId);
    const parentDep = pool(
      (x) =>
        x.entityId === e.entityId &&
        ["dep-prod", "dep-hc", "dep-wh"].includes(x.departmentId) &&
        rankOf(x) <= 3,
    );
    const pick =
      sameSite[0] ??
      prodSite[0] ??
      sameEntity[0] ??
      (e.entityId !== "ent-sbp" ? parentDep[0] : undefined);
    if (pick) {
      // Spread operators across line leaders.
      const peers = sameSite.filter((x) => rankOf(x) === rankOf(pick));
      e.managerId = peers.length > 1 ? peers[Number(e.id.slice(4)) % peers.length]!.id : pick.id;
    } else if (e.entityId !== "ent-sbp") {
      e.managerId = byId("pos-gm-plant").id;
    } else {
      e.managerId = commercial.has(e.departmentId)
        ? dirCom.id
        : ["dep-fin", "dep-it"].includes(e.departmentId)
          ? ceo.id
          : dirOps.id;
    }
  }
  // Plant leadership of subsidiaries report to the Operations Director.
  for (const e of employees) {
    if (
      (e.positionId === "pos-gm-plant" ||
        (e.positionId === "pos-prod-mgr" && e.entityId === "ent-btg") ||
        (e.positionId === "pos-prod-spv" && e.branchId === "br-kalideres")) &&
      e.managerId !== dirOps.id
    ) {
      e.managerId = dirOps.id;
    }
  }
}
assignManagers();

// ── Leavers in the last 12 months (for turnover) ──────────────────────────
(function markLeavers() {
  const candidates = employees.filter(
    (e) =>
      levelById(e.levelId)!.rank >= 7 &&
      !Object.values(FIXED)
        .flat()
        .some((f) => `${f.first} ${f.last}` === e.fullName),
  );
  const leavers = rng.shuffle(candidates).slice(0, 26);
  leavers.forEach((e, i) => {
    e.active = false;
    e.resignDate = day(-rng.int(5, 360));
    e.resignReason =
      e.status === "Contract"
        ? rng.pick(["Contract not renewed", "Better offer elsewhere"])
        : rng.pick(RESIGN_REASONS);
    if (i < 3) e.resignDate = day(rng.int(3, 25)); // scheduled leavers (resignation accepted, last day upcoming)
  });
  // Upcoming leavers stay active until their last day.
  for (const e of leavers) if (e.resignDate! > day(0)) e.active = true;
})();

// A handful of contracts ending within 30 days, and probations ending soon.
(function nearTermEvents() {
  const contracts = employees.filter((e) => e.active && e.status === "Contract" && !e.resignDate);
  rng
    .shuffle(contracts)
    .slice(0, 9)
    .forEach((e, i) => (e.contractEnd = day(4 + i * 3)));
  const probation = employees.filter((e) => e.active && e.status === "Probation");
  probation.slice(0, 4).forEach((e, i) => (e.probationEnd = day(2 + i * 5)));
})();

// ── Lookups ───────────────────────────────────────────────────────────────
export const employeeById = (id: string | null | undefined) =>
  id ? employees.find((e) => e.id === id) : undefined;

export const activeEmployees = () => employees.filter((e) => e.active);

export function employeeLabel(e: Employee) {
  const pos = positionById(e.positionId)?.name ?? "";
  const br = branchById(e.branchId)?.name ?? "";
  return `${pos}, ${br}`;
}

/** Fixed people other modules can reference by role. */
export const people = {
  ceo: () => employees.find((e) => e.positionId === "pos-ceo")!,
  dirOps: () => employees.find((e) => e.positionId === "pos-dir-ops")!,
  dirCom: () => employees.find((e) => e.positionId === "pos-dir-com")!,
  hcManager: () => employees.find((e) => e.positionId === "pos-hc-mgr")!,
  payroll: () => employees.find((e) => e.positionId === "pos-payroll-spv")!,
  recruiter: () => employees.find((e) => e.positionId === "pos-recruiter")!,
  financeManager: () => employees.find((e) => e.positionId === "pos-fin-mgr")!,
  hrDadap: () =>
    employees.find((e) => e.positionId === "pos-hr-spv" && e.branchId === "br-cikupa")!,
  hrBtp: () =>
    employees.find((e) => e.positionId === "pos-hr-spv" && e.branchId === "br-cikarang")!,
  prodManagerDadap: () =>
    employees.find((e) => e.positionId === "pos-prod-mgr" && e.branchId === "br-cikupa")!,
  plantGm: () => employees.find((e) => e.positionId === "pos-gm-plant")!,
  warehouseManager: () => employees.find((e) => e.positionId === "pos-wh-mgr")!,
};

export { jobLevels, jobPositions };

/**
 * Records removed from the directory with "Delete" (Talenta's Remove employee).
 * Kept in memory so history elsewhere still resolves, but hidden from every
 * scoped list.
 */
export const deletedEmployeeIds = new Set<string>();
