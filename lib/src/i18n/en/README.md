[![npm version](https://badge.fury.io/js/markdown-to-jsx.svg)](https://badge.fury.io/js/markdown-to-jsx) [![downloads](https://badgen.net/npm/dy/markdown-to-jsx)](https://npm-stat.com/charts.html?package=markdown-to-jsx)

`markdown-to-jsx` is a gfm+commonmark compliant markdown parser and compiler toolchain for JavaScript and TypeScript-based projects. It is extremely fast, capable of processing large documents fast enough for real-time interactivity.

Some special features of the library:

- Raw HTML in your markdown becomes real elements, without `dangerouslySetInnerHTML`.

- You can override any HTML tag the compiler or `<Markdown>` component renders, to add props or swap in a component of your own.

- Every GFM syntax is supported, including tables, task lists, strikethrough, autolinks, and tag filtering, plus `==highlight==` for `<mark>`.

- Fenced code blocks with [highlight.js](https://highlightjs.org/) support; see [Syntax highlighting](#syntax-highlighting) for instructions on setting up highlight.js.

<h2>Table of Contents</h2>

<!-- TOC -->

- [Upgrading](#upgrading)
  - [From v8.x to v9.x](#from-v8x-to-v9x)
  - [From v7.x to v8.x](#from-v7x-to-v8x)
- [Installation](#installation)
- [Usage](#usage)
  - [Entry Points](#entry-points)
    - [Main](#main)
    - [React](#react)
      - [React Server Components RSC](#react-server-components-rsc)
    - [React Native](#react-native)
    - [SolidJS](#solidjs)
    - [Vue.js](#vuejs)
    - [HTML](#html)
    - [Markdown](#markdown)
  - [Library Options](#library-options)
    - [All Options](#all-options)
    - [options.createElement](#optionscreateelement)
    - [options.forceWrapper](#optionsforcewrapper)
    - [options.overrides](#optionsoverrides)
    - [options.evalUnserializableExpressions](#optionsevalunserializableexpressions)
    - [options.ignoreHTMLBlocks](#optionsignorehtmlblocks)
    - [options.renderRule](#optionsrenderrule)
    - [options.sanitizer](#optionssanitizer)
    - [Raw HTML sanitization](#raw-html-sanitization)
    - [options.slugify](#optionsslugify)
    - [options.wrapper](#optionswrapper)
      - [Other useful recipes](#other-useful-recipes)
    - [options.wrapperProps](#optionswrapperprops)
  - [Syntax highlighting](#syntax-highlighting)
  - [Handling shortcodes](#handling-shortcodes)
  - [Streaming Markdown](#streaming-markdown)
  - [Usage with Preact](#usage-with-preact)
  - [AST Anatomy](#ast-anatomy)
    - [Node Types](#node-types)
    - [Example AST Structure](#example-ast-structure)
    - [Type Checking](#type-checking)
  - [Gotchas](#gotchas)
- [Changelog](#changelog)
- [Donate](#donate)

<!-- /TOC -->

## Upgrading

### From v8.x to v9.x

**Breaking Changes:**

- **`ast` option removed**: The `ast: true` option on `compiler()` has been removed. Use the new `parser()` function instead to access the AST directly.

```typescript
/** v8 */ compiler('# Hello world', { ast: true })
/** v9 */ parser('# Hello world')
```

- **`namedCodesToUnicode` option removed**: The `namedCodesToUnicode` option has been removed. All named HTML entities are now supported by default via the full entity list, so custom entity mappings are no longer needed.

```typescript
/** v8 */ compiler('&le; symbol', { namedCodesToUnicode: { le: '\u2264' } })
/** v9 */ compiler('&le; symbol')
```

- **`tagfilter` enabled by default**: Dangerous HTML tags (`script`, `iframe`, `style`, `title`, `textarea`, `xmp`, `noembed`, `noframes`, `plaintext`, `base`, `body`, `html`, `link`, `meta`) are escaped by default across the React, HTML, Solid, Vue, and React Native outputs. The last five go beyond GFM's list because each one changes the whole page from anywhere in the document: `base` sends every relative link and image to another site, a stray `body` or `html` tag can restyle or hide the host page, a `meta` refresh redirects the page, and a `link` stylesheet loads someone else's CSS. As in GFM, only each tag's leading `<` is neutralized; any content and closing tag stay visible as inert text, and allowed nested tags inside a filtered parent still render normally.

```typescript
/** v8 */ tags rendered as JSX elements
/** v9 */ tags escaped by default (full source kept as inert text)
compiler('<script>alert("xss")</script>')
// React: <span>&lt;script&gt;alert("xss")&lt;/script&gt;</span>
// HTML:  &lt;script>alert("xss")&lt;/script>

/** Restore old behavior */
compiler('<script>alert("xss")</script>', { tagfilter: false })
```

**New Features:**

- **New `parser` function**: Provides direct access to the parsed AST without rendering. This is the recommended way to get AST nodes.

- **New entry points**: React-specific, HTML-specific, and markdown-specific entry points are now available for better tree-shaking and separation of concerns.

```typescript
// React-specific usage
import Markdown, { compiler, parser } from 'markdown-to-jsx/react'

// HTML string output
import { compiler, astToHTML, parser } from 'markdown-to-jsx/html'

// Markdown string output (round-trip compilation)
import { compiler, astToMarkdown, parser } from 'markdown-to-jsx/markdown'
```

**Migration Guide:**

1. **Replace `compiler(..., { ast: true })` with `parser()`**:

```typescript
/** v8 */ compiler(markdown, { ast: true })
/** v9 */ parser(markdown)
```

2. **Migrate React imports to `/react` entry point** (optional but recommended):

```typescript
/** Legacy */ import from 'markdown-to-jsx'
/** Recommended */ import from 'markdown-to-jsx/react'
```

3. **Remove `namedCodesToUnicode` option**: All named HTML entities are now supported automatically, so you can remove any custom entity mappings.

```typescript
/** v8 */ compiler('&le; symbol', { namedCodesToUnicode: { le: '\u2264' } })
/** v9 */ compiler('&le; symbol')
```

**Note:** The main entry point (`markdown-to-jsx`) continues to work for backward compatibility, but React code there is deprecated and will be removed in a future major release. Consider migrating to `markdown-to-jsx/react` for React-specific usage.

<details>
<summary>### Older Migration Guides</summary>

### From v7.x to v8.x

**Breaking Changes:**

- Type `ParserResult` renamed to `ASTNode` - If you were using `MarkdownToJSX.ParserResult` in your code, update to `MarkdownToJSX.ASTNode`

```typescript
/** v7 */ MarkdownToJSX.ParserResult[]
/** v8+ */ MarkdownToJSX.ASTNode[]
```

- Multiple `RuleType` enums consolidated into `RuleType.textFormatted` - If you were checking for `RuleType.textBolded`, `RuleType.textEmphasized`, `RuleType.textMarked`, or `RuleType.textStrikethroughed`, update to check for `RuleType.textFormatted` and read the node's `tag` (`strong`, `em`, `mark`, or `del`):

```typescript
/** v7 */ RuleType.textBolded
/** v8+ */ RuleType.textFormatted && node.tag === 'strong'
```

</details>

## Installation

Install `markdown-to-jsx` with your favorite package manager.

```shell
npm i markdown-to-jsx
```

## Usage

`markdown-to-jsx` exports a React component by default for easy JSX composition:

ES6-style usage\*:

```tsx
import Markdown from 'markdown-to-jsx'
import React from 'react'
import { createRoot } from 'react-dom/client'

createRoot(document.body).render(<Markdown># Hello world!</Markdown>)

/*
    renders:

    <h1>Hello world!</h1>
 */
```

\* **NOTE: JSX does not natively preserve newlines in multiline text. In general, writing markdown directly in JSX is discouraged and it's a better idea to keep your content in separate .md files and require them, perhaps using webpack's [raw-loader](https://github.com/webpack-contrib/raw-loader).**

### Entry Points

`markdown-to-jsx` provides multiple entry points for different use cases:

#### Main

The legacy default entry point exports everything, including the React compiler and component:

```tsx
import Markdown, { compiler, parser } from 'markdown-to-jsx'
```

_The React code in this entry point is deprecated and will be removed in a future major release, migrate to `markdown-to-jsx/react`._

#### React

For React-specific usage, import from the `/react` entry point:

```tsx
import Markdown, { compiler, parser, astToJSX } from 'markdown-to-jsx/react'

const jsxElement = compiler('# Hello world')

function App() {
  return <Markdown children="# Hello world" />
}

/** Or use parser + astToJSX */
const ast = parser('# Hello world')
const jsxElement2 = astToJSX(ast)
```

##### React Server Components (RSC)

The `Markdown` component automatically detects whether it's running in a React Server Component (RSC) or client environment and adapts accordingly. No 'use client' directive is required.

**Server Component (RSC) usage:**

```tsx
// Server Component - works automatically
import Markdown from 'markdown-to-jsx/react'

export default async function Page() {
  const content = await fetchMarkdownContent()
  return <Markdown>{content}</Markdown>
}
```

**Client Component usage:**

```tsx
// Client Component - also works automatically
'use client'
import Markdown from 'markdown-to-jsx/react'

export function ClientMarkdown({ content }: { content: string }) {
  return <Markdown>{content}</Markdown>
}
```

**Notes:**

- `MarkdownProvider` and `MarkdownContext` are client-only and become no-ops in RSC environments
- RSC rendering provides better performance by avoiding client-side hydration
- The component maintains identical output in both environments
- No migration needed for existing code

#### React Native

For React Native usage, import from the `/native` entry point:

```tsx
import Markdown, { compiler, parser, astToNative } from 'markdown-to-jsx/native'
import { View, Text, StyleSheet, Linking } from 'react-native'

const nativeElement = compiler('# Hello world', {
  styles: {
    heading1: { fontSize: 32, fontWeight: 'bold' },
    paragraph: { marginVertical: 8 },
    link: { color: 'blue', textDecorationLine: 'underline' },
  },
  onLinkPress: url => {
    Linking.openURL(url)
  },
})

const markdown = `# Hello world

This is a [link](https://example.com) with **bold** and *italic* text.
`

function App() {
  return (
    <View>
      <Markdown
        children={markdown}
        options={{
          styles: StyleSheet.create({
            heading1: { fontSize: 32, fontWeight: 'bold' },
            paragraph: { marginVertical: 8 },
            link: { color: 'blue', textDecorationLine: 'underline' },
          }),
          onLinkPress: url => {
            Linking.openURL(url)
          },
        }}
      />
    </View>
  )
}
```

**React Native-specific options:**

- `onLinkPress?: (url: string, title?: string) => void` - Custom handler for link presses (defaults to `Linking.openURL`)
- `onLinkLongPress?: (url: string, title?: string) => void` - Handler for link long presses
- `styles?: NativeStyles` - Per-key style overrides keyed by element type. Each key is narrowed to the style accepted by its target component (`TextStyle` for inline content and headings, `ViewStyle` for containers, `ImageStyle` for images).
- `wrapperProps?: ViewProps | TextProps` - Props for the wrapper component (defaults to `View` for block, `Text` for inline)

**Default styles:**

React Native output ships with a clean, minimal base stylesheet so markdown renders with a readable hierarchy out of the box: a heading size cascade, monospace code, spacing between blocks, a blockquote rule, and a table with a header row and aligned columns. Everything stays customizable. Each key in `styles` merges over the default for that element, so setting one property (say `heading1.color`) keeps the rest of the default. `styles.text` is a base applied under all rendered text, so you can set the font, color, and size for the whole document at once:

```tsx
<Markdown options={{ styles: { text: { color: '#333', fontSize: 17 } } }}>{content}</Markdown>
```

Override any element by its key. Every key is optional and merges over the default, so you change only the properties you name:

```tsx
<Markdown
  options={{
    styles: {
      heading1: { color: '#b91c1c' }, // change one property, keep the rest of the default
      blockquote: { borderLeftColor: '#b91c1c' },
      codeInline: { backgroundColor: '#f4f4f5' },
    },
  }}
>
  {content}
</Markdown>
```

The available keys, each typed to the style its target component accepts (`TextStyle`, `ViewStyle`, or `ImageStyle`):

- Text: `text` (the base under all rendered text), `paragraph`, `heading1` through `heading6`, `link`, `footnote`, `codeInline`, `strong`, `em`, `del`, `mark`, `listItemBullet`, `listItemNumber`
- Blocks: `blockquote`, `codeBlock`, `thematicBreak`, `image`
- Lists: `listOrdered`, `listUnordered`, `listItem`
- Tables: `table`, `tableHeader`, `tableHeaderCell`, `tableHeaderText` (the bold header run), `tableRow`, `tableCell`, `tableCellDivider` and `tableRowDivider` (the grid lines)
- GFM task: `gfmTask` (the drawn checkbox), `gfmTaskChecked` (the checked-state accent fill), `checkmark` (the checkmark glyph)

Raw HTML container tags (`div`, `section`, `article`, `ul`, `ol`, `li`, `th`, `td`, and similar) also take a style under their own tag name.

To replace an element's rendering entirely rather than restyle it, use `overrides`. Here is a fully themed configuration combining styles and overrides, plus a `renderRule` that swaps fenced code for a syntax highlighter:

```tsx
const Callout = ({ children }) => (
  <View style={{ borderLeftColor: '#3fb950', borderLeftWidth: 4, paddingLeft: 12 }}>{children}</View>
)

<Markdown
  options={{
    styles: {
      text: { color: '#c9d1d9' }, // base color for all text
      heading1: { color: '#f0f6fc', fontSize: 26 },
      link: { color: '#58a6ff', textDecorationLine: 'none' },
    },
    overrides: { blockquote: { component: Callout } },
    wrapperProps: { style: { backgroundColor: '#0d1117', padding: 12 } },
    renderRule(next, node, _renderChildren, state) {
      if (node.type === RuleType.codeBlock) {
        return <MySyntaxHighlighter key={state.key} code={node.text} lang={node.lang} />
      }
      return next()
    },
  }}
>
  {content}
</Markdown>
```

A fenced code block renders as `<pre><code>`, and neither element receives the fence's language, so language-aware code rendering (syntax highlighting, a KaTeX block for ```` ```latex ````) belongs in `renderRule`, where `node.lang` and `node.text` are available.

**Overrides:**

Overrides on native work the same as on web: `overrides` keys correspond to HTML tag names and fire for parsed markdown as well as raw HTML. For example, override `code` to swap inline backticks and the inner element of fenced code blocks, override `pre` to wrap fenced code, override `input` to render real checkbox visuals for GFM tasks, and override `ul`/`ol`/`li` to swap list containers and rows. Bullets and numbers remain library-controlled inside `li`.

When both a renderer-supplied style (`styles.codeInline`, `styles.gfmTask`, etc.) and `overrides[tag].props.style` are set, they merge as a React Native style array, and override-level styling wins on conflict.

**GFM task checkboxes:**

Task checkboxes (`- [x]`, `- [ ]`) route through an `<input type="checkbox">` tag that maps to `View` by default and renders a drawn checkbox: an outlined box that fills with an accent color and a checkmark when the task is done. The checkbox stands in for the list bullet, which is suppressed for task items. Restyle the box with `styles.gfmTask`, or override `input` to replace the visual entirely (for a real `<Image>` checkbox, animated state, etc.). Your override receives `checked`, `type: 'checkbox'`, `readOnly`, the merged `style`, and a `<Text>` child rendering `[x]` or `[ ]` as a fallback marker; consumers that fully customize the visual should ignore the child and render their own indicator from `props.checked`.

The list item wrapper around a task gets `flexDirection: 'row'` and `alignItems: 'flex-start'` applied by default, so the checkbox lines up with the first line of the label; the checkbox's own top margin then centers it against that line, which keeps it correctly placed even when the label wraps to multiple lines. Override these by passing your own `styles.listItem`: `mergeStyle` keeps the row defaults underneath, so any property you set wins on collision (e.g. supply `alignItems: 'center'` to vertically center the checkbox against the whole label instead).

**HTML Tag Mapping:**
HTML tags are automatically mapped to React Native components:

- `<img>` → `Image` component
- Block elements (`<div>`, `<section>`, `<article>`, `<blockquote>`, `<hr>`, `<input>`, `<ul>`, `<ol>`, `<li>`, `<table>`, etc.) → `View` component
- Inline elements (`<span>`, `<strong>`, `<em>`, `<a>`, headings, `<code>`, etc.) → `Text` component
- Type 1 blocks (`<pre>`, `<script>`, `<style>`, `<textarea>`) → `View` component

**Mixing text and blocks:** React Native cannot nest an image or view inside text, so an inline container (a paragraph, heading, emphasis, or link) that holds an image or block-level content renders as a `View` instead of a `Text`. Its text is grouped into a `Text` so it still flows on one line, the image renders as its own element, and an image inside a link stays tappable through a `Pressable`. A container that holds only text renders as a `Text`.

**Note:** Links are underlined by default for better accessibility and discoverability. You can override this via the `styles.link` option.

**Note:** Footnote reference markers (`[^1]`, with a definition) render as a superscript, matching the `<sup>` the web renderers emit. React Native cannot raise or shrink inline text through styles (it ignores `verticalAlign` and transforms on inline text), so numeric markers use Unicode superscript glyphs (`¹²³`), which the font draws raised and sized relative to the surrounding text on their own. Non-numeric identifiers (`[^note]`) render as plain text. Style the marker via the `styles.footnote` option.

#### SolidJS

For SolidJS usage, import from the `/solid` entry point:

```tsx
import Markdown, {
  compiler,
  parser,
  astToJSX,
  MarkdownProvider,
} from 'markdown-to-jsx/solid'
import { createSignal } from 'solid-js'

// Static content
const solidElement = compiler('# Hello world')

function App() {
  return <Markdown children="# Hello world" />
}

// Reactive content (automatically updates when content changes)
function ReactiveApp() {
  const [content, setContent] = createSignal('# Hello world')
  return <Markdown>{content}</Markdown>
}

// Or use parser + astToJSX
const ast = parser('# Hello world')
const solidElement2 = astToJSX(ast)

// Use context for default options
function AppWithContext() {
  return (
    <MarkdownProvider options={{ sanitizer: customSanitizer }}>
      <Markdown># Content</Markdown>
    </MarkdownProvider>
  )
}
```

**SolidJS-specific features:**

- **Reactive content**: The `Markdown` component accepts signals/accessors for automatic updates when markdown content changes
- **Memoization**: The component parses again only when its content or options change
- **Context API**: Use `MarkdownProvider` to provide default options and avoid prop drilling

#### Vue.js

For Vue.js 3 usage, import from the `/vue` entry point:

```tsx
import Markdown, { compiler, parser, astToJSX } from 'markdown-to-jsx/vue'
import { h } from 'vue'

// Using compiler
const vnode = compiler('# Hello world')

// Using component
<Markdown children="# Hello world" />

// Or use parser + astToJSX
const ast = parser('# Hello world')
const vnode2 = astToJSX(ast)
```

**Vue.js-specific features:**

- **Vue 3 support**: Uses Vue 3's `h()` render function API
- **JSX support**: Works with Vue 3 JSX via `@vue/babel-plugin-jsx` or `@vitejs/plugin-vue-jsx`
- **HTML attributes**: Uses standard HTML attributes (`class` instead of `className`)
- **Component overrides**: Support for both Options API and Composition API components

#### HTML

For HTML string output (server-side rendering), import from the `/html` entry point:

```tsx
import { compiler, astToHTML, parser } from 'markdown-to-jsx/html'

const htmlString = compiler('# Hello world')

/** Or use parser + astToHTML */
const ast = parser('# Hello world')
const htmlString2 = astToHTML(ast)
```

#### Markdown

For markdown-to-markdown compilation (normalization and formatting), import from the `/markdown` entry point:

```typescript
import { compiler, astToMarkdown, parser } from 'markdown-to-jsx/markdown'

const normalizedMarkdown = compiler('Hello world\n===========\n\n* one\n* two')
// '# Hello world\n\n- one\n- two'

/** Or work with AST */
const ast = parser('Hello world\n===========')
const normalizedMarkdown2 = astToMarkdown(ast)
```

Two options change how the markdown is written:

- `useReferenceLinks` (default `false`) writes links and images as reference links. Each link or image gets its own numbered definition at the end of the document.
- `useSetextHeaders` (default `false`) writes level 1 and 2 headings as text underlined with `=` or `-`. Levels 3 to 6 keep their `#`.

```typescript
compiler('# Title\n\nSee [the docs](https://example.com).', {
  useReferenceLinks: true,
  useSetextHeaders: true,
})
// 'Title\n=====\n\nSee [the docs][ref1].\n\n[ref1]: https://example.com'
```

A code block or code span whose contents would be unsafe read as raw HTML or a link is written as `<pre><code>` or `<code>` with entities, because another renderer can read the markup around it as raw HTML. A browser shows the same characters, and other code keeps its fence or backticks. Control characters in link and image addresses are written percent-encoded (`%01`), so the output reads the same way when parsed again.

### Library Options

#### All Options

| Option                          | Type                          | Default  | Description                                                                                                                       |
| ------------------------------- | ----------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `breaks`                        | `boolean`                     | `false`  | Render a single line break inside a paragraph, heading, or footnote as a `<br>` instead of joining the lines with a space. Text inside inline HTML tags keeps its line breaks. |
| `createElement`                 | `function`                    | -        | Custom createElement behavior (React/React Native/SolidJS/Vue only). See [createElement](#optionscreateelement) for details.      |
| `disableAutoLink`               | `boolean`                     | `false`  | Disable automatic conversion of bare URLs to anchor tags.                                                                         |
| `disableFrontmatter`            | `boolean`                     | `false`  | Read a `---` on the document's first line as a thematic break instead of the start of YAML frontmatter.                           |
| `disableParsingRawHTML`         | `boolean`                     | `false`  | Disable parsing of raw HTML into JSX.                                                                                             |
| `enforceAtxHeadings`            | `boolean`                     | `true`   | Require a space between `#` and heading text (CommonMark). Set `false` to also read `#heading` as a heading.                      |
| `evalUnserializableExpressions` | `boolean`                     | `false`  | ⚠️ Eval unserializable props (DANGEROUS). See [evalUnserializableExpressions](#optionsevalunserializableexpressions) for details. |
| `forceBlock`                    | `boolean`                     | `false`  | Force all content to be treated as block-level.                                                                                   |
| `forceInline`                   | `boolean`                     | `false`  | Force all content to be treated as inline.                                                                                        |
| `ignoreHTMLBlocks`              | `boolean`                     | `false`  | Disable parsing of HTML blocks, treating them as plain text.                                                                      |
| `forceWrapper`                  | `boolean`                     | `false`  | Force wrapper even with single child (every output except markdown). See [forceWrapper](#optionsforcewrapper) for details.        |
| `overrides`                     | `object`                      | -        | Override HTML tag rendering. See [overrides](#optionsoverrides) for details.                                                      |
| `preserveFrontmatter`           | `boolean`                     | `false`  | Include frontmatter in rendered output (as `<pre>` for HTML/JSX, included in markdown). Behavior varies by compiler type.         |
| `renderRule`                    | `function`                    | -        | Custom rendering for AST rules. See [renderRule](#optionsrenderrule) for details.                                                 |
| `sanitizer`                     | `function`                    | built-in | Custom URL sanitizer function. See [sanitizer](#optionssanitizer) for details.                                                    |
| `slugify`                       | `function`                    | built-in | Custom slug generation for heading IDs. See [slugify](#optionsslugify) for details.                                               |
| `optimizeForStreaming`          | `boolean`                     | `false`  | Suppress rendering of incomplete markdown syntax for streaming. See [Streaming Markdown](#streaming-markdown) for details.        |
| `tagfilter`                     | `boolean`                     | `true`   | Escape dangerous HTML tags (`script`, `iframe`, `style`, etc.) so raw HTML cannot run scripts or take over the page.              |
| `useReferenceLinks`             | `boolean`                     | `false`  | Write links and images as reference links, each with its own numbered definition at the end (markdown output only).              |
| `useSetextHeaders`              | `boolean`                     | `false`  | Write level 1 and 2 headings underlined with `=` or `-` instead of `#` (markdown output only).                                    |
| `wrapper`                       | `string \| component \| null` | `'div'`  | Wrapper element for multiple children (every output except markdown; `'span'` when `forceInline` is set). See [wrapper](#optionswrapper) for details. |
| `wrapperProps`                  | `object`                      | -        | Props for wrapper element (every output except markdown). See [wrapperProps](#optionswrapperprops) for details.                   |

#### options.createElement

Sometimes, you might want to override the `React.createElement` default behavior to hook into the rendering process before the JSX gets rendered. This might be useful to add extra children or modify some props based on runtime conditions. The function mirrors the `React.createElement` function, so the params are [`type, [props], [...children]`](https://reactjs.org/docs/react-api.html#createelement):

```javascript
import Markdown from 'markdown-to-jsx'
import React from 'react'
import { createRoot } from 'react-dom/client'

const md = `
# Hello world
`

createRoot(document.body).render(
  <Markdown
    children={md}
    options={{
      createElement(type, props, children) {
        return (
          <div className="parent">
            {React.createElement(type, props, children)}
          </div>
        )
      },
    }}
  />
)
```

#### options.forceWrapper

By default, the compiler does not wrap the rendered contents if there is only a single child. You can change this by setting `forceWrapper` to `true`. If the child is inline, it will not necessarily be wrapped in a `span`.

```tsx
// Using `forceWrapper` with a single, inline child…
<Markdown options={{ wrapper: 'aside', forceWrapper: true }}>
  Mumble, mumble…
</Markdown>

// renders

<aside>Mumble, mumble…</aside>
```

#### options.overrides

Override HTML tag rendering or render custom React components. Three use cases:

**1. Remove tags:** Return `null` to completely remove tags (beyond `tagfilter` escaping):

```tsx
<Markdown options={{ overrides: { iframe: () => null } }}>
  <iframe src="..."></iframe>
</Markdown>
```

**2. Override HTML tags:** Change component, props, or both:

```tsx
const MyParagraph = ({ children, ...props }) => <div {...props}>{children}</div>

<Markdown options={{ overrides: { h1: { component: MyParagraph, props: { className: 'foo' } } } }}>
  # Hello
</Markdown>

/** Simplified */ { overrides: { h1: MyParagraph } }
```

**3. Render React components:** Use custom components in markdown:

```tsx
import DatePicker from './date-picker'

const md = `<DatePicker timezone="UTC+5" startTime={1514579720511} />`

<Markdown options={{ overrides: { DatePicker } }}>{md}</Markdown>
```

**Important notes:**

- **Which key a tag matches:** a tag that starts with an uppercase letter is a component and matches its key ignoring case, so `<Card>`, `<CARD>`, and `<CaRd>` all find a `Card`, `card`, or `CARD` key. A tag that starts with a lowercase letter is HTML, so `<card>` never finds a `Card` key.
- **A lowercase tag's override receives its attributes as written text**, `{…}` included: with `{ a: MyLink }`, `<a data={{"a":1}}>` gives MyLink `data="{{"a":1}}"` to parse as it sees fit. Event handlers on it are kept on the parsed node for [renderRule](#optionsrenderrule) and `parser()`, and never reach MyLink or the page.
- **JSX props are intelligently parsed** (v9.1+) on a capitalized tag that matches a key in `overrides`:
  - Arrays and objects: `data={[1, 2, 3]}` → parsed as `[1, 2, 3]`
  - Booleans: `enabled={true}` → parsed as `true`
  - Event handlers: `onClick={() => ...}` and other non-function `on*` props (brace expressions, strings, and bare booleans, including `attr:on*`, `bool:on*`, and `prop:on*`) → kept on the parsed node for [renderRule](#optionsrenderrule) and `parser()`, and dropped before rendering in every compiler unless opt-in [evalUnserializableExpressions](#optionsevalunserializableexpressions) evaluates them to real functions
  - Other unserializable expressions: non-`on*` functions (`renderRow={() => ...}`) and variables (`value={someVar}`) → still arrive as strings
- **A tag with no matching key is HTML**, whatever its casing: every attribute value stays as written, `{…}` included, and event handlers are removed. `<Table data={[1, 2, 3]} />` with no `Table` key gives `data="{[1, 2, 3]}"`. To receive parsed props, in a component or in [renderRule](#optionsrenderrule), list the tag in `overrides`.
- Some props are preserved: `a` (`href`, `title`), `img` (`src`, `alt`, `title`), `input[type="checkbox"]` (`checked`, `readonly`), `ol` (`start`), `td`/`th` (`style`)
- Element mappings: `span` for inline text, `code` for inline code, `pre > code` for code blocks

#### options.evalUnserializableExpressions

**⚠️ SECURITY WARNING: STRONGLY DISCOURAGED FOR USER INPUTS**

When enabled, attempts to eval expressions in JSX props that cannot be serialized as JSON (functions, variables, complex expressions), on a capitalized tag that matches a key in `overrides`. This uses `eval()` which can execute arbitrary code. Any other tag is HTML and is never evaluated.

**By default (recommended)**, unserializable expressions are kept as strings for security:

```tsx
import { parser } from 'markdown-to-jsx'

const ast = parser('<Button onClick={() => alert("hi")} />', {
  overrides: { Button: 'button' },
})
// ast[0].attrs.onClick === "() => alert(\"hi\")" (string, safe)

// Arrays and objects are automatically parsed (no eval needed):
const ast2 = parser('<Table data={[1, 2, 3]} />', {
  overrides: { Table: 'table' },
})
// ast2[0].attrs.data === [1, 2, 3] (parsed via JSON.parse)
```

**ONLY enable this option when:**

- The markdown source is completely trusted (e.g., your own documentation)
- You control all JSX components and their props
- The content is NOT user-generated or user-editable

**DO NOT enable this option when:**

- Processing user-submitted markdown
- Rendering untrusted content
- Building public-facing applications with user content

**Example of the danger:**

```tsx
// User-submitted markdown with malicious code
const userMarkdown = '<Component onClick={() => fetch("/admin/delete-all")} />'

// ❌ DANGEROUS - function will be executable
parser(userMarkdown, {
  evalUnserializableExpressions: true,
  overrides: { Component },
})

// ✅ SAFE - function kept as string
parser(userMarkdown, { overrides: { Component } }) // default behavior
```

**Safe alternative: Use renderRule for case-by-case handling:**

```tsx
// Instead of eval'ing arbitrary expressions, handle them selectively in renderRule.
// The tag needs a key in `overrides`: a tag with none is HTML and loses its handlers.
const handlers = {
  handleClick: () => console.log('clicked'),
  handleSubmit: () => console.log('submitted'),
}

compiler(markdown, {
  overrides: { TrustedComponent },
  renderRule(next, node) {
    if (
      node.type === RuleType.htmlBlock &&
      typeof node.attrs?.onClick === 'string'
    ) {
      // Option 1: Named handler lookup (safest)
      const handler = handlers[node.attrs.onClick]
      if (handler) {
        return <button onClick={handler}>{/* ... */}</button>
      }

      // Option 2: Selective eval with allowlist (still risky)
      if (
        node.tag === 'TrustedComponent' &&
        node.attrs.onClick.startsWith('() =>')
      ) {
        try {
          const fn = eval(`(${node.attrs.onClick})`)
          return <button onClick={fn}>{/* ... */}</button>
        } catch (e) {
          // Handle error
        }
      }
    }
    return next()
  },
})
```

This approach gives you full control over which expressions are evaluated and under what conditions.

#### options.ignoreHTMLBlocks

When enabled, the parser will not attempt to parse HTML blocks. HTML syntax will be treated as plain text and rendered as-is.

```tsx
<Markdown options={{ ignoreHTMLBlocks: true }}>
  {'<div class="custom">This will be rendered as text</div>'}
</Markdown>
```

#### options.renderRule

Supply your own rendering function that can selectively override how _rules_ are rendered (note, this is different than _`options.overrides`_ which operates at the HTML tag level and is more general). The `renderRule` function always executes before any other rendering code, giving you full control over how nodes are rendered. In React, React Native, Solid, and Vue it also sees the nodes those renderers normally skip (`refCollection`, `footnote`, and `frontmatter`); the markdown compiler passes it `refCollection` and `frontmatter`, and the HTML compiler passes it none of the three.

You can use this functionality to do pretty much anything with an established AST node; here's an example of selectively overriding the "codeBlock" rule to process LaTeX syntax using the `@matejmazur/react-katex` library:

````tsx
import Markdown, { RuleType } from 'markdown-to-jsx'
import TeX from '@matejmazur/react-katex'

const exampleContent =
  'Some important formula:\n\n```latex\nmathbb{N} = { a in mathbb{Z} : a > 0 }\n```\n'

function App() {
  return (
    <Markdown
      children={exampleContent}
      options={{
        renderRule(next, node, renderChildren, state) {
          if (node.type === RuleType.codeBlock && node.lang === 'latex') {
            return (
              <TeX as="div" key={state.key}>{String.raw`${node.text}`}</TeX>
            )
          }

          return next()
        },
      }}
    />
  )
}
````

**Accessing parsed HTML content:** For HTML blocks (like `<script>`, `<style>`, `<pre>`), `renderRule` can access the fully parsed AST in `children`:

```tsx
<Markdown
  options={{
    renderRule(next, node, renderChildren) {
      if (node.type === RuleType.htmlBlock && node.tag === 'script') {
        // Access parsed children for custom rendering
        const parsedContent = node.children || []
        return <CustomScript content={parsedContent} />
      }
      return next()
    },
  }}
>
  <script>Hello **world**</script>
</Markdown>
```

#### options.sanitizer

A built-in URL sanitizer checks every link and image address, so a `javascript:` link or image source never reaches the page. Addresses that pass are percent-encoded the same way in both cases. The sanitizer receives the address, the HTML tag it belongs to, and the attribute name (`'a', 'href'` for a link, `'img', 'src'` for an image), and returns the address to keep or `null` to drop it. Given the tag and attribute, the built-in function also drops an SVG data URL (`data:image/svg+xml`) everywhere but an image source, because a browser runs the SVG's script when it opens one as a page. Called with the address alone, it keeps it. The built-in function is available as a library export called `sanitizer`.

To use your own rules, pass a function as `options.sanitizer`:

<!-- biome-ignore format: keep example fences intact -->
```tsx
// sanitizer in this situation would receive:
// ('javascript:alert("foo")', 'a', 'href')

<Markdown options={{ sanitizer: (value, tag, attribute) => value }}>
  {`[foo](javascript:alert("foo"))`}
</Markdown>

// or

compiler('[foo](javascript:alert("foo"))', {
  sanitizer: value => value,
})
```

#### Raw HTML sanitization

Raw HTML in your markdown is sanitized automatically in every renderer (React, React Native, HTML, Markdown, Solid, and Vue), so untrusted input cannot smuggle a script into your output. This is always on and independent of `options.sanitizer`, which governs URL schemes alone.

Removed before rendering:

- Inline event handlers: `onclick`, `onerror`, `onload`, and any other `on*` attribute.
- URL attributes carrying a `javascript:`, `vbscript:`, or non-image `data:` scheme, in `href`, `src`, `action`, `formaction`, `poster`, `cite`, `background`, `data`, `longdesc`, and `xlink:href` (or `xlinkHref`). Schemes hidden behind HTML entities such as `java&#9;script:` or a semicolon-less `&#106avascript:` are decoded and caught too.
- SVG data URLs (`data:image/svg+xml`) in those attributes, except an image source (unless `overrides` maps that tag to a component or another tag): `img` `src` and `srcset`, `source` `src` and `srcset`, `video` `poster`, `input` `src`, and `image` `src`, `srcset`, `href`, and `xlink:href`. A `<meta>` refresh URL counts as a link.
- The `content` attribute of a `<meta>` refresh whose URL carries one of those schemes, such as `content="0;url=javascript:alert(1)"`.
- The `srcdoc` attribute, on any tag.
- A `style` attribute that loads one of those schemes (`background:url(javascript:…)`, `image-set(…)`) or uses a legacy script hook (`expression()`, `-moz-binding`, `behavior`), including when CSS comments or escapes hide it.
- Attributes that only mean something to a framework: `innerHTML`, `outerHTML`, `dangerouslySetInnerHTML`, `ref`, and `children` (kept on your own components), plus anything above behind a Solid `attr:`, `prop:`, or `bool:` prefix.

Kept: safe attributes with their original formatting, `data:image` URLs, and non-handler props passed as expressions to your own components (`<Table data={[1, 2, 3]} />`, where `Table` is an `overrides` key). Non-function `on*` event handler attributes (including brace expressions such as `<MyButton onClick={fn} />` and bare boolean props such as `<MyButton onClick />`) stay on the parsed node for `renderRule` and `parser()`, and are dropped before rendering in every compiler (React, React Native, Solid, Vue, HTML, and markdown) so a component that spreads its props onto a DOM element cannot execute them; real function handlers produced when `evalUnserializableExpressions: true` is opted into still reach the component.

Dangerous tag names (`script`, `iframe`, `style`, and similar) are escaped separately by the [`tagfilter`](#all-options) option, which is on by default.

#### options.slugify

Each heading gets an HTML id built from its plain text content (formatting markers, link destinations, and image alt text are omitted; footnote markers contribute their display text). The built-in function lowercases the text, keeps the letters a to z (folding accented Latin letters, so `é` becomes `e` and `ß` becomes `ss`), the digits, and hyphens, turns spaces into hyphens, and drops everything else, so `# Hello World` gets `id="hello-world"`. When more than one heading produces the same id, a numeric suffix is added automatically (`foo`, `foo-1`, `foo-2`) so each id stays unique within that parse. A heading whose id would be empty, such as `# !!!`, gets no `id` attribute.

To build ids your own way, pass a function as `options.slugify`. It receives the heading's plain text and the built-in function, and the uniqueness suffix applies to whatever it returns. This helps when your headings use characters outside the Latin alphabet, such as Chinese or Japanese, which the built-in function drops. For example:

<!-- biome-ignore format: keep example fences intact -->
```tsx
<Markdown options={{ slugify: str => str }}># 中文</Markdown>
compiler('# 中文', { slugify: str => str })
```

The original function is available as a library export called `slugify`.

#### options.wrapper

When there are multiple children to be rendered, the compiler will wrap the output in a `div` by default, or a `span` when `forceInline` is set. With `forceInline`, the HTML compiler wraps a single child in that `span` too. You can override this default by setting the `wrapper` option to either a string (React Element) or a component.

```tsx
const str = '# Heck Yes\n\nThis is great!'

<Markdown options={{ wrapper: 'article' }}>{str}</Markdown>

compiler(str, { wrapper: 'article' })
```

##### Other useful recipes

To get an array of children back without a wrapper, set `wrapper` to `null`. This is particularly useful when using `compiler(…)` directly.

```tsx
compiler('One\n\nTwo\n\nThree', { wrapper: null })
// returns [<p>One</p>, <p>Two</p>, <p>Three</p>]
```

To render children at the same DOM level as `<Markdown>` with no HTML wrapper, set `wrapper` to `React.Fragment`. This will still wrap your children in a React node for the purposes of rendering, but the wrapper element won't show up in the DOM.

#### options.wrapperProps

Props to apply to the wrapper element when `wrapper` is used.

```tsx
<Markdown
  options={{
    wrapper: 'article',
    wrapperProps: { className: 'post', 'data-testid': 'markdown-content' },
  }}
>
  # Hello World
</Markdown>
```

### Syntax highlighting

When using [fenced code blocks](https://www.markdownguide.org/extended-syntax/#syntax-highlighting) with language annotation, that language will be added to the `<code>` element as `class="language-${language}"`. React, Solid, and Vue add a legacy `lang-${language}` alongside it. React Native passes no language to the element; see [React Native](#react-native) for highlighting there. On the web, you can use `options.overrides` to plug in a syntax highlighter, like this one using `highlight.js`:

```html
<!-- Add the following tags to your page <head> to automatically load hljs and styles: -->
<link
  rel="stylesheet"
  href="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.11.1/styles/obsidian.min.css"
/>

<script
  crossorigin
  src="https://unpkg.com/@highlightjs/cdn-assets@11.9.0/highlight.min.js"
></script>
```

````tsx
import { Markdown } from 'markdown-to-jsx'
import React from 'react'

const mdContainingFencedCodeBlock = '```js\nconsole.log("Hello world!");\n```\n'

function App() {
  return (
    <Markdown
      children={mdContainingFencedCodeBlock}
      options={{
        overrides: {
          code: SyntaxHighlightedCode,
        },
      }}
    />
  )
}

function SyntaxHighlightedCode(props) {
  const ref = React.useRef<HTMLElement | null>(null)

  React.useEffect(() => {
    if (ref.current && props.className?.includes('lang-') && window.hljs) {
      window.hljs.highlightElement(ref.current)

      // hljs won't reprocess the element unless this attribute is removed
      ref.current.removeAttribute('data-highlighted')
    }
  }, [props.className, props.children])

  return <code {...props} ref={ref} />
}
````

### Handling shortcodes

For Slack-style messaging with arbitrary shortcodes like `:smile:`, you can use `options.renderRule` to hook into the plain text rendering and adjust things to your liking, for example:

```tsx
import Markdown, { RuleType } from 'markdown-to-jsx'

const shortcodeMap = {
  smile: '🙂',
}

const detector = /(:[^:]+:)/

const replaceEmoji = (text: string): React.ReactNode => {
  return text.split(detector).map((part, index) => {
    if (part.startsWith(':') && part.endsWith(':')) {
      const shortcode = part.slice(1, -1)

      return <span key={index}>{shortcodeMap[shortcode] || part}</span>
    }

    return part
  })
}

function Example() {
  return (
    <Markdown
      options={{
        renderRule(next, node) {
          if (node.type === RuleType.text && detector.test(node.text)) {
            return replaceEmoji(node.text)
          }

          return next()
        },
      }}
    >
      {`On a beautiful summer day, all I want to do is :smile:.`}
    </Markdown>
  )
}
```

When you use `options.renderRule`, any React-renderable JSX may be returned including images and GIFs. Ensure you benchmark your solution as the `text` rule is one of the hottest paths in the system!

### Streaming Markdown

When rendering markdown content that arrives incrementally (e.g., from an AI/LLM API, WebSocket, or Server-Sent Events), you may notice raw markdown syntax briefly appearing before it renders properly. This happens because incomplete syntax like `**bold text` or `<CustomComponent>partial content` gets rendered as text before the closing delimiter arrives.

The `optimizeForStreaming` option hides half-written syntax until its closing delimiter arrives, so readers see text, never stray markers. It works across every renderer:

```tsx
import Markdown from 'markdown-to-jsx/react'

function StreamingMarkdown({ content }) {
  return <Markdown options={{ optimizeForStreaming: true }}>{content}</Markdown>
}
```

**LLM / AI chatbot integration:**

A common pattern is rendering streamed responses from LLM APIs (OpenAI, Anthropic, etc.) where tokens arrive one at a time. Without `optimizeForStreaming`, users see distracting flashes of raw markdown syntax between each token. With it enabled, incomplete structures are suppressed until the closing delimiter arrives, producing a smooth reading experience:

```tsx
import Markdown from 'markdown-to-jsx/react'
import { useState, useEffect } from 'react'

function ChatMessage({ stream }) {
  const [content, setContent] = useState('')
  const [done, setDone] = useState(false)

  useEffect(() => {
    // Accumulate tokens from the LLM stream
    stream.on('token', token => setContent(prev => prev + token))
    // Render the finished message as written
    stream.on('end', () => setDone(true))
  }, [stream])

  return <Markdown options={{ optimizeForStreaming: !done }}>{content}</Markdown>
}
```

Turn the option off for the final render. While it is on, the parser cannot tell half-written syntax from finished text, so a `*` or `_` that never gets a closing partner (such as `*args` or `_id`) stays hidden. Rendering the completed message with `optimizeForStreaming: false` shows it exactly as written.

**What it hides:**

These hide their markers while their text shows as it arrives:

- Unclosed bold/italic (`**text` or `*text` without closing): shows `text`
- Unclosed strikethrough (`~~text` without closing `~~`): shows `text`
- Unclosed links (`[text](url` without closing `)`): shows `text`
- Unclosed HTML tags (`<div>content` without `</div>`): shows `content`

These stay hidden whole until they are complete:

- Incomplete tag syntax (`<div attr="value` without closing `>`)
- Unclosed HTML comments (`<!-- comment` without `-->`)
- Unclosed inline code (`` `code `` without closing backtick)
- Incomplete tables (a header or divider row before the first data row); once the table renders, it stays put as further rows stream in, so it never flashes raw pipes or flickers between rows

When nothing is left to show, React and React Native return `null`.

**What renders normally (content visible as it streams):**

- Fenced code blocks - content is displayed as it arrives, waiting for closing fence

### Usage with Preact

Everything will work just fine! Simply [Alias `react` to `preact/compat`](https://preactjs.com/guide/v10/switching-to-preact#setting-up-compat) like you probably already are doing.

### AST Anatomy

The Abstract Syntax Tree (AST) is a structured representation of parsed markdown. Each node in the AST has a `type` property that identifies its kind, and type-specific properties.

**Important:** When the document defines references or footnotes, the first node in the AST is a `RuleType.refCollection` node that contains all of them (footnotes are stored with keys prefixed with `^`). This node is skipped during rendering but is useful for accessing reference data. Footnotes are automatically extracted from the refCollection and rendered in a `<footer>` element by both `compiler()` and `astToJSX()`.

#### Node Types

The AST consists of the following node types (use `RuleType` to check node types):

**Block-level nodes:**

- `RuleType.heading` - Headings (`# Heading`)
  ```tsx
  { type: RuleType.heading, level: 1, id: "heading", children: [...] }
  ```
- `RuleType.paragraph` - Paragraphs
  ```tsx
  { type: RuleType.paragraph, children: [...] }
  ```
- `RuleType.codeBlock` - Fenced code blocks (```)
  ```tsx
  { type: RuleType.codeBlock, lang: "javascript", text: "code content", attrs?: { "data-line": "1" } }
  ```
- `RuleType.blockQuote` - Blockquotes (`>`)
  ```tsx
  { type: RuleType.blockQuote, children: [...], alert?: "NOTE" }
  ```
- `RuleType.orderedList` / `RuleType.unorderedList` - Lists
  ```tsx
  { type: RuleType.orderedList, items: [[...]], start?: 1 }
  { type: RuleType.unorderedList, items: [[...]] }
  ```
- `RuleType.table` - Tables
  ```tsx
  { type: RuleType.table, header: [...], cells: [[...]], align: [...] }
  ```
- `RuleType.htmlBlock` - HTML blocks and JSX components

  ```tsx
  { type: RuleType.htmlBlock, tag: "div", attrs?: Record<string, any>, children?: ASTNode[], text?: string /* deprecated */ }
  ```

  **Note:** PascalCase JSX components and hyphenated custom elements nest their children when blank lines appear between the opening and closing tags, instead of leaking later siblings. Known HTML block tags (`div`, `figure`, and the rest of the CommonMark block set) behave the same way. Lowercase unknown tags follow CommonMark Type 7 and stop at the first blank line.

  **HTML Block Parsing (v9.2+):** HTML blocks are always fully parsed into the `children` property. The `renderRule` callback can access the fully parsed AST in `children` for all HTML blocks.

**Inline nodes:**

- `RuleType.text` - Plain text
  ```tsx
  { type: RuleType.text, text: "Hello world" }
  ```
- `RuleType.textFormatted` - Bold, italic, strikethrough (`~~`), and highlight (`==`), with `tag` set to `strong`, `em`, `del`, or `mark`
  ```tsx
  { type: RuleType.textFormatted, tag: "strong", children: [...] }
  ```
- `RuleType.codeInline` - Inline code (`` ` ``)
  ```tsx
  { type: RuleType.codeInline, text: "code" }
  ```
- `RuleType.link` - Links
  ```tsx
  { type: RuleType.link, target: "https://example.com", title?: "Link title", children: [...] }
  ```
- `RuleType.image` - Images
  ```tsx
  { type: RuleType.image, target: "image.png", alt?: "description", title?: "Image title" }
  ```

**Other nodes:**

- `RuleType.breakLine` - Hard line breaks (`  `)
- `RuleType.breakThematic` - Horizontal rules (`---`)
- `RuleType.gfmTask` - GFM task list items (`- [ ]`)
  ```tsx
  { type: RuleType.gfmTask, completed: false }
  ```
- `RuleType.ref` - Reference definition node (not rendered, stored in refCollection)
- `RuleType.refCollection` - Reference definitions collection (appears at AST root, includes footnotes with `^` prefix)
  ```tsx
  { type: RuleType.refCollection, refs: { "label": { target: "url", title: "title" } } }
  ```
- `RuleType.footnote` - Footnote definition node (not rendered, stored in refCollection)
- `RuleType.footnoteReference` - Footnote reference (`[^identifier]`)
  ```tsx
  { type: RuleType.footnoteReference, target: "#1", text: "1" }
  ```
- `RuleType.frontmatter` - YAML frontmatter blocks
  ```tsx
  { type: RuleType.frontmatter, text: "---\ntitle: My Title\n---" }
  ```
- `RuleType.htmlComment` - HTML comment nodes
  ```tsx
  { type: RuleType.htmlComment, text: " comment text " } // inline: the text between the markers
  { type: RuleType.htmlComment, text: "<!-- comment text -->" } // on its own line: the whole comment, emitted as written
  ```
- `RuleType.htmlSelfClosing` - Self-closing HTML tags
  ```tsx
  { type: RuleType.htmlSelfClosing, tag: "img", attrs?: { src: "image.png" } }
  ```

**JSX Prop Parsing (v9.1+):**

The parser intelligently parses JSX prop values on a capitalized tag that matches a key in `overrides`; every other tag keeps each value as written:

- Arrays/objects are parsed via `JSON.parse()`: `rows={[["a", "b"]]}` → `attrs.rows = [["a", "b"]]`
- Non-function `on*` event handler props (brace expressions, strings, and bare booleans, including `attr:on*`, `bool:on*`, and `prop:on*`) stay on the parsed AST for `renderRule` and `parser()` (`onClick={() => ...}` → `attrs.onClick = "() => ..."`) and are dropped before rendering in every compiler unless `evalUnserializableExpressions: true` evaluates them to real functions; non-`on*` functions (`renderRow={() => ...}`) and variables (`value={someVar}`) still arrive as strings
- Booleans are parsed: `enabled={true}` → `attrs.enabled = true`

#### Example AST Structure

````tsx
import { parser, RuleType } from 'markdown-to-jsx'

const ast = parser(`# Hello World

This is a **paragraph** with [a link](https://example.com).

[linkref]: https://example.com

```javascript
console.log('code')
```

`)

// AST structure:
[
  // Reference collection (first node, if references exist)
  {
    type: RuleType.refCollection,
    refs: {
      linkref: { target: 'https://example.com', title: undefined },
    },
  },
  {
    type: RuleType.heading,
    level: 1,
    id: 'hello-world',
    children: [{ type: RuleType.text, text: 'Hello World' }],
  },
  {
    type: RuleType.paragraph,
    children: [
      { type: RuleType.text, text: 'This is a ' },
      {
        type: RuleType.textFormatted,
        tag: 'strong',
        children: [{ type: RuleType.text, text: 'paragraph' }],
      },
      { type: RuleType.text, text: ' with ' },
      {
        type: RuleType.link,
        target: 'https://example.com',
        children: [{ type: RuleType.text, text: 'a link' }],
      },
      { type: RuleType.text, text: '.' },
    ],
  },
  {
    type: RuleType.codeBlock,
    lang: 'javascript',
    text: "console.log('code')",
  },
]

````

#### Type Checking

Use the `RuleType` enum to identify AST nodes:

```tsx
import { type MarkdownToJSX, RuleType } from 'markdown-to-jsx'

if (node.type === RuleType.heading) {
  const heading = node as MarkdownToJSX.HeadingNode
  console.log(`Heading level ${heading.level}: ${heading.id}`)
}
```

**When to use `compiler` vs `parser` vs `<Markdown>`:**

- Use `<Markdown>` when you need a simple React component that renders markdown to JSX.
- Use `compiler` when you need React JSX output from markdown (the component uses this internally).
- Use `parser` + `astToJSX` when you need the AST for custom processing before rendering to JSX, or just the AST itself.

### Gotchas

**JSX prop parsing (v9.1+):** Arrays and objects in JSX props are automatically parsed on a capitalized tag listed in `overrides` (here `{ Table }`):

<!-- biome-ignore format: keep example fences intact -->
```tsx
// In markdown:
<Table
  columns={['Name', 'Age']}
  data={[
    ['Alice', 30],
    ['Bob', 25],
  ]}
/>

// In your component (v9.1+):
const Table = ({ columns, data, ...props }) => {
  // columns is already an array: ["Name", "Age"]
  // data is already an array: [["Alice", 30], ["Bob", 25]]
  // No JSON.parse needed!
}

// For backwards compatibility, check types:
const Table = ({ columns, data, ...props }) => {
  const parsedColumns =
    typeof columns === 'string' ? JSON.parse(columns) : columns
  const parsedData = typeof data === 'string' ? JSON.parse(data) : data
}
```

**Event handler props are dropped before rendering.** Non-function `on*` event handler props (brace expressions, strings, and bare booleans, including `attr:on*`, `bool:on*`, and `prop:on*`) stay on the parsed node for [renderRule](#optionsrenderrule) and `parser()` and are dropped before rendering in every compiler unless opt-in [evalUnserializableExpressions](#optionsevalunserializableexpressions) evaluates them to real functions. Non-`on*` unserializable expressions (including non-handler functions like `renderRow={() => ...}` and variables like `value={someVar}`) still arrive as strings.

**HTML indentation:** You can indent the HTML in your markdown freely. Leading whitespace in an HTML block is trimmed based on the first line's indentation, so indented lines inside it are not read as code blocks.

**Code in HTML:** To put a fenced code block inside an HTML tag, leave a blank line after the opening tag and another before the closing tag. Without them, the HTML output keeps the fence as raw text, as CommonMark requires:

````md
<div>

```js
var code = here();
```

</div>
````

**Very deep nesting:** Emphasis or quotes nested past a fixed depth stay literal text, and every renderer stops rendering an AST past a fixed depth, so input written to overflow the call stack renders instead of crashing your app.

## Changelog

See [Github Releases](https://github.com/quantizor/markdown-to-jsx/releases).

## Donate

Like this library? It's developed entirely on a volunteer basis; chip in a few bucks if you can via the [Sponsor link](https://github.com/sponsors/quantizor)!
