-- All SolveFlow migrations in one file. Paste into Supabase → SQL Editor → Run (once, on a new project).

-- ===== 20261214000001_schema.sql =====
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

-- ===== 20261214000002_functions_rls.sql =====
-- SolveFlow AI — authorization helpers, triggers and Row Level Security.
-- Principle: the browser only ever holds the anon key + user JWT. Every row is
-- protected here; server code re-checks permissions, but RLS is the last line.

-- ---------------------------------------------------------------------------
-- Authorization helpers (SECURITY DEFINER to avoid RLS recursion)
-- ---------------------------------------------------------------------------
create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_platform_admin and not is_suspended from profiles where id = auth.uid()), false);
$$;

create or replace function public.org_role_of(p_org uuid) returns org_role
language sql stable security definer set search_path = public as $$
  select role from organization_members where organization_id = p_org and user_id = auth.uid();
$$;

create or replace function public.is_org_member(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from organization_members where organization_id = p_org and user_id = auth.uid());
$$;

create or replace function public.shares_org_with(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from organization_members a join organization_members b using (organization_id)
    where a.user_id = auth.uid() and b.user_id = p_user
  );
$$;

-- Returns 'manage' | 'edit' | 'view' | null for the current user on a project.
create or replace function public.project_access(p_project uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_proj projects%rowtype;
  v_member project_role;
  v_org_role org_role;
  v_member_dept uuid;
begin
  if v_uid is null then return null; end if;
  if exists (select 1 from profiles where id = v_uid and is_suspended) then return null; end if;
  select * into v_proj from projects where id = p_project;
  if not found then return null; end if;
  if v_proj.owner_id = v_uid then return 'manage'; end if;

  select role into v_member from project_members where project_id = p_project and user_id = v_uid;
  if v_member = 'manager' then return 'manage'; end if;

  if v_proj.organization_id is not null then
    select role, department_id into v_org_role, v_member_dept
      from organization_members where organization_id = v_proj.organization_id and user_id = v_uid;
    if v_org_role = 'org_admin' then return 'manage'; end if;
    if v_member = 'member' then return 'edit'; end if;
    if v_member = 'viewer' then return 'view'; end if;
    if v_org_role = 'department_manager' and v_proj.department_id is not null and (
         v_member_dept = v_proj.department_id
         or exists (select 1 from departments d where d.id = v_proj.department_id and d.manager_id = v_uid)
       ) then
      return 'view';
    end if;
    return null;
  end if;

  if v_member = 'member' then return 'edit'; end if;
  if v_member = 'viewer' then return 'view'; end if;
  return null;
end;
$$;

create or replace function public.can_view_project(p uuid) returns boolean
language sql stable security definer set search_path = public as $$ select public.project_access(p) is not null; $$;
create or replace function public.can_edit_project(p uuid) returns boolean
language sql stable security definer set search_path = public as $$ select public.project_access(p) in ('edit', 'manage'); $$;
create or replace function public.can_manage_project(p uuid) returns boolean
language sql stable security definer set search_path = public as $$ select public.project_access(p) = 'manage'; $$;

-- Effective plan limits for a user (organization subscription wins if the user belongs to one).
create or replace function public.effective_limits(p_user uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with s as (
    select coalesce(sub.custom_limits, pl.limits) as limits, 1 as pri
      from subscriptions sub join plans pl on pl.id = sub.plan_id
      join organization_members om on om.organization_id = sub.organization_id
     where om.user_id = p_user and sub.status in ('active', 'trialing')
    union all
    select coalesce(sub.custom_limits, pl.limits), 2
      from subscriptions sub join plans pl on pl.id = sub.plan_id
     where sub.user_id = p_user and sub.status in ('active', 'trialing')
    union all
    select limits, 3 from plans where id = 'free'
  )
  select limits from s order by pri limit 1;
$$;

-- Fixed-window rate limiter usable from server code (service role or user).
create or replace function public.check_rate_limit(p_key text, p_limit int, p_window_seconds int)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_count int;
begin
  insert into rate_limits (key, window_start, count) values (p_key, v_window, 1)
  on conflict (key, window_start) do update set count = rate_limits.count + 1
  returning count into v_count;
  delete from rate_limits where window_start < now() - interval '1 day';
  return v_count <= p_limit;
end;
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end; $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','organizations','projects','problem_definitions','stage_records','solutions','decisions','implementation_tasks','reports','subscriptions','analyses']
  loop
    execute format('create trigger %I_touch before update on %I for each row execute function public.touch_updated_at()', t, t);
  end loop;
end $$;

-- New auth user -> profile (+ optional organization)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_org uuid;
  v_type account_type := coalesce(nullif(new.raw_user_meta_data->>'account_type', ''), 'individual')::account_type;
begin
  insert into profiles (id, email, full_name, job_title, account_type)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', ''), nullif(new.raw_user_meta_data->>'job_title', ''), v_type);

  if v_type = 'organization' and coalesce(new.raw_user_meta_data->>'organization_name', '') <> '' then
    insert into organizations (name, created_by) values (left(new.raw_user_meta_data->>'organization_name', 200), new.id)
    returning id into v_org;
    insert into subscriptions (organization_id, plan_id, status) values (v_org, 'free', 'active');
  else
    insert into subscriptions (user_id, plan_id, status) values (new.id, 'free', 'active');
  end if;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Creator of an organization becomes its administrator.
create or replace function public.handle_new_org() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into organization_members (organization_id, user_id, role) values (new.id, new.created_by, 'org_admin')
  on conflict do nothing;
  return new;
end; $$;
create trigger on_org_created after insert on organizations for each row execute function public.handle_new_org();

-- Prevent users escalating their own privileges through profile updates.
create or replace function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.is_platform_admin is distinct from old.is_platform_admin or new.is_suspended is distinct from old.is_suspended)
     and coalesce(auth.role(), '') <> 'service_role' and not public.is_platform_admin() then
    raise exception 'insufficient_privilege: cannot change admin or suspension flags';
  end if;
  if new.email is distinct from old.email and coalesce(auth.role(), '') <> 'service_role' then
    new.email := old.email; -- email is managed by Supabase Auth
  end if;
  return new;
end; $$;
create trigger profiles_guard before update on profiles for each row execute function public.guard_profile_update();

-- Project bootstrap: stage records, problem definition, plan-limit enforcement.
create or replace function public.enforce_project_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_limit int; v_count int;
begin
  if coalesce(auth.role(), '') = 'service_role' then return new; end if;
  v_limit := (public.effective_limits(new.owner_id)->>'active_projects')::int;
  if v_limit is null or v_limit < 0 then return new; end if;
  select count(*) into v_count from projects where owner_id = new.owner_id and status in ('draft','active','pending_approval');
  if v_count >= v_limit then
    raise exception 'plan_limit: active project limit (%) reached for your plan', v_limit using errcode = 'P0001';
  end if;
  return new;
end; $$;
create trigger projects_limit before insert on projects for each row execute function public.enforce_project_limit();

create or replace function public.handle_new_project() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into problem_definitions (project_id, updated_by) values (new.id, new.owner_id);
  insert into stage_records (project_id, stage, status)
    select new.id, s, case when s = 1 then 'in_progress' else 'not_started' end from generate_series(1, 8) s;
  insert into activity_logs (project_id, organization_id, actor_id, action, details)
    values (new.id, new.organization_id, new.owner_id, 'project.created', jsonb_build_object('name', new.name));
  return new;
end; $$;
create trigger on_project_created after insert on projects for each row execute function public.handle_new_project();

-- Stage transitions may only move forward one stage at a time unless the prior stage is approved,
-- and only project managers can change current_stage (also enforced by the projects update policy).
create or replace function public.guard_stage_transition() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_req boolean; v_status text;
begin
  if new.current_stage is distinct from old.current_stage and new.current_stage > old.current_stage then
    select coalesce((o.settings->>'require_stage_approval')::boolean, true) into v_req
      from organizations o where o.id = new.organization_id;
    v_req := coalesce(v_req, false);
    if new.current_stage - old.current_stage > 1 then
      raise exception 'stage_transition: stages must be completed in sequence';
    end if;
    select status into v_status from stage_records where project_id = new.id and stage = old.current_stage;
    if v_req and v_status <> 'approved' then
      raise exception 'stage_transition: stage % must be approved before advancing', old.current_stage;
    end if;
  end if;
  return new;
end; $$;
create trigger projects_stage_guard before update on projects for each row execute function public.guard_stage_transition();

-- Decisions: only an authorized human (project manager / owner) can approve.
create or replace function public.guard_decision_approval() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    if coalesce(auth.role(), '') = 'service_role' then
      raise exception 'decision_approval: approvals must be made by an authenticated user';
    end if;
    if new.project_id is not null and not public.can_manage_project(new.project_id) then
      raise exception 'decision_approval: only project managers can approve decisions';
    end if;
    if new.project_id is null and new.owner_id <> auth.uid()
       and not (new.organization_id is not null and public.org_role_of(new.organization_id) = 'org_admin') then
      raise exception 'decision_approval: not authorized';
    end if;
    if new.selected_option_id is null then
      raise exception 'decision_approval: select an option before approving';
    end if;
    new.approved_by := auth.uid();
    new.approved_at := now();
  end if;
  return new;
end; $$;
create trigger decisions_guard before update on decisions for each row execute function public.guard_decision_approval();

-- Version history for auto-saved records.
create or replace function public.capture_version() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_key text;
begin
  v_key := case tg_table_name
    when 'problem_definitions' then old.project_id::text
    when 'stage_records' then old.project_id::text || ':' || (to_jsonb(old)->>'stage')
    else to_jsonb(old)->>'id' end;
  insert into record_versions (project_id, table_name, record_key, data, changed_by)
  values (old.project_id, tg_table_name, v_key, to_jsonb(old), auth.uid());
  return new;
end; $$;
create trigger problem_definitions_version after update on problem_definitions for each row execute function public.capture_version();
create trigger stage_records_version after update on stage_records for each row when (old.data is distinct from new.data) execute function public.capture_version();
create trigger solutions_version after update on solutions for each row execute function public.capture_version();
create trigger analyses_version after update on analyses for each row execute function public.capture_version();

-- Audit trail for security-relevant tables.
create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
        v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
        v_row jsonb := coalesce(v_new, v_old);
begin
  insert into audit_logs (actor_id, action, table_name, record_id, organization_id, project_id, old_data, new_data)
  values (auth.uid(), lower(tg_op), tg_table_name,
          coalesce(v_row->>'id', v_row->>'project_id', v_row->>'organization_id'),
          nullif(v_row->>'organization_id', '')::uuid,
          case when tg_table_name = 'projects' then (v_row->>'id')::uuid else nullif(v_row->>'project_id', '')::uuid end,
          v_old, v_new);
  return coalesce(new, old);
end; $$;
do $$
declare t text;
begin
  foreach t in array array['projects','project_members','stage_approvals','decisions','organization_members','subscriptions','reports','invitations','departments']
  loop
    execute format('create trigger %I_audit after insert or update or delete on %I for each row execute function public.audit_row()', t, t);
  end loop;
end $$;

-- Notifications produced by the database (cannot be forged by clients).
create or replace function public.notify_task_assignment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.assignee_id is not null and new.assignee_id is distinct from coalesce(old.assignee_id, '00000000-0000-0000-0000-000000000000'::uuid)
     and new.assignee_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid) then
    insert into notifications (user_id, kind, title, body, link)
    values (new.assignee_id, 'task_assigned', 'New task assigned: ' || left(new.title, 120),
            coalesce('Due ' || new.due_date::text, ''), '/app/projects/' || new.project_id || '?stage=6');
  end if;
  return new;
