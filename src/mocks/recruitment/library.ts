/**
 * Role knowledge used by the recruitment AI: skills, typical requirements,
 * job-ad copy, JobStreet categories, assessments, screening questions and
 * where SBP's applicants usually come from. One entry per role family.
 */
import type {
  AssessmentConfig,
  EducationLevel,
  RoleFamily,
  ScreeningQuestion,
  WorkType,
} from "./types";

export interface FamilyProfile {
  family: RoleFamily;
  label: string;
  template: "production" | "office";
  education: EducationLevel;
  minExperience: number;
  skills: string[];
  /** Phrases the AI uses when it explains a strong match on a skill. */
  strengthPhrases: Record<string, string>;
  /** Phrases for a missing skill. */
  gapPhrases: Record<string, string>;
  summary: (title: string, site: string, company: string) => string;
  responsibilities: string[];
  requirements: string[];
  sellingPoints: string[];
  jobstreet: { category: string; subcategory: string; workType: WorkType };
  assessment: AssessmentConfig;
  screening: Omit<ScreeningQuestion, "id">[];
  priorRoles: string[];
  priorCompanies: string[];
  majors: string[];
  institutions: string[];
  interviewCriteria: string[];
}

const PROD_BENEFITS = [
  "BPJS Kesehatan and BPJS Ketenagakerjaan from day one",
  "THR and annual performance bonus",
  "Overtime paid per Ministry of Manpower rules",
  "Meal allowance and free lunch at the site canteen",
  "Transport allowance or shuttle from main pick-up points",
  "Uniform and safety equipment provided",
];
const OFFICE_BENEFITS = [
  "BPJS Kesehatan, BPJS Ketenagakerjaan and private health insurance",
  "THR and annual performance bonus",
  "Meal and transport allowance",
  "Staff discount on SBP products",
  "Training budget and clear career path",
  "12 days annual leave from the first year",
];

export function benefitsFor(template: "production" | "office"): string[] {
  return template === "production" ? [...PROD_BENEFITS] : [...OFFICE_BENEFITS];
}

const SMK = [
  "SMK Negeri 3 Tangerang",
  "SMK Negeri 1 Cikupa",
  "SMA Negeri 2 Balaraja",
  "SMK Bina Karya Cengkareng",
  "SMK Negeri 5 Bekasi",
  "SMA Negeri 9 Tangerang",
  "SMK Taruna Bangsa Cikarang",
  "SMA Negeri 85 Jakarta",
  "SMK Negeri 41 Jakarta",
  "SMK PGRI 2 Tambun",
];
const UNI = [
  "Universitas Mercu Buana",
  "Universitas Tarumanagara",
  "Universitas Bina Nusantara",
  "Universitas Trisakti",
  "Politeknik Negeri Jakarta",
  "Universitas Gunadarma",
  "Universitas Pelita Harapan",
  "Universitas Esa Unggul",
  "Universitas Budi Luhur",
  "Universitas Atma Jaya",
];

const PRACTICAL_FACTORY = (name: string, task: string): AssessmentConfig => ({
  name,
  kind: "practical",
  durationMin: 45,
  questions: [task, "Basic numeracy and counting accuracy", "Following a written work instruction"],
});

