/**
 * Performance reference data for SBP Group: the KPI library (company →
 * department → individual), questionnaire templates and the comment
 * library used for seeded reviews.
 */
import type {
  Direction,
  GoalCategory,
  GoalUnit,
  QuestionnaireTemplate,
} from "@/lib/api/performance-model";

export interface KpiTpl {
  key: string;
  name: string;
  unit: GoalUnit;
  unitLabel?: string;
  direction: Direction;
  baseline: number | null;
  /** Fixed target, or [min, max, step] for a per-person target. */
  target: number | [number, number, number];
  cumulative?: boolean;
  category: GoalCategory;
  weight?: number;
  /** Department goal key (individual KPIs) or company goal key by entity code (department goals). */
  parent?: string;
  parentBy?: Record<string, string>;
  targetBy?: Record<string, number>;
  description?: string;
}

const K = (
  key: string,
  name: string,
  unit: GoalUnit,
  direction: Direction,
  baseline: number | null,
  target: KpiTpl["target"],
  category: GoalCategory,
  extra: Partial<KpiTpl> = {},
): KpiTpl => ({ key, name, unit, direction, baseline, target, category, ...extra });

// ── Company goals ─────────────────────────────────────────────────────────

export const COMPANY_GOALS: (KpiTpl & { entityCode: string; parentKey?: string })[] = [
  {
    ...K("grp-sales", "Grow group net sales", "idr", "higher", null, 420_000_000_000, "Financial", {
      cumulative: true,
      description: "Consolidated net sales across all SBP companies and channels.",
    }),
    entityCode: "sbp",
  },
  {
    ...K("grp-margin", "Group gross margin", "percent", "higher", 34, 38, "Financial", {
      description: "Consolidated gross margin after production and freight cost.",
    }),
    entityCode: "sbp",
  },
  {
    ...K(
      "grp-otif",
      "On-time in-full delivery to customers (OTIF)",
      "percent",
      "higher",
      88,
      95,
      "Customer",
      { description: "Orders delivered complete and on the promised date, all channels." },
    ),
    entityCode: "sbp",
  },
  {
    ...K("grp-turnover", "Voluntary turnover", "percent", "lower", 18, 12, "People & growth", {
      description: "Annualised voluntary leavers as a share of average headcount.",
    }),
    entityCode: "sbp",
  },
  {
    ...K(
      "bka-output",
      "BKA production output",
      "number",
      "higher",
      null,
      14_400_000,
      "Internal process",
      {
        unitLabel: "pcs",
        cumulative: true,
        description: "Finished hair ornaments and jewelry pieces released to the warehouse.",
      },
    ),
    entityCode: "bka",
    parentKey: "grp-sales",
  },
  {
    ...K("bka-reject", "BKA QC reject rate", "percent", "lower", 3.4, 2.0, "Internal process", {
      description: "Rejected pieces at final QC as a share of output.",
    }),
    entityCode: "bka",
    parentKey: "grp-margin",
  },
  {
    ...K("bdn-sales", "BDN net sales", "idr", "higher", null, 62_000_000_000, "Financial", {
      cumulative: true,
      description: "Fashion display and home living sales, wholesale and project.",
    }),
    entityCode: "bdn",
    parentKey: "grp-sales",
  },
  {
    ...K("bdn-otd", "BDN on-time project delivery", "percent", "higher", 85, 95, "Customer", {
      description: "Display projects installed on the agreed date.",
    }),
    entityCode: "bdn",
    parentKey: "grp-otif",
  },
  {
    ...K(
      "btg-output",
      "BTG production output",
      "number",
      "higher",
      null,
      6_000_000,
      "Internal process",
      {
        unitLabel: "pcs",
        cumulative: true,
        description: "Textile and garment accessories released to the warehouse.",
      },
    ),
    entityCode: "btg",
    parentKey: "grp-sales",
  },
  {
    ...K("btg-cost", "BTG cost per unit", "idr", "lower", 1_450, 1_300, "Financial", {
      description: "Average conversion cost per finished piece.",
    }),
    entityCode: "btg",
    parentKey: "grp-margin",
  },
];

// ── Department goals ──────────────────────────────────────────────────────

const ALLP = (sbp: string, bka: string, bdn: string, btg: string) => ({ sbp, bka, bdn, btg });

