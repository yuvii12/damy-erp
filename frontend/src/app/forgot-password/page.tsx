"use client";
import { useState } from "react";
import Link from "next/link";
import { api, apiErrorMessage } from "@/lib/api";
import { Button, Input, Field } from "@/components/ui";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.post("/auth/forgot-password", { email });
      setResult(res.data.data?.resetToken ? `Reset token (demo mode, no SMTP configured): ${res.data.data.resetToken}` : "If that email exists, a reset link has been sent.");
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm">
        <h2 className="text-xl font-semibold">Reset your password</h2>
        <p className="mt-1 text-sm text-[var(--color-text-muted)]">Enter your email and we'll issue a reset token.</p>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <Field label="Email address">
            <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
          </Field>
          {error && <p className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>}
          {result && <p className="break-all rounded-md bg-[var(--color-info-soft)] px-3 py-2 text-xs text-[var(--color-info)]">{result}</p>}
          <Button type="submit" disabled={loading} className="w-full">{loading ? "Sending..." : "Send reset instructions"}</Button>
        </form>
        <p className="mt-4 text-center text-xs text-[var(--color-text-muted)]">
          <Link href="/login" className="text-[var(--color-accent)] hover:underline">Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}
