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
- `src/app/s/[token]`: public read-only story.

## Schema changes

`drizzle-kit push` on the current version also proposes dropping `NOT NULL` constraints on newer Postgres. Do not accept those statements; apply the additive ones by hand.

## Checks

`npm run typecheck`, `npm test`, `npm run build`.
