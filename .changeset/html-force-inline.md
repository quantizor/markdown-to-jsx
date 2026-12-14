---
"markdown-to-jsx": patch
---

The HTML output now reads `forceInline` input the way the React, Solid, Vue, and React Native outputs do: the whole source is one run of inline text. Blank lines between paragraphs are kept instead of dropped, and everything block-level stays as written: headings, lists, quotes, footnotes, reference definition lines, and a leading frontmatter block all appear as literal text, and leading and trailing whitespace is kept. If you pass documents with frontmatter or footnotes to the HTML output with `forceInline` set, strip the frontmatter first or render without `forceInline`.

The default wrapper under `forceInline` is a `span`, including when `forceWrapper` is set, and an explicit `wrapper` still takes precedence. Unlike the other outputs, the HTML output also wraps a single inline element in that `span`.
