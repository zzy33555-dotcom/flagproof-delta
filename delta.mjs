// The CLI and standalone page use the same comparison rules.
export const VERSION = "0.1.0";
export const MAX_BYTES = 16 * 1024 * 1024;
const hasText = x => typeof x === "string";
const count = x => Number.isSafeInteger(x) && x >= 0;
const object = x => x !== null && typeof x === "object" && !Array.isArray(x);
const kinds = new Set(["missing", "added", "changed", "glyph"]);
const skips = ["fuzzy", "empty", "ambiguousPlural", "systemDependent"];
const flags = xs => Array.isArray(xs) && xs.every(x => hasText(x) &&
  /^--[A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)*$/.test(x)) && new Set(xs).size === xs.length;

function validateFinding(f) {
  if (!object(f) || !count(f.location) || !f.location ||
      !(f.form === null || count(f.form)) || !hasText(f.context) ||
      !hasText(f.source) || !hasText(f.target) || !kinds.has(f.kind) ||
      !flags(f.missing) || !flags(f.added)) return false;
  const absent = new Set(f.missing);
  if (f.added.some(x => absent.has(x))) return false;
  if (f.kind === "added") return !absent.size && f.added.length > 0;
  if (f.kind === "missing") return absent.size > 0 && !f.added.length;
  if (f.kind === "changed") return absent.size > 0 && f.added.length > 0;
  return absent.size > 0; // A lookalike may also introduce a truncated ASCII option.
}

function index(report, label) {
  if (!object(report) || !hasText(report.version) || !report.version.trim() ||
      !Array.isArray(report.reports) || !report.reports.length || !Array.isArray(report.errors))
    throw new Error(label + " must be a complete Flagproof JSON report.");
  if (report.errors.length) throw new Error(label + " contains scan errors. Rescan the input first.");
  const out = new Map();
  for (const [i, file] of report.reports.entries()) {
    if (!object(file) || !hasText(file.name) || !file.name.trim() ||
        !["po", "mo", "text"].includes(file.format) ||
        !count(file.checked) || !count(file.withOptions) || file.withOptions > file.checked ||
        !Array.isArray(file.findings) || file.findings.length > file.withOptions ||
        !object(file.skipped) || skips.some(k => !(file.format === "text" && file.skipped[k] === undefined)
          && !count(file.skipped[k])) || !file.findings.every(validateFinding))
      throw new Error(label + " has an invalid catalog at position " + (i + 1) + ".");
    if (out.has(file.name)) throw new Error(label + " repeats a catalog name. Use unique paths.");
    out.set(file.name, file);
  }
  return out;
}

export function parseReport(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength > MAX_BYTES)
    throw new Error("Expected up to 16 MiB of JSON.");
  let report;
  try {
    report = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new Error("Cannot read JSON. Select a UTF-8 Flagproof report.");
  }
  index(report, "Input");
  return report;
}

function signature(f) {
  // An array encoding keeps embedded separators in user text unambiguous.
  return JSON.stringify([f.context, f.form, f.source, f.target, f.kind,
    [...f.missing].sort(), [...f.added].sort()]);
}

export function compareReports(before, after) {
  const oldFiles = index(before, "Baseline"), newFiles = index(after, "Current report");
  if (before.version !== after.version)
    throw new Error("Different Flagproof versions. Run both scans with the same release.");
  const rows = [], coverage = [];
  const counts = { new: 0, existing: 0, gone: 0, unscanned: 0 };
  function add(status, file, finding) {
    counts[status]++;
    rows.push({status, name: file.name, format: file.format, finding});
  }
  for (const [name, current] of newFiles) {
    const previous = oldFiles.get(name);
    if (previous && previous.format !== current.format)
      throw new Error("Catalog format changed under the same name. Check the input paths.");
    if (previous) {
      for (const metric of ["checked", ...skips]) {
        const a = metric === "checked" ? previous.checked : previous.skipped[metric] ?? 0;
        const b = metric === "checked" ? current.checked : current.skipped[metric] ?? 0;
        if (metric === "checked" ? b < a : b > a)
          coverage.push({name, metric, before: a, after: b});
      }
    }
    // Match copies one-to-one in report order. Line numbers can move.
    const groups = new Map();
    for (const f of previous?.findings ?? []) {
      const key = signature(f);
      if (!groups.has(key)) groups.set(key, {items: [], used: 0});
      groups.get(key).items.push(f);
    }
    for (const f of current.findings) {
      const bucket = groups.get(signature(f));
      if (bucket && bucket.used < bucket.items.length) {
        bucket.used++;
        add("existing", current, f);
      } else add("new", current, f);
    }
    for (const {items, used} of groups.values())
      for (let i = used; i < items.length; i++) add("gone", previous, items[i]);
  }
  for (const [name, file] of oldFiles) {
    if (newFiles.has(name)) continue;
    coverage.push({name, metric: "absent", before: file.checked, after: null});
    for (const f of file.findings) add("unscanned", file, f);
  }
  return {version: VERSION, scanner: before.version, beforeFiles: oldFiles.size,
    afterFiles: newFiles.size, counts, coverage, rows};
}

// Whitelist fields for sharing. A catalog can contain private translation text.
export function summary(diff) {
  return {...diff, rows: diff.rows.map(({status,name,format,finding: f}) => ({
    status, name, format, location: f.location, form: f.form, kind: f.kind,
    missing: f.missing, added: f.added
  }))};
}

export function exitCode(diff, {strictCoverage = false, advisory = false} = {}) {
  if (diff.coverage.some(c => strictCoverage || c.metric === "absent")) return 2;
  return diff.counts.new && !advisory ? 1 : 0;
}
