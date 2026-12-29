// ─────────────────────────────────────────────
//  KhetiBahi – useIncome Hook
//
//  Same pattern as useExpenses: loads from the
//  API (→ MongoDB) on mount, sends every
//  add/edit/delete straight to the server, and
//  exposes filtering + computed total.
// ─────────────────────────────────────────────

"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { Income, IncomeFormData, CropType, PaymentStatus } from "@/app/types";
import { grandIncomeTotal, totalAmountDue, getPaymentStatus, buildPaymentStatusSummary } from "@/app/utils/helpers";
import { useInformation } from "../components/Information";
import { useOfflineQueue } from "./useOfflineQueue";
import { QueuedMutation, updateQueuedCreateBody, removeQueuedCreate } from "@/lib/offlineQueue";
import { useYear } from "@/app/context/YearContext";
import { inYear } from "@/app/utils/year";


export interface IncomeFilters {
  crop: CropType | "All";
  month: string;   // "YYYY-MM" or "" for all
  search: string;  // matches buyer name or note
  status: PaymentStatus | "All"; // Paid / Partial / Due / All
}

const DEFAULT_FILTERS: IncomeFilters = {
  crop: "All",
  month: "",
  search: "",
  status: "All",
};

export function useIncome() {
  const [allIncome, setIncome] = useState<Income[]>([]);
  const [filters, setFilters] = useState<IncomeFilters>(DEFAULT_FILTERS);
  const [isLoaded, setIsLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { show } = useInformation();

  // Everything this hook returns is limited to the selected year
  const { year } = useYear();
  const income = useMemo(() => inYear(allIncome, year), [allIncome, year]);

  // ── Load from the database once on mount ──
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/income");
        if (!res.ok) throw new Error("Could not load income.");
        const data: Income[] = await res.json();
        if (!cancelled) setIncome(data);
      } catch (err) {
        console.error(err);
        if (!cancelled) setError("Could not load income. Please refresh.");
      } finally {
        if (!cancelled) setIsLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // ── Offline queue ───────────────────────────
  // Reconciles each queued mutation once it actually reaches the server:
  //   POST  → swap the temporary offline record for the real MongoDB one
  //   PUT   → swap in whatever the server sends back (source of truth)
  //   DELETE → nothing further to do, it's already gone from local state
  // A mutation the server rejects (4xx) is dropped rather than retried
  // forever, since retrying bad data won't ever succeed — the farmer is
  // told so they can redo it with corrected info.
  const handleApplied = useCallback(
    async (mutation: QueuedMutation, res: Response | null, err: unknown) => {
      if (err || !res) return; // network still down; stays queued, retried next reconnect
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        show("error", `Could not sync "${mutation.label}": ${body.error ?? "server rejected it"}`);
        if (mutation.method === "POST" && mutation.tempId) {
          setIncome((prev) => prev.filter((i) => i.id !== mutation.tempId));
        }
        return;
      }
      if (mutation.method === "POST" && mutation.tempId) {
        const saved: Income = await res.json();
        setIncome((prev) => prev.map((i) => (i.id === mutation.tempId ? saved : i)));
      } else if (mutation.method === "PUT" && mutation.targetId) {
        const updated: Income = await res.json();
        setIncome((prev) => prev.map((i) => (i.id === mutation.targetId ? updated : i)));
      }
      show("success", `Synced: ${mutation.label}`);
    },
    [show]
  );

  const { isOnline, pendingCount, enqueue } = useOfflineQueue("income", handleApplied);

  // ── CRUD actions ───────────────────────────

  const addIncome = useCallback(async (data: IncomeFormData): Promise<void> => {
    if (!isOnline) {
      const tempId = `offline-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      const optimistic: Income = { ...data, id: tempId, createdAt: new Date().toISOString() };
      setIncome((prev) => [optimistic, ...prev]);
      enqueue({
        method: "POST",
        url: "/api/income",
        body: data,
        label: `Add income: ${data.crop} — ${data.buyer}`,
        tempId,
      });
      show("info", "No connection — saved on this device, will sync once you're back online");
      return;
    }
    try {
      const res = await fetch("/api/income", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        show("error", body.error ?? "Could not save income");
        throw new Error(body.error ?? "Could not save income.");
      }
      const saved: Income = await res.json();
      setIncome((prev) => [saved, ...prev]);
      setError(null);
      show("success", "Income added");
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Could not save income.");
    }
  }, [isOnline, enqueue, show]);

  const updateIncome = useCallback(async (id: string, data: IncomeFormData): Promise<void> => {
    if (!isOnline) {
      // If this record itself hasn't synced yet (still a temp offline id),
      // there's no server-side record to PUT against — just patch the
      // still-queued POST in place instead of enqueueing a second mutation.
      if (id.startsWith("offline-")) {
        updateQueuedCreateBody(id, data);
        setIncome((prev) => prev.map((i) => (i.id === id ? { ...data, id, createdAt: i.createdAt } : i)));
        return;
      }
      setIncome((prev) => prev.map((i) => (i.id === id ? { ...data, id, createdAt: i.createdAt } : i)));
      enqueue({
        method: "PUT",
        url: `/api/income/${id}`,
        body: data,
        label: `Update income: ${data.crop} — ${data.buyer}`,
        targetId: id,
      });
      show("info", "No connection — saved on this device, will sync once you're back online");
      return;
    }
    try {
      const res = await fetch(`/api/income/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        show("error", body.error ?? "Could not update income");
        throw new Error(body.error ?? "Could not update income.");
      }
      const updated: Income = await res.json();
      setIncome((prev) => prev.map((i) => (i.id === id ? updated : i)));
      setError(null);
      show("success", "Income updated");
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Could not update income.");
    }
  }, [isOnline, enqueue, show]);

  const deleteIncome = useCallback(async (id: string): Promise<void> => {
    if (!isOnline) {
      if (id.startsWith("offline-")) {
        // Never left the device — just drop the queued create, nothing to sync.
        removeQueuedCreate(id);
        setIncome((prev) => prev.filter((i) => i.id !== id));
        show("info", "Removed (was never synced)");
        return;
      }
      setIncome((prev) => prev.filter((i) => i.id !== id));
      enqueue({
        method: "DELETE",
        url: `/api/income/${id}`,
        label: "Delete income record",
        targetId: id,
      });
      show("info", "No connection — will delete once you're back online");
      return;
    }
    try {
      const res = await fetch(`/api/income/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        show("error", body.error ?? "Could not delete income");
        throw new Error(body.error ?? "Could not delete income.");
      }
      setIncome((prev) => prev.filter((i) => i.id !== id));
      setError(null);
      show("success", "Income deleted");
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Could not delete income.");
    }
  }, [isOnline, enqueue, show]);

  /**
   * Quick "Record Payment" action — adds `extraPaid` on top of whatever
   * has already been received, capped at the sale's total, without
   * requiring the farmer to reopen the full edit form. Used by the
   * "Add Payment" button on Partial/Due rows.
   *
   * No show() call here on purpose — this just delegates to updateIncome,
   * which already toasts on success/failure. Toasting here too would
   * fire two messages for one click.
   */
  const recordPayment = useCallback(
    async (id: string, extraPaid: number): Promise<void> => {
      const target = allIncome.find((i) => i.id === id);
      if (!target) return;
      const total = target.quantityKg * target.ratePerKg;
      const newAmountPaid = Math.min(total, target.amountPaid + extraPaid);
      await updateIncome(id, {
        date: target.date,
        crop: target.crop,
        buyer: target.buyer,
        quantityKg: target.quantityKg,
        ratePerKg: target.ratePerKg,
        amountPaid: newAmountPaid,
        note: target.note,
      });
    },
    [allIncome, updateIncome]
  );

  // ── Filtering ─────────────────────────────

  const filteredIncome = useMemo<Income[]>(() => {
    return income.filter((i) => {
      if (filters.crop !== "All" && i.crop !== filters.crop) return false;
      if (filters.month && !i.date.startsWith(filters.month)) return false;
      if (filters.status !== "All" && getPaymentStatus(i) !== filters.status) return false;
      if (
        filters.search &&
        !i.buyer.toLowerCase().includes(filters.search.toLowerCase()) &&
        !i.note.toLowerCase().includes(filters.search.toLowerCase()) &&
        !i.crop.toLowerCase().includes(filters.search.toLowerCase())
      )
        return false;
      return true;
    });
  }, [income, filters]);

  // ── Derived totals (always from full list) ─
  const totalIncome = useMemo(() => grandIncomeTotal(income), [income]);
  const totalDue    = useMemo(() => totalAmountDue(income), [income]);
  const statusSummary = useMemo(() => buildPaymentStatusSummary(income), [income]);

  function setFilter<K extends keyof IncomeFilters>(key: K, value: IncomeFilters[K]) {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  function resetFilters() {
    setFilters(DEFAULT_FILTERS);
  }

  return {
    income,
    filteredIncome,
    totalIncome,
    totalDue,
    statusSummary,
    isLoaded,
    error,
    isOnline,
    pendingCount,

    addIncome,
    updateIncome,
    deleteIncome,
    recordPayment,

    filters,
    setFilter,
    resetFilters,
  };
}