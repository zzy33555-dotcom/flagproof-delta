#!/usr/bin/env node
import { openSync, closeSync, readSync, fstatSync } from "node:fs";
import { compareReports, exitCode, parseReport, summary, MAX_BYTES, VERSION } from "./delta.mjs";

const usage = `Usage: node cli.mjs [--json] [--strict-coverage] [--advisory] [--] BASE CURRENT
Compare two JSON reports from Flagproof. Use - once to read from stdin.
  --json             Print a summary without source, translation or context
  --strict-coverage  Fail if fewer pairs were checked or more were skipped
  --advisory         Allow new findings. Input errors and missing files still fail
  --version          Print version
  --help             Show this text
Exit codes: 0 pass, 1 new findings, 2 incomplete scan, invalid inputs or usage`;

function readReport(path) {
  const fd = path === "-" ? 0 : openSync(path, "r");
  try {
    const tooLarge = () => { throw new Error("Report exceeds 16 MiB."); };
    if (fstatSync(fd).size > MAX_BYTES) tooLarge();
    const chunks = [];
    let len = 0;
    for (;;) {
      const buf = Buffer.allocUnsafe(65536);
      const n = readSync(fd, buf);
      if (!n) break;
      if ((len += n) > MAX_BYTES) tooLarge();
      chunks.push(buf.subarray(0, n));
    }
    return parseReport(Buffer.concat(chunks));
  } finally {
    if (path !== "-") closeSync(fd);
  }
}
const safe = s => s.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ch => "\\u{" + ch.codePointAt(0).toString(16) + "}");
function print(diff) {
  for (const c of diff.coverage) {
    const change = c.metric === "absent" ? "catalog missing" : c.metric + " " + c.before + " -> " + c.after;
    console.error("coverage | " + safe(c.name) + " | " + change);
  }
  for (const r of diff.rows) {
    if (r.status !== "new") continue;
    const where = safe(r.name) + (r.format === "mo" ? "#" : ":") + r.location +
      (r.form === null ? "" : "[" + r.form + "]");
    const fields = [];
    if (r.missing.length) fields.push("missing " + r.missing.join(", "));
    if (r.added.length) fields.push("added " + r.added.join(", "));
    console.log("new | " + where + " | " + r.kind + " | " + fields.join(" / "));
  }
  const c = diff.counts;
  console.log([c.new + " new", c.existing + " existing", c.gone + " gone",
    c.unscanned + " unscanned", diff.coverage.length + " coverage notices"].join(" · "));
}

function run(args) {
  const paths = [];
  let literal = false, advisory = false, strictCoverage = false, json = false;
  for (const x of args) {
    if (literal || x === "-" || !x.startsWith("-")) paths.push(x);
    else if (x === "--") literal = true;
    else if (x === "--help") { console.log(usage); return 0; }
    else if (x === "--version") { console.log(VERSION); return 0; }
    else if (x === "--json") json = true;
    else if (x === "--advisory") advisory = true;
    else if (x === "--strict-coverage") strictCoverage = true;
    else throw new Error("Unknown argument. Try --help.");
  }
  if (paths.length !== 2 || paths.every(x => x === "-")) throw new Error(usage);
  const diff = compareReports(...paths.map(readReport));
  const code = exitCode(diff, {strictCoverage, advisory});
  const result = summary(diff);
  if (json) console.log(JSON.stringify({...result, exitCode: code}, null, 2));
  else print(result);
  return code;
}
try { process.exitCode = run(process.argv.slice(2)); }
catch (e) {
  console.error("flagproof-delta | " + safe(e.message));
  process.exitCode = 2;
}
