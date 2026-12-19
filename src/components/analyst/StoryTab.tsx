"use client";

import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { Check, Copy, Printer, ShieldCheck, Sparkles } from "lucide-react";
import { isInsightShareable } from "@/lib/evidence";
import type { InsightItem, ShareableStory, YearRecord } from "@/lib/types";
import type { Notify } from "./shared";

interface StoryTabProps extends Notify {
  story: ShareableStory | null;
  setStory: Dispatch<SetStateAction<ShareableStory | null>>;
  records: YearRecord[];
  insights: InsightItem[];
  selectedModel: string;
}

/** Step 5: privacy preview, story generation, Markdown copy, and print. */
export function StoryTab({
  story,
  setStory,
  records,
  insights,
  selectedModel,
  showError,
  showInfo,
  clearBanner,
}: StoryTabProps) {
  const [storyBusy, setStoryBusy] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);

  const privateCount = useMemo(() => records.filter((r) => r.isPrivate).length, [records]);
  const previewExcludedInsights = useMemo(() => {
    const publicIds = new Set(records.filter((r) => !r.isPrivate).map((r) => r.id));
    return insights.filter((ins) => !isInsightShareable(ins.evidence, publicIds)).length;
  }, [records, insights]);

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
      ...story.chapters.flatMap((c) => [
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
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Privacy-Safe Shareable Story
            </h2>
            <p className="text-xs text-slate-500">
              Hard privacy guarantee: private records and any insight citing them are excluded before generation.
            </p>
          </div>
          <div className="flex gap-2">
            {story && (
              <>
                <button
                  onClick={copyStoryMarkdown}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {copiedMd ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedMd ? "Copied!" : "Copy Markdown"}
                </button>
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / PDF
                </button>
              </>
            )}
            <button
              onClick={handleGenerateStory}
              disabled={storyBusy || records.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {storyBusy ? "Generating..." : story ? "Regenerate Story" : "Generate Story"}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>
            Privacy preview: <strong>{privateCount} private entries</strong> and{" "}
            <strong>{previewExcludedInsights} private/mixed insights</strong> will be excluded from this story.
          </span>
        </div>
      </div>

      {!story ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500 no-print">
          Click <strong>Generate Story</strong> to create your shareable Year-in-Review narrative.
        </div>
      ) : (
        <article className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm space-y-6">
          <header className="space-y-2 border-b border-slate-200 pb-6">
            <p className="text-[11px] font-medium uppercase tracking-widest text-indigo-600">
              Year in Review
            </p>
            <h2 className="text-2xl font-bold text-slate-900">{story.headline}</h2>
            <p className="text-sm text-slate-600">{story.subtitle}</p>
            <p className="text-[11px] text-emerald-700 pt-1">
              Excluded {story.excludedPrivateRecords} private entries and{" "}
              {story.excludedPrivateInsights} private/mixed insights from this story.
            </p>
          </header>

          <div className="space-y-5">
            {story.chapters.map((ch, idx) => (
              <section key={idx} className="space-y-2">
                <h3 className="text-base font-semibold text-slate-900">{ch.title}</h3>
                <p className="text-sm text-slate-700 leading-relaxed">{ch.body}</p>
                {ch.highlight && (
                  <blockquote className="border-l-4 border-indigo-400 pl-4 italic text-sm text-slate-600">
                    {ch.highlight}
                  </blockquote>
                )}
              </section>
            ))}
          </div>

          <div className="grid md:grid-cols-2 gap-6 pt-4 border-t border-slate-200">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Key Turning Points</h3>
              <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700">
                {story.turningPoints.map((tp, idx) => (
                  <li key={idx}>{tp}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Lessons Learned</h3>
              <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700">
                {story.lessonsLearned.map((l, idx) => (
                  <li key={idx}>{l}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-1">
              Outlook for Next Year
            </h3>
            <p className="text-sm text-slate-700 leading-relaxed">{story.outlook}</p>
          </div>
        </article>
      )}
    </div>
  );
}
