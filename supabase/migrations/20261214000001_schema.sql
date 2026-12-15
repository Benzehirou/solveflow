-- SolveFlow AI — core schema
-- Tenancy model: every project has an owner (profiles.id) and optionally an organization.
-- Authorization is enforced by Row Level Security (see 20261214000002_rls.sql).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type account_type as enum ('individual', 'organization');
create type org_role as enum ('org_admin', 'department_manager', 'project_manager', 'member');
create type project_role as enum ('manager', 'member', 'viewer');
create type project_status as enum ('draft', 'active', 'pending_approval', 'completed', 'archived');
create type priority_level as enum ('low', 'medium', 'high', 'critical');
create type approval_status as enum ('pending', 'approved', 'rejected');
create type reliability as enum ('unverified', 'low', 'medium', 'high', 'verified');
create type finding_status as enum ('confirmed_fact', 'evidence_supported', 'possible_explanation', 'unverified_hypothesis', 'missing_information');
create type solution_status as enum ('proposed', 'favorite', 'rejected', 'selected');
create type task_status as enum ('todo', 'in_progress', 'blocked', 'done');
create type recommendation_status as enum ('pending', 'applied', 'dismissed');
create type subscription_status as enum ('trialing', 'active', 'past_due', 'canceled', 'incomplete');

-- ---------------------------------------------------------------------------
-- Identity & organizations
-- ---------------------------------------------------------------------------
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null,
  job_title text,
  account_type account_type not null default 'individual',
  avatar_url text,
  is_platform_admin boolean not null default false,
  is_suspended boolean not null default false,
  notification_prefs jsonb not null default '{"email": true, "in_app": true, "deadlines": true, "approvals": true}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 200),
  logo_url text,
  settings jsonb not null default '{"require_stage_approval": true}',
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table departments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null,
  manager_id uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (organization_id, name)
);

