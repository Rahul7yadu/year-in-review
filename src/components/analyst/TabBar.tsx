"use client";

import type { KeyboardEvent } from "react";
import { BookOpen, FileText, MessageSquare, Sparkles, Target } from "lucide-react";

export type TabId = "sources" | "insights" | "chat" | "plan" | "story";

const TABS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "sources", label: "1. Sources", icon: FileText },
  { id: "insights", label: "2. Insights", icon: Sparkles },
  { id: "chat", label: "3. Ask & Challenge", icon: MessageSquare },
  { id: "plan", label: "4. Next-Year Plan", icon: Target },
  { id: "story", label: "5. Shareable Story", icon: BookOpen },
];

/** WAI-ARIA tabs: arrow keys, Home, and End move between steps. */
export function TabBar({ tab, onSelect }: { tab: TabId; onSelect: (id: TabId) => void }) {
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
      className="max-w-6xl mx-auto px-4 flex gap-1 overflow-x-auto pb-2"
    >
      {TABS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          id={`tab-${id}`}
          role="tab"
          aria-selected={tab === id}
          aria-controls={`panel-${id}`}
          tabIndex={tab === id ? 0 : -1}
          onClick={() => onSelect(id)}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
            tab === id
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          {label}
        </button>
      ))}
    </nav>
  );
}
