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
