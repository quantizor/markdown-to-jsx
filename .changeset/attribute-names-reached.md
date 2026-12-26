---
'markdown-to-jsx': patch
---

Security: attributes are now checked under the name they end up with on the page. Some unusual spellings were passed along as harmless and then turned into a `javascript:` link (Vue, Solid, Preact, and React rendered on the server) or into live HTML (Solid, including from the text after a code block's language, which `disableParsingRawHTML` didn't cover). If you render markdown from people you don't fully trust, please upgrade.

Thanks zebbern for the report!
