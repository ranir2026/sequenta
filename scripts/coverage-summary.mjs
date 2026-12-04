// Turns coverage/coverage-summary.json (from npm run test:coverage) into a short Markdown report:
// the totals, then the files with the most lines no test runs. CI appends it to the run's summary.
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const summary = JSON.parse(readFileSync(join(ROOT, "coverage", "coverage-summary.json"), "utf8"));
const percent = (metric) => `${metric.pct.toFixed(1)}%`;

const { total, ...files } = summary;
const lines = [
  "## Test coverage",
  "",
  "| Lines | Statements | Functions | Branches |",
  "| --- | --- | --- | --- |",
  `| ${percent(total.lines)} | ${percent(total.statements)} | ${percent(total.functions)} | ${percent(total.branches)} |`,
  "",
  "Files with the most lines no test runs:",
  "",
  "| File | Lines run | Lines not run |",
  "| --- | --- | --- |",
  ...Object.entries(files)
    .map(([path, metrics]) => ({ path: relative(ROOT, path).replaceAll("\\", "/"), metrics, missed: metrics.lines.total - metrics.lines.covered }))
    .filter((file) => file.missed > 0)
    .sort((a, b) => b.missed - a.missed)
    .slice(0, 10)
    .map((file) => `| ${file.path} | ${percent(file.metrics.lines)} | ${file.missed} |`),
  "",
  "The full report is in this run's coverage artifact (open index.html).",
];
console.log(lines.join("\n"));
