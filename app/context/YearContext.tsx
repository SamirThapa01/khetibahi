"use client";

// ─────────────────────────────────────────────
//  KhetiBahi – selected calendar year (AD)
//
//  One year applies to the whole app, so money from
//  different years is never added or subtracted together.
//  It starts on the current year and is remembered for
//  this browser tab only.
// ─────────────────────────────────────────────

import { useSyncExternalStore } from "react";

const KEY = "khetibahi_year";
const listeners = new Set<() => void>();
let chosen: string | null = null;

const currentYear = () => String(new Date().getFullYear());

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function read(): string {
  if (chosen) return chosen;
  try {
    return sessionStorage.getItem(KEY) ?? currentYear();
  } catch {
    return currentYear();
  }
}

function setYear(year: string) {
  chosen = year;
  try { sessionStorage.setItem(KEY, year); } catch { /* private mode */ }
  listeners.forEach((l) => l());
}

export function useYear() {
  const year = useSyncExternalStore(subscribe, read, currentYear);
  const now = Number(currentYear());
  const years = Array.from({ length: 6 }, (_, i) => String(now - i));
  return { year, setYear, years, isCurrentYear: year === String(now) };
}
