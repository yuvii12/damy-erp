"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Field, Input } from "@/components/ui";

interface CustomerOption { id: string; name: string; company_name: string | null; customer_code: string }

export function CustomerPicker({ value, onChange, label = "Customer" }: { value: string; onChange: (id: string) => void; label?: string }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CustomerOption[]>([]);
  const [selectedLabel, setSelectedLabel] = useState("");

  useEffect(() => {
    const t = setTimeout(async () => {
      if (query.length < 1) { setResults([]); return; }
      const res = await api.get("/customers", { params: { search: query, pageSize: 10 } });
      setResults(res.data.data);
    }, 200);
    return () => clearTimeout(t);
  }, [query]);

  return (
    <Field label={label}>
      <div className="relative">
        <Input
          value={value ? selectedLabel : query}
          onChange={(e) => { onChange(""); setSelectedLabel(""); setQuery(e.target.value); }}
          placeholder="Search customer by name or code..."
        />
        {!value && query.length >= 1 && results.length > 0 && (
          <div className="absolute z-10 mt-1 max-h-48 w-full overflow-y-auto rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] shadow-lg">
            {results.map((c) => (
              <button
                key={c.id} type="button"
                onClick={() => { onChange(c.id); setSelectedLabel(c.name); setQuery(""); }}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-[var(--color-surface-alt)]"
              >
                <span>{c.name}</span><span className="font-mono-nums text-xs text-[var(--color-text-faint)]">{c.customer_code}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </Field>
  );
}

interface VendorOption { id: string; company_name: string; vendor_code: string }

export function VendorPicker({ value, onChange, label = "Vendor" }: { value: string; onChange: (id: string) => void; label?: string }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<VendorOption[]>([]);
  const [selectedLabel, setSelectedLabel] = useState("");

  useEffect(() => {
    const t = setTimeout(async () => {
      if (query.length < 1) { setResults([]); return; }
      const res = await api.get("/vendors", { params: { search: query, pageSize: 10 } });
      setResults(res.data.data);
    }, 200);
    return () => clearTimeout(t);
  }, [query]);

  return (
    <Field label={label}>
      <div className="relative">
        <Input
          value={value ? selectedLabel : query}
          onChange={(e) => { onChange(""); setSelectedLabel(""); setQuery(e.target.value); }}
          placeholder="Search vendor by name or code..."
        />
        {!value && query.length >= 1 && results.length > 0 && (
          <div className="absolute z-10 mt-1 max-h-48 w-full overflow-y-auto rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] shadow-lg">
            {results.map((v) => (
              <button
                key={v.id} type="button"
                onClick={() => { onChange(v.id); setSelectedLabel(v.company_name); setQuery(""); }}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-[var(--color-surface-alt)]"
              >
                <span>{v.company_name}</span><span className="font-mono-nums text-xs text-[var(--color-text-faint)]">{v.vendor_code}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </Field>
  );
}
