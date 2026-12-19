"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, Check, X } from "lucide-react";
import { cn } from "./cn";

export interface ToastMessage {
  id: number;
  type: "error" | "info";
  text: string;
}

const INFO_TIMEOUT_MS = 6000;

/** Top-right toast. Info messages dismiss themselves; errors stay until dismissed. */
export function Toast({ toast, onDismiss }: { toast: ToastMessage | null; onDismiss: () => void }) {
  useEffect(() => {
    if (!toast || toast.type === "error") return;
    const t = window.setTimeout(onDismiss, INFO_TIMEOUT_MS);
    return () => window.clearTimeout(t);
  }, [toast, onDismiss]);

  return (
    <div
      aria-live="polite"
      className="no-print pointer-events-none fixed inset-x-4 top-4 z-50 flex justify-end sm:left-auto sm:right-6 sm:top-6"
    >
      <AnimatePresence mode="popLayout">
        {toast && (
          <motion.div
            key={toast.id}
            role={toast.type === "error" ? "alert" : "status"}
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
            className={cn(
              "pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg border bg-surface p-3.5 pr-2.5 text-sm text-ink shadow-pop",
              toast.type === "error" ? "border-danger/30" : "border-line"
            )}
          >
            <span
              className={cn(
                "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
                toast.type === "error" ? "bg-danger/10 text-danger" : "bg-success/10 text-success"
              )}
            >
              {toast.type === "error" ? <AlertCircle className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
            </span>
            <p className="flex-1 leading-snug">{toast.text}</p>
            <button
              aria-label="Dismiss message"
              onClick={onDismiss}
              className="rounded p-1 text-muted transition-colors hover:bg-sunken hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