export const FAMILIES: Record<RoleFamily, FamilyProfile> = {
  assembly: {
    family: "assembly",
    label: "Production operator",
    template: "production",
    education: "SMA/SMK",
    minExperience: 0,
    skills: [
      "Hand assembly",
      "Hair accessory finishing",
      "Production targets",
      "5S",
      "Shift work",
      "Fine motor precision",
    ],
    strengthPhrases: {
      "Hand assembly": "hands-on assembly line experience",
      "Hair accessory finishing": "has finished hair accessories and small ornaments before",
      "Production targets": "used to hourly output targets",
      "5S": "knows 5S housekeeping",
      "Shift work": "has worked rotating shifts",
      "Fine motor precision": "precise handwork with small parts",
    },
    gapPhrases: {
      "Hand assembly": "no assembly line experience yet",
      "Hair accessory finishing": "has not worked with accessories or small ornaments",
      "Production targets": "no experience working to output targets",
      "5S": "no exposure to 5S",
      "Shift work": "has not worked night shifts",
      "Fine motor precision": "fine handwork not shown in CV",
    },
    summary: (t, site, co) =>
      `${co} is looking for ${t}s to join the assembly lines at ${site}. You will assemble and finish hair ornaments and fashion accessories that ship to retailers and marketplaces across Indonesia, working in a team with a line leader who trains you on every product.`,
    responsibilities: [
      "Assemble hair accessories and jewelry components following the work instruction",
      "Meet hourly output and quality targets set by the line leader",
      "Check your own work for defects before passing it to QC",
      "Keep the workstation clean and organised (5S)",
      "Report material shortages or machine problems immediately",
    ],
    requirements: [
      "Minimum SMA/SMK, all majors",
      "Aged 18–35",
      "Experience in a factory or handwork is a plus; fresh graduates welcome",
      "Willing to work in 3 rotating shifts",
      "Good eyesight and careful with small parts",
      "Lives around Cikupa, Balaraja or Pasar Kemis",
    ],
    sellingPoints: [
      "Paid training for fresh graduates",
      "Shuttle from Balaraja and Pasar Kemis",
      "Contract with a path to permanent",
    ],
    jobstreet: {
      category: "Manufacturing, Transport & Logistics",
      subcategory: "Production, Planning & Scheduling",
      workType: "Contract/Temp",
    },
    assessment: PRACTICAL_FACTORY(
      "Assembly speed and accuracy test",
      "Assemble 20 hair clips within 15 minutes",
    ),
    screening: [
      { question: "Are you willing to work in 3 rotating shifts?", type: "yes-no", knockout: "No" },
      { question: "Can you start within 2 weeks?", type: "yes-no", knockout: null },
      {
        question: "How long does it take you to reach Cikupa?",
        type: "choice",
        options: ["Under 30 minutes", "30–60 minutes", "Over 60 minutes"],
      },
    ],
    priorRoles: [
      "Production Operator",
      "Assembly Operator",
      "Packing Operator",
      "Sewing Helper",
      "Machine Operator",
    ],
    priorCompanies: [
      "PT Kreasi Aksesori Mandiri",
      "PT Sinar Plastik Indah",
      "PT Cahaya Elektrik Indonesia",
      "PT Mitra Komponen Presisi",
      "PT Garmen Jaya Abadi",
      "CV Karya Hiasan Rambut",
    ],
    majors: ["IPA", "IPS", "Tata Busana", "Teknik Mesin", "Teknik Elektronika"],
    institutions: SMK,
    interviewCriteria: [
      "Discipline and attendance",
      "Manual dexterity",
      "Teamwork",
      "Shift readiness",
    ],
  },
  sewing: {
    family: "sewing",
    label: "Sewing operator",
    template: "production",
    education: "SMA/SMK",
    minExperience: 1,
    skills: [
      "Industrial sewing machine",
      "Garment accessories",
      "Overlock",
      "Production targets",
      "Shift work",
      "Reading tech packs",
    ],
    strengthPhrases: {
      "Industrial sewing machine": "runs high-speed industrial sewing machines",
      "Garment accessories": "experience with garment accessories and trims",
      Overlock: "comfortable on overlock machines",
      "Production targets": "used to piece-rate and hourly targets",
      "Shift work": "has worked rotating shifts",
      "Reading tech packs": "can read tech packs and size specs",
    },
    gapPhrases: {
      "Industrial sewing machine": "only domestic sewing experience",
      "Garment accessories": "no garment accessory experience",
      Overlock: "no overlock experience",
      "Production targets": "no experience working to targets",
      "Shift work": "has not worked shifts",
      "Reading tech packs": "has not worked from tech packs",
    },
    summary: (t, site, co) =>
      `${co} produces textile and garment accessories for national apparel brands. As a ${t} at ${site} you will sew straps, labels and trims on industrial machines as part of a high-output line.`,
    responsibilities: [
      "Sew garment accessories on industrial and overlock machines",
      "Meet daily output targets with first-pass quality",
      "Do basic machine care and report breakdowns",
      "Follow tech pack measurements and tolerances",
    ],
    requirements: [
      "Minimum SMA/SMK, Tata Busana preferred",
      "At least 1 year as a sewing operator",
      "Can operate industrial and overlock machines",
      "Willing to work shifts at Jababeka Cikarang",
    ],
    sellingPoints: [
      "Above-UMK pay for experienced operators",
      "Attendance and output bonus",
      "Mess available near the plant",
    ],
    jobstreet: {
      category: "Manufacturing, Transport & Logistics",
      subcategory: "Machine Operators",
      workType: "Contract/Temp",
    },
    assessment: PRACTICAL_FACTORY("Sewing speed test", "Sew 10 straps to spec within 20 minutes"),
    screening: [
      {
        question: "Have you operated an industrial sewing machine?",
        type: "yes-no",
        knockout: "No",
      },
      { question: "Are you willing to work shifts?", type: "yes-no", knockout: "No" },
      { question: "Years of sewing experience", type: "number" },
    ],
    priorRoles: ["Sewing Operator", "Overlock Operator", "Garment Operator", "Line Sewer"],
    priorCompanies: [
      "PT Garmen Jaya Abadi",
      "PT Busana Prima Cikarang",
      "PT Tekstil Mulia Sejahtera",
      "CV Konveksi Berkah",
      "PT Apparel Nusantara Kreasi",
    ],
    majors: ["Tata Busana", "IPS", "IPA", "Teknik Mesin"],
    institutions: SMK,
    interviewCriteria: ["Machine skill", "Output and quality", "Discipline", "Shift readiness"],
  },
  qc: {
    family: "qc",
    label: "Quality control",
    template: "production",
    education: "SMA/SMK",
    minExperience: 1,
    skills: [
      "Inline inspection",
      "AQL sampling",
      "Defect reporting",
      "Measuring tools",
      "Jewelry plating checks",
      "ISO 9001",
    ],
    strengthPhrases: {
      "Inline inspection": "has done inline and final inspection",
      "AQL sampling": "familiar with AQL sampling",
      "Defect reporting": "writes clear defect reports",
      "Measuring tools": "uses calipers and gauges",
      "Jewelry plating checks": "has checked plating thickness and colour",
      "ISO 9001": "worked under ISO 9001",
    },
    gapPhrases: {
      "Inline inspection": "no inspection experience",
      "AQL sampling": "has not used AQL sampling",
      "Defect reporting": "no defect reporting experience",
      "Measuring tools": "measuring tools not mentioned",
      "Jewelry plating checks": "no plating inspection experience",
      "ISO 9001": "no ISO 9001 exposure",
    },
    summary: (t, site, co) =>
      `Join the Quality Control team at ${site}. As a ${t} at ${co} you protect the quality of every hair ornament and gold-plated jewelry piece before it reaches customers, inspecting batches against AQL standards and working closely with production.`,
    responsibilities: [
      "Inspect incoming material, in-line output and finished goods",
      "Apply AQL sampling and record results in the QC system",
      "Check plating colour, finish and dimensions with measuring tools",
      "Report defects and follow up corrective actions with line leaders",
    ],
    requirements: [
      "Minimum SMA/SMK, D3 preferred",
      "At least 1 year in QC at a manufacturing company",
      "Familiar with AQL sampling and measuring tools",
      "Detail-oriented with good colour vision",
    ],
    sellingPoints: [
      "Work on export-quality jewelry",
      "QC certification training",
      "Day shift with Saturday half-day",
    ],
    jobstreet: {
      category: "Manufacturing, Transport & Logistics",
      subcategory: "Quality Assurance & Control",
      workType: "Contract/Temp",
    },
    assessment: {
      name: "Defect identification test",
      kind: "practical",
      durationMin: 40,
      questions: [
        "Identify defects in a sample batch of 30 pieces",
        "Calculate an AQL 2.5 sample size",
        "Measure 5 parts with a caliper",
      ],
    },
    screening: [
      { question: "Have you used AQL sampling before?", type: "yes-no", knockout: null },
      { question: "Do you have any colour vision deficiency?", type: "yes-no", knockout: "Yes" },
      { question: "Years of QC experience", type: "number" },
    ],
    priorRoles: ["QC Inspector", "QC Staff", "Quality Checker", "QC Inline"],
    priorCompanies: [
      "PT Kreasi Aksesori Mandiri",
      "PT Logam Mulia Presisi",
      "PT Sinar Plastik Indah",
      "PT Mitra Komponen Presisi",
      "CV Kulit Prima",
    ],
    majors: ["IPA", "Teknik Industri", "Kimia Industri", "Teknik Mesin"],
    institutions: SMK,
    interviewCriteria: ["Attention to detail", "QC knowledge", "Communication", "Integrity"],
  },
  warehouse: {
    family: "warehouse",
    label: "Warehouse",
    template: "production",
    education: "SMA/SMK",
    minExperience: 0,
    skills: [
      "Picking and packing",
      "Handheld scanner",
      "Marketplace order fulfilment",
      "Stock counting",
      "Shift work",
      "FIFO",
    ],
    strengthPhrases: {
      "Picking and packing": "has picked and packed at an e-commerce warehouse",
      "Handheld scanner": "uses handheld scanners and WMS",
      "Marketplace order fulfilment": "packed Shopee and Tokopedia orders against SLA",
      "Stock counting": "done cycle counts",
      FIFO: "applies FIFO rotation",
      "Shift work": "has worked rotating shifts",
    },
    gapPhrases: {
      "Picking and packing": "no warehouse picking experience",
      "Handheld scanner": "has not used scanners or a WMS",
      "Marketplace order fulfilment": "no marketplace fulfilment experience",
      "Stock counting": "no stock counting experience",
      FIFO: "FIFO not mentioned",
      "Shift work": "has not worked shifts",
    },
    summary: (t, site, co) =>
      `${co}'s ${site} ships wholesale and marketplace orders for SBP brands every day. As a ${t} you will pick, pack and dispatch orders accurately and on time, using handheld scanners and our warehouse system.`,
    responsibilities: [
      "Pick items by scanner following the pick list",
      "Pack marketplace and wholesale orders to packing standards",
      "Hit same-day dispatch cut-off for marketplace orders",
      "Support stock counts and keep locations tidy",
    ],
    requirements: [
      "Minimum SMA/SMK",
      "Aged 18–35, physically fit",
      "Warehouse or e-commerce fulfilment experience is a plus",
      "Willing to work 2 shifts including weekends on rotation",
    ],
    sellingPoints: [
      "Peak-season incentive during 11.11 and 12.12",
      "Overtime paid",
      "Near Kapuk bus routes",
    ],
    jobstreet: {
      category: "Manufacturing, Transport & Logistics",
      subcategory: "Warehousing, Storage & Distribution",
      workType: "Contract/Temp",
    },
    assessment: PRACTICAL_FACTORY(
      "Pick-and-pack accuracy test",
      "Pick and pack 15 orders from a sample pick list",
    ),
    screening: [
      {
        question: "Are you willing to work 2 shifts including weekends?",
        type: "yes-no",
        knockout: "No",
      },
      { question: "Have you used a handheld scanner?", type: "yes-no", knockout: null },
      { question: "Do you have a motorcycle and SIM C?", type: "yes-no", knockout: null },
    ],
    priorRoles: [
      "Picker Packer",
      "Warehouse Helper",
      "Packing Staff",
      "Warehouse Staff",
      "Checker",
    ],
    priorCompanies: [
      "PT Logistik Nusantara Cepat",
      "PT Mitra Gudang Sejahtera",
      "PT Fulfilment Express Indonesia",
      "PT Distribusi Kosmetik Utama",
      "PT Ritel Mode Nusantara",
    ],
    majors: ["IPS", "IPA", "Administrasi Perkantoran", "Teknik Kendaraan Ringan"],
    institutions: SMK,
    interviewCriteria: ["Accuracy", "Physical readiness", "Discipline", "Teamwork"],
  },
  inventory: {
    family: "inventory",
    label: "Inventory admin",
    template: "production",
    education: "SMA/SMK",
    minExperience: 1,
    skills: [
      "Microsoft Excel",
      "Stock reconciliation",
      "WMS / ERP entry",
      "Delivery orders",
      "Stock opname",
    ],
    strengthPhrases: {
      "Microsoft Excel": "comfortable with Excel lookups",
      "Stock reconciliation": "reconciles system and physical stock",
      "WMS / ERP entry": "enters transactions in a WMS or ERP",
      "Delivery orders": "prepares delivery orders",
      "Stock opname": "has run stock opname",
    },
    gapPhrases: {
      "Microsoft Excel": "basic Excel only",
      "Stock reconciliation": "no reconciliation experience",
      "WMS / ERP entry": "has not used a WMS or ERP",
      "Delivery orders": "no delivery order experience",
      "Stock opname": "no stock opname experience",
    },
    summary: (t, site, co) =>
      `${co} needs an ${t} at ${site} to keep stock records accurate across thousands of SKUs. You will record goods in and out, reconcile stock and prepare delivery documents.`,
    responsibilities: [
      "Record goods receipts and issues in the warehouse system",
      "Reconcile system stock with physical counts",
      "Prepare delivery orders and stock reports",
      "Coordinate with purchasing and sales admin on discrepancies",
    ],
    requirements: [
      "Minimum SMA/SMK, D3 preferred",
      "At least 1 year as inventory or warehouse admin",
      "Good with Excel",
      "Careful and organised",
    ],
    sellingPoints: [
      "Office hours with Saturday half-day",
      "ERP training provided",
      "Stable distribution business",
    ],
    jobstreet: {
      category: "Administration & Office Support",
      subcategory: "Data Entry & Word Processing",
      workType: "Contract/Temp",
    },
    assessment: {
      name: "Excel and stock reconciliation test",
      kind: "online",
      durationMin: 40,
      questions: ["Reconcile a stock card with 20 transactions", "VLOOKUP and pivot exercise"],
    },
    screening: [
      { question: "Rate your Excel skill (1–5)", type: "number" },
      { question: "Have you done stock opname?", type: "yes-no", knockout: null },
    ],
    priorRoles: ["Admin Gudang", "Inventory Admin", "Stock Admin", "Warehouse Admin"],
    priorCompanies: [
      "PT Logistik Nusantara Cepat",
      "PT Mitra Gudang Sejahtera",
      "PT Distribusi Kosmetik Utama",
    ],
    majors: ["Akuntansi", "Administrasi Perkantoran", "IPS"],
    institutions: SMK,
    interviewCriteria: ["Accuracy", "Excel skill", "Communication", "Integrity"],
  },
  merchandiser: {
    family: "merchandiser",
    label: "Merchandising",
    template: "office",
    education: "S1",
    minExperience: 2,
    skills: [
      "Range planning",
      "Sell-through analysis",
      "Supplier sampling",
      "Trend research",
      "Microsoft Excel",
      "Costing",
    ],
    strengthPhrases: {
      "Range planning": "has planned seasonal ranges",
      "Sell-through analysis": "tracks sell-through and markdowns by SKU",
      "Supplier sampling": "has run sampling with suppliers",
      "Trend research": "does trend research for accessories",
      "Microsoft Excel": "strong in Excel pivot tables",
      Costing: "builds product costings",
    },
    gapPhrases: {
      "Range planning": "no range planning ownership yet",
      "Sell-through analysis": "limited sell-through analysis",
      "Supplier sampling": "no supplier sampling experience",
      "Trend research": "trend research not shown",
      "Microsoft Excel": "Excel level unclear",
      Costing: "no costing experience",
    },
    summary: (t, site, co) =>
      `As ${t} at ${co} you will plan and develop accessory ranges for SBP's wholesale and retail customers, from trend research and sampling to launch and sell-through tracking. Based at ${site}.`,
    responsibilities: [
      "Plan seasonal ranges for hair accessories and fashion jewelry",
      "Brief designers and run sampling with factories",
      "Track sell-through by SKU and recommend reorders or markdowns",
      "Build costings with purchasing and finance",
    ],
    requirements: [
      "S1 in Fashion, Business or Design",
      "2+ years as merchandiser in fashion or accessories",
      "Strong Excel and numeracy",
      "Good sense of trends",
    ],
    sellingPoints: [
      "Own ranges sold in 2,000+ stores",
      "Work with in-house factories",
      "Hybrid-friendly head office team",
    ],
    jobstreet: {
      category: "Retail & Consumer Products",
      subcategory: "Merchandisers",
      workType: "Full time",
    },
    assessment: {
      name: "Range planning case study",
      kind: "online",
      durationMin: 60,
      questions: [
        "Plan a 30-SKU Lebaran range with a margin target",
        "Analyse a sell-through report and recommend actions",
      ],
    },
    screening: [
      { question: "Years of merchandising experience", type: "number" },
      { question: "Have you worked in fashion accessories?", type: "yes-no", knockout: null },
    ],
    priorRoles: ["Merchandiser", "Assistant Merchandiser", "Product Development Staff", "Buyer"],
    priorCompanies: [
      "PT Ritel Mode Nusantara",
      "PT Aksesori Wanita Indonesia",
      "PT Fashion Mart Jaya",
      "PT Busana Prima Cikarang",
    ],
    majors: ["Desain Mode", "Manajemen", "Manajemen Bisnis", "Desain Produk"],
    institutions: UNI,
    interviewCriteria: [
      "Commercial sense",
      "Product knowledge",
      "Analytical skill",
      "Communication",
    ],
  },
  marketplace: {
    family: "marketplace",
    label: "E-commerce",
    template: "office",
    education: "S1",
    minExperience: 1,
    skills: [
      "Shopee Seller Center",
      "Tokopedia",
      "TikTok Shop live selling",
      "Campaign planning",
      "Ads management",
      "Marketplace analytics",
    ],
    strengthPhrases: {
      "Shopee Seller Center": "managed a Shopee Mall store",
      Tokopedia: "ran Tokopedia Official Store operations",
      "TikTok Shop live selling": "ran TikTok Shop live sessions",
      "Campaign planning": "planned 11.11 and 12.12 campaigns",
      "Ads management": "managed Shopee and TikTok ads with ROAS targets",
      "Marketplace analytics": "reads marketplace dashboards and conversion funnels",
    },
    gapPhrases: {
      "Shopee Seller Center": "no Shopee Seller Center experience",
      Tokopedia: "limited Tokopedia experience",
      "TikTok Shop live selling": "limited TikTok Shop live selling",
      "Campaign planning": "has not owned a campaign calendar",
      "Ads management": "no paid ads ownership",
      "Marketplace analytics": "analytics depth unclear",
    },
    summary: (t, site, co) =>
      `${co} sells SBP accessory brands on Shopee, Tokopedia and TikTok Shop. As ${t} you will grow GMV for our official stores by running campaigns, ads and listings, working with the content and live commerce team at ${site}.`,
    responsibilities: [
      "Manage listings, pricing and stock for official stores on Shopee, Tokopedia and TikTok Shop",
      "Plan and execute monthly campaigns, including 11.11 and 12.12",
      "Manage marketplace ads to ROAS targets",
      "Report weekly GMV, conversion and traffic with clear actions",
    ],
    requirements: [
      "S1 any major",
      "1–3 years handling marketplace stores",
      "Hands-on with Shopee Seller Center and TikTok Shop",
      "Data-driven and comfortable with Excel",
    ],
    sellingPoints: [
      "Hybrid: 3 days in office",
      "Run official stores for 4 brands",
      "GMV-based quarterly bonus",
    ],
    jobstreet: {
      category: "Marketing & Communications",
      subcategory: "Digital & Search Marketing",
      workType: "Full time",
    },
    assessment: {
      name: "AI video screening",
      kind: "video",
      durationMin: 15,
      questions: [
        "Walk us through how you would plan a 12.12 campaign for a hair accessories brand on Shopee.",
        "Your TikTok Shop ROAS dropped from 8 to 4 in a week. What do you check first?",
        "Tell us about a listing you improved and what happened to conversion.",
      ],
    },
    screening: [
      {
        question: "Which marketplaces have you managed?",
        type: "choice",
        options: ["Shopee", "Tokopedia", "TikTok Shop", "Lazada"],
      },
      { question: "Highest monthly GMV you have managed (Rp)", type: "number" },
      {
        question: "Are you comfortable with 3 days a week in Asemka?",
        type: "yes-no",
        knockout: "No",
      },
    ],
    priorRoles: [
      "E-commerce Specialist",
      "Marketplace Admin",
      "Key Account Marketplace",
      "E-commerce Executive",
    ],
    priorCompanies: [
      "Toko Online Rumah Tas",
      "PT Ritel Mode Nusantara",
      "PT Distribusi Kosmetik Utama",
      "PT Kosmetika Digital Indonesia",
      "PT Aksesori Wanita Indonesia",
    ],
    majors: ["Manajemen", "Ilmu Komunikasi", "Manajemen Bisnis", "Sistem Informasi"],
    institutions: UNI,
    interviewCriteria: ["Marketplace knowledge", "Analytical skill", "Ownership", "Communication"],
  },
  finance: {
    family: "finance",
    label: "Finance",
    template: "office",
    education: "D3",
    minExperience: 1,
    skills: [
      "Accounts receivable",
      "e-Faktur",
      "Microsoft Excel",
      "Bank reconciliation",
      "Accurate / ERP",
      "Collection follow-up",
    ],
    strengthPhrases: {
      "Accounts receivable": "has handled AR ageing for distributors",
      "e-Faktur": "issues e-Faktur",
      "Microsoft Excel": "uses VLOOKUP and pivot tables daily",
      "Bank reconciliation": "does monthly bank reconciliation",
      "Accurate / ERP": "worked in Accurate",
      "Collection follow-up": "follows up overdue invoices with customers",
    },
    gapPhrases: {
      "Accounts receivable": "no AR experience",
      "e-Faktur": "no e-Faktur experience",
      "Microsoft Excel": "Excel level unclear",
      "Bank reconciliation": "no bank reconciliation experience",
      "Accurate / ERP": "no ERP or Jurnal migration experience",
      "Collection follow-up": "no collection experience",
    },
    summary: (t, site, co) =>
      `${co} distributes SBP products to wholesalers and modern retail across Indonesia. As ${t} at ${site} you will invoice customers, keep AR ageing healthy and make sure every payment is matched.`,
    responsibilities: [
      "Issue sales invoices and e-Faktur",
      "Maintain AR ageing and follow up overdue payments",
      "Match incoming payments and prepare bank reconciliations",
      "Support month-end closing",
    ],
    requirements: [
      "D3/S1 Accounting",
      "1–3 years in AR or billing",
      "Familiar with e-Faktur and Accurate or another ERP",
      "Strong Excel",
    ],
    sellingPoints: [
      "Stable group with 4 companies",
      "Exposure to group consolidation",
      "Office hours, Monday–Friday",
    ],
    jobstreet: {
      category: "Accounting",
      subcategory: "Accounts Receivable/Credit Control",
      workType: "Full time",
    },
    assessment: {
      name: "Excel for finance",
      kind: "online",
      durationMin: 45,
      questions: [
        "Build an AR ageing from raw invoices",
        "Bank reconciliation exercise",
        "e-Faktur scenario questions",
      ],
    },
    screening: [
      { question: "Have you issued e-Faktur?", type: "yes-no", knockout: null },
      { question: "Which accounting software have you used?", type: "short" },
    ],
    priorRoles: ["AR Staff", "Billing Staff", "Accounting Staff", "Finance Admin"],
    priorCompanies: [
      "PT Distribusi Kosmetik Utama",
      "PT Ritel Mode Nusantara",
      "PT Logistik Nusantara Cepat",
      "KAP Hendra & Rekan",
      "PT Sinar Plastik Indah",
    ],
    majors: ["Akuntansi", "Manajemen Keuangan", "Perpajakan"],
    institutions: UNI,
    interviewCriteria: ["Accounting knowledge", "Accuracy", "Communication", "Integrity"],
  },
  design: {
    family: "design",
    label: "Creative",
    template: "office",
    education: "S1",
    minExperience: 2,
    skills: [
      "Adobe Illustrator",
      "Photoshop",
      "Packaging design",
      "Marketplace banners",
      "Brand guidelines",
      "Photo retouching",
    ],
    strengthPhrases: {
      "Adobe Illustrator": "strong Illustrator skills",
      Photoshop: "solid Photoshop work",
      "Packaging design": "designed retail packaging",
      "Marketplace banners": "made marketplace campaign banners",
      "Brand guidelines": "works within brand guidelines",
      "Photo retouching": "retouches product photos",
    },
    gapPhrases: {
      "Adobe Illustrator": "Illustrator not shown",
      Photoshop: "limited Photoshop",
      "Packaging design": "no packaging work in portfolio",
      "Marketplace banners": "no marketplace creative",
      "Brand guidelines": "no brand system work",
      "Photo retouching": "no retouching samples",
    },
    summary: (t, site, co) =>
      `Design packaging, marketplace banners and campaign visuals for SBP's accessory brands. As ${t} at ${co} you will work with brand and e-commerce teams at ${site}.`,
    responsibilities: [
      "Design packaging and hang tags",
      "Produce marketplace banners and campaign visuals",
      "Retouch product photos",
      "Keep every output on brand",
    ],
    requirements: [
      "S1 DKV or similar",
      "2+ years in-house or agency",
      "Portfolio with packaging and e-commerce work",
      "Fluent in Illustrator and Photoshop",
    ],
    sellingPoints: ["See your packaging in 2,000+ stores", "Hybrid", "Creative tools budget"],
    jobstreet: {
      category: "Design & Architecture",
      subcategory: "Graphic Design",
      workType: "Full time",
    },
    assessment: {
      name: "Design brief test",
      kind: "online",
      durationMin: 120,
      questions: [
        "Design a 12.12 marketplace banner set",
        "Propose packaging for a hair clip gift box",
      ],
    },
    screening: [{ question: "Portfolio link", type: "short" }],
    priorRoles: ["Graphic Designer", "Junior Designer", "Visual Designer"],
    priorCompanies: [
      "CV Grafika Kreatif",
      "PT Kosmetika Digital Indonesia",
      "Toko Online Rumah Tas",
      "PT Kemasan Cerdas",
    ],
    majors: ["Desain Komunikasi Visual", "Desain Produk"],
    institutions: UNI,
    interviewCriteria: ["Portfolio quality", "Brand sense", "Speed", "Collaboration"],
  },
  maintenance: {
    family: "maintenance",
    label: "Maintenance",
    template: "production",
    education: "SMA/SMK",
    minExperience: 2,
    skills: [
      "Electrical troubleshooting",
      "Pneumatics",
      "Preventive maintenance",
      "Plating line equipment",
      "Welding",
      "Shift work",
    ],
    strengthPhrases: {
      "Electrical troubleshooting": "troubleshoots motors and panels",
      Pneumatics: "maintains pneumatic systems",
      "Preventive maintenance": "runs preventive maintenance schedules",
      "Plating line equipment": "has serviced plating rectifiers",
      Welding: "certified welder",
      "Shift work": "has worked shifts",
    },
    gapPhrases: {
      "Electrical troubleshooting": "no electrical troubleshooting",
      Pneumatics: "no pneumatics experience",
      "Preventive maintenance": "no PM experience",
      "Plating line equipment": "no plating equipment experience",
      Welding: "no welding certificate",
      "Shift work": "has not worked shifts",
    },
    summary: (t, site, co) =>
      `Keep ${co}'s production and plating lines at ${site} running. As ${t} you will do preventive maintenance and fix breakdowns fast.`,
    responsibilities: [
      "Run preventive maintenance",
      "Troubleshoot electrical and pneumatic faults",
      "Keep spare parts records",
      "Support machine installations",
    ],
    requirements: [
      "SMK Electrical or Mechanical",
      "2+ years in factory maintenance",
      "Willing to work shifts and be on call",
    ],
    sellingPoints: ["On-call allowance", "Technical certification support", "Modern plating line"],
    jobstreet: {
      category: "Trades & Services",
      subcategory: "Maintenance & Handyperson Services",
      workType: "Full time",
    },
    assessment: PRACTICAL_FACTORY("Technical practical test", "Diagnose a motor starter fault"),
    screening: [
      {
        question: "Do you have a welding or electrical certificate?",
        type: "yes-no",
        knockout: null,
      },
    ],
    priorRoles: ["Maintenance Technician", "Electrical Technician", "Mechanic"],
    priorCompanies: [
      "PT Cahaya Elektrik Indonesia",
      "PT Mitra Komponen Presisi",
      "PT Logam Mulia Presisi",
    ],
    majors: ["Teknik Elektro", "Teknik Mesin", "Teknik Instalasi Listrik"],
    institutions: SMK,
    interviewCriteria: ["Technical skill", "Problem solving", "Safety", "Shift readiness"],
  },
};

