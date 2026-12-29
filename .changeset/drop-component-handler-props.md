---
'markdown-to-jsx': patch
---

Security: event handler attributes passed to custom component overrides (including expression and bare boolean forms such as `<MyButton onClick={fn} />` or `<MyButton onClick />`) are now dropped before rendering in every output, including React, React Native, and Solid. Before, those outputs passed the handler to the component as a string prop, which could run if the component spread its props onto a DOM element. Unsafe `style`, `<meta>` refresh `content`, URL-array props, and `data:image/svg+xml` URLs on overridden or renamed image tags are now dropped too. Real function handlers produced when opting into `evalUnserializableExpressions` still reach your component, and `renderRule` and `parser()` still receive the attribute. If you render markdown from people you don't fully trust, please upgrade.

Thanks Neungburut Srirod for the report!
