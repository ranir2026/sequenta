// Attacks on the canvas-feed Edge Function, the only server code sequenta runs. Each block names
// the attack it stands against; the README's Security section lists all of them, including the
// ones that don't apply to sequenta and why.
import { afterEach, describe, expect, it } from "vitest";
import { createCanvasFeedHandler } from "./canvasFeedHandler.js";
import { parseCanvasFeed } from "./canvasFeedParse.js";
import { validateFeedUrl } from "./canvasFeedUrl.js";

const FEED = "https://example.instructure.com/feeds/calendars/user_FAKEtoken0123456789abcdef.ics";
const ORIGIN = "https://sequenta.me";
const SERVICE_KEY = "service-role-secret";
const env = (name) => ({ SUPABASE_URL: "https://project.supabase.co", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY })[name];

// Content lines folded the way iCalendar folds them (CRLF and one space), so length is no limit
const fold = (line) => line.match(/.{1,70}/g).join("\r\n ");
const vevent = (...lines) => `BEGIN:VEVENT\r\n${lines.map(fold).join("\r\n")}\r\nEND:VEVENT\r\n`;
const calendar = (...events) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${events.join("")}END:VCALENDAR\r\n`;
const feedResponse = (body) => () => new Response(body);

// Routes the handler's outbound calls: Supabase Auth, the rate-limit RPC, and Canvas
function backend({ user = { id: "u1" }, allow = true, feed = feedResponse(calendar(vevent("UID:event-assignment-1", "DTSTART:20261201T120000Z", "SUMMARY:Essay [ENGW 1111]"))) } = {}) {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url).endsWith("/auth/v1/user")) return user ? new Response(JSON.stringify(user)) : new Response("{}", { status: 401 });
    if (String(url).endsWith("/rest/v1/rpc/canvas_feed_allow")) return new Response(JSON.stringify(allow));
    return feed();
  };
  return { fetchImpl, calls };
}

function request({ body = JSON.stringify({ url: FEED }), token = "user-jwt", method = "POST", origin = ORIGIN, headers = {} } = {}) {
  const all = { "content-type": "application/json", ...headers };
  if (origin) all.origin = origin;
  if (token) all.authorization = `Bearer ${token}`;
  return new Request("https://project.supabase.co/functions/v1/canvas-feed", { method, headers: all, body: method === "POST" ? body : undefined });
}

const elapsed = (run) => {
  const start = performance.now();
  run();
  return performance.now() - start;
};

describe("ReDoS: feed text only meets patterns that run in linear time", () => {
  // A feed is the user's own link, but its text is written by instructors and by Canvas, and a
  // pattern that backtracks would let one long description stop the function for a whole course.
  // The two description cases took 13 seconds each before the fix; the rest keep the other
  // patterns honest.
  const spaces = " ".repeat(200_000);
  it.each([
    ["spaces in a description", vevent("UID:x-1", "DTSTART:20261201T120000Z", "SUMMARY:t", `DESCRIPTION:${spaces}x`)],
    ["spaces and tabs in a description", vevent("UID:x-1", "DTSTART:20261201T120000Z", "SUMMARY:t", `DESCRIPTION:${" \t".repeat(100_000)}x`)],
    ["spaces in a title", vevent("UID:x-1", "DTSTART:20261201T120000Z", `SUMMARY:${spaces}x [`)],
    ["brackets in a title", vevent("UID:x-1", "DTSTART:20261201T120000Z", `SUMMARY:${"[a ".repeat(70_000)}`)],
    ["parentheses in an override's title", vevent("UID:event-assignment-override-1", "DTSTART:20261201T120000Z", `SUMMARY:${"(a ".repeat(70_000)}`)],
    ["underscores in a link", vevent("UID:x-1", "DTSTART:20261201T120000Z", "SUMMARY:t", `URL:https://a.example.edu/calendar?include_contexts=${"a_".repeat(50_000)}#${"a_".repeat(50_000)}`)],
    ["a long UID", vevent(`UID:event-assignment-${"1".repeat(200_000)}x`, "DTSTART:20261201T120000Z", "SUMMARY:t")],
    ["spaces in a location", vevent("UID:x-1", "DTSTART:20261201T120000Z", "SUMMARY:t", `LOCATION:${spaces}x`)],
  ])("parses %s quickly", (_label, event) => {
    expect(elapsed(() => parseCanvasFeed(calendar(event)))).toBeLessThan(1000);
  });

  it("still tidies descriptions the same way", () => {
    const [item] = parseCanvasFeed(calendar(vevent("UID:x-1", "DTSTART:20261201T120000Z", "SUMMARY:t", "DESCRIPTION:one \t \\ntwo\\n\\n\\n\\nthree  ")));
    expect(item.description).toBe("one\ntwo\n\nthree");
  });
});

