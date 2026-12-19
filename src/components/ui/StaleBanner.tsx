/** Warns that a generated result no longer matches its inputs. */
export function StaleBanner({ text }: { text: string }) {
  return (
    <p role="status" className="no-print rounded border border-warn/30 bg-warn/10 px-3 py-2 text-sm text-ink">
      {text}
    </p>
  );
}
