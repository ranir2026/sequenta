// The policy pages exist, get built, and say who runs sequenta and how to reach them.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LEGAL_LINKS, SUPPORT_EMAIL } from "./legalLinks";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");

describe("Policy pages", () => {
  const config = read("vite.config.js");

  it.each(LEGAL_LINKS)("$title is built, linked to the others, and names the operator and contact", ({ id, href, title }) => {
    const page = read(`${href.slice(1)}index.html`);
    expect(config).toContain(`'${id}/index.html'`);
    expect(page).toContain(`<h1>${title}</h1>`);
    expect(page).toMatch(/Last updated \w+ \d{1,2}, \d{4}/);
    expect(page).toContain("run by Rahul in Massachusetts, USA");
    expect(page).toContain(`mailto:${SUPPORT_EMAIL}`);
    for (const other of LEGAL_LINKS) expect(page).toContain(`href="${other.href}"`);
    expect(page).toContain(`href="${href}" aria-current="page"`);
    // Plain pages: nothing loaded from anywhere else, no scripts
    expect(page).not.toMatch(/<script|https?:\/\/(?!sequenta\.me)[a-z0-9.-]+\.[a-z]{2,}\/[^"]*\.(?:js|css)/i);
  });

  it("are dated together, so none falls behind the others", () => {
    const dates = LEGAL_LINKS.map(({ href }) => read(`${href.slice(1)}index.html`).match(/Last updated ([^<]+)/)[1]);
    expect(new Set(dates).size).toBe(1);
  });
});
