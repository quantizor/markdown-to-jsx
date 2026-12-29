# markdown-to-jsx

## 9.12.2

### Patch Changes

- 396b284: Security: event handler attributes passed to custom component overrides (including expression and bare boolean forms such as `<MyButton onClick={fn} />` or `<MyButton onClick />`) are now dropped before rendering in every output, including React, React Native, and Solid. Before, those outputs passed the handler to the component as a string prop, which could run if the component spread its props onto a DOM element. Unsafe `style`, `<meta>` refresh `content`, URL-array props, and `data:image/svg+xml` URLs on overridden or renamed image tags are now dropped too. Real function handlers produced when opting into `evalUnserializableExpressions` still reach your component, and `renderRule` and `parser()` still receive the attribute. If you render markdown from people you don't fully trust, please upgrade.

  Thanks Neungburut Srirod for the report!

- 396b284: Fixes for entity decoding, framework providers, React re-renders, and HTML wrapper props:

  - HTML entity decoding no longer resolves `Object.prototype` names such as `&constructor;` or `&toString;` to native functions.
  - Vue `MarkdownProvider` and `Markdown` now use `defineComponent` with `setup()` so provided options and default slots work without warnings.
  - Solid `MarkdownProvider` and `Markdown` now propagate context lazily and preserve reactive signal updates.
  - React no longer duplicates alert blockquote headers when rendering the same parsed AST more than once.
  - HTML `wrapperProps` now drops event handler strings and preserves boolean attributes (`hidden: false` is omitted instead of rendering `hidden="false"`).

- 396b284: Security: escaping an unsafe or unclosed raw HTML opening tag (such as `<textarea>`, `<style>`, `<script>`, or `<svg>` with CDATA) in markdown output or in HTML output with `tagfilter` turned off now neutralizes the inner markup as well, so nested tags are no longer left live when passed to a browser or another markdown library. If you render markdown from people you don't fully trust, please upgrade.

  Thanks Neungburut Srirod for the report!

## 9.12.1

### Patch Changes

- 1cf4905: Security: attributes are now checked under the name they end up with on the page. Some unusual spellings were passed along as harmless and then turned into a `javascript:` link (Vue, Solid, Preact, and React rendered on the server) or into live HTML (Solid, including from the text after a code block's language, which `disableParsingRawHTML` didn't cover). If you render markdown from people you don't fully trust, please upgrade.

  Thanks zebbern for the report!

- 1cf4905: A raw HTML attribute the browser refuses to set no longer takes down the whole page. Markdown such as `<input type="file" value="x">` in React, Solid, and Vue, `<progress value="x">` in Solid, `<meter value="x">` in Solid and Vue, and names like `outerText` on custom elements in React and Solid made rendering throw in the browser, and in Vue `<div insertBefore="x">` broke every later update of that content, while `outerText` or `textContent` replaced it. They are now treated the way a browser treats them in plain HTML. An attribute named `constructor` also no longer produces a broken attribute name in React.
- 1cf4905: Security: untrusted markdown can no longer get script into the page through raw HTML that a browser reads differently from the library, such as a tag tucked inside another tag's attribute or a quote that pairs up in an unexpected place. This affected the React, HTML, Vue, and Solid outputs with default options. Every tag in raw HTML is now checked on its own, so it stays safe no matter where a browser starts reading. If you render markdown from people you don't fully trust, please upgrade.

  Thanks zebbern for the report!

## 9.12.0

### Minor Changes

- 1a7fa12: A new `breaks` option renders a single line break inside a paragraph, heading, or footnote as a line break (`<br>`) instead of joining the two lines with a space. Text inside inline HTML tags keeps its line breaks, and a heading that spans two lines gets a slightly different id (`foo-bar` instead of `foobar`). It's off by default.

### Patch Changes

- fd86c01: Inside a quote, an HTML tag or component followed by a line that leaves off the `>` (such as `> <x-y>a` with `h` on the next line) no longer leaves an invisible control character in the rendered text.
- 9e5361f: A tab inside the text of a quote or list item now stays a tab instead of turning into spaces, so `> a\tb` keeps its tab. Tabs now count as spaces where the CommonMark spec allows either: between a link's address and its title (`[a](/u\t"t")`) and before a heading's closing `#`. A tab at the end of a line inside a paragraph is now trimmed along with trailing spaces, as GitHub does. An inline code span that wraps onto an indented line now joins the two lines with one space, as the spec requires, instead of also keeping that line's indentation.
- 5f0a99c: Documents with long paragraphs parse faster: on the long-paragraph stress fixture, parsing is about 10 to 15% faster and HTML output about 5 to 7% faster, measured in paired runs against the previous code on one machine. Short documents perform the same as before, and output is unchanged.
- ef5002e: Several common document shapes parse faster, with identical output. Each figure below comes from paired runs against the previous code on one machine:

  - Tables with long cells parse up to 40% faster, and tables with short cells perform the same as before.
  - Documents with many reference-style links parse about 10% faster.
  - Files saved with Windows line endings compile 3 to 9% faster.
  - When streaming, a long final paragraph with few links parses about 20% faster.

  Typical documents perform the same as before.

- 1a7fa12: A line break made with two trailing spaces or a backslash now shows up inside a footnote, and in `forceInline` text in React, Solid, and Vue, as it already did in the HTML output. The indented lines of a multi-line footnote also no longer keep their indentation.
- 2f80df7: Text written right after an HTML closing tag, such as the `T` in `<p>A</p>T`, is no longer dropped when the next line starts another HTML block.

  Thanks Tejas Lamba!

- 5f0a99c: The HTML output now reads `forceInline` input the way the React, Solid, Vue, and React Native outputs do: the whole source is one run of inline text. Blank lines between paragraphs are kept instead of dropped, and everything block-level stays as written: headings, lists, quotes, footnotes, reference definition lines, and a leading frontmatter block all appear as literal text, and leading and trailing whitespace is kept. If you pass documents with frontmatter or footnotes to the HTML output with `forceInline` set, strip the frontmatter first or render without `forceInline`.

  The default wrapper under `forceInline` is a `span`, including when `forceWrapper` is set, and an explicit `wrapper` still takes precedence. Unlike the other outputs, the HTML output also wraps a single inline element in that `span`.

- 5f0a99c: A document that starts with a byte order mark (common in files saved by Windows editors) now renders correctly in the React, React Native, Solid, and Vue outputs. Before, the invisible mark kept the first line from being recognized, so a leading `# Heading` showed up as a paragraph with the `#` still visible, and a leading frontmatter block showed up as a heading instead of being hidden.
- fd86c01: Markdown written by the markdown output can no longer turn into a live HTML tag when another library renders it. A crafted document that opened a `<?` or `<!` block on the same line where an earlier one closed could come out as markdown that a renderer such as marked read as an HTML element with a working event handler. That output is now harmless. This matters if you pass untrusted markdown through the markdown output and then render the result with a different library.
- fd86c01: Text inside a `<pre>`, `<script>`, `<style>`, or `<textarea>` block is no longer cut off at a longer closing tag that starts with the same name, such as `</preamble>` inside a `<pre>`. React used to render `<pre>x</preamble> y</pre>` as just `x`.
- fd86c01: In the HTML and markdown outputs, a `<pre>`, `<script>`, `<style>`, or `<textarea>` block renamed through `overrides` now closes under its new name. Mapping `pre` to `div` used to write `<div>x</pre>`, and mapping it to `script` left the script open over the rest of the page.
- fd86c01: The `tagfilter` option, on by default, now also escapes `<base>`, `<body>`, `<html>`, `<link>`, and `<meta>` tags in the React, HTML, Solid, Vue, and React Native outputs, so they show up as plain text the way `<script>` does. Each of these tags can change the whole page from anywhere in a document: a `<base>` tag can send every relative link and image to another site, a stray `<body>` or `<html>` tag can restyle or hide the host page, a `<meta>` refresh can redirect the reader, and a `<link>` stylesheet can load someone else's CSS. This goes one step beyond GitHub Flavored Markdown's own list of filtered tags. Setting `tagfilter: false` still turns the whole filter off.

  A tag you map in `overrides` renders the way you mapped it, even when the tag, or the element you map it to, is one of the filtered tags. For example, `{ Embed: { component: 'iframe' } }` keeps rendering `<Embed src="…">` as an iframe. The HTML and markdown outputs apply a mapping only to some tag shapes, such as a self-closing tag on its own line or a tag pair inside a paragraph, and elsewhere keep the name written in the document. A filtered tag stays escaped unless an override maps it to a different component, so a `<Link>` you never registered is still escaped, and so is a filtered tag whose override only adds props.

## 9.11.0

### Minor Changes

- 7d72738: Parsing is 16% faster on average, and rendering to React, React Native, Solid, Vue, and HTML is 12% faster, on documents from a few words to 211 kB (Bun 1.4, Apple Silicon Mac mini, production builds). On Node 24, parsing is 27% faster and rendering to React, Solid, Vue, and HTML is 26% faster; in Chrome 157, the same figures are 16% and 14%. Bundles are 12% smaller gzipped for browsers and 18% smaller for Node.

  Raw HTML is screened more strictly. A `<meta>` refresh to a script URL, a `style` that loads a script (even when disguised), a `srcdoc` written in braces, and an event handler written in braces on a tag listed in `overrides` no longer reach the page, though React, React Native, and Solid components still receive that handler as a prop. In React and React Native, an attribute name with a colon in it, other than an `xlink:`, `xml:`, or `xmlns:` name, stays as written, where `<a h:ref="javascript:…">` used to become a working `href`. Image addresses are percent-encoded like link addresses, and an SVG data URL works only as an image. If you render markdown written by someone else, please upgrade.

  Parsing follows CommonMark and GFM more closely: highlight (`==`) needs a run of exactly two, as strikethrough does; a line missing its `>` or list indent continues a quote or list item only after a paragraph; a code span trims one space from each end only when both ends have one; a `]` inside an HTML element's content ends link text; lowercase `<!doctype html>` is raw HTML; and a bare email address may have `_` in its domain.

  Heading ids now spell accented Latin letters as their plain letters, and `ß` as `ss`, so `# Öl Straße` gets `id="ol-strasse"` where it got `l-strae`, and `# Łódź` gets `lodz` where it got `od`. Update any link to such a heading's old id. A heading whose id would be empty, such as `# !!!`, gets no `id`.

  React no longer throws on a code fence with a `style` attribute or on a `<textarea>` holding markup with `tagfilter` off, and React and React Native no longer throw on an attribute name ending in a colon (`<span a:="1">`).

  A document that is only frontmatter is read as frontmatter, and React Native accepts `preserveFrontmatter`. Converting to markdown now keeps escaped text, adjacent emphasis, email addresses, and frontmatter as written when the output is parsed again.