export const DEPT_GOALS: Record<string, KpiTpl[]> = {
  "dep-sales": [
    K("sales-net", "Wholesale net sales", "idr", "higher", null, 210_000_000_000, "Financial", {
      cumulative: true,
      targetBy: { bdn: 40_000_000_000 },
      parentBy: ALLP("grp-sales", "bka-output", "bdn-sales", "btg-output"),
    }),
    K("sales-new", "New B2B accounts opened", "number", "higher", null, 60, "Customer", {
      unitLabel: "accounts",
      cumulative: true,
      targetBy: { bdn: 18 },
      parentBy: ALLP("grp-sales", "bka-output", "bdn-sales", "btg-output"),
    }),
  ],
  "dep-ecom": [
    K("ecom-gmv", "Marketplace GMV", "idr", "higher", null, 96_000_000_000, "Financial", {
      cumulative: true,
      parentBy: ALLP("grp-sales", "", "", ""),
    }),
    K("ecom-return", "Return and refund rate", "percent", "lower", 6, 3, "Customer", {
      parentBy: ALLP("grp-otif", "", "", ""),
    }),
  ],
  "dep-mkt": [
    K("mkt-leads", "Marketing-qualified B2B leads", "number", "higher", null, 1_200, "Customer", {
      unitLabel: "leads",
      cumulative: true,
      parentBy: ALLP("grp-sales", "", "", ""),
    }),
    K("mkt-roas", "Campaign return on ad spend", "number", "higher", 2.6, 4, "Financial", {
      unitLabel: "x",
      parentBy: ALLP("grp-margin", "", "", ""),
    }),
  ],
  "dep-md": [
    K("md-launch", "New designs launched", "number", "higher", null, 480, "Internal process", {
      unitLabel: "designs",
      cumulative: true,
      targetBy: { bka: 240, bdn: 160 },
      parentBy: ALLP("grp-sales", "bka-output", "bdn-sales", "btg-output"),
    }),
    K(
      "md-sellthru",
      "New collection sell-through (8 weeks)",
      "percent",
      "higher",
      null,
      65,
      "Financial",
      { parentBy: ALLP("grp-margin", "bka-output", "bdn-sales", "btg-output") },
    ),
  ],
  "dep-pur": [
    K("pur-ppv", "Purchase price variance", "percent", "lower", 4, 1.5, "Financial", {
      parentBy: ALLP("grp-margin", "bka-reject", "bdn-sales", "btg-cost"),
    }),
    K("pur-otd", "Supplier on-time delivery", "percent", "higher", 84, 92, "Internal process", {
      parentBy: ALLP("grp-otif", "bka-output", "bdn-otd", "btg-output"),
    }),
  ],
  "dep-prod": [
    K(
      "prod-plan",
      "Production output vs plan",
      "percent",
      "higher",
      null,
      100,
      "Internal process",
      { parentBy: ALLP("grp-otif", "bka-output", "bdn-otd", "btg-output") },
    ),
    K("prod-opd", "Output per operator per day", "number", "higher", 120, 150, "Internal process", {
      unitLabel: "pcs",
      parentBy: ALLP("grp-margin", "bka-output", "bdn-otd", "btg-cost"),
    }),
  ],
  "dep-ppic": [
    K(
      "ppic-ontime",
      "Production orders completed on time",
      "percent",
      "higher",
      85,
      95,
      "Internal process",
      { parentBy: ALLP("grp-otif", "bka-output", "bdn-otd", "btg-output") },
    ),
  ],
  "dep-qc": [
    K("qc-reject", "QC reject rate", "percent", "lower", 3.4, 2, "Internal process", {
      parentBy: ALLP("grp-margin", "bka-reject", "bdn-otd", "btg-cost"),
    }),
    K("qc-complaint", "Customer complaint cases (quality)", "number", "lower", 40, 15, "Customer", {
      unitLabel: "cases",
      parentBy: ALLP("grp-otif", "bka-reject", "bdn-otd", "btg-cost"),
    }),
  ],
  "dep-mnt": [
    K("mnt-downtime", "Unplanned machine downtime", "number", "lower", 40, 20, "Internal process", {
      unitLabel: "hrs/month",
      parentBy: ALLP("grp-margin", "bka-output", "bdn-otd", "btg-cost"),
    }),
  ],
  "dep-wh": [
    K("wh-pick", "Picking accuracy", "percent", "higher", 98, 99.8, "Customer", {
      parentBy: ALLP("grp-otif", "bka-output", "bdn-otd", "btg-output"),
    }),
    K(
      "wh-stock",
      "Stock accuracy (cycle count)",
      "percent",
      "higher",
      96,
      99.5,
      "Internal process",
      { parentBy: ALLP("grp-margin", "bka-reject", "bdn-otd", "btg-cost") },
    ),
  ],
  "dep-log": [
    K("log-otif", "OTIF delivery", "percent", "higher", 88, 96, "Customer", {
      parentBy: ALLP("grp-otif", "", "", ""),
    }),
    K("log-cost", "Delivery cost per order", "idr", "lower", 18_000, 15_000, "Financial", {
      parentBy: ALLP("grp-margin", "", "", ""),
    }),
  ],
  "dep-fin": [
    K("fin-dso", "Days sales outstanding (DSO)", "number", "lower", 62, 45, "Financial", {
      unitLabel: "days",
      parentBy: ALLP("grp-margin", "bka-output", "bdn-sales", "btg-cost"),
    }),
    K("fin-close", "Month-end close", "number", "lower", 8, 5, "Internal process", {
      unitLabel: "working days",
      parentBy: ALLP("grp-margin", "bka-output", "bdn-sales", "btg-cost"),
    }),
  ],
  "dep-hc": [
    K("hc-tth", "Time to hire", "number", "lower", 38, 25, "People & growth", {
      unitLabel: "days",
      parentBy: ALLP("grp-turnover", "bka-output", "bdn-otd", "btg-output"),
    }),
    K(
      "hc-training",
      "Training hours per employee",
      "number",
      "higher",
      null,
      24,
      "People & growth",
      {
        unitLabel: "hours",
        cumulative: true,
        parentBy: ALLP("grp-turnover", "bka-reject", "bdn-otd", "btg-cost"),
      },
    ),
  ],
  "dep-ga": [
    K(
      "ga-sla",
      "GA requests resolved within SLA",
      "percent",
      "higher",
      85,
      95,
      "Internal process",
      { parentBy: ALLP("grp-turnover", "bka-output", "bdn-otd", "btg-cost") },
    ),
  ],
  "dep-it": [
    K("it-uptime", "ERP availability", "percent", "higher", 98, 99.5, "Internal process", {
      parentBy: ALLP("grp-otif", "", "", ""),
    }),
    K("it-sla", "IT tickets resolved within SLA", "percent", "higher", 82, 92, "Internal process", {
      parentBy: ALLP("grp-turnover", "", "", ""),
    }),
  ],
};

