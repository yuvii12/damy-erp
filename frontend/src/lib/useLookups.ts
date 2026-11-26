"use client";
import { useEffect, useState } from "react";
import { api } from "./api";

export function useLookups() {
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [brands, setBrands] = useState<{ id: string; name: string }[]>([]);
  const [units, setUnits] = useState<{ id: string; name: string; short_code: string }[]>([]);
  const [taxRates, setTaxRates] = useState<{ id: string; name: string; rate_percent: string }[]>([]);
  const [warehouses, setWarehouses] = useState<{ id: string; name: string; code: string }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [c, b, u, t, w] = await Promise.all([
        api.get("/categories"), api.get("/brands"), api.get("/units"), api.get("/tax-rates"), api.get("/warehouses"),
      ]);
      setCategories(c.data.data); setBrands(b.data.data); setUnits(u.data.data); setTaxRates(t.data.data); setWarehouses(w.data.data);
      setLoading(false);
    })();
  }, []);

  return { categories, brands, units, taxRates, warehouses, loading };
}

export interface ProductOption { id: string; name: string; sku: string; selling_price: string; cost_price: string; tax_rate_id: string | null; total_stock?: string; unit_code?: string; }

export function useProductSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ProductOption[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const t = setTimeout(async () => {
      const res = await api.get("/products", { params: { search: query, pageSize: 15 } });
      if (active) { setResults(res.data.data); setLoading(false); }
    }, 200);
    return () => { active = false; clearTimeout(t); };
  }, [query]);

  return { query, setQuery, results, loading };
}
