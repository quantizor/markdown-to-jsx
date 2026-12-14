---
"markdown-to-jsx": patch
---

Text inside a `<pre>`, `<script>`, `<style>`, or `<textarea>` block is no longer cut off at a longer closing tag that starts with the same name, such as `</preamble>` inside a `<pre>`. React used to render `<pre>x</preamble> y</pre>` as just `x`.