end; $$;
create trigger tasks_notify after insert or update of assignee_id on implementation_tasks for each row execute function public.notify_task_assignment();

create or replace function public.notify_approval_request() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_proj projects%rowtype;
begin
  select * into v_proj from projects where id = new.project_id;
  if tg_op = 'INSERT' then
    insert into notifications (user_id, kind, title, body, link)
    select distinct u, 'approval_requested', 'Approval requested: Stage ' || new.stage || ' of ' || v_proj.name, coalesce(new.note, ''),
           '/app/projects/' || new.project_id || '?stage=' || new.stage
      from (select v_proj.owner_id as u union select user_id from project_members where project_id = new.project_id and role = 'manager') m
     where u <> new.requested_by;
  elsif new.status <> old.status then
    insert into notifications (user_id, kind, title, body, link)
    values (new.requested_by, 'approval_' || new.status::text, 'Stage ' || new.stage || ' ' || new.status::text || ': ' || v_proj.name,
            coalesce(new.note, ''), '/app/projects/' || new.project_id || '?stage=' || new.stage);
  end if;
  return new;
end; $$;
create trigger approvals_notify after insert or update on stage_approvals for each row execute function public.notify_approval_request();

create or replace function public.notify_mentions() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text; v_user uuid;
begin
  select coalesce(nullif(full_name, ''), email) into v_name from profiles where id = new.author_id;
  foreach v_user in array new.mentions loop
    if v_user <> new.author_id and exists (
      select 1 from projects p where p.id = new.project_id and (p.owner_id = v_user
        or exists (select 1 from project_members pm where pm.project_id = p.id and pm.user_id = v_user)
        or exists (select 1 from organization_members om where om.organization_id = p.organization_id and om.user_id = v_user and om.role = 'org_admin'))
    ) then
      insert into notifications (user_id, kind, title, body, link)
      values (v_user, 'mention', v_name || ' mentioned you', left(new.body, 280),
              '/app/projects/' || new.project_id || coalesce('?stage=' || new.stage, ''));
    end if;
  end loop;
  return new;
