-- Newer Supabase projects don't auto-grant table access. Only the server's service role gets it;
-- the public anon key stays locked out (RLS is on with no policies).
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
