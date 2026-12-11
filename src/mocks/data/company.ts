/**
 * SBP Group's organisation: legal entities, work locations, departments,
 * job levels and positions. Every other module hangs off these ids.
 *
 * The four companies and five sites are SBP Group's real ones (karir.sbpgroup.id,
 * sbpgroup.id). The ids are older keys kept so seeded data stays the same:
 * ent-bka is BHJ, ent-bdn is MAI, ent-btg is BTP; br-kapuk is Gudang Asemka,
 * br-cikupa is Gudang Dadap, br-kalideres is Gudang PIK, br-cikarang is Pabrik BTP.
 */

export interface Entity {
  id: string;
  code: string;
  legalName: string;
  shortName: string;
  description: string;
  npwp: string;
  address: string;
  /** BPJS Ketenagakerjaan registration number (NPP). */
  npp: string;
  /** JKK risk rate (%), by industry risk group. */
  jkkRate: number;
  payrollDate: number;
  employeeIdPrefix: string;
}

export interface Branch {
  id: string;
  entityId: string;
  name: string;
  kind: "office" | "warehouse" | "factory" | "workshop";
  address: string;
  city: string;
  /** Site coordinates, when known. */
  lat?: number;
  lng?: number;
  umk: number;
}

export interface Department {
  id: string;
  name: string;
  parentId: string | null;
  /** Which entities have this department. */
  entityIds: string[];
  costCenter: string;
}

export interface JobLevel {
  id: string;
  rank: number;
  name: string;
  grade: string;
  salaryMin: number;
  salaryMax: number;
}

export interface JobPosition {
  id: string;
  name: string;
  departmentId: string;
  levelId: string;
}

export type EmploymentStatus = "Permanent" | "Contract" | "Probation" | "Apprentice";

export const EMPLOYMENT_STATUSES: EmploymentStatus[] = [
  "Permanent",
  "Contract",
  "Probation",
  "Apprentice",
];

export const entities: Entity[] = [
  {
    id: "ent-sbp",
    code: "SBP",
    legalName: "PT Sumber Bintang Perkasa",
    shortName: "Sumber Bintang Perkasa",
    description: "Parent company: head office, sales and distribution",
    npwp: "01.234.567.8-031.000",
    address: "Jl. Asemka No. 21, Pinangsia, Taman Sari, Jakarta Barat 11110",
    npp: "11023456",
    jkkRate: 0.54,
    payrollDate: 25,
    employeeIdPrefix: "SBP",
  },
  {
    id: "ent-bka",
    code: "BHJ",
    legalName: "PT Bintang Hartono Jaya",
    shortName: "Bintang Hartono Jaya",
    description: "Wholesale and B2B, with accessories made at Gudang Dadap",
    npwp: "02.345.678.9-415.000",
    address: "Kawasan Pergudangan Dadap, Kosambi, Kabupaten Tangerang 15211",
    npp: "11034567",
    jkkRate: 0.89,
    payrollDate: 25,
    employeeIdPrefix: "BHJ",
  },
  {
    id: "ent-bdn",
    code: "MAI",
    legalName: "PT Mitra Aksesoris Indonesia",
    shortName: "Mitra Aksesoris Indonesia",
    description: "Online retail on marketplaces, shipped from Gudang PIK",
    npwp: "03.456.789.0-034.000",
    address: "Kawasan Pantai Indah Kapuk, Penjaringan, Jakarta Utara 14470",
    npp: "11045678",
    jkkRate: 0.89,
    payrollDate: 25,
    employeeIdPrefix: "MAI",
  },
  {
    id: "ent-btg",
    code: "BTP",
    legalName: "PT Bintang Terang Perkasa",
    shortName: "Bintang Terang Perkasa",
    description: "Textile manufacturing",
    npwp: "04.567.890.1-415.000",
    address: "Laksana Business Park, Kabupaten Tangerang 15570",
    npp: "11056789",
    jkkRate: 0.89,
    payrollDate: 25,
    employeeIdPrefix: "BTP",
  },
];

