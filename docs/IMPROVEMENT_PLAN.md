# Improvement plan

Read `docs/PROBLEM.md` first. Tick tasks as they land. Before finishing any task: `npm run typecheck`, `npm test`, `npm run build`.

Order: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 10 → 11 → 12 → 13 → 8 → 9 → 14 → 15.

- [x] **1. Chat memory.** `src/app/api/chat/route.ts`: load last 10 `chatMessages`, send as `history`. Done when a follow-up "why?" gets a coherent answer (test with mocked Gemini asserting history in prompt).
- [x] **2. Challenge from chat.** `ChatTab.tsx`: "Challenge an insight" picker calls `/api/insights/[id]/challenge`, shows revised insight inline. Done when the Insights tab reflects the change.
- [x] **3. Month coverage and energy.** Add `energy` (−2..2) per record (schema + analyze prompt). New `src/lib/coverage.ts`: per-month count, gaps, avg energy. Feed into chat and analyze prompts. Heatmap in `InsightsTab.tsx`. Unit-test `coverage.ts`.
- [x] **4. Data-derived confidence floor.** After grounding in analyze/challenge: one citation, or month with <3 records, caps confidence at Low and appends a gap note. Unit-test in `evidence.ts`.
- [x] **5. Staleness banners.** Compare `updatedAt` of records/insights vs plan/story; banner "Out of date. Regenerate" in `PlanTab` and `StoryTab`.
- [x] **6. Private items.** `isPrivate` on insights, plan themes/commitments, story chapters. Toggle in UI. `story/route.ts` drops them. Test private exclusion.
- [x] **7. Share link.** `shareToken` on stories; revocable; public `/s/[token]` page serves saved story only. Test no private data in output.
- [x] **8. Team lens.** Workspace setting Personal/Team; changes prompt wording in analyze, chat, plan, story.
- [x] **9. Plan realism.** Constraints input (hours/week, fixed commitments) sent to plan prompt; edit, complete, reorder commitments.
- [x] **10. Guided flow.** "Next: …" button per tab; locked tabs state what unlocks them. One-click demo on first login (sample → analyze).
- [x] **11. Import preview.** Parsed rows, detected dates, Undated count, suggested private rows with checkboxes; CSV column mapping dropdown. Clickable citation chips open the record in a popover.
- [~] **12. Robustness and tests.** Token budget with monthly summarization fallback. Delimit record text and instruct the model to ignore instructions inside it. Mocked-Gemini route tests (analyze, chat, challenge, plan). One Playwright smoke test of the full flow. *Done except the Playwright test. Over budget, entries are trimmed evenly by month instead of summarized, so citations keep record ids.*
- [x] **13. Docs and cleanup.** README (setup, env, demo path, architecture). Move `raw-*.json` to `docs/eval/` or gitignore.
- [x] **14. Re-check checklist** in `docs/PROBLEM.md`; every item links to working code.
- [x] **15. Final gates:** typecheck, test, build all pass.
- [x] **16. Code quality and efficiency pass.** Shared `lib/http.ts` and `lib/serialize.ts` replace per-route copies. Per-user indexes. Plan/story upserts. Analyze writes in one transaction. Cached Gemini client, compact prompt JSON. Parallel initial fetch, per-screen code splitting, memoized tab panels.
