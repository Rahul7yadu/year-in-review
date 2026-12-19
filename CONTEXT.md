# Year-in-Review Analyst

A personal reflection workspace where a user gathers records from across their year, synthesizes evidence-backed insights, challenges and refines those conclusions, turns them into a prioritized next-year plan, and exports a privacy-safe shareable story.

## Glossary

- **User**: An authenticated account holder who owns an isolated workspace of records, insights, chat history, plan items, and stories.
- **Record**: A single normalized entry from a user's year (journal note, calendar event, expense/activity row, or project retro). Carries a `date` (or `Undated` when none can be parsed), `source`, `text`, `tags`, and a `private` lock flag.
- **Private Record**: A Record flagged by the user to stay out of anything shareable. It may inform private Analysis, Chat, and Planning, but it is strictly excluded from the Shareable Story.
- **Source Library**: The user's collection of ingested Records, where entries can be previewed, locked as Private, or deleted.
- **Insight**: An evidence-backed conclusion generated from Records in one of three categories: **Pattern**, **Turning Point**, or **Blind Spot**. Every Insight carries a `confidence` level (`High`, `Medium`, `Low`), 1–3 exact `evidence` citations (quote, source, date), and a plain-language `evidenceNote` admitting thin, ambiguous, or missing data.
- **Revision**: A user-triggered challenge or refinement of an existing Insight. Re-evaluates the claim against the Records and updates the Insight in place with a brief note explaining what changed.
- **Next-Year Plan**: A prioritized set of Keep / Stop / Start themes and 3–5 concrete quarterly commitments, each explicitly linked back to the Insight(s) that motivated it.
- **Shareable Story**: A narrative Year-in-Review summary generated strictly from non-private Records and Insights that rely on zero Private Records. Any Insight supported by even one Private Record is excluded in full from the Shareable Story.
