# Year-in-Review Analyst

Turns a person's or team's year into evidence-backed insights, a next-year plan, and a privacy-safe story.

## Setup

1. `npm install`
2. Copy `.env.example` to `.env` and set `DATABASE_URL` (Neon), `SESSION_SECRET`, `GEMINI_API_KEY`.
3. New database: `npm run db:push`. Existing database: read the `--strict --verbose` output before accepting; see Schema changes.
4. `npm run dev`

## Demo path

Register, then on Sources choose **Run the demo**. Follow the **Next** button through Insights, Ask and challenge, Plan, and Story.

## Architecture

- `src/app/api/*`: one route per action. All model output is validated before it is saved.
- `src/lib/evidence.ts`: citation grounding, confidence floor, story privacy scope.
- `src/lib/coverage.ts`, `prompt.ts`, `staleness.ts`: month coverage, prompt budget and team lens, out-of-date checks.
- `src/lib/http.ts`, `serialize.ts`: shared error responses, body parsing, and row-to-API mappers used by every route.
- `src/app/s/[token]`: public read-only story.

## Efficiency

- Indexes on `(user_id, date)` for records and `(user_id, created_at)` for insights and chat messages; plans and stories use their unique `user_id`.
- Independent queries run in parallel (`Promise.all`); multi-statement writes run as one `db.batch` transaction.
- Plan and story saves are single `INSERT … ON CONFLICT DO UPDATE` statements.
- One Gemini client per process. Prompts send compact JSON, trimmed to a character budget by `fitRecords`.
- `/` loads the sign-in and workspace screens with `next/dynamic`: 9 kB page JS instead of 70 kB. Hidden tab panels are `memo`ized with stable callbacks.

## Schema changes

`drizzle-kit push` on the current version also proposes dropping `NOT NULL` constraints on newer Postgres. Do not accept those statements; apply the additive ones by hand. The indexes:

```sql
CREATE INDEX IF NOT EXISTS records_user_id_date_idx ON records (user_id, date);
CREATE INDEX IF NOT EXISTS insights_user_id_created_at_idx ON insights (user_id, created_at);
CREATE INDEX IF NOT EXISTS chat_messages_user_id_created_at_idx ON chat_messages (user_id, created_at);
```

## Checks

`npm run typecheck`, `npm test`, `npm run build`.