export const branches: Branch[] = [
  {
    id: "br-asemka",
    entityId: "ent-sbp",
    name: "Head Office Asemka",
    kind: "office",
    address: "Jl. Asemka No. 21, Pinangsia, Taman Sari, Jakarta Barat",
    city: "Jakarta Barat",
    lat: -6.1376,
    lng: 106.8133,
    umk: 5_729_876,
  },
  {
    id: "br-kapuk",
    entityId: "ent-sbp",
    name: "Gudang Asemka",
    kind: "warehouse",
    address: "Kawasan Asemka, Pinangsia, Taman Sari, Jakarta Barat",
    city: "Jakarta Barat",
    lat: -6.1349,
    lng: 106.8097,
    umk: 5_729_876,
  },
  {
    id: "br-cikupa",
    entityId: "ent-bka",
    name: "Gudang Dadap",
    kind: "factory",
    address: "Kawasan Pergudangan Dadap, Kosambi, Tangerang",
    city: "Kabupaten Tangerang",
    lat: -6.0892,
    lng: 106.7121,
    umk: 5_522_384,
  },
  {
    id: "br-kalideres",
    entityId: "ent-bdn",
    name: "Gudang PIK",
    kind: "workshop",
    address: "Kawasan Pantai Indah Kapuk, Penjaringan, Jakarta Utara",
    city: "Jakarta Utara",
    lat: -6.1104,
    lng: 106.7406,
    umk: 5_729_876,
  },
  {
    id: "br-cikarang",
    entityId: "ent-btg",
    name: "Pabrik BTP",
    kind: "factory",
    address: "Laksana Business Park, Kabupaten Tangerang",
    city: "Kabupaten Tangerang",
    lat: -6.0716,
    lng: 106.6563,
    umk: 5_522_384,
  },
];

const ALL = entities.map((e) => e.id);

export const departments: Department[] = [
  {
    id: "dep-bod",
    name: "Board of Directors",
    parentId: null,
    entityIds: ["ent-sbp"],
    costCenter: "CC-100",
  },
  {
    id: "dep-fin",
    name: "Finance & Accounting",
    parentId: "dep-bod",
    entityIds: ALL,
    costCenter: "CC-210",
  },
  {
    id: "dep-hc",
    name: "Human Capital",
    parentId: "dep-bod",
    entityIds: ALL,
    costCenter: "CC-220",
  },
  {
    id: "dep-ga",
    name: "General Affairs",
    parentId: "dep-hc",
    entityIds: ALL,
    costCenter: "CC-221",
  },
  {
    id: "dep-it",
    name: "Information Technology",
    parentId: "dep-bod",
    entityIds: ["ent-sbp"],
    costCenter: "CC-230",
  },
  {
    id: "dep-sales",
    name: "Sales & Wholesale",
    parentId: "dep-bod",
    entityIds: ["ent-sbp", "ent-bdn"],
    costCenter: "CC-310",
  },
  {
    id: "dep-ecom",
    name: "E-commerce",
    parentId: "dep-sales",
    entityIds: ["ent-sbp"],
    costCenter: "CC-320",
  },
  {
    id: "dep-mkt",
    name: "Marketing & Brand",
    parentId: "dep-bod",
    entityIds: ["ent-sbp"],
    costCenter: "CC-330",
  },
  {
    id: "dep-md",
    name: "Merchandising & Design",
    parentId: "dep-bod",
    entityIds: ["ent-sbp", "ent-bka", "ent-bdn"],
    costCenter: "CC-340",
  },
  {
    id: "dep-pur",
    name: "Purchasing",
    parentId: "dep-bod",
    entityIds: ["ent-sbp", "ent-bka", "ent-btg"],
    costCenter: "CC-350",
  },
  {
    id: "dep-prod",
    name: "Production",
    parentId: "dep-bod",
    entityIds: ["ent-bka", "ent-bdn", "ent-btg"],
    costCenter: "CC-410",
  },
  {
    id: "dep-ppic",
    name: "PPIC",
    parentId: "dep-prod",
    entityIds: ["ent-bka", "ent-btg"],
    costCenter: "CC-411",
  },
  {
    id: "dep-qc",
    name: "Quality Control",
    parentId: "dep-prod",
    entityIds: ["ent-bka", "ent-bdn", "ent-btg"],
    costCenter: "CC-420",
  },
  {
    id: "dep-mnt",
    name: "Maintenance",
    parentId: "dep-prod",
    entityIds: ["ent-bka", "ent-btg"],
    costCenter: "CC-430",
  },
  { id: "dep-wh", name: "Warehouse", parentId: "dep-bod", entityIds: ALL, costCenter: "CC-510" },
  {
    id: "dep-log",
    name: "Distribution & Logistics",
    parentId: "dep-wh",
    entityIds: ["ent-sbp"],
    costCenter: "CC-520",
  },
];