end; $$;
create trigger comments_notify after insert on comments for each row execute function public.notify_mentions();

create or replace function public.notify_project_member_added() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  select name into v_name from projects where id = new.project_id;
  if new.user_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid) then
    insert into notifications (user_id, kind, title, body, link)
    values (new.user_id, 'project_invite', 'You were added to ' || v_name, 'Role: ' || new.role::text, '/app/projects/' || new.project_id);
  end if;
  return new;
end; $$;
create trigger project_members_notify after insert on project_members for each row execute function public.notify_project_member_added();

-- Accept an organization invitation (email must match the signed-in user).
create or replace function public.accept_invitation(p_token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_inv invitations%rowtype; v_email text;
begin
  select email into v_email from auth.users where id = auth.uid();
  select * into v_inv from invitations where token = p_token and accepted_at is null and expires_at > now();
  if not found then raise exception 'invitation_invalid'; end if;
  if lower(v_inv.email) <> lower(v_email) then raise exception 'invitation_email_mismatch'; end if;
  insert into organization_members (organization_id, user_id, role, department_id)
  values (v_inv.organization_id, auth.uid(), v_inv.role, v_inv.department_id)
  on conflict (organization_id, user_id) do update set role = excluded.role, department_id = excluded.department_id;
  update invitations set accepted_at = now() where id = v_inv.id;
  return v_inv.organization_id;
end; $$;

-- Evidence search scoped to one project (RLS still applies through the caller).
create or replace function public.search_evidence(p_project uuid, p_query text, p_limit int default 8)
returns table (id uuid, title text, category text, reliability reliability, summary text, excerpt text, rank real)
language sql stable security invoker set search_path = public as $$
  select d.id, d.title, d.category, d.reliability, d.summary,
         left(coalesce(d.extracted_text, d.description), 1500) as excerpt,
         ts_rank(d.search, websearch_to_tsquery('english', p_query)) as rank
    from data_sources d
   where d.project_id = p_project
     and (p_query = '' or d.search @@ websearch_to_tsquery('english', p_query))
   order by rank desc, d.created_at desc
   limit p_limit;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table profiles enable row level security;
alter table organizations enable row level security;
alter table departments enable row level security;
alter table organization_members enable row level security;
alter table invitations enable row level security;
alter table templates enable row level security;
alter table projects enable row level security;
alter table project_members enable row level security;
alter table problem_definitions enable row level security;
alter table stage_records enable row level security;
alter table stage_approvals enable row level security;
alter table data_sources enable row level security;
alter table data_findings enable row level security;
alter table analyses enable row level security;
alter table root_causes enable row level security;
alter table solutions enable row level security;
alter table decisions enable row level security;
alter table solution_scores enable row level security;
alter table implementation_tasks enable row level security;
alter table task_dependencies enable row level security;
alter table risks enable row level security;
alter table kpis enable row level security;
alter table kpi_measurements enable row level security;
alter table test_results enable row level security;
alter table improvement_reviews enable row level security;
alter table ai_conversations enable row level security;
alter table ai_messages enable row level security;
alter table ai_recommendations enable row level security;
alter table reports enable row level security;
alter table report_versions enable row level security;
alter table comments enable row level security;
alter table notifications enable row level security;
alter table activity_logs enable row level security;
alter table audit_logs enable row level security;
alter table record_versions enable row level security;
alter table plans enable row level security;
alter table subscriptions enable row level security;
alter table usage_records enable row level security;
alter table rate_limits enable row level security;
alter table platform_settings enable row level security;
alter table support_requests enable row level security;
alter table processed_webhook_events enable row level security;
alter table error_events enable row level security;

-- Profiles
create policy profiles_select on profiles for select using (
  id = auth.uid() or public.shares_org_with(id) or public.is_platform_admin()
  or exists (select 1 from project_members a join project_members b using (project_id) where a.user_id = auth.uid() and b.user_id = profiles.id)
  or exists (select 1 from projects p join project_members pm on pm.project_id = p.id
             where (p.owner_id = auth.uid() and pm.user_id = profiles.id) or (p.owner_id = profiles.id and pm.user_id = auth.uid()))
);
create policy profiles_update on profiles for update using (id = auth.uid() or public.is_platform_admin());

-- Organizations
create policy org_select on organizations for select using (public.is_org_member(id) or public.is_platform_admin());
create policy org_insert on organizations for insert with check (created_by = auth.uid());
create policy org_update on organizations for update using (public.org_role_of(id) = 'org_admin');
create policy org_delete on organizations for delete using (public.org_role_of(id) = 'org_admin');

create policy dept_select on departments for select using (public.is_org_member(organization_id));
create policy dept_write on departments for all using (public.org_role_of(organization_id) = 'org_admin')
  with check (public.org_role_of(organization_id) = 'org_admin');

create policy orgm_select on organization_members for select using (public.is_org_member(organization_id) or public.is_platform_admin());
create policy orgm_write on organization_members for all using (public.org_role_of(organization_id) = 'org_admin')
  with check (public.org_role_of(organization_id) = 'org_admin');
create policy orgm_leave on organization_members for delete using (user_id = auth.uid());

create policy inv_select on invitations for select using (public.org_role_of(organization_id) = 'org_admin');
create policy inv_write on invitations for all using (public.org_role_of(organization_id) = 'org_admin')
  with check (public.org_role_of(organization_id) = 'org_admin' and invited_by = auth.uid());

-- Templates
create policy tpl_select on templates for select using (
  is_system or owner_id = auth.uid() or (organization_id is not null and public.is_org_member(organization_id)));
create policy tpl_insert on templates for insert with check (not is_system and owner_id = auth.uid()
  and (organization_id is null or public.is_org_member(organization_id)));
create policy tpl_update on templates for update using (not is_system and owner_id = auth.uid());
create policy tpl_delete on templates for delete using (not is_system and owner_id = auth.uid());

-- Projects
create policy proj_select on projects for select using (public.can_view_project(id));
create policy proj_insert on projects for insert with check (
  owner_id = auth.uid() and (organization_id is null or public.is_org_member(organization_id)));
create policy proj_update on projects for update using (public.can_manage_project(id)) with check (public.can_manage_project(id));
create policy proj_delete on projects for delete using (owner_id = auth.uid() or public.org_role_of(organization_id) = 'org_admin');

create policy pm_select on project_members for select using (public.can_view_project(project_id));
create policy pm_write on project_members for all using (public.can_manage_project(project_id))
  with check (public.can_manage_project(project_id));

-- Child tables: view = read, edit = write
do $$
declare t text;
begin
  foreach t in array array['problem_definitions','stage_records','data_sources','data_findings','analyses','root_causes','solutions',
                           'implementation_tasks','task_dependencies','risks','kpis','kpi_measurements','test_results','improvement_reviews',
                           'ai_conversations','ai_recommendations','reports','report_versions']
  loop
    execute format('create policy %I_select on %I for select using (public.can_view_project(project_id))', t, t);
    execute format('create policy %I_insert on %I for insert with check (public.can_edit_project(project_id))', t, t);
    execute format('create policy %I_update on %I for update using (public.can_edit_project(project_id)) with check (public.can_edit_project(project_id))', t, t);
    execute format('create policy %I_delete on %I for delete using (public.can_edit_project(project_id))', t, t);
  end loop;
end $$;

-- Stage approval status on stage_records can only be set to 'approved' by managers.
create or replace function public.guard_stage_record() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' and not public.can_manage_project(new.project_id) then
    raise exception 'stage_approval: only project managers can approve a stage';
  end if;
  return new;
end; $$;
create trigger stage_records_guard before update on stage_records for each row execute function public.guard_stage_record();

create policy sa_select on stage_approvals for select using (public.can_view_project(project_id));
create policy sa_insert on stage_approvals for insert with check (
  public.can_edit_project(project_id) and requested_by = auth.uid() and status = 'pending');
create policy sa_update on stage_approvals for update using (public.can_manage_project(project_id));

create policy ai_msg_select on ai_messages for select using (public.can_view_project(project_id));
create policy ai_msg_insert on ai_messages for insert with check (public.can_edit_project(project_id));
create policy ai_msg_update on ai_messages for update using (public.can_edit_project(project_id));

-- Decisions
create policy dec_select on decisions for select using (
  (project_id is not null and public.can_view_project(project_id))
  or (project_id is null and (owner_id = auth.uid()
      or (organization_id is not null and public.org_role_of(organization_id) in ('org_admin', 'department_manager')))));
create policy dec_insert on decisions for insert with check (
  owner_id = auth.uid() and (project_id is null or public.can_edit_project(project_id))
  and (organization_id is null or public.is_org_member(organization_id)));
create policy dec_update on decisions for update using (
  (project_id is not null and public.can_edit_project(project_id))
  or (project_id is null and (owner_id = auth.uid() or (organization_id is not null and public.org_role_of(organization_id) = 'org_admin'))));
create policy dec_delete on decisions for delete using (owner_id = auth.uid() and status <> 'approved');

create policy score_all on solution_scores for all using (
  exists (select 1 from decisions d where d.id = decision_id and (
    (d.project_id is not null and public.can_edit_project(d.project_id)) or (d.project_id is null and d.owner_id = auth.uid()))))
  with check (exists (select 1 from decisions d where d.id = decision_id and d.status <> 'approved' and (
    (d.project_id is not null and public.can_edit_project(d.project_id)) or (d.project_id is null and d.owner_id = auth.uid()))));
create policy score_view on solution_scores for select using (
  exists (select 1 from decisions d where d.id = decision_id));  -- decisions RLS applies inside the subquery

-- Comments
create policy com_select on comments for select using (public.can_view_project(project_id));
create policy com_insert on comments for insert with check (public.can_view_project(project_id) and author_id = auth.uid());
create policy com_delete on comments for delete using (author_id = auth.uid());

-- Notifications (rows are created by triggers or the server; users read/mark their own)
create policy notif_select on notifications for select using (user_id = auth.uid());
create policy notif_update on notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notif_delete on notifications for delete using (user_id = auth.uid());

-- Logs
create policy act_select on activity_logs for select using (
  (project_id is not null and public.can_view_project(project_id))
  or (project_id is null and organization_id is not null and public.org_role_of(organization_id) = 'org_admin'));
create policy act_insert on activity_logs for insert with check (
  actor_id = auth.uid() and (project_id is null or public.can_view_project(project_id)));
create policy audit_select on audit_logs for select using (
  public.is_platform_admin() or (organization_id is not null and public.org_role_of(organization_id) = 'org_admin'));
create policy versions_select on record_versions for select using (public.can_view_project(project_id));

-- Billing / platform
create policy plans_select on plans for select using (true);
create policy plans_admin on plans for all using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy subs_select on subscriptions for select using (
  user_id = auth.uid() or (organization_id is not null and public.is_org_member(organization_id)) or public.is_platform_admin());
create policy subs_admin on subscriptions for update using (public.is_platform_admin());
create policy usage_select on usage_records for select using (user_id = auth.uid() or public.is_platform_admin());
create policy settings_select on platform_settings for select using (public.is_platform_admin());
create policy settings_admin on platform_settings for all using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy support_insert on support_requests for insert with check (user_id is null or user_id = auth.uid());
create policy support_select on support_requests for select using (user_id = auth.uid() or public.is_platform_admin());
create policy support_update on support_requests for update using (public.is_platform_admin());
create policy errors_select on error_events for select using (public.is_platform_admin());
-- rate_limits, processed_webhook_events: no policies => service role only.

grant execute on function public.check_rate_limit(text, int, int) to authenticated;
revoke execute on function public.check_rate_limit(text, int, int) from anon;

-- ===== 20261214000003_storage_plans.sql =====
-- Private storage, subscription plans and platform defaults (production configuration, not sample data).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('evidence', 'evidence', false, 26214400, array[
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv', 'text/plain', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('branding', 'branding', false, 2097152, array['image/png', 'image/jpeg', 'image/svg+xml'])
on conflict (id) do nothing;

-- Object paths: evidence/{project_id}/{uuid}-{filename}
create policy evidence_read on storage.objects for select to authenticated
  using (bucket_id = 'evidence' and public.can_view_project(((storage.foldername(name))[1])::uuid));
create policy evidence_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'evidence' and public.can_edit_project(((storage.foldername(name))[1])::uuid));
create policy evidence_delete on storage.objects for delete to authenticated
  using (bucket_id = 'evidence' and public.can_edit_project(((storage.foldername(name))[1])::uuid));

-- Object paths: branding/{organization_id|user_id}/logo.ext
create policy branding_read on storage.objects for select to authenticated
  using (bucket_id = 'branding' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_org_member(((storage.foldername(name))[1])::uuid)));
create policy branding_write on storage.objects for insert to authenticated
  with check (bucket_id = 'branding' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.org_role_of(((storage.foldername(name))[1])::uuid) = 'org_admin'));

