#!/usr/bin/env bun
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { parser } from '../lib/src/parse.ts'

const BUDGET_MS = 200
const root = path.join(import.meta.dirname, '..')

function cpuMs(): number {
  const { system, user } = process.cpuUsage()
  return (system + user) / 1000
}

const LABEL_UNITS = {
  'mixed-case': 'aB',
  'padded-space': 'ab ',
  tabs: 'a\tb ',
} as const

const labelCases = [
  {
    input: `[${'ab '.repeat(33_333).trimEnd()}]\n\n[x]: /u`,
    name: 'label-100k-clean-usage',
  },
  ...Object.entries(LABEL_UNITS).map(([name, unit]) => ({
    input: `[${unit.repeat(Math.ceil(100_000 / unit.length))}]\n\n[x]: /u`,
    name: `label-100k-${name}-usage`,
  })),
]

const tableRow = (row: string) => `|a|b|\n|-|-|\n${row}`

const tableCases = [
  { input: tableRow('a|'.repeat(50_000)), name: 'table-row-pipes-100k' },
  {
    input: tableRow('\\|'.repeat(50_000)),
    name: 'table-row-escaped-pipes-100k',
  },
  { input: tableRow('`'.repeat(100_000)), name: 'table-row-backticks-100k' },
  {
    input: tableRow('` '.repeat(50_000)),
    name: 'table-row-spaced-backticks-100k',
  },
  {
    input: tableRow(`a${'`a|'.repeat(33_000)}`),
    name: 'table-row-code-pipes-100k',
  },
  {
    input: tableRow(`|${'a'.repeat(100_000)}|`),
    name: 'table-row-one-cell-100k',
  },
]

const cases: Array<{ name: string; input: string; budgetMs?: number }> = [
  ...labelCases,
  ...tableCases,
  { name: 'stars-8k', input: '*'.repeat(8000) },
  { name: 'underscores-8k', input: '_'.repeat(8000) },
  { name: 'unclosed-fence', input: `\`\`\`\n${'a'.repeat(4000)}` },
  { name: 'unclosed-emphasis', input: `*${'a'.repeat(4000)}` },
  {
    name: 'nested-html-200',
    input: `${'<div>'.repeat(200)}x${'</div>'.repeat(200)}`,
  },
  {
    name: 'long-paragraph-sparse-candidates',
    input: `${'lorem ipsum dolor '.repeat(20_000)}*x*`,
  },
  {
    name: 'long-paragraph-email-clamps',
    input: `${'word '.repeat(14)}a@b `.repeat(4000),
  },
  {
    name: 'gfm-spec',
    input: fs.readFileSync(path.join(root, 'lib/src/gfm-spec.md'), 'utf8'),
    budgetMs: 2000,
  },
]

var failed = 0
for (const c of cases) {
  const budget = c.budgetMs ?? BUDGET_MS
  const t0 = cpuMs()
  try {
    parser(c.input)
  } catch (err) {
    console.error(`FAIL ${c.name}: threw`, err)
    failed++
    continue
  }
  const elapsed = cpuMs() - t0
  const ok = elapsed <= budget
  console.log(
    `${ok ? 'OK' : 'FAIL'} ${c.name}: ${elapsed.toFixed(2)}ms CPU (budget ${budget}ms)`
  )
  if (!ok) {
    failed++
  }
}

if (failed > 0) {
  process.exit(1)
}
console.log('redos-smoke ok')
