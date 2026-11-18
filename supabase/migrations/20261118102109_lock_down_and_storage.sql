-- Only the LetsGo API reaches these tables.
--
-- The NestJS API connects to the database directly as the table owner. The apps never
-- query tables themselves, so Supabase's automatic Data API must not expose them:
-- row level security is switched on with no policies, and the anon and authenticated
-- roles lose every table, sequence and function privilege, now and for future objects.

do $$
declare
  t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end;
$$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from anon, authenticated, public;

alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated, public;

-- Private file buckets. The apps upload and view files only through short-lived signed
-- links created by the API, so the buckets need no access policies.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('driver-documents', 'driver-documents', false, 10485760,
   array['image/jpeg', 'image/png', 'application/pdf']),
  ('profile-photos', 'profile-photos', false, 5242880,
   array['image/jpeg', 'image/png'])
on conflict (id) do nothing;