describe("Prototype pollution", () => {
  afterEach(() => {
    delete Object.prototype.polluted;
  });

  it("survives a feed made of __proto__, constructor and prototype", () => {
    const items = parseCanvasFeed(calendar(
      vevent("UID:__proto__", "DTSTART;__proto__=polluted;constructor=polluted;X-LIST=a,b:20261201T120000Z", 'SUMMARY;__PROTO__="a","b":t', "__proto__:polluted", "X-P;prototype=polluted:x"),
      vevent("UID:constructor", "DTSTART:20261201T120000Z", "SUMMARY:t2"),
    ));
    expect(items.map((item) => item.key)).toEqual(["__proto__", "constructor"]);
    expect(Object.getPrototypeOf(items[0])).toBe(Object.prototype);
    expect({}.polluted).toBeUndefined();
    expect(Object.keys(Object.prototype)).toEqual([]);
  });

  it("survives a request body with __proto__ and constructor keys", async () => {
    const body = `{"url":${JSON.stringify(FEED)},"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}`;
    const res = await createCanvasFeedHandler({ env, ...backend() })(request({ body }));
    expect(res.status).toBe(200);
    expect({}.polluted).toBeUndefined();
  });
});

describe("Forged tokens: a JWT signed with the public key, or with alg none", () => {
  const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const claims = { sub: "victim-id", role: "service_role", aud: "authenticated", exp: 4102444800 };
  const forged = [
    `${b64({ alg: "HS256", typ: "JWT" })}.${b64(claims)}.c2lnbmVkLXdpdGgtdGhlLXB1YmxpYy1rZXk`,
    `${b64({ alg: "none", typ: "JWT" })}.${b64(claims)}.`,
  ];

  it.each(forged)("never reads the token itself; Supabase Auth decides (%#)", async (token) => {
    const { fetchImpl, calls } = backend({ user: null });
    const res = await createCanvasFeedHandler({ env, fetchImpl })(request({ token }));
    expect(res.status).toBe(401);
    // Nothing past the Auth check ran: no rate limit spent, nothing fetched from Canvas
    expect(calls.map((call) => call.url)).toEqual(["https://project.supabase.co/auth/v1/user"]);
  });

  it("runs as the caller, never as the service role", async () => {
    const { fetchImpl, calls } = backend();
    await createCanvasFeedHandler({ env, fetchImpl })(request());
    expect(JSON.stringify(calls)).not.toContain(SERVICE_KEY);
    for (const call of calls.filter((each) => each.url.startsWith("https://project.supabase.co"))) {
      expect(call.options.headers.authorization).toBe("Bearer user-jwt");
    }
  });
});

describe("Spoofed IP headers", () => {
  const SPOOFS = [
    { "x-forwarded-for": "1.2.3.4" },
    { "x-forwarded-for": "5.6.7.8, 9.9.9.9" },
    { "x-real-ip": "10.0.0.1" },
    { "cf-connecting-ip": "8.8.8.8" },
    { "true-client-ip": "8.8.4.4" },
    { forwarded: "for=192.0.2.60" },
  ];

  it("can't step around the rate limit, which counts per account", async () => {
    for (const headers of SPOOFS) {
      const res = await createCanvasFeedHandler({ env, ...backend({ allow: false }) })(request({ headers }));
      expect(res.status).toBe(429);
    }
  });

  it("are passed on to nothing", async () => {
    const { fetchImpl, calls } = backend();
    await createCanvasFeedHandler({ env, fetchImpl })(request({ headers: Object.assign({}, ...SPOOFS) }));
    for (const call of calls) {
      const sent = Object.keys(call.options.headers ?? {}).map((name) => name.toLowerCase());
      expect(sent.filter((name) => /forwarded|real-ip|connecting-ip|client-ip/.test(name))).toEqual([]);
    }
  });
});