### Patch Changes

- 94aa18e, 7d72738: A `]` right after a web address is no longer part of the link, so `[see https://example.com/a]` links to `https://example.com/a` instead of `https://example.com/a%5D`. A `]` stays in the address when it closes a `[` there (`?a[0]=1`) or when more address text follows it.

  Thanks 0z5a!

- 2916490, 7d72738: Apps on Preact through `preact/compat` now see rendered markdown where the output was blank. React apps are unaffected.

  Thanks Sadra Ganjali!

- d42e8a9, 7d72738: Runs of three or more tildes inside a line no longer strike text through, as GFM specifies, so `a ~~~c~~~ b` stays plain text and `a ~~~~ b` keeps its tildes.

  Thanks Anubhav Lal!

- 7d72738: A task list checkbox now needs a space and some text after its marker, as GFM specifies, so `- [x]foo` and a bare `- [x]` stay plain text. Text after a checkbox stays text: `- [x] # title` no longer becomes a heading.

  Thanks Anubhav Lal!

- f181d9a, 7d72738: Long runs of web addresses parse over 600 times faster at 200 to 280 kB. A run of `www.` addresses, or of addresses with no spaces between them, took time that grew with the square of its length and now takes time proportional to it. If you render markdown written by someone else, please upgrade.

  A `www.` address with no further dot, such as `www.foo` in `www.foo bar.com`, is no longer linked just because a later word has one.

## 9.10.6

### Patch Changes

- ce92404: Raw HTML is now checked the way a browser reads it. If you render markdown written by someone else, please upgrade.

  Markup that a browser reads differently from this library could reach the HTML output with a live event handler or link, and the markdown output could hand the next renderer a live tag or link. Solid and Vue could put `innerHTML` straight into the page, and Solid's `attr:`, `prop:`, and `bool:` prefixes could carry a handler past the check. Several inputs crashed or stopped rendering in React, React Native, Solid, and Vue. Deeply nested HTML, repeated `<pre></pre>` blocks, and long runs of unfinished HTML comments could slow rendering to tens of seconds; they now stay fast.

  These attributes are now removed, because they can run script:

  - `ref`, `innerHTML`, `outerHTML`, and `dangerouslySetInnerHTML` written in markdown, on every tag. `children` too, unless it becomes the element's content (see below).
  - A `{…}` event handler on a hyphenated tag, such as `<my-widget onclick={…}>`. With the tag in `overrides`, it stays on the parsed node for `renderRule` and `parser()`, and no output renders it.
  - A `{…}` event handler on a capitalized tag, such as `<Btn onClick={go}>`, unless `overrides` lists the tag.
  - The `attributeName` of an SVG `<animate>` or `<set>` that changes a link or an event handler, so it stops animating. Animating any other attribute works as before.

  Output that changes in every format:

  - A `children` attribute becomes the element's text content, the way React reads it, on a tag `overrides` lists. With `card` renamed to `i`, `<Card children="z" />` renders `<i>z</i>` in every output. The element's own content wins, so `<Card children="z">own</Card>` renders `<i>own</i>`. A void element such as `<img>` takes none, an object or array value is removed, and no output writes `children` as an attribute. Vue and the HTML and markdown output used to write it as an attribute, which shows nothing. Inside a block of raw HTML, the HTML and markdown output keep such a tag as written, without the attribute, as they do for any renamed tag there.
  - If you build the parsed tree yourself, or store the result of `parser()` and render it later, the HTML and markdown output no longer write an event handler from it, except on a capitalized tag `overrides` lists, as above, and no output writes one on a code block.
  - For a block of raw HTML, the `text` that `parser()` returns is the block's content with unsafe markup removed, for every tag. A custom element such as `<my-widget>` held the whole tag as written, handlers included, so markdown written from a stored tree repeated the tag.
  - A footnote reference with no definition, such as `[^1]`, stays as text, as GitHub shows it, rather than a superscript linking to nothing. If you render part of a document on its own, a reference whose definition is in another part shows as text. With `optimizeForStreaming`, a reference stays one while its definition may still arrive, and one at the very end of the text so far shows as `^1`.
  - With a definition for `[^1]`, `[x][^1]` renders as `[x]` followed by the footnote reference, not as a link.
  - A URL that mentions a dangerous scheme after its first `/`, `?`, or `#`, such as `https://en.wikipedia.org/wiki/Javascript:_The_Good_Parts`, is kept, and `sanitizer()` returns it where it returned `null`. `sanitizer()` now rejects a scheme split by a tab or line break.
  - An opening tag that a browser reads but this library can't check safely, or one left unfinished at the end of a block of raw HTML, shows as text. In the HTML and markdown output, a long attribute value holding what looks like an unfinished tag is removed, or its tag shows as text.
  - In a list item, a line with no indent after a finished block of raw HTML is read the way CommonMark reads it, so a footnote definition there now works.
  - A link reference definition's URL ends at whitespace even after a backslash, as CommonMark says: `[r]: a\` with `b` on the next line keeps `b` as text.
  - An entity in `<pre>` text, such as `<pre>a &lt; b</pre>`, shows as `a < b` in React, React Native, Solid, and Vue.
  - `<pre><b>x</b></pre>` renders its markup in Solid and Vue rather than `[object Object]`.
  - An unfinished `<pre>`, such as `<pre>a` with no closing tag, renders as `<pre>a</pre>` in React, React Native, Solid, and Vue. React showed a second `<pre>` inside it, React Native showed `<pre>` as text, and Solid and Vue crashed.
  - `<?php … ?>`, `<!DOCTYPE html>`, and `<![CDATA[…]]>` render nothing in React, React Native, Solid, and Vue, as in a browser. React crashed on them.

  The markdown output is held to the same bar, because another renderer reads it. Rendering the input through this library is unchanged; the written text, read back by this library or another renderer, can show a difference only where a bullet says so:

  - Code that another renderer could read as a tag or link is written as `<code>` or `<pre><code>` HTML with entities rather than backticks or a fence. An unfinished tag counts, so a loop condition like `i<n` is written this way. A browser shows the same characters, and a language name stays as `class="language-html"`. Code that only names a tag such as `<script>` or `<style>` keeps its fence, unless `disableParsingRawHTML` is on.
  - Text that looks like a tag, such as `\<b>` or `&lt;b>`, is written with `&lt;`. Quotes and brackets in image alt text, an empty `~~~~`, and characters such as `<` and `[` in footnote names, reference names, and link titles are escaped or written as entities.
  - Text that reads like an entity after decoding, such as `&amp;copy;`, stays `&amp;copy;` rather than becoming `©`.
  - A link target with a space or an angle bracket is percent-encoded, so `[x](<a b>)` is written `[x](a%20b)`. One with an unpaired parenthesis keeps its angle brackets, and a backslash that would read as an escape is doubled.
  - `[^1]:` is written `[^1]\:`, and a `(` right after a `]` in text is written `\(`.
  - A heading with a `=` or `-` underline keeps every line of its text, and one ending in a space and `#` keeps the `#`, written `\#`. A table cell keeps its backslashes and escaped pipes.
  - Continuation lines in an ordered list indent to the width of the marker, three columns for `1.`, so a code block there no longer gains a space each time it is written.
  - In a list item, a code block after raw HTML gets a blank line before it, which makes the list loose, and a raw opening tag spanning several lines is written on one line. A line break in a quoted value becomes `&#10;`, and one inside a `{…}` value becomes a space, which changes a multi-line string there.
  - A tag inside `<?…?>` or `<![CDATA[…]]>`, past its first `>`, is written with `&lt;`. An unfinished HTML comment past the first line of raw HTML is written as text.
  - A byte order mark at the start of text, and a U+2028 or U+2029 line separator right before a `>` in raw HTML, are written as entities.
  - What a rename in `overrides` writes is read again like any other markdown, so `<span>y</span><b>z</b>` with `span` renamed to `div` gets a blank line after `</div>`, the same as writing `<div>` directly.

  In the HTML output, `<script>`, `<iframe>`, and the other filtered tag names are written with `&lt;` inside comments and attribute values too, and every `&` in a link target is written `&amp;`, as React, Solid, and Vue already do. The page looks the same, except CDATA inside SVG or MathML shows the `&lt;`.

