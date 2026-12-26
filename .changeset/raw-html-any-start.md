---
'markdown-to-jsx': patch
---

Security: untrusted markdown can no longer get script into the page through raw HTML that a browser reads differently from the library, such as a tag tucked inside another tag's attribute or a quote that pairs up in an unexpected place. This affected the React, HTML, Vue, and Solid outputs with default options. Every tag in raw HTML is now checked on its own, so it stays safe no matter where a browser starts reading. If you render markdown from people you don't fully trust, please upgrade.

Thanks zebbern for the report!
