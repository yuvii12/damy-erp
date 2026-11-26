"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "./api";

interface Meta { page: number; pageSize: number; total: number; totalPages: number }

export function usePaginatedList<T>(endpoint: string, extraParams: Record<string, string | undefined> = {}) {
  const [data, setData] = useState<T[]>([]);
  const [meta, setMeta] = useState<Meta>({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<string | undefined>(undefined);
  const [sortDir, setSortDir] = useState<"ASC" | "DESC">("DESC");
  const [reloadKey, setReloadKey] = useState(0);

  const extraKey = JSON.stringify(extraParams);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string | number> = { page, pageSize: 20 };
      if (search) params.search = search;
      if (sortBy) { params.sortBy = sortBy; params.sortDir = sortDir; }
      Object.entries(extraParams).forEach(([k, v]) => { if (v) params[k] = v; });
      const res = await api.get(endpoint, { params });
      setData(res.data.data);
      setMeta(res.data.meta || { page: 1, pageSize: 20, total: res.data.data.length, totalPages: 1 });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load data";
      setError(msg);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint, page, search, sortBy, sortDir, extraKey, reloadKey]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const refresh = useCallback(() => setReloadKey((k) => k + 1), []);

  return { data, meta, loading, error, page, setPage, search, setSearch, sortBy, sortDir, setSort: (col: string) => {
    if (sortBy === col) setSortDir((d) => (d === "ASC" ? "DESC" : "ASC"));
    else { setSortBy(col); setSortDir("DESC"); }
  }, refresh };
}
