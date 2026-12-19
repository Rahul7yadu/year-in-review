import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { stories } from "@/db/schema";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "A year in review", robots: { index: false, follow: false } };

/** Public read-only view. Reads the saved story only, never records or insights. */
export default async function SharedStoryPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [story] = await getDb().select().from(stories).where(eq(stories.shareToken, token));
  if (!story) notFound();

  return (
    <main className="min-h-screen bg-bg px-4 py-10">
      <article className="mx-auto max-w-3xl space-y-10 rounded-lg border border-line bg-surface px-6 py-12 sm:px-14">
        <header className="space-y-4 border-b border-line pb-10">
          <p className="eyebrow">Year in review</p>
          <h1 className="font-display text-2xl font-medium text-ink">{story.headline}</h1>
          <p className="font-display text-lg italic text-ink-2">{story.subtitle}</p>
        </header>

        {story.chapters
          .filter((c) => !c.isPrivate)
          .map((c, i) => (
            <section key={i} className="space-y-4">
              <h2 className="font-display text-lg font-medium text-ink">{c.title}</h2>
              <p className="font-display text-base leading-[1.75] text-ink-2">{c.body}</p>
              {c.highlight && (
                <blockquote className="border-l-2 border-accent pl-6 font-display text-xl italic text-ink">
                  {c.highlight}
                </blockquote>
              )}
            </section>
          ))}

        {[
          ["Turning points", story.turningPoints],
          ["Lessons learned", story.lessonsLearned],
        ].map(([title, items]) => (
          <section key={title as string} className="space-y-3 border-t border-line pt-8">
            <h2 className="eyebrow">{title}</h2>
            <ul className="list-disc space-y-2 pl-5 text-sm text-ink-2">
              {(items as string[]).map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </section>
        ))}

        <footer className="space-y-3 border-t border-line pt-8">
          <p className="eyebrow">Looking ahead</p>
          <p className="font-display text-lg text-ink">{story.outlook}</p>
        </footer>
      </article>
    </main>
  );
}
