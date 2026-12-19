# Problem statement (verbatim)

> Build a GenAI-powered assistant that turns a person's or team's year into honest, insight-rich reflection. Generative AI must be the engine that makes sense of whatever the user brings (journal notes, calendar exports, expense or activity CSVs, project logs, retrospectives), uncovering patterns, turning points, and blind spots, with every insight tied to specific evidence and a plain admission when the evidence is thin. Users should be able to ask anything about their year, such as 'which months drained me most, and why?', and challenge or reshape the conclusions. The assistant should convert its findings into a realistic plan for the year ahead and a shareable year-in-review story that leaves out anything the user marks private.

## Pro-Tip (verbatim)

> Functional checks are designed to evaluate your application as a whole, not just a single feature. Solutions with thoughtfully connected workflows and meaningful functionality provide evaluators with multiple opportunities to experience your application as intended. A well-rounded application is also more resilient to isolated implementation issues, reducing the likelihood of a single broken flow impacting the overall functional evaluation.

## Requirement checklist

Status: `[x]` done, `[~]` partial, `[ ]` missing. Update when a task in `docs/IMPROVEMENT_PLAN.md` lands.

- [x] Ingest journals, calendars, CSVs, JSON, logs — `src/lib/parser.ts`
- [x] Team use (retros, project logs) — `lensNote` in `src/lib/prompt.ts`, toggle in Settings
- [x] GenAI finds patterns, turning points, blind spots — `src/app/api/analyze/route.ts`
- [x] Every insight cites evidence — `src/lib/evidence.ts` (`groundCitations`)
- [x] Plain admission when evidence is thin — model note plus data-derived floor in `src/lib/evidence.ts`
- [x] Ask anything about the year — `src/app/api/chat/route.ts` (history, `src/lib/coverage.ts`)
- [x] Challenge and reshape conclusions — `src/app/api/insights/[id]/challenge/route.ts`; from insight cards and chat
- [x] Realistic plan — `src/app/api/plan/route.ts` (constraints), `PlanTab.tsx` (edit, complete, reorder)
- [x] Shareable story excluding private — `src/app/api/story/route.ts`, `src/lib/evidence.ts` (`shareableScope`), share link at `src/app/s/[token]/page.tsx`
- [x] Automated tests for AI routes — `tests/ai-routes.test.ts` (no browser test)
- [x] README — `README.md`

## Pro-Tip implication

Every tab must work end to end and link to the next. A broken flow must not block the others.
