// Checks a finished build in dist/ before it's deployed (CI runs it after every build, and so does
// npm run deploy). GitHub Pages serves only files that exist, so a page or asset missing here is a
// 404 on sequenta.me, and anything in dist/ is public, so a secret key here is a leaked key.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const DIST = join(import.meta.dirname, "..", "dist");
const problems = [];

if (!existsSync(DIST)) {
  console.error("No dist/ folder: run npm run build first.");
  process.exit(1);
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const files = walk(DIST);
const shown = (path) => relative(DIST, path).replaceAll("\\", "/");
const text = (path) => readFileSync(path, "utf8");

// 1. The app, the policy pages it links to, the old /admin/ address, and what the browser asks for
const REQUIRED = [
  "index.html",
  "admin/index.html",
  "privacy/index.html",
  "terms/index.html",
  "cookies/index.html",
  "manifest.webmanifest",
  "icon.png",
  "CNAME",
];
for (const path of REQUIRED) {
  if (!existsSync(join(DIST, path))) problems.push(`${path} is missing`);
}

// 2. CNAME keeps the custom domain set on every deploy; without it Pages falls back to github.io
if (existsSync(join(DIST, "CNAME")) && text(join(DIST, "CNAME")).trim() !== "sequenta.me") {
  problems.push(`CNAME says "${text(join(DIST, "CNAME")).trim()}", not "sequenta.me"`);
}

// 3. /admin/ is a copy of the app, so links saved during Canvas testing still open it
if (existsSync(join(DIST, "admin/index.html")) && existsSync(join(DIST, "index.html")) && text(join(DIST, "admin/index.html")) !== text(join(DIST, "index.html"))) {
  problems.push("admin/index.html differs from index.html");
}

// 4. Every file a page, stylesheet, script or the manifest points at exists. Paths from the site's
//    root start with /; scripts import their chunks as ./name.js from the same folder.
const TEXT_FILES = files.filter((path) => /\.(?:html|css|js|webmanifest)$/.test(path));
for (const file of TEXT_FILES) {
  const content = text(file);
  const targets = new Set();
  for (const match of content.matchAll(/(?:src|href)="(\/[^"#?]*)"/g)) targets.add(match[1]);
  for (const match of content.matchAll(/url\((\/[^)#?]+)\)/g)) targets.add(match[1]);
  if (file.endsWith(".js")) {
    for (const match of content.matchAll(/["'`]\.\/([\w.~-]+\.(?:js|css))["'`]/g)) targets.add(`/${shown(join(file, "..", match[1]))}`);
  }
  if (file.endsWith(".webmanifest")) {
    for (const icon of JSON.parse(content).icons ?? []) targets.add(`/${icon.src.replace(/^\.?\//, "")}`);
  }
  for (const target of targets) {
    const path = join(DIST, target.endsWith("/") ? `${target}index.html` : target);
    if (!existsSync(path)) problems.push(`${shown(file)} points at ${target}, which isn't in the build`);
  }
}

// 5. No key that bypasses row-level security. The publishable (anon) key is meant to be public;
//    a secret key or a service_role JWT is not. Only key-shaped strings count: supabase-js itself
//    mentions the sb_secret_ prefix.
const decodeJwtRole = (jwt) => {
  try {
    return JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString("utf8")).role;
  } catch {
    return undefined;
  }
};
for (const file of TEXT_FILES) {
  const content = text(file);
  if (/sb_secret_[A-Za-z0-9_-]{16,}/.test(content)) problems.push(`${shown(file)} contains a Supabase secret key (sb_secret_...)`);
  for (const [jwt] of content.matchAll(/eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/g)) {
    if (decodeJwtRole(jwt) === "service_role") problems.push(`${shown(file)} contains a service_role key`);
  }
}

if (problems.length) {
  console.error(`The build in dist/ has ${problems.length} problem${problems.length === 1 ? "" : "s"}:`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log(`dist/ looks right: ${files.length} files, every page and asset in place, no secret keys.`);
