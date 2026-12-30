"use client";

// One card per planting: what it earned, what it cost, and the difference.

import { useState } from "react";
import { useBaalis, Baali } from "@/app/hooks/useBaalis";
import { useCrops } from "@/app/hooks/useCrops";
import { formatNPR, todayISO } from "@/app/utils/helpers";
import { adToBS } from "@/app/utils/nepaliDate";

interface Candidate { id: string; type: string; date: string; label: string; amount: number }

const field = "w-full px-3 py-2 rounded-xl border border-line bg-surface text-ink text-sm focus:outline-none focus:ring-2 focus:ring-[var(--ring)]";
const button = "px-3 py-1.5 rounded-lg border border-line text-ink-muted text-xs font-medium hover:bg-surface-2 transition-colors";
const primary = "px-4 py-2 rounded-xl bg-brand hover:bg-brand-dark disabled:opacity-50 text-white text-sm font-semibold transition-colors";

export default function BaaliPage() {
  const { baalis, isLoaded, reload } = useBaalis();
  const { crops } = useCrops();
  const [crop, setCrop] = useState("Tomato");
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState(todayISO());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState<{ baali: Baali; rows: Candidate[]; ticked: string[] } | null>(null);

  const nextName = `${crop} ${baalis.filter((b) => b.crop === crop).length + 1}`;

  async function send(url: string, method: string, body?: unknown): Promise<boolean> {
    setError("");
    setBusy(true);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Could not save. Please try again.");
        return false;
      }
      await reload();
      return true;
    } catch {
      setError("No connection. Please try again when you are online.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function start(e: React.FormEvent) {
    e.preventDefault();
    if (await send("/api/baali", "POST", { crop, name: name.trim() || nextName, startDate })) setName("");
  }

  async function openAdd(baali: Baali) {
    setError("");
    const res = await fetch(`/api/baali/${baali.id}/records`);
    if (!res.ok) return setError("Could not load earlier records.");
    const rows: Candidate[] = await res.json();
    setAdding({ baali, rows, ticked: rows.map((r) => r.id) });
  }

  async function saveAdd() {
    if (!adding) return;
    if (await send(`/api/baali/${adding.baali.id}/records`, "POST", { ids: adding.ticked })) setAdding(null);
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-ink">Baali</h1>
        <p className="text-sm text-ink-muted">Each planting from start to last harvest, however long it takes.</p>
      </div>

      <form onSubmit={start} className="bg-surface rounded-2xl border border-line p-4 shadow-soft grid gap-3 sm:grid-cols-4 items-end">
        <label className="text-xs font-medium text-ink-muted space-y-1">
          <span>Crop</span>
          <select value={crop} onChange={(e) => setCrop(e.target.value)} className={field}>
            {crops.filter((c) => c.value !== "All Crops").map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-ink-muted space-y-1">
          <span>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={nextName} maxLength={60} className={field} />
        </label>
        <label className="text-xs font-medium text-ink-muted space-y-1">
          <span>Planting date (BS: {startDate ? adToBS(startDate) : "-"})</span>
          <input type="date" required value={startDate} max={todayISO()} onChange={(e) => setStartDate(e.target.value)} className={field} />
        </label>
        <button type="submit" disabled={busy} className={primary}>Start Baali</button>
      </form>

      {error && <p className="text-negative text-sm">{error}</p>}
      {isLoaded && baalis.length === 0 && <p className="text-sm text-ink-muted">No baali yet. Start your first one above.</p>}

      <div className="grid gap-4 md:grid-cols-2">
        {baalis.map((b) => (
          <div key={b.id} className="bg-surface rounded-2xl border border-line p-4 shadow-soft space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-display font-semibold text-ink">{b.name}</p>
                <p className="text-xs text-ink-muted">
                  {b.crop} · {adToBS(b.startDate)} to {b.endDate ? adToBS(b.endDate) : "still growing"}
                </p>
              </div>
              <span className={`text-xs font-semibold px-2 py-1 rounded-lg ${b.endDate ? "bg-surface-2 text-ink-muted" : "bg-brand-soft text-brand"}`}>
                {b.endDate ? "Closed" : "Active"}
              </span>
            </div>
            <dl className="text-sm tabular-nums space-y-1">
              <div className="flex justify-between"><dt className="text-ink-muted">Income ({b.kg} kg)</dt><dd className="text-brand font-semibold">{formatNPR(b.income)}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-muted">Expense</dt><dd className="text-negative font-semibold">{formatNPR(b.expense)}</dd></div>
              {b.due > 0 && <div className="flex justify-between"><dt className="text-ink-muted">Still to receive</dt><dd className="text-accent font-semibold">{formatNPR(b.due)}</dd></div>}
              <div className="flex justify-between border-t border-line pt-1">
                <dt className="font-medium text-ink">{b.profit < 0 ? "Loss" : "Profit"}</dt>
                <dd className={`font-bold ${b.profit < 0 ? "text-negative" : "text-brand"}`}>{formatNPR(Math.abs(b.profit))}</dd>
              </div>
            </dl>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button} onClick={() => openAdd(b)}>Add earlier records</button>
              <button type="button" className={button} disabled={busy} onClick={() => send(`/api/baali/${b.id}`, "PATCH", { endDate: b.endDate ? "" : todayISO() })}>
                {b.endDate ? "Reopen" : "Close today"}
              </button>
              <button
                type="button"
                className={`${button} text-negative`}
                disabled={busy}
                onClick={() => {
                  if (window.confirm(`Delete ${b.name}? Its sales and expenses are kept as General.`)) send(`/api/baali/${b.id}`, "DELETE");
                }}
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>

      {adding && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-surface rounded-3xl shadow-lift w-full max-w-md max-h-[85vh] overflow-y-auto p-5 space-y-3">
            <h2 className="text-lg font-display font-bold text-ink">Add to {adding.baali.name}</h2>
            <p className="text-xs text-ink-muted">
              {adding.baali.crop} records since {adding.baali.startDate} that are not in any baali. Untick any that do not belong.
            </p>
            {adding.rows.length === 0 && <p className="text-sm text-ink-muted">No matching records.</p>}
            {adding.rows.map((r) => (
              <label key={r.id} className="flex items-center gap-2 text-sm text-ink border-b border-line pb-2">
                <input
                  type="checkbox"
                  checked={adding.ticked.includes(r.id)}
                  onChange={(e) => setAdding({ ...adding, ticked: e.target.checked ? [...adding.ticked, r.id] : adding.ticked.filter((x) => x !== r.id) })}
                />
                <span className="flex-1">{r.date} · {r.type} · {r.label}</span>
                <span className="tabular-nums">{formatNPR(r.amount)}</span>
              </label>
            ))}
            <div className="flex gap-2 justify-end">
              <button type="button" className={button} onClick={() => setAdding(null)}>Cancel</button>
              <button type="button" className={primary} disabled={busy || adding.ticked.length === 0} onClick={saveAdd}>
                Add {adding.ticked.length}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
