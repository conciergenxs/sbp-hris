/**
 * Generated employee documents: contracts, decrees (SK), transfer letters,
 * warning letters (SP), work certificates (paklaring), the printable
 * profile, and copies of identity documents. Served at `/docs/<kind>/<id>`.
 */
import { reprimandTypeByName } from "@/mocks/employees/reprimand-types";
import { addMockFileDescriber, type MockFile } from "@/mocks/files";
import { employeeById, type Employee } from "@/mocks/data/employees";
import { entityById, levelById } from "@/mocks/data/company";
import { fmtDate, fmtTenure, idr } from "@/lib/format";
import {
  dataChanges,
  reprimands,
  resignations,
  transfers,
  uploadedDocuments,
} from "@/mocks/employees/store";
import {
  branchName,
  departmentName,
  entityName,
  personName,
  placementDiff,
  positionName,
  scheduleName,
} from "@/mocks/employees/labels";
import { reasonByKey } from "@/lib/api/employees-severance";
import { people } from "@/mocks/data/employees";
import { day } from "@/mocks/dates";

function header(e: Employee) {
  return [
    `Name: ${e.fullName}`,
    `Employee ID: ${e.employeeId}`,
    `Position: ${positionName(e.positionId)}, ${departmentName(e.departmentId)}`,
    `Company and site: ${entityName(e.entityId)}, ${branchName(e.branchId)}`,
  ];
}

function signature(name = people.hcManager().fullName, title = "Human Capital Manager") {
  return { heading: "Signed", lines: [`Jakarta, ${fmtDate(day(0))}`, "", name, title] };
}