- ce92404: A tag's first letter now decides how its override and its attributes are read, in every output. If you list components in `overrides`, or read attributes through `renderRule` or `parser()`, check the cases below.

  - A tag that starts with an uppercase letter is a component and finds its `overrides` key ignoring case, so `<CARD>` and `<CaRd>` now use a `Card` key. A tag that starts with a lowercase letter is HTML, so `<card>` still never uses a `Card` key.
  - A capitalized tag with no key renders as a plain element with its attributes as written, `{…}` included, and loses its event handlers. `<Table data={[1, 2, 3]} />` with no `Table` key gives `data="{[1, 2, 3]}"` rather than an array. A component you render through `renderRule` or `createElement` without listing it in `overrides` now receives that text, so list the tag in `overrides` to keep parsed values.
  - An override on a lowercase tag receives its attributes as written text, so with `{ a: MyLink }`, `<a data={{"a":1}}>` gives MyLink the text `{{"a":1}}` to parse as it sees fit. An event handler on such a tag, quoted or `{…}`, stays on the parsed node as written text for `renderRule` and `parser()`, and never reaches MyLink or the page.
  - `evalUnserializableExpressions` applies only to a capitalized tag listed in `overrides`.

- ce92404: Parsing stays fast on text with many unclosed HTML tags, such as `<x1> <x2> <x3> …` or `[<b>] [<b>] …`, where a crafted document could take over a second. If you render markdown written by someone else, please upgrade.

  On such text, past a limit far above what real documents reach, a `]` inside a tag's attribute can end link text.

## 9.10.5

### Patch Changes

- d9976b1: `enforceAtxHeadings: false` now works. With it set, `#heading` (no space after the `#`) renders as a heading, including when it follows a paragraph line, inside list items and quotes, and inside inline HTML. By default, and with `enforceAtxHeadings: true`, a space or tab is still required after the `#` characters, as CommonMark specifies. More than six `#` characters never make a heading.
- d9976b1: Inline HTML now keeps the spaces just inside its tags. `a<span> b </span>c` and `<b>bold </b>next` render with the spaces as written instead of running the words together, and an element holding only a space, such as `<span> </span>`, keeps it. This applies to every output format, with or without `optimizeForStreaming`.

## 9.10.4

### Patch Changes

- e4b22e9: With `optimizeForStreaming`, finished text is no longer changed. Underscores and asterisks that are plain text, such as `customer_id`, `SELECT * FROM`, and `2*3`, along with text inside inline code, URLs, `<https://...>` links, and raw HTML, now render exactly as they do without the option. Unfinished bold, italic, strikethrough, links, inline code, and HTML are held back only in the last paragraph, list item, or quote, where more text can still arrive; earlier blocks render as written.

  Streaming also no longer removes closing HTML tags or elements such as `<img>` and `<br>`, no longer drops `<https://...>` links, no longer flashes raw `|` characters for a partial table at the end of a quote, and stays fast on text with many unmatched `[` characters.

## 9.10.3

### Patch Changes

- 9ce68bf: Link destinations now preserve punctuation such as underscores while markdown is streamed, preventing generated links from being changed or broken.

  Thanks Jacob Wisniewski and Jacob Wisniewski!