insert into plans (id, name, description, price_monthly_cents, limits, features, sort_order) values
('free', 'Free', 'For individuals exploring structured problem solving.', 0,
 '{"active_projects": 1, "ai_requests_per_month": 40, "storage_mb": 50, "members": 1, "file_upload_mb": 5}',
 '["One active project", "Limited AI assistance", "Basic analysis tools", "Basic reports"]', 1),
('professional', 'Professional', 'For managers, consultants and analysts.', 2900,
 '{"active_projects": 15, "ai_requests_per_month": 600, "storage_mb": 2048, "members": 1, "file_upload_mb": 25}',
 '["Multiple projects", "Advanced AI analysis", "Document uploads & extraction", "Advanced analytical tools", "Detailed PDF & Word reports"]', 2),
('business', 'Business', 'For teams solving problems together.', 9900,
 '{"active_projects": 100, "ai_requests_per_month": 3000, "storage_mb": 20480, "members": 25, "file_upload_mb": 25}',
 '["Everything in Professional", "Team members & shared workspaces", "Stage approvals", "Executive dashboards", "Advanced reporting"]', 3),
('enterprise', 'Enterprise', 'Custom limits, permissions and support.', null,
 '{"active_projects": -1, "ai_requests_per_month": -1, "storage_mb": -1, "members": -1, "file_upload_mb": 25}',
 '["Custom user limits", "Advanced permissions", "Custom workflows", "Enterprise reporting", "Integrations", "Custom support"]', 4)