export const FAMILY_BY_POSITION: Record<string, RoleFamily> = {
  "pos-operator": "assembly",
  "pos-assembly": "assembly",
  "pos-plating": "assembly",
  "pos-sewing": "sewing",
  "pos-qc": "qc",
  "pos-picker": "warehouse",
  "pos-forklift": "warehouse",
  "pos-dispatch": "warehouse",
  "pos-wh-admin": "inventory",
  "pos-merch": "merchandiser",
  "pos-designer": "merchandiser",
  "pos-buyer": "merchandiser",
  "pos-ecom-spec": "marketplace",
  "pos-ecom-cs": "marketplace",
  "pos-live": "marketplace",
  "pos-content": "design",
  "pos-graphic": "design",
  "pos-ar": "finance",
  "pos-ap": "finance",
  "pos-cashier": "finance",
  "pos-tax": "finance",
  "pos-mnt": "maintenance",
};

export function familyForPosition(positionId: string, departmentId?: string): RoleFamily {
  const f = FAMILY_BY_POSITION[positionId];
  if (f) return f;
  if (departmentId === "dep-fin") return "finance";
  if (departmentId === "dep-ecom" || departmentId === "dep-sales") return "marketplace";
  if (departmentId === "dep-wh" || departmentId === "dep-log") return "warehouse";
  if (departmentId === "dep-qc") return "qc";
  if (departmentId === "dep-mkt") return "design";
  if (departmentId === "dep-md" || departmentId === "dep-pur") return "merchandiser";
  if (departmentId === "dep-mnt") return "maintenance";
  return "assembly";
}