function describe(kind: string, id: string): MockFile | null {
  if (kind === "employee-profile") {
    const e = employeeById(id);
    if (!e) return null;
    return {
      kind: "pdf",
      title: `Employee profile: ${e.fullName}`,
      subtitle: `${e.employeeId}, printed ${fmtDate(day(0))}`,
      sections: [
        {
          heading: "Personal",
          lines: [
            `Name: ${e.fullName}`,
            `Gender: ${e.gender}`,
            `Place and date of birth: ${e.birthPlace}, ${fmtDate(e.birthDate)}`,
            `Religion: ${e.religion}`,
            `Marital status: ${e.maritalStatus}`,
            `Email: ${e.email}`,
            `Mobile phone: ${e.phone}`,
            `Address: ${e.address}, ${e.city}`,
          ],
        },
        {
          heading: "Identity",
          lines: [
            `NIK: ${e.nik}`,
            `NPWP: ${e.npwp}`,
            `PTKP status: ${e.ptkp}`,
            `BPJS Ketenagakerjaan: ${e.bpjsKetenagakerjaan}`,
            `BPJS Kesehatan: ${e.bpjsKesehatan}`,
          ],
        },
        {
          heading: "Employment",
          lines: [
            `Company: ${entityName(e.entityId)}`,
            `Site: ${branchName(e.branchId)}`,
            `Department: ${departmentName(e.departmentId)}`,
            `Job position: ${positionName(e.positionId)}`,
            `Job level: ${levelById(e.levelId)?.name ?? "-"} (${e.grade})`,
            `Employment status: ${e.status}`,
            `Join date: ${fmtDate(e.joinDate)} (${fmtTenure(e.joinDate)})`,
            `Manager: ${personName(e.managerId)}`,
            `Schedule: ${scheduleName(e.scheduleId)}`,
          ],
        },
        {
          heading: "Emergency contact",
          lines: [
            `${e.emergencyContact.name} (${e.emergencyContact.relation}), ${e.emergencyContact.phone}`,
          ],
        },
      ],
    };
  }
  if (kind === "employee-contract") {
    const e = employeeById(id);
    if (!e) return null;
    const pkwt = e.status === "Contract";
    const apprentice = e.status === "Apprentice";
    return {
      kind: "pdf",
      title: apprentice
        ? "Apprenticeship agreement (perjanjian pemagangan)"
        : pkwt
          ? "Fixed-term employment agreement (PKWT)"
          : "Permanent employment agreement (PKWTT)",
      subtitle: `No. ${e.employeeId}/HR-${entityById(e.entityId)?.code}/${new Date(e.joinDate).getFullYear()}`,
      sections: [
        {
          heading: "Parties",
          lines: [
            `First party: ${entityName(e.entityId)}, represented by ${people.hcManager().fullName}, Human Capital Manager.`,
            `Second party: ${e.fullName}, NIK ${e.nik}, residing at ${e.address}, ${e.city}.`,
          ],
        },
        {
          heading: "Position and placement",
          lines: [
            `Job position: ${positionName(e.positionId)}`,
            `Department: ${departmentName(e.departmentId)}`,
            `Work location: ${branchName(e.branchId)}`,
            `Working schedule: ${scheduleName(e.scheduleId)}`,
          ],
        },
        {
          heading: "Term",
          lines: apprentice
            ? [
                `The apprenticeship starts on ${fmtDate(e.joinDate)} and ends on ${fmtDate(e.contractEnd)}, under Permenaker 6/2020.`,
                "The apprentice receives a monthly allowance (uang saku) and is enrolled in BPJS JKK and JKM. On completion they receive a certificate; there is no PKWT compensation.",
              ]
            : pkwt
              ? [
                  `This agreement starts on ${fmtDate(e.joinDate)} and ends on ${fmtDate(e.contractEnd)}.`,
                  "On completion, the employee is entitled to PKWT compensation under Article 15 PP 35/2021.",
                ]
              : [
                  `Employment starts on ${fmtDate(e.joinDate)} for an indefinite period, with a probation period of 3 months.`,
                ],
        },
        {
          heading: "Remuneration",
          lines: [
            `Basic salary: ${idr(e.basicSalary)} per month, paid on the 25th.`,
            "BPJS Ketenagakerjaan and BPJS Kesehatan contributions follow prevailing regulations.",
            "Religious holiday allowance (THR) is paid according to Permenaker 6/2016.",
          ],
        },
        signature(),
      ],
    };
  }
  if (kind === "employment-certificate") {
    const e = employeeById(id);
    if (!e) return null;
    return {
      kind: "pdf",
      title: "Employment certificate (Surat Keterangan Kerja)",
      subtitle: `SKK/${e.employeeId}/${day(0).slice(0, 7).replace("-", "/")}`,
      sections: [
        {
          heading: "Certification",
          lines: [
            `${entityName(e.entityId)} certifies that the person below is an active employee:`,
            ...header(e),
          ],
        },
        {
          heading: "Employment",
          lines: [
            `Employed since ${fmtDate(e.joinDate)} as a ${e.status.toLowerCase()} employee (${fmtTenure(e.joinDate)}).`,
            "This certificate is issued at the employee's request for administrative purposes.",
          ],
        },
        signature(),
      ],
    };
  }
  if (kind === "appointment-letter") {
    const e = employeeById(id);
    if (!e) return null;
    return {
      kind: "pdf",
      title: "Decree of appointment as permanent employee (SK Pengangkatan)",
      subtitle: `SK/${e.employeeId}/HC`,
      sections: [
        { heading: "Employee", lines: header(e) },
        {
          heading: "Decision",
          lines: [
            `Effective ${fmtDate(e.joinDate)}, the employee named above is appointed as a permanent employee (PKWTT) of ${entityName(e.entityId)} with level ${levelById(e.levelId)?.name} (${e.grade}).`,
          ],
        },
        signature(),
      ],
    };
  }
  if (kind === "transfer-letter") {
    const t = transfers.find((x) => x.id === id);
    const e = t && employeeById(t.employeeId);
    if (!t || !e) return null;
    return {
      kind: "pdf",
      title: `Decree of employee ${t.type.toLowerCase()} (SK)`,
      subtitle: t.number,
      sections: [
        { heading: "Employee", lines: header(e) },
        {
          heading: "Changes",
          lines: placementDiff(t.from, t.to).map((d) => `${d.label}: ${d.from} → ${d.to}`),
        },
        {
          heading: "Effective date",
          lines: [fmtDate(t.effectiveDate), `Reason: ${t.reason || "-"}`],
        },
        signature(),
      ],
    };
  }
  if (kind === "reprimand-letter") {
    const r = reprimands.find((x) => x.id === id);
    const e = r && employeeById(r.employeeId);
    if (!r || !e) return null;
    return {
      kind: "pdf",
      title:
        r.type === "Verbal warning"
          ? "Record of verbal warning"
          : /^SP\d$/.test(r.type)
            ? `Warning letter (${r.type})`
            : r.type,
      subtitle: r.number,
      sections: [
        { heading: "Employee", lines: header(e) },
        { heading: "Violation", lines: [r.reason, r.notes] },
        {
          heading: "Validity",
          lines: [
            `Valid from ${fmtDate(r.effectiveDate)} to ${fmtDate(r.endDate)}.`,
            reprimandTypeByName(r.type)?.description ?? "",
            "Repeating the violation within this period leads to the next level of sanction.",
          ],
        },
        signature(personName(r.issuedById), "Human Capital"),
      ],
    };
  }
  if (kind === "paklaring" || kind === "resignation-letter") {
    const r = resignations.find((x) => x.id === id);
    const e = r && employeeById(r.employeeId);
    if (!r || !e) return null;
    if (kind === "resignation-letter") {
      return {
        kind: "pdf",
        title: "Resignation letter",
        subtitle: r.number,
        sections: [
          { heading: "From", lines: header(e) },
          {
            heading: "Statement",
            lines: [
              `I hereby resign from my position with my last working day on ${fmtDate(r.lastDay)}.`,
              r.note,
            ],
          },
          { heading: "Signed", lines: [fmtDate(r.submittedAt), "", e.fullName] },
        ],
      };
    }
    return {
      kind: "pdf",
      title: "Work certificate (Surat Keterangan Kerja / paklaring)",
      subtitle: `No. ${r.number.replace("RSG", "SKK")}`,
      sections: [
        {
          heading: "Certification",
          lines: [`${entityName(e.entityId)} certifies that:`, ...header(e)],
        },
        {
          heading: "Period of employment",
          lines: [
            `Worked from ${fmtDate(e.joinDate)} to ${fmtDate(r.lastDay)} (${fmtTenure(e.joinDate, r.lastDay)}).`,
            `Reason for leaving: ${reasonByKey(r.reasonKey).label}.`,
            "During employment the employee showed good conduct and dedication. We thank them for their contribution and wish them success.",
          ],
        },
        signature(),
      ],
    };
  }
  if (
    kind === "ktp" ||
    kind === "npwp" ||
    kind === "kk" ||
    kind === "diploma" ||
    kind === "bpjs-card"
  ) {
    const e = employeeById(id);
    if (!e) return null;
    const titles: Record<string, string> = {
      ktp: "KTP copy",
      npwp: "NPWP card copy",
      kk: "Family card (KK) copy",
      diploma: "Diploma copy",
      "bpjs-card": "BPJS Kesehatan card copy",
    };
    return {
      kind: "pdf",
      title: titles[kind]!,
      subtitle: e.fullName,
      sections: [
        {
          lines:
            kind === "ktp"
              ? [
                  `NIK: ${e.nik}`,
                  `Name: ${e.fullName.toUpperCase()}`,
                  `Place/date of birth: ${e.birthPlace.toUpperCase()}, ${fmtDate(e.birthDate)}`,
                  `Gender: ${e.gender}`,
                  `Address: ${e.address}`,
                  `Religion: ${e.religion}`,
                  `Marital status: ${e.maritalStatus}`,
                ]
              : kind === "npwp"
                ? [`NPWP: ${e.npwp}`, `Name: ${e.fullName.toUpperCase()}`, `NIK: ${e.nik}`]
                : kind === "bpjs-card"
                  ? [
                      `Card number: ${e.bpjsKesehatan}`,
                      `Name: ${e.fullName.toUpperCase()}`,
                      "Class 1, company-registered participant",
                    ]
                  : kind === "diploma"
                    ? [
                        `${e.education.level}, ${e.education.institution}`,
                        `Field: ${e.education.major}`,
                        `Awarded to ${e.fullName}`,
                      ]
                    : [
                        `Head of family: ${e.maritalStatus === "Married" && e.gender === "Female" ? "Spouse" : e.fullName}`,
                        `Members: ${1 + (e.maritalStatus === "Married" ? 1 : 0) + e.children}`,
                        `Address: ${e.address}`,
                      ],
        },
        { lines: ["Verified copy stored in SBP People."] },
      ],
    };
  }
  if (kind === "bank-book" || kind === "marriage-certificate") {
    const r = dataChanges.find((x) => x.employeeId === id);
    const e = employeeById(id);
    if (!e) return null;
    return {
      kind: "pdf",
      title: kind === "bank-book" ? "Bank book copy" : "Marriage certificate copy",
      subtitle: e.fullName,
      sections: [
        { lines: r ? r.changes.map((c) => `${c.label}: ${c.to}`) : [e.fullName] },
        { lines: ["Submitted through employee self-service."] },
      ],
    };
  }
  if (kind === "employee-upload") {
    const d = uploadedDocuments.find((x) => x.id === id);
    const e = d && employeeById(d.employeeId);
    if (!d || !e) return null;
    return {
      kind: "pdf",
      title: d.name,
      subtitle: `${e.fullName}, ${d.category}`,
      sections: [
        {
          lines: [
            `File: ${d.fileName}`,
            `Uploaded ${fmtDate(d.uploadedAt)} by ${personName(d.uploadedById)}`,
            `Size: ${d.size}`,
          ],
        },
      ],
    };
  }
  return null;
}

addMockFileDescriber((path) => {
  const m = /^\/docs\/([a-z-]+)\/([^/]+)$/.exec(path);
  if (!m) return null;
  return describe(m[1]!, m[2]!);
});
