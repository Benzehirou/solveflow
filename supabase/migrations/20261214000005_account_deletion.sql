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
