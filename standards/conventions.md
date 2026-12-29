Engineering, testing, and writing conventions

General engineering and contributor conventions behind AGENTS.md. Applies to all code, tests, docs, commits, PRs, and public replies.

Method

- Think before you code: build a mental model first; when a bug appears, reason about how the model is wrong rather than only where the symptom shows.
- Data first, code second: choose the data structure before the algorithm; understand shape, volume, and access pattern first.
- Before calling work done, argue the case that it is wrong: hunt the input that breaks it, the claim you cannot support, the requirement you skipped.
- Fix at the cause, never via suppressions (swallowed catch, retry or sleep over a race, raised timeout, snapshot updated to green, disabled lint rule, `as any`, `|| ''` over undefined). Where the cause is genuinely out of reach, name the suppression plainly and log it to BACKLOG.md.
- Ground claims in fresh evidence: re-read the file, re-run the command, re-render before reporting; distinguish observed output from inference.
- When two views of state disagree, verify the primitive (read source, run by hand, check `--help`) before layering a workaround. Confirm any value you act on with a second instrument whose failure mode differs, and open referenced targets before asserting what they say.
- Before deleting a function or option, state its current behavior and confirm the replacement covers that exact behavior.
- Before a batch operation across similar inputs (six compilers, translated READMEs), validate a small sample covering every structurally distinct case and read output content, not only exit codes or counts.
- Prefer an experiment to reasoning from what you already have when a question is measurable.
- One fact, one home: derive values at point of use; after changing a behavior, name, or value, grep the repo for every recorded occurrence (docs, specs, translated READMEs, tests, doc comments, CI, AGENTS.md) and update in the same change.
- Simplicity is not optional: every abstraction justifies itself with concrete reuse and a net reduction in complexity; do not create a helper until a pattern appears at least three times and reduces total lines.
- Eliminate edge cases through better abstractions; catalog the population (usually all six compilers) before judging one instance.
- Prefer output shapes where an absence is visible; compose small, focused units; fail explicitly, recover independently (corrective over defensive code).
- Complete refactors end to end: remove orphaned code as a separate step and grep CI, specs, docs, tests, and scripts for deleted names (knip only finds unreferenced symbols).
- Do not create summary documents or status files; deliver summaries in conversation.

Testing

- Derive expected values from what the code should do, never by adjusting expectations to match observed output.
- Normalize volatile non-contractual regions (generated ids, timings) to stable placeholders while asserting every contractual byte.
- Treat snapshot drift as an unintended regression until proven otherwise.
- Renderer suites cover renderer behavior only; the parser suite covers parsing.
- Tests that assert on console warnings keep their spies (console-leak.ts fails on unspied warnings).

Prose, commits, PRs, and public communication

- American English (color, recognize, center); plain language over jargon, defining rare terms on first use; no em-dashes (use colon, comma, period, or and/or/but).
- Reader-facing copy (lib/README.md, translations, changesets) is warm plain language; agent-facing docs (specs, standards, AGENTS.md, BACKLOG.md, lib/llms.txt) are terse and precise.
- Commit messages serve their audience: public-facing code describes user impact, internal code describes codebase impact. Both stay concise and general.
- Amend formatter output into the unpushed commit that produced it rather than making a style-only commit.
- Changesets and PR descriptions are public-facing: describe the user-perceived change in plain terms with no internal mechanics, file paths, flag names, or parser/AST terminology, and no conventional-commit prefixes inside changeset bodies. Noteworthy changes and bugfixes get a changeset.
- Changeset bodies use declarative release-note voice (what changed, for whom), never first-person "I". Match existing `.changeset/*.md` entries.
- Before crediting anyone in a changeset, run `bun run changeset-credits [name]`; whoever the tool omits (a reporter, a fixer whose patch was rewritten) is added to commit authorship or notes as appropriate, not only prose.
- Issue and PR replies are first person from the maintainer and warm toward contributors: thank sincere reports, decline with a one-line reason and workaround where one exists, say you do not know rather than guess, omit internal triage or labeling, and carry only what the reader needs to act.
- Fix valid automated-reviewer comments and resolve their threads; reply inline and threaded only to disagree.

Docs and tooling hygiene

- Behavioral claims in specs or doc comments are assertions to verify against code, not narration; avoid hedges like "in spirit" or "effectively".
- Docs track current state, never completions, changelogs, or migration history. Version pins are load-bearing and stay.
- Build debugging and profiling helpers as general tools driven by the library's own APIs, extending existing harnesses (`benchmarks/`, `scripts/`) rather than leaving one-off scripts; keep scratch files outside the repo.
- Use `gfm-spec.md` (the largest fixture) plus adversarial inputs (thousands of `*`, unclosed delimiters) when touching parser hot paths.
- Biome runs per-path framework lint domains in `biome.jsonc` (react, reactNative, solid, vue, test, playwright) because react and solid conflict.
