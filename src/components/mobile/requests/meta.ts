/** Icons for leave and benefit policies, cash advance categories and expense lines. */
import {
  Baby,
  BadgeDollarSign,
  BriefcaseBusiness,
  Car,
  Droplet,
  Flower2,
  Gem,
  Glasses,
  HandHeart,
  Heart,
  HeartPulse,
  Hotel,
  Moon,
  Package,
  Palmtree,
  Plane,
  Presentation,
  Smartphone,
  Smile,
  Stethoscope,
  Store,
  Thermometer,
  Truck,
  Utensils,
  WalletMinimal,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { IllustratedKey } from "@/components/mobile/illustrated-icons";

export const LEAVE_ICON: Record<string, LucideIcon> = {
  "lp-annual": Palmtree,
  "lp-sick": Thermometer,
  "lp-maternity": Baby,
  "lp-miscarriage": HandHeart,
  "lp-menstrual": Droplet,
  "lp-marriage": Heart,
  "lp-child-marriage": Gem,
  "lp-circumcision": Smile,
  "lp-paternity": Baby,
  "lp-bereavement": Flower2,
  "lp-hajj": Moon,
  "lp-unpaid": WalletMinimal,
};

export const BENEFIT_ICON: Record<string, LucideIcon> = {
  "rp-medical": Stethoscope,
  "rp-optical": Glasses,
  "rp-dental": Smile,
  "rp-transport": Car,
  "rp-phone": Smartphone,
  "rp-trip": Plane,
};

const BENEFIT_ART: Record<string, IllustratedKey> = {
  "rp-medical": "medical",
  "rp-optical": "optical",
  "rp-dental": "dental",
  "rp-transport": "transport",
  "rp-phone": "phone",
  "rp-trip": "trip",
};

export function benefitArt(policyId: string): IllustratedKey {
  return BENEFIT_ART[policyId] ?? "reimburse";
}

export const CA_CATEGORY_ICON: Record<string, LucideIcon> = {
  "Business trip": BriefcaseBusiness,
  "Trade show": Presentation,
  "Material sourcing": Package,
  "Customer visit": Store,
  Operational: Wrench,
};

export const EXPENSE_ICON: Record<string, LucideIcon> = {
  Transport: Truck,
  Accommodation: Hotel,
  Meals: Utensils,
  "Materials and supplies": Package,
  "Booth and exhibition": Presentation,
  Entertainment: HeartPulse,
  Other: BadgeDollarSign,
};

/** Illustrated tile per loan policy. */
export function loanArt(policyId: string): IllustratedKey {
  return policyId === "lp-emergency" ? "medical" : policyId === "lp-vehicle" ? "transport" : "loan";
}

export const LOAN_ICON: Record<string, LucideIcon> = {
  "lp-employee": WalletMinimal,
  "lp-emergency": HeartPulse,
  "lp-vehicle": Car,
};

/** i18n key suffix for the English store values (categories, line types). */
export function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/** "First hour" → "Jam pertama", "Hours 1–8" → "Jam 1–8". */
export function tierLabel(
  label: string,
  t: (k: string, v?: Record<string, string | number>) => string,
) {
  if (label === "First hour") return t("ot.tier.first");
  if (label === "Following hours") return t("ot.tier.following");
  const m = /^Hours? (.+)$/.exec(label);
  return m ? t("ot.tier.hours", { n: m[1]! }) : label;
}