on conflict (id) do nothing;

insert into platform_settings (key, value) values
('ai', '{"model": "gpt-5-mini", "report_model": "gpt-5-mini", "enabled": true, "max_output_tokens": 4000}'),
('registration', '{"open": true, "google_enabled": false}'),
('uploads', '{"max_file_mb": 25}'),
('branding', '{"product_name": "SolveFlow AI"}')
on conflict (key) do nothing;

-- ===== 20261214000004_system_templates.sql =====
-- Generated by scripts/gen-templates.ts from src/lib/templates/catalog.ts. Do not edit by hand.
insert into templates (slug, name, description, category, content, is_system) values
('general', 'General business problem solving', 'A flexible eight-stage investigation for any business problem.', 'General', '{"questions":["What exactly is happening, and how do you know?","When did it start and how often does it occur?","Who is affected and how?","What would success look like in measurable terms?"],"kpis":["Problem occurrence rate","Cost of the problem per month","Time to resolve"],"tools":["five_whys","fishbone","pareto","gap","swot"],"data_collection":["Incident or complaint logs","Interviews with affected staff","Process documentation","Relevant financial figures"],"root_cause_categories":["People","Process","Equipment","Materials","Measurement","Environment"],"criteria":[{"key":"effectiveness","label":"Expected effectiveness","weight":30,"direction":"benefit"},{"key":"cost","label":"Cost","weight":20,"direction":"cost"},{"key":"feasibility","label":"Feasibility","weight":20,"direction":"benefit"},{"key":"time","label":"Implementation time","weight":15,"direction":"cost"},{"key":"risk","label":"Risk","weight":15,"direction":"cost"}]}'::jsonb, true),
('operational-efficiency', 'Operational efficiency', 'Find and remove waste, bottlenecks and rework in a process.', 'Operations', '{"questions":["Which process step takes the longest?","Where does work wait or get reworked?","What is the current throughput versus capacity?"],"kpis":["Cycle time","Throughput per day","First-pass yield","Cost per unit"],"tools":["process_map","pareto","five_whys","fishbone","trend"],"data_collection":["Process timing observations","System timestamps","Rework logs","Staffing schedules"],"root_cause_categories":["People","Process","Equipment","Materials","Measurement","Environment"],"criteria":[{"key":"effectiveness","label":"Expected effectiveness","weight":30,"direction":"benefit"},{"key":"cost","label":"Cost","weight":20,"direction":"cost"},{"key":"feasibility","label":"Feasibility","weight":20,"direction":"benefit"},{"key":"time","label":"Implementation time","weight":15,"direction":"cost"},{"key":"risk","label":"Risk","weight":15,"direction":"cost"}]}'::jsonb, true),
('customer-complaints', 'Customer complaints', 'Reduce complaint volume by finding what really drives dissatisfaction.', 'Customer', '{"questions":["What are customers complaining about most?","Which channel, product or team receives most complaints?","Has complaint volume changed recently?"],"kpis":["Complaints per 1,000 orders","Complaint resolution time","Repeat complaint rate","CSAT"],"tools":["five_whys","fishbone","pareto","gap"],"data_collection":["Complaint log export (CSV)","Customer survey results","Call recordings sample","Refund records"],"root_cause_categories":["People","Process","Policies","Place","Product","Price","Promotion","Physical evidence"],"criteria":[{"key":"effectiveness","label":"Expected effectiveness","weight":30,"direction":"benefit"},{"key":"cost","label":"Cost","weight":20,"direction":"cost"},{"key":"feasibility","label":"Feasibility","weight":20,"direction":"benefit"},{"key":"time","label":"Implementation time","weight":15,"direction":"cost"},{"key":"risk","label":"Risk","weight":15,"direction":"cost"}]}'::jsonb, true),
('delivery-delays', 'Delivery delays', 'Improve on-time delivery performance.', 'Operations', '{"questions":["What percentage of deliveries are late, and by how much?","Where in the chain does the delay occur?","Are delays concentrated by route, carrier, product or day?"],"kpis":["On-time delivery %","Average delay (hours)","Order-to-dispatch time"],"tools":["process_map","pareto","trend","fishbone","five_whys"],"data_collection":["Order and dispatch timestamps","Carrier performance reports","Warehouse picking times"],"root_cause_categories":["People","Process","Equipment","Materials","Measurement","Environment"],"criteria":[{"key":"effectiveness","label":"Expected effectiveness","weight":30,"direction":"benefit"},{"key":"cost","label":"Cost","weight":20,"direction":"cost"},{"key":"feasibility","label":"Feasibility","weight":20,"direction":"benefit"},{"key":"time","label":"Implementation time","weight":15,"direction":"cost"},{"key":"risk","label":"Risk","weight":15,"direction":"cost"}]}'::jsonb, true),
('employee-productivity', 'Employee productivity', 'Understand and improve team output without guessing at causes.', 'People', '{"questions":["How is productivity currently measured?","Which teams or roles are affected?","What changed around the time productivity dropped?"],"kpis":["Output per FTE","Utilisation %","Absenteeism rate","Overtime hours"],"tools":["five_whys","fishbone","pareto","gap"],"data_collection":["Workload data","Employee survey","Manager interviews","Tooling and system downtime logs"],"root_cause_categories":["People","Process","Tools","Management","Environment","Measurement"],"criteria":[{"key":"effectiveness","label":"Expected effectiveness","weight":30,"direction":"benefit"},{"key":"cost","label":"Cost","weight":20,"direction":"cost"},{"key":"feasibility","label":"Feasibility","weight":20,"direction":"benefit"},{"key":"time","label":"Implementation time","weight":15,"direction":"cost"},{"key":"risk","label":"Risk","weight":15,"direction":"cost"}]}'::jsonb, true),
('quality-management', 'Quality management', 'Reduce defects and non-conformances.', 'Quality', '{"questions":["What defects occur most frequently?","At which process step are defects introduced?","How are defects detected today?"],"kpis":["Defect rate (ppm)","First-pass yield","Cost of poor quality"],"tools":["pareto","fishbone","five_whys","trend","process_map"],"data_collection":["Inspection records","Non-conformance reports","Customer returns"],"root_cause_categories":["People","Process","Equipment","Materials","Measurement","Environment"],"criteria":[{"key":"effectiveness","label":"Expected effectiveness","weight":30,"direction":"benefit"},{"key":"cost","label":"Cost","weight":20,"direction":"cost"},{"key":"feasibility","label":"Feasibility","weight":20,"direction":"benefit"},{"key":"time","label":"Implementation time","weight":15,"direction":"cost"},{"key":"risk","label":"Risk","weight":15,"direction":"cost"}]}'::jsonb, true),
('cost-reduction', 'Cost reduction', 'Reduce costs while protecting quality and service.', 'Finance', '{"questions":["Which cost categories have grown fastest?","Which costs are fixed versus variable?","Where could spending be avoided without harming customers?"],"kpis":["Total operating cost","Cost per unit / per customer","Cost as % of revenue"],"tools":["pareto","gap","trend","five_whys"],"data_collection":["General ledger by cost centre","Supplier invoices","Headcount and overtime"],"root_cause_categories":["Suppliers","Process","People","Technology","Policy","Volume"],"criteria":[{"key":"effectiveness","label":"Expected effectiveness","weight":30,"direction":"benefit"},{"key":"cost","label":"Cost","weight":20,"direction":"cost"},{"key":"feasibility","label":"Feasibility","weight":20,"direction":"benefit"},{"key":"time","label":"Implementation time","weight":15,"direction":"cost"},{"key":"risk","label":"Risk","weight":15,"direction":"cost"}]}'::jsonb, true),
('revenue-improvement', 'Revenue improvement', 'Find the real drivers behind flat or falling revenue.', 'Sales', '{"questions":["Is the issue volume, price, mix or retention?","Which segments or products are declining?","What do lost customers say?"],"kpis":["Revenue by segment","Average order value","Customer retention rate","Conversion rate"],"tools":["trend","pareto","gap","swot","five_whys"],"data_collection":["Sales by product/segment/month","CRM pipeline export","Churn interviews"],"root_cause_categories":["Market","Product","Price","Sales process","Customer experience","Competition"],"criteria":[{"key":"effectiveness","label":"Expected effectiveness","weight":30,"direction":"benefit"},{"key":"cost","label":"Cost","weight":20,"direction":"cost"},{"key":"feasibility","label":"Feasibility","weight":20,"direction":"benefit"},{"key":"time","label":"Implementation time","weight":15,"direction":"cost"},{"key":"risk","label":"Risk","weight":15,"direction":"cost"}]}'::jsonb, true),
('sales-performance', 'Sales performance', 'Improve sales team results with evidence, not anecdotes.', 'Sales', '{"questions":["Where in the funnel are deals lost?","How does performance vary between reps or regions?","Has the sales process changed?"],"kpis":["Win rate","Pipeline coverage","Sales cycle length","Quota attainment"],"tools":["process_map","pareto","trend","fishbone"],"data_collection":["CRM opportunity data","Win/loss reviews","Activity metrics"],"root_cause_categories":["People","Process","Product","Pricing","Leads","Tools"],"criteria":[{"key":"effectiveness","label":"Expected effectiveness","weight":30,"direction":"benefit"},{"key":"cost","label":"Cost","weight":20,"direction":"cost"},{"key":"feasibility","label":"Feasibility","weight":20,"direction":"benefit"},{"key":"time","label":"Implementation time","weight":15,"direction":"cost"},{"key":"risk","label":"Risk","weight":15,"direction":"cost"}]}'::jsonb, true),
('human-resources', 'Human resources', 'Address turnover, hiring or engagement problems.', 'People', '{"questions":["Which roles or teams have the highest turnover?","What do exit interviews say?","How long does hiring take?"],"kpis":["Voluntary turnover %","Time to hire","Engagement score","Absence rate"],"tools":["five_whys","fishbone","pareto","gap"],"data_collection":["HRIS turnover export","Exit interview notes","Engagement survey"],"root_cause_categories":["Leadership","Pay & benefits","Workload","Career growth","Culture","Recruitment"],"criteria":[{"key":"effectiveness","label":"Expected effectiveness","weight":30,"direction":"benefit"},{"key":"cost","label":"Cost","weight":20,"direction":"cost"},{"key":"feasibility","label":"Feasibility","weight":20,"direction":"benefit"},{"key":"time","label":"Implementation time","weight":15,"direction":"cost"},{"key":"risk","label":"Risk","weight":15,"direction":"cost"}]}'::jsonb, true),
('customer-satisfaction', 'Customer satisfaction', 'Raise satisfaction and loyalty scores.', 'Customer', '{"questions":["Which touchpoints score lowest?","Which customer segments are least satisfied?","What has changed recently in the customer journey?"],"kpis":["CSAT","NPS","Customer effort score","Retention rate"],"tools":["process_map","pareto","gap","fishbone"],"data_collection":["Survey results","Support tickets","Journey mapping workshops"],"root_cause_categories":["People","Process","Policies","Place","Product","Price","Promotion","Physical evidence"],"criteria":[{"key":"effectiveness","label":"Expected effectiveness","weight":30,"direction":"benefit"},{"key":"cost","label":"Cost","weight":20,"direction":"cost"},{"key":"feasibility","label":"Feasibility","weight":20,"direction":"benefit"},{"key":"time","label":"Implementation time","weight":15,"direction":"cost"},{"key":"risk","label":"Risk","weight":15,"direction":"cost"}]}'::jsonb, true),
('manufacturing-defects', 'Manufacturing defects', 'Investigate production defects systematically.', 'Quality', '{"questions":["Which defect types dominate?","Do defects correlate with a shift, machine, material lot or operator?","When was the process last changed?"],"kpis":["Defects per million","Scrap rate","Rework hours","OEE"],"tools":["pareto","fishbone","five_whys","trend"],"data_collection":["Production logs","Machine maintenance records","Material lot records","Inspection data"],"root_cause_categories":["People","Process","Equipment","Materials","Measurement","Environment"],"criteria":[{"key":"effectiveness","label":"Expected effectiveness","weight":30,"direction":"benefit"},{"key":"cost","label":"Cost","weight":20,"direction":"cost"},{"key":"feasibility","label":"Feasibility","weight":20,"direction":"benefit"},{"key":"time","label":"Implementation time","weight":15,"direction":"cost"},{"key":"risk","label":"Risk","weight":15,"direction":"cost"}]}'::jsonb, true),
('supply-chain', 'Supply chain problems', 'Resolve stock-outs, supplier issues and lead-time variability.', 'Operations', '{"questions":["Which items stock out most?","Which suppliers miss lead times?","How accurate is demand forecasting?"],"kpis":["Fill rate","Supplier on-time %","Inventory turns","Forecast accuracy"],"tools":["five_whys","fishbone","pareto","gap"],"data_collection":["Purchase order history","Inventory snapshots","Forecast vs actual"],"root_cause_categories":["Suppliers","Forecasting","Inventory policy","Logistics","Systems","People"],"criteria":[{"key":"effectiveness","label":"Expected effectiveness","weight":30,"direction":"benefit"},{"key":"cost","label":"Cost","weight":20,"direction":"cost"},{"key":"feasibility","label":"Feasibility","weight":20,"direction":"benefit"},{"key":"time","label":"Implementation time","weight":15,"direction":"cost"},{"key":"risk","label":"Risk","weight":15,"direction":"cost"}]}'::jsonb, true),
('project-delays', 'Project delays', 'Understand why projects slip and bring them back on schedule.', 'Projects', '{"questions":["Which milestones slipped and by how much?","Were scope, resources or dependencies the issue?","How are estimates produced?"],"kpis":["Schedule variance","Milestones on time %","Scope change count"],"tools":["five_whys","fishbone","pareto","gap"],"data_collection":["Project plans (baseline vs actual)","Change requests","Team interviews"],"root_cause_categories":["Scope","Resources","Estimation","Dependencies","Governance","Communication"],"criteria":[{"key":"effectiveness","label":"Expected effectiveness","weight":30,"direction":"benefit"},{"key":"cost","label":"Cost","weight":20,"direction":"cost"},{"key":"feasibility","label":"Feasibility","weight":20,"direction":"benefit"},{"key":"time","label":"Implementation time","weight":15,"direction":"cost"},{"key":"risk","label":"Risk","weight":15,"direction":"cost"}]}'::jsonb, true),
('it-problems', 'Technology and IT problems', 'Investigate recurring incidents, outages or poor system adoption.', 'Technology', '{"questions":["Which systems generate most incidents?","What is the user impact?","Are incidents linked to changes or releases?"],"kpis":["Incidents per month","MTTR","Availability %","User adoption rate"],"tools":["five_whys","fishbone","pareto","gap"],"data_collection":["Incident tickets","Change logs","Monitoring data","User surveys"],"root_cause_categories":["Software","Infrastructure","Process","People","Vendors","Security"],"criteria":[{"key":"effectiveness","label":"Expected effectiveness","weight":30,"direction":"benefit"},{"key":"cost","label":"Cost","weight":20,"direction":"cost"},{"key":"feasibility","label":"Feasibility","weight":20,"direction":"benefit"},{"key":"time","label":"Implementation time","weight":15,"direction":"cost"},{"key":"risk","label":"Risk","weight":15,"direction":"cost"}]}'::jsonb, true),
('process-improvement', 'Process improvement', 'Redesign a process for speed, quality and cost.', 'Operations', '{"questions":["What are the process steps today?","Which steps add value for the customer?","Where are hand-offs and approvals?"],"kpis":["Cycle time","Steps per process","Error rate","Cost per transaction"],"tools":["process_map","five_whys","pareto","gap"],"data_collection":["Process walk-through observations","System timestamps","Staff interviews"],"root_cause_categories":["People","Process","Equipment","Materials","Measurement","Environment"],"criteria":[{"key":"effectiveness","label":"Expected effectiveness","weight":30,"direction":"benefit"},{"key":"cost","label":"Cost","weight":20,"direction":"cost"},{"key":"feasibility","label":"Feasibility","weight":20,"direction":"benefit"},{"key":"time","label":"Implementation time","weight":15,"direction":"cost"},{"key":"risk","label":"Risk","weight":15,"direction":"cost"}]}'::jsonb, true)
on conflict (slug) do update set name = excluded.name, description = excluded.description, category = excluded.category, content = excluded.content;

