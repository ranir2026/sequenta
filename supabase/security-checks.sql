-- Read-only security checks on the live database, for the Supabase SQL editor. Run them after any
-- change made in the dashboard rather than from this repo: npm test checks the SQL files here, but
-- only these queries see what's really on the project. Each says what it should return.

-- 1. Every table in public has row-level security on. Expected: no rows.
select c.relname as table_without_rls
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity;

-- 2. No view in public reads past row-level security. A view runs as its owner, who isn't held to
--    RLS, unless it was made with (security_invoker = true); a materialized view can't have RLS at
--    all. Expected: no rows.
select c.relname as view_that_skips_rls, case c.relkind when 'm' then 'materialized view' else 'view' end as kind
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and (c.relkind = 'm' or (c.relkind = 'v' and not exists (
    select 1 from unnest(coalesce(c.reloptions, '{}'::text[])) as opt where opt ~* '^security_invoker=(true|on|yes|1)$'
  )));

-- 3. The access rules. Expected: three on app_state (select, insert, update), each limited to
--    auth.uid() = user_id, the update one with the same check; none on canvas_feed_requests.
select tablename, policyname, cmd, roles, qual, with_check
from pg_policies where schemaname = 'public' order by tablename, cmd;

-- 4. Every security definer function pins its search_path, so nobody can slip in an object of the
--    same name for it to find first. Expected: no rows.
select p.proname as definer_function_without_search_path
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef
  and not exists (select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) as setting where setting like 'search_path=%');

-- 5. No function in public can be called without signing in. Expected: no rows (an extension
--    installed into public may add some of its own; those are fine).
select p.proname as function_anon_can_call, p.prosecdef as security_definer
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute');

-- 6. GraphQL is off. sequenta uses only the REST API, and a GraphQL endpoint counts one request
--    however many aliases it holds, which is how 2FA codes and passwords get guessed in bulk. It
--    obeys RLS, so this isn't a leak, but an API nobody uses is better gone. Expected: no rows.
--    If there is one, turn it off in Database, Extensions, or run:  drop extension pg_graphql;
select extname, extversion from pg_extension where extname = 'pg_graphql';
