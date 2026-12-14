# Contributing to markdown-to-jsx

First, welcome and thanks so much for your interest in helping to make this library the best it can be!

markdown-to-jsx is a CommonMark and GFM markdown parser with six outputs: React, React Native, Solid, Vue, HTML, and markdown. Its priorities, in order:

1. Correctness: output that follows the CommonMark and GFM specs and stays safe on untrusted input. The few places it knowingly differs from the specs are listed under "Known spec deviations" in [BACKLOG.md](BACKLOG.md).
2. Speed.
3. Small bundle size.

## Before you open a PR

1. Use [bun](https://bun.com) for everything (`bun install`, `bunx`), not npm.
2. Run `bun run hooks:install` once after cloning, so every commit runs the quality checks first.
3. Run `CI=1 bun run verify` and make sure it passes.
4. Add a changeset for any change a user would notice: run `bunx changeset` and describe the change in plain words.
5. Give the PR a [conventional commit](https://www.conventionalcommits.org/) title, such as `fix: keep list numbering after a code block`.

## Writing a PR

A good pull request includes a description of the change and any relevant links (security advisories, a reproduction sandbox, the GitHub issue).

Every fix comes with a regression test in all six output suites, not only the one where the bug showed up, so the outputs can't quietly drift apart. Test the unhappy paths too. The whole suite has to stay above the coverage floor, which `bun test --coverage` reports.

## Creating a New Integration

To add a new output format (Svelte, for example), follow the checklist in [specs/compilers.md, "Adding an output compiler"](specs/compilers.md#adding-an-output-compiler).

## Adding a New Language

We add languages in order of how many people speak them worldwide, following [Ethnologue's list](https://www.ethnologue.com/insights/most-spoken-language/): English, Mandarin Chinese, Hindi, Spanish, Arabic. The next language to add is the first one on that list without a folder under `lib/src/i18n/`.

A new language lives in its own folder, `lib/src/i18n/<lang>/`, with four files:

- `README.md`, a translation of `lib/README.md`
- `default-template.md`
- `gfm-spec.md`
- `markdown-spec.md`

Then:

1. Add the language to `lib/src/i18n/languages.ts`, and translate the demo site's labels in `lib/src/i18n/ui-strings.ts`.
2. Write a style guide at `standards/i18n-<lang>.md`: the dialect and tone, how each technical term is translated, and how to format numbers and headings. The Hindi and Chinese guides in `standards/` are good models.
3. In code examples, keep API names and package names in English, and translate the text, comments, and example markdown.
4. Run `bun run validate-i18n` and make sure it passes.
5. Add a patch changeset for the new language.

## Cutting a release

This is handled automatically via changesets.

## Code of Conduct

markdown-to-jsx is maintained by a diverse team and seeks to maintain a healthy, inclusive environment for contributors. Any slurs, hate speech, or other aggressions of that nature will not be tolerated and the relevant parties will be blocked from the repository. Zero exceptions, be professional.

Finally, please realize that this library is maintained by community volunteers. We are not compensated for our time and entitlement behavior will not be tolerated. You won't be blocked for acting this way, but don't expect a response.