/** Places SBP applicants live, with rough coordinates for commute estimates. */
export const AREAS: { name: string; city: string; lat: number; lng: number }[] = [
  { name: "Cikupa", city: "Kabupaten Tangerang", lat: -6.23, lng: 106.51 },
  { name: "Balaraja", city: "Kabupaten Tangerang", lat: -6.2, lng: 106.45 },
  { name: "Pasar Kemis", city: "Kabupaten Tangerang", lat: -6.17, lng: 106.53 },
  { name: "Tigaraksa", city: "Kabupaten Tangerang", lat: -6.26, lng: 106.48 },
  { name: "Curug", city: "Kabupaten Tangerang", lat: -6.26, lng: 106.56 },
  { name: "Karawaci", city: "Kota Tangerang", lat: -6.22, lng: 106.61 },
  { name: "Cipondoh", city: "Kota Tangerang", lat: -6.19, lng: 106.68 },
  { name: "Ciledug", city: "Kota Tangerang", lat: -6.23, lng: 106.71 },
  { name: "Serpong", city: "Tangerang Selatan", lat: -6.3, lng: 106.66 },
  { name: "Cengkareng", city: "Jakarta Barat", lat: -6.15, lng: 106.73 },
  { name: "Kalideres", city: "Jakarta Barat", lat: -6.14, lng: 106.7 },
  { name: "Kapuk Muara", city: "Jakarta Utara", lat: -6.12, lng: 106.75 },
  { name: "Penjaringan", city: "Jakarta Utara", lat: -6.12, lng: 106.79 },
  { name: "Grogol Petamburan", city: "Jakarta Barat", lat: -6.16, lng: 106.79 },
  { name: "Tambora", city: "Jakarta Barat", lat: -6.15, lng: 106.8 },
  { name: "Kebon Jeruk", city: "Jakarta Barat", lat: -6.19, lng: 106.77 },
  { name: "Pademangan", city: "Jakarta Utara", lat: -6.13, lng: 106.84 },
  { name: "Tanjung Priok", city: "Jakarta Utara", lat: -6.12, lng: 106.88 },
  { name: "Kelapa Gading", city: "Jakarta Utara", lat: -6.16, lng: 106.9 },
  { name: "Tebet", city: "Jakarta Selatan", lat: -6.23, lng: 106.85 },
  { name: "Kebayoran Baru", city: "Jakarta Selatan", lat: -6.24, lng: 106.8 },
  { name: "Cakung", city: "Jakarta Timur", lat: -6.18, lng: 106.94 },
  { name: "Duren Sawit", city: "Jakarta Timur", lat: -6.23, lng: 106.92 },
  { name: "Bekasi Barat", city: "Kota Bekasi", lat: -6.24, lng: 106.99 },
  { name: "Tambun", city: "Kabupaten Bekasi", lat: -6.26, lng: 107.05 },
  { name: "Cibitung", city: "Kabupaten Bekasi", lat: -6.26, lng: 107.09 },
  { name: "Cikarang Utara", city: "Kabupaten Bekasi", lat: -6.27, lng: 107.15 },
  { name: "Cikarang Barat", city: "Kabupaten Bekasi", lat: -6.3, lng: 107.1 },
  { name: "Setu", city: "Kabupaten Bekasi", lat: -6.33, lng: 107.06 },
  { name: "Depok", city: "Kota Depok", lat: -6.4, lng: 106.82 },
];

