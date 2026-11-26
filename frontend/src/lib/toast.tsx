"use client";
import { createContext, useCallback, useContext, useState, ReactNode } from "react";
import clsx from "clsx";

interface Toast { id: number; message: string; type: "success" | "error" | "info" }
interface ToastContextValue { push: (message: string, type?: Toast["type"]) => void }

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const push = useCallback((message: string, type: Toast["type"] = "success") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  return (
    <ToastContext.Provider value={{ push }}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={clsx(
              "min-w-[260px] max-w-sm rounded-md border px-4 py-3 text-sm shadow-lg",
              t.type === "success" && "bg-[var(--color-success-soft)] border-[var(--color-success)] text-[var(--color-success)]",
              t.type === "error" && "bg-[var(--color-danger-soft)] border-[var(--color-danger)] text-[var(--color-danger)]",
              t.type === "info" && "bg-[var(--color-info-soft)] border-[var(--color-info)] text-[var(--color-info)]"
            )}
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}
