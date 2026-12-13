/**
 * Import employees (Talenta: Add employee ▾ › Import employee). One template
 * row per new hire; every row is checked against the company masters before
 * anything is saved, and new hires are set up for onboarding.
 */
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CircleCheck } from "lucide-react";
import { PageHeader, Panel } from "@/components/app/page";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import { ImportFlow, type ImportColumn } from "@/components/employees/import-flow";
import { createEmployee, type NewEmployeeInput } from "@/lib/api/employees";
import { useSession } from "@/lib/session";
import {
  branches,
  departments,
  EMPLOYMENT_STATUSES,
  entities,
  jobLevels,
  jobPositions,
  levelById,
  type EmploymentStatus,
} from "@/mocks/data/company";
import { employees, type Employee, type ScheduleId } from "@/mocks/data/employees";
import { branchName, positionName } from "@/mocks/employees/labels";
import { idr, num } from "@/lib/format";
import { day, parseYmd, ymd } from "@/mocks/dates";

export const Route = createFileRoute("/_app/employees/import")({
  component: Page,
});

const RELIGIONS = ["Islam", "Christian", "Catholic", "Hindu", "Buddhist", "Konghucu"];
const BANKS = ["BCA", "Mandiri", "BRI", "BNI", "CIMB Niaga", "Permata", "BTN"];
const PTKP = ["TK/0", "TK/1", "TK/2", "TK/3", "K/0", "K/1", "K/2", "K/3"];
const GENDERS = ["Male", "Female"];
const MARITAL = ["Single", "Married", "Divorced", "Widowed"];

const COLUMNS: ImportColumn[] = [
  { key: "firstName", label: "First name", required: true },
  { key: "lastName", label: "Last name" },
  { key: "email", label: "Email", required: true },
  { key: "phone", label: "Mobile phone", required: true, hint: "08xx" },
  { key: "birthPlace", label: "Place of birth" },
  { key: "birthDate", label: "Birth date", required: true, hint: "YYYY-MM-DD" },
  { key: "gender", label: "Gender", required: true, hint: "Male or Female" },
  { key: "religion", label: "Religion", required: true },
  { key: "maritalStatus", label: "Marital status", required: true },
  { key: "children", label: "Number of children" },
  { key: "nik", label: "NIK", required: true, hint: "16 digits, as on the KTP" },
  { key: "address", label: "Address", required: true },
  {
    key: "company",
    label: "Company",
    required: true,
    hint: entities.map((e) => e.code).join(", "),
  },
  { key: "site", label: "Site", required: true },
  { key: "department", label: "Department", required: true },
  { key: "position", label: "Job position", required: true },
  { key: "level", label: "Job level", required: true },
  {
    key: "status",
    label: "Employment status",
    required: true,
    hint: EMPLOYMENT_STATUSES.join(", "),
  },
  { key: "joinDate", label: "Join date", required: true, hint: "YYYY-MM-DD" },
  { key: "endDate", label: "End date", hint: "needed unless Permanent" },
  { key: "basicSalary", label: "Basic salary", required: true, hint: "at least the site UMK" },
  { key: "ptkp", label: "PTKP status", required: true, hint: "TK/0 to K/3" },
  { key: "npwp", label: "NPWP" },
  { key: "bank", label: "Bank", hint: BANKS.join(", ") },
  { key: "accountNumber", label: "Account number", hint: "8 to 16 digits" },
];

const PREVIEW = [
  { key: "firstName", label: "First name" },
  { key: "lastName", label: "Last name" },
  { key: "position", label: "Job position" },
  { key: "site", label: "Site" },
];

