// Links found in a task's notes become buttons, so only web addresses may come out of here: never
// a javascript: or data: link, and never one with a quote or angle bracket that could break out of
// the attribute it's put in.
import { describe, expect, it } from "vitest";
import { extractLinks } from "./noteLinks";

describe("extractLinks", () => {
  it("has nothing to find in empty notes", () => {
    expect(extractLinks("")).toEqual([]);
    expect(extractLinks(null)).toEqual([]);
    expect(extractLinks(undefined)).toEqual([]);
    expect(extractLinks("no links here")).toEqual([]);
  });

  it("names well-known sites, and their subdomains", () => {
    expect(extractLinks("https://docs.google.com/document/d/abc/edit")).toEqual([{ href: "https://docs.google.com/document/d/abc/edit", label: "Google Docs" }]);
    expect(extractLinks("https://northeastern.zoom.us/j/123")[0].label).toBe("Zoom");
    expect(extractLinks("https://www.youtube.com/watch?v=x")[0].label).toBe("YouTube");
  });

  it("names other sites after their domain", () => {
    expect(extractLinks("https://news.ycombinator.com/item?id=1")[0].label).toBe("ycombinator");
    expect(extractLinks("https://en.wikipedia.org/wiki/Test")[0].label).toBe("wikipedia");
    expect(extractLinks("http://localhost:5173/")[0].label).toBe("localhost");
  });

  it("shortens a long name", () => {
    expect(extractLinks("https://averyveryverylongdomainname.com")[0].label).toBe("averyveryverylo…");
  });

  it("adds https:// to an address that starts with www.", () => {
    expect(extractLinks("see www.example.com/page")).toEqual([{ href: "https://www.example.com/page", label: "example" }]);
  });

  it("leaves off punctuation that ends the sentence around a link", () => {
    expect(extractLinks("Read https://example.com/a.").map((link) => link.href)).toEqual(["https://example.com/a"]);
    expect(extractLinks("(see https://example.com/b)").map((link) => link.href)).toEqual(["https://example.com/b"]);
    expect(extractLinks("https://example.com/c?! and more").map((link) => link.href)).toEqual(["https://example.com/c"]);
  });

  it("stops at a quote, an angle bracket or a backtick", () => {
    expect(extractLinks(`https://example.com/a"onmouseover="alert(1)`).map((link) => link.href)).toEqual(["https://example.com/a"]);
    expect(extractLinks("<https://example.com/b>").map((link) => link.href)).toEqual(["https://example.com/b"]);
    expect(extractLinks("`https://example.com/c`").map((link) => link.href)).toEqual(["https://example.com/c"]);
  });

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
    "www.javascript:alert(1)",
    "ftp://example.com/file",
  ])("makes no link out of %s", (text) => {
    expect(extractLinks(text)).toEqual([]);
  });

  it("only ever gives http and https links", () => {
    const notes = "a https://a.com b http://b.org c www.c.net d javascript:x e https://d.io/x?y=1#z";
    for (const link of extractLinks(notes)) expect(new URL(link.href).protocol).toMatch(/^https?:$/);
  });

  it("lists a link once however often it appears", () => {
    expect(extractLinks("https://example.com https://example.com, https://example.com/")).toHaveLength(1);
  });

  it("numbers links that would share a name", () => {
    expect(extractLinks("https://github.com/a https://github.com/b https://example.com").map((link) => link.label)).toEqual(["GitHub 1", "GitHub 2", "example"]);
  });

  it("keeps the order the links were written in", () => {
    expect(extractLinks("https://b.com then https://a.com").map((link) => link.label)).toEqual(["b", "a"]);
  });
});
