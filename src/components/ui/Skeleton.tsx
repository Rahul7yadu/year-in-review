import { cn } from "./cn";

export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div aria-hidden="true" className={cn("skeleton h-3", className)} style={style} />;
}

/** Paragraph placeholder with ragged line widths so it reads as text, not bars. */
export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  const widths = [100, 94, 97, 88, 92, 62];
  return (
    <div className={cn("space-y-2.5", className)} aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} style={{ width: `${i === lines - 1 ? 58 : widths[i % widths.length]}%` }} />
      ))}
    </div>
  );
}
