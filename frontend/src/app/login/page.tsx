"use client";
import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { apiErrorMessage } from "@/lib/api";
import { Button, Input, Field } from "@/components/ui";

const DEMO_ACCOUNTS = [
  { label: "Org Admin", email: "admin@damyerp.local" },
  { label: "Manager", email: "manager@damyerp.local" },
  { label: "Accountant", email: "accountant@damyerp.local" },
  { label: "Sales Manager", email: "sales@damyerp.local" },
  { label: "Purchase Manager", email: "purchase@damyerp.local" },
  { label: "Inventory Manager", email: "inventory@damyerp.local" },
  { label: "Employee", email: "employee@damyerp.local" },
];

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState("admin@damyerp.local");
  const [password, setPassword] = useState("Password@123");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen">
      <div className="hidden w-1/2 flex-col justify-between bg-[var(--color-sidebar)] p-12 text-white lg:flex">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--color-accent)] font-bold">D</div>
            <span className="text-lg font-semibold">Damy ERP</span>
          </div>
        </div>
        <div>
          <h1 className="max-w-md text-3xl font-semibold leading-tight">One platform. Complete business control.</h1>
          <p className="mt-4 max-w-sm text-sm text-[var(--color-sidebar-text)]">
            Sales, purchasing, inventory, HR, and accounting — unified in a single source of truth, with every transaction traceable end to end.
          </p>
        </div>
        <p className="text-xs text-[var(--color-sidebar-text)]">© {new Date().getFullYear()} Damy ERP. All rights reserved.</p>
      </div>

      <div className="flex w-full flex-col justify-center px-6 py-12 sm:px-12 lg:w-1/2">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--color-accent)] font-bold text-white">D</div>
              <span className="text-lg font-semibold">Damy ERP</span>
            </div>
          </div>

          <h2 className="text-xl font-semibold">Sign in to your workspace</h2>
          <p className="mt-1 text-sm text-[var(--color-text-muted)]">Enter your credentials to access Damy ERP.</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <Field label="Email address">
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
            </Field>
            <Field label="Password">
              <Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            </Field>
            {error && <p className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>}
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? "Signing in..." : "Sign in"}
            </Button>
          </form>

          <div className="mt-4 flex items-center justify-between text-xs">
            <Link href="/forgot-password" className="text-[var(--color-accent)] hover:underline">Forgot password?</Link>
            <Link href="/register" className="text-[var(--color-accent)] hover:underline">Create an organization</Link>
          </div>

          <div className="mt-8 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-faint)]">Demo accounts (password: Password@123)</p>
            <div className="grid grid-cols-2 gap-1.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => { setEmail(acc.email); setPassword("Password@123"); }}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-left text-xs hover:border-[var(--color-accent)]"
                >
                  <span className="block font-medium">{acc.label}</span>
                  <span className="block text-[var(--color-text-faint)]">{acc.email}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