describe("Cache poisoning with a header", () => {
  const UNKEYED = { "x-forwarded-host": "evil.example", "x-host": "evil.example", "x-forwarded-scheme": "http", "x-original-url": "/evil", "x-rewrite-url": "/evil" };

  it("never reflects an unkeyed header, and every answer varies by Origin and is never stored", async () => {
    const cases = [
      [request({ method: "OPTIONS", headers: UNKEYED }), backend()],
      [request({ headers: UNKEYED }), backend()],
      [request({ headers: UNKEYED, body: "{" }), backend()],
      [request({ headers: UNKEYED, token: null }), backend()],
      [request({ headers: UNKEYED }), backend({ allow: false })],
      [request({ headers: UNKEYED, method: "GET" }), backend()],
    ];
    for (const [req, routes] of cases) {
      const res = await createCanvasFeedHandler({ env, ...routes })(req);
      const headers = [...res.headers].map(([name, value]) => `${name}: ${value}`).join("\n");
      expect(headers + (await res.text())).not.toMatch(/evil/);
      expect(res.headers.get("vary")).toMatch(/\bOrigin\b/);
      if (req.method !== "OPTIONS") expect(res.headers.get("cache-control")).toBe("no-store");
    }
  });

  it.each(["https://sequenta.me.evil.example", "https://evilsequenta.me", "http://sequenta.me", "https://sequenta.me:8443", "null"])("gives %s no CORS access", async (origin) => {
    const res = await createCanvasFeedHandler({ env, ...backend() })(request({ origin }));
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("Request smuggling and header injection toward Canvas", () => {
  it("sends Canvas a fresh GET of the canonical link and nothing from the request", async () => {
    const { fetchImpl, calls } = backend();
    await createCanvasFeedHandler({ env, fetchImpl })(request({
      body: JSON.stringify({ url: `  ${FEED.replace("https://", "webcal://")}  ` }),
      headers: { cookie: "session=x", "transfer-encoding": "chunked", "x-forwarded-for": "1.2.3.4", "x-custom": "smuggled" },
    }));
    const canvas = calls.filter((call) => !call.url.startsWith("https://project.supabase.co"));
    expect(canvas).toHaveLength(1);
    expect(canvas[0].url).toBe(FEED);
    expect(canvas[0].options.method).toBe("GET");
    expect(canvas[0].options.body).toBeUndefined();
    expect(Object.keys(canvas[0].options.headers).sort()).toEqual(["accept", "user-agent"]);
  });
});

describe("Regex allowlist bypass: the server fetched is the server shown", () => {
  // Any school's Canvas can be on its own domain, so the check is a parsed URL (not a regex over
  // the text) plus a strict path. These try to make the text say one host while fetching another.
  it.each([
    `${FEED}\r\nHost: evil.example`,
    FEED.replace("user_FAKEtoken", "user_FAKE%0d%0aHost:%20evil%0d%0atoken"),
    FEED.replace("https://example.instructure.com", "https://evil.example\\@example.instructure.com"),
    FEED.replace("https://example.instructure.com", "https://evil.example#@example.instructure.com"),
    FEED.replace("https://example.instructure.com", "https://example.instructure.com%2F@evil.example"),
    FEED.replace("https://example.instructure.com", "https://example.instructure.com@evil.example"),
    FEED.replace("https://example.instructure.com", "https://evil.example?@example.instructure.com"),
    FEED.replace("/feeds/calendars/", "/feeds/calendars/%2e%2e/%2e%2e/"),
    FEED.replace(".ics", ".ics/../../../evil"),
  ])("rejects %s", (input) => {
    expect(validateFeedUrl(input).ok).toBe(false);
  });

  it.each([
    ["uppercase and a trailing dot", FEED.replace("example.instructure.com", "EXAMPLE.Instructure.COM."), "example.instructure.com"],
    ["full-width letters", FEED.replace("example", "ｅｘａｍｐｌｅ"), "example.instructure.com"],
    ["an accented name", FEED.replace("example.instructure.com", "exämple.edu"), "xn--exmple-cua.edu"],
  ])("fetches exactly the host it reports, for %s", (_label, input, host) => {
    const result = validateFeedUrl(input);
    expect(result).toMatchObject({ ok: true, domain: host });
    expect(new URL(result.url).hostname).toBe(result.domain);
    expect(result.url).toBe(`https://${host}/feeds/calendars/user_FAKEtoken0123456789abcdef.ics`);
  });
});
