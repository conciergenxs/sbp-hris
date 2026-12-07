/**
 * Employee sign-in for the app (/app). Any active employee can sign in with
 * their work email, personal email on file, or Employee ID (e.g. BKA-0045),
 * plus any password of 6+ characters. The four people below are the ones
 * the presenter switches between ("Pilih akun" on the sign-in screen).
 */
import { employeeById, employees, people, type Employee } from "@/mocks/data/employees";

export interface FeaturedAccount {
  employeeId: string;
  /** Short role line for the account picker, by language. */
  role: { id: string; en: string };
}

export const FEATURED_ACCOUNTS: FeaturedAccount[] = [
  {
    employeeId: "emp-161", // Dewi Nugroho, Production Operator, Factory Cikupa (BKA-0045)
    role: { id: "Operator produksi, Factory Cikupa", en: "Production operator, Factory Cikupa" },
  },
  {
    employeeId: "emp-076", // Doni Pratama, Picker Packer, Distribution Center Kapuk (SBP-0076)
    role: { id: "Picker packer, Gudang Kapuk", en: "Picker packer, Kapuk warehouse" },
  },
  {
    employeeId: "emp-007", // Wulan Santoso, AR & Billing Staff, Head Office Asemka (SBP-0007)
    role: { id: "Staf AR dan penagihan, Kantor Asemka", en: "AR and billing staff, Asemka office" },
  },
  {
    employeeId: people.prodManagerCikupa().id, // Hendra Saputra, Production Manager (BKA-0002)
    role: { id: "Manajer produksi, Factory Cikupa", en: "Production manager, Factory Cikupa" },
  },
];

/** Finds an active employee by email or Employee ID (case-insensitive). */
export function findEmployeeLogin(idOrEmail: string): Employee | undefined {
  const q = idOrEmail.trim().toLowerCase();
  if (!q) return undefined;
  return employees.find(
    (e) => e.email.toLowerCase() === q || e.employeeId.toLowerCase() === q || e.id === q,
  );
}

export function featuredEmployees(): Employee[] {
  return FEATURED_ACCOUNTS.map((a) => employeeById(a.employeeId)!).filter(Boolean);
}
