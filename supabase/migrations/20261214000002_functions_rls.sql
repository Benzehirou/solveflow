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
