---
"markdown-to-jsx": patch
---

In the HTML and markdown outputs, a `<pre>`, `<script>`, `<style>`, or `<textarea>` block renamed through `overrides` now closes under its new name. Mapping `pre` to `div` used to write `<div>x</pre>`, and mapping it to `script` left the script open over the rest of the page.