export const jobLevels: JobLevel[] = [
  {
    id: "lv-1",
    rank: 1,
    name: "Director",
    grade: "G9",
    salaryMin: 60_000_000,
    salaryMax: 90_000_000,
  },
  {
    id: "lv-2",
    rank: 2,
    name: "General Manager",
    grade: "G8",
    salaryMin: 35_000_000,
    salaryMax: 50_000_000,
  },
  {
    id: "lv-3",
    rank: 3,
    name: "Manager",
    grade: "G7",
    salaryMin: 20_000_000,
    salaryMax: 32_000_000,
  },
  {
    id: "lv-4",
    rank: 4,
    name: "Assistant Manager",
    grade: "G6",
    salaryMin: 15_000_000,
    salaryMax: 20_000_000,
  },
  {
    id: "lv-5",
    rank: 5,
    name: "Supervisor",
    grade: "G5",
    salaryMin: 10_000_000,
    salaryMax: 15_000_000,
  },
  {
    id: "lv-6",
    rank: 6,
    name: "Senior Staff",
    grade: "G4",
    salaryMin: 8_500_000,
    salaryMax: 12_500_000,
  },
  { id: "lv-7", rank: 7, name: "Staff", grade: "G3", salaryMin: 6_500_000, salaryMax: 9_000_000 },
  {
    id: "lv-8",
    rank: 8,
    name: "Junior Staff",
    grade: "G2",
    salaryMin: 5_900_000,
    salaryMax: 6_800_000,
  },
  {
    id: "lv-9",
    rank: 9,
    name: "Operator",
    grade: "G1",
    salaryMin: 5_550_000,
    salaryMax: 6_200_000,
  },
];

const P = (id: string, name: string, departmentId: string, levelId: string): JobPosition => ({
  id,
  name,
  departmentId,
  levelId,
});