-- ===== 20261214000005_account_deletion.sql =====
-- Reassign a departing user's authored content on shared projects to each project's owner,
-- so their auth account can be deleted without destroying team data. Service role only.
create or replace function public.reassign_user_content(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select * from (values
    ('data_sources','uploaded_by'), ('data_findings','created_by'), ('analyses','created_by'), ('root_causes','created_by'),
    ('solutions','created_by'), ('implementation_tasks','created_by'), ('risks','created_by'), ('kpis','created_by'),
    ('kpi_measurements','recorded_by'), ('test_results','recorded_by'), ('improvement_reviews','reviewed_by'),
    ('ai_conversations','created_by'), ('reports','created_by'), ('report_versions','created_by'), ('stage_approvals','requested_by'),
    ('decisions','owner_id')
  ) as t(tbl, col)
  loop
    execute format('update %I x set %I = p.owner_id from projects p where x.project_id = p.id and x.%I = $1 and p.owner_id <> $1', r.tbl, r.col, r.col) using p_user;
  end loop;
  delete from comments where author_id = p_user;
  update organizations set created_by = (select user_id from organization_members m where m.organization_id = organizations.id and m.role = 'org_admin' and m.user_id <> p_user limit 1)
   where created_by = p_user;
  update invitations set invited_by = (select created_by from organizations o where o.id = invitations.organization_id) where invited_by = p_user;
  update stage_approvals set decided_by = null where decided_by = p_user;
end; $$;
revoke execute on function public.reassign_user_content(uuid) from public, anon, authenticated;
