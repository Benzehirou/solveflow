-- Row Level Security isolation tests (pgTAP). Run with the Supabase CLI against a LOCAL database:
--   supabase start && supabase db reset && supabase test db
-- NOT executed in the build environment used to write this project (no Postgres/Docker available there).
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Two users in two different organizations, each with one project and one evidence item.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.test', '{"full_name":"User A"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'b@example.test', '{"full_name":"User B"}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
insert into organizations (id, name, created_by) values ('00000000-0000-0000-0000-00000000a0a0', 'Org A', '00000000-0000-0000-0000-0000000000a1');
insert into projects (id, name, owner_id, organization_id) values ('00000000-0000-0000-0000-0000000a0001', 'A project', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000a0a0');
insert into data_sources (project_id, title, uploaded_by) values ('00000000-0000-0000-0000-0000000a0001', 'A secret', '00000000-0000-0000-0000-0000000000a1');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
insert into organizations (id, name, created_by) values ('00000000-0000-0000-0000-00000000b0b0', 'Org B', '00000000-0000-0000-0000-0000000000b1');

select is((select count(*) from projects where id = '00000000-0000-0000-0000-0000000a0001')::int, 0, 'B cannot see A''s project');
select is((select count(*) from data_sources where title = 'A secret')::int, 0, 'B cannot see A''s evidence');
select is((select count(*) from organizations where id = '00000000-0000-0000-0000-00000000a0a0')::int, 0, 'B cannot see Org A');
select throws_ok($$ insert into data_sources (project_id, title, uploaded_by) values ('00000000-0000-0000-0000-0000000a0001', 'injected', '00000000-0000-0000-0000-0000000000b1') $$, null, 'B cannot add evidence to A''s project');
update projects set name = 'hijacked' where id = '00000000-0000-0000-0000-0000000a0001';
select is(public.project_access('00000000-0000-0000-0000-0000000a0001'), null, 'B has no access level on A''s project');
select throws_ok($$ update profiles set is_platform_admin = true where id = '00000000-0000-0000-0000-0000000000b1' $$, null, 'Users cannot make themselves platform admin');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is((select name from projects where id = '00000000-0000-0000-0000-0000000a0001'), 'A project', 'B''s update did not change A''s project');
select is(public.project_access('00000000-0000-0000-0000-0000000a0001'), 'manage', 'Owner manages own project');
select throws_ok($$ update projects set current_stage = 3 where id = '00000000-0000-0000-0000-0000000a0001' $$, null, 'Stages cannot be skipped without approval');

select * from finish();
rollback;
