---
"markdown-to-jsx": patch
---

Documents with long paragraphs parse faster: on the long-paragraph stress fixture, parsing is about 10 to 15% faster and HTML output about 5 to 7% faster, measured in paired runs against the previous code on one machine. Short documents perform the same as before, and output is unchanged.
