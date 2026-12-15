# SolveFlow AI

An AI-assisted business problem-solving and decision-support platform. Teams work through a fixed eight-stage
methodology, back every conclusion with evidence, compare options with a weighted decision matrix, plan and test
the chosen solution, and produce professional reports. The product name is configurable (`NEXT_PUBLIC_APP_NAME`).

| Stage | Name | Question |
|---|---|---|
| I | Identify Problem | What's going on? |
| II | Gather Data | What do we know? |
| III | Analyse Data | What are the root causes? |
| IV | Generate Solutions | What could we do? |
| V | Select Solution | What's the best thing to do? |
| VI | Plan Implementation | How do we go about it? |
| VII | Implement & Test | Have we solved the problem? |
| VIII | Continue to Improve | Can we improve on what we have done? |

## Stack

Next.js 16 (App Router, React 19, TypeScript, Tailwind v4) · Supabase (Postgres, Auth, Storage, Row Level Security) ·
OpenAI Responses API with structured outputs (Zod) · Recharts · React-PDF · docx · Stripe · Resend · Vitest. Deploys to Vercel.

## Quick start (local)

```bash
npm install --legacy-peer-deps
cp .env.example .env.local   # then fill in the values (see "Credentials" below)
```

Apply the database migrations in `supabase/migrations/` in filename order, either with the Supabase CLI
(`supabase link` then `supabase db push`) or by pasting them into the SQL editor. Then:

```bash
npm run dev
```

Without Supabase variables the public site still renders and `/app` redirects to `/setup`, which lists what is missing.

Optional demo data for local development only (refuses to run against a non-local database unless explicitly told to):

```bash
SEED_ALLOW=1 node --env-file=.env.local scripts/seed-dev.ts
```

To make yourself platform administrator, run once in the SQL editor:
`update profiles set is_platform_admin = true where email = 'you@yourcompany.com';`

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generates route types, then `tsc --noEmit` |
| `npm test` | Vitest unit tests (`tests/unit`) |
| `node scripts/gen-templates.ts` | Regenerates the system-templates migration from `src/lib/templates/catalog.ts` |

## Architecture

```
src/app/(marketing)     Public site: home, how it works, features, AI, industries, pricing, about, contact, privacy, terms
src/app/(auth)          Login, register, password reset, email verification
src/app/app             Authenticated app: dashboard, projects, 8-stage workspace, decisions, company, reports, templates, team, notifications, settings, billing
src/app/admin           Platform admin (users, organizations, plans, settings, support, errors, AI usage)
src/app/share/[token]   Public read-only report links (random token + expiry)
src/app/api             Route handlers: AI chat, uploads, file download, PDF/DOCX export, Stripe, account export/delete, contact
src/server/actions      Server actions (all writes). Each re-checks the caller's access before writing.
src/lib/ai              Schemas, prompts, sanitising, provider, context builder, orchestrator
src/lib/reports         Report assembly (from saved data only), PDF and DOCX renderers
src/lib/decision        Weighted matrix and sensitivity analysis
supabase/migrations     Schema, functions, triggers, RLS policies, storage buckets, plans, system templates
tests/unit              Vitest unit tests     tests/sql   pgTAP RLS tests (run with the Supabase CLI)
docs/                   API, deployment, implementation checklist
```

### Security model

- **Authorization lives in the database.** Every table has Row Level Security. `project_access(project)` returns
  `manage`, `edit`, `view` or nothing, based on ownership, project role (manager/member/viewer) and organization role
  (organization admin, department manager, project manager, member). Platform admin is a separate flag that users cannot grant themselves.
  Server actions pre-check the same rules so users get clear errors; the database still enforces them.
- **Tenant isolation:** projects belong to a user and optionally an organization. Evidence files live in a private bucket
  under `<project_id>/…`; storage policies reuse the same access check. Downloads go through 60-second signed URLs.
- **Workflow guards (triggers):** stages advance one at a time; when the organization requires approval, only a project
  manager can approve; decisions can only be approved by a manager; approved records are locked until reopened. Changes to key records are versioned (`record_versions`) and audited (`audit_logs`).
