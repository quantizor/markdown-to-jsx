[![npm version](https://badge.fury.io/js/markdown-to-jsx.svg)](https://badge.fury.io/js/markdown-to-jsx) [![downloads](https://badgen.net/npm/dy/markdown-to-jsx)](https://npm-stat.com/charts.html?package=markdown-to-jsx)

`markdown-to-jsx` JavaScript और TypeScript-आधारित परियोजनाओं के लिए एक gfm+commonmark अनुरूप markdown पार्सर और कंपाइलर टूलचेन है। यह अत्यधिक तेज़ है, वास्तविक समय की अंतरक्रियाशीलता के लिए पर्याप्त तेज़ी से बड़े दस्तावेज़ों को प्रोसेस करने में सक्षम है।

लाइब्रेरी की कुछ विशेष सुविधाएं:

- आपके markdown में मौजूद कच्चा HTML `dangerouslySetInnerHTML` के बिना वास्तविक एलिमेंट्स बन जाता है।

- आप कंपाइलर या `<Markdown>` कंपोनेंट द्वारा रेंडर किए गए किसी भी HTML टैग को ओवरराइड कर सकते हैं, ताकि props जोड़ सकें या अपना कोई कंपोनेंट लगा सकें।

- हर GFM सिंटैक्स समर्थित है, जिसमें टेबल, टास्क लिस्ट, स्ट्राइकथ्रू, ऑटोलिंक और टैग फ़िल्टरिंग शामिल हैं, साथ ही `<mark>` के लिए `==highlight==` भी।

- [highlight.js](https://highlightjs.org/) समर्थन के साथ फ़ेंस्ड कोड ब्लॉक्स; highlight.js सेट अप करने के निर्देशों के लिए [सिंटैक्स हाइलाइटिंग](#syntax-highlighting) देखें।

<h2>विषय-सूची</h2>

<!-- TOC -->

- [अपग्रेडिंग](#upgrading)
  - [v8.x से v9.x तक](#from-v8x-to-v9x)
  - [v7.x से v8.x तक](#from-v7x-to-v8x)
- [इंस्टॉलेशन](#installation)
- [उपयोग](#usage)
  - [एंट्री पॉइंट्स](#entry-points)
    - [मुख्य](#main)
    - [React](#react)
      - [React Server Components (RSC)](#react-server-components-rsc)
    - [React Native](#react-native)
    - [SolidJS](#solidjs)
    - [Vue.js](#vuejs)
    - [HTML](#html)
    - [Markdown](#markdown)
  - [लाइब्रेरी विकल्प](#library-options)
    - [सभी विकल्प](#all-options)
    - [options.createElement](#optionscreateelement)
    - [options.forceWrapper](#optionsforcewrapper)
    - [options.overrides](#optionsoverrides)
    - [options.evalUnserializableExpressions](#optionsevalunserializableexpressions)
    - [options.ignoreHTMLBlocks](#optionsignorehtmlblocks)
    - [options.renderRule](#optionsrenderrule)
    - [options.sanitizer](#optionssanitizer)
    - [कच्चा HTML सैनिटाइज़ेशन](#raw-html-sanitization)
    - [options.slugify](#optionsslugify)
    - [options.wrapper](#optionswrapper)
      - [अन्य उपयोगी रेसिपीज़](#other-useful-recipes)
    - [options.wrapperProps](#optionswrapperprops)
  - [सिंटैक्स हाइलाइटिंग](#syntax-highlighting)
  - [शॉर्टकोड्स को हैंडल करना](#handling-shortcodes)
  - [स्ट्रीमिंग Markdown](#स्ट्रीमिंग-markdown)
  - [Preact के साथ उपयोग](#usage-with-preact)
  - [AST संरचना](#ast-anatomy)
    - [नोड प्रकार](#node-types)
    - [उदाहरण AST संरचना](#example-ast-structure)
    - [टाइप जांच](#type-checking)
  - [समस्याएं](#gotchas)
- [परिवर्तन लॉग](#changelog)
- [दान करें](#donate)

<!-- /TOC -->

<h2 id="upgrading">अपग्रेडिंग</h2>

<h3 id="from-v8x-to-v9x">v8.x से v9.x तक</h3>

**ब्रेकिंग परिवर्तन:**

- **`ast` विकल्प हटाया गया**: `compiler()` पर `ast: true` विकल्प हटा दिया गया है। AST तक सीधे पहुंचने के लिए नए `parser()` फ़ंक्शन का उपयोग करें।

```typescript
/** v8 */ compiler('# नमस्कार दुनिया', { ast: true })
/** v9 */ parser('# नमस्कार दुनिया')
```

- **`namedCodesToUnicode` विकल्प हटाया गया**: `namedCodesToUnicode` विकल्प हटा दिया गया है। सभी नामित HTML एंटिटीज अब पूर्ण एंटिटी सूची के माध्यम से डिफ़ॉल्ट रूप से समर्थित हैं, इसलिए कस्टम एंटिटी मैपिंग की अब आवश्यकता नहीं है।

```typescript
/** v8 */ compiler('&le; symbol', { namedCodesToUnicode: { le: '\u2264' } })
/** v9 */ compiler('&le; symbol')
```

- **`tagfilter` डिफ़ॉल्ट रूप से सक्षम**: खतरनाक HTML टैग (`script`, `iframe`, `style`, `title`, `textarea`, `xmp`, `noembed`, `noframes`, `plaintext`, `base`, `body`, `html`, `link`, `meta`) React, HTML, Solid, Vue, और React Native आउटपुट में डिफ़ॉल्ट रूप से एस्केप किए जाते हैं। अंतिम पाँच टैग GFM की सूची से आगे जाते हैं, क्योंकि इनमें से हर एक दस्तावेज़ में कहीं से भी पूरे पेज को बदल देता है: `base` हर सापेक्ष लिंक और इमेज को किसी दूसरी साइट पर भेज देता है, भटका हुआ `body` या `html` टैग होस्ट पेज की स्टाइल बदल सकता है या उसे छिपा सकता है, `meta` रीफ़्रेश पेज को कहीं और ले जाता है, और `link` स्टाइलशीट किसी और की CSS लोड करती है। GFM के अनुरूप, केवल प्रत्येक टैग का अग्रणी `<` निष्क्रिय होता है; टैग की कोई भी सामग्री और बंद टैग निष्क्रिय पाठ के रूप में दिखते रहते हैं, और फ़िल्टर किए गए पैरेंट के अंदर अनुमत नेस्टेड टैग सामान्य रूप से रेंडर होते रहते हैं।

```typescript
/** v8 */ टैग JSX एलिमेंट्स के रूप में रेंडर किए गए
/** v9 */ टैग डिफ़ॉल्ट रूप से एस्केप किए गए (पूर्ण स्रोत निष्क्रिय पाठ के रूप में)
compiler('<script>alert("xss")</script>')
// React: <span>&lt;script&gt;alert("xss")&lt;/script&gt;</span>
// HTML:  &lt;script>alert("xss")&lt;/script>

/** पुराना व्यवहार पुनर्स्थापित करें */
compiler('<script>alert("xss")</script>', { tagfilter: false })
```

**नई सुविधाएं:**

- **नया `parser` फ़ंक्शन**: रेंडरिंग के बिना पार्स की गई AST तक सीधी पहुंच प्रदान करता है। यह AST नोड्स प्राप्त करने का अनुशंसित तरीका है।

- **नए एंट्री पॉइंट्स**: बेहतर ट्री-शेकिंग और चिंताओं के पृथक्करण के लिए React-विशिष्ट, HTML-विशिष्ट और markdown-विशिष्ट एंट्री पॉइंट्स अब उपलब्ध हैं।

```typescript
// React-विशिष्ट उपयोग
import Markdown, { compiler, parser } from 'markdown-to-jsx/react'

// HTML स्ट्रिंग आउटपुट
import { compiler, astToHTML, parser } from 'markdown-to-jsx/html'

// Markdown स्ट्रिंग आउटपुट (राउंड-ट्रिप कंपाइलेशन)
import { compiler, astToMarkdown, parser } from 'markdown-to-jsx/markdown'
```

**माइग्रेशन गाइड:**

1. **`compiler(..., { ast: true })` को `parser()` से बदलें**:

```typescript
/** v8 */ compiler(markdown, { ast: true })
/** v9 */ parser(markdown)
```

2. **React इम्पोर्ट्स को `/react` एंट्री पॉइंट पर माइग्रेट करें** (वैकल्पिक लेकिन अनुशंसित):

```typescript
/** लिगेसी */ import from 'markdown-to-jsx'
/** अनुशंसित */ import from 'markdown-to-jsx/react'
```

3. **`namedCodesToUnicode` विकल्प हटाएं**: सभी नामित HTML एंटिटीज अब स्वचालित रूप से समर्थित हैं, इसलिए आप किसी भी कस्टम एंटिटी मैपिंग को हटा सकते हैं।

```typescript
/** v8 */ compiler('&le; symbol', { namedCodesToUnicode: { le: '\u2264' } })
/** v9 */ compiler('&le; symbol')
```

**नोट:** मुख्य एंट्री पॉइंट (`markdown-to-jsx`) पिछड़ी संगतता के लिए काम करना जारी रखता है, लेकिन वहां React कोड को हटाना अप्रचलित किया गया है और भविष्य के प्रमुख रिलीज़ में हटा दिया जाएगा। React-विशिष्ट उपयोग के लिए `markdown-to-jsx/react` पर माइग्रेट करने पर विचार करें।

<details>
<summary>### पुराने माइग्रेशन गाइड</summary>

<h3 id="from-v7x-to-v8x">v7.x से v8.x तक</h3>

**ब्रेकिंग परिवर्तन:**

- टाइप `ParserResult` का नाम बदलकर `ASTNode` किया गया - यदि आप अपने कोड में `MarkdownToJSX.ParserResult` का उपयोग कर रहे थे, तो `MarkdownToJSX.ASTNode` में अपडेट करें

```typescript
/** v7 */ MarkdownToJSX.ParserResult[]
/** v8+ */ MarkdownToJSX.ASTNode[]
```

- एकाधिक `RuleType` enums को `RuleType.textFormatted` में समेकित किया गया - यदि आप `RuleType.textBolded`, `RuleType.textEmphasized`, `RuleType.textMarked`, या `RuleType.textStrikethroughed` की जांच कर रहे थे, तो `RuleType.textFormatted` की जांच करने और नोड का `tag` (`strong`, `em`, `mark`, या `del`) पढ़ने के लिए अपडेट करें:

```typescript
/** v7 */ RuleType.textBolded
/** v8+ */ RuleType.textFormatted && node.tag === 'strong'
```

</details>

<h2 id="installation">इंस्टॉलेशन</h2>

अपने पसंदीदा पैकेज मैनेजर के साथ `markdown-to-jsx` इंस्टॉल करें।

```shell
npm i markdown-to-jsx
```

<h2 id="usage">उपयोग</h2>

`markdown-to-jsx` आसान JSX संरचना के लिए डिफ़ॉल्ट रूप से एक React कंपोनेंट एक्सपोर्ट करता है:

ES6-शैली उपयोग\*:

```tsx
import Markdown from 'markdown-to-jsx'
import React from 'react'
import { createRoot } from 'react-dom/client'

createRoot(document.body).render(<Markdown># नमस्कार दुनिया!</Markdown>)

/*
    रेंडर करता है:

    <h1>नमस्कार दुनिया!</h1>
 */
```

\* **नोट: JSX बहुपंक्ति टेक्स्ट में नई लाइनों को मूल रूप से संरक्षित नहीं करता है। सामान्य तौर पर, JSX में सीधे markdown लिखना हतोत्साहित किया जाता है और अपनी सामग्री को अलग .md फ़ाइलों में रखना और उन्हें require करना एक बेहतर विचार है, शायद webpack के [raw-loader](https://github.com/webpack-contrib/raw-loader) का उपयोग करके।**

<h3 id="entry-points">एंट्री पॉइंट्स</h3>

`markdown-to-jsx` विभिन्न उपयोग के मामलों के लिए कई एंट्री पॉइंट्स प्रदान करता है:

<h4 id="main">मुख्य</h4>

लिगेसी डिफ़ॉल्ट एंट्री पॉइंट React कंपाइलर और कंपोनेंट सहित सब कुछ एक्सपोर्ट करता है:

```tsx
import Markdown, { compiler, parser } from 'markdown-to-jsx'
```

_इस एंट्री पॉइंट में React कोड अप्रचलित है और भविष्य के प्रमुख रिलीज़ में हटा दिया जाएगा, `markdown-to-jsx/react` पर माइग्रेट करें।_

<h4 id="react">React</h4>

React-विशिष्ट उपयोग के लिए, `/react` एंट्री पॉइंट से इम्पोर्ट करें:

```tsx
import Markdown, { compiler, parser, astToJSX } from 'markdown-to-jsx/react'

const jsxElement = compiler('# नमस्कार दुनिया')

function App() {
  return <Markdown children="# नमस्कार दुनिया" />
}

/** या parser + astToJSX का उपयोग करें */
const ast = parser('# नमस्कार दुनिया')
const jsxElement2 = astToJSX(ast)
```

<h5 id="react-server-components-rsc">React Server Components (RSC)</h5>

`Markdown` कंपोनेंट स्वचालित रूप से पता लगाता है कि यह React Server Component (RSC) या क्लाइंट वातावरण में चल रहा है और तदनुसार अनुकूलित होता है। किसी 'use client' निर्देश की आवश्यकता नहीं है।

**Server Component (RSC) उपयोग:**

```tsx
// Server Component - स्वचालित रूप से काम करता है
import Markdown from 'markdown-to-jsx/react'

export default async function Page() {
  const content = await fetchMarkdownContent()
  return <Markdown>{content}</Markdown>
}
```

**Client Component उपयोग:**

```tsx
// Client Component - भी स्वचालित रूप से काम करता है
'use client'
import Markdown from 'markdown-to-jsx/react'

export function ClientMarkdown({ content }: { content: string }) {
  return <Markdown>{content}</Markdown>
}
```

**नोट्स:**

- `MarkdownProvider` और `MarkdownContext` केवल क्लाइंट के लिए हैं और RSC वातावरण में no-ops बन जाते हैं
- RSC रेंडरिंग क्लाइंट-साइड हाइड्रेशन से बचकर बेहतर प्रदर्शन प्रदान करती है
- कंपोनेंट दोनों वातावरणों में समान आउटपुट बनाए रखता है
- मौजूदा कोड के लिए किसी माइग्रेशन की आवश्यकता नहीं है

<h4 id="react-native">React Native</h4>

React Native उपयोग के लिए, `/native` एंट्री पॉइंट से इम्पोर्ट करें:

```tsx
import Markdown, { compiler, parser, astToNative } from 'markdown-to-jsx/native'
import { View, Text, StyleSheet, Linking } from 'react-native'

const nativeElement = compiler('# नमस्कार दुनिया', {
  styles: {
    heading1: { fontSize: 32, fontWeight: 'bold' },
    paragraph: { marginVertical: 8 },
    link: { color: 'blue', textDecorationLine: 'underline' },
  },
  onLinkPress: url => {
    Linking.openURL(url)
  },
})

const markdown = `# नमस्कार दुनिया

This is a [link](https://example.com) with **bold** and *italic* text.
`

function App() {
  return (
    <View>
      <Markdown
        children={markdown}
        options={{
          styles: StyleSheet.create({
            heading1: { fontSize: 32, fontWeight: 'bold' },
            paragraph: { marginVertical: 8 },
            link: { color: 'blue', textDecorationLine: 'underline' },
          }),
          onLinkPress: url => {
            Linking.openURL(url)
          },
        }}
      />
    </View>
  )
}
```

**React Native-विशिष्ट विकल्प:**

- `onLinkPress?: (url: string, title?: string) => void` - लिंक प्रेस के लिए कस्टम हैंडलर (डिफ़ॉल्ट `Linking.openURL`)
- `onLinkLongPress?: (url: string, title?: string) => void` - लिंक लॉन्ग प्रेस के लिए हैंडलर
- `styles?: NativeStyles` - प्रत्येक एलिमेंट प्रकार के लिए की-वार स्टाइल ओवरराइड्स। प्रत्येक की अपने लक्ष्य कंपोनेंट के अनुसार संकीर्ण की गई है (इनलाइन सामग्री और शीर्षकों के लिए `TextStyle`, कंटेनर के लिए `ViewStyle`, इमेज के लिए `ImageStyle`)।
- `wrapperProps?: ViewProps | TextProps` - रैपर कंपोनेंट के लिए props (ब्लॉक के लिए डिफ़ॉल्ट `View`, इनलाइन के लिए `Text`)

**डिफ़ॉल्ट स्टाइल:**

React Native आउटपुट एक स्वच्छ, न्यूनतम बेस स्टाइलशीट के साथ आता है ताकि मार्कडाउन बॉक्स से बाहर एक पठनीय पदानुक्रम के साथ रेंडर हो: एक शीर्षक आकार कैस्केड, मोनोस्पेस कोड, ब्लॉक्स के बीच स्पेसिंग, एक ब्लॉककोट रूल, और एक हेडर पंक्ति व संरेखित कॉलम वाली टेबल। सब कुछ अनुकूलन योग्य बना रहता है। `styles` में प्रत्येक की उस एलिमेंट के डिफ़ॉल्ट के ऊपर मर्ज होती है, इसलिए एक प्रॉपर्टी सेट करने पर (जैसे `heading1.color`) बाकी डिफ़ॉल्ट बना रहता है। `styles.text` सभी रेंडर किए गए टेक्स्ट के नीचे लागू होने वाला एक बेस है, इसलिए आप पूरे दस्तावेज़ के लिए एक साथ फ़ॉन्ट, रंग और आकार सेट कर सकते हैं:

```tsx
<Markdown options={{ styles: { text: { color: '#333', fontSize: 17 } } }}>{content}</Markdown>
```

किसी भी एलिमेंट को उसकी की के ज़रिए ओवरराइड करें। हर की वैकल्पिक है और डिफ़ॉल्ट के ऊपर मर्ज होती है, इसलिए आप केवल वे ही प्रॉपर्टीज़ बदलते हैं जिनका नाम आप लेते हैं:

```tsx
<Markdown
  options={{
    styles: {
      heading1: { color: '#b91c1c' }, // एक प्रॉपर्टी बदलें, बाकी डिफ़ॉल्ट बनाए रखें
      blockquote: { borderLeftColor: '#b91c1c' },
      codeInline: { backgroundColor: '#f4f4f5' },
    },
  }}
>
  {content}
</Markdown>
```

उपलब्ध कीज़, प्रत्येक उसके लक्ष्य कंपोनेंट द्वारा स्वीकृत स्टाइल के अनुसार टाइप की गई (`TextStyle`, `ViewStyle`, या `ImageStyle`):

- टेक्स्ट: `text` (सभी रेंडर किए गए टेक्स्ट के नीचे लागू होने वाला बेस), `paragraph`, `heading1` से `heading6` तक, `link`, `footnote`, `codeInline`, `strong`, `em`, `del`, `mark`, `listItemBullet`, `listItemNumber`
- ब्लॉक्स: `blockquote`, `codeBlock`, `thematicBreak`, `image`
- सूचियां: `listOrdered`, `listUnordered`, `listItem`
- टेबल्स: `table`, `tableHeader`, `tableHeaderCell`, `tableHeaderText` (बोल्ड हेडर टेक्स्ट), `tableRow`, `tableCell`, `tableCellDivider` और `tableRowDivider` (ग्रिड लाइनें)
- GFM टास्क: `gfmTask` (बना हुआ चेकबॉक्स), `gfmTaskChecked` (चेक की गई अवस्था का एक्सेंट फ़िल), `checkmark` (चेकमार्क ग्लिफ़)

कच्चे HTML कंटेनर टैग (`div`, `section`, `article`, `ul`, `ol`, `li`, `th`, `td`, और इसी तरह के) भी अपने ही टैग नाम के तहत एक स्टाइल स्वीकार करते हैं।

किसी एलिमेंट की रेंडरिंग को दोबारा स्टाइल करने के बजाय पूरी तरह बदलने के लिए, `overrides` का उपयोग करें। यहाँ styles और overrides को मिलाकर एक पूर्ण रूप से थीम्ड कॉन्फ़िगरेशन है, साथ ही एक `renderRule` जो फेंस्ड कोड को सिंटैक्स हाइलाइटर से बदल देता है:

```tsx
const Callout = ({ children }) => (
  <View style={{ borderLeftColor: '#3fb950', borderLeftWidth: 4, paddingLeft: 12 }}>{children}</View>
)

<Markdown
  options={{
    styles: {
      text: { color: '#c9d1d9' }, // सभी टेक्स्ट के लिए बेस रंग
      heading1: { color: '#f0f6fc', fontSize: 26 },
      link: { color: '#58a6ff', textDecorationLine: 'none' },
    },
    overrides: { blockquote: { component: Callout } },
    wrapperProps: { style: { backgroundColor: '#0d1117', padding: 12 } },
    renderRule(next, node, _renderChildren, state) {
      if (node.type === RuleType.codeBlock) {
        return <MySyntaxHighlighter key={state.key} code={node.text} lang={node.lang} />
      }
      return next()
    },
  }}
>
  {content}
</Markdown>
```

फेंस्ड कोड ब्लॉक `<pre><code>` के रूप में रेंडर होता है, और किसी भी एलिमेंट को फेंस की भाषा नहीं मिलती, इसलिए भाषा-जागरूक कोड रेंडरिंग (सिंटैक्स हाइलाइटिंग, ```` ```latex ```` के लिए एक KaTeX ब्लॉक) `renderRule` में होनी चाहिए, जहाँ `node.lang` और `node.text` उपलब्ध हैं।

**ओवरराइड्स:**

Native पर ओवरराइड्स वेब के समान काम करते हैं: `overrides` की HTML टैग नामों के अनुरूप होती हैं और पार्स की गई मार्कडाउन तथा कच्चे HTML दोनों पर सक्रिय होती हैं। उदाहरण के लिए, `code` को ओवरराइड करके इनलाइन बैकटिक्स और फेंस्ड कोड ब्लॉक के आंतरिक एलिमेंट को बदलें, `pre` को ओवरराइड करके फेंस्ड कोड को रैप करें, `input` को ओवरराइड करके GFM कार्यों के लिए वास्तविक चेकबॉक्स विज़ुअल रेंडर करें, और `ul`/`ol`/`li` को ओवरराइड करके सूची कंटेनर और पंक्तियाँ बदलें। बुलेट और संख्याएँ `li` के अंदर लाइब्रेरी द्वारा नियंत्रित रहती हैं।

जब रेंडरर द्वारा दी गई स्टाइल (`styles.codeInline`, `styles.gfmTask` आदि) और `overrides[tag].props.style` दोनों सेट हों, तो वे React Native स्टाइल ऐरे के रूप में मर्ज हो जाती हैं, संघर्ष की स्थिति में ओवरराइड-स्तर की स्टाइलिंग जीतती है।

**GFM टास्क चेकबॉक्स:**

टास्क चेकबॉक्स (`- [x]`, `- [ ]`) `<input type="checkbox">` टैग के माध्यम से रेंडर होते हैं जो डिफ़ॉल्ट रूप से `View` पर मैप होता है और एक बना हुआ चेकबॉक्स दिखाता है: एक रूपरेखा वाला बॉक्स जो टास्क पूरा होने पर एक एक्सेंट रंग और एक चेकमार्क से भर जाता है। यह चेकबॉक्स लिस्ट बुलेट की जगह लेता है, जिसे टास्क आइटम्स के लिए दबा दिया जाता है। बॉक्स को दोबारा स्टाइल करने के लिए `styles.gfmTask` का उपयोग करें, या विज़ुअल को पूरी तरह बदलने के लिए (जैसे वास्तविक `<Image>` चेकबॉक्स, एनिमेटेड स्थिति आदि) `input` को ओवरराइड करें। आपके ओवरराइड कंपोनेंट को `checked`, `type: 'checkbox'`, `readOnly`, मर्ज की गई `style`, और एक फ़ॉलबैक मार्कर के रूप में `[x]` या `[ ]` दिखाने वाला एक `<Text>` चाइल्ड मिलता है; जो उपभोक्ता विज़ुअल को पूर्णतः अनुकूलित करते हैं उन्हें इस चाइल्ड को अनदेखा करना चाहिए और `props.checked` के आधार पर अपना स्वयं का संकेतक रेंडर करना चाहिए।

टास्क के चारों ओर लिस्ट आइटम रैपर पर डिफ़ॉल्ट रूप से `flexDirection: 'row'` और `alignItems: 'flex-start'` लागू होते हैं, ताकि चेकबॉक्स लेबल की पहली पंक्ति के साथ संरेखित हो; इसके बाद चेकबॉक्स का अपना टॉप मार्जिन उसे उस पंक्ति के सापेक्ष केंद्र में रखता है, जिससे लेबल के अनेक पंक्तियों में लिपटने पर भी वह सही स्थान पर बना रहता है। अपना `styles.listItem` पास करके इन्हें ओवरराइड करें: `mergeStyle` पंक्ति वाले डिफ़ॉल्ट को नीचे रखता है, इसलिए आप जो भी प्रॉपर्टी सेट करेंगे वह संघर्ष की स्थिति में जीतेगी (जैसे, चेकबॉक्स को पूरे लेबल के सापेक्ष लंबवत रूप से केंद्रित करने के लिए `alignItems: 'center'` पास करें)।

**HTML टैग मैपिंग:**
HTML टैग स्वचालित रूप से React Native कंपोनेंट्स पर मैप किए जाते हैं:

- `<img>` → `Image` कंपोनेंट
- ब्लॉक एलिमेंट्स (`<div>`, `<section>`, `<article>`, `<blockquote>`, `<hr>`, `<input>`, `<ul>`, `<ol>`, `<li>`, `<table>`, आदि) → `View` कंपोनेंट
- इनलाइन एलिमेंट्स (`<span>`, `<strong>`, `<em>`, `<a>`, शीर्षक, `<code>`, आदि) → `Text` कंपोनेंट
- Type 1 ब्लॉक्स (`<pre>`, `<script>`, `<style>`, `<textarea>`) → `View` कंपोनेंट

**टेक्स्ट और ब्लॉक्स का मिश्रण:** React Native टेक्स्ट के अंदर किसी इमेज या व्यू को नेस्ट नहीं कर सकता, इसलिए जब कोई इनलाइन कंटेनर (पैराग्राफ़, शीर्षक, बोल्ड या इटैलिक टेक्स्ट, या लिंक) किसी इमेज या ब्लॉक-स्तरीय सामग्री को धारण करता है, तो वह `Text` के बजाय `View` के रूप में रेंडर होता है। उसका टेक्स्ट एक `Text` में समूहित किया जाता है ताकि वह एक ही पंक्ति में प्रवाहित होता रहे, इमेज अपने स्वयं के एलिमेंट के रूप में रेंडर होती है, और लिंक के अंदर की इमेज `Pressable` के माध्यम से टैप करने योग्य बनी रहती है। जिस कंटेनर में केवल टेक्स्ट होता है, वह `Text` के रूप में रेंडर होता है।

**नोट:** बेहतर पहुंच और खोज योग्यता के लिए लिंक डिफ़ॉल्ट रूप से रेखांकित हैं। आप इसे `styles.link` विकल्प के माध्यम से ओवरराइड कर सकते हैं।

**नोट:** फ़ुटनोट संदर्भ मार्कर (`[^1]`, परिभाषा होने पर) सुपरस्क्रिप्ट के रूप में रेंडर होते हैं, जो वेब रेंडरर द्वारा उत्पन्न `<sup>` से मेल खाता है। React Native स्टाइल के ज़रिए इनलाइन टेक्स्ट को न ऊपर उठा सकता है न सिकोड़ सकता है (यह इनलाइन टेक्स्ट पर `verticalAlign` और ट्रांसफ़ॉर्म को नज़रअंदाज़ करता है), इसलिए संख्यात्मक मार्कर यूनिकोड सुपरस्क्रिप्ट ग्लिफ़ (`¹²³`) का उपयोग करते हैं, जिन्हें फ़ॉन्ट स्वयं ही आसपास के टेक्स्ट के सापेक्ष ऊपर उठाकर और उपयुक्त आकार में बनाता है। गैर-संख्यात्मक पहचानकर्ता (`[^note]`) सादे टेक्स्ट के रूप में रेंडर होते हैं। मार्कर को `styles.footnote` विकल्प के ज़रिए स्टाइल करें।

<h4 id="solidjs">SolidJS</h4>

SolidJS उपयोग के लिए, `/solid` एंट्री पॉइंट से इम्पोर्ट करें:

```tsx
import Markdown, {
  compiler,
  parser,
  astToJSX,
  MarkdownProvider,
} from 'markdown-to-jsx/solid'
import { createSignal } from 'solid-js'

// स्थिर सामग्री
const solidElement = compiler('# नमस्कार दुनिया')

function App() {
  return <Markdown children="# नमस्कार दुनिया" />
}

// रिएक्टिव सामग्री (सामग्री बदलने पर स्वचालित रूप से अपडेट होती है)
function ReactiveApp() {
  const [content, setContent] = createSignal('# नमस्कार दुनिया')
  return <Markdown>{content}</Markdown>
}

// या parser + astToJSX का उपयोग करें
const ast = parser('# नमस्कार दुनिया')
const solidElement2 = astToJSX(ast)

// डिफ़ॉल्ट विकल्पों के लिए कॉन्टेक्स्ट का उपयोग करें
function AppWithContext() {
  return (
    <MarkdownProvider options={{ sanitizer: customSanitizer }}>
      <Markdown># Content</Markdown>
    </MarkdownProvider>
  )
}
```

**SolidJS-विशिष्ट सुविधाएं:**

- **रिएक्टिव सामग्री**: `Markdown` कंपोनेंट markdown सामग्री बदलने पर स्वचालित अपडेट के लिए signals/accessors स्वीकार करता है
- **मेमोइज़ेशन**: कंपोनेंट केवल तभी दोबारा पार्स करता है जब उसकी सामग्री या विकल्प बदलते हैं
- **Context API**: डिफ़ॉल्ट विकल्प प्रदान करने और prop drilling से बचने के लिए `MarkdownProvider` का उपयोग करें

<h4 id="vuejs">Vue.js</h4>

Vue.js 3 उपयोग के लिए, `/vue` एंट्री पॉइंट से इम्पोर्ट करें:

```tsx
import Markdown, { compiler, parser, astToJSX } from 'markdown-to-jsx/vue'
import { h } from 'vue'

// कंपाइलर का उपयोग करना
const vnode = compiler('# नमस्कार दुनिया')

// कंपोनेंट का उपयोग करना
<Markdown children="# नमस्कार दुनिया" />

// या parser + astToJSX का उपयोग करें
const ast = parser('# नमस्कार दुनिया')
const vnode2 = astToJSX(ast)
```

**Vue.js-विशिष्ट सुविधाएं:**

- **Vue 3 समर्थन**: Vue 3 के `h()` रेंडर फ़ंक्शन API का उपयोग करता है
- **JSX समर्थन**: `@vue/babel-plugin-jsx` या `@vitejs/plugin-vue-jsx` के माध्यम से Vue 3 JSX के साथ काम करता है
- **HTML एट्रिब्यूट्स**: मानक HTML एट्रिब्यूट्स का उपयोग करता है (`className` के बजाय `class`)
- **कंपोनेंट ओवरराइड्स**: Options API और Composition API कंपोनेंट्स दोनों के लिए समर्थन

<h4 id="html">HTML</h4>

HTML स्ट्रिंग आउटपुट (सर्वर-साइड रेंडरिंग) के लिए, `/html` एंट्री पॉइंट से इम्पोर्ट करें:

```tsx
import { compiler, astToHTML, parser } from 'markdown-to-jsx/html'

const htmlString = compiler('# नमस्कार दुनिया')

/** या parser + astToHTML का उपयोग करें */
const ast = parser('# नमस्कार दुनिया')
const htmlString2 = astToHTML(ast)
```

<h4 id="markdown">Markdown</h4>

markdown-to-markdown कंपाइलेशन (सामान्यीकरण और फ़ॉर्मेटिंग) के लिए, `/markdown` एंट्री पॉइंट से इम्पोर्ट करें:

```typescript
import { compiler, astToMarkdown, parser } from 'markdown-to-jsx/markdown'

const normalizedMarkdown = compiler('नमस्कार दुनिया\n==============\n\n* एक\n* दो')
// '# नमस्कार दुनिया\n\n- एक\n- दो'

/** या AST के साथ काम करें */
const ast = parser('नमस्कार दुनिया\n==============')
const normalizedMarkdown2 = astToMarkdown(ast)
```

दो विकल्प तय करते हैं कि markdown कैसे लिखा जाए:

- `useReferenceLinks` (डिफ़ॉल्ट `false`) लिंक और इमेज को रेफ़रेंस लिंक के रूप में लिखता है। हर लिंक या इमेज को दस्तावेज़ के अंत में अपनी अलग क्रमांकित परिभाषा मिलती है।
- `useSetextHeaders` (डिफ़ॉल्ट `false`) स्तर 1 और 2 की हेडिंग को `=` या `-` से रेखांकित टेक्स्ट के रूप में लिखता है। स्तर 3 से 6 की हेडिंग अपना `#` रखती हैं।

```typescript
compiler('# शीर्षक\n\n[दस्तावेज़](https://example.com) देखें।', {
  useReferenceLinks: true,
  useSetextHeaders: true,
})
// 'शीर्षक\n======\n\n[दस्तावेज़][ref1] देखें।\n\n[ref1]: https://example.com'
```

यदि किसी कोड ब्लॉक या इनलाइन कोड की सामग्री को कच्चे HTML या लिंक के रूप में पढ़ना असुरक्षित हो, तो उसे एंटिटी के साथ `<pre><code>` या `<code>` के रूप में लिखा जाता है, क्योंकि कोई अन्य रेंडरर उसके आसपास के मार्कअप को कच्चे HTML के रूप में पढ़ सकता है। ब्राउज़र वही अक्षर दिखाता है, और बाकी कोड अपनी फ़ेंस या बैकटिक रखता है। लिंक और इमेज पतों में कंट्रोल वर्ण प्रतिशत-एन्कोड (`%01`) करके लिखे जाते हैं, ताकि आउटपुट दोबारा पार्स होने पर भी उसी तरह पढ़ा जाए।

<h3 id="library-options">लाइब्रेरी विकल्प</h3>

<h4 id="all-options">सभी विकल्प</h4>

| विकल्प                          | टाइप                          | डिफ़ॉल्ट | विवरण                                                                                                                                                  |
| ------------------------------- | ----------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `breaks`                        | `boolean`                     | `false`  | पैराग्राफ़, शीर्षक या फ़ुटनोट के भीतर एक अकेले लाइन ब्रेक को `<br>` के रूप में रेंडर करें, बजाय दोनों पंक्तियों को स्पेस से जोड़ने के। इनलाइन HTML टैग के भीतर का टेक्स्ट अपने लाइन ब्रेक बनाए रखता है। |
| `createElement`                 | `function`                    | -        | कस्टम createElement व्यवहार (केवल React/React Native/SolidJS/Vue)। विवरण के लिए [createElement](#optionscreateelement) देखें।                          |
| `disableAutoLink`               | `boolean`                     | `false`  | नंगे URLs के एंकर टैग में स्वचालित रूपांतरण को अक्षम करें।                                                                                             |
| `disableFrontmatter`            | `boolean`                     | `false`  | दस्तावेज़ की पहली पंक्ति के `---` को YAML फ्रंटमैटर की शुरुआत के बजाय थीमैटिक ब्रेक के रूप में पढ़ें।                                                    |
| `disableParsingRawHTML`         | `boolean`                     | `false`  | raw HTML की JSX में पार्सिंग को अक्षम करें।                                                                                                            |
| `enforceAtxHeadings`            | `boolean`                     | `true`   | `#` और हेडिंग टेक्स्ट के बीच स्पेस आवश्यक है (CommonMark अनुपालन)। `false` सेट करने पर `#heading` को भी हेडिंग माना जाता है।                              |
| `evalUnserializableExpressions` | `boolean`                     | `false`  | ⚠️ अनसीरियलाइज़ेबल props को eval करें (खतरनाक)। विवरण के लिए [evalUnserializableExpressions](#optionsevalunserializableexpressions) देखें।             |
| `forceBlock`                    | `boolean`                     | `false`  | सभी सामग्री को ब्लॉक-स्तर के रूप में माना जाए।                                                                                                         |
| `forceInline`                   | `boolean`                     | `false`  | सभी सामग्री को इनलाइन के रूप में माना जाए।                                                                                                             |
| `ignoreHTMLBlocks`              | `boolean`                     | `false`  | HTML ब्लॉक्स की पार्सिंग को अक्षम करें, उन्हें प्लेन टेक्स्ट के रूप में माना जाए।                                                                         |
| `forceWrapper`                  | `boolean`                     | `false`  | एकल चाइल्ड के साथ भी रैपर को बाध्य करें (markdown को छोड़कर हर आउटपुट)। विवरण के लिए [forceWrapper](#optionsforcewrapper) देखें।                        |
| `overrides`                     | `object`                      | -        | HTML टैग रेंडरिंग को ओवरराइड करें। विवरण के लिए [overrides](#optionsoverrides) देखें।                                                                  |
| `preserveFrontmatter`           | `boolean`                     | `false`  | रेंडर किए गए आउटपुट में फ्रंटमैटर शामिल करें (HTML/JSX के लिए `<pre>` के रूप में, markdown में शामिल)। व्यवहार कंपाइलर प्रकार के अनुसार भिन्न होता है। |
| `renderRule`                    | `function`                    | -        | AST नियमों के लिए कस्टम रेंडरिंग। विवरण के लिए [renderRule](#optionsrenderrule) देखें।                                                                 |
| `sanitizer`                     | `function`                    | built-in | कस्टम URL सैनिटाइज़र फ़ंक्शन। विवरण के लिए [sanitizer](#optionssanitizer) देखें।                                                                       |
| `slugify`                       | `function`                    | built-in | हेडिंग IDs के लिए कस्टम slug जनरेशन। विवरण के लिए [slugify](#optionsslugify) देखें।                                                                    |
| `optimizeForStreaming`          | `boolean`                     | `false`  | स्ट्रीमिंग के लिए अपूर्ण markdown सिंटैक्स की रेंडरिंग को दबाएं। विवरण के लिए [स्ट्रीमिंग Markdown](#स्ट्रीमिंग-markdown) देखें।                          |
| `tagfilter`                     | `boolean`                     | `true`   | खतरनाक HTML टैग (`script`, `iframe`, `style`, आदि) को एस्केप करें, ताकि कच्चा HTML स्क्रिप्ट न चला सके या पेज पर कब्ज़ा न कर सके।                      |
| `useReferenceLinks`             | `boolean`                     | `false`  | लिंक और इमेज को रेफ़रेंस लिंक के रूप में लिखें, हर एक की अंत में अपनी अलग क्रमांकित परिभाषा के साथ (केवल markdown आउटपुट)।                                                       |
| `useSetextHeaders`              | `boolean`                     | `false`  | स्तर 1 और 2 की हेडिंग को `#` के बजाय `=` या `-` से रेखांकित करके लिखें (केवल markdown आउटपुट)।                                                         |
| `wrapper`                       | `string \| component \| null` | `'div'`  | एकाधिक children के लिए रैपर एलिमेंट (markdown को छोड़कर हर आउटपुट; `forceInline` सेट होने पर `'span'`)। विवरण के लिए [wrapper](#optionswrapper) देखें। |
| `wrapperProps`                  | `object`                      | -        | रैपर एलिमेंट के लिए props (markdown को छोड़कर हर आउटपुट)। विवरण के लिए [wrapperProps](#optionswrapperprops) देखें।                                      |

<h4 id="optionscreateelement">options.createElement</h4>

कभी-कभी, आप JSX के रेंडर होने से पहले रेंडरिंग प्रक्रिया में हुक करने के लिए `React.createElement` डिफ़ॉल्ट व्यवहार को ओवरराइड करना चाह सकते हैं। यह रनटाइम स्थितियों के आधार पर अतिरिक्त children जोड़ने या कुछ props को संशोधित करने के लिए उपयोगी हो सकता है। फ़ंक्शन `React.createElement` फ़ंक्शन को मिरर करता है, इसलिए params [`type, [props], [...children]`](https://reactjs.org/docs/react-api.html#createelement) हैं:

```javascript
import Markdown from 'markdown-to-jsx'
import React from 'react'
import { createRoot } from 'react-dom/client'

const md = `
# नमस्कार दुनिया
`

createRoot(document.body).render(
  <Markdown
    children={md}
    options={{
      createElement(type, props, children) {
        return (
          <div className="parent">
            {React.createElement(type, props, children)}
          </div>
        )
      },
    }}
  />
)
```

<h4 id="optionsforcewrapper">options.forceWrapper</h4>

डिफ़ॉल्ट रूप से, कंपाइलर रेंडर की गई सामग्री को रैप नहीं करता है यदि केवल एक चाइल्ड है। आप `forceWrapper` को `true` पर सेट करके इसे बदल सकते हैं। यदि चाइल्ड इनलाइन है, तो यह आवश्यक रूप से `span` में रैप नहीं होगा।

```tsx
// एकल, इनलाइन चाइल्ड के साथ `forceWrapper` का उपयोग करना…
<Markdown options={{ wrapper: 'aside', forceWrapper: true }}>
  Mumble, mumble…
</Markdown>

// रेंडर करता है

<aside>Mumble, mumble…</aside>
```

<h4 id="optionsoverrides">options.overrides</h4>

HTML टैग रेंडरिंग को ओवरराइड करें या कस्टम React कंपोनेंट्स रेंडर करें। तीन उपयोग के मामले:

**1. टैग हटाएं:** टैग को पूरी तरह से हटाने के लिए `null` रिटर्न करें (`tagfilter` escaping से परे):

```tsx
<Markdown options={{ overrides: { iframe: () => null } }}>
  <iframe src="..."></iframe>
</Markdown>
```

**2. HTML टैग ओवरराइड करें:** कंपोनेंट, props, या दोनों बदलें:

```tsx
const MyParagraph = ({ children, ...props }) => <div {...props}>{children}</div>

<Markdown options={{ overrides: { h1: { component: MyParagraph, props: { className: 'foo' } } } }}>
  # Hello
</Markdown>

/** सरलीकृत */ { overrides: { h1: MyParagraph } }
```

**3. React कंपोनेंट्स रेंडर करें:** markdown में कस्टम कंपोनेंट्स का उपयोग करें:

```tsx
import DatePicker from './date-picker'

const md = `<DatePicker timezone="UTC+5" startTime={1514579720511} />`

<Markdown options={{ overrides: { DatePicker } }}>{md}</Markdown>
```

**महत्वपूर्ण नोट्स:**

- **टैग किस key से मैच होता है:** बड़े अक्षर से शुरू होने वाला टैग कंपोनेंट होता है और अपनी key से अक्षरों का केस अनदेखा करके मैच होता है, इसलिए `<Card>`, `<CARD>` और `<CaRd>` सभी `Card`, `card` या `CARD` key ढूँढ लेते हैं। छोटे अक्षर से शुरू होने वाला टैग HTML होता है, इसलिए `<card>` को `Card` key कभी नहीं मिलती।
- **छोटे अक्षर वाले टैग का ओवरराइड अपने एट्रिब्यूट जैसे लिखे गए हैं वैसे ही टेक्स्ट के रूप में पाता है**, `{…}` सहित: `{ a: MyLink }` के साथ `<a data={{"a":1}}>` MyLink को `data="{{"a":1}}"` देता है, जिसे वह अपनी इच्छा से पार्स कर सकता है। उस पर लगे इवेंट हैंडलर पार्स किए गए नोड पर [renderRule](#optionsrenderrule) और `parser()` के लिए रखे जाते हैं, और MyLink या पेज तक कभी नहीं पहुँचते।
- **JSX props को बुद्धिमानी से पार्स किया जाता है** (v9.1+), उस बड़े अक्षर वाले टैग पर जो `overrides` की किसी key से मैच होता है:
  - Arrays और objects: `data={[1, 2, 3]}` → `[1, 2, 3]` के रूप में पार्स किया गया
  - Booleans: `enabled={true}` → `true` के रूप में पार्स किया गया
  - Event handlers: `onClick={() => ...}` और अन्य गैर-फ़ंक्शन `on*` props (ब्रेस एक्सप्रेशन, स्ट्रिंग, और सादे बूलियन, `attr:on*`, `bool:on*`, और `prop:on*` सहित) → [renderRule](#optionsrenderrule) और `parser()` के लिए पार्स किए गए नोड पर बने रहते हैं, और हर कंपाइलर में रेंडरिंग से पहले हटा दिए जाते हैं जब तक opt-in [evalUnserializableExpressions](#optionsevalunserializableexpressions) उन्हें असली फ़ंक्शन में eval न करे
  - अन्य अनसीरियलाइज़ेबल एक्सप्रेशन: गैर-`on*` फ़ंक्शन (`renderRow={() => ...}`) और वेरिएबल (`value={someVar}`) → अभी भी स्ट्रिंग के रूप में पहुँचते हैं
- **जिस टैग की कोई मैचिंग key नहीं है वह HTML है**, उसका केस कुछ भी हो: हर एट्रिब्यूट मान जैसा लिखा गया है वैसा ही रहता है, `{…}` सहित, और इवेंट हैंडलर हटा दिए जाते हैं। `Table` key के बिना `<Table data={[1, 2, 3]} />` से `data="{[1, 2, 3]}"` मिलता है। पार्स किए गए props पाने के लिए, कंपोनेंट में या [renderRule](#optionsrenderrule) में, टैग को `overrides` में सूचीबद्ध करें।
- कुछ props संरक्षित हैं: `a` (`href`, `title`), `img` (`src`, `alt`, `title`), `input[type="checkbox"]` (`checked`, `readonly`), `ol` (`start`), `td`/`th` (`style`)
- एलिमेंट मैपिंग: इनलाइन टेक्स्ट के लिए `span`, इनलाइन कोड के लिए `code`, कोड ब्लॉक्स के लिए `pre > code`

<h4 id="optionsevalunserializableexpressions">options.evalUnserializableExpressions</h4>

**⚠️ सुरक्षा चेतावनी: उपयोगकर्ता इनपुट के लिए अत्यधिक हतोत्साहित**

जब सक्षम किया जाता है, तो JSX props में expressions को eval करने का प्रयास करता है जिन्हें JSON के रूप में सीरियलाइज़ नहीं किया जा सकता है (फ़ंक्शन, वेरिएबल, जटिल expressions), ऐसे बड़े अक्षर वाले टैग पर जो `overrides` की किसी key से मैच होता है। यह `eval()` का उपयोग करता है जो मनमाने कोड को निष्पादित कर सकता है। कोई भी अन्य टैग HTML है और उसे कभी eval नहीं किया जाता।

**डिफ़ॉल्ट रूप से (अनुशंसित)**, अनसीरियलाइज़ेबल expressions को सुरक्षा के लिए स्ट्रिंग्स के रूप में रखा जाता है:

```tsx
import { parser } from 'markdown-to-jsx'

const ast = parser('<Button onClick={() => alert("hi")} />', {
  overrides: { Button: 'button' },
})
// ast[0].attrs.onClick === "() => alert(\"hi\")" (स्ट्रिंग, सुरक्षित)

// Arrays और objects स्वचालित रूप से पार्स किए जाते हैं (कोई eval की आवश्यकता नहीं):
const ast2 = parser('<Table data={[1, 2, 3]} />', {
  overrides: { Table: 'table' },
})
// ast2[0].attrs.data === [1, 2, 3] (JSON.parse के माध्यम से पार्स किया गया)
```

**केवल इस विकल्प को सक्षम करें जब:**

- Markdown स्रोत पूरी तरह से विश्वसनीय है (उदाहरण के लिए, आपका अपना दस्तावेज़ीकरण)
- आप सभी JSX कंपोनेंट्स और उनके props को नियंत्रित करते हैं
- सामग्री उपयोगकर्ता-जनित या उपयोगकर्ता-संपादन योग्य नहीं है

**इस विकल्प को सक्षम न करें जब:**

- उपयोगकर्ता-सबमिट किए गए markdown को प्रोसेस कर रहे हों
- अविश्वसनीय सामग्री रेंडर कर रहे हों
- उपयोगकर्ता सामग्री वाले सार्वजनिक-सामना करने वाले एप्लिकेशन बना रहे हों

**खतरे का उदाहरण:**

```tsx
// दुर्भावनापूर्ण कोड के साथ उपयोगकर्ता-सबमिट किया गया markdown
const userMarkdown = '<Component onClick={() => fetch("/admin/delete-all")} />'

// ❌ खतरनाक - फ़ंक्शन निष्पादन योग्य होगा
parser(userMarkdown, {
  evalUnserializableExpressions: true,
  overrides: { Component },
})

// ✅ सुरक्षित - फ़ंक्शन स्ट्रिंग के रूप में रखा गया
parser(userMarkdown, { overrides: { Component } }) // डिफ़ॉल्ट व्यवहार
```

**सुरक्षित विकल्प: केस-बाई-केस हैंडलिंग के लिए renderRule का उपयोग करें:**

```tsx
// मनमाने expressions को eval करने के बजाय, उन्हें renderRule में चुनिंदा रूप से संभालें।
// टैग की `overrides` में एक key होनी चाहिए: जिस टैग की कोई key नहीं है वह HTML है और अपने हैंडलर खो देता है।
const handlers = {
  handleClick: () => console.log('clicked'),
  handleSubmit: () => console.log('submitted'),
}

compiler(markdown, {
  overrides: { TrustedComponent },
  renderRule(next, node) {
    if (
      node.type === RuleType.htmlBlock &&
      typeof node.attrs?.onClick === 'string'
    ) {
      // विकल्प 1: नामित हैंडलर लुकअप (सबसे सुरक्षित)
      const handler = handlers[node.attrs.onClick]
      if (handler) {
        return <button onClick={handler}>{/* ... */}</button>
      }

      // विकल्प 2: allowlist के साथ चयनात्मक eval (अभी भी जोखिम भरा)
      if (
        node.tag === 'TrustedComponent' &&
        node.attrs.onClick.startsWith('() =>')
      ) {
        try {
          const fn = eval(`(${node.attrs.onClick})`)
          return <button onClick={fn}>{/* ... */}</button>
        } catch (e) {
          // त्रुटि संभालें
        }
      }
    }
    return next()
  },
})
```

यह दृष्टिकोण आपको पूर्ण नियंत्रण देता है कि कौन से expressions का मूल्यांकन किया जाता है और किन शर्तों के तहत।

<h4 id="optionsignorehtmlblocks">options.ignoreHTMLBlocks</h4>

सक्षम होने पर, पार्सर HTML ब्लॉक्स को पार्स करने का प्रयास नहीं करेगा। HTML सिंटैक्स को प्लेन टेक्स्ट के रूप में माना जाएगा और जैसा है वैसा ही रेंडर किया जाएगा।

```tsx
<Markdown options={{ ignoreHTMLBlocks: true }}>
  {'<div class="custom">यह टेक्स्ट के रूप में रेंडर किया जाएगा</div>'}
</Markdown>
```

<h4 id="optionsrenderrule">options.renderRule</h4>

अपना खुद का रेंडरिंग फ़ंक्शन प्रदान करें जो चुनिंदा रूप से ओवरराइड कर सकता है कि _नियम_ कैसे रेंडर किए जाते हैं (नोट करें, यह _`options.overrides`_ से अलग है जो HTML टैग स्तर पर संचालित होता है और अधिक सामान्य है)। `renderRule` फ़ंक्शन हमेशा किसी भी अन्य रेंडरिंग कोड से पहले निष्पादित होता है, जो आपको नोड्स के रेंडर होने के तरीके पर पूर्ण नियंत्रण देता है। React, React Native, Solid और Vue में यह वे नोड्स भी देखता है जिन्हें ये रेंडरर सामान्य रूप से छोड़ देते हैं (`refCollection`, `footnote`, और `frontmatter`); markdown कंपाइलर इसे `refCollection` और `frontmatter` देता है, और HTML कंपाइलर इन तीनों में से कोई नहीं।

आप इस कार्यक्षमता का उपयोग स्थापित AST नोड के साथ लगभग कुछ भी करने के लिए कर सकते हैं; यहां `@matejmazur/react-katex` लाइब्रेरी का उपयोग करके LaTeX सिंटैक्स को प्रोसेस करने के लिए चुनिंदा रूप से "codeBlock" नियम को ओवरराइड करने का एक उदाहरण है:

````tsx
import Markdown, { RuleType } from 'markdown-to-jsx'
import TeX from '@matejmazur/react-katex'

const exampleContent =
  'Some important formula:\n\n```latex\nmathbb{N} = { a in mathbb{Z} : a > 0 }\n```\n'

function App() {
  return (
    <Markdown
      children={exampleContent}
      options={{
        renderRule(next, node, renderChildren, state) {
          if (node.type === RuleType.codeBlock && node.lang === 'latex') {
            return (
              <TeX as="div" key={state.key}>{String.raw`${node.text}`}</TeX>
            )
          }

          return next()
        },
      }}
    />
  )
}
````

**पार्स की गई HTML सामग्री तक पहुंचना:** HTML ब्लॉक्स (`<script>`, `<style>`, `<pre>` जैसे) के लिए, `renderRule` `children` में पूरी तरह से पार्स की गई AST तक पहुंच सकता है:

```tsx
<Markdown
  options={{
    renderRule(next, node, renderChildren) {
      if (node.type === RuleType.htmlBlock && node.tag === 'script') {
        // कस्टम रेंडरिंग के लिए पार्स किए गए children तक पहुंचें
        const parsedContent = node.children || []
        return <CustomScript content={parsedContent} />
      }
      return next()
    },
  }}
>
  <script>Hello **world**</script>
</Markdown>
```

<h4 id="optionssanitizer">options.sanitizer</h4>

एक अंतर्निहित URL सैनिटाइज़र हर लिंक और इमेज पते की जाँच करता है, ताकि कोई `javascript:` लिंक या इमेज स्रोत पेज तक न पहुँचे। जाँच में पास होने वाले पते दोनों स्थितियों में एक ही तरह से प्रतिशत-एन्कोड किए जाते हैं। सैनिटाइज़र को पता, उससे जुड़ा HTML टैग, और एट्रिब्यूट नाम मिलता है (लिंक के लिए `'a', 'href'`, इमेज के लिए `'img', 'src'`), और वह रखने के लिए पता या हटाने के लिए `null` रिटर्न करता है। टैग और एट्रिब्यूट मिलने पर, अंतर्निहित फ़ंक्शन इमेज स्रोत को छोड़कर हर जगह से SVG data URL (`data:image/svg+xml`) भी हटा देता है, क्योंकि ब्राउज़र उसे पेज के रूप में खोलने पर SVG की स्क्रिप्ट चलाता है। केवल पते के साथ कॉल करने पर यह उसे रखता है। अंतर्निहित फ़ंक्शन `sanitizer` नामक लाइब्रेरी export के रूप में उपलब्ध है।

अपने नियम लागू करने के लिए, `options.sanitizer` के रूप में एक फ़ंक्शन पास करें:

<!-- biome-ignore format: keep example fences intact -->
```tsx
// इस स्थिति में सैनिटाइज़र प्राप्त करेगा:
// ('javascript:alert("foo")', 'a', 'href')

<Markdown options={{ sanitizer: (value, tag, attribute) => value }}>
  {`[foo](javascript:alert("foo"))`}
</Markdown>

// या

compiler('[foo](javascript:alert("foo"))', {
  sanitizer: value => value,
})
```

<h4 id="raw-html-sanitization">कच्चा HTML सैनिटाइज़ेशन</h4>

आपके markdown में कच्चा HTML हर रेंडरर (React, React Native, HTML, Markdown, Solid, और Vue) में स्वचालित रूप से सैनिटाइज़ किया जाता है, ताकि अविश्वसनीय इनपुट आपके आउटपुट में कोई स्क्रिप्ट न घुसा सके। यह हमेशा सक्रिय रहता है और `options.sanitizer` से स्वतंत्र है, जो केवल URL schemes को नियंत्रित करता है।

रेंडरिंग से पहले हटाया गया:

- इनलाइन इवेंट हैंडलर: `onclick`, `onerror`, `onload`, और कोई भी अन्य `on*` एट्रिब्यूट।
- `href`, `src`, `action`, `formaction`, `poster`, `cite`, `background`, `data`, `longdesc`, और `xlink:href` (या `xlinkHref`) में `javascript:`, `vbscript:`, या गैर-छवि `data:` scheme वाले URL एट्रिब्यूट। HTML एंटिटीज़ के पीछे छिपे schemes, जैसे `java&#9;script:` या अर्धविराम-रहित `&#106avascript:`, को भी डिकोड करके पकड़ा जाता है।
- इन एट्रिब्यूट में SVG data URLs (`data:image/svg+xml`), इमेज स्रोत को छोड़कर (जब तक `overrides` उस टैग को किसी कंपोनेंट या किसी अन्य टैग पर मैप न करे): `img` का `src` और `srcset`, `source` का `src` और `srcset`, `video` का `poster`, `input` का `src`, और `image` का `src`, `srcset`, `href` और `xlink:href`। `<meta>` रिफ़्रेश URL को लिंक माना जाता है।
- किसी `<meta>` रीफ़्रेश का `content` एट्रिब्यूट, जब उसके URL में इनमें से कोई scheme हो, जैसे `content="0;url=javascript:alert(1)"`।
- किसी भी टैग पर `srcdoc` एट्रिब्यूट।
- ऐसा `style` एट्रिब्यूट जो इनमें से कोई scheme लोड करता है (`background:url(javascript:…)`, `image-set(…)`) या कोई पुराना स्क्रिप्ट हुक इस्तेमाल करता है (`expression()`, `-moz-binding`, `behavior`), तब भी जब CSS टिप्पणियाँ या escapes उसे छिपाते हैं।
- वे एट्रिब्यूट जिनका अर्थ केवल किसी फ़्रेमवर्क के लिए होता है: `innerHTML`, `outerHTML`, `dangerouslySetInnerHTML`, `ref`, और `children` (आपके अपने कंपोनेंट्स पर रखा जाता है), साथ ही Solid के `attr:`, `prop:`, या `bool:` उपसर्ग के पीछे ऊपर बताई गई कोई भी चीज़।

रखा गया: अपने मूल स्वरूप के साथ सुरक्षित एट्रिब्यूट, `data:image` URLs, और आपके स्वयं के कंपोनेंट्स को एक्सप्रेशन के रूप में पास किए गए गैर-हैंडलर props (`<Table data={[1, 2, 3]} />`, जहाँ `Table` एक `overrides` कुंजी है)। गैर-फ़ंक्शन `on*` इवेंट हैंडलर एट्रिब्यूट (ब्रेस एक्सप्रेशन जैसे `<MyButton onClick={fn} />` और सादे बूलियन props जैसे `<MyButton onClick />` सहित) `renderRule` और `parser()` के लिए पार्स किए गए नोड पर बने रहते हैं, और हर कंपाइलर (React, React Native, Solid, Vue, HTML और markdown) में रेंडरिंग से पहले हटा दिए जाते हैं ताकि अपने props को DOM एलिमेंट पर फैलाने वाला कंपोनेंट उन्हें निष्पादित न कर सके; `evalUnserializableExpressions: true` चुनने पर बने असली फ़ंक्शन हैंडलर अभी भी कंपोनेंट तक पहुँचते हैं।

खतरनाक टैग नाम (`script`, `iframe`, `style`, और इसी तरह के) [`tagfilter`](#all-options) विकल्प द्वारा अलग से एस्केप किए जाते हैं, जो डिफ़ॉल्ट रूप से सक्रिय है।

<h4 id="optionsslugify">options.slugify</h4>

हर हेडिंग को उसकी सादा टेक्स्ट सामग्री से बनी एक HTML id मिलती है (फ़ॉर्मेटिंग मार्कर, लिंक गंतव्य और छवि alt टेक्स्ट छोड़ दिए जाते हैं; फ़ुटनोट मार्कर अपना प्रदर्शन टेक्स्ट योगदान करते हैं)। अंतर्निहित फ़ंक्शन टेक्स्ट को छोटे अक्षरों में बदलता है, a से z तक के अक्षर (उच्चारण-चिह्न वाले लैटिन अक्षरों को सरल करते हुए, ताकि `é` बन जाए `e` और `ß` बन जाए `ss`), अंक और हाइफ़न रखता है, स्पेस को हाइफ़न में बदलता है, और बाकी सब हटा देता है, इसलिए `# Hello World` को `id="hello-world"` मिलती है। जब एक से अधिक हेडिंग एक ही id बनाती हैं, तो संख्यात्मक प्रत्यय स्वचालित रूप से जोड़ा जाता है (`foo`, `foo-1`, `foo-2`) ताकि उस parse के भीतर प्रत्येक id अद्वितीय रहे। जिस हेडिंग की id खाली बनती, जैसे `# !!!`, उसे कोई `id` एट्रिब्यूट नहीं मिलता।

अपने तरीके से ids बनाने के लिए, `options.slugify` के रूप में एक फ़ंक्शन पास करें। उसे हेडिंग का सादा टेक्स्ट और अंतर्निहित फ़ंक्शन मिलता है, और अद्वितीयता प्रत्यय उसकी हर वापसी पर लागू होता है। यह तब मददगार होता है जब आपकी हेडिंग में लैटिन वर्णमाला के बाहर के वर्ण हों, जैसे चीनी या जापानी, जिन्हें अंतर्निहित फ़ंक्शन हटा देता है। उदाहरण के लिए:

<!-- biome-ignore format: keep example fences intact -->
```tsx
<Markdown options={{ slugify: str => str }}># 中文</Markdown>
compiler('# 中文', { slugify: str => str })
```

मूल फ़ंक्शन `slugify` नामक लाइब्रेरी export के रूप में उपलब्ध है।

<h4 id="optionswrapper">options.wrapper</h4>

जब एकाधिक children को रेंडर किया जाना है, तो कंपाइलर डिफ़ॉल्ट रूप से आउटपुट को `div` में रैप करेगा, या `forceInline` सेट होने पर `span` में। `forceInline` सेट होने पर HTML कंपाइलर एकल चाइल्ड को भी उसी `span` में रैप करता है। आप `wrapper` विकल्प को या तो एक स्ट्रिंग (React एलिमेंट) या एक कंपोनेंट पर सेट करके इस डिफ़ॉल्ट को ओवरराइड कर सकते हैं।

```tsx
const str = '# Heck Yes\n\nThis is great!'

<Markdown options={{ wrapper: 'article' }}>{str}</Markdown>

compiler(str, { wrapper: 'article' })
```

<h5 id="other-useful-recipes">अन्य उपयोगी रेसिपीज़</h5>

बिना रैपर के children की एक array वापस पाने के लिए, `wrapper` को `null` पर सेट करें। यह विशेष रूप से उपयोगी है जब सीधे `compiler(…)` का उपयोग कर रहे हों।

```tsx
compiler('One\n\nTwo\n\nThree', { wrapper: null })
// रिटर्न करता है [<p>One</p>, <p>Two</p>, <p>Three</p>]
```

बिना किसी HTML रैपर के `<Markdown>` के समान DOM स्तर पर children रेंडर करने के लिए, `wrapper` को `React.Fragment` पर सेट करें। यह अभी भी रेंडरिंग के उद्देश्यों के लिए आपके children को एक React नोड में रैप करेगा, लेकिन रैपर एलिमेंट DOM में दिखाई नहीं देगा।

<h4 id="optionswrapperprops">options.wrapperProps</h4>

जब `wrapper` का उपयोग किया जाता है तो रैपर एलिमेंट पर लागू करने के लिए props।

```tsx
<Markdown
  options={{
    wrapper: 'article',
    wrapperProps: { className: 'post', 'data-testid': 'markdown-content' },
  }}
>
  # Hello World
</Markdown>
```

<h3 id="syntax-highlighting">सिंटैक्स हाइलाइटिंग</h3>

भाषा एनोटेशन के साथ [fenced code blocks](https://www.markdownguide.org/extended-syntax/#syntax-highlighting) का उपयोग करते समय, वह भाषा `<code>` एलिमेंट में `class="language-${language}"` के रूप में जोड़ी जाएगी। React, Solid और Vue इसके साथ लीगेसी `lang-${language}` भी जोड़ते हैं। React Native एलिमेंट को कोई भाषा नहीं देता; वहाँ हाइलाइटिंग के लिए [React Native](#react-native) देखें। वेब पर, आप `options.overrides` का उपयोग करके कोई सिंटैक्स हाइलाइटर जोड़ सकते हैं, जैसे `highlight.js` वाला यह उदाहरण:

```html
<!-- अपने पेज <head> में निम्नलिखित टैग जोड़ें ताकि hljs और स्टाइल्स स्वचालित रूप से लोड हों: -->
<link
  rel="stylesheet"
  href="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.11.1/styles/obsidian.min.css"
/>

<script
  crossorigin
  src="https://unpkg.com/@highlightjs/cdn-assets@11.9.0/highlight.min.js"
></script>
```

````tsx
import { Markdown } from 'markdown-to-jsx'
import React from 'react'

const mdContainingFencedCodeBlock =
  '```js\nconsole.log("नमस्कार दुनिया!");\n```\n'

function App() {
  return (
    <Markdown
      children={mdContainingFencedCodeBlock}
      options={{
        overrides: {
          code: SyntaxHighlightedCode,
        },
      }}
    />
  )
}

function SyntaxHighlightedCode(props) {
  const ref = React.useRef<HTMLElement | null>(null)

  React.useEffect(() => {
    if (ref.current && props.className?.includes('lang-') && window.hljs) {
      window.hljs.highlightElement(ref.current)

      // hljs एलिमेंट को फिर से प्रोसेस नहीं करेगा जब तक यह एट्रिब्यूट हटाया नहीं जाता
      ref.current.removeAttribute('data-highlighted')
    }
  }, [props.className, props.children])

  return <code {...props} ref={ref} />
}
````

<h3 id="handling-shortcodes">शॉर्टकोड्स को हैंडल करना</h3>

`:smile:` जैसे मनमाने शॉर्टकोड्स के साथ Slack-शैली मैसेजिंग के लिए, आप प्लेन टेक्स्ट रेंडरिंग में हुक करने के लिए `options.renderRule` का उपयोग कर सकते हैं और चीजों को अपनी पसंद के अनुसार समायोजित कर सकते हैं, उदाहरण के लिए:

```tsx
import Markdown, { RuleType } from 'markdown-to-jsx'

const shortcodeMap = {
  smile: '🙂',
}

const detector = /(:[^:]+:)/

const replaceEmoji = (text: string): React.ReactNode => {
  return text.split(detector).map((part, index) => {
    if (part.startsWith(':') && part.endsWith(':')) {
      const shortcode = part.slice(1, -1)

      return <span key={index}>{shortcodeMap[shortcode] || part}</span>
    }

    return part
  })
}

function Example() {
  return (
    <Markdown
      options={{
        renderRule(next, node) {
          if (node.type === RuleType.text && detector.test(node.text)) {
            return replaceEmoji(node.text)
          }

          return next()
        },
      }}
    >
      {`On a beautiful summer day, all I want to do is :smile:.`}
    </Markdown>
  )
}
```

जब आप `options.renderRule` का उपयोग करते हैं, तो छवियों और GIFs सहित कोई भी React-रेंडर करने योग्य JSX रिटर्न किया जा सकता है। सुनिश्चित करें कि आप अपने समाधान को बेंचमार्क करते हैं क्योंकि `text` नियम सिस्टम में सबसे गर्म पथों में से एक है!

<h3 id="स्ट्रीमिंग-markdown">स्ट्रीमिंग Markdown</h3>

जब markdown सामग्री क्रमिक रूप से आती है (जैसे, AI/LLM API, WebSocket, या सर्वर-सेंट इवेंट्स से), तो आप देख सकते हैं कि कच्चे markdown सिंटैक्स सही रेंडरिंग से पहले संक्षेप में दिखाई देते हैं। ऐसा इसलिए होता है क्योंकि `**बोल्ड टेक्स्ट` या `<CustomComponent>आंशिक सामग्री` जैसे अपूर्ण सिंटैक्स बंद करने वाले डेलिमीटर आने से पहले टेक्स्ट के रूप में रेंडर हो जाते हैं।

`optimizeForStreaming` विकल्प अधूरे सिंटैक्स को उसका बंद करने वाला डेलिमीटर आने तक छिपाता है, ताकि पाठकों को टेक्स्ट दिखे, बिखरे मार्कर नहीं। यह हर रेंडरर पर काम करता है:

```tsx
import Markdown from 'markdown-to-jsx/react'

function StreamingMarkdown({ content }) {
  return (
    <Markdown options={{ optimizeForStreaming: true }}>
      {content}
    </Markdown>
  )
}
```

**LLM / AI चैटबॉट एकीकरण:**

एक सामान्य पैटर्न LLM API (OpenAI, Anthropic, आदि) से स्ट्रीम किए गए प्रतिक्रियाओं को रेंडर करना है जहां tokens एक-एक करके आते हैं। `optimizeForStreaming` के बिना, उपयोगकर्ता प्रत्येक token के बीच raw markdown सिंटैक्स की विचलित करने वाली झलक देखते हैं। इसे सक्षम करने पर, अपूर्ण संरचनाओं को बंद करने वाले डेलिमीटर आने तक दबाया जाता है, जिससे एक सुचारू पठन अनुभव मिलता है:

```tsx
import Markdown from 'markdown-to-jsx/react'
import { useState, useEffect } from 'react'

function ChatMessage({ stream }) {
  const [content, setContent] = useState('')
  const [done, setDone] = useState(false)

  useEffect(() => {
    // LLM स्ट्रीम से tokens संचित करें
    stream.on('token', token => setContent(prev => prev + token))
    // पूर्ण संदेश को लिखे अनुसार रेंडर करें
    stream.on('end', () => setDone(true))
  }, [stream])

  return <Markdown options={{ optimizeForStreaming: !done }}>{content}</Markdown>
}
```

अंतिम रेंडर के लिए इस विकल्प को बंद करें। जब यह चालू रहता है, तो पार्सर अधूरे सिंटैक्स और पूर्ण टेक्स्ट में अंतर नहीं कर सकता, इसलिए ऐसा `*` या `_` जिसका कभी बंद करने वाला जोड़ा नहीं आता (जैसे `*args` या `_id`) छिपा रहता है। पूर्ण संदेश को `optimizeForStreaming: false` के साथ रेंडर करने पर वह ठीक वैसा ही दिखता है जैसा लिखा गया है।

**यह क्या छिपाता है:**

इनके मार्कर छिपे रहते हैं, जबकि इनका टेक्स्ट आते ही दिखता है:

- अबंद बोल्ड/इटैलिक (`**टेक्स्ट` या `*टेक्स्ट` बिना बंद): `टेक्स्ट` दिखता है
- अबंद स्ट्राइकथ्रू (`~~टेक्स्ट` बिना बंद `~~`): `टेक्स्ट` दिखता है
- अबंद लिंक (`[टेक्स्ट](url` बिना बंद `)`): `टेक्स्ट` दिखता है
- अबंद HTML टैग (`<div>सामग्री` बिना `</div>`): `सामग्री` दिखती है

ये पूर्ण होने तक पूरी तरह छिपे रहते हैं:

- अपूर्ण टैग सिंटैक्स (`<div attr="value` बिना बंद `>`)
- अबंद HTML कमेंट्स (`<!-- कमेंट` बिना `-->`)
- अबंद इनलाइन कोड (`` `कोड `` बिना बंद बैकटिक)
- अपूर्ण टेबल (पहली डेटा पंक्ति से पहले केवल हेडर या डिवाइडर पंक्ति); एक बार टेबल रेंडर हो जाने पर, आगे और पंक्तियाँ आने पर भी वह स्थिर रहती है, इसलिए यह कभी raw पाइप्स नहीं दिखाती या पंक्तियों के बीच झिलमिलाती नहीं है

जब दिखाने के लिए कुछ नहीं बचता, तो React और React Native `null` रिटर्न करते हैं।

**सामान्य रूप से रेंडर (स्ट्रीमिंग के दौरान सामग्री दिखाई देती है):**

- फ़ेंस्ड कोड ब्लॉक्स - सामग्री आने पर दिखाई देती है, बंद करने वाले फ़ेंस की प्रतीक्षा करते हुए

<h3 id="usage-with-preact">Preact के साथ उपयोग</h3>

सब कुछ बिल्कुल ठीक काम करेगा! बस [`react` को `preact/compat` पर alias करें](https://preactjs.com/guide/v10/switching-to-preact#setting-up-compat) जैसा कि आप शायद पहले से ही कर रहे हैं।

<h3 id="ast-anatomy">AST संरचना</h3>

Abstract Syntax Tree (AST) पार्स किए गए markdown का एक संरचित प्रतिनिधित्व है। AST में प्रत्येक नोड में एक `type` property होती है जो इसकी प्रकार की पहचान करती है, और type-विशिष्ट properties।

**महत्वपूर्ण:** जब दस्तावेज़ संदर्भ या फ़ुटनोट परिभाषित करता है, तो AST में पहला नोड एक `RuleType.refCollection` नोड होता है जिसमें वे सभी शामिल होते हैं (फ़ुटनोट्स `^` प्रीफ़िक्स वाली कुंजियों के साथ संग्रहीत होते हैं)। यह नोड रेंडरिंग के दौरान छोड़ दिया जाता है लेकिन संदर्भ डेटा तक पहुंचने के लिए उपयोगी है। फ़ुटनोट्स को स्वचालित रूप से refCollection से निकाला जाता है और `compiler()` और `astToJSX()` दोनों द्वारा एक `<footer>` एलिमेंट में रेंडर किया जाता है।

<h4 id="node-types">नोड प्रकार</h4>

AST निम्नलिखित नोड प्रकारों से बना है (नोड प्रकारों की जांच करने के लिए `RuleType` का उपयोग करें):

**ब्लॉक-स्तरीय नोड्स:**

- `RuleType.heading` - हेडिंग्स (`# Heading`)
  ```tsx
  { type: RuleType.heading, level: 1, id: "heading", children: [...] }
  ```
- `RuleType.paragraph` - पैराग्राफ़
  ```tsx
  { type: RuleType.paragraph, children: [...] }
  ```
- `RuleType.codeBlock` - Fenced कोड ब्लॉक्स (```)
  ```tsx
  { type: RuleType.codeBlock, lang: "javascript", text: "code content", attrs?: { "data-line": "1" } }
  ```
- `RuleType.blockQuote` - ब्लॉककोट्स (`>`)
  ```tsx
  { type: RuleType.blockQuote, children: [...], alert?: "NOTE" }
  ```
- `RuleType.orderedList` / `RuleType.unorderedList` - सूचियां
  ```tsx
  { type: RuleType.orderedList, items: [[...]], start?: 1 }
  { type: RuleType.unorderedList, items: [[...]] }
  ```
- `RuleType.table` - टेबल्स
  ```tsx
  { type: RuleType.table, header: [...], cells: [[...]], align: [...] }
  ```
- `RuleType.htmlBlock` - HTML ब्लॉक्स और JSX कंपोनेंट्स

  ```tsx
  { type: RuleType.htmlBlock, tag: "div", attrs?: Record<string, any>, children?: ASTNode[], text?: string /* अप्रचलित */ }
  ```

  **नोट:** PascalCase JSX कंपोनेंट्स और हाइफ़नेटेड कस्टम एलिमेंट्स, opening/closing टैग के बीच खाली लाइन आने पर अपने children को nest करते हैं, बजाय बाद की सामग्री को sibling के रूप में लीक करने के। ज्ञात HTML ब्लॉक टैग (`div`, `figure`, और CommonMark ब्लॉक सेट के बाकी टैग) भी ऐसा ही करते हैं। अज्ञात लोअरकेस टैग CommonMark Type 7 का पालन करते हैं और पहली खाली लाइन पर रुक जाते हैं।

  **HTML Block Parsing (v9.2+):** HTML ब्लॉक्स को हमेशा `children` property में पूरी तरह से पार्स किया जाता है। `renderRule` कॉलबैक सभी HTML ब्लॉक्स के लिए `children` में पूरी तरह से पार्स की गई AST तक पहुंच सकते हैं।

**इनलाइन नोड्स:**

- `RuleType.text` - प्लेन टेक्स्ट
  ```tsx
  { type: RuleType.text, text: "नमस्कार दुनिया" }
  ```
- `RuleType.textFormatted` - बोल्ड, इटैलिक, स्ट्राइकथ्रू (`~~`), और हाइलाइट (`==`), जिनमें `tag` का मान `strong`, `em`, `del`, या `mark` होता है
  ```tsx
  { type: RuleType.textFormatted, tag: "strong", children: [...] }
  ```
- `RuleType.codeInline` - इनलाइन कोड (`` ` ``)
  ```tsx
  { type: RuleType.codeInline, text: "code" }
  ```
- `RuleType.link` - लिंक्स
  ```tsx
  { type: RuleType.link, target: "https://example.com", title?: "लिंक शीर्षक", children: [...] }
  ```
- `RuleType.image` - छवियां
  ```tsx
  { type: RuleType.image, target: "image.png", alt?: "description", title?: "छवि शीर्षक" }
  ```

**अन्य नोड्स:**

- `RuleType.breakLine` - हार्ड लाइन ब्रेक्स (`  `)
- `RuleType.breakThematic` - क्षैतिज नियम (`---`)
- `RuleType.gfmTask` - GFM टास्क लिस्ट आइटम्स (`- [ ]`)
  ```tsx
  { type: RuleType.gfmTask, completed: false }
  ```
- `RuleType.ref` - संदर्भ परिभाषा नोड (रेंडर नहीं किया गया, refCollection में संग्रहीत)
- `RuleType.refCollection` - संदर्भ परिभाषाएं संग्रह (AST root पर दिखाई देता है, `^` प्रीफ़िक्स के साथ footnotes शामिल हैं)
  ```tsx
  { type: RuleType.refCollection, refs: { "label": { target: "url", title: "शीर्षक" } } }
  ```
- `RuleType.footnote` - फ़ुटनोट परिभाषा नोड (रेंडर नहीं किया गया, refCollection में संग्रहीत)
- `RuleType.footnoteReference` - फ़ुटनोट संदर्भ (`[^identifier]`)
  ```tsx
  { type: RuleType.footnoteReference, target: "#1", text: "1" }
  ```
- `RuleType.frontmatter` - YAML frontmatter ब्लॉक्स
  ```tsx
  { type: RuleType.frontmatter, text: "---\ntitle: My Title\n---" }
  ```
- `RuleType.htmlComment` - HTML कमेंट नोड्स
  ```tsx
  { type: RuleType.htmlComment, text: " टिप्पणी टेक्स्ट " } // इनलाइन: मार्करों के बीच का टेक्स्ट
  { type: RuleType.htmlComment, text: "<!-- टिप्पणी टेक्स्ट -->" } // अपनी पंक्ति पर: पूरी टिप्पणी, जैसी लिखी गई वैसी ही उत्सर्जित
  ```
- `RuleType.htmlSelfClosing` - स्व-बंद होने वाले HTML टैग
  ```tsx
  { type: RuleType.htmlSelfClosing, tag: "img", attrs?: { src: "image.png" } }
  ```

**JSX Prop Parsing (v9.1+):**

पार्सर बुद्धिमानी से JSX prop values को पार्स करता है, उस बड़े अक्षर वाले टैग पर जो `overrides` की किसी key से मैच होता है; हर दूसरा टैग हर मान को जैसा लिखा गया है वैसा ही रखता है:

- Arrays/objects को `JSON.parse()` के माध्यम से पार्स किया जाता है: `rows={[["a", "b"]]}` → `attrs.rows = [["a", "b"]]`
- गैर-फ़ंक्शन `on*` इवेंट हैंडलर props (ब्रेस एक्सप्रेशन, स्ट्रिंग, और सादे बूलियन, `attr:on*`, `bool:on*`, और `prop:on*` सहित) `renderRule` और `parser()` के लिए पार्स किए गए AST पर बने रहते हैं (`onClick={() => ...}` → `attrs.onClick = "() => ..."`) और हर कंपाइलर में रेंडरिंग से पहले हटा दिए जाते हैं जब तक `evalUnserializableExpressions: true` उन्हें असली फ़ंक्शन में eval न करे; गैर-`on*` फ़ंक्शन (`renderRow={() => ...}`) और वेरिएबल (`value={someVar}`) अभी भी स्ट्रिंग के रूप में पहुँचते हैं
- Booleans को पार्स किया जाता है: `enabled={true}` → `attrs.enabled = true`

<h4 id="example-ast-structure">उदाहरण AST संरचना</h4>

````tsx
import { parser, RuleType } from 'markdown-to-jsx'

const ast = parser(`# Hello World

This is a **paragraph** with [a link](https://example.com).

[linkref]: https://example.com

```javascript
console.log('code')
```

`)

// AST संरचना:
[
  // संदर्भ संग्रह (पहला नोड, यदि संदर्भ मौजूद हैं)
  {
    type: RuleType.refCollection,
    refs: {
      linkref: { target: 'https://example.com', title: undefined },
    },
  },
  {
    type: RuleType.heading,
    level: 1,
    id: 'hello-world',
    children: [{ type: RuleType.text, text: 'Hello World' }],
  },
  {
    type: RuleType.paragraph,
    children: [
      { type: RuleType.text, text: 'This is a ' },
      {
        type: RuleType.textFormatted,
        tag: 'strong',
        children: [{ type: RuleType.text, text: 'paragraph' }],
      },
      { type: RuleType.text, text: ' with ' },
      {
        type: RuleType.link,
        target: 'https://example.com',
        children: [{ type: RuleType.text, text: 'a link' }],
      },
      { type: RuleType.text, text: '.' },
    ],
  },
  {
    type: RuleType.codeBlock,
    lang: 'javascript',
    text: "console.log('code')",
  },
]

````

<h4 id="type-checking">टाइप जांच</h4>

AST नोड्स की पहचान करने के लिए `RuleType` enum का उपयोग करें:

```tsx
import { type MarkdownToJSX, RuleType } from 'markdown-to-jsx'

if (node.type === RuleType.heading) {
  const heading = node as MarkdownToJSX.HeadingNode
  console.log(`Heading level ${heading.level}: ${heading.id}`)
}
```

**कब `compiler` बनाम `parser` बनाम `<Markdown>` का उपयोग करें:**

- `<Markdown>` का उपयोग करें जब आपको एक सरल React कंपोनेंट की आवश्यकता हो जो markdown को JSX में रेंडर करे।
- `compiler` का उपयोग करें जब आपको markdown से React JSX आउटपुट की आवश्यकता हो (कंपोनेंट आंतरिक रूप से इसका उपयोग करता है)।
- `parser` + `astToJSX` का उपयोग करें जब आपको JSX में रेंडर करने से पहले कस्टम प्रोसेसिंग के लिए AST की आवश्यकता हो, या बस AST स्वयं की।

<h3 id="gotchas">समस्याएं</h3>

**JSX prop parsing (v9.1+):** JSX props में Arrays और objects, `overrides` में सूचीबद्ध बड़े अक्षर वाले टैग पर (यहाँ `{ Table }`), स्वचालित रूप से पार्स किए जाते हैं:

<!-- biome-ignore format: keep example fences intact -->
```tsx
// Markdown में:
<Table
  columns={['Name', 'Age']}
  data={[
    ['Alice', 30],
    ['Bob', 25],
  ]}
/>

// आपके कंपोनेंट में (v9.1+):
const Table = ({ columns, data, ...props }) => {
  // columns पहले से ही एक array है: ["Name", "Age"]
  // data पहले से ही एक array है: [["Alice", 30], ["Bob", 25]]
  // कोई JSON.parse की आवश्यकता नहीं!
}

// पिछड़ी संगतता के लिए, types की जांच करें:
const Table = ({ columns, data, ...props }) => {
  const parsedColumns =
    typeof columns === 'string' ? JSON.parse(columns) : columns
  const parsedData = typeof data === 'string' ? JSON.parse(data) : data
}
```

**Event handler props रेंडरिंग से पहले हटा दिए जाते हैं।** गैर-फ़ंक्शन `on*` इवेंट हैंडलर props (ब्रेस एक्सप्रेशन, स्ट्रिंग, और सादे बूलियन, `attr:on*`, `bool:on*`, और `prop:on*` सहित) [renderRule](#optionsrenderrule) और `parser()` के लिए पार्स किए गए नोड पर बने रहते हैं और हर कंपाइलर में रेंडरिंग से पहले हटा दिए जाते हैं जब तक opt-in [evalUnserializableExpressions](#optionsevalunserializableexpressions) उन्हें असली फ़ंक्शन में eval न करे। गैर-`on*` अनसीरियलाइज़ेबल एक्सप्रेशन (गैर-हैंडलर फ़ंक्शन जैसे `renderRow={() => ...}` और वेरिएबल जैसे `value={someVar}` सहित) अभी भी स्ट्रिंग के रूप में पहुँचते हैं।

**HTML indentation:** आप अपने markdown में HTML को स्वतंत्र रूप से इंडेंट कर सकते हैं। HTML ब्लॉक में अग्रणी व्हाइटस्पेस पहली लाइन के इंडेंटेशन के आधार पर ट्रिम किया जाता है, इसलिए उसके अंदर की इंडेंट की गई लाइनें कोड ब्लॉक के रूप में नहीं पढ़ी जातीं।

**HTML में कोड:** किसी HTML टैग के अंदर fenced code block रखने के लिए, खुलने वाले टैग के बाद और बंद होने वाले टैग से पहले एक-एक खाली लाइन छोड़ें। इनके बिना, HTML आउटपुट फ़ेंस को कच्चे टेक्स्ट के रूप में रखता है, जैसा CommonMark अपेक्षित करता है:

````md
<div>

```js
var code = here();
```

</div>
````

**बहुत गहरी नेस्टिंग:** एक निश्चित गहराई से आगे नेस्ट किए गए बोल्ड, इटैलिक या उद्धरण सादा टेक्स्ट बने रहते हैं, और हर रेंडरर एक निश्चित गहराई के बाद AST रेंडर करना रोक देता है, इसलिए कॉल स्टैक को भरने के लिए लिखा गया इनपुट आपके ऐप को क्रैश करने के बजाय रेंडर होता है।

<h2 id="changelog">परिवर्तन लॉग</h2>

[Github Releases](https://github.com/quantizor/markdown-to-jsx/releases) देखें।

<h2 id="donate">दान करें</h2>

यह लाइब्रेरी पसंद है? यह पूरी तरह से स्वैच्छिक आधार पर विकसित की गई है; यदि आप कर सकते हैं तो [Sponsor लिंक](https://github.com/sponsors/quantizor) के माध्यम से कुछ रुपये दान करें!
