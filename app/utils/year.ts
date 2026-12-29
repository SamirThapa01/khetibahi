import { format } from "date-fns";

/** Records from one calendar year. Dates are stored as "YYYY-MM-DD". */
export function inYear<T extends { date: string }>(rows: T[], year: string): T[] {
  return rows.filter((r) => r.date.startsWith(`${year}-`));
}

/** Months of one year as "YYYY-MM" options, newest first, none in the future. */
export function monthOptions(year: string) {
  const now = new Date();
  const last = Number(year) === now.getFullYear() ? now.getMonth() : 11;
  return Array.from({ length: last + 1 }, (_, i) => {
    const d = new Date(Number(year), last - i, 1);
    return { value: format(d, "yyyy-MM"), label: format(d, "MMMM yyyy") };
  });
}