// Realistic new hires for January; the last two carry the mistakes HR typically makes.
const SAMPLE: Record<string, string>[] = [
  {
    firstName: "Rizky",
    lastName: "Ramadhan",
    email: "rizky.ramadhan@sbpgroup.id",
    phone: "081290114522",
    birthPlace: "Tangerang",
    birthDate: "2001-03-14",
    gender: "Male",
    religion: "Islam",
    maritalStatus: "Single",
    children: "0",
    nik: "3603121403010004",
    address: "Jl. Raya Dadap No. 12, RT 02/RW 04, Kosambi",
    company: "BHJ",
    site: "Gudang Dadap",
    department: "Production",
    position: "Production Operator",
    level: "Operator",
    status: "Contract",
    joinDate: "2027-01-04",
    endDate: "2027-12-31",
    basicSalary: "5600000",
    ptkp: "TK/0",
    npwp: "",
    bank: "BCA",
    accountNumber: "5271904417",
  },
  {
    firstName: "Siti",
    lastName: "Nurhaliza",
    email: "siti.nurhaliza@sbpgroup.id",
    phone: "085711230876",
    birthPlace: "Bekasi",
    birthDate: "1998-08-22",
    gender: "Female",
    religion: "Islam",
    maritalStatus: "Married",
    children: "1",
    nik: "3216066208980003",
    address: "Perum Graha Asri Blok C3 No. 8, Pakuhaji",
    company: "BTP",
    site: "Pabrik BTP",
    department: "Production",
    position: "Sewing Operator",
    level: "Operator",
    status: "Probation",
    joinDate: "2027-01-04",
    endDate: "2027-04-03",
    basicSalary: "5950000",
    ptkp: "K/1",
    npwp: "",
    bank: "BRI",
    accountNumber: "021301004417508",
  },
  {
    firstName: "Dimas",
    lastName: "Prasetyo",
    email: "dimas.prasetyo@sbpgroup.id",
    phone: "081386554310",
    birthPlace: "Jakarta",
    birthDate: "2000-11-02",
    gender: "Male",
    religion: "Christian",
    maritalStatus: "Single",
    children: "0",
    nik: "3173050211000006",
    address: "Jl. Kapuk Kamal Raya No. 41, Cengkareng",
    company: "SBP",
    site: "Gudang Asemka",
    department: "Warehouse",
    position: "Picker Packer",
    level: "Operator",
    status: "Contract",
    joinDate: "2027-01-04",
    endDate: "2027-06-30",
    basicSalary: "5750000",
    ptkp: "TK/0",
    npwp: "",
    bank: "Mandiri",
    accountNumber: "1270011983412",
  },
  {
    firstName: "Anisa",
    lastName: "Rahmawati",
    email: "anisa.rahmawati@sbpgroup.id",
    phone: "081211907765",
    birthPlace: "Bandung",
    birthDate: "1997-05-19",
    gender: "Female",
    religion: "Islam",
    maritalStatus: "Single",
    children: "0",
    nik: "3273015905970002",
    address: "Apartemen Mediterania Lt. 9 No. 12, Tanjung Duren",
    company: "SBP",
    site: "Head Office Asemka",
    department: "E-commerce",
    position: "Marketplace Specialist",
    level: "Staff",
    status: "Probation",
    joinDate: "2027-01-11",
    endDate: "2027-04-10",
    basicSalary: "7200000",
    ptkp: "TK/0",
    npwp: "83.412.907.4-031.000",
    bank: "BCA",
    accountNumber: "7310992045",
  },
  {
    firstName: "Bagus",
    lastName: "Wicaksono",
    email: "bagus.wicaksono@sbpgroup.id",
    phone: "082110457793",
    birthPlace: "Serang",
    birthDate: "1999-01-27",
    gender: "Male",
    religion: "Islam",
    maritalStatus: "Married",
    children: "0",
    nik: "3604012701990005",
    address: "Kp. Dadap RT 03/RW 01, Kosambi",
    company: "BHJ",
    site: "Gudang Dadap",
    department: "Quality Control",
    position: "QC Inspector",
    level: "Junior Staff",
    status: "Contract",
    joinDate: "2027-01-04",
    endDate: "2027-12-31",
    basicSalary: "6000000",
    ptkp: "K/0",
    npwp: "",
    bank: "BNI",
    accountNumber: "0912447365",
  },
  {
    firstName: "Fitri",
    lastName: "Handayani",
    email: "fitri.handayani@sbpgroup.id",
    phone: "089512338841",
    birthPlace: "Bogor",
    birthDate: "2004-07-09",
    gender: "Female",
    religion: "Islam",
    maritalStatus: "Single",
    children: "0",
    nik: "3201034907040001",
    address: "Jl. Pangeran Jayakarta No. 120, Mangga Dua",
    company: "SBP",
    site: "Head Office Asemka",
    department: "Merchandising & Design",
    position: "Merchandiser",
    level: "Staff",
    status: "Apprentice",
    joinDate: "2027-01-04",
    endDate: "2027-12-31",
    basicSalary: "5800000",
    ptkp: "TK/0",
    npwp: "",
    bank: "BCA",
    accountNumber: "8840129376",
  },
  {
    firstName: "Yoga",
    lastName: "Saputra",
    email: "yoga.saputra@sbpgroup.id",
    phone: "081377012264",
    birthPlace: "Karawang",
    birthDate: "2002-02-11",
    gender: "Male",
    religion: "Islam",
    maritalStatus: "Single",
    children: "0",
    nik: "321510110202004",
    address: "Jl. Raya Kampung Melayu No. 22, Teluknaga",
    company: "BTP",
    site: "Pabrik BTP",
    department: "Maintenance",
    position: "Maintenance Technician",
    level: "Junior Staff",
    status: "Contract",
    joinDate: "2027-01-04",
    endDate: "2027-12-31",
    basicSalary: "6100000",
    ptkp: "TK/0",
    npwp: "",
    bank: "BRI",
    accountNumber: "034501008812509",
  },
  {
    firstName: "Wulan",
    lastName: "Sari",
    email: "wulan.sari@sbpgroup.id",
    phone: "081908856612",
    birthPlace: "Tangerang",
    birthDate: "2003-10-30",
    gender: "Female",
    religion: "Catholic",
    maritalStatus: "Single",
    children: "0",
    nik: "3603127010030008",
    address: "Jl. Kamal Muara Raya No. 18, Penjaringan",
    company: "SBP",
    site: "Gudang Tangerang",
    department: "Warehouse",
    position: "Picker Packer",
    level: "Operator",
    status: "Contract",
    joinDate: "2027-01-04",
    endDate: "2027-06-30",
    basicSalary: "5750000",
    ptkp: "TK/0",
    npwp: "",
    bank: "BCA",
    accountNumber: "6040318872",
  },
];

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const oneOf = (list: string[], v: string) => list.find((x) => same(x, v));