// ── Individual KPIs by position ───────────────────────────────────────────

const w = (t: KpiTpl, weight: number, extra: Partial<KpiTpl> = {}): KpiTpl => ({
  ...t,
  ...extra,
  weight,
});

const I = {
  netSales: (range: [number, number, number]) =>
    K("i-net-sales", "Net sales", "idr", "higher", null, range, "Financial", {
      cumulative: true,
      parent: "sales-net",
    }),
  newAccounts: (t: number) =>
    K("i-new-acc", "New B2B accounts opened", "number", "higher", null, t, "Customer", {
      unitLabel: "accounts",
      cumulative: true,
      parent: "sales-new",
    }),
  overdueAr: K("i-overdue", "Overdue AR over 60 days", "percent", "lower", 12, 5, "Financial", {
    parent: "fin-dso",
  }),
  visits: K("i-visits", "Customer visits completed", "number", "higher", null, 480, "Customer", {
    unitLabel: "visits",
    cumulative: true,
    parent: "sales-new",
  }),
  so24: K(
    "i-so24",
    "Sales orders processed within 24 hours",
    "percent",
    "higher",
    88,
    97,
    "Internal process",
    { parent: "sales-net" },
  ),
  invoiceAcc: K(
    "i-inv-acc",
    "Invoice accuracy",
    "percent",
    "higher",
    97,
    99.5,
    "Internal process",
    { parent: "sales-net" },
  ),
  gmv: (range: [number, number, number]) =>
    K("i-gmv", "Marketplace GMV", "idr", "higher", null, range, "Financial", {
      cumulative: true,
      parent: "ecom-gmv",
    }),
  conversion: K("i-conv", "Store conversion rate", "percent", "higher", 1.6, 2.2, "Customer", {
    parent: "ecom-gmv",
  }),
  returns: K("i-returns", "Return and refund rate", "percent", "lower", 6, 3, "Customer", {
    parent: "ecom-return",
  }),
  chatTime: K("i-chat", "Average chat response time", "number", "lower", 15, 5, "Customer", {
    unitLabel: "min",
    parent: "ecom-return",
  }),
  csat: K("i-csat", "Customer satisfaction (CSAT)", "percent", "higher", 84, 92, "Customer", {
    parent: "ecom-return",
  }),
  liveGmv: K(
    "i-live-gmv",
    "Live commerce GMV",
    "idr",
    "higher",
    null,
    [3_000_000_000, 4_200_000_000, 100_000_000],
    "Financial",
    { cumulative: true, parent: "ecom-gmv" },
  ),
  liveSessions: K(
    "i-live-sess",
    "Live sessions hosted",
    "number",
    "higher",
    null,
    240,
    "Customer",
    { unitLabel: "sessions", cumulative: true, parent: "ecom-gmv" },
  ),
  leads: (t: number) =>
    K("i-leads", "Marketing-qualified B2B leads", "number", "higher", null, t, "Customer", {
      unitLabel: "leads",
      cumulative: true,
      parent: "mkt-leads",
    }),
  content: K("i-content", "Content pieces published", "number", "higher", null, 260, "Customer", {
    unitLabel: "pieces",
    cumulative: true,
    parent: "mkt-leads",
  }),
  designOnTime: K(
    "i-design-ot",
    "Design assets delivered on time",
    "percent",
    "higher",
    80,
    95,
    "Internal process",
    { parent: "mkt-roas" },
  ),
  engagement: K("i-engage", "Social engagement rate", "percent", "higher", 2.1, 3.5, "Customer", {
    parent: "mkt-roas",
  }),
  designs: (t: number) =>
    K("i-designs", "New designs launched", "number", "higher", null, t, "Internal process", {
      unitLabel: "designs",
      cumulative: true,
      parent: "md-launch",
    }),
  launchOnTime: K(
    "i-launch-ot",
    "Collection launches on schedule",
    "percent",
    "higher",
    75,
    90,
    "Internal process",
    { parent: "md-launch" },
  ),
  sellThru: K(
    "i-sellthru",
    "New collection sell-through (8 weeks)",
    "percent",
    "higher",
    null,
    65,
    "Financial",
    { parent: "md-sellthru" },
  ),
  stockOut: K("i-stockout", "Stock-out rate, top 100 SKUs", "percent", "lower", 8, 3, "Customer", {
    parent: "md-sellthru",
  }),
  markdown: K("i-markdown", "Markdown rate", "percent", "lower", 18, 12, "Financial", {
    parent: "md-sellthru",
  }),
  ppv: K("i-ppv", "Purchase price variance", "percent", "lower", 4, 1.5, "Financial", {
    parent: "pur-ppv",
  }),
  supplierOtd: K(
    "i-sup-otd",
    "Supplier on-time delivery",
    "percent",
    "higher",
    84,
    92,
    "Internal process",
    { parent: "pur-otd" },
  ),
  poCycle: K("i-po-cycle", "PO cycle time", "number", "lower", 7, 4, "Internal process", {
    unitLabel: "days",
    parent: "pur-otd",
  }),
  outputPlan: K(
    "i-output-plan",
    "Production output vs plan",
    "percent",
    "higher",
    null,
    100,
    "Internal process",
    { parent: "prod-plan" },
  ),
  lineOutput: K(
    "i-line-output",
    "Line output vs plan",
    "percent",
    "higher",
    null,
    100,
    "Internal process",
    { parent: "prod-plan" },
  ),
  rejectRate: K("i-reject", "QC reject rate", "percent", "lower", 3.4, 2, "Internal process", {
    parent: "qc-reject",
  }),
  downtime: K(
    "i-downtime",
    "Unplanned machine downtime",
    "number",
    "lower",
    40,
    20,
    "Internal process",
    { unitLabel: "hrs/month", parent: "mnt-downtime" },
  ),
  lti: K("i-lti", "Lost-time safety incidents", "number", "lower", 4, 0, "People & growth", {
    unitLabel: "incidents",
    parent: "prod-plan",
  }),
  attendance: K(
    "i-attend",
    "Team attendance rate",
    "percent",
    "higher",
    92,
    97,
    "People & growth",
    { parent: "prod-opd" },
  ),
  opOutput: (t: number) =>
    K("i-op-output", "Output per day", "number", "higher", null, t, "Internal process", {
      unitLabel: "pcs",
      parent: "prod-opd",
    }),
  opReject: K(
    "i-op-reject",
    "Personal reject rate",
    "percent",
    "lower",
    3.5,
    2,
    "Internal process",
    { parent: "qc-reject" },
  ),
  ppicOnTime: K(
    "i-ppic-ot",
    "Production orders completed on time",
    "percent",
    "higher",
    85,
    95,
    "Internal process",
    { parent: "ppic-ontime" },
  ),
  shortage: K(
    "i-shortage",
    "Material shortage incidents",
    "number",
    "lower",
    18,
    6,
    "Internal process",
    { unitLabel: "incidents", parent: "ppic-ontime" },
  ),
  scheduleAdh: K("i-sched", "Schedule adherence", "percent", "higher", 85, 95, "Internal process", {
    parent: "ppic-ontime",
  }),
  aqlOnTime: K(
    "i-aql",
    "AQL inspections completed on time",
    "percent",
    "higher",
    90,
    98,
    "Internal process",
    { parent: "qc-reject" },
  ),
  complaints: K(
    "i-complaint",
    "Customer complaint cases (quality)",
    "number",
    "lower",
    40,
    15,
    "Customer",
    { unitLabel: "cases", parent: "qc-complaint" },
  ),
  lotsInspected: K(
    "i-lots",
    "Inspection lots completed",
    "number",
    "higher",
    null,
    2_400,
    "Internal process",
    { unitLabel: "lots", cumulative: true, parent: "qc-reject" },
  ),
  escaped: K(
    "i-escaped",
    "Escaped defects found by customers",
    "number",
    "lower",
    12,
    3,
    "Customer",
    { unitLabel: "cases", parent: "qc-complaint" },
  ),
  pmDone: K(
    "i-pm",
    "Preventive maintenance completed",
    "percent",
    "higher",
    80,
    95,
    "Internal process",
    { parent: "mnt-downtime" },
  ),
  pickAcc: K("i-pick-acc", "Picking accuracy", "percent", "higher", 98, 99.8, "Customer", {
    parent: "wh-pick",
  }),
  stockAcc: K(
    "i-stock-acc",
    "Stock accuracy (cycle count)",
    "percent",
    "higher",
    96,
    99.5,
    "Internal process",
    { parent: "wh-stock" },
  ),
  dispatch24: K(
    "i-dispatch",
    "Orders dispatched within 24 hours",
    "percent",
    "higher",
    90,
    98,
    "Customer",
    { parent: "wh-pick" },
  ),
  discrepancy: K(
    "i-discrep",
    "Stock discrepancy value",
    "idr",
    "lower",
    35_000_000,
    10_000_000,
    "Financial",
    { parent: "wh-stock" },
  ),
  grn24: K(
    "i-grn",
    "Goods receipts posted within 24 hours",
    "percent",
    "higher",
    90,
    98,
    "Internal process",
    { parent: "wh-stock" },
  ),
  linesPerHour: K(
    "i-lph",
    "Lines picked per hour",
    "number",
    "higher",
    null,
    55,
    "Internal process",
    { unitLabel: "lines", parent: "wh-pick" },
  ),
  putaway: K(
    "i-putaway",
    "Putaway completed same day",
    "percent",
    "higher",
    88,
    97,
    "Internal process",
    { parent: "wh-stock" },
  ),
  equipIncidents: K("i-equip", "Equipment incidents", "number", "lower", 3, 0, "People & growth", {
    unitLabel: "incidents",
    parent: "wh-stock",
  }),
  otif: K("i-otif", "OTIF delivery", "percent", "higher", 88, 96, "Customer", {
    parent: "log-otif",
  }),
  costPerOrder: K("i-cpo", "Delivery cost per order", "idr", "lower", 18_000, 15_000, "Financial", {
    parent: "log-cost",
  }),
  pod: K(
    "i-pod",
    "Proof of delivery returned within 3 days",
    "percent",
    "higher",
    82,
    95,
    "Internal process",
    { parent: "log-otif" },
  ),
  onTimeDel: K("i-ontime-del", "On-time deliveries", "percent", "higher", 88, 95, "Customer", {
    parent: "log-otif",
  }),
  vehicleInc: K("i-vehicle", "Vehicle incidents", "number", "lower", 2, 0, "People & growth", {
    unitLabel: "incidents",
    parent: "log-cost",
  }),
  monthClose: K("i-close", "Month-end close", "number", "lower", 8, 5, "Internal process", {
    unitLabel: "working days",
    parent: "fin-close",
  }),
  dso: K("i-dso", "Days sales outstanding (DSO)", "number", "lower", 62, 45, "Financial", {
    unitLabel: "days",
    parent: "fin-dso",
  }),
  auditFindings: K("i-audit", "Audit findings", "number", "lower", 6, 1, "Internal process", {
    unitLabel: "findings",
    parent: "fin-close",
  }),
  taxOnTime: K(
    "i-tax-ot",
    "Tax filings on time (PPh, PPN)",
    "percent",
    "higher",
    95,
    100,
    "Internal process",
    { parent: "fin-close" },
  ),
  vendorPay: K(
    "i-vendor-pay",
    "Vendor payments on time",
    "percent",
    "higher",
    90,
    98,
    "Internal process",
    { parent: "fin-close" },
  ),
  invoiceTime: K(
    "i-inv-time",
    "Invoice processing time",
    "number",
    "lower",
    6,
    3,
    "Internal process",
    { unitLabel: "days", parent: "fin-close" },
  ),
  pettyCash: K(
    "i-petty",
    "Petty cash settled on time",
    "percent",
    "higher",
    90,
    98,
    "Internal process",
    { parent: "fin-close" },
  ),
  tth: K("i-tth", "Time to hire", "number", "lower", 38, 25, "People & growth", {
    unitLabel: "days",
    parent: "hc-tth",
  }),
  turnover: K("i-turnover", "Voluntary turnover", "percent", "lower", 18, 12, "People & growth", {
    parent: "hc-tth",
  }),
  training: K(
    "i-training",
    "Training hours per employee",
    "number",
    "higher",
    null,
    24,
    "People & growth",
    { unitLabel: "hours", cumulative: true, parent: "hc-training" },
  ),
  reviewDone: K(
    "i-review-done",
    "Performance reviews completed on time",
    "percent",
    "higher",
    80,
    100,
    "People & growth",
    { parent: "hc-training" },
  ),
  payrollAcc: K(
    "i-payroll-acc",
    "Payroll accuracy",
    "percent",
    "higher",
    99,
    100,
    "Internal process",
    { parent: "hc-tth" },
  ),
  filings: K(
    "i-filings",
    "BPJS and PPh 21 filings on time",
    "percent",
    "higher",
    95,
    100,
    "Internal process",
    { parent: "hc-tth" },
  ),
  attendanceClose: K(
    "i-att-close",
    "Attendance data closed by payroll cut-off",
    "percent",
    "higher",
    90,
    100,
    "Internal process",
    { parent: "hc-tth" },
  ),
  offerAccept: K(
    "i-offer",
    "Offer acceptance rate",
    "percent",
    "higher",
    75,
    85,
    "People & growth",
    { parent: "hc-tth" },
  ),
  hmSat: K(
    "i-hm-sat",
    "Hiring manager satisfaction",
    "percent",
    "higher",
    80,
    90,
    "People & growth",
    { parent: "hc-tth" },
  ),
  gaSla: K(
    "i-ga-sla",
    "GA requests resolved within SLA",
    "percent",
    "higher",
    85,
    95,
    "Internal process",
    { parent: "ga-sla" },
  ),
  facilityCost: K(
    "i-facility",
    "Facility cost vs budget",
    "percent",
    "lower",
    105,
    98,
    "Financial",
    { parent: "ga-sla" },
  ),
  erp: K("i-erp", "ERP availability", "percent", "higher", 98, 99.5, "Internal process", {
    parent: "it-uptime",
  }),
  itSla: K(
    "i-it-sla",
    "IT tickets resolved within SLA",
    "percent",
    "higher",
    82,
    92,
    "Internal process",
    { parent: "it-sla" },
  ),
  projects: K(
    "i-projects",
    "IT projects delivered on schedule",
    "percent",
    "higher",
    70,
    90,
    "Internal process",
    { parent: "it-uptime" },
  ),
};

