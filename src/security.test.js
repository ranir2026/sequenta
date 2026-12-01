// Security checks over the source and the database schema. Some guard against a mistake that
// would open an attack (Math.random for an id, HTML built from strings, a view that skips
// row-level security). Others are tripwires: sequenta has no social login, 2FA, GraphQL or cookies,
// so the attacks on those don't apply, and adding one fails here with what to get right first.
// The README's Security section has the whole list.
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

function walk(dir) {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

// The app and the Edge Function, without tests and fixtures
const SOURCES = [...walk("src"), ...walk("supabase/functions")]
  .filter((path) => /\.(?:js|jsx|ts|tsx|mjs)$/.test(path) && !/\.test\./.test(path) && !path.includes("__fixtures__"));
const FUNCTION_SOURCES = SOURCES.filter((path) => path.startsWith(join("supabase", "functions")));

// file:line: text for every line that matches
function find(pattern, files = SOURCES) {
  return files.flatMap((file) => readFileSync(join(ROOT, file), "utf8").split("\n")
    .flatMap((line, index) => (pattern.test(line) ? [`${relative(ROOT, join(ROOT, file))}:${index + 1}: ${line.trim().slice(0, 120)}`] : [])));
}

describe("Source", () => {
  it.each([
    ["no Math.random", /\bMath\.random\s*\(/, SOURCES,
      "Math.random() can be predicted from a few outputs. Use crypto.randomUUID() or crypto.getRandomValues()."],
    ["no HTML built from strings", /dangerouslySetInnerHTML|\.(?:inner|outer)HTML\s*=|insertAdjacentHTML|document\.write\s*\(/, SOURCES,
      "Text from a task, a note or a Canvas feed would run as markup (template injection). Render it as React children, which escapes it."],
    ["no code built from strings", /\beval\s*\(|\bnew Function\s*\(|\bset(?:Timeout|Interval)\s*\(\s*["'`]/, SOURCES,
      "A string run as code is template injection waiting for its input."],
    ["no JWT verified here", /["'](?:jsonwebtoken|jose|jwt-decode|jws|njwt|jsrsasign)["']/, SOURCES,
      "Tokens are checked by asking Supabase Auth (/auth/v1/user), which fixes the algorithm and key. Checking one here invites algorithm confusion, such as a token signed with the public key as an HMAC secret."],
    ["no client IP headers", /x-forwarded-for|x-real-ip|cf-connecting-ip|true-client-ip|["']forwarded["']/i, SOURCES,
      "Whoever sends a request writes these headers. Rate limits count per signed-in account (canvas_feed_allow), never per address."],
    ["no XML parser", /\bDOMParser\b|responseXML|xml2js|fast-xml-parser|libxmljs|xmldom/, SOURCES,
      "sequenta parses no XML, so there's no XXE. A parser brought in must have DTDs and external entities off."],
    ["no CBC encryption", /createCipheriv|AES-CBC/i, SOURCES,
      "CBC without a MAC lets a padding oracle decrypt it. Use AES-GCM (crypto.subtle) if something must be encrypted."],
    ["no service role or shared secret in the function", /env\(\s*["'][A-Z_]*(?:SERVICE_ROLE|SECRET|WEBHOOK|SIGNING)[A-Z_]*["']|Deno\.env\.get\(\s*["'][A-Z_]*(?:SERVICE_ROLE|SECRET|WEBHOOK|SIGNING)/, FUNCTION_SOURCES,
      "The function runs as the caller, so row-level security decides what it can touch. The service role skips it. A shared secret must be compared in constant time (crypto.subtle.timingSafeEqual in Deno), never with ===, or it can be guessed by timing."],
  ])("%s", (_name, pattern, files, why) => {
    expect(find(pattern, files), why).toEqual([]);
  });

  it("subscribes to Realtime only for the signed-in account's own row", () => {
    // Realtime authenticates with the token in its join message, not a cookie, so another site
    // can't open the socket as the user (WebSocket hijacking), and postgres_changes checks RLS.
    // The filter is a second lock. Broadcast and presence channels are open to anyone with the
    // public key unless made private, so they're tripwired below.
    // The options of each subscription: from "postgres_changes" to its callback's arrow
    const subscriptions = SOURCES.flatMap((file) => readFileSync(join(ROOT, file), "utf8").split(/["']postgres_changes["']/).slice(1).map((rest) => rest.split("=>")[0]));
    expect(subscriptions.length).toBeGreaterThan(0);
    for (const options of subscriptions) expect(options).toContain("filter: `user_id=eq.${user.id}`");
  });
});

describe("Tripwires: features that bring in attacks sequenta can't have today", () => {
  it.each([
    ["social or Microsoft sign-in", /signInWithOAuth|signInWithIdToken|linkIdentity/,
      "Know someone by the provider's fixed user id (sub, or oid for Microsoft), never by an email claim, and never join an account by an email the provider hasn't verified (nOAuth). Keep automatic identity linking to verified emails."],
    ["SAML single sign-on", /signInWithSSO/,
      "Supabase checks the assertions. Register each identity provider with its metadata URL, require signed assertions, and keep domain matching to domains you've verified."],
    ["2FA", /\.mfa\b/,
      "Use supabase.auth.mfa challenge and verify only: Supabase rate-limits verifying, and each challenge takes one code once, so a code can't be replayed. Never compare codes in sequenta's own code."],
    ["GraphQL", /graphql/i,
      "Rate limits count requests, not the aliases inside one, so one query can try thousands of 2FA codes or passwords. Cap aliases and batching before using it."],
    ["Realtime broadcast or presence", /["'](?:broadcast|presence)["']/,
      "These channels are open to anyone with the public key unless created with { config: { private: true } } and RLS policies on realtime.messages."],
    ["a WebSocket of its own", /new WebSocket\s*\(/,
      "Check the Origin header on the server and authenticate with a token in the first message, never a cookie, or another site can open it as the user."],
    ["a cookie", /document\.cookie|set-cookie/i,
      "The session lives in supabase-js storage, not a cookie. A cookie holding anything that matters needs SameSite, HttpOnly, Secure, and authenticated encryption (no CBC padding oracle)."],
  ])("%s", (_name, pattern, why) => {
    expect(find(pattern), why).toEqual([]);
  });

  it("brings in no JWT library or XML parser", () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
    const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    expect(names.filter((name) => /^(?:jsonwebtoken|jose|jwt-decode|jws|njwt|jsrsasign|xml2js|fast-xml-parser|libxmljs2?|@xmldom\/xmldom|xmldom|sax)$/.test(name))).toEqual([]);
  });
});

describe("Database schema", () => {
  // Every SQL file meant to run on the project, lowercased with comments taken out
  const sql = [join(ROOT, "supabase-schema.sql"), ...readdirSync(join(ROOT, "supabase")).filter((name) => name.endsWith(".sql")).map((name) => join(ROOT, "supabase", name))]
    .map((path) => readFileSync(path, "utf8").replace(/--.*$/gm, "").toLowerCase())
    .join("\n");

  const tables = [...sql.matchAll(/create table (?:if not exists )?(?:public\.)?(\w+)/g)].map((match) => match[1]);
  const functions = [...sql.matchAll(/create (?:or replace )?function\s+(?:public\.)?(\w+)\s*\(([^)]*)\)([\s\S]*?)\bas\s+\$\$/g)]
    .map(([, name, args, attributes]) => ({ name, args, attributes }));
  const policies = [...sql.matchAll(/create policy[\s\S]*?;/g)].map((match) => match[0]);

  it("finds what it checks", () => {
    expect(tables).toEqual(expect.arrayContaining(["app_state", "canvas_feed_requests"]));
    expect(functions.map((fn) => fn.name)).toEqual(expect.arrayContaining(["canvas_feed_allow", "delete_my_account"]));
    expect(policies.length).toBeGreaterThan(0);
  });

  it("turns on row-level security for every table", () => {
    expect(tables.filter((table) => !new RegExp(`alter table (?:public\\.)?${table} enable row level security`).test(sql))).toEqual([]);
  });

  it("has no view that reads past row-level security", () => {
    // A view runs as its owner, who isn't held to RLS, unless it's made with security_invoker. A
    // materialized view can't have RLS at all.
    const views = [...sql.matchAll(/create (?:or replace )?(materialized )?view[^;]*/g)].map((match) => match[0]);
    expect(views.filter((view) => view.includes("materialized") || !/with\s*\(\s*security_invoker\s*=\s*(?:true|on)/.test(view)), "Make views with (security_invoker = true), in a schema the API doesn't expose if they aren't for the app.").toEqual([]);
  });

  it("limits every policy to the caller's own rows", () => {
    expect(policies.filter((policy) => !policy.includes("auth.uid()") || /\(\s*true\s*\)/.test(policy))).toEqual([]);
    expect(policies.filter((policy) => /for (?:update|all)\b/.test(policy) && !policy.includes("with check")), "An update policy needs a with check, or a row can be handed to another account.").toEqual([]);
  });

  it("pins search_path on every security definer function", () => {
    expect(functions.filter((fn) => fn.attributes.includes("security definer") && !fn.attributes.includes("set search_path")).map((fn) => fn.name)).toEqual([]);
  });

  it("keeps every function from anonymous callers", () => {
    // Postgres lets PUBLIC run a new function, and Supabase grants anon too
    const open = functions.filter(({ name }) => !new RegExp(`revoke (?:all|execute) on function (?:public\\.)?${name}\\s*\\([^)]*\\) from [^;]*\\bpublic\\b[^;]*\\banon\\b`).test(sql));
    expect(open.map((fn) => fn.name)).toEqual([]);
    expect(sql.match(/grant [^;]* to [^;]*\banon\b[^;]*;/g) ?? []).toEqual([]);
  });

  it("gives security definer functions no arguments, so each acts only on auth.uid()", () => {
    expect(
      functions.filter((fn) => fn.attributes.includes("security definer") && fn.args.trim()).map((fn) => fn.name),
      "A security definer function skips RLS, so the caller mustn't choose whose rows it touches. An argument it does need must be checked against auth.uid().",
    ).toEqual([]);
  });
});