function addMonths(d: string, months: number) {
  const x = parseYmd(d);
  x.setMonth(x.getMonth() + months);
  return ymd(x);
}

function scheduleFor(kind: string | undefined): ScheduleId {
  return kind === "office" ? "sch-office" : "sch-factory-day";
}

function check(
  v: Record<string, string>,
  all: Record<string, string>[],
): { errors: string[]; parsed?: NewEmployeeInput } {
  const errors: string[] = [];
  const need = (key: string, label: string) => {
    if (!v[key]) errors.push(`${label} is empty.`);
    return !!v[key];
  };
  const firstIndex = all.indexOf(v);

  need("firstName", "First name");
  if (need("email", "Email")) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email))
      errors.push(`"${v.email}" isn't a valid email.`);
    else if (employees.some((e) => same(e.email, v.email)))
      errors.push(`${v.email} already belongs to an employee.`);
    else if (all.findIndex((r) => same(r.email, v.email)) !== firstIndex)
      errors.push(`${v.email} appears twice in the file.`);
  }
  if (need("phone", "Mobile phone") && !/^(\+62|0)8\d{7,12}$/.test(v.phone.replace(/[\s-]/g, "")))
    errors.push(`"${v.phone}" isn't an Indonesian mobile number.`);
  if (need("birthDate", "Birth date")) {
    if (!isDate(v.birthDate)) errors.push("Birth date must be written as YYYY-MM-DD.");
    else if (v.birthDate > day(-365 * 18)) errors.push("Employees must be at least 18 years old.");
  }
  const gender = need("gender", "Gender") ? oneOf(GENDERS, v.gender) : undefined;
  if (v.gender && !gender) errors.push("Gender must be Male or Female.");
  const religion = need("religion", "Religion") ? oneOf(RELIGIONS, v.religion) : undefined;
  if (v.religion && !religion) errors.push(`Religion must be one of ${RELIGIONS.join(", ")}.`);
  const marital = need("maritalStatus", "Marital status")
    ? oneOf(MARITAL, v.maritalStatus)
    : undefined;
  if (v.maritalStatus && !marital)
    errors.push(`Marital status must be one of ${MARITAL.join(", ")}.`);
  if (v.children && !/^\d{1,2}$/.test(v.children))
    errors.push("Number of children must be a number.");
  if (need("nik", "NIK")) {
    const digits = v.nik.replace(/\D/g, "");
    if (!/^\d{16}$/.test(v.nik))
      errors.push(`NIK must be 16 digits (this one has ${digits.length}).`);
    else if (employees.some((e) => e.nik === v.nik))
      errors.push("This NIK already belongs to an employee.");
    else if (all.findIndex((r) => r.nik === v.nik) !== firstIndex)
      errors.push("This NIK appears twice in the file.");
  }
  need("address", "Address");

  // Placement, checked against the company masters.
  const entity = need("company", "Company")
    ? entities.find(
        (e) =>
          same(e.code, v.company) || same(e.shortName, v.company) || same(e.legalName, v.company),
      )
    : undefined;
  if (v.company && !entity)
    errors.push(`Company "${v.company}" isn't one of ${entities.map((e) => e.code).join(", ")}.`);
  const branch = need("site", "Site") ? branches.find((b) => same(b.name, v.site)) : undefined;
  if (v.site && !branch)
    errors.push(`Site "${v.site}" doesn't exist. Check the name in Settings › Sites.`);
  if (entity && branch && branch.entityId !== entity.id)
    errors.push(`${branch.name} isn't a site of ${entity.code}.`);
  const dept = need("department", "Department")
    ? departments.find((d) => same(d.name, v.department))
    : undefined;
  if (v.department && !dept) errors.push(`Department "${v.department}" doesn't exist.`);
  if (dept && branch && !dept.entityIds.includes(branch.entityId))
    errors.push(
      `${dept.name} isn't a department of ${entities.find((e) => e.id === branch.entityId)?.code}.`,
    );
  const position = need("position", "Job position")
    ? jobPositions.find((p) => same(p.name, v.position))
    : undefined;
  if (v.position && !position) errors.push(`Job position "${v.position}" doesn't exist.`);
  if (position && dept && position.departmentId !== dept.id)
    errors.push(`${position.name} isn't a position in ${dept.name}.`);
  const level = need("level", "Job level")
    ? jobLevels.find((l) => same(l.name, v.level))
    : undefined;
  if (v.level && !level) errors.push(`Job level "${v.level}" doesn't exist.`);

  const status = need("status", "Employment status")
    ? (oneOf(EMPLOYMENT_STATUSES, v.status) as EmploymentStatus | undefined)
    : undefined;
  if (v.status && !status)
    errors.push(`Employment status must be one of ${EMPLOYMENT_STATUSES.join(", ")}.`);
  if (need("joinDate", "Join date") && !isDate(v.joinDate))
    errors.push("Join date must be written as YYYY-MM-DD.");
  if (status && status !== "Permanent") {
    if (!v.endDate) errors.push(`${status} needs an end date.`);
    else if (!isDate(v.endDate)) errors.push("End date must be written as YYYY-MM-DD.");
    else if (isDate(v.joinDate) && v.endDate <= v.joinDate)
      errors.push("End date must be after the join date.");
    else if (status === "Apprentice" && isDate(v.joinDate) && v.endDate > addMonths(v.joinDate, 12))
      errors.push("An apprenticeship can last at most a year (Permenaker 6/2020).");
  }

  const salary = Number(v.basicSalary.replace(/[.,\s]/g, ""));
  if (need("basicSalary", "Basic salary")) {
    if (!Number.isFinite(salary) || salary <= 0) errors.push("Basic salary must be a number.");
    else if (branch && salary < branch.umk)
      errors.push(`Basic salary is below the ${branch.city} UMK of ${idr(branch.umk)}.`);
  }
  const ptkp = need("ptkp", "PTKP status") ? oneOf(PTKP, v.ptkp) : undefined;
  if (v.ptkp && !ptkp) errors.push("PTKP status must be TK/0 to TK/3 or K/0 to K/3.");
  const bank = v.bank ? oneOf(BANKS, v.bank) : undefined;
  if (v.bank && !bank) errors.push(`Bank must be one of ${BANKS.join(", ")}.`);
  if (v.accountNumber && !/^\d{8,16}$/.test(v.accountNumber))
    errors.push("Account number must be 8 to 16 digits.");

  if (errors.length || !branch || !dept || !position || !level || !status) return { errors };

  const manager =
    employees
      .filter(
        (e) =>
          e.active &&
          e.branchId === branch.id &&
          e.departmentId === dept.id &&
          (levelById(e.levelId)?.rank ?? 9) < level.rank,
      )
      .sort((a, b) => (levelById(b.levelId)?.rank ?? 0) - (levelById(a.levelId)?.rank ?? 0))[0] ??
    null;
  const fullName = `${v.firstName} ${v.lastName}`.trim();
  return {
    errors,
    parsed: {
      firstName: v.firstName,
      lastName: v.lastName,
      email: v.email,
      phone: v.phone.replace(/[\s-]/g, ""),
      birthPlace: v.birthPlace,
      birthDate: v.birthDate,
      gender: gender as Employee["gender"],
      maritalStatus: marital as Employee["maritalStatus"],
      children: Number(v.children) || 0,
      religion: religion!,
      bloodType: "",
      nik: v.nik,
      address: v.address,
      city: branch.city,
      emergencyContact: { name: "", relation: "", phone: "" },
      education: { level: "", institution: "", major: "" },
      branchId: branch.id,
      departmentId: dept.id,
      positionId: position.id,
      levelId: level.id,
      status,
      joinDate: v.joinDate,
      endDate: status === "Permanent" ? null : v.endDate,
      managerId: manager?.id ?? null,
      scheduleId: scheduleFor(branch.kind),
      basicSalary: salary,
      ptkp: ptkp as Employee["ptkp"],
      npwp: v.npwp,
      bank: {
        name: bank ?? "",
        accountNumber: v.accountNumber,
        accountHolder: v.accountNumber ? fullName.toUpperCase() : "",
      },
      bpjsKesehatan: "",
      bpjsKetenagakerjaan: "",
      inviteEss: false,
      setOnboarding: true,
    },
  };
}

