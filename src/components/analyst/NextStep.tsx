import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui";
import type { TabId } from "./TabBar";

const NEXT: Partial<Record<TabId, { to: TabId; label: string; needs: "records" | "insights"; locked: string }>> = {
  sources: { to: "insights", label: "Find insights", needs: "records", locked: "Add entries to unlock Insights." },
  insights: { to: "chat", label: "Ask and challenge", needs: "insights", locked: "Run the analysis to unlock the next steps." },
  chat: { to: "plan", label: "Plan next year", needs: "insights", locked: "Generate insights to unlock the plan." },
  plan: { to: "story", label: "Write your story", needs: "records", locked: "Add entries to unlock the story." },
};

/** One forward action per tab, or the reason it is not available yet. */
export function NextStep({
  tab,
  has,
  onSelect,
}: {
  tab: TabId;
  has: { records: boolean; insights: boolean };
  onSelect: (id: TabId) => void;
}) {
  const next = NEXT[tab];
  if (!next) return null;
  return (
    <div className="no-print flex justify-end border-t border-line pt-4">
      {has[next.needs] ? (
        <Button variant="secondary" onClick={() => onSelect(next.to)}>
          Next: {next.label}
          <ArrowRight />
        </Button>
      ) : (
        <p className="text-sm text-muted">{next.locked}</p>
      )}
    </div>
  );
}
