import { cn } from "./cn";

type Tone = "neutral" | "accent" | "pattern" | "turning" | "blind" | "private" | "success" | "warn";

const TONES: Record<Tone, string> = {
  neutral: "bg-sunken text-ink-2",
  accent: "bg-accent-soft text-accent",
  pattern: "bg-pattern/10 text-pattern",
  turning: "bg-turning/10 text-turning",
  blind: "bg-blind/10 text-blind",
  private: "bg-private/10 text-private",
  success: "bg-success/10 text-success",
  warn: "bg-warn/10 text-warn",
};

export function Badge({
  tone = "neutral",
  mono = false,
  className,
  children,
}: {
  tone?: Tone;
  mono?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded-sm px-1.5 text-xs font-medium [&_svg]:h-3 [&_svg]:w-3",
        mono && "figure font-normal",
        TONES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/** Three-bar meter for High / Medium / Low confidence: readable without color. */
export function ConfidenceMeter({ level }: { level: "High" | "Medium" | "Low" | string }) {
  const filled = level === "High" ? 3 : level === "Low" ? 1 : 2;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted" title={`${level} confidence`}>
      <span className="flex items-end gap-[2px]" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={cn("w-[3px] rounded-[1px]", i < filled ? "bg-ink-2" : "bg-line-strong")}
            style={{ height: 5 + i * 3 }}
          />
        ))}
      </span>
      {level}
    </span>
  );
}
