# Command Center → STMS integration kit

For Nimesh. This adds a **Command Center** section to STMS, the founders' OS, built from the 9 Dec 2026 public audit of stacktribe.dev. Aditya's Growth Desk artifact already has a temporary version. STMS should become the real home for it.

## What's in this folder

| File | What it is |
|---|---|
| `data/fixes.json` | 23 fixes in 4 waves: `id, order, wave (1-4), title, type, owner, risk (High/Med/Low), status (todo/doing/done)` |
| `data/legal.json` | 15 legal-risk items: `id, order, title, risk, owner, effort, status` |
| `data/scorecard.json` | 11 audit areas: `area, score (0-10), reason` |
| `data/istart-leads.json` | 42 qualified iStart startups: `name, industry, city, priority (A/B)` |
| `data/kpis.json` | KPI targets: `metric, baseline, target_30d, target_90d` (`null` = unknown) |
| `data/budget.json` | Monthly budget split: `item, pct, note` |
| `data/calendar.json` | 30-day plan: `date, channel (LinkedIn/X/Instagram/Ops), item` |
| `Stacktribe-Audit-and-Fixes.pdf` | The full audit and site fixes, for context |

Current statuses: GST registration, the trademark filing, and the footer legal line (owner name + Udyam number) are `doing`. Everything else is `todo`.

## What to build

1. **Seed** `fixes` and `legal` into STMS's own database, so their status is stored and editable. The other files can stay as static JSON, or be seeded too.
2. **Command Center page**, visible only to the founders:
   - Top figures: audit score (mean of scorecard, 4.8), high-risk legal items not done, fixes done / total (with in progress), iStart leads (total and priority A).
   - Fix roadmap grouped by wave, with a status control per item, owner filter, and a "hide done" toggle. Record who changed a status and when.
   - Legal checklist with the same status control and risk badges.
   - Scorecard bars (red ≤3, amber 4-5, green ≥6) with the reason under each.
   - iStart leads by industry (stacked by priority), KPI targets table, budget split bars, and the 30-day calendar.
3. **Optional:** import the 42 iStart leads into STMS's lead pipeline as stage "researched". They have no contact details yet, so mark them as needing research.

## Prompt for Claude Code on Nimesh's machine

Open Claude Code in the STMS repo, copy this folder into it (for example `docs/command-center/`), and paste:

> Read docs/command-center/README.md and the JSON files beside it. Look at how STMS is structured (framework, database, auth, existing dashboard pages and components) before writing anything. Then add a founders-only Command Center page as described in "What to build", following the repo's existing patterns, styling and data layer. Store fixes and legal items in the database with status todo/doing/done and who/when it changed. Seed them from the JSON with an idempotent script or migration. Don't touch unrelated code. Create a branch first, run the existing tests and linters, and show me the result in the browser before committing.