export const jobPositions: JobPosition[] = [
  P("pos-ceo", "President Director", "dep-bod", "lv-1"),
  P("pos-dir-ops", "Operations Director", "dep-bod", "lv-1"),
  P("pos-dir-com", "Commercial Director", "dep-bod", "lv-1"),
  P("pos-gm-plant", "Plant General Manager", "dep-prod", "lv-2"),
  P("pos-fin-mgr", "Finance & Accounting Manager", "dep-fin", "lv-3"),
  P("pos-fin-spv", "Accounting Supervisor", "dep-fin", "lv-5"),
  P("pos-tax", "Tax Specialist", "dep-fin", "lv-6"),
  P("pos-ar", "AR & Billing Staff", "dep-fin", "lv-7"),
  P("pos-ap", "AP Staff", "dep-fin", "lv-7"),
  P("pos-cashier", "Cashier", "dep-fin", "lv-8"),
  P("pos-hc-mgr", "Human Capital Manager", "dep-hc", "lv-3"),
  P("pos-payroll-spv", "Payroll & Compensation Supervisor", "dep-hc", "lv-5"),
  P("pos-hr-spv", "HR Site Supervisor", "dep-hc", "lv-5"),
  P("pos-recruiter", "Talent Acquisition Specialist", "dep-hc", "lv-6"),
  P("pos-hr-staff", "HR Generalist", "dep-hc", "lv-7"),
  P("pos-ga-spv", "General Affairs Supervisor", "dep-ga", "lv-5"),
  P("pos-ga-staff", "General Affairs Staff", "dep-ga", "lv-7"),
  P("pos-driver", "Driver", "dep-ga", "lv-9"),
  P("pos-it-mgr", "IT Manager", "dep-it", "lv-3"),
  P("pos-it-sys", "ERP System Analyst", "dep-it", "lv-6"),
  P("pos-it-sup", "IT Support", "dep-it", "lv-7"),
  P("pos-sales-mgr", "Sales Manager", "dep-sales", "lv-3"),
  P("pos-sales-spv", "Key Account Supervisor", "dep-sales", "lv-5"),
  P("pos-sales-exec", "Sales Executive", "dep-sales", "lv-7"),
  P("pos-sales-admin", "Sales Admin", "dep-sales", "lv-8"),
  P("pos-ecom-mgr", "E-commerce Manager", "dep-ecom", "lv-4"),
  P("pos-ecom-spec", "Marketplace Specialist", "dep-ecom", "lv-7"),
  P("pos-ecom-cs", "Online Customer Service", "dep-ecom", "lv-8"),
  P("pos-live", "Live Commerce Host", "dep-ecom", "lv-8"),
  P("pos-mkt-mgr", "Brand Manager", "dep-mkt", "lv-3"),
  P("pos-content", "Content Creator", "dep-mkt", "lv-7"),
  P("pos-graphic", "Graphic Designer", "dep-mkt", "lv-7"),
  P("pos-md-mgr", "Merchandising Manager", "dep-md", "lv-3"),
  P("pos-designer", "Product Designer", "dep-md", "lv-6"),
  P("pos-merch", "Merchandiser", "dep-md", "lv-7"),
  P("pos-pur-spv", "Purchasing Supervisor", "dep-pur", "lv-5"),
  P("pos-buyer", "Purchasing Staff", "dep-pur", "lv-7"),
  P("pos-prod-mgr", "Production Manager", "dep-prod", "lv-3"),
  P("pos-prod-spv", "Production Supervisor", "dep-prod", "lv-5"),
  P("pos-line-lead", "Line Leader", "dep-prod", "lv-7"),
  P("pos-operator", "Production Operator", "dep-prod", "lv-9"),
  P("pos-plating", "Plating Operator", "dep-prod", "lv-9"),
  P("pos-sewing", "Sewing Operator", "dep-prod", "lv-9"),
  P("pos-assembly", "Assembly Operator", "dep-prod", "lv-9"),
  P("pos-ppic-spv", "PPIC Supervisor", "dep-ppic", "lv-5"),
  P("pos-ppic", "PPIC Staff", "dep-ppic", "lv-7"),
  P("pos-qc-spv", "QC Supervisor", "dep-qc", "lv-5"),
  P("pos-qc", "QC Inspector", "dep-qc", "lv-8"),
  P("pos-mnt", "Maintenance Technician", "dep-mnt", "lv-8"),
  P("pos-wh-mgr", "Warehouse Manager", "dep-wh", "lv-3"),
  P("pos-wh-spv", "Warehouse Supervisor", "dep-wh", "lv-5"),
  P("pos-wh-admin", "Inventory Admin", "dep-wh", "lv-8"),
  P("pos-picker", "Picker Packer", "dep-wh", "lv-9"),
  P("pos-forklift", "Forklift Operator", "dep-wh", "lv-9"),
  P("pos-log-spv", "Logistics Supervisor", "dep-log", "lv-5"),
  P("pos-dispatch", "Dispatch Staff", "dep-log", "lv-8"),
];

export const entityById = (id: string) => entities.find((e) => e.id === id);
export const branchById = (id: string) => branches.find((b) => b.id === id);
export const departmentById = (id: string) => departments.find((d) => d.id === id);
export const levelById = (id: string) => jobLevels.find((l) => l.id === id);
export const positionById = (id: string) => jobPositions.find((p) => p.id === id);