create table organization_members (
  organization_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role org_role not null default 'member',
  department_id uuid references departments(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);
create index on organization_members (user_id);

create table invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  email text not null,
  role org_role not null default 'member',
  department_id uuid references departments(id) on delete set null,
  token text not null unique default encode(gen_random_bytes(24), 'hex'),
  invited_by uuid not null references profiles(id),
  accepted_at timestamptz,
  expires_at timestamptz not null default now() + interval '14 days',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Templates
-- ---------------------------------------------------------------------------
create table templates (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  name text not null,
  description text not null default '',
  category text not null default 'General',
  content jsonb not null default '{}',   -- {questions[], kpis[], tools[], data_collection[], root_cause_categories[], criteria[]}
  is_system boolean not null default false,
  owner_id uuid references profiles(id) on delete cascade,
  organization_id uuid references organizations(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------------
create table projects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('SF-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 8))),
  name text not null check (length(name) between 1 and 200),
  description text not null default '',
  owner_id uuid not null references profiles(id),
  organization_id uuid references organizations(id) on delete cascade,
  department_id uuid references departments(id) on delete set null,
  template_id uuid references templates(id) on delete set null,
  parent_project_id uuid references projects(id) on delete set null, -- new improvement cycle
  category text not null default 'General',
  priority priority_level not null default 'medium',
  status project_status not null default 'draft',
  current_stage smallint not null default 1 check (current_stage between 1 and 8),
  start_date date,
  target_date date,
  budget numeric(14,2),
  currency text not null default 'USD',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on projects (owner_id);
create index on projects (organization_id);
create index on projects (department_id);
create index on projects (status);

create table project_members (
  project_id uuid not null references projects(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role project_role not null default 'member',
  added_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index on project_members (user_id);

-- Stage I
create table problem_definitions (
  project_id uuid primary key references projects(id) on delete cascade,
  title text not null default '',
  description text not null default '',
  location text not null default '',
  started_on text not null default '',
  frequency text not null default '',
  people_affected text not null default '',
  business_impact text not null default '',
  current_performance text not null default '',
  desired_performance text not null default '',
  severity priority_level not null default 'medium',
  objectives text not null default '',
  scope text not null default '',
  assumptions text not null default '',
  previous_attempts text not null default '',
  constraints text not null default '',
  available_budget text not null default '',
  problem_statement text not null default '',
  updated_by uuid references profiles(id),
  updated_at timestamptz not null default now()
);

-- Generic per-stage record (free-form stage data, checklists, notes, completion)
create table stage_records (
  project_id uuid not null references projects(id) on delete cascade,
  stage smallint not null check (stage between 1 and 8),
  data jsonb not null default '{}',
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'awaiting_approval', 'approved')),
  completed_at timestamptz,
  updated_by uuid references profiles(id),
  updated_at timestamptz not null default now(),
  primary key (project_id, stage)
);

create table stage_approvals (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  stage smallint not null check (stage between 1 and 8),
  status approval_status not null default 'pending',
  requested_by uuid not null references profiles(id),
  decided_by uuid references profiles(id),
  note text,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index on stage_approvals (project_id, stage);

-- Stage II — evidence
create table data_sources (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  title text not null,
  kind text not null default 'manual' check (kind in ('manual', 'document', 'spreadsheet', 'image', 'observation', 'interview', 'survey', 'measurement')),
  source text not null default '',
  source_date date,
  description text not null default '',
  category text not null default 'General',
  reliability reliability not null default 'unverified',
  file_path text,            -- storage object path within the private bucket
  file_name text,
  mime_type text,
  size_bytes bigint,
  extracted_text text,       -- untrusted content
  summary text,
  processing_status text not null default 'none' check (processing_status in ('none', 'pending', 'processed', 'failed')),
  processing_error text,
  search tsvector generated always as (
    to_tsvector('english', coalesce(title,'') || ' ' || coalesce(description,'') || ' ' || coalesce(summary,'') || ' ' || left(coalesce(extracted_text,''), 200000))
  ) stored,
  uploaded_by uuid not null references profiles(id),
  created_at timestamptz not null default now()
);
create index on data_sources (project_id);
create index data_sources_search_idx on data_sources using gin (search);

create table data_findings (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  statement text not null,
  status finding_status not null default 'unverified_hypothesis',
  evidence_ids uuid[] not null default '{}',
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now()
);
create index on data_findings (project_id);

-- Stage III — analysis artefacts (five whys, fishbone, pareto, swot, process map, gap)
create table analyses (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  kind text not null check (kind in ('five_whys', 'fishbone', 'pareto', 'swot', 'process_map', 'gap', 'comparative', 'trend')),
  title text not null default '',
  data jsonb not null default '{}',
  created_by uuid not null references profiles(id),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on analyses (project_id, kind);

create table root_causes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  title text not null,
  description text not null default '',
  category text not null default 'Process',
  status finding_status not null default 'unverified_hypothesis',
  evidence_ids uuid[] not null default '{}',
  validation_notes text not null default '',
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now()
);
create index on root_causes (project_id);

-- Stage IV — solutions
create table solutions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  title text not null,
  category text not null default 'Operational improvement',
  explanation text not null default '',
  how_it_works text not null default '',
  root_cause_ids uuid[] not null default '{}',
  expected_benefits text not null default '',
  estimated_cost text not null default '',
  estimated_cost_value numeric(14,2),
  resources text not null default '',
  difficulty text not null default 'medium' check (difficulty in ('low', 'medium', 'high')),
  expected_time text not null default '',
  risks text not null default '',
  limitations text not null default '',
  dependencies text not null default '',
  success_measures text not null default '',
  status solution_status not null default 'proposed',
  combined_from uuid[] not null default '{}',
  ai_generated boolean not null default false,
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on solutions (project_id);

-- Stage V / Decision Center
create table decisions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects(id) on delete cascade,      -- null = standalone decision
  organization_id uuid references organizations(id) on delete cascade,
  owner_id uuid not null references profiles(id),
  title text not null,
  context text not null default '',
  criteria jsonb not null default '[{"key":"effectiveness","label":"Expected effectiveness","weight":30,"direction":"benefit"},{"key":"cost","label":"Cost","weight":20,"direction":"cost"},{"key":"feasibility","label":"Feasibility","weight":20,"direction":"benefit"},{"key":"time","label":"Implementation time","weight":15,"direction":"cost"},{"key":"risk","label":"Risk","weight":15,"direction":"cost"}]',
  options jsonb not null default '[]',        -- standalone decisions: [{id,title,description,cost,benefit,pros,cons,risks}]
  assumptions text not null default '',
  stakeholder_opinions jsonb not null default '[]', -- [{name, opinion, stance}]
  scenarios jsonb not null default '[]',
  ai_recommendation text,
  selected_option_id text,                    -- solution id (project) or option id (standalone)
  justification text not null default '',
  status approval_status not null default 'pending',
  approved_by uuid references profiles(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on decisions (project_id);
create index on decisions (owner_id);
create unique index decisions_one_per_project on decisions (project_id) where project_id is not null;

create table solution_scores (
  decision_id uuid not null references decisions(id) on delete cascade,
  option_id text not null,                   -- solution uuid as text, or standalone option id
  criterion_key text not null,
  score smallint not null check (score between 1 and 5),
  rationale text not null default '',
  scored_by uuid references profiles(id),
  updated_at timestamptz not null default now(),
  primary key (decision_id, option_id, criterion_key)
);

-- Stage VI — planning
create table implementation_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  parent_id uuid references implementation_tasks(id) on delete cascade,
  title text not null,
  description text not null default '',
  assignee_id uuid references profiles(id) on delete set null,
  manager_id uuid references profiles(id) on delete set null,
  start_date date,
  due_date date,
  is_milestone boolean not null default false,
  status task_status not null default 'todo',
  progress smallint not null default 0 check (progress between 0 and 100),
  budget numeric(14,2),
  actual_cost numeric(14,2),
  hours_logged numeric(8,2) not null default 0,
  resources text not null default '',
  expected_outcome text not null default '',
  sort_order int not null default 0,
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (due_date is null or start_date is null or due_date >= start_date)
);
create index on implementation_tasks (project_id);
create index on implementation_tasks (assignee_id);

create table task_dependencies (
  task_id uuid not null references implementation_tasks(id) on delete cascade,
  depends_on_id uuid not null references implementation_tasks(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  primary key (task_id, depends_on_id),
  check (task_id <> depends_on_id)
);

create table risks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  title text not null,
  description text not null default '',
  likelihood smallint not null default 3 check (likelihood between 1 and 5),
  impact smallint not null default 3 check (impact between 1 and 5),
  mitigation text not null default '',
  contingency text not null default '',
  owner_id uuid references profiles(id) on delete set null,
  status text not null default 'open' check (status in ('open', 'mitigated', 'occurred', 'closed')),
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now()
);
create index on risks (project_id);

create table kpis (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  name text not null,
  unit text not null default '',
  direction text not null default 'increase' check (direction in ('increase', 'decrease')),
  baseline numeric,
  target numeric,
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now()
);
create index on kpis (project_id);

create table kpi_measurements (
  id uuid primary key default gen_random_uuid(),
  kpi_id uuid not null references kpis(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  measured_on date not null,
  value numeric not null,
  phase text not null default 'after' check (phase in ('before', 'during', 'after')),
  note text not null default '',
  source_id uuid references data_sources(id) on delete set null,
  recorded_by uuid not null references profiles(id),
  created_at timestamptz not null default now()
);
create index on kpi_measurements (kpi_id, measured_on);

-- Stage VII
create table test_results (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  name text not null,
  method text not null default '',
  expected text not null default '',
  actual text not null default '',
  outcome text not null default 'pending' check (outcome in ('pending', 'passed', 'failed', 'inconclusive')),
  tested_on date,
  evidence_ids uuid[] not null default '{}',
  notes text not null default '',
  recorded_by uuid not null references profiles(id),
  created_at timestamptz not null default now()
);
create index on test_results (project_id);

-- Stage VIII
create table improvement_reviews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  review_date date not null default current_date,
  summary text not null default '',
  kpi_status text not null default 'on_track' check (kpi_status in ('on_track', 'at_risk', 'deteriorating', 'improved')),
  lessons_learned text not null default '',
  preventive_actions text not null default '',
  opportunities text not null default '',
  next_review_date date,
  reviewed_by uuid not null references profiles(id),
  created_at timestamptz not null default now()
);
create index on improvement_reviews (project_id);

-- ---------------------------------------------------------------------------
-- AI
-- ---------------------------------------------------------------------------
create table ai_conversations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  stage smallint not null check (stage between 1 and 8),
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  unique (project_id, stage)
);

create table ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references ai_conversations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  structured jsonb,          -- validated structured output (assistant)
  workflow text,
  author_id uuid references profiles(id),
  feedback smallint check (feedback in (-1, 1)),
  model text,
  input_tokens int,
  output_tokens int,
  created_at timestamptz not null default now()
);
create index on ai_messages (conversation_id, created_at);

create table ai_recommendations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  message_id uuid references ai_messages(id) on delete set null,
  stage smallint not null check (stage between 1 and 8),
  kind text not null,        -- problem_statement | data_requests | five_whys | fishbone | root_causes | solutions | scores | tasks | risks | kpis | assessment | improvements
  payload jsonb not null,
  status recommendation_status not null default 'pending',
  decided_by uuid references profiles(id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index on ai_recommendations (project_id, status);

-- ---------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------
create table reports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  title text not null,
  format text not null default 'detailed' check (format in ('executive', 'detailed', 'management', 'implementation', 'root_cause', 'continuous_improvement')),
  branding jsonb not null default '{}',  -- {company_name, logo_url, author}
  share_token text unique,
  share_expires_at timestamptz,
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on reports (project_id);

create table report_versions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references reports(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  version int not null,
  content jsonb not null,               -- assembled sections + user edits
  is_final boolean not null default false,
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  unique (report_id, version)
);

-- ---------------------------------------------------------------------------
-- Collaboration, notifications, logging
-- ---------------------------------------------------------------------------
create table comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  stage smallint check (stage between 1 and 8),
  entity_type text,
  entity_id uuid,
  body text not null check (length(body) between 1 and 5000),
  mentions uuid[] not null default '{}',
  author_id uuid not null references profiles(id),
  created_at timestamptz not null default now()
);
create index on comments (project_id, created_at);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on notifications (user_id, read_at, created_at desc);

create table activity_logs (
  id bigint generated always as identity primary key,
  project_id uuid references projects(id) on delete cascade,
  organization_id uuid references organizations(id) on delete cascade,
  actor_id uuid references profiles(id) on delete set null,
  action text not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on activity_logs (project_id, created_at desc);

create table audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  table_name text,
  record_id text,
  organization_id uuid,
  project_id uuid,
  old_data jsonb,
  new_data jsonb,
  ip text,
  created_at timestamptz not null default now()
);
create index on audit_logs (created_at desc);
create index on audit_logs (project_id);

create table record_versions (
  id bigint generated always as identity primary key,
  project_id uuid not null references projects(id) on delete cascade,
  table_name text not null,
  record_key text not null,
  data jsonb not null,
  changed_by uuid,
  created_at timestamptz not null default now()
);
create index on record_versions (project_id, table_name, created_at desc);

-- ---------------------------------------------------------------------------
-- Billing & platform
-- ---------------------------------------------------------------------------
create table plans (
  id text primary key,                    -- free | professional | business | enterprise
  name text not null,
  description text not null default '',
  price_monthly_cents int,                -- null = contact sales
  stripe_price_id text,
  limits jsonb not null,                  -- {active_projects, ai_requests_per_month, storage_mb, members, file_upload_mb}
  features jsonb not null default '[]',
  is_public boolean not null default true,
  sort_order int not null default 0
);

create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade,
  organization_id uuid references organizations(id) on delete cascade,
  plan_id text not null references plans(id),
  status subscription_status not null default 'active',
  stripe_customer_id text,
  stripe_subscription_id text unique,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  custom_limits jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((user_id is not null) <> (organization_id is not null))
);
create unique index subscriptions_user_uq on subscriptions (user_id) where user_id is not null;
create unique index subscriptions_org_uq on subscriptions (organization_id) where organization_id is not null;

create table usage_records (
  id bigint generated always as identity primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  organization_id uuid references organizations(id) on delete set null,
  project_id uuid references projects(id) on delete set null,
  metric text not null check (metric in ('ai_request', 'ai_tokens', 'storage_bytes', 'report_export')),
  quantity bigint not null default 1,
  meta jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on usage_records (user_id, metric, created_at);

create table rate_limits (
  key text not null,
  window_start timestamptz not null,
  count int not null default 0,
  primary key (key, window_start)
);

create table platform_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references profiles(id),
  updated_at timestamptz not null default now()
);

create table support_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete set null,
  email text not null,
  name text not null default '',
  subject text not null,
  message text not null,
  status text not null default 'open' check (status in ('open', 'in_progress', 'closed')),
  created_at timestamptz not null default now()
);

create table processed_webhook_events (
  id text primary key,
  type text not null,
  processed_at timestamptz not null default now()
);

create table error_events (
  id bigint generated always as identity primary key,
  source text not null,
  message text not null,
  context jsonb not null default '{}',
  created_at timestamptz not null default now()
);
