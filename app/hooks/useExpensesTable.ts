// ─────────────────────────────────────────────
//  KhetiBahi – useExpensesTable Hook
//
//  Powers ONLY the Expenses page's table + pagination controls.
//  This is deliberately a SEPARATE hook from useExpenses() (used by
//  the dashboard, Crops pages, and Analytics), because those pages
//  need the complete expense list to compute cross-page totals —
//  pagination there would silently break their math. This hook is
//  scoped to exactly the one page that asked for pagination.
//
//  What it does:
//    • asks /api/expenses/list for ONE page at a time (10 rows,
//      already filtered + sorted by the server)
//    • asks /api/expenses/summary for category totals / grand total
//      (a MongoDB aggregation, so correct regardless of which page
//      you're viewing — not derived from the 10 rows in memory)
//    • sends every add/edit/delete straight to the server, then
//      refreshes both the current page and the summary
//
//  Offline queue: reconciliation here just refetches the current page
//  + summary once a queued mutation actually reaches the server,
//  rather than trying to splice a temp record into an arbitrary page —
//  same "just refetch, trust the server" approach useBudgets.ts uses.
// ─────────────────────────────────────────────

"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Expense, ExpenseFormData, CategorySummary } from "@/app/types";
import { buildCategorySummariesFromTotals } from "@/app/utils/helpers";
import { useInformation } from "../components/Information";
import type { ExpenseFilters } from "./useExpenses"; // same shape FilterBar already expects
import { useOfflineQueue } from "./useOfflineQueue";
import { QueuedMutation, updateQueuedCreateBody, removeQueuedCreate } from "@/lib/offlineQueue";
import { useYear } from "@/app/context/YearContext";

const PAGE_SIZE = 10;

const DEFAULT_FILTERS: ExpenseFilters = {
  category: "All",
  crop: "All",
  month: "",
  search: "",
};

function buildQuery(filters: ExpenseFilters, year: string, page: number, limit: number | "all") {
  const params = new URLSearchParams();
  params.set("page", String(page));
  params.set("limit", String(limit));
  params.set("year", year);
  if (filters.category !== "All") params.set("category", filters.category);
  if (filters.crop !== "All") params.set("crop", filters.crop);
  if (filters.month) params.set("month", filters.month);
  if (filters.search) params.set("search", filters.search);
  return params.toString();
}