export const POSITION_KPIS: Record<string, KpiTpl[]> = {
  "pos-dir-ops": [w(I.outputPlan, 40), w(I.otif, 30), w(I.rejectRate, 30)],
  "pos-dir-com": [
    w(I.netSales([300_000_000_000, 300_000_000_000, 1]), 50),
    w(I.gmv([96_000_000_000, 96_000_000_000, 1]), 30),
    w(I.overdueAr, 20),
  ],
  "pos-gm-plant": [w(I.outputPlan, 40), w(I.rejectRate, 25), w(I.downtime, 15), w(I.lti, 20)],
  "pos-fin-mgr": [w(I.monthClose, 35), w(I.dso, 35), w(I.auditFindings, 30)],
  "pos-fin-spv": [w(I.monthClose, 50), w(I.auditFindings, 25), w(I.vendorPay, 25)],
  "pos-tax": [w(I.taxOnTime, 60), w(I.auditFindings, 40)],
  "pos-ar": [w(I.dso, 50), w(I.overdueAr, 50)],
  "pos-ap": [w(I.vendorPay, 60), w(I.invoiceTime, 40)],
  "pos-cashier": [w(I.pettyCash, 60), w(I.vendorPay, 40)],
  "pos-hc-mgr": [w(I.tth, 30), w(I.turnover, 30), w(I.training, 20), w(I.reviewDone, 20)],
  "pos-payroll-spv": [w(I.payrollAcc, 50), w(I.filings, 50)],
  "pos-hr-spv": [w(I.tth, 40), w(I.attendanceClose, 30), w(I.training, 30)],
  "pos-recruiter": [w(I.tth, 50), w(I.offerAccept, 25), w(I.hmSat, 25)],
  "pos-hr-staff": [w(I.attendanceClose, 50), w(I.training, 25), w(I.tth, 25)],
  "pos-ga-spv": [w(I.gaSla, 60), w(I.facilityCost, 40)],
  "pos-ga-staff": [w(I.gaSla, 70), w(I.facilityCost, 30)],
  "pos-driver": [w(I.onTimeDel, 60), w(I.vehicleInc, 40)],
  "pos-it-mgr": [w(I.erp, 40), w(I.itSla, 30), w(I.projects, 30)],
  "pos-it-sys": [w(I.erp, 40), w(I.projects, 40), w(I.itSla, 20)],
  "pos-it-sup": [w(I.itSla, 70), w(I.erp, 30)],
  "pos-sales-mgr": [
    w(I.netSales([180_000_000_000, 180_000_000_000, 1]), 50),
    w(I.newAccounts(40), 20),
    w(I.overdueAr, 15),
    w(I.visits, 15, { target: 240 }),
  ],
  "pos-sales-spv": [
    w(I.netSales([42_000_000_000, 60_000_000_000, 1_000_000_000]), 50),
    w(I.newAccounts(15), 20),
    w(I.overdueAr, 15),
    w(I.visits, 15, { target: 360 }),
  ],
  "pos-sales-exec": [
    w(I.netSales([12_000_000_000, 24_000_000_000, 500_000_000]), 50),
    w(I.newAccounts(8), 20),
    w(I.overdueAr, 15),
    w(I.visits, 15),
  ],
  "pos-sales-admin": [w(I.so24, 40), w(I.invoiceAcc, 40), w(I.overdueAr, 20)],
  "pos-ecom-mgr": [
    w(I.gmv([96_000_000_000, 96_000_000_000, 1]), 50),
    w(I.conversion, 25),
    w(I.returns, 25),
  ],
  "pos-ecom-spec": [
    w(I.gmv([14_000_000_000, 22_000_000_000, 500_000_000]), 50),
    w(I.conversion, 25),
    w(I.returns, 25),
  ],
  "pos-ecom-cs": [w(I.chatTime, 40), w(I.csat, 40), w(I.returns, 20)],
  "pos-live": [w(I.liveGmv, 50), w(I.liveSessions, 25), w(I.csat, 25)],
  "pos-mkt-mgr": [w(I.leads(1_200), 40), w(I.engagement, 30), w(I.designOnTime, 30)],
  "pos-content": [w(I.content, 40), w(I.engagement, 40), w(I.leads(300), 20)],
  "pos-graphic": [w(I.designOnTime, 60), w(I.engagement, 40)],
  "pos-md-mgr": [w(I.designs(480), 40), w(I.launchOnTime, 30), w(I.sellThru, 30)],
  "pos-designer": [w(I.designs(60), 40), w(I.launchOnTime, 30), w(I.sellThru, 30)],
  "pos-merch": [w(I.sellThru, 40), w(I.stockOut, 30), w(I.markdown, 30)],
  "pos-pur-spv": [w(I.ppv, 40), w(I.supplierOtd, 40), w(I.poCycle, 20)],
  "pos-buyer": [w(I.ppv, 40), w(I.supplierOtd, 30), w(I.poCycle, 30)],
  "pos-prod-mgr": [w(I.outputPlan, 40), w(I.rejectRate, 25), w(I.downtime, 15), w(I.lti, 20)],
  "pos-prod-spv": [w(I.outputPlan, 45), w(I.rejectRate, 30), w(I.attendance, 25)],
  "pos-line-lead": [w(I.lineOutput, 50), w(I.rejectRate, 30), w(I.attendance, 20)],
  "pos-operator": [w(I.opOutput(150), 60), w(I.opReject, 40)],
  "pos-plating": [w(I.opOutput(420), 60), w(I.opReject, 40)],
  "pos-sewing": [w(I.opOutput(180), 60), w(I.opReject, 40)],
  "pos-assembly": [w(I.opOutput(220), 60), w(I.opReject, 40)],
  "pos-ppic-spv": [w(I.ppicOnTime, 50), w(I.shortage, 25), w(I.scheduleAdh, 25)],
  "pos-ppic": [w(I.scheduleAdh, 50), w(I.shortage, 50)],
  "pos-qc-spv": [w(I.rejectRate, 40), w(I.aqlOnTime, 30), w(I.complaints, 30)],
  "pos-qc": [w(I.lotsInspected, 40), w(I.escaped, 30), w(I.aqlOnTime, 30)],
  "pos-mnt": [w(I.downtime, 50), w(I.pmDone, 50)],
  "pos-wh-mgr": [w(I.pickAcc, 30), w(I.stockAcc, 30), w(I.dispatch24, 25), w(I.discrepancy, 15)],
  "pos-wh-spv": [w(I.pickAcc, 30), w(I.stockAcc, 30), w(I.dispatch24, 25), w(I.discrepancy, 15)],
  "pos-wh-admin": [w(I.stockAcc, 50), w(I.grn24, 30), w(I.discrepancy, 20)],
  "pos-picker": [w(I.pickAcc, 50), w(I.linesPerHour, 50)],
  "pos-forklift": [w(I.putaway, 60), w(I.equipIncidents, 40)],
  "pos-log-spv": [w(I.otif, 50), w(I.costPerOrder, 30), w(I.pod, 20)],
  "pos-dispatch": [w(I.otif, 50), w(I.pod, 50)],
};

