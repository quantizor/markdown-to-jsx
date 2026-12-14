---
"markdown-to-jsx": patch
---

Inside a quote, an HTML tag or component followed by a line that leaves off the `>` (such as `> <x-y>a` with `h` on the next line) no longer leaves an invisible control character in the rendered text.