export function useExpensesTable() {
  const [expenses, setExpenses] = useState<Expense[]>([]); // current PAGE only (max 10)
  const [filters, setFilters] = useState<ExpenseFilters>(DEFAULT_FILTERS);
  const [isLoaded, setIsLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { show } = useInformation();

  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [filteredTotal, setFilteredTotal] = useState(0);

  const [categorySummaries, setCategorySummaries] = useState<CategorySummary[]>([]);
  const [totalSpend, setTotalSpend] = useState(0);

  // Debounce the search box so typing doesn't fire a request per keystroke.
  const [debouncedSearch, setDebouncedSearch] = useState(filters.search);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(filters.search), 350);
    return () => clearTimeout(t);
  }, [filters.search]);

  const { year } = useYear();
  // A month left over from another year is ignored
  const month = filters.month.startsWith(year) ? filters.month : "";
  const effectiveFilters: ExpenseFilters = { ...filters, month, search: debouncedSearch };

  // Any filter change resets to page 1 — otherwise you could be stuck on
  // "page 4" of a filtered set that now only has 1 page. This runs during
  // render (React's documented "adjust state while rendering" pattern)
  // instead of in a useEffect, so it doesn't trigger an extra render pass.
  const filterKey = JSON.stringify([year, effectiveFilters]);
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    if (page !== 1) setPage(1);
  }

  const fetchIdRef = useRef(0);
  useEffect(() => {
    const thisFetchId = ++fetchIdRef.current;
    (async () => {
      try {
        const res = await fetch(`/api/expenses/list?${buildQuery(effectiveFilters, year, page, PAGE_SIZE)}`);
        if (!res.ok) throw new Error("Could not load expenses.");
        const body = await res.json();
        if (fetchIdRef.current !== thisFetchId) return; // a newer request already won
        setExpenses(body.data);
        setTotal(body.total);
        setTotalPages(body.totalPages);
        setFilteredTotal(body.filteredTotal);
        setError(null);
      } catch (err) {
        console.error(err);
        if (fetchIdRef.current === thisFetchId) setError("Could not load expenses. Please refresh.");
      } finally {
        if (fetchIdRef.current === thisFetchId) setIsLoaded(true);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, effectiveFilters.category, effectiveFilters.crop, effectiveFilters.month, year, effectiveFilters.search]);

  // Stops a slow reply for another year overwriting a newer one
  const summaryIdRef = useRef(0);
  const fetchSummary = useCallback(async () => {
    const thisSummaryId = ++summaryIdRef.current;
    try {
      const res = await fetch(`/api/expenses/summary?year=${year}`);
      if (!res.ok) throw new Error("Could not load summary.");
      const body = await res.json();
      if (summaryIdRef.current !== thisSummaryId) return;
      setCategorySummaries(buildCategorySummariesFromTotals(body.categoryTotals));
      setTotalSpend(body.totalSpend);
    } catch (err) {
      console.error(err);
    }
  }, [year]);

  // Fetch the summary on mount and whenever the year changes
  useEffect(() => {
    (async () => {
      await fetchSummary();
    })();
  }, [fetchSummary]);

  const refetchPage = useCallback(async () => {
    const res = await fetch(`/api/expenses/list?${buildQuery(effectiveFilters, year, page, PAGE_SIZE)}`);
    if (!res.ok) return;
    const body = await res.json();
    setExpenses(body.data);
    setTotal(body.total);
    setTotalPages(body.totalPages);
    setFilteredTotal(body.filteredTotal);
    if (body.data.length === 0 && page > 1) setPage((p) => p - 1); // delete emptied the last page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, effectiveFilters.category, effectiveFilters.crop, effectiveFilters.month, year, effectiveFilters.search]);

  // ── Offline queue ───────────────────────────
  const handleApplied = useCallback(
    async (mutation: QueuedMutation, res: Response | null, err: unknown) => {
      if (err || !res) return; // network still down; stays queued, retried next reconnect
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        show("error", `Could not sync "${mutation.label}": ${body.error ?? "server rejected it"}`);
        await Promise.all([refetchPage(), fetchSummary()]);
        return;
      }
      show("success", `Synced: ${mutation.label}`);
      await Promise.all([refetchPage(), fetchSummary()]);
    },
    [show, refetchPage, fetchSummary]
  );

  const { isOnline, pendingCount, enqueue } = useOfflineQueue("expenses", handleApplied);

  const addExpense = useCallback(async (data: ExpenseFormData): Promise<void> => {
    if (!isOnline) {
      const tempId = `offline-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      const optimistic: Expense = { ...data, id: tempId, createdAt: new Date().toISOString() };
      if (page === 1 && data.date.startsWith(year)) {
        setExpenses((prev) => [optimistic, ...prev].slice(0, PAGE_SIZE));
        setTotal((t) => t + 1);
        setFilteredTotal((t) => t + data.amount);
      }
      enqueue({
        method: "POST",
        url: "/api/expenses",
        body: data,
        label: `Add expense: ${data.category} (${data.crop})`,
        tempId,
      });
      show("info", "No connection — saved on this device, will sync once you're back online");
      return;
    }
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        show("error", body.error ?? "Could not add expense");
        throw new Error(body.error ?? "Could not save expense.");
      }
      setError(null);
      show("success", "Expense added");
      setPage(1); // new row sorts newest-first, so it'll land on page 1
      await Promise.all([refetchPage(), fetchSummary()]);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Could not save expense.");
    }
  }, [isOnline, enqueue, page, year, show, refetchPage, fetchSummary]);

  const updateExpense = useCallback(async (id: string, data: ExpenseFormData): Promise<void> => {
    if (!isOnline) {
      if (id.startsWith("offline-")) {
        updateQueuedCreateBody(id, data);
        setExpenses((prev) => prev.map((e) => (e.id === id ? { ...data, id, createdAt: e.createdAt } : e)));
        return;
      }
      setExpenses((prev) => prev.map((e) => (e.id === id ? { ...data, id, createdAt: e.createdAt } : e)));
      enqueue({
        method: "PUT",
        url: `/api/expenses/${id}`,
        body: data,
        label: `Update expense: ${data.category} (${data.crop})`,
        targetId: id,
      });
      show("info", "No connection — saved on this device, will sync once you're back online");
      return;
    }
    try {
      const res = await fetch(`/api/expenses/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        show("error", body.error ?? "Could not update expense");
        throw new Error(body.error ?? "Could not update expense.");
      }
      setError(null);
      show("success", "Expense updated");
      await Promise.all([refetchPage(), fetchSummary()]);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Could not update expense.");
    }
  }, [isOnline, enqueue, show, refetchPage, fetchSummary]);

  const deleteExpense = useCallback(async (id: string): Promise<void> => {
    if (!isOnline) {
      if (id.startsWith("offline-")) {
        removeQueuedCreate(id);
        setExpenses((prev) => prev.filter((e) => e.id !== id));
        show("info", "Removed (was never synced)");
        return;
      }
      setExpenses((prev) => prev.filter((e) => e.id !== id));
      enqueue({
        method: "DELETE",
        url: `/api/expenses/${id}`,
        label: "Delete expense record",
        targetId: id,
      });
      show("info", "No connection — will delete once you're back online");
      return;
    }
    try {
      const res = await fetch(`/api/expenses/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        show("error", body.error ?? "Could not delete expense");
        throw new Error(body.error ?? "Could not delete expense.");
      }
      setError(null);
      show("success", "Expense deleted");
      await Promise.all([refetchPage(), fetchSummary()]);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Could not delete expense.");
    }
  }, [isOnline, enqueue, show, refetchPage, fetchSummary]);

  /** Every matching row in one request — used only for CSV export, never for the table */
  const fetchAllForExport = useCallback(async (): Promise<Expense[]> => {
    const res = await fetch(`/api/expenses/list?${buildQuery(effectiveFilters, year, 1, "all")}`);
    if (!res.ok) return [];
    const body = await res.json();
    return body.data;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveFilters.category, effectiveFilters.crop, effectiveFilters.month, year, effectiveFilters.search]);

  function setFilter<K extends keyof ExpenseFilters>(key: K, value: ExpenseFilters[K]) {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  function resetFilters() {
    setFilters(DEFAULT_FILTERS);
  }

  return {
    expenses, // current PAGE only (max 10 rows)
    categorySummaries,
    totalSpend,
    isLoaded,
    error,
    isOnline,
    pendingCount,

    page,
    setPage,
    totalPages,
    total,
    filteredTotal,
    pageSize: PAGE_SIZE,

    addExpense,
    updateExpense,
    deleteExpense,
    fetchAllForExport,

    filters: { ...filters, month },
    setFilter,
    resetFilters,
  };
}