"use client";

import { useBaalis } from "@/app/hooks/useBaalis";

export default function BaaliFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { baalis } = useBaalis();
  return (
    <select
      aria-label="Baali filter"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="flex-1 min-w-[140px] px-3 py-1.5 text-sm rounded-xl border border-line bg-surface text-ink-muted focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
    >
      <option value="All">All Baali</option>
      <option value="none">General (no baali)</option>
      {baalis.map((b) => (
        <option key={b.id} value={b.id}>{b.name}</option>
      ))}
    </select>
  );
}
