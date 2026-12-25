# How to reproduce the comparison experiment

This experiment checks a practical failure mode. Comparing only the number of issues misses a new mistake when an old one disappears in the same edit.

## Run locally

Use Node.js 20+ and a local copy of the [Flagproof 0.1.0 scanner](https://github.com/zzy33666-source/flagproof/tree/b00cdb8f7d1c65c908a42c07b35345aab3f7d4b6). Run the command below from this repository, adjusting the module path if needed. Only run a scanner module you trust. It is loaded as JavaScript.

```sh
node replay.mjs ../flagproof/flagproof.mjs /usr/share/locale
```

The script reads installed Git, GNU nano and GNU Wget MO files. The directory layout is `<locale>/LC_MESSAGES/<project>.mo`. For a small example independent of installed catalogs, use `npm run demo` instead. No translation files are changed or published.

## One local run

The initial scan on Debian 13 using Node.js 24.24.0 checked 131,094 translated pairs in 87 catalogs and produced 107 findings. The input files correspond to this [scanner snapshot](https://github.com/zzy33666-source/flagproof/blob/b00cdb8f7d1c65c908a42c07b35345aab3f7d4b6/audit.json). Each row below compares a modified copy of the findings against the original scan.

| Controlled change in memory | New | Existing | Gone | Unscanned |
| --- | ---: | ---: | ---: | ---: |
| Reverse catalog and finding order and shift all positions by 10 | 0 | 107 | 0 | 0 |
| Also replace one finding with an invented `--dryrun` typo | 1 | 106 | 1 | 0 |
| Then omit the modified catalog entirely | 0 | 106 | 0 | 1 |

The omitted file was `zh_TW/LC_MESSAGES/wget.mo`. The comparator reported an absent catalog and kept its original finding out of the gone count. The test script asserts the expected relationships using the local number of findings. Counts and the omitted file can vary with the installation.

The ordering, position shifts, replacement and omission are simulated. This measures matching and coverage behavior. It does not establish downstream adoption, project endorsements, defect rates, translation quality or accuracy on future releases.