// ── Questionnaire templates ───────────────────────────────────────────────

const OPEN: QuestionnaireTemplate["openQuestions"] = [
  { id: "strengths", text: "What should this person keep doing? Name their biggest strengths." },
  { id: "improvements", text: "What should this person do differently to be more effective?" },
];

export const TEMPLATES: QuestionnaireTemplate[] = [
  {
    id: "tpl-360",
    name: "SBP core competencies (360)",
    description: "Six SBP values and behaviours, rated by self, manager, peers and direct reports.",
    openQuestions: OPEN,
    competencies: [
      {
        id: "integrity",
        name: "Integrity",
        description: "Honest, keeps commitments, follows policy.",
        questions: [
          {
            id: "integrity-1",
            text: "Acts honestly and keeps commitments, even when no one is watching.",
          },
          {
            id: "integrity-2",
            text: "Follows company policies and SOPs, including approvals, reporting and cash handling.",
          },
        ],
      },
      {
        id: "customer",
        name: "Customer focus",
        description: "Understands and serves internal and external customers.",
        questions: [
          {
            id: "customer-1",
            text: "Understands what internal and external customers need and delivers on it.",
          },
          {
            id: "customer-2",
            text: "Responds to customer issues quickly and follows them through to closure.",
          },
        ],
      },
      {
        id: "collaboration",
        name: "Collaboration",
        description: "Works across departments, sites and companies.",
        questions: [
          {
            id: "collaboration-1",
            text: "Works well across departments, sites and SBP companies to get things done.",
          },
          {
            id: "collaboration-2",
            text: "Shares information and helps colleagues without being asked.",
          },
        ],
      },
      {
        id: "ownership",
        name: "Ownership & results",
        description: "Delivers targets and owns outcomes.",
        questions: [
          {
            id: "ownership-1",
            text: "Delivers agreed targets on time and to the expected quality.",
          },
          {
            id: "ownership-2",
            text: "Takes responsibility for problems instead of passing them on.",
          },
        ],
      },
      {
        id: "improvement",
        name: "Continuous improvement",
        description: "Reduces waste, defects and cost; adapts to change.",
        questions: [
          {
            id: "improvement-1",
            text: "Looks for ways to reduce waste, defects or cost in daily work.",
          },
          { id: "improvement-2", text: "Adapts quickly to new processes, systems and priorities." },
        ],
      },
      {
        id: "leadership",
        name: "Leadership & initiative",
        description: "Takes initiative and develops others.",
        questions: [
          {
            id: "leadership-1",
            text: "Takes initiative and motivates others toward shared goals.",
          },
          { id: "leadership-2", text: "Develops others through coaching, feedback and example." },
        ],
      },
    ],
  },
  {
    id: "tpl-ops",
    name: "Operator performance",
    description:
      "Four shop-floor behaviours for production and warehouse operators, rated by the line leader.",
    openQuestions: OPEN,
    competencies: [
      {
        id: "output",
        name: "Output & quality",
        description: "Hits daily output with few rejects.",
        questions: [
          { id: "output-1", text: "Meets the daily output target for the assigned station." },
          { id: "output-2", text: "Checks own work and keeps rejects and rework low." },
        ],
      },
      {
        id: "safety",
        name: "Safety & 5S",
        description: "PPE, housekeeping, safe handling.",
        questions: [
          { id: "safety-1", text: "Wears PPE and follows K3 safety rules at all times." },
          { id: "safety-2", text: "Keeps the workstation clean and organised (5S)." },
        ],
      },
      {
        id: "discipline",
        name: "Discipline & attendance",
        description: "Punctual, present, follows instructions.",
        questions: [
          { id: "discipline-1", text: "Arrives on time and keeps unplanned absence low." },
          { id: "discipline-2", text: "Follows work instructions and shift handover procedures." },
        ],
      },
      {
        id: "teamwork",
        name: "Teamwork",
        description: "Supports the line and colleagues.",
        questions: [
          { id: "teamwork-1", text: "Helps colleagues and new operators on the line." },
          { id: "teamwork-2", text: "Raises problems early with the line leader." },
        ],
      },
    ],
  },
  {
    id: "tpl-prob",
    name: "Probation evaluation",
    description: "End-of-probation assessment by the manager, with a self review.",
    openQuestions: OPEN,
    competencies: [
      {
        id: "knowledge",
        name: "Job knowledge",
        description: "Understands the role, products and systems.",
        questions: [
          { id: "knowledge-1", text: "Understands the responsibilities of the role." },
          {
            id: "knowledge-2",
            text: "Knows our products, systems and procedures well enough to work independently.",
          },
        ],
      },
      {
        id: "quality",
        name: "Work quality",
        description: "Accurate, complete work.",
        questions: [
          {
            id: "quality-1",
            text: "Produces accurate, complete work that rarely needs correction.",
          },
          { id: "quality-2", text: "Completes tasks within the agreed time." },
        ],
      },
      {
        id: "discipline",
        name: "Discipline & attendance",
        description: "Punctual and follows rules.",
        questions: [
          { id: "discipline-1", text: "Arrives on time and follows attendance rules." },
          { id: "discipline-2", text: "Follows company regulations (peraturan perusahaan)." },
        ],
      },
      {
        id: "learning",
        name: "Learning agility",
        description: "Learns quickly, applies feedback.",
        questions: [
          { id: "learning-1", text: "Learns new tasks quickly." },
          { id: "learning-2", text: "Applies feedback and improves." },
        ],
      },
      {
        id: "teamwork",
        name: "Teamwork",
        description: "Fits in and supports the team.",
        questions: [
          { id: "teamwork-1", text: "Works well with the team and other departments." },
          { id: "teamwork-2", text: "Communicates clearly and asks for help when needed." },
        ],
      },
    ],
  },
];

