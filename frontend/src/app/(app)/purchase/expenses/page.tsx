"use client";
import { useEffect, useState, useCallback } from "react";
import { Plus, Check, X } from "lucide-react";
import { api, apiErrorMessage } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/format";
import { Button, Card, Field, Input, Select, Textarea, StatusBadge, LoadingBlock } from "@/components/ui";
import { Modal, ConfirmDialog } from "@/components/Modal";
import { useToast } from "@/lib/toast";
import { useAuth } from "@/lib/auth";

interface Expense {
  id: string; expense_number: string; category_name: string | null; submitted_by_name: string; amount: string;
  expense_date: string; description: string | null; status: string; rejection_reason: string | null;
}

const NEXT_ACTION: Record<string, { approve: string; label: string }> = {
  pending: { approve: "manager_approved", label: "Manager Approve" },
  manager_approved: { approve: "approved", label: "Final Approve" },
};

export default function ExpensesPage() {
  const { can, user } = useAuth();
  const { push } = useToast();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<Expense | null>(null);

  const load = useCallback(async () => {
    const res = await api.get("/purchase/expenses");
    setExpenses(res.data.data);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function approve(exp: Expense) {
    const next = NEXT_ACTION[exp.status];
    if (!next) return;
    try {
      await api.post(`/purchase/expenses/${exp.id}/status`, { status: next.approve });
      push(`Expense ${next.approve.replace("_", " ")}`);
      load();
    } catch (err) { push(apiErrorMessage(err), "error"); }
  }

  async function reject() {
    if (!rejectTarget) return;
    try {
      await api.post(`/purchase/expenses/${rejectTarget.id}/status`, { status: "rejected", rejectionReason: "Rejected via approval workflow" });
      push("Expense rejected");
      load();
    } catch (err) { push(apiErrorMessage(err), "error"); }
  }

  if (loading) return <LoadingBlock />;

  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Expenses</h1>
          <p className="text-sm text-[var(--color-text-muted)]">Submit and approve expense claims through the reimbursement workflow.</p>
        </div>
        {can("purchase.expense.create") && <Button onClick={() => setFormOpen(true)}><Plus size={15} /> Submit Expense</Button>}
      </div>

      <div className="space-y-3">
        {expenses.map((e) => {
          const nextAction = NEXT_ACTION[e.status];
          const isOwn = e.submitted_by_name === user?.fullName;
          return (
            <Card key={e.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2"><span className="font-mono-nums font-medium">{e.expense_number}</span><StatusBadge status={e.status} /></div>
                  <p className="mt-1 text-sm">{e.description}</p>
                  <p className="text-xs text-[var(--color-text-faint)]">{e.category_name || "Uncategorized"} · Submitted by {e.submitted_by_name} · {formatDate(e.expense_date)}</p>
                  {e.rejection_reason && <p className="mt-1 text-xs text-[var(--color-danger)]">Rejected: {e.rejection_reason}</p>}
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono-nums text-lg font-semibold">{formatCurrency(e.amount)}</span>
                  {nextAction && can("purchase.expense.approve") && !isOwn && (
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => approve(e)}><Check size={14} /> {nextAction.label}</Button>
                      <Button size="sm" variant="danger" onClick={() => setRejectTarget(e)}><X size={14} /> Reject</Button>
                    </div>
                  )}
                  {nextAction && isOwn && <span className="text-xs italic text-[var(--color-text-faint)]">Awaiting approval from another user</span>}
                </div>
              </div>
            </Card>
          );
        })}
        {expenses.length === 0 && <p className="py-16 text-center text-sm text-[var(--color-text-faint)]">No expense claims yet</p>}
      </div>

      <NewExpenseModal open={formOpen} onClose={() => setFormOpen(false)} onSaved={() => { setFormOpen(false); load(); }} />
      <ConfirmDialog open={!!rejectTarget} onClose={() => setRejectTarget(null)} onConfirm={reject} title="Reject expense" description={`Reject expense ${rejectTarget?.expense_number}?`} confirmLabel="Reject" danger />
    </div>
  );
}

function NewExpenseModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const { push } = useToast();
  const [amount, setAmount] = useState(0);
  const [description, setDescription] = useState("");
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api.post("/purchase/expenses", { amount, description, expenseDate });
      push("Expense claim submitted");
      setAmount(0); setDescription("");
      onSaved();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Submit Expense Claim">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Amount"><Input type="number" min={0.01} step="0.01" required value={amount} onChange={(e) => setAmount(parseFloat(e.target.value) || 0)} /></Field>
        <Field label="Expense Date"><Input type="date" required value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} /></Field>
        <Field label="Description"><Textarea rows={2} required value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        {error && <p className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? "Submitting..." : "Submit Claim"}</Button>
        </div>
      </form>
    </Modal>
  );
}
