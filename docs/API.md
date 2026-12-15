# API reference

All endpoints and actions require a signed-in Supabase session (cookie) unless marked **public**.
Authorization is enforced by Row Level Security; handlers also pre-check access to return clear errors.

## Route handlers (`src/app/api`)

| Method & path | Purpose | Notes |
|---|---|---|
| `POST /api/ai/chat` | One AI turn for a project stage. Body `{ projectId, stage, message }` | 503 AI not configured · 402 quota reached · 429 rate limited · 502 invalid model output · 403 no access. Returns the saved assistant message and any pending recommendation. |
| `POST /api/files/upload` | Multipart upload of evidence (`file`, `projectId`, optional metadata) | Edit access; plan file-size and storage limits; extension + MIME + magic-byte check; private storage; text extraction and AI summary. |
| `GET /api/files/:id` | Download evidence | Redirects to a 60-second signed URL after an access check. |
| `GET /api/reports/:id/pdf` · `/docx` | Export a report | View access; usage recorded. |
| `POST /api/stripe/checkout` | Start Stripe Checkout `{ planId: "professional" \| "business", organizationId? }` | Organization billing requires organization admin. |
| `POST /api/stripe/portal` | Open the Stripe customer portal `{ organizationId? }` | |
| `POST /api/stripe/webhook` | **public** Stripe events | Signature verified, idempotent, service-role writes. |
| `GET /api/account/export` | Download your data as JSON | |
| `POST /api/account/delete` | Delete your account `{ confirm: "DELETE" }` | Refuses if you are the only admin of an organization with other members. |
| `POST /api/contact` | **public** Contact / support form | Honeypot + rate limit. |
| `GET /auth/callback`, `GET /auth/confirm`, `POST /auth/signout` | Supabase auth flows | `next` is restricted to same-site paths. |
| `GET /share/:token` | **public** Read-only report | Random 24-byte token, enforced expiry, no other project data. |

## Server actions (`src/server/actions`)

Every action returns `{ ok: true, data } | { ok: false, error }` with safe error messages.

- **auth** — signIn, signUp, requestPasswordReset, updatePassword, resendVerification, signInWithGoogle
- **projects** — preliminaryAssessment, createProject, addProjectMember, updateProjectMemberRole, removeProjectMember, updateProject, deleteProject, saveProblemDefinition, saveStageData, requestStageApproval, decideStageApproval, advanceStage, reopenStage, addComment, deleteComment
- **workspace** — upsertItem / deleteItem (whitelisted tables: evidence, root causes, solutions, tasks, risks, KPIs, measurements, tests, reviews), addFinding, saveAnalysis, setSolutionStatus, combineSolutions, updateTaskStatus, addDependency (cycle-checked), removeDependency, startNewCycle, messageFeedback, markNotificationsRead
- **ai** — applyRecommendation (human approval of AI proposals, optionally a subset), dismissRecommendation
- **decisions** — ensureProjectDecision, saveCriteria, saveScore, updateDecision, createDecision, approveDecision, reopenDecision, adviseDecision
- **reports** — createReport, saveReportEdits, finalizeReport, draftNarrative, setShareLink, deleteReport
- **org** — createOrganization, updateOrganization, create/update/deleteDepartment, inviteMember, revokeInvitation, changeMemberRole, removeMember, acceptInvitation
- **account** — updateProfile, updateNotificationPrefs, createTemplate, deleteTemplate
- **admin** (platform admins only) — updatePlan, updateSetting, setUserFlags, setSubscriptionPlan, updateSupportStatus

## Key database functions

`project_access(project)`, `can_view/can_edit/can_manage_project`, `org_role_of(org)`, `is_org_member(org)`, `is_platform_admin()`,
`effective_limits(user)`, `check_rate_limit(key, limit, window)`, `search_evidence(project, query)`, `accept_invitation(token)`,
`reassign_user_content(user)` (service role only).