// ── Comment library ───────────────────────────────────────────────────────

export const STRENGTHS: Record<string, string[]> = {
  integrity: [
    "Always transparent about problems, even when the news is bad. People trust what {first} reports.",
    "Keeps every commitment made in meetings and follows SOPs to the letter.",
  ],
  customer: [
    "Responds to customer and store issues the same day and follows them through to closure.",
    "Understands what our wholesale customers actually need and pushes back when a request doesn't serve them.",
  ],
  collaboration: [
    "Easy to work with across sites; the factory and warehouse teams both ask for {first} by name.",
    "Shares data and helps other teams without being asked.",
  ],
  ownership: [
    "Delivers on targets without reminders and owns the outcome when things go wrong.",
    "Very reliable on deadlines; month-end and launch dates are never at risk with {first}.",
  ],
  improvement: [
    "Always looking for a faster or cheaper way to work; the new checklist cut rework noticeably.",
    "Picked up the new ERP flows quickly and helped others adapt.",
  ],
  leadership: [
    "Takes initiative in meetings and motivates the team when targets get tough.",
    "Coaches juniors patiently and gives clear, practical feedback.",
  ],
  output: [
    "Consistently hits daily output with very few rejects.",
    "Fast and careful; the line leader trusts {first} with the difficult models.",
  ],
  safety: ["Keeps the workstation clean and always wears PPE; a good 5S example for the line."],
  discipline: [
    "Never late and rarely absent; dependable for overtime when the line needs it.",
    "Punctual and follows company rules from day one.",
  ],
  teamwork: [
    "Helps new colleagues learn quickly and covers for others when needed.",
    "Fits in well with the team and is happy to help.",
  ],
  knowledge: ["Learned our products and systems faster than expected."],
  quality: ["Work is accurate and rarely needs to be redone."],
  learning: ["Asks good questions and applies feedback right away."],
};

