// Exercise the comparator against locally installed catalogs, without exporting messages.
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { compareReports } from "./delta.mjs";

if (!process.argv[2]) throw new Error("Usage: node replay.mjs PATH/TO/flagproof.mjs [LOCALE_ROOT]");
const {scan, VERSION} = await import(pathToFileURL(resolve(process.argv[2])).href);
const root = process.argv[3] ?? "/usr/share/locale";
const data = {version: VERSION, reports: [], errors: []};
for (const locale of readdirSync(root).sort()) {
  for (const project of ["git", "nano", "wget"]) {
    const name = join(locale, "LC_MESSAGES", project + ".mo");
    const path = join(root, name);
    if (existsSync(path)) data.reports.push(scan(readFileSync(path), name));
  }
}
const { reports } = data;
const total = reports.reduce((n,r) => n + r.findings.length, 0);
if (!total) throw new Error("The experiment needs at least one finding.");
const moved = structuredClone(data);
moved.reports.reverse();
for (const report of moved.reports) {
  report.findings.reverse();
  for (const f of report.findings) f.location += 10;
}
const shifted = compareReports(data, moved).counts;
assert.deepEqual(shifted, {new: 0, existing: total, gone: 0, unscanned: 0});
// Perturb one issue in memory. This is a controlled test, never a change to an MO file.
const testFile = moved.reports.find(r => r.findings.length);
testFile.findings[0] = { source: "Run --dry-run", target: "Run --dryrun", kind: "changed",
  missing: ["--dry-run"], added: ["--dryrun"], context: "delta example", location: 1, form: null };
const substituted = compareReports(data, moved).counts;
assert.deepEqual(substituted, {new: 1, existing: total - 1, gone: 1, unscanned: 0});
moved.reports.splice(moved.reports.indexOf(testFile), 1);
const omitted = compareReports(data, moved);
assert.equal(omitted.counts.gone, 0);
assert.equal(omitted.counts.unscanned, testFile.findings.length);
assert.equal(omitted.coverage[0].metric, "absent");
console.log(JSON.stringify({scanner: VERSION, catalogs: reports.length,
  checked: reports.reduce((n,r) => n + r.checked,0),
  findings: total, shifted, substituted, omittedCatalog: testFile.name, omitted: omitted.counts}, null, 2));