- 1c8f5a3: Apply HTML tag overrides regardless of source casing (#248)

  Thanks Yuzhong Zhang and Yuzhong Zhang!

- 4d6add6: Shortcut reference links whose label is `__proto__` or `constructor` no longer throw. Those labels now resolve like any other reference label.

  Fixes #900.

## 9.10.2

### Patch Changes

- 2401d28, b8ef1d5: Markdown with long runs of brackets or footnote markers now parses in linear time instead of slowing to a crawl. Inputs such as thousands of repeated `[` or `[^` could previously take seconds to minutes, which mattered most when rendering untrusted input on a server.

  Found by [Team Atlanta](https://team-atlanta.github.io/), collected and verified by [OSTIF](https://ostif.org), reported with a fix by [smaury](https://github.com/smaury) of [Shielder](https://www.shielder.com).

## 9.10.1

### Patch Changes

- 74be92f: Stop importing Node's `process` module in library source so production builds can replace environment checks correctly. Browser bundles no longer crash when reading those checks.

## 9.10.0

### Minor Changes

- 02bae9f: Heading ids are generated from each heading's plain text content instead of its raw markdown source. Link destinations, formatting markers, and image alt text no longer leak into the id (for example `## [text](https://e.com)` becomes `id="text"` rather than `id="texthttpsecom"`). Anchors on headings that contained links, images, or autolinks may change; plain-text headings are unaffected. Duplicate-id suffixes (`foo`, `foo-1`) still apply.
- 02bae9f: Rejected image destinations now use `null` on the parsed AST the same way rejected links already do, so TypeScript consumers can treat `ImageNode.target` and `LinkNode.target` as `string | null`. Compilers still omit `src` for rejected images and the markdown compiler still re-emits them as `![alt]()`.
- 4d08fd8: Headings that share the same text now get unique HTML ids automatically (`introduction`, `introduction-1`, `introduction-2`), matching the usual Markdown hosting behavior. A custom `slugify` still controls the base string; uniqueness is applied afterward, so you no longer need a stateful slugify closure that breaks under React Strict Mode.

### Patch Changes

- 02bae9f: Link and image destinations that hide a dangerous scheme behind HTML entities (for example `[x](&#106;avascript:alert(1))`) are now rejected the same way as a literal `javascript:` URL. Compilers drop the href for rejected links and omit the src for rejected images. The markdown compiler re-emits a rejected image as `![alt]()` rather than `![alt](null)`. Direct AST rendering also re-checks link targets before they become hrefs.
- 02bae9f: Single-line `<script>`, `<style>`, `<pre>`, and `<textarea>` blocks keep their text content when `tagfilter` is off, including under `forceInline`. Previously the React output could emit an empty tag and drop the body.
- 4d08fd8: Custom JSX components written in PascalCase, and hyphenated custom elements, keep their markdown children when a blank line appears between the opening and closing tags. Content after the blank no longer leaks out as a sibling of the component.
- e9a253d: Ship an `llms.txt` cheatsheet with the package and at [markdown-to-jsx.quantizor.dev/llms.txt](https://markdown-to-jsx.quantizor.dev/llms.txt), so coding assistants can pick up the entry points, options, recipes, and AST shapes in a single short read instead of the full README.

  The cheatsheet leads with the questions people actually ask: why a single newline is not a line break, how to wire up a syntax highlighter or KaTeX, opening links in a new tab, restricting which tags render, and the traps around indented template literals and case-sensitive override keys.

  Two documentation corrections come along with it. The HTML entry point example named an export that does not exist; the helper there is `astToHTML`. And the class added to a fenced code block is `language-<lang>`, with the older `lang-<lang>` alongside it on the JSX renderers, rather than `lang-<lang>` alone as previously written.

- 02bae9f: The markdown compiler now re-emits processing instructions (`<?xml ?>`), CDATA sections, declarations (`<!DOCTYPE html>`), and orphan closing tags exactly as written. Previously these were reconstructed as a generic self-closing element, which mangled a processing instruction like `<?xml version="1.0"?>` down to `<? />` and dropped CDATA and declaration content entirely.
- 02bae9f: `optimizeForStreaming` now defers incomplete HTML the same way in every compiler, including Solid and Vue. Tag-like prefixes that have not finished arriving (`Hello <Citation`, `<!--…`) stay hidden until they complete, while ordinary less-than text (`5 < 3`) keeps rendering.
- 02bae9f: Dangerous `url(javascript:…)` (and similar) payloads in raw HTML `style` attributes are now stripped from the HTML and Markdown string outputs, matching the React-family compilers.
- 02bae9f: Table cells that contain a backslash before a pipe are escaped correctly when compiling back to Markdown, so the pipe no longer splits the row on re-parse.
- 02bae9f: Dangerous HTML tags (`<script>`, `<iframe>`, `<style>`, and similar) are escaped by default across the React, HTML, Solid, Vue, and React Native outputs. Matching GFM, only each tag's leading `<` is neutralized; the body and closing tag stay visible as inert text instead of being dropped. Solid, Vue, and React Native previously rendered these tags live unless `tagfilter: true` was passed explicitly, and escaped output in every renderer stopped at the opener. Direct calls to `astToJSX` follow the same default.

## 9.9.0

### Minor Changes

- 373595c: React Native output now ships with a clean, minimal default look so markdown renders with a readable hierarchy out of the box: a heading size cascade, monospace code, spacing between blocks, a blockquote rule, a proper table with a header row and aligned columns, and GFM task items with a drawn checkbox in place of the bullet. Everything stays fully customizable, each element merges your `styles` over the defaults per property, `styles.text` sets a base font and color for all text at once, and any element can be replaced with your own component via `overrides`.
- 373595c: React Native output now exposes a style key for every element it draws, so nothing is stuck with a built-in look. New `styles` keys: `checkmark` and `gfmTaskChecked` (the checkmark glyph and the checked-box accent of a GFM task item), `tableHeaderText` (the bold header run), and `tableCellDivider` and `tableRowDivider` (the table grid lines). These join the existing bullet, number, and per-element keys, and each merges over the default so you can restyle just what you want. Blockquotes also render tighter: the last paragraph inside no longer leaves extra space below it.
- 373595c: The `optimizeForStreaming` option now works in the React Native renderer. Previously it was ignored on native, so incomplete markdown flashed raw syntax between tokens; it now suppresses partial structures the same way the web renderers do, which makes streaming LLM responses read smoothly.

### Patch Changes

- 8c01560: The Markdown output compiler now produces Markdown that parses back to the same document across many more constructs. Literal special characters in text are escaped so they stay literal, tables emit outer pipes and escape cell pipes, loose lists keep their spacing instead of collapsing to tight, fenced and inline code widen their delimiters past any backticks inside, link and image titles containing quotes are escaped, raw HTML attributes keep their original values instead of being mangled, and an empty inline element like `<video></video>` no longer splits the surrounding paragraph.
- 373595c: React Native footnote references now render as a superscript, matching the web renderers, instead of bold. Numeric markers use Unicode superscript characters so they sit raised and scale with the surrounding text, and you can style them with the new `styles.footnote` option. In the footnotes list, each note now reads on one line next to its number instead of below it.
- 373595c: Fixed React key warnings in React Native when raw HTML mixed with other content, such as a `<div>` holding paragraphs with text between them, or a custom component following a heading. These elements now receive unique keys.
- 373595c: React Native no longer crashes when rendering content that mixes text with block elements or images. Previously, text placed next to a block (in a list, table cell, raw HTML block, preformatted block, or footnote) threw "Text strings must be rendered within a `<Text>` component", and an image inside a paragraph, heading, link, or emphasis threw "Unexpected view type nested under text node" on Android. Now a container follows its content: it stays a text element when everything inside is inline, and becomes a view (grouping text runs while laying images and blocks out alongside) when it holds a block. Image links remain tappable.
- 373595c: Faster React Native rendering: compiling a large document now runs roughly 5-7% quicker, with the biggest gains on list- and heading-heavy content. Output is unchanged.
- 4008830: Streaming parses of deeply nested content (blockquotes and long lists) are faster. When `optimizeForStreaming` is on, the incomplete-syntax suppression now runs only on the block that can hold the document's live edge instead of re-scanning every closed block above it, so re-parsing on each streamed token does less work on outline-heavy documents.
- 4008830: While streaming markdown with `optimizeForStreaming`, a table renders smoothly instead of flashing raw syntax. A partial table (a header row before its divider row, or the opening `|` of a new table) stays hidden until enough has streamed in to render, and once the table appears it no longer disappears and reappears as each new row arrives. This holds consistently across every renderer.
- 4008830: Raw HTML in your markdown is now stripped of dangerous attributes before it reaches output, closing a cross-site scripting hole that affected every renderer. Inline event handlers (`onclick`, `onerror`, `onload`, and any other `on*` attribute) and URL attributes carrying a `javascript:`, `vbscript:`, or non-image `data:` scheme (in `href`, `src`, `action`, `formaction`, `poster`, `cite`, and similar) are removed, `srcdoc` is dropped, and schemes hidden behind HTML entities such as `java&#9;script:` are caught too. Safe attributes keep their original formatting, `data:image` URLs still work, and event handlers passed as expressions to your own components (`<MyButton onClick={fn} />`), along with bare boolean props on them (`<MyButton onClick />`), are preserved. Previously the HTML and Markdown string outputs emitted these attributes verbatim, and Solid and Vue injected them without protection.
- 621de7e: URLs containing emoji and other non-BMP Unicode characters now render without crashing.
- 9b3a406: The Vue renderer's `renderRule` types now reflect that a single rule can render more than one sibling node. The `next()` callback and a custom `renderRule` may return an array of nodes, matching what the renderer already produced at runtime, so TypeScript no longer flags valid pass-through overrides.

## 9.8.2

### Patch Changes

- 47408cd: Parsing is significantly faster, around 40% on large documents, with the biggest gains on link-heavy and code-heavy content. Also fixed an edge case where a reference definition split across blockquote lines could be matched by a link using the raw, unnormalized label.
- 47408cd: Documents with many bold or italic spans now parse in a fraction of the time. Previously, parsing slowed down sharply as the number of emphasized spans grew, which could make very large or adversarial inputs hang.
- 47408cd: The `<Markdown>` component no longer re-parses its content when a parent re-renders with unchanged props. Previously the rest-props object was reallocated on every render, which invalidated the internal compile cache and forced a full re-parse each time.
- 47408cd: Text on its own line after a nested HTML element (such as content following `</summary>` inside `<details>`) now renders instead of being dropped or misplaced when no blank line separates them. This now behaves consistently across the React, React Native, Solid, and Vue outputs.

## 9.8.1

### Patch Changes

- 24661c0: fix: stop fast-skip from truncating bare email local-parts containing inline-special chars
- c0c432f: Markdown with many malformed link starts (e.g. repeated `[](`) now parses quickly instead of slowing to a crawl on large inputs.

## 9.8.0

### Minor Changes

- 51a68b1: React Native: `overrides` now work the same as on web. Pass an override for `code`, `pre`, `strong`, `em`, `del`, `blockquote`, `hr`, `h1`–`h6`, `ul`, `ol`, `li`, or `input` and it fires for parsed markdown — no more silent no-ops on inline emphasis, fenced code, headings, lists, or GFM task checkboxes. The `styles` prop is also tightened: each key is narrowed to the style type its component actually accepts (`TextStyle`, `ViewStyle`, or `ImageStyle`), so passing an `ImageStyle` to `paragraph` is now a compile-time error. Task list items now render with sensible row + center-aligned defaults so the checkbox and label sit on the same line out of the box; pass your own `styles.listItem` to opt out (e.g. for multi-line task labels). The `Markdown` component additionally accepts `string[]` children to absorb the common JSX case where children arrive as a coalesced array.

## 9.7.16

### Patch Changes

- fb5efc2: Fix HTML output for markdown inside `<table>` cells (#862). Lists, blockquotes, fenced code, and headings inside a cell now render as nested content without breaking the surrounding rows or dropping closing tags.

## 9.7.15

### Patch Changes

- 7ff0713: Fix React 19 RSC dev warning "Attempted to render without development properties"

## 9.7.14

### Patch Changes

- 3df970f: Fix frontmatter detection silently consuming content when a thematic break (`---`) starts the document. The colon-anywhere heuristic is replaced with proper YAML key-value validation, and a new `disableFrontmatter` option is added to skip detection entirely.
- c7e0d07: Fix `<hr>` and other void HTML elements silently dropping all subsequent content when not followed by a newline (#856)
- c7e0d07: Fix HTML blocks with markdown content inside tables (#862) and restore CommonMark-correct behavior for HTML block content without blank lines (#860)

  - Markdown lists inside HTML table cells now render as proper nested lists instead of breaking the table structure
  - HTML block content on its own line without surrounding blank lines (e.g. `<div>\n*text*\n</div>`) is now preserved as literal text per CommonMark Example 189
  - HTML block content surrounded by blank lines (e.g. `<div>\n\n*text*\n\n</div>`) continues to parse markdown as before (CommonMark Example 188)

- 0dfde05: Fix HTML compiler dropping the closing tag for empty non-void elements (e.g. `<p></p>` rendered as `<p>`, `<div></div>` rendered as `<div>`)
- b0a7c68: fix: add key props to thead/tbody in table rendering to resolve React key warning (#858)
- c7e0d07: Fix Vue adapter "Non-function value encountered for default slot" warning when using component overrides (#855)

## 9.7.13

### Patch Changes

- bcf178a: Fix streaming mode incorrectly stripping self-closing custom component tags (e.g. `<CustomButton />`) and leaking incomplete trailing tags as escaped text in inline content.

## 9.7.12

### Patch Changes

- 1c430ae: Fix missing TypeScript declaration files in published package. Add standalone post-build verification that fails the build when type declarations are not generated, independent of the bundler's plugin system.

## 9.7.11

### Patch Changes

- 5eecb05: Skip rendering empty tbody when a table has only a header row and no data rows.
- 130cc33: Suppress React 19 RSC development warning about missing internal properties on manually-created elements.

## 9.7.10

### Patch Changes

- 3daa41e: fix: strip trailing asterisks from bare URL href (fixes #839)

  When a bare URL was wrapped in bold markdown (`**url**`), the generated link's `href` incorrectly included the closing asterisks (e.g. `href="https://example.com/foo**"`). The parser now trims trailing `*` from bare URLs so the href is correct. No consumer changes required.

- f520531: resolve emphasis delimiters closing before hard line breaks (two trailing spaces or backslash before newline)
- f520531: include \_store on raw React elements unconditionally so React dev-mode validation works in all bundler environments

## 9.7.9

### Patch Changes

- 2d21e43: Fail the build when type declarations are not generated, preventing releases without TypeScript types.

## 9.7.8

### Patch Changes

- 58502fc: Resolve broken exports in bundled output caused by Bun bundler bug with cross-entry re-exports

## 9.7.7

### Patch Changes

- e0100f0: fix: nested HTML blocks with same tag name now correctly match depth-paired closing tags
- bf5d906: fix: suppress ambiguous setext headings during streaming to avoid premature heading rendering

## 9.7.6

### Patch Changes

- 565e3ea: fix: add missing `_owner` field on raw React elements for dev-mode compatibility

  Fixes "Cannot set properties of undefined (setting 'validated')" errors in React 19 dev mode by adding the `_owner` field that React's reconciler expects on all elements.

- 565e3ea: fix: prevent void elements from receiving children when preceded by a blank line

  Void HTML elements (e.g. `<br>`, `<hr>`, `<img>`) preceded by a blank line no longer cause React error #137. The parser now returns void elements as content-less blocks, and all compilers guard against passing children to void elements.

## 9.7.5

### Patch Changes

- cc1a8a7: Fix "Cannot set properties of undefined (setting 'validated')" error introduced in 9.7.1. React's dev-mode reconciler sets `element._store.validated` to track element creation source; raw elements created by the fast path now include `_store: {}` in non-production builds.

## 9.7.4

### Patch Changes

- 01b68df: - Fix HTML entity decoding in link titles (e.g. `&ndash;` now correctly decodes to `–`)
  - Fix bare email autolinks matching when DNS labels exceed 63 characters
  - Fix `<pre>`, `<script>`, `<style>`, and `<textarea>` content being incorrectly parsed as markdown instead of rendered verbatim

## 9.7.3

### Patch Changes

- 2dca780: Improve HTML compiler performance by ~57%, bringing it to parity with the React compiler.

## 9.7.2

### Patch Changes

- 30db3f3: Accept case-insensitive GFM alert blockquote syntax (e.g., `[!Tip]`, `[!tip]`) matching GitHub's behavior.
- da2eb8c: Moved benchmarking and documentation website dev dependencies out of the library package for cleaner dependency management.

## 9.7.1

### Patch Changes

- 9830b70: Fix entity resolution in CodeSandbox and other bundlers by exposing entities as a public subpath export. Bundlers now resolve `markdown-to-jsx/entities` using the `browser` condition, ensuring the optimized DOM-based decoder (~300B) is used in browsers instead of the full entity table (~29KB).
- e537dca: Bypass React.createElement for ~2x faster JSX output by constructing raw React element objects directly. The $$typeof symbol is auto-detected from the installed React version for forward compatibility. Falls back to createElement when a custom createElement option is provided.

## 9.7.0

### Minor Changes

- ab93d7b: Replaced the rule-based markdown parser with a compact table-driven parser. Parsing is 27-82% faster depending on input size and bundle size is reduced by ~25% (gzip). Improved CommonMark compliance for HTML block handling and streaming mode reliability. No API changes.

### Patch Changes

- ab93d7b: Fixed attribute casing preservation across all output adapters. The parser no longer modifies attribute names; each adapter handles its own mappings. React/Native convert to JSX props (class->className, XML namespaces via colon-to-camelCase heuristic). Solid uses `class` per framework guidance. Vue passes HTML attributes directly.
- ab93d7b: Improved `optimizeForStreaming` handling of incomplete inline syntax. Bold/italic/strikethrough markers, links, images, and nested badge constructs (`[![alt](img)](url)`) now stream cleanly without flashing raw markdown syntax. Incomplete images are fully suppressed instead of showing alt text.

## 9.6.1

### Patch Changes

- 9bf4bad: Fix: Jest test suites failing with "Unexpected token 'export'" when using the library with jsdom environment. The `browser` condition in the package.json `imports` field now correctly provides both ESM (`import`) and CJS (`require`) sub-conditions, ensuring Jest resolves to the CommonJS version of the browser entities module.
- 2432f0b: Fix: preserve camelCase attribute casing for all HTML/JSX tags, not just PascalCase components. This restores expected behavior where attributes like `userId` and `firstName` are no longer lowercased to `userid` and `firstname`.

## 9.6.0

### Minor Changes

- a97e2bf: Add `optimizeForStreaming` option to suppress incomplete syntax during streaming. When enabled, incomplete inline code, links, emphasis, and other markdown syntax is hidden cleanly as characters arrive, preventing visual artifacts and flickering. Particularly useful for AI-powered streaming applications.

## 9.5.7

### Patch Changes

- 4252da4: Fixed inconsistent spacing between list item nodes when continuation lines have indentation equal to the nested list marker. Previously, text nodes in list items were being concatenated without newlines when continuation lines matched the list's base indentation, causing missing line breaks in the rendered output.

## 9.5.6

### Patch Changes

- 13bdaf7: Fixed HTML tags with attributes spanning multiple lines being incorrectly parsed.

  Previously, HTML tags with attributes on separate lines (like `<dl-custom\n  data-variant='horizontalTable'\n>`) would have their attributes incorrectly parsed, sometimes causing duplicate tags or missing attribute values. This fix ensures that newlines between HTML attributes are properly recognized as whitespace separators.

- 13bdaf7: The `text` field in HTML AST nodes now contains cleaned inner content without opening/closing tags. Use `rawText` for full raw HTML. This affects custom `renderRule` implementations that rely on the `text` field.

## 9.5.5

### Patch Changes

- 76b7f12: Fix multi-line HTML tag attribute parsing (#781)

  HTML tags with attributes spanning multiple lines were not having their attributes correctly parsed into the AST. This caused custom elements with multi-line `data-*` attributes to have empty `attrs` objects, and the React compiler would then duplicate the opening tag when rendering.

  This fix ensures:

  - Attributes are correctly parsed for type 7 HTML blocks with newlines in the opening tag
  - The React compiler uses the parsed `children` array instead of re-parsing `rawText` when attributes are already parsed

## 9.5.4

### Patch Changes

- 7f724a6: Fix HTML block parsing for sibling elements like `<dt>`/`<dd>` without blank lines between them.

  Type 6 HTML blocks (such as `<dl>`, `<dt>`, `<dd>`, `<table>`, `<tr>`, `<td>`) were incorrectly parsed when sibling elements appeared without blank lines between them—the first element would consume all subsequent siblings as its content instead of treating them as separate elements.

  This fix adds nesting-aware closing tag detection that properly handles:

  - Nested elements with the same tag name (e.g., `<div><div></div></div>`)
  - Sibling elements at the same level (e.g., `<dt></dt><dd></dd>`)
  - CommonMark compliance for HTML blocks that should extend to blank lines

- 58010ce: Fix duplicate opening tags for HTML elements with multi-line attributes (#781)

  HTML tags with attributes spanning multiple lines (like custom elements with `data-*` attributes on separate lines) no longer produce duplicate opening tags in the output. This restores the expected behavior for custom HTML elements used with component overrides.

- 3e25913: Fix fenced code blocks consuming nested code block openings as content.

  When a fenced code block with a language (e.g., ` ```markdown`) encountered another code block opening with a language (e.g., ` ```python`) inside it, the inner opening was incorrectly treated as content instead of being recognized as a new block. Now, fence lines with a language immediately following (no space between fence and language) are recognized as new block openings that implicitly close the previous block.

  This matches behavior of other markdown renderers like GitHub and VSCode. Lines like ` ``` aaa` (with space before info string) remain treated as content per CommonMark spec.

## 9.5.3

### Patch Changes

- 8528325: Add CommonMark-compliant text normalization for null bytes and BOM

  Per CommonMark security specification, null bytes (U+0000) are now replaced with the replacement character (U+FFFD) instead of passing through unchanged. Additionally, the Byte Order Mark (U+FEFF) is now stripped when it appears at the start of a document, as specified in the CommonMark spec.

  These changes improve spec compliance and security. Most documents are unaffected due to fast-path optimization that skips processing when no special characters are present.

## 9.5.2

### Patch Changes

- 282affe: Fix lists and other markdown structures not rendering correctly when input has CRLF line endings.
- 282affe: Fix paragraph after nested list being incorrectly absorbed into the nested list item when followed by a blank line.

## 9.5.1

### Patch Changes

- fa21868: Add Chinese (Mandarin) JSDoc documentation to all public APIs. All exported functions, types, interfaces, and components now include bilingual documentation using the `@lang zh` tag for Simplified Chinese translations, improving developer experience for Chinese-speaking users.
- 897c4c2: Automatic browser bundle optimization via conditional exports. Browser builds now automatically use DOM-based entity decoding (`textarea.innerHTML`) instead of shipping the full ~11KB entity lookup table, reducing gzipped bundle size by ~11KB.

  This optimization is automatic for bundlers that support the `imports` field with `browser` condition (Webpack 5+, Vite, esbuild, Rollup, Parcel). No configuration required.

  Server-side/Node.js builds retain the full O(1) entity lookup table for maximum performance.

  This feature uses the [`imports` field](https://nodejs.org/api/packages.html#subpath-imports) in package.json. All modern bundlers support this field (Webpack 5+, Vite, esbuild, Rollup, Parcel).

## 9.5.0

### Minor Changes

- 7605d88: Add React Server Components (RSC) support with automatic environment detection.

  The `Markdown` component now seamlessly works in both RSC and client-side React environments without requiring 'use client' directives. The component automatically detects hook availability and adapts its behavior accordingly:

  - In RSC environments: Uses direct compilation without hooks for optimal server performance
  - In client environments: Uses hooks and memoization for optimal client performance
  - `MarkdownProvider` and `MarkdownContext` gracefully become no-ops in RSC environments
  - Maintains identical output and API in both contexts
  - Zero breaking changes for existing users

  This enables better bundle splitting and SSR performance by allowing markdown rendering to happen on the server when possible.

### Patch Changes

- d2075d2: Fix hard line breaks (two trailing spaces) inside list items not being converted to `<br/>`.

  In v9, hard line breaks inside list items were being lost because the first line content and continuation lines were being parsed separately, causing the trailing spaces before the newline to be stripped before the hard break could be detected.

  The fix ensures that for tight list items (without blank lines), simple text continuation lines are collected and concatenated with the first line content before parsing. This preserves the trailing spaces + newline sequence that triggers hard break detection.

  This fix also handles hard line breaks inside blockquotes that are nested within list items, ensuring the blockquote continuation lines are properly collected together.

  Fixes #766.

## 9.4.2

### Patch Changes

- 775b4bf: Expose `parser` and `RuleType` from the markdown entry point as documented.

## 9.4.1

### Patch Changes

- 7ee8a22: Ensure `renderRule` always executes before any other rendering code across all renderers. The `renderRule` function now has full control over node rendering, including normally-skipped nodes like `ref`, `footnote`, and `frontmatter`. Additionally, `renderChildren` in the markdown renderer now invokes `renderRule` for recursively rendered child nodes, ensuring consistent behavior when customizing rendering logic.
- 7ee8a22: HTML blocks are now always fully parsed into the AST `children` property, even when marked as `verbatim`. The `verbatim` flag now acts as a rendering hint rather than a parsing control. Default renderers still use `rawText` for verbatim blocks (maintaining CommonMark compliance), but `renderRule` implementations can now access the fully parsed AST in `children` for all HTML blocks. The `noInnerParse` property has been replaced with `verbatim` for clarity.
- 7ee8a22: Add `HTMLNode.rawText` field for consistency with `rawAttrs`. The `rawText` field contains the raw text content for verbatim HTML blocks, while `children` contains the parsed AST. The `text` property is now deprecated and will be removed in a future major version. Both fields are set to the same value for backward compatibility.

## 9.4.0

### Minor Changes

- c1be885: Added context providers and memoization to all major renderers for better developer experience and performance.

  **React:**

  - `MarkdownContext` - React context for default options
  - `MarkdownProvider` - Provider component to avoid prop-drilling
  - `useMemo` - 3-stage memoization (options, content, JSX)

  **React Native:**

  - `MarkdownContext` - React context for default options
  - `MarkdownProvider` - Provider component to avoid prop-drilling
  - `useMemo` - 3-stage memoization (options, content, JSX)

  **Vue:**

  - `MarkdownOptionsKey` - InjectionKey for provide/inject pattern
  - `MarkdownProvider` - Provider component using Vue's provide
  - `computed` - Reactive memoization for options, content, and JSX

  **Benefits:**

  1. **Avoid prop-drilling** - Set options once at the top level:

  ```tsx
  <MarkdownProvider options={commonOptions}>
    <App>
      <Markdown>...</Markdown>
      <Markdown>...</Markdown>
    </App>
  </MarkdownProvider>
  ```

  2. **Performance optimization** - Content is only parsed when it actually changes, not on every render
  3. **Fully backwards compatible** - Existing usage works unchanged, providers are optional

  **Example:**

  ```tsx
  import { MarkdownProvider } from "markdown-to-jsx/react";

  function App() {
    return (
      <MarkdownProvider options={{ wrapper: "article", tagfilter: true }}>
        <Markdown># Page 1</Markdown>
        <Markdown># Page 2</Markdown>
        {/* Both inherit options from provider */}
      </MarkdownProvider>
    );
  }
  ```

- ef8a002: Added opt-in `options.evalUnserializableExpressions` to eval function expressions and other unserializable JSX props from trusted markdown sources.

  **⚠️ SECURITY WARNING: STRONGLY DISCOURAGED FOR USER INPUTS**

  This option uses `eval()` and should ONLY be used with completely trusted markdown sources (e.g., your own documentation). Never enable this for user-submitted content.

  **Usage:**

  ```tsx
  // For trusted sources only
  const markdown = `
  <Button onPress={() => alert('clicked!')} />
  <ApiEndpoint url={process.env.API_URL} />
  `;

  parser(markdown, { evalUnserializableExpressions: true });

  // Components receive:
  // - onPress: actual function () => alert('clicked!')
  // - url: the value of process.env.API_URL from your environment
  // Without this option, these would be strings "() => alert('clicked!')" and "process.env.API_URL"
  ```

  **Safer alternative:** Use `renderRule` to handle stringified expressions on a case-by-case basis with your own validation and allowlists.

  See the README for detailed security considerations and safe alternatives.

- ef8a002: JSX prop values are now intelligently parsed instead of always being strings:

  - **Arrays and objects** are parsed via `JSON.parse()`: `data={[1, 2, 3]}` → `attrs.data = [1, 2, 3]`
  - **Booleans** are parsed: `enabled={true}` → `attrs.enabled = true`
  - **Functions** are kept as strings for security: `onClick={() => ...}` → `attrs.onClick = "() => ..."`
  - **Complex expressions** are kept as strings: `value={someVar}` → `attrs.value = "someVar"`

  The original raw attribute string is preserved in the `rawAttrs` field.

  **Benefits:**

  - Type-safe access to structured data without manual parsing
  - Backwards compatible - check types before using
  - Secure by default - functions remain as strings

  **Example:**

  <!-- prettier-ignore -->
  ```tsx
  // In markdown:
  <ApiTable
    rows={[
      ['Name', 'Value'],
      ['foo', 'bar'],
    ]}
  />
  
  // In your component:
  const ApiTable = ({ rows }) => {
    // rows is already an array, no JSON.parse needed!
    return <table>...</table>
  }
  
  // For backwards compatibility:
  const rows =
    typeof props.rows === 'string' ? JSON.parse(props.rows) : props.rows
  ```

  **Security:** Functions remain as strings by default. Use `renderRule` for case-by-case handling, or see the new `options.evalUnserializableExpressions` feature for opt-in eval (not recommended for user inputs).

### Patch Changes

- ef8a002: JSX components with double-newlines (blank lines) between opening and closing tags now properly nest children instead of creating sibling nodes. This fixes incorrect AST structure for JSX/MDX content.

  **Before:**

  <!-- prettier-ignore -->
  ```jsx
  <Figure>
  
    <div>content</div>
  
  </Figure>
  ```

  Parsed as 3 siblings: `<Figure>`, `<div>`, `</Figure>`

  **After:**

  Parsed as parent-child: `<Figure>` contains `<div>` as a child

  This was a bug where the parser incorrectly treated JSX components as siblings when double-newlines were present between the tags. The fix ensures proper parent-child relationships match expected JSX/MDX semantics.

## 9.3.5

### Patch Changes

- 08dfe8a: Fix regression: Tables within list items are now properly parsed.

## 9.3.4

### Patch Changes

- c5b6259: Fixed URIError when parsing HTML attributes containing the % character (e.g., `width="100%"`). The parser now gracefully handles invalid URI encodings in attribute values instead of throwing an error.

## 9.3.3

### Patch Changes

- 7ac3408: Restore angle-bracket autolinks when raw HTML parsing is disabled so `<https://...>` still renders as links
- 7ac3408: Improve autolink parsing: stricter angle controls, domain underscore validation, and added coverage for mailto labels and raw-HTML-disabled cases.

## 9.3.2

### Patch Changes

- a84c300: Ensure Solid renderer uses Solid's hyperscript runtime so JSX returns real elements instead of `[object Object]` placeholders

## 9.3.1

### Patch Changes

- c1b0ea2: Fix unintended node-specific code from entering browser bundles by changing build target from 'node' to 'browser'

## 9.3.0

### Minor Changes

- a482de6: Add SolidJS integration with full JSX output support. Includes compiler, parser, astToJSX, and Markdown component with reactive support via signals/accessors.
- f9a8fca: Add Vue.js 3+ integration. Includes `compiler`, `parser`, `astToJSX`, and `Markdown` component. Vue uses standard HTML attributes (class, not className) with minimal attribute mapping (only 'for' -> 'htmlFor').

### Patch Changes

- 2bb3f2b: Fix AST and options mutation bugs that could cause unexpected side effects when using memoization or reusing objects across multiple compiler calls.

## 9.2.0

### Minor Changes

- 88d4b1f: Add comprehensive React Native support with new `/native` export. Includes:

  - **React Native Component Mapping**: Enhanced HTML tag to React Native component mapping with semantic support for `img` → `Image`, block elements (`div`, `section`, `article`, `blockquote`, `ul`, `ol`, `li`, `table`, etc.) → `View`, and inline elements → `Text`
  - **Link Handling**: Native link support with `onLinkPress` and `onLinkLongPress` callbacks, defaulting to `Linking.openURL`
  - **Styling System**: Complete `NativeStyleKey` type system with styles for all markdown elements and HTML semantic tags
  - **Component Overrides**: Full support for overriding default components with custom React Native components and props
  - **Accessibility**: Built-in accessibility support with `accessibilityLabel` for images and proper link handling
  - **Type Safety**: Comprehensive TypeScript definitions with `NativeOptions` and `NativeStyleKey` types
  - **Performance**: Optimized rendering with proper React Native best practices and component lifecycle

  React Native is an optional peer dependency, making this a zero-dependency addition for existing users.

## 9.1.2

### Patch Changes

- f93214a: Fix infinite recursion when using `forceBlock: true` with empty unclosed HTML tags

  When `React.createElement(Markdown, {options: {forceBlock: true}}, '<var>')` was called with an empty unclosed tag, it would cause infinite recursion. The parser would set the `text` field to the opening tag itself (e.g., `<var>`), which would then be parsed again in the rendering phase, causing recursion.

  This fix adds detection in `createVerbatimHTMLBlock` to detect when `forceBlock` is used and the text contains just the opening tag (empty unclosed tag), rendering it as an empty element to prevent recursion.

## 9.1.1

### Patch Changes

- 733f10e: Fix lazy continuation lines for list items when continuation text appears at base indentation without a blank line. Previously, continuation text was incorrectly appended inline to the list item. Now both the existing inline content and the continuation text are properly wrapped in separate paragraphs.

## 9.1.0

### Minor Changes

- 0ba757d: Add `preserveFrontmatter` option to control whether YAML frontmatter is rendered in the output. When set to `true`, frontmatter is rendered as a `<pre>` element in HTML/JSX output. For markdown-to-markdown compilation, frontmatter is preserved by default but can be excluded with `preserveFrontmatter: false`.

  | Compiler Type            | Default Behavior            | When `preserveFrontmatter: true` | When `preserveFrontmatter: false` |
  | ------------------------ | --------------------------- | -------------------------------- | --------------------------------- |
  | **React/HTML**           | ❌ Don't render frontmatter | ✅ Render as `<pre>` element     | ❌ Don't render frontmatter       |
  | **Markdown-to-Markdown** | ✅ Preserve frontmatter     | ✅ Preserve frontmatter          | ❌ Exclude frontmatter            |

### Patch Changes

- f945132: Fix lazy continuation lines for list items when continuation text appears at base indentation without a blank line before it. Previously, such lines were incorrectly parsed as separate paragraphs instead of being appended to the list item content.
- 36ef089: yWork around a bundling bug with exporting TypeScript namespaces directly. Bonus: MarkdownToJSX is now declared ambiently so you may not need to import it.

## 9.0.0

### Major Changes

- 1ce83eb: Complete GFM+CommonMark specification compliance

  - **Full CommonMark compliance**: All 652 official test cases now pass
  - **Verified GFM extensions**: Tables, task lists, strikethrough, autolinks with spec compliance
  - **Tag filtering**: Default filtering of dangerous HTML tags (`<script>`, `<iframe>`, etc.) in both HTML string output and React JSX output
  - **URL sanitization**: Protection against `javascript:`, `vbscript:`, and malicious `data:` URLs

  Default filtering of dangerous HTML tags:

  - `<script>`, `<iframe>`, `<object>`, `<embed>`
  - `<title>`, `<textarea>`, `<style>`, `<xmp>`
  - `<plaintext>`, `<noembed>`, `<noframes>`

  ## ⚠️ Breaking Changes

  - **Tagfilter enabled by default**: Dangerous HTML tags are now escaped by default in both HTML and React output
  - **Inline formatting restrictions**: Inline formatting delimiters (emphasis, bold, strikethrough, mark) can no longer span across newlines, per CommonMark specification

  ## 📋 Migration

  ### Tagfilter Migration

  No changes necessary in most cases, but if you need to render potentially dangerous HTML tags, you can disable tag filtering:

  ```ts
  compiler(markdown, { tagfilter: false });
  ```

  ### Inline Formatting Migration

  **Previous Behavior (Non-Compliant):**
  The library previously allowed inline formatting to span multiple lines:

  ```markdown
  _Hello
  World._
  ```

  This was parsed as a single `<em>` element containing the newline.

  **New Behavior (CommonMark Compliant):**
  Per CommonMark specification, inline formatting cannot span newlines. The above example is now parsed as literal underscores:

  ```markdown
  _Hello
  World._
  ```

  Renders as: `<p>_Hello World._</p>`

  **Impact:**

  - Single-line formatting still works: `*Hello World*` → `<em>Hello World</em>`
  - Multi-line formatting is now rejected: `*Hello\nWorld*` → literal asterisks
  - Affects all inline formatting: `*emphasis*`, `**bold**`, `~~strikethrough~~`, `==mark==`

  **Migration Options:**
  If you have markdown with multi-line inline formatting:

  1. Keep formatting on a single line: `*Hello World*`
  2. Use HTML tags: `<em>Hello\nWorld</em>`
  3. Accept that multi-line formatting renders as literal delimiters

  **Examples:**

  ```markdown
  # Works (single line)

  _This is emphasized_
  **This is bold**

  # No longer works (multi-line)

  _This is
  emphasized_
  **This is
  bold**

  # Renders as literal delimiters:

  <p>_This is
  emphasized_</p>
  <p>**This is
  bold**</p>

  # Workaround: Use HTML tags

  <em>This is
  emphasized</em>
  <strong>This is
  bold</strong>
  ```

- 1ce83eb: Remove internal type definitions and rename `MarkdownToJSX.RuleOutput` to `MarkdownToJSX.ASTRender`

  This change removes internal type definitions from the `MarkdownToJSX` namespace:

  - Removed `NestedParser` type
  - Removed `Parser` type
  - Removed `Rule` type
  - Removed `Rules` type
  - Renamed `RuleOutput` to `ASTRender` for clarity

  **Breaking changes:**

  If you are using the internal types directly:

  - Code referencing `MarkdownToJSX.NestedParser`, `MarkdownToJSX.Parser`, `MarkdownToJSX.Rule`, or `MarkdownToJSX.Rules` will need to be updated
  - The `renderRule` option in `MarkdownToJSX.Options` now uses `ASTRender` instead of `RuleOutput` for the `renderChildren` parameter type
  - `HTMLNode.children` type changed from `ReturnType<MarkdownToJSX.NestedParser>` to `ASTNode[]` (semantically equivalent, but requires updates if using the old type)

- 1ce83eb: Remove `options.namedCodesToUnicode`. The library now encodes the full HTML entity list by default per CommonMark specification requirements.

  **Migration:**

  If you were using `options.namedCodesToUnicode` to add custom entity mappings, you can remove the option entirely as all specified HTML entities are now supported automatically.

- 1ce83eb: Drop support for React versions less than 16
  - Update peer dependency requirement from `>= 0.14.0` to `>= 16.0.0`
  - Remove legacy code that wrapped string children in `<span>` elements for React < 16 compatibility
  - Directly return single children and null without wrapper elements
- 1ce83eb: Upgrade to React 19 types
  - Update to `@types/react@^19.2.2` and `@types/react-dom@^19.2.2`
  - Use `React.JSX.*` namespace instead of `JSX.*` for React 19 compatibility

### Minor Changes

- 1ce83eb: Adopt CommonMark-compliant class naming for code blocks

  Code blocks now use both the `language-` and `lang-` class name prefixes to match the CommonMark specification for compatibility.

  ### Before

  ````md
  ```js
  console.log("hello");
  ```
  ````

  Generated:

  ```html
  <pre><code class="lang-js">console.log('hello');</code></pre>
  ```

  ### After

  ````md
  ```js
  console.log("hello");
  ```
  ````

  Generated:

  ```html
  <pre><code class="language-js lang-js">console.log('hello');</code></pre>
  ```

- 1ce83eb: Separate JSX renderer from compiler and add new entry points

  ## New Features

  - **New `parser` function**: Low-level API that returns AST nodes. Exported from main entry point and all sub-entry points.

    ```tsx
    import { parser } from "markdown-to-jsx";
    const source = "# Hello world";
    const ast = parser(source);
    ```

  - **New `/react` entry point**: React-specific entry point that exports compiler, Markdown component, parser, types, and utils.

    ```tsx
    import Markdown, {
      astToJSX,
      compiler,
      parser,
    } from "markdown-to-jsx/react";

    const source = "# Hello world";
    const oneStepJSX = compiler(source);
    const twoStepJSX = astToJSX(parser(source));

    function App() {
      return <Markdown children={source} />;
      // or
      // return <Markdown>{source}</Markdown>
    }
    ```

  - **New `/html` entry point**: HTML string output entry point that exports html function, parser, types, and utils.

    ```tsx
    import { astToHTML, compiler, parser } from "markdown-to-jsx/html";
    const source = "# Hello world";
    const oneStepHTML = compiler(source);
    const twoStepHTML = astToHTML(parser(source));
    ```

  - **New `/markdown` entry point**: Useful for situations where editing of the markdown is desired without resorting to gnarly regex-based parsing.
    ```tsx
    import { astToMarkdown, compiler, parser } from "markdown-to-jsx/markdown";
    const source = "# Hello world";
    const oneStepMarkdown = compiler(source);
    const twoStepMarkdown = astToMarkdown(parser(source));
    ```

  ## Deprecations

  React code in the main entry point `markdown-to-jsx` is deprecated and will be removed in a future major release. In v10, the main entry point will only export the parser function, the types, and any exposed utility functions.

  ## Migration

  - For React-specific usage, switch imports to `markdown-to-jsx/react`
  - For HTML output, use `markdown-to-jsx/html` entry point
  - Use `parser()` for direct acces to AST

## 8.0.0

### Major Changes

- 450d2bb: Added `ast` option to compiler to expose the parsed AST directly. When `ast: true`, the compiler returns the AST structure (`ASTNode[]`) instead of rendered JSX.

  **Breaking Changes:**

  - The internal type `ParserResult` has been renamed to `ASTNode` for clarity. If you were accessing this type directly (e.g., via module augmentation or type manipulation), you'll need to update references from `MarkdownToJSX.ParserResult` to `MarkdownToJSX.ASTNode`.

  **First time the AST is accessible to users!** This enables:

  - AST manipulation and transformation before rendering
  - Custom rendering logic without parsing
  - Caching parsed AST for performance
  - Linting or validation of markdown structure

  **Usage:**

  ```typescript
  import { compiler } from "markdown-to-jsx";
  import type { MarkdownToJSX } from "markdown-to-jsx";

  // Get the AST structure
  const ast: MarkdownToJSX.ASTNode[] = compiler("# Hello world", {
    ast: true,
  });

  // Inspect/modify AST
  console.log(ast); // Array of parsed nodes

  // Render AST to JSX using createRenderer (not implemented yet)
  ```

  The AST format is `MarkdownToJSX.ASTNode[]`. When footnotes are present, the returned value will be an object with `ast` and `footnotes` properties instead of just the AST array.

- 3fa0c22: Refactored inline formatting parsing to eliminate ReDoS vulnerabilities and improve performance. The previous regex-based approach was susceptible to exponential backtracking on certain inputs and had several edge case bugs with nested formatting, escaped characters, and formatting inside links. The new implementation uses a custom iterative scanner that runs in O(n) time and is immune to ReDoS attacks.

  This also consolidates multiple formatting rule types into a single unified rule with boolean flags, reducing code duplication and bundle size. Performance has improved measurably on simple markdown strings:

  **Breaking Changes:**

  The following `RuleType` enum values have been removed and consolidated into a single `RuleType.textFormatted`:

  - `RuleType.textBolded`
  - `RuleType.textEmphasized`
  - `RuleType.textMarked`
  - `RuleType.textStrikethroughed`

  If you're using these rule types directly (e.g., for custom AST processing or overrides), you'll need to update your code to check for `RuleType.textFormatted` instead and inspect the node's boolean flags (`bold`, `italic`, `marked`, `strikethrough`) to determine which formatting is applied.

### Minor Changes

- a421067: fix: overhaul HTML block parsing to eliminate exponential backtracking

  Replaced the complex nested regex `HTML_BLOCK_ELEMENT_R` with an efficient iterative depth-counting algorithm that maintains O(n) complexity. The new implementation uses stateful regex matching with `lastIndex` to avoid exponential backtracking on nested HTML elements while preserving all existing functionality.

  **Performance improvements:**

  - Eliminates O(2^n) worst-case exponential backtracking
  - Linear O(n) time complexity regardless of nesting depth

### Patch Changes

- e6b1e14: Fix renderer crash on extremely deeply nested markdown content

  Previously, rendering markdown with extremely deeply nested content (e.g., thousands of nested bold markers like `****************...text...****************`) would cause a stack overflow crash. The renderer now gracefully handles such edge cases by falling back to plain text rendering instead of crashing.

  **Technical details:**

  - Added render depth tracking to prevent stack overflow
  - Graceful fallback at 2500 levels of nesting (way beyond normal usage)
  - Try/catch safety net as additional protection for unexpected errors
  - Zero performance impact during normal operation
  - Prevents crashes while maintaining O(n) parsing complexity

  This fix ensures stability even with adversarial or malformed inputs while having no impact on normal markdown documents.

- fe95c02: Remove unnecessary wrapper when footnotes are present.

## 7.7.17

### Patch Changes

- acc11ad: Fix null children crashing app in production

  When `null` is passed as children to the `<Markdown>` component, it would previously crash the app in production. This fix handles this case by converting it to empty string.

  ### Usage Example

  Before this fix, the following code would crash in production:

  ```jsx
  <Markdown>{null}</Markdown>
  ```

  After this fix, this case is handled gracefully and renders nothing.

## 7.7.16

### Patch Changes

- 7e487bd: Fix the issue where YAML frontmatter in code blocks doesn't render properly.

  This is done by lowering the parsing priority of Setext headings to match ATX headings; both are now prioritized lower than code blocks.

## 7.7.15

### Patch Changes

- 8e4c270: Mark react as an optional peer dependency as when passing createElement, you don't need React

## 7.7.14

### Patch Changes

- 73d4398: Cut down on unnecessary matching operations by improving qualifiers. Also improved the matching speed of paragraphs, which led to a roughly 2x boost in throughput for larger input strings.

## 7.7.13

### Patch Changes

- da003e4: Fix exponential backtracking issue for unpaired inline delimiter sequences.

## 7.7.12

### Patch Changes

- 4351ef5: Adjust text parsing to not split on double spaces unless followed by a newline.
- 4351ef5: Special case detection of :shortcode: so the text processor doesn't break it into chunks, enables shortcode replacement via renderRule.

## 7.7.11

### Patch Changes

- 4a692dc: Fixes the issue where link text containing multiple nested brackets is not parsed correctly.

  Before: `[title[bracket1][bracket2]](url)` fails to parse as a link
  After: `[title[bracket1][bracket2]](url)` correctly parses as a link

## 7.7.10

### Patch Changes

- bf9dd3d: Unescape content intended for JSX attributes.

## 7.7.9

### Patch Changes

- 95dda3e: Avoid creating unnecessary paragraphs inside of HTML.
- 95dda3e: Fix HTML parser to avoid processing the inside of `<pre>` blocks.

## 7.7.8

### Patch Changes

- db378c7: Implement early short-circuit for rules to avoid expensive throwaway work.
- db378c7: Simpler fix that preserves existing performance.
- db378c7: Various low-hanging minor performance enhancements by doing less work.
- db378c7: Improve compression by inlining static RuleType entries when used in the codebase.

## 7.7.7

### Patch Changes

- 89c87e5: Handle spaces in text as a stop token to improve processing, also adapt paragraph detection to exclude non-atx compliant headings if that option is enabled.

  Fixes #680

## 7.7.6

### Patch Changes

- 654855b: Sanitize more attributes by default to help address XSS vectors.
- 7639c08: Improve splitting of style attributes.

## 7.7.5

### Patch Changes

- 0ddaabb: Remove unescaping of content inside fenced code blocks.
- 07b4280: Better handle exotic backtick scenarios for inline code blocks.
- 0dad192: Fix consecutive marked text.

## 7.7.4

### Patch Changes

- adc08c7: Further optimize the plain text splitting regex.
- c8bc5f3: Remove redundant detectors when processing paragraphs.
- d96a8d8: Replace some regexes with optimized functions to avoid polynomial time scenarios. Also fixes compatibility issues in some older browsers with the `trimEnd` API.
- 7be3d77: Optimize regexes and parsing to do less work.
- cf7693c: Rework inline code syntax handling, handle escaped characters in code blocks correctly so they render without the backslash.

## 7.7.3

### Patch Changes

- 8026103: Handle paragraph splitting better, fixes #641.
- 1ea00bb: Adjust table row parsing to better handle inline syntaxes and improve performance.

## 7.7.2

### Patch Changes

- 52a727c: Use `ReactNode` instead of `ReactChild` for React 19 compatibility
- 4fa87d8: Bump ws from 8.11.0 to 8.18.0

## 7.7.1

### Patch Changes

- 9d42449: Factor out unnecessary element cloning.
- 8920038: Remove use of explicit React.createElement.

## 7.7.0

### Minor Changes

- 20777bf: Add support for GFM alert-style blockquotes.

  ```md
  > [!Note]
  > This is a note-flavored alert blockquote. The "Note" text is injected as a `<header>` by
  > default and the blockquote can be styled via the injected class `markdown-alert-note`
  > for example.
  ```

### Patch Changes

- 5d7900b: Adjust type signature for `<Markdown>` component to allow for easier composition.
- 918b44b: Use newer `React.JSX.*` namespace instead of `JSX.*` for React 19 compatibility.
- 91a5948: Arbitrary HTML no longer punches out pipes when parsing rows. If you absolutely need a pipe character that isn't a table separator, either escape it or enclose it in backticks to trigger inline code handling.
- 23caecb: Drop encountered `ref` attributes when processing inline HTML, React doesn't handle it well.

## 7.6.2

### Patch Changes

- 0274445: Fix false detection of tables in some scenarios.
- 69f815e: Handle `class` attribute from arbitrary HTML properly to avoid React warnings.
- 857809a: Fenced code blocks are now tolerant to a missing closing sequence; this improves use in LLM scenarios where the code block markdown is being streamed into the editor in chunks.

## 7.6.1

### Patch Changes

- 87d8bd3: Handle `class` attribute from arbitrary HTML properly to avoid React warnings.

## 7.6.0

### Minor Changes

- 2281a4d: Add `options.disableAutoLink` to customize bare URL handling behavior.

  By default, bare URLs in the markdown document will be converted into an anchor tag. This behavior can be disabled if desired.

  ```jsx
  <Markdown options={{ disableAutoLink: true }}>
    The URL https://quantizor.dev will not be rendered as an anchor tag.
  </Markdown>

  // or

  compiler(
    'The URL https://quantizor.dev will not be rendered as an anchor tag.',
    { disableAutoLink: true }
  )

  // renders:

  <span>
    The URL https://quantizor.dev will not be rendered as an anchor tag.
  </span>
  ```

### Patch Changes

- fb3d716: Simplify handling of fallback scenario if a link reference is missing its corresponding footnote.

## 7.5.1

### Patch Changes

- b16f668: Fix issue with lookback cache resulting in false detection of lists inside lists in some scenarios
- 58b96d3: fix: handle empty HTML tags more consistently #597

## 7.5.0

### Minor Changes

- 62a16f3: Allow modifying HTML attribute sanitization when `options.sanitizer` is passed by the composer.

  By default a lightweight URL sanitizer function is provided to avoid common attack vectors that might be placed into the `href` of an anchor tag, for example. The sanitizer receives the input, the HTML tag being targeted, and the attribute name. The original function is available as a library export called `sanitizer`.

  This can be overridden and replaced with a custom sanitizer if desired via `options.sanitizer`:

  ```jsx
  // sanitizer in this situation would receive:
  // ('javascript:alert("foo")', 'a', 'href')

  <Markdown options={{ sanitizer: (value, tag, attribute) => value }}>
    {`[foo](javascript:alert("foo"))`}
  </Markdown>;

  // or

  compiler('[foo](javascript:alert("foo"))', {
    sanitizer: (value, tag, attribute) => value,
  });
  ```

### Patch Changes

- 553a175: Replace RuleType enum with an object

## 7.4.7

### Patch Changes

- 7603248: Fix parsing isolation of individual table cells.
- f9328cc: Improved block html detection regex to handle certain edge cases that cause extreme slowness. Thank you @devbrains-com for the basis for this fix 🤝

## 7.4.6

### Patch Changes

- a9e5276: Browsers assign element with `id` to the global scope using the value as the variable name. E.g.: `<h1 id="analytics">` can be referenced via `window.analytics`.
  This can be a problem when a name conflict happens. For instance, pages that expect `analytics.push()` to be a function will stop working if the an element with an `id` of `analytics` exists in the page.

  In this change, we export the `slugify` function so that users can easily augment it.
  This can be used to avoid variable name conflicts by giving the element a different `id`.

  ```js
  import { slugify } from 'markdown-to-jsx';

  options={{
    slugify: str => {
      let result = slugify(str)

      return result ? '-' + str : result;
    }
  }}
  ```

## 7.4.5

### Patch Changes

- f5a0079: fix: double newline between consecutive blockquote syntax creates separate blockquotes

  Previously, for consecutive blockquotes they were rendered as one:

  **Input**

  ```md
  > Block A.1
  > Block A.2

  > Block B.1
  ```

  **Output**

  ```html
  <blockquote>
    <p>Block A.1</p>
    <p>Block A.2</p>
    <p>Block.B.1</p>
  </blockquote>
  ```

  This is not compliant with the [GFM spec](https://github.github.com/gfm/#block-quotes) which states that consecutive blocks should be created if there is a blank line between them.

## 7.4.4

### Patch Changes

- 8eb8a13: Handle newlines inside of HTML tags themselves (not just nested children.)
- c72dd31: Default `children` to an empty string if no content is passed.
- 4f752c8: Fix handling of deeply-nested HTML in some scenarios.
- 1486aa4: Handle extra brackets in links, thanks @zegl!
- 1486aa4: Allow a newline to appear within inline formatting like bold, emphasis, etc, thanks @austingreco!
- 1486aa4: Starting using changesets
- fd35402: Fix HTML block regex for custom component scenarios where a nested component shares the same prefix as the parent, e.g. Accordion vs AccordionItem.
- 1486aa4: Fix support for multi-line footnotes, thanks @zegl!
