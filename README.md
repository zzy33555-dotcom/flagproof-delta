# Flagproof Delta

[简体中文](README.zh-CN.md) · [Offline viewer](review.html) · [Experiment](REPLAY.md) · [MIT](LICENSE)

**Two translation scans can have the same issue count and still contain a new bug.** A translator fixes `--dryrun` but changes `--format` to `--formato` elsewhere. Both scans show two findings. Delta identifies the new spelling, the old issue that disappeared and the one that moved to a different line.

This is an independent companion to [Flagproof](https://github.com/zzy33666-source/flagproof), a checker for long command-line options in gettext translations. Delta compares two complete JSON reports locally. It runs in a single offline HTML file or as a Node.js CI check. No dependency install, credentials, telemetry or external services.

## Try the example

Download [review.html](review.html) using GitHub's **Download raw file** button. Open the saved file in a modern browser with JavaScript enabled. The built-in reports are [before.json](before.json) and [after.json](after.json). Click any row for its source and translation. Filter by status, search for an option, swap reports or export a summary. Picking the first real report clears both example files.

| Status | Example | What to do |
| --- | --- | --- |
| New | `--format` became `--formato` | Check the command and the intended spelling. |
| Existing | An em dash in `—verbose` moved from line 4 to 6 | Keep it in the review backlog. |
| Gone | The old `--dryrun` mismatch no longer appears | Confirm the fix by reading the new translation. |
| Unscanned | A catalog disappeared from the input | Restore coverage before drawing conclusions. |

With Node.js 20 or newer, run from the project directory.

```sh
node cli.mjs --advisory before.json after.json
npm run check
```

The first command prints one new, one existing and one gone. Drop `--advisory` to get exit code 1 for the regression.

## Check a translation change in CI

Use the same Flagproof release and the same relative catalog paths in both checkouts. For example, set `SCANNER` and `DELTA` to the absolute paths of the two projects' `cli.mjs` files. Run the following from a workspace containing `base/` and `current/` checkouts.

```sh
set -eu
( cd base && node "$SCANNER" --json --advisory po/*.po ) > baseline.json
( cd current && node "$SCANNER" --json --advisory po/*.po ) > current.json
node "$DELTA" --strict-coverage baseline.json current.json
```

| Exit | Meaning |
| --- | --- |
| 0 | No new findings, or advisory mode allowed them. |
| 1 | New findings need review. |
| 2 | Malformed input, scan errors, missing catalogs, incompatible versions or a strict coverage failure. |

- `--json` writes a summary of **all** statuses, coverage notices and the exit code. Invalid inputs produce a diagnostic on stderr and no summary.
- `--strict-coverage` also fails if checked pairs decrease or a skipped category increases within a catalog. Without it these are warnings. An absent catalog always fails, including one with zero findings.
- `--advisory` permits new findings. Coverage failures and errors retain exit code 2. Use `-` once to read a report from stdin and `--` before paths starting with dashes.
- The terminal shows only new findings plus coverage notices and totals. PO positions are source lines. MO positions use a `#` and the descriptor index. Both are 1-based. Bracketed plural forms start at zero.

## JavaScript API

```js
import {readFileSync} from "node:fs";
import {parseReport, compareReports, summary, exitCode} from "./delta.mjs";

const baseline = parseReport(readFileSync("before.json"));
const current = parseReport(readFileSync("after.json"));
const diff = compareReports(baseline, current);
console.log(summary(diff).counts);
process.exitCode = exitCode(diff, {strictCoverage: true});
```

## Matching and limitations

A match requires the exact catalog name, format, gettext context, plural index, source, translated text, finding kind and sets of changed options. Order and location may change. Repeated findings match one-to-one. This conservative rule reopens a finding after a wording edit. Renames are treated as missing and new catalogs. The same catalog name cannot occur twice in one input. A result marked gone only means that exact record disappeared.

Inputs must be complete UTF-8 Flagproof reports up to 16 MiB each with matching scanner versions. Tested with 0.1.0. Keep both raw reports private when messages are sensitive. Summaries omit source, target and context, but still name files and options. Delta cannot prove a translation is correct or detect a problem missed by the scanner. Review the underlying text and scan coverage.

## Reproduce and contribute

[Replay the local experiment](REPLAY.md) on Git, GNU nano and GNU Wget catalogs. It includes a controlled regression that leaves the total unchanged and a deliberately omitted catalog.

Run `node build.mjs` after changing `viewer.js`, `review.html.in`, `delta.mjs` or either demo. Commit the regenerated `review.html`. Run `npm run check` to verify a reproducible build and run the tests. The viewer smoke test uses a small DOM stub. For a browser check, load the demo, filter to New, search for `--formato`, swap inputs, switch language and inspect the downloaded JSON. For bug reports please include a minimal example with invented messages, the expected result and your scanner version.
