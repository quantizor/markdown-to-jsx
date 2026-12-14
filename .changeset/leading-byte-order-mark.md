---
"markdown-to-jsx": patch
---

A document that starts with a byte order mark (common in files saved by Windows editors) now renders correctly in the React, React Native, Solid, and Vue outputs. Before, the invisible mark kept the first line from being recognized, so a leading `# Heading` showed up as a paragraph with the `#` still visible, and a leading frontmatter block showed up as a heading instead of being hidden.
