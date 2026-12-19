"use client";

import type { KeyboardEvent } from "react";
import { motion } from "motion/react";
import { Check } from "lucide-react";
import { cn } from "@/components/ui";

export type TabId = "sources" | "insights" | "chat" | "plan" | "story";

const TABS: { id: TabId; label: string }[] = [
  { id: "sources", label: "Sources" },
  { id: "insights", label: "Insights" },
  { id: "chat", label: "Ask & challenge" },
  { id: "plan", label: "Next-year plan" },
  { id: "story", label: "Story" },
];

/**
 * Workflow steps as a progress rail: done steps show a check, the current one carries a sliding underline.
 * WAI-ARIA tabs: arrow keys, Home, and End move between steps.
 */
export function TabBar({
  tab,
  onSelect,
  completed,
}: {
  tab: TabId;
  onSelect: (id: TabId) => void;
  completed: Record<TabId, boolean>;
}) {
  function handleKeyDown(e: KeyboardEvent<HTMLElement>) {
    const current = TABS.findIndex((t) => t.id === tab);
    const targets: Record<string, number> = {
      ArrowRight: (current + 1) % TABS.length,
      ArrowLeft: (current - 1 + TABS.length) % TABS.length,
      Home: 0,
      End: TABS.length - 1,
    };
    const next = targets[e.key];
    if (next === undefined) return;
    e.preventDefault();
    onSelect(TABS[next].id);
    document.getElementById(`tab-${TABS[next].id}`)?.focus();
  }

  return (
    <nav
      role="tablist"
      aria-label="Workflow steps"
      onKeyDown={handleKeyDown}
      className="mx-auto flex max-w-content gap-1 overflow-x-auto px-4 sm:px-6 [scrollbar-width:none]"
    >
      {TABS.map(({ id, label }, i) => {
        const active = tab === id;
        const done = completed[id];
        return (
          <button
            key={id}
            id={`tab-${id}`}
            role="tab"
            aria-selected={active}
            aria-controls={`panel-${id}`}
            tabIndex={active ? 0 : -1}
            onClick={() => onSelect(id)}
            className={cn(
              "group relative flex h-11 items-center gap-2 whitespace-nowrap px-3 text-sm transition-colors duration-fast",
              active ? "text-ink" : "text-muted hover:text-ink"
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "figure flex h-5 w-5 items-center justify-center rounded-full border text-[11px] transition-colors duration-base",
                active
                  ? "border-ink bg-ink text-bg"
                  : done
                  ? "border-success/40 bg-success/10 text-success"
                  : "border-line-strong text-muted group-hover:border-muted"
              )}
            >
              {done && !active ? <Check className="h-3 w-3" strokeWidth={2.5} /> : i + 1}
            </span>
            <span className={cn(active && "font-medium")}>{label}</span>
            {done && <span className="sr-only">(done)</span>}
            {active && (
              <motion.span
                layoutId="tab-underline"
                className="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-ink"
                transition={{ type: "spring", stiffness: 520, damping: 40 }}
              />
            )}
          </button>
        );
      })}
    </nav>
  );
}