/** Rough door-to-door commute in minutes by motorbike in Jabodetabek traffic. */
export function commuteMinutes(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
): number {
  const dx = (from.lng - to.lng) * 110.6;
  const dy = (from.lat - to.lat) * 110.6;
  const km = Math.sqrt(dx * dx + dy * dy) * 1.3;
  return Math.max(10, Math.round(8 + km * 2.6));
}

export const JOBSTREET_LOCATIONS: Record<string, string> = {
  "br-asemka": "Jakarta Barat, Jakarta Raya",
  "br-kapuk": "Jakarta Utara, Jakarta Raya",
  "br-cikupa": "Tangerang, Banten",
  "br-kalideres": "Jakarta Barat, Jakarta Raya",
  "br-cikarang": "Bekasi, Jawa Barat",
};

export const JOBSTREET_CATEGORIES: Record<string, string[]> = {
  "Manufacturing, Transport & Logistics": [
    "Production, Planning & Scheduling",
    "Machine Operators",
    "Quality Assurance & Control",
    "Warehousing, Storage & Distribution",
  ],
  "Retail & Consumer Products": ["Merchandisers", "Buying", "Retail Assistants"],
  "Marketing & Communications": [
    "Digital & Search Marketing",
    "Brand Management",
    "Marketing Communications",
  ],
  Accounting: [
    "Accounts Receivable/Credit Control",
    "Accounts Payable",
    "Bookkeeping & Small Practice Accounting",
  ],
  "Administration & Office Support": ["Data Entry & Word Processing", "Administrative Assistants"],
  "Design & Architecture": ["Graphic Design", "Fashion & Textile Design"],
  "Trades & Services": ["Maintenance & Handyperson Services", "Technicians"],
};
