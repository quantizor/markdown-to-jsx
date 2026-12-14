---
"markdown-to-jsx": patch
---

Markdown written by the markdown output can no longer turn into a live HTML tag when another library renders it. A crafted document that opened a `<?` or `<!` block on the same line where an earlier one closed could come out as markdown that a renderer such as marked read as an HTML element with a working event handler. That output is now harmless. This matters if you pass untrusted markdown through the markdown output and then render the result with a different library.
