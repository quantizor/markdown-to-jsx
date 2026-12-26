---
'markdown-to-jsx': patch
---

A raw HTML attribute the browser refuses to set no longer takes down the whole page. Markdown such as `<input type="file" value="x">` in React, Solid, and Vue, `<progress value="x">` in Solid, `<meter value="x">` in Solid and Vue, and names like `outerText` on custom elements in React and Solid made rendering throw in the browser, and in Vue `<div insertBefore="x">` broke every later update of that content, while `outerText` or `textContent` replaced it. They are now treated the way a browser treats them in plain HTML. An attribute named `constructor` also no longer produces a broken attribute name in React.
