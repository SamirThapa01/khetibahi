"use client";

// "Which planting is this for?" on the sale and expense forms.
// For a new record it picks the baali itself when only one fits.

import { useEffect, useRef } from "react";
import { useBaalis } from "@/app/hooks/useBaalis";

interface Props {
  crop: string;
  date: string;
  value?: string;
  autoPick: boolean;
  onChange: (baaliId: string) => void;
}

export default function BaaliSelect({ crop, date, value, autoPick, onChange }: Props) {
  const { baalis, isLoaded } = useBaalis();
  const touched = useRef(false);
  const options = baalis.filter((b) => b.crop === crop);
  const fits = options.filter((b) => !b.endDate && b.startDate <= date);
  const suggestion = fits.length === 1 ? fits[0].id : "";

  // A new crop is a new question, so automatic picking starts again
  useEffect(() => { touched.current = false; }, [crop]);

  useEffect(() => {
    if (autoPick && isLoaded && !touched.current && value !== suggestion) onChange(suggestion);
  }, [autoPick, isLoaded, value, suggestion, onChange]);

  if (crop === "All Crops") return null;

  return (
    <div>
      <label className="block text-sm font-medium text-ink-muted mb-1">Baali (planting)</label>
      <select
        aria-label="Baali"
        value={value ?? ""}
        onChange={(e) => { touched.current = true; onChange(e.target.value); }}
        className="w-full px-3 py-2 rounded-xl border border-line bg-surface text-ink text-sm focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
      >
        <option value="">General (no baali)</option>
        {options.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}{b.endDate ? " (closed)" : ""}
          </option>
        ))}
      </select>
      {isLoaded && options.length === 0 && (
        <p className="text-xs text-ink-faint mt-1">No {crop} baali yet. You can start one on the Baali page.</p>
      )}
    </div>
  );
}