function Page() {
  const session = useSession();
  const [created, setCreated] = useState<Employee[]>([]);
  const allowed = new Set(session.allowedEntities.map((e) => e.id));

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Import employees"
        description="Add many new hires at once from a spreadsheet instead of one by one."
        breadcrumb={[
          { label: "Employee directory", to: "/employees" },
          { label: "Import employees" },
        ]}
        actions={
          <Button variant="outline" asChild>
            <Link to="/employees/new">Add one employee</Link>
          </Button>
        }
      />
      <ImportFlow<NewEmployeeInput>
        templateName="import-employees"
        columns={COLUMNS}
        sampleRows={SAMPLE.map((r) => COLUMNS.map((c) => r[c.key] ?? ""))}
        check={(v, all) => {
          const res = check(v, all);
          if (res.parsed) {
            const br = branches.find((b) => b.id === res.parsed!.branchId);
            if (br && !allowed.has(br.entityId))
              return { errors: [`You don't have access to add employees to ${br.name}.`] };
          }
          return res;
        }}
        previewColumns={PREVIEW}
        noun={["employee", "employees"]}
        submitLabel={(n) => `Import ${num(n)} ${n === 1 ? "employee" : "employees"}`}
        templateNote={
          <p className="mt-1 text-sm text-muted-foreground">
            Employee IDs are created automatically from each company&apos;s format, and the manager
            is set to the most senior person in the same department and site. Names of sites,
            departments, positions and levels must match Settings.
          </p>
        }
        onSubmit={async (items) => {
          const out: Employee[] = [];
          for (const it of items) out.push(await createEmployee(it));
          setCreated(out);
          return out.length;
        }}
        renderDone={(n, reset) => (
          <Panel>
            <div className="flex items-start gap-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-success/10 text-success">
                <CircleCheck className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-semibold">
                  {num(n)} {n === 1 ? "employee" : "employees"} imported
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  They&apos;re in the employee directory and set up for onboarding. ESS invitations
                  weren&apos;t sent yet; send them from the employee directory when their accounts
                  should go live.
                </p>
              </div>
            </div>
            <ul className="mt-5 divide-y rounded-lg border">
              {created.map((e) => (
                <li key={e.id} className="flex items-center gap-4 px-4 py-3">
                  <EmployeeCell employee={e} className="min-w-0 flex-1" />
                  <span className="hidden w-28 text-sm font-semibold text-primary tabular sm:block">
                    {e.employeeId}
                  </span>
                  <span className="hidden w-48 truncate text-sm text-muted-foreground md:block">
                    {positionName(e.positionId)}
                  </span>
                  <span className="hidden w-48 truncate text-sm text-muted-foreground lg:block">
                    {branchName(e.branchId)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={reset}>
                Import another file
              </Button>
              <Button asChild>
                <Link to="/employees">Go to employee directory</Link>
              </Button>
            </div>
          </Panel>
        )}
      />
    </div>
  );
}
