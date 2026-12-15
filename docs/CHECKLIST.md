# Implementation checklist and verification status

Legend: ✅ built and verified here · 🟡 built, not run end-to-end here (needs real Supabase/OpenAI/Stripe credentials) · ⬜ not built

Verification available in the build environment: TypeScript (`tsc`), ESLint, `next build`, 71 Vitest unit tests,
and a browser smoke test of the public pages and the unauthenticated redirect. There was no Postgres, Supabase CLI or API keys,
so nothing that touches the database, AI, email or payments was exercised against real services.

| Area | Status | Notes |
|---|---|---|
| Eight-stage methodology, wheel, sequential approvals | 🟡 | UI built; DB triggers enforce order and approval. Completion rules unit-tested. |
| Public site (12 pages) | ✅ | Built and loaded in the browser. No testimonials (none exist). |
| Auth: email verification, reset, Google, profile, export, deletion | 🟡 | Needs Supabase. |
| Six roles enforced in DB and server | 🟡 | RLS policies + pgTAP file (not run). Permission model unit-tested. |
| Dashboard with filters/sorting | 🟡 | All figures come from the database; no hardcoded statistics. |
| Project wizard (6 steps), autosave, version history | 🟡 | |
| AI orchestration, structured output, injection defences, human approval | 🟡 | Schemas, sanitiser and reference mapping unit-tested; live calls need `OPENAI_API_KEY`. |
| Document intelligence (PDF, DOCX, XLSX, CSV, TXT, PNG, JPG) | 🟡 | Validation + CSV unit-tested. OCR not configured (documented). |
| Analysis tools (Five Whys, fishbone, Pareto, trend, gap, process map, SWOT) | 🟡 | |
| Decision matrix, risk matrix, Gantt, Kanban, calendar, RACI, KPI, cost-benefit | 🟡 | Matrix and sensitivity maths unit-tested; scheduling unit-tested. |
| Decision Intelligence Center (standalone decisions, stakeholders, scenarios) | 🟡 | |
| Company / executive dashboard with filters | 🟡 | |
| Reports: 6 formats, 25 sections, PDF, DOCX, print, share links, versions | 🟡 | Assembly unit-tested; renderers compile; not exported against real data here. |
| Notifications, comments, @mentions | 🟡 | DB triggers create notifications. |
| 16 system templates + custom templates | 🟡 | Migration generated from `catalog.ts`. |
| Platform admin | 🟡 | |
| Stripe subscriptions | 🟡 | Webhook signature rejection unit-tested. |
| Security headers, rate limits, quotas | 🟡 | |
| Unit tests | ✅ | 71 passing. |
| Integration tests (DB/RLS) | 🟡 | `tests/sql/rls_isolation.test.sql` written, not run. |
| End-to-end tests | ⬜ | Not automated. Recommended: Playwright against a seeded local Supabase. |
