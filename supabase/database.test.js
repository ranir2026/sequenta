// Runs the real schema on a real Postgres (PGlite, Postgres compiled to WebAssembly, so no Docker
// or hosted database is needed) and checks what each kind of caller can actually do, rather than
// what the SQL text looks like (src/security.test.js does that). It sets up the parts of Supabase the
// schema relies on: the anon, authenticated and service_role roles, auth.users, auth.uid() reading
// the caller's JWT, the Realtime publication, and Supabase's default grants on the public schema,
// under which every API role may touch every table and function, and row-level security and
// explicit revokes are all that keep one account out of another's data.
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

const SUPABASE = `
  create role anon nologin noinherit;
  create role authenticated nologin noinherit;
  create role service_role nologin noinherit bypassrls;

  create schema auth;
  create table auth.users (id uuid primary key, email text);
  -- As Supabase defines it: the sub claim of the request's JWT
  create function auth.uid() returns uuid language sql stable as $$
    select coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), ''),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
    )::uuid
  $$;
  grant usage on schema auth to anon, authenticated, service_role;

  create publication supabase_realtime;

  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;

const SCHEMA = read("../supabase-schema.sql");
const LAUNCH = read("./launch-2026-11.sql");
// The queries in security-checks.sql, numbered as the file numbers them
const SECURITY_CHECKS = read("./security-checks.sql").replace(/--.*$/gm, "").split(";").map((query) => query.trim()).filter(Boolean);

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const RLS_VIOLATION = /violates row-level security policy/;
const PERMISSION_DENIED = /permission denied/;

let db;

// Runs one statement as a caller: a user id (signed in), "anon" (the API without a session), or
// null (the authenticated role with no user in its JWT). The transaction keeps the role and claims
// from leaking into the next call.
function as(caller, sql, params = [], database = db) {
  return database.transaction(async (tx) => {
    await tx.exec(`set local role ${caller === "anon" ? "anon" : "authenticated"}`);
    if (caller && caller !== "anon") {
      await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: caller, role: "authenticated" })]);
    }
    return tx.query(sql, params);
  });
}

// As the database owner, which row-level security doesn't hold to: for setting up and checking
const admin = (sql, params = []) => db.query(sql, params);

// Runs fn inside a transaction that's always rolled back, for planting a problem
async function rolledBack(fn) {
  await db.exec("begin");
  try {
    return await fn();
  } finally {
    await db.exec("rollback");
  }
}

const runCheck = (number) => admin(SECURITY_CHECKS[number - 1]).then((result) => result.rows);

// A new database with Supabase's parts and then each script, in order
async function databaseWith(...scripts) {
  const database = await PGlite.create();
  for (const script of [SUPABASE, ...scripts]) await database.exec(script);
  return database;
}

beforeAll(async () => {
  db = await databaseWith(SCHEMA, LAUNCH);
}, 60_000);

afterAll(() => db?.close());

beforeEach(async () => {
  // Deleting the users takes their app_state and canvas_feed_requests rows with them
  await admin("truncate auth.users cascade");
  await admin("insert into auth.users (id, email) values ($1, 'a@example.com'), ($2, 'b@example.com')", [A, B]);
  await admin(`insert into public.app_state (user_id, todos) values ($1, '[{"id":"a1"}]'), ($2, '[{"id":"b1"}]')`, [A, B]);
});

describe("the schema", () => {
  it("can run the launch statements again on a project that has them", async () => {
    await expect(db.exec(LAUNCH)).resolves.toBeDefined();
  });

  // The launch statements ran on projects made before the launch, which had neither the prefs
  // column nor delete_my_account, so they have to secure what they add on their own
  it("secures what the launch statements add on a project made before them", async () => {
    const before = await databaseWith(SCHEMA, "drop function public.delete_my_account(); alter table public.app_state drop column prefs;", LAUNCH);
    try {
      await before.query("insert into auth.users (id) values ($1)", [A]);
      await as(A, "insert into public.app_state (user_id) values ($1)", [A], before);
      expect((await as(A, "select prefs from public.app_state", [], before)).rows).toEqual([{ prefs: {} }]);
      await expect(as("anon", "select public.delete_my_account()", [], before)).rejects.toThrow(PERMISSION_DENIED);
      for (const number of [4, 5]) expect((await before.query(SECURITY_CHECKS[number - 1])).rows).toEqual([]);
      await as(A, "select public.delete_my_account()", [], before);
      expect((await before.query("select count(*)::int as n from public.app_state")).rows[0].n).toBe(0);
    } finally {
      await before.close();
    }
  }, 60_000);

  it("starts a new account's row empty", async () => {
    await admin("delete from public.app_state where user_id = $1", [A]);
    await as(A, "insert into public.app_state (user_id) values ($1)", [A]);
    const { rows } = await as(A, "select todos, courses, quick_links, planner, canvas, prefs from public.app_state");
    expect(rows).toEqual([{ todos: [], courses: [], quick_links: [], planner: {}, canvas: {}, prefs: {} }]);
  });

  it("sends app_state changes over Realtime", async () => {
    const { rows } = await admin("select tablename from pg_publication_tables where pubname = 'supabase_realtime'");
    expect(rows).toEqual([{ tablename: "app_state" }]);
  });
});

describe("app_state, signed in", () => {
  it("shows an account its own row only", async () => {
    const { rows } = await as(A, "select user_id, todos from public.app_state");
    expect(rows).toEqual([{ user_id: A, todos: [{ id: "a1" }] }]);
    expect((await as(A, "select * from public.app_state where user_id = $1", [B])).rows).toEqual([]);
  });

  it("lets an account save its own row", async () => {
    const { affectedRows } = await as(A, `update public.app_state set todos = '[{"id":"a2"}]' where user_id = $1`, [A]);
    expect(affectedRows).toBe(1);
    expect((await admin("select todos from public.app_state where user_id = $1", [A])).rows[0].todos).toEqual([{ id: "a2" }]);
  });

  it("can't change another account's row", async () => {
    const { affectedRows } = await as(A, `update public.app_state set todos = '[]' where user_id = $1`, [B]);
    expect(affectedRows).toBe(0);
    expect((await admin("select todos from public.app_state where user_id = $1", [B])).rows[0].todos).toEqual([{ id: "b1" }]);
  });

  it("can't hand its row to another account", async () => {
    await admin("delete from public.app_state where user_id = $1", [B]);
    await expect(as(A, "update public.app_state set user_id = $1 where user_id = $2", [B, A])).rejects.toThrow(RLS_VIOLATION);
  });

  it("can't make a row for another account", async () => {
    await admin("delete from public.app_state where user_id = $1", [B]);
    await expect(as(A, "insert into public.app_state (user_id) values ($1)", [B])).rejects.toThrow(RLS_VIOLATION);
  });

  it("can't delete rows, its own included: only deleting the account does that", async () => {
    expect((await as(A, "delete from public.app_state")).affectedRows).toBe(0);
    expect((await admin("select count(*)::int as n from public.app_state")).rows[0].n).toBe(2);
  });

  it("sees nothing with no user in its token", async () => {
    expect((await as(null, "select * from public.app_state")).rows).toEqual([]);
    await expect(as(null, "insert into public.app_state (user_id) values ($1)", [A])).rejects.toThrow();
  });
});

describe("app_state, signed out", () => {
  it("shows nothing and accepts nothing", async () => {
    expect((await as("anon", "select * from public.app_state")).rows).toEqual([]);
    expect((await as("anon", "update public.app_state set todos = '[]'")).affectedRows).toBe(0);
    expect((await as("anon", "delete from public.app_state")).affectedRows).toBe(0);
    await admin("delete from public.app_state where user_id = $1", [A]);
    await expect(as("anon", "insert into public.app_state (user_id) values ($1)", [A])).rejects.toThrow(RLS_VIOLATION);
  });
});

describe("canvas_feed_allow, the Canvas feed rate limit", () => {
  const allow = (caller) => as(caller, "select public.canvas_feed_allow() as ok").then((result) => result.rows[0].ok);
  const requestsOf = (user) => admin("select count(*)::int as n from public.canvas_feed_requests where user_id = $1", [user]).then((result) => result.rows[0].n);

  it("allows 30 fetches in 10 minutes, then turns the caller away", async () => {
    for (let i = 0; i < 30; i += 1) expect(await allow(A)).toBe(true);
    expect(await allow(A)).toBe(false);
    expect(await requestsOf(A)).toBe(30);
  });

  it("keeps each account's allowance separate", async () => {
    await admin("insert into public.canvas_feed_requests (user_id) select $1 from generate_series(1, 30)", [A]);
    expect(await allow(A)).toBe(false);
    expect(await allow(B)).toBe(true);
  });

  it("counts every fetch in the last 10 minutes", async () => {
    await admin("insert into public.canvas_feed_requests (user_id, requested_at) select $1, now() - interval '9 minutes' from generate_series(1, 30)", [A]);
    expect(await allow(A)).toBe(false);
  });

  it("stops counting a fetch after 10 minutes, and forgets it after a day", async () => {
    await admin("insert into public.canvas_feed_requests (user_id, requested_at) select $1, now() - interval '11 minutes' from generate_series(1, 30)", [A]);
    await admin("insert into public.canvas_feed_requests (user_id, requested_at) select $1, now() - interval '2 days' from generate_series(1, 5)", [A]);
    expect(await allow(A)).toBe(true);
    expect(await requestsOf(A)).toBe(31);
  });

  it("turns away a caller with no user, and can't be called signed out", async () => {
    expect(await allow(null)).toBe(false);
    await expect(allow("anon")).rejects.toThrow(PERMISSION_DENIED);
    expect((await admin("select count(*)::int as n from public.canvas_feed_requests")).rows[0].n).toBe(0);
  });

  it("keeps its table out of reach of every caller", async () => {
    await allow(A);
    expect((await as(A, "select * from public.canvas_feed_requests")).rows).toEqual([]);
    expect((await as(A, "delete from public.canvas_feed_requests")).affectedRows).toBe(0);
    await expect(as(A, "insert into public.canvas_feed_requests (user_id, requested_at) values ($1, now() - interval '1 hour')", [A])).rejects.toThrow(RLS_VIOLATION);
    expect((await as("anon", "select * from public.canvas_feed_requests")).rows).toEqual([]);
    expect(await requestsOf(A)).toBe(1);
  });
});

describe("delete_my_account", () => {
  it("deletes the caller's account and everything it keeps, and nobody else's", async () => {
    await as(A, "select public.canvas_feed_allow()");
    await as(B, "select public.canvas_feed_allow()");
    await as(A, "select public.delete_my_account()");
    expect((await admin("select id from auth.users")).rows).toEqual([{ id: B }]);
    expect((await admin("select user_id from public.app_state")).rows).toEqual([{ user_id: B }]);
    expect((await admin("select user_id from public.canvas_feed_requests")).rows).toEqual([{ user_id: B }]);
  });

  it("refuses a caller with no user, and can't be called signed out", async () => {
    await expect(as(null, "select public.delete_my_account()")).rejects.toThrow("Not signed in");
    await expect(as("anon", "select public.delete_my_account()")).rejects.toThrow(PERMISSION_DENIED);
    expect((await admin("select count(*)::int as n from auth.users")).rows[0].n).toBe(2);
  });
});

describe("security-checks.sql", () => {
  it("has the six checks this test knows", () => {
    expect(SECURITY_CHECKS).toHaveLength(6);
  });

  it.each([1, 2, 4, 5, 6])("check %i finds nothing on this schema", async (number) => {
    expect(await runCheck(number)).toEqual([]);
  });

  it("check 3 lists the three app_state rules, each limited to the caller's own row", async () => {
    const policies = await runCheck(3);
    expect(policies.map((policy) => [policy.tablename, policy.cmd])).toEqual([
      ["app_state", "INSERT"],
      ["app_state", "SELECT"],
      ["app_state", "UPDATE"],
    ]);
    const owns = (expression) => /auth\.uid\(\)\s*=\s*user_id/.test(expression ?? "");
    const [insert, select, update] = policies;
    expect([owns(insert.with_check), owns(select.qual), owns(update.qual), owns(update.with_check)]).toEqual([true, true, true, true]);
  });

  // The checks are only worth running in the SQL editor if they catch what they're for
  it("catches a table without row-level security", async () => {
    const rows = await rolledBack(async () => {
      await admin("create table public.leaky (id int)");
      return runCheck(1);
    });
    expect(rows).toEqual([{ table_without_rls: "leaky" }]);
  });

  it("catches a view that reads past row-level security", async () => {
    const rows = await rolledBack(async () => {
      await admin("create view public.all_state as select * from public.app_state");
      return runCheck(2);
    });
    expect(rows).toEqual([{ view_that_skips_rls: "all_state", kind: "view" }]);
  });

  it("catches a security definer function without a pinned search_path", async () => {
    const rows = await rolledBack(async () => {
      await admin("create function public.unpinned() returns int language sql security definer as $$ select 1 $$");
      return runCheck(4);
    });
    expect(rows).toEqual([{ definer_function_without_search_path: "unpinned" }]);
  });

  it("catches a function left callable signed out", async () => {
    const rows = await rolledBack(async () => {
      await admin("create function public.open_door() returns int language sql as $$ select 1 $$");
      return runCheck(5);
    });
    expect(rows).toEqual([{ function_anon_can_call: "open_door", security_definer: false }]);
  });
});
