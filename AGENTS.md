You are maintaining markdown-to-jsx, a TypeScript CommonMark+GFM parser and six output compilers: react, native, solid, vue, html, markdown.

See README.md for library documentation. This file holds only structural invariants, must-practice guardrails, everyday commands, and the doc map. Depth, mechanisms, and general conventions live in standards/ and specs/. Never add narration, history, backlog entries, drift-prone figures, searchable code trivia, or a second copy of a homed fact; move misplaced lines home in the change that finds them.

Priorities

Correctness, speed, then small output size, in that order. Optimize for minification and tree shaking, and prefer ES5 syntax on hot paths.

Structural invariants

- Types are law: no `as any`, `!`, `@ts-nocheck`, or `@ts-expect-error` except negative-type tests naming the asserted error. Every tsconfig runs `strict`; `esModuleInterop` stays off everywhere except `native/`.
- Backward compatibility binds only the public API surface (exported functions, types, options, `lib/dist/*.d.ts`). Internal code is free to change.
- Runtime code under `lib/src/` has zero network dependencies or remote fetches (enforced by `lib/src/utils.spec.ts` and `scripts/hermetic-dist.ts`). Data dependencies are vendored and imported relatively.
- Every parse and render path is untrusted input (standards/security.md). Sanitization and raw HTML attribute screening (`on*`, `srcdoc`, dangerous URLs) run by default independent of `options.sanitizer`. `evalUnserializableExpressions` stays opt-in. Escape trusted internal constants too. Never widen an allowlist to make a test pass.
- All string operations complete in bounded linear time with no backtracking (standards/performance.md): no nested quantifiers, no adjacent overlapping captures, no `\s` across invalid newlines, no whole-document regex, no unbounded `indexOf`/`lastIndexOf`/`includes` in loops. Hot-path regex is limited to guarded fixed-token or character-set jumps (never whole constructs), with a shape test plus redos-smoke and scaling-smoke cases. Keep AST node shapes constant per node type. Prefer `$.CHAR_*` constants (`lib/src/constants.ts`).
- Compiler parity (specs/compilers.md): every fix lands and ships a regression test across all six compiler suites (react, native, solid, vue, html, markdown), asserting actual output structure (or why the primary assertion cannot apply). Renderer-agnostic AST logic lives in `lib/src/utils.ts`; each compiler uses its target framework's idioms.
- Code carries no comments except `/** */` contract doc comments on public `lib/dist/*.d.ts` declarations and functional directives (`biome-ignore` with reason, negative-type `@ts-expect-error`, pure annotations, JSX pragmas, shebangs, one-line temporary removal markers). Facts go in specs/, names, or tests.
- Never change `site/` demo visuals (shader, palette, layout, motion) without explicit consent, and never unit-test site aesthetics (specs/harnesses.md).

Must-practices

- Toolchain: use `bun`/`bunx`, never `npm`/`npx`. Type-check with `bun run typecheck`, never `bunx tsc` (TS5108). Lint and format with Biome (`bun run lint` / `bun run format`), never Prettier.
- Quality gates: `CI=1 bun run verify` must pass before any commit or push (`.githooks/pre-commit`, installed via `bun run hooks:install`; never `--no-verify`). Unit tests run under `(ulimit -S -t 10 && bun test)` with an 80% coverage floor (`bun test --coverage`); every `console.error` and unallowlisted `console.warn` fails the suite (`lib/src/__mocks__/console-leak.ts`).
- Testing: ship red/green tests in existing spec files in the same change. Every assertion has one valid outcome (no `toBeTruthy()`/`toBeDefined()`); assert code-produced text whole (`toBe`, `toEqual`, `toMatchInlineSnapshot()`), never via regex or substring matchers. Security changes test encoded and interleaved variants. New or null-returning inline scanners add a `scripts/scaling-smoke.ts` case.
- Emit, perf, site, and i18n gates: run `bun scripts/emit-selfcheck.ts` (dev and `NODE_ENV=production`) on emit changes and explain diffs before `--save`; run `bun run metrics:paired` before opening a PR touching `lib/src/` (`bun run size` after `bun run build`); run `bun build-site` before committing `lib/README.md`, `lib/llms.txt`, or library code changes; propagate `lib/README.md` edits to `lib/src/i18n/{en,hi,zh}/README.md` and run `bun run validate-i18n` (standards/i18n.md).
- Errors and dev logs: errors are well-typed and state active issue, location, and concrete fix without assuming internals. Guard every dev warning and debug log behind `process.env.NODE_ENV !== 'production'`.
- Code shape: alphabetize fields in new or edited types, interfaces, and object literals unless load-bearing (record why in the covering spec). Include units in identifiers (`timeoutMs`, `BUDGET_MS`). Never leave unused code.
- Git and releases: ask before the first push to a branch; rebase onto `origin/main` (no merge commits); never `git stash` (use a temporary commit); re-sync PR title and description against current branch code on every push. Use conventional commit syntax for commits and PR titles; never include attribution footers ("Generated with", "Co-authored-by"). Never edit version fields or publish by hand (use changesets; derive credits with `bun run changeset-credits`). Never add `trustedDependencies` without a one-line justification or lower `bunfig.toml`'s `minimumReleaseAge`.
- Docs and backlog: specs are authoritative and update before or with behavior changes; keep drift-prone measured numbers out of docs. `BACKLOG.md` is the only backlog (remove or trim resolved entries; never mark DONE). This file and `standards/` use terse plain text: dashes, no headers, no bold, no tables, no horizontal rules.

Commands

- Verify, lint, typecheck, test: `CI=1 bun run verify`, `bun run lint`, `bun run format`, `bun run typecheck`, `(ulimit -S -t 10 && bun test)`
- Build, size, site, i18n, entities: `bun run build`, `bun run size`, `bun build-site`, `bun run validate-i18n`, `bun entities`
- Perf, diff, emit: `bun run metrics:paired`, `bun profile`, `bun differential --a <r1> --b <r2>`, `bun scripts/emit-selfcheck.ts`, `bun scripts/checkout-ref.ts <rev>`
- Harnesses: `bun test:browser` / `bun test:browser:built` (`fixtures/cases.ts`), `bun test:native` / `bun test:native:built`, `bun bench` / `bun bench:all`

Reference documents

- standards/security.md - threat model, URL sanitization, raw HTML attribute screening, html-fuzz rules
- standards/performance.md - hot-path string handling, ReDoS shapes, AST representation, React dev-mode floor, benchmark methodology
- standards/conventions.md - engineering method, testing discipline, prose, changeset, PR, and review conventions
- standards/i18n.md - i18n file layout, README propagation, language ordering, translation and transliteration rules
- standards/i18n-hi.md, standards/i18n-zh.md - per-language term tables and style for `lib/src/i18n/{hi,zh}/`
- specs/parser.md - parser rules, block/inline mechanisms, frontmatter, entities, character classes, heading ids, streaming edge
- specs/compilers.md - shared compiler rules, per-compiler mechanisms, renderer parity, adding a compiler
- specs/tooling.md - build, verify, pre-commit, CI, gates, timing harness, release attribution, `lib/llms.txt`, generators
- specs/harnesses.md - conformance suites, shared case corpus (`fixtures/cases.ts`), browser, native, benchmarks, site demo
- BACKLOG.md - open work, known issues, deferred decisions
- CONTRIBUTING.md - human contributor guide