- **Secrets** are read only on the server (`serverEnv()` throws in the browser). The service-role client is used only after an explicit authorization check (admin panel, usage metering, webhooks, invitations, account deletion, public share pages).
- **Uploads** are checked by extension, MIME type and magic bytes, size-limited per plan, and stored privately.
- **Rate limits** (database-backed) on sign-in, sign-up, password reset, contact form and AI requests; monthly AI and storage quotas per plan.
- **Security headers:** `X-Frame-Options: DENY`, `nosniff`, strict referrer policy, restricted permissions policy.

### How the AI is constrained

- Each stage has its own system prompt and its own output schema. Responses come from OpenAI structured outputs and are
  **validated again on the server** with Zod. Anything that does not validate is rejected rather than shown.
- Every reply carries assumptions, missing information, a confidence level and evidence references. The model sees evidence as
  labels (`E-1`, `S-2`, `R-3`); labels are mapped back to real records and any reference the model invented is dropped.
- **Uploaded documents are untrusted data.** Their text is wrapped in an `<untrusted_evidence>` envelope with tag-breaking sequences
  neutralised, the system prompt tells the model never to follow instructions inside it, and documents that look like injection attempts are flagged.
- **Human in the loop:** AI proposals are saved as *pending recommendations*. Nothing is written to the project until a user selects
  items and clicks Save. The AI cannot approve stages or decisions, cannot assign work, and cannot mark a root cause as a confirmed fact (it is downgraded to "evidence-supported").
- If `OPENAI_API_KEY` is missing the AI features say so; there is no simulated output.

### Reports

Reports are assembled only from saved project data. Missing information appears as an explicit "not yet recorded" block,
never as invented content. Six formats (executive, detailed, management, implementation, root-cause, continuous improvement);
the detailed format has a cover page plus 24 sections. Users can edit or hide sections (each change is a new version), ask the AI
to draft the executive summary and conclusion from recorded data, freeze a final version, export PDF/DOCX, print, or create an expiring share link.

## Credentials you need to provide

| Service | Variables | Needed for |
|---|---|---|
| Supabase | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Everything behind sign-in |
| OpenAI **or** Vercel AI Gateway **or** Google Gemini (free tier) | `OPENAI_API_KEY` (optional `OPENAI_MODEL`), or `AI_GATEWAY_API_KEY`, or `GEMINI_API_KEY` (optional `GEMINI_MODEL`, default `gemini-flash-latest`) | AI assistant, document summaries, report narrative, decision advice. With the gateway, models are addressed as `openai/gpt-5-mini` automatically. |
| Stripe | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, plus a price ID per paid plan in Admin → Plans | Paid subscriptions |
| Resend | `RESEND_API_KEY`, `EMAIL_FROM` | Invitation emails (without it, the invite link is copied for you to send) |
| Google | Configure in Supabase Auth, then `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true` | Optional Google sign-in |

Supabase sends its own auth emails (verification, password reset); configure custom SMTP there for production.

## Testing

- `npm test` — 71 unit tests: decision matrix and sensitivity, scheduling and dependency cycles, the permission model,
  AI schema validation, injection sanitising and reference mapping, file validation, report assembly (missing-data flags and
  format sections), plan limits, stage completion rules, and Stripe webhook signature rejection.
- `tests/sql/rls_isolation.test.sql` — pgTAP tests for cross-organization isolation and workflow guards. Run with `supabase test db`.
- End-to-end tests are **not** automated yet; see `docs/CHECKLIST.md` for what was verified manually.

## Known limitations

- **OCR is not configured.** Images are stored as evidence and scanned PDFs are flagged ("no text layer"), but text is not
  extracted from them. To add OCR, call a provider (e.g. Google Document AI, AWS Textract, or an OpenAI vision model) from
  `extractText()` in `src/lib/files/extract.ts`.
- **Document processing runs inside the upload request** (60 s limit). Very large files should move to a queue
  (Supabase Edge Function, Inngest or Vercel Queues) — the `processing_status` column is already in place for that.
- Notifications are in-app (refreshed on navigation) plus invitation emails; deadline reminder emails and realtime push are not implemented.
- The pgTAP RLS tests and the seed script were written but not run here (no local Postgres was available).
- Privacy and Terms pages are templates and must be reviewed by a lawyer before launch.
- No customer testimonials are shown: there are no real customers yet, and the brief forbids invented ones.
- The UI is English-only.
