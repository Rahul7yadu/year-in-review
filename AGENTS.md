# Agent notes

- **UI work** (new screen, component, style, animation, or loading state): read `DESIGN.md` first and build from `@/components/ui`.
- **Domain terms** (Record, Insight, Private Record, Shareable Story): see `CONTEXT.md`.
- Before finishing: `npm run typecheck`, `npm test`, `npm run build`.
- **Feature work**: read `docs/PROBLEM.md` (original brief and requirement checklist) first. Tick tasks off in `docs/IMPROVEMENT_PLAN.md` and update the checklist as they land.
- **Pushing**: push as the `Rahul7yadu` GitHub account. This clone sets it in local git config: `core.sshCommand = ssh -i ~/.ssh/personel -o IdentitiesOnly=yes -o IdentityAgent=none`. The `gh` CLI may be signed in as a different account; check `gh auth status` before opening a pull request.
