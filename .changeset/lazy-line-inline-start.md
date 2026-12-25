---
"markdown-to-jsx": patch
---

A wrapped line in a list item or blockquote now stays there when it starts with inline code, strikethrough, an inline HTML tag such as `<br>`, an autolink, a `#tag`, or a number such as `3.5`. Before, that line became a separate paragraph after the list or quote, and the numbered items below it could turn into plain text.
