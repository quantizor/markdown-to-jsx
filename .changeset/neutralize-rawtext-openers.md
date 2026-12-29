---
'markdown-to-jsx': patch
---

Security: escaping an unsafe or unclosed raw HTML opening tag (such as `<textarea>`, `<style>`, `<script>`, or `<svg>` with CDATA) in markdown output or in HTML output with `tagfilter` turned off now neutralizes the inner markup as well, so nested tags are no longer left live when passed to a browser or another markdown library. If you render markdown from people you don't fully trust, please upgrade.

Thanks Neungburut Srirod for the report!
