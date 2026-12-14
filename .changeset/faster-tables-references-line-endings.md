---
"markdown-to-jsx": patch
---

Several common document shapes parse faster, with identical output. Each figure below comes from paired runs against the previous code on one machine:

- Tables with long cells parse up to 40% faster, and tables with short cells perform the same as before.
- Documents with many reference-style links parse about 10% faster.
- Files saved with Windows line endings compile 3 to 9% faster.
- When streaming, a long final paragraph with few links parses about 20% faster.

Typical documents perform the same as before.
