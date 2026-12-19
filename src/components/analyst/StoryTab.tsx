"use client";

import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { motion } from "motion/react";
import { Check, Copy, Link2, PenLine, Printer, ShieldCheck } from "lucide-react";
import { Button, Card, EmptyState, PageHeader, Skeleton, SkeletonText, StagedStatus, StaleBanner } from "@/components/ui";
import { shareableScope } from "@/lib/evidence";
import { isStoryStale } from "@/lib/staleness";
import type { InsightItem, NextYearPlan, ShareableStory, YearRecord } from "@/lib/types";
import type { Notify } from "./shared";

interface StoryTabProps extends Notify {
  story: ShareableStory | null;
  setStory: Dispatch<SetStateAction<ShareableStory | null>>;
  records: YearRecord[];
  insights: InsightItem[];
  plan: NextYearPlan | null;
  selectedModel: string;
}

/** Step 5: privacy preview, story generation, Markdown copy, and print. */
export function StoryTab({
  story,
  setStory,
  records,
  insights,
  plan,
  selectedModel,
  showError,
  showInfo,
  clearBanner,
}: StoryTabProps) {
  const [storyBusy, setStoryBusy] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);

  const scope = useMemo(() => shareableScope(records, insights), [records, insights]);
  const privateCount = records.length - scope.publicRecords.length;
  const previewExcludedInsights = insights.length - scope.safeInsights.length;

  async function handleShare(revoke: boolean) {
    clearBanner();
    try {
      const res = await fetch("/api/story/share", { method: revoke ? "DELETE" : "POST" });
      const data = await res.json();
      if (!res.ok) return showError(data.error || "Failed to update the share link.");
      setStory((prev) => prev && { ...prev, shareToken: data.shareToken });
      showInfo(revoke ? "Share link revoked." : "Share link created. Anyone with it can read this story.");
    } catch {
      showError("Network error while updating the share link.");
    }
  }

  async function handleToggleChapter(index: number, isPrivate: boolean) {
    clearBanner();
    try {
      const res = await fetch("/api/story", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ index, isPrivate }),
      });
      const data = await res.json();
      if (!res.ok) return showError(data.error || "Failed to update the chapter.");
      setStory((prev) => prev && { ...prev, chapters: data.chapters });
    } catch {
      showError("Network error while updating the chapter.");
    }
  }

  async function handleGenerateStory() {
    setStoryBusy(true);
    clearBanner();
    try {
      const res = await fetch("/api/story", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: selectedModel }),
      });
      const data = await res.json();
      if (!res.ok) return showError(data.error || "Failed to generate story.");
      setStory(data.story);
      showInfo(
        `Story generated. Excluded ${data.story.excludedPrivateRecords} private entries and ${data.story.excludedPrivateInsights} private/mixed insights.`
      );
    } catch {
      showError("Network error generating story.");
    } finally {
      setStoryBusy(false);
    }
  }

  function copyStoryMarkdown() {
    if (!story) return;
    const md = [
      `# ${story.headline}`,
      `_${story.subtitle}_`,
      "",
      ...story.chapters.filter((c) => !c.isPrivate).flatMap((c) => [
        `## ${c.title}`,
        c.body,
        c.highlight ? `> ${c.highlight}` : "",
        "",
      ]),
      "## Turning Points",
      ...story.turningPoints.map((t) => `- ${t}`),
      "",
      "## Lessons Learned",
      ...story.lessonsLearned.map((l) => `- ${l}`),
      "",
      "## Outlook for Next Year",
      story.outlook,
    ]
      .filter((line) => line !== "")
      .join("\n");

    navigator.clipboard.writeText(md);
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 2000);
  }

  return (
    <div className="space-y-8">
      <div className="no-print space-y-4">
        <PageHeader
          eyebrow="Step 5"
          title="The story you can share"
          description="Private records, and any insight that cites one, are removed before the story is written."
          actions={
            <>
              {story && (
                <>
                  <Button variant="ghost" onClick={copyStoryMarkdown}>
                    {copiedMd ? <Check className="text-success" /> : <Copy />}
                    {copiedMd ? "Copied" : "Copy Markdown"}
                  </Button>
                  <Button variant="ghost" onClick={() => handleShare(false)}>
                    <Link2 />
                    {story.shareToken ? "New link" : "Share link"}
                  </Button>
                  <Button variant="ghost" onClick={() => window.print()}>
                    <Printer />
                    Print / PDF
                  </Button>
                </>
              )}
              <Button variant="primary" onClick={handleGenerateStory} loading={storyBusy} disabled={records.length === 0}>
                <PenLine />
                {storyBusy ? "Writing" : story ? "Rewrite story" : "Write story"}
              </Button>
            </>
          }
        />

        <p className="flex items-center gap-2 text-sm text-ink-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-success" />
          <span>
            <span className="figure text-ink">{privateCount}</span> private entries and{" "}
            <span className="figure text-ink">{previewExcludedInsights}</span> private or mixed insights will be left out.
          </span>
        </p>
        {story?.shareToken && (
          <p className="flex flex-wrap items-center gap-3 text-sm text-ink-2">
            <a href={`/s/${story.shareToken}`} target="_blank" rel="noreferrer" className="break-all text-accent underline">
              /s/{story.shareToken}
            </a>
            <Button variant="danger" size="sm" onClick={() => handleShare(true)}>
              Revoke link
            </Button>
          </p>
        )}
        {isStoryStale(story, records, insights, plan) && (
          <StaleBanner text="Out of date: your year changed after this story was written. Rewrite it." />
        )}
      </div>

      {storyBusy ? (
        <Card className="mx-auto max-w-3xl space-y-10 px-6 py-12 sm:px-14">
          <StagedStatus steps={["Removing private entries", "Outlining chapters", "Writing", "Polishing"]} />
          <div className="space-y-4">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-9 w-4/5" />
            <Skeleton className="h-5 w-3/5" />
          </div>
          {[0, 1].map((i) => (
            <div key={i} className="space-y-4">
              <Skeleton className="h-5 w-48" />
              <SkeletonText lines={5} />
            </div>
          ))}
        </Card>
      ) : !story ? (
        <EmptyState
          className="no-print"
          title="No story yet"
          body="Write a short, shareable narrative of your year from the public parts of your records."
          action={
            <Button variant="primary" size="sm" onClick={handleGenerateStory} disabled={records.length === 0}>
              Write story
            </Button>
          }
        />
      ) : (
        <motion.article
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
          className="print-plain mx-auto max-w-3xl rounded-lg border border-line bg-surface px-6 py-12 sm:px-14 sm:py-16"
        >
          <header className="space-y-4 border-b border-line pb-10">
            <p className="eyebrow">Year in review</p>
            <h2 className="font-display text-2xl font-medium text-ink [text-wrap:balance]">{story.headline}</h2>
            <p className="font-display text-lg italic text-ink-2 [text-wrap:pretty]">{story.subtitle}</p>
            <p className="no-print text-xs text-muted">
              {story.excludedPrivateRecords} private entries and {story.excludedPrivateInsights} private or mixed insights
              were left out.
            </p>
          </header>

          <div className="space-y-12 py-10">
            {story.chapters.map((ch, idx) => (
              <section key={idx} className={ch.isPrivate ? "no-print space-y-4 opacity-50" : "space-y-4"}>
                <div className="flex items-baseline gap-3">
                  <span className="figure text-xs text-muted">{String(idx + 1).padStart(2, "0")}</span>
                  <h3 className="font-display text-lg font-medium text-ink">{ch.title}</h3>
                  <label className="no-print ml-auto flex shrink-0 items-center gap-2 text-xs text-muted">
                    <input
                      type="checkbox"
                      checked={Boolean(ch.isPrivate)}
                      onChange={(e) => handleToggleChapter(idx, e.target.checked)}
                      className="accent-private"
                    />
                    Hide
                  </label>
                </div>
                <p className="max-w-[65ch] font-display text-base leading-[1.75] text-ink-2 [text-wrap:pretty]">{ch.body}</p>
                {ch.highlight && (
                  <blockquote className="relative my-8 border-l-2 border-accent py-1 pl-6">
                    <p className="font-display text-xl italic leading-snug text-ink [text-wrap:balance]">{ch.highlight}</p>
                  </blockquote>
                )}
              </section>
            ))}
          </div>

          <div className="grid gap-10 border-t border-line py-10 md:grid-cols-2">
            <StoryList title="Turning points" items={story.turningPoints} />
            <StoryList title="Lessons learned" items={story.lessonsLearned} />
          </div>

          <footer className="space-y-3 border-t border-line pt-10">
            <p className="eyebrow">Looking ahead</p>
            <p className="max-w-[65ch] font-display text-lg leading-relaxed text-ink [text-wrap:pretty]">{story.outlook}</p>
          </footer>
        </motion.article>
      )}
    </div>
  );
}

function StoryList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="space-y-4">
      <h3 className="eyebrow">{title}</h3>
      <ol className="space-y-3">
        {items.map((item, idx) => (
          <li key={idx} className="flex gap-3 text-sm leading-relaxed text-ink-2">
            <span className="figure w-5 shrink-0 text-muted">{idx + 1}.</span>
            <span>{item}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
