"use client";

import { useCallback, useEffect, useState } from "react";

export interface Baali {
  id: string;
  crop: string;
  name: string;
  startDate: string;
  endDate: string;
  income: number;
  expense: number;
  profit: number;
  due: number;
  kg: number;
}

// Kept on the phone so the forms still offer baalis without a connection
const CACHE = "khetibahi_baalis";

export function useBaalis() {
  const [baalis, setBaalis] = useState<Baali[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/baali");
      if (res.ok) {
        const list: Baali[] = await res.json();
        setBaalis(list);
        try { localStorage.setItem(CACHE, JSON.stringify(list)); } catch {}
      }
    } catch (err) {
      console.error(err);
      try { setBaalis(JSON.parse(localStorage.getItem(CACHE) ?? "[]")); } catch {}
    } finally {
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await reload();
    })();
  }, [reload]);

  return { baalis, isLoaded, reload };
}