export const IMPROVEMENTS: Record<string, string[]> = {
  integrity: [
    "Should escalate issues earlier instead of trying to fix everything quietly.",
    "Needs to document decisions and approvals more consistently.",
  ],
  customer: [
    "Follow-up with customers sometimes slips once the first response is sent.",
    "Could spend more time understanding the end customer before proposing solutions.",
  ],
  collaboration: [
    "Could involve PPIC and the warehouse earlier before committing dates to customers.",
    "Sometimes works in a silo; sharing progress more often would help the team.",
  ],
  ownership: [
    "Deadlines slip when priorities change; agreeing trade-offs up front would help.",
    "Should own problems end to end rather than handing them off after the first step.",
  ],
  improvement: [
    "Tends to stick with the old way of working; more openness to new tools would help.",
    "Could bring more ideas for reducing defects and waste, not just execute the plan.",
  ],
  leadership: [
    "Should delegate more and give the team room to make decisions.",
    "Feedback to the team could be more frequent and more specific.",
  ],
  output: ["Reject rate rises late in the shift; needs to keep checking quality when tired."],
  safety: ["Needs reminders to return tools and keep the aisle clear."],
  discipline: [
    "Several late clock-ins this period; punctuality needs to improve.",
    "Needs to follow the attendance and leave procedures more carefully.",
  ],
  teamwork: [
    "Could communicate more with the line leader when material runs short.",
    "Could speak up more in team meetings.",
  ],
  knowledge: ["Still relies on others for less common cases; needs more product knowledge."],
  quality: ["Needs to double-check work before handing it over."],
  learning: [
    "Should take more initiative in learning the systems rather than waiting for instructions.",
  ],
};

