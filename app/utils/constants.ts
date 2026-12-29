// ─────────────────────────────────────────────
//  KhetiBahi – Constants
//  One place to manage labels, colours, and
//  options so they're easy to update later.
// ─────────────────────────────────────────────

import { ExpenseCategory, CropType, LoanSource } from "@/app/types";
import { currentBSYear } from "@/app/utils/nepaliDate";

/** Category metadata: label, tailwind colour classes */
export const CATEGORIES: {
  value: ExpenseCategory;
  label: string;
  bg: string;
  text: string;
  chart: string;        // hex for recharts
}[] = [
  { value: "Pesticide",     label: "Pesticide", bg: "bg-red-100",    text: "text-red-700",    chart: "#ef4444" },
  { value: "Fertilizer",    label: "Fertilizer", bg: "bg-green-100",  text: "text-green-700",  chart: "#22c55e" },
  { value: "Seeds",         label: "Seeds", bg: "bg-lime-100",   text: "text-lime-700",   chart: "#84cc16" },
  { value: "Labor",         label: "Labor", bg: "bg-amber-100",  text: "text-amber-700",  chart: "#f59e0b" },
  { value: "Transport",     label: "Transport", bg: "bg-blue-100",   text: "text-blue-700",   chart: "#3b82f6" },
  { value: "Irrigation",    label: "Irrigation", bg: "bg-cyan-100",   text: "text-cyan-700",   chart: "#06b6d4" },
  { value: "Equipment",     label: "Equipment", bg: "bg-purple-100", text: "text-purple-700", chart: "#a855f7" },
  { value: "Miscellaneous", label: "Miscellaneous", bg: "bg-gray-100",   text: "text-gray-700",   chart: "#6b7280" },
];

// Nepali farming seasons are thought of in Bikram Sambat (BS) years, not
// the AD year new Date().getFullYear() would give — e.g. mid-2026 AD is
// already BS 2083 for most of the year, not 2026.
export const SEASONS = [
  "Garmi Mahina " + currentBSYear(),
  "Jado Mahina " + currentBSYear(),
];

/** Government anudan (subsidy) programs a Nepali farmer might receive support from. */
export const SUBSIDY_PROGRAMS = ["Fertilizer", "Seed", "Irrigation", "Equipment", "Other"] as const;
export const CROPS: { value: CropType | "All Crops"; label: string }[] = [
  { value: "All Crops",  label: "All Crops" },
  { value: "Tomato",     label: "Tomato" },
  { value: "Potato",     label: "Potato" },
  { value: "Cauliflower",label: "Cauliflower" },
  { value: "Onion",      label: "Onion" },
  { value: "Cabbage",    label: "Cabbage" },
  { value: "Spinach",    label: "Spinach" },
  { value: "Coriander",   label: "Coriander" },
  { value: "French Bean", label: "French Bean" },
  { value: "Khursani",    label: "Khursani" },
  { value: "Kakro",       label: "Kakro" },
  { value: "Farshi",      label: "Farshi" },
  { value: "Other",      label: "Other" },
];

/** Where udhaar (credit) typically comes from for a Nepali smallholder farmer */
export const LOAN_SOURCES: { value: LoanSource; label: string }[] = [
  { value: "Agrovet",           label: "Agrovet / Krishi Pasal" },
  { value: "Cooperative",       label: "Cooperative" },
  { value: "Bank",               label: "Bank" },
  { value: "Relative/Neighbor",  label: "Relative / Neighbor" },
  { value: "Other",               label: "Other" },
];
