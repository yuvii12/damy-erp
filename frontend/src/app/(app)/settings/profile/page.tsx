"use client";
import { useState } from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { Button, Card, Field, Input } from "@/components/ui";
import { useToast } from "@/lib/toast";
import { useAuth } from "@/lib/auth";

export default function ProfilePage() {
  const { user } = useAuth();
  const { push } = useToast();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setSaving(true);
    try {
      await api.post("/auth/change-password", { currentPassword, newPassword });
      push("Password changed successfully");
      setCurrentPassword(""); setNewPassword("");
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Your Profile</h1>
        <p className="text-sm text-[var(--color-text-muted)]">Account details and password management.</p>
      </div>

      <Card className="p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-lg font-semibold text-[var(--color-accent)]">{user?.fullName?.charAt(0)}</div>
          <div>
            <p className="font-medium">{user?.fullName}</p>
            <p className="text-sm text-[var(--color-text-muted)]">{user?.email}</p>
            <p className="text-xs capitalize text-[var(--color-accent)]">{user?.role?.replace(/_/g, " ")}</p>
          </div>
        </div>
      </Card>

      <Card className="p-5">
        <h3 className="mb-4 text-sm font-semibold">Change Password</h3>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Field label="Current Password"><Input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} /></Field>
          <Field label="New Password" hint="At least 8 characters"><Input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></Field>
          {error && <p className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>}
          <div className="flex justify-end"><Button type="submit" disabled={saving}>{saving ? "Updating..." : "Update Password"}</Button></div>
        </form>
      </Card>
    </div>
  );
}
