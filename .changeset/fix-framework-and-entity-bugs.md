---
'markdown-to-jsx': patch
---

Fixes for entity decoding, framework providers, React re-renders, and HTML wrapper props:

- HTML entity decoding no longer resolves `Object.prototype` names such as `&constructor;` or `&toString;` to native functions.
- Vue `MarkdownProvider` and `Markdown` now use `defineComponent` with `setup()` so provided options and default slots work without warnings.
- Solid `MarkdownProvider` and `Markdown` now propagate context lazily and preserve reactive signal updates.
- React no longer duplicates alert blockquote headers when rendering the same parsed AST more than once.
- HTML `wrapperProps` now drops event handler strings and preserves boolean attributes (`hidden: false` is omitted instead of rendering `hidden="false"`).
