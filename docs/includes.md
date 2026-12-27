# Selected-source include resolution

Relative includes work in both the static explorer and CLI. Every
referenced file must be explicitly selected. Core resolves names from an in-memory
bundle; includes never cause a filesystem read or a network fetch.

For a sibling bundle, import `main.journal` and `child.journal` together:

```journal
; main.journal
include child.journal
```

For nested journals, use **Import journal folder** where supported. It preserves
`webkitRelativePath` in the worker. The picker reads every file in that folder;
choose a folder containing only journals. Multiple-file selection and ordinary
drag-and-drop remain available for flat bundles; they do not infer dropped folder
hierarchies. A replacement import forgets the previous bundle, including its targets.

For CLI check, balance, or server, select every target explicitly:

```sh
pnpm jledger -f main.journal -f parts/child.journal check
pnpm jledger -f main.journal -f parts/child.journal server
```

The CLI supplies canonical selected files with names relative to their common
directory. That directory is a virtual naming root, not permission to read anything
else there. File precedence is unchanged. Reload rereads the original allowlist;
editing an include to reference another file does not grant access to that file.
Selected-path symlink substitution is rejected on reread, and final symlink opens
are refused. Hostile same-user filesystem races remain outside the local-tool
privacy boundary described in architecture.md.

## Supported subset and accounting behavior

- Paths use `/` and are case-sensitive. Targets contain only letters, numbers,
  ordinary ASCII spaces, dots, underscores, hyphens, slashes and the wildcards below. `./` and `../`
  are allowed when they stay within the selected hierarchy. Intermediate directories must be evidenced by
  selected paths; a missing directory or file cannot be normalized away.
- A semicolon comment may follow whitespace after the target. Quoted names,
  tabs inside targets, recursive patterns, environment/tilde expansion, URLs,
  absolute paths, drive letters, and backslashes are errors. Matching never fetches files,
  decodes URLs or guesses a basename.
- Unreferenced selected files are entry points, in selection order. Children are
  expanded at the include directive, in directive order. Selecting a child makes
  it available; it does not also count it as a second entry point. This source
  bundle policy differs from reference CLI commands with independently repeated
  parent/child `-f` entry points.
- Every include expands its target again, including equivalent paths and
  children shared between roots. Each expansion inherits the context at that
  directive. Two references to one annual fee file can post the same source
  lines in different years. Remove duplicate directives to count a fee once.
- Transactions do not span include/file boundaries. Unknown directives, malformed costs,
  unsupported assignments, unsupported date forms,
  and other unsupported financial syntax in children still disable every report.
  Plain `=` assertions validate across the expanded bundle in effective posting-date
  order. Includes do not make incomplete totals usable.

### Explicit journal reader

The optional lowercase `journal:` prefix selects the native journal reader.
Write the relative path immediately after the colon. For example, use
`include journal:space parts/child journal.journal` for a literal path or
`include journal:months/*.journal` for a wildcard. Both forms follow the same
selection, directory, ordering and expansion limits as ordinary includes.
Selecting an entire folder still makes every unreferenced file an entry point.

hledger 1.52 accepts both examples in the corpus. Ledger 3.3.2 rejects them.
Omit the prefix for portability. Other reader names, repeated prefixes and
whitespace after the colon produce a diagnostic.

### Wildcards

```journal
include months/2026-??.journal
include trips/*/expenses.journal
```

Each `?` matches one Unicode code point. A single `*` matches zero or more
characters within a path component. Neither crosses a slash. Start a component
with a literal dot to match hidden names. Patterns are case-sensitive and each
directive expands in Unicode code point order, so `10.journal` precedes
`2.journal`. Each child receives the parent context at that line.

Only supplied files participate. Zero matches disable reports. A partial
selection can still match, so check the selection before relying on the
totals. Unreferenced selected files (including hidden files) still count as
independent roots. Both adapters flag wildcard use. Bracket classes, `**`,
and parent steps after a wildcard are unsupported.

Paths with spaces are literal and **unquoted inside the journal**:

```journal
include monthly exports/january.journal
```

Select `main.journal` and `monthly exports/january.journal` together. CLI arguments
with spaces still need ordinary shell quoting:

```sh
pnpm jledger -f main.journal -f 'monthly exports/january.journal' check
```

Leading/trailing directive whitespace is trimmed; internal spaces, including doubled
spaces and spaces in directory names, remain exact name bytes. Spaces are never
collapsed, percent-decoded or substituted. Use the folder picker for nested paths.
Double/single quote delimiters and escapes in include targets remain errors: neither
pinned reference treats the sampled double-quoted target as shell-style quoting.
A semicolon comment after whitespace follows hledger behavior; Ledger 3.3.2 treats
that suffix as part of the filename and rejects the corpus sample. This is an
explicit acceptance difference, not broad include-language parity.

Core first validates the complete graph, including rootless cycles. Missing targets,
normalized path collisions, file/directory ambiguity, cycles and limits
produce source-located diagnostics. Invalid graphs are not financially interpreted.
Valid graphs retain original source names and line numbers, without concatenating
or rewriting source text. The browser performs mapping, graph traversal, parsing,
indexing, and reports in its worker; React still receives only summaries and rows.

## Limits and evidence

Selecting files and including each one once have no fixed file or byte cap.
For example, a single wildcard can include 10,000 distinct files. Available
memory still matters because the parser holds the selected sources and indexes.

- Cycles block reports. A chain may be up to 32 files deep, including its root.
  Siblings do not add depth.
- After the first visit to each file, the bundle can make 8,192 repeat visits
  and process 16,777,216 additional UTF-16 code units. Repeating a parent
  counts all descendants it revisits. The resolver also checks repeated targets
  while building the graph to bound memory before traversal.
- Wildcards search sorted paths starting at the literal prefix. The work budget
  is 16,777,216 plus four times the combined length of normalized selected paths.
  Pattern and candidate lengths (UTF-16 code units) and matching steps consume
  this budget. Overlapping searches and excessive retries can still exhaust it.
- After 8,192 invalid include directives, the resolver stops at the next
  directive. Valid directives do not consume this error allowance.

The resolver checks the graph before interpreting transactions. A failed check
blocks reports for the entire bundle.

The pinned corpus compares ordered postings and exact flat balances for simple
and nested includes against hledger 1.52 and Ledger 3.3.2, including literal
space/Unicode paths and inherited format/year/assertion scope. Unit/integration cases
cover path restrictions, missing/ambiguous targets, cycles, repeats, limits,
unsupported child syntax, symlink substitution, and selected-only reload. Browser
cases cover flat imports, real folder imports, replacement forgetting targets,
source drill-down, and a 13-file, 24,000-transaction include bundle. The existing
200,000-transaction regression is preserved.

Automatic disk discovery under an explicitly authorized root, recursive patterns,
and explicit root selection remain future work.