export const SELF_STRENGTHS = [
  "I delivered my main targets and kept my commitments to the team.",
  "I worked well with other sites this period and solved problems quickly.",
  "I improved how our team tracks daily work, which reduced rework.",
  "I took on extra responsibility when the team was short-staffed.",
];

export const SELF_IMPROVEMENTS = [
  "I want to plan my week better so urgent work doesn't push out important work.",
  "I need to delegate more and develop the people around me.",
  "I want to strengthen my data analysis skills to make better decisions.",
  "I should ask for feedback earlier instead of waiting for the review.",
];

export const CHECKIN_NOTES: Record<"good" | "watch" | "bad", string[]> = {
  good: [
    "Ahead of plan this month. Keeping the same routine.",
    "Target met; new process is holding up well.",
    "Strong month, helped by the new customer onboarding.",
    "On plan. No blockers.",
  ],
  watch: [
    "Slightly behind; two orders slipped to next month.",
    "Material delay from supplier affected the second half of the month.",
    "Recovering after the Lebaran slowdown, expect to close the gap next month.",
    "Below pace; agreed a recovery plan with my manager.",
  ],
  bad: [
    "Off pace. Lost a key account and still rebuilding the pipeline.",
    "Machine breakdown on line 3 cut output for 9 days.",
    "Behind target; escalated staffing gap to HR.",
    "High rework this month while new operators are trained.",
  ],
};
