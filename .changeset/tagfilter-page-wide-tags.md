---
"markdown-to-jsx": patch
---

The `tagfilter` option, on by default, now also escapes `<base>`, `<body>`, `<html>`, `<link>`, and `<meta>` tags in the React, HTML, Solid, Vue, and React Native outputs, so they show up as plain text the way `<script>` does. Each of these tags can change the whole page from anywhere in a document: a `<base>` tag can send every relative link and image to another site, a stray `<body>` or `<html>` tag can restyle or hide the host page, a `<meta>` refresh can redirect the reader, and a `<link>` stylesheet can load someone else's CSS. This goes one step beyond GitHub Flavored Markdown's own list of filtered tags. Setting `tagfilter: false` still turns the whole filter off.

A tag you map in `overrides` renders the way you mapped it, even when the tag, or the element you map it to, is one of the filtered tags. For example, `{ Embed: { component: 'iframe' } }` keeps rendering `<Embed src="…">` as an iframe. The HTML and markdown outputs apply a mapping only to some tag shapes, such as a self-closing tag on its own line or a tag pair inside a paragraph, and elsewhere keep the name written in the document. A filtered tag stays escaped unless an override maps it to a different component, so a `<Link>` you never registered is still escaped, and so is a filtered tag whose override only adds props.
