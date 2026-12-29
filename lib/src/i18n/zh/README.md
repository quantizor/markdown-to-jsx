[![npm version](https://badge.fury.io/js/markdown-to-jsx.svg)](https://badge.fury.io/js/markdown-to-jsx) [![downloads](https://badgen.net/npm/dy/markdown-to-jsx)](https://npm-stat.com/charts.html?package=markdown-to-jsx)

`markdown-to-jsx` 是一个为 JavaScript 和 TypeScript 项目设计的符合 GFM+CommonMark 规范的 Markdown 解析器 (Parser) 和编译器 (Compiler) 工具链。它的速度极快，能够处理大型文档，足以满足实时交互的需求。

本库的一些特别功能：

- Markdown 中的原始 HTML 会变成真实的元素，而无需使用 `dangerouslySetInnerHTML`。

- 您可以覆盖 (Override) 编译器 (Compiler) 或 `<Markdown>` 组件渲染的任何 HTML 标签，以添加属性 (Props) 或换成您自己的组件。

- 支持所有 GFM 语法，包括表格、任务列表、删除线、自动链接和标签过滤，另外还支持用 `==highlight==` 生成 `<mark>`。

- 支持 [highlight.js](https://highlightjs.org/) 的围栏代码块 (Fenced code blocks)；有关设置 highlight.js 的说明，请参阅[语法高亮 (Syntax highlighting)](#语法高亮-syntax-highlighting)。

<h2>目录</h2>

<!-- TOC -->

- [升级 Upgrading](#%E5%8D%87%E7%BA%A7-upgrading)
  - [从 v8.x 升级到 v9.x](#%E4%BB%8E-v8x-%E5%8D%87%E7%BA%A7%E5%88%B0-v9x)
  - [从 v7.x 升级到 v8.x](#%E4%BB%8E-v7x-%E5%8D%87%E7%BA%A7%E5%88%B0-v8x)
- [安装 Installation](#%E5%AE%89%E8%A3%85-installation)
- [用法 Usage](#%E7%94%A8%E6%B3%95-usage)
  - [入口点 Entry Points](#%E5%85%A5%E5%8F%A3%E7%82%B9-entry-points)
    - [主入口 Main](#%E4%B8%BB%E5%85%A5%E5%8F%A3-main)
    - [React](#react)
      - [React Server Components RSC](#react-server-components-rsc)
    - [React Native](#react-native)
    - [SolidJS](#solidjs)
    - [Vue.js](#vuejs)
    - [HTML](#html)
    - [Markdown](#markdown)
  - [库选项 Library Options](#%E5%BA%93%E9%80%89%E9%A1%B9-library-options)
    - [所有选项](#%E6%89%80%E6%9C%89%E9%80%89%E9%A1%B9)
    - [options.createElement](#optionscreateelement)
    - [options.forceWrapper](#optionsforcewrapper)
    - [options.overrides](#optionsoverrides)
    - [options.evalUnserializableExpressions](#optionsevalunserializableexpressions)
    - [options.ignoreHTMLBlocks](#optionsignorehtmlblocks)
    - [options.renderRule](#optionsrenderrule)
    - [options.sanitizer](#optionssanitizer)
    - [原始 HTML 清理 Raw HTML sanitization](#%E5%8E%9F%E5%A7%8B-html-%E6%B8%85%E7%90%86-raw-html-sanitization)
    - [options.slugify](#optionsslugify)
    - [options.wrapper](#optionswrapper)
      - [其他有用示例](#%E5%85%B6%E4%BB%96%E6%9C%89%E7%94%A8%E7%A4%BA%E4%BE%8B)
    - [options.wrapperProps](#optionswrapperprops)
  - [语法高亮 Syntax highlighting](#%E8%AF%AD%E6%B3%95%E9%AB%98%E4%BA%AE-syntax-highlighting)
  - [处理短代码 Handling shortcodes](#%E5%A4%84%E7%90%86%E7%9F%AD%E4%BB%A3%E7%A0%81-handling-shortcodes)
  - [流式 Markdown](#%E6%B5%81%E5%BC%8F-markdown)
  - [在 Preact 中使用](#%E5%9C%A8-preact-%E4%B8%AD%E4%BD%BF%E7%94%A8)
  - [AST 结构解析 AST Anatomy](#ast-%E7%BB%93%E6%9E%84%E8%A7%A3%E6%9E%90-ast-anatomy)
    - [节点类型 Node Types](#%E8%8A%82%E7%82%B9%E7%B1%BB%E5%9E%8B-node-types)
    - [AST 结构示例](#ast-%E7%BB%93%E6%9E%84%E7%A4%BA%E4%BE%8B)
    - [类型检查](#%E7%B1%BB%E5%9E%8B%E6%A3%80%E6%9F%A5)
  - [注意事项 Gotchas](#%E6%B3%A8%E6%84%8F%E4%BA%8B%E9%A1%B9-gotchas)
- [更新日志 Changelog](#%E6%9B%B4%E6%96%B0%E6%97%A5%E5%BF%97-changelog)
- [捐赠 Donate](#%E6%8D%90%E8%B5%A0-donate)

<!-- /TOC -->

## 升级 (Upgrading)

### 从 v8.x 升级到 v9.x

**破坏性变更 (Breaking Changes)：**

- **`ast` 选项已移除**：`compiler()` 上的 `ast: true` 选项已被移除。请改用新的 `parser()` 函数直接访问抽象语法树 (AST)。

```typescript
/** v8 */ compiler('# 你好世界', { ast: true })
/** v9 */ parser('# 你好世界')
```

- **`namedCodesToUnicode` 选项已移除**：`namedCodesToUnicode` 选项已被移除。现在默认通过完整的实体列表支持所有命名的 HTML 实体，因此不再需要自定义实体映射。

```typescript
/** v8 */ compiler('&le; symbol', { namedCodesToUnicode: { le: '\u2264' } })
/** v9 */ compiler('&le; symbol')
```

- **`tagfilter` 默认启用**：危险的 HTML 标签 (`script`, `iframe`, `style`, `title`, `textarea`, `xmp`, `noembed`, `noframes`, `plaintext`, `base`, `body`, `html`, `link`, `meta`) 在 React、HTML、Solid、Vue 和 React Native 输出中默认都会被转义。最后五个超出了 GFM 的列表，因为它们无论出现在文档何处都会改变整个页面：`base` 会把所有相对链接和图像指向另一个站点，零散的 `body` 或 `html` 标签可能改变宿主页面的样式或将其隐藏，`meta` 刷新会让页面跳转，`link` 样式表会加载他人的 CSS。与 GFM 一致，仅中和每个标签开头的 `<`；标签的任何内容和结束标签仍以惰性文本形式可见，且过滤父标签内的允许嵌套标签仍会正常渲染。

```typescript
/** v8 */ 标签被渲染为 JSX 元素
/** v9 */ 标签默认被转义（完整源码保留为惰性文本）
compiler('<script>alert("xss")</script>')
// React: <span>&lt;script&gt;alert("xss")&lt;/script&gt;</span>
// HTML:  &lt;script>alert("xss")&lt;/script>

/** 恢复旧行为 */
compiler('<script>alert("xss")</script>', { tagfilter: false })
```

**新功能：**

- **新的 `parser` 函数**：提供对解析后的 AST 的直接访问，无需渲染。这是获取 AST 节点的推荐方式。

- **新的入口点**：现在提供 React 特定、HTML 特定和 Markdown 特定的入口点，以实现更好的 Tree-shaking 和关注点分离。

```typescript
// React 特定用法
import Markdown, { compiler, parser } from 'markdown-to-jsx/react'

// HTML 字符串输出
import { compiler, astToHTML, parser } from 'markdown-to-jsx/html'

// Markdown 字符串输出 (往返编译)
import { compiler, astToMarkdown, parser } from 'markdown-to-jsx/markdown'
```

**迁移指南 (Migration Guide)：**

1. **将 `compiler(..., { ast: true })` 替换为 `parser()`**：

```typescript
/** v8 */ compiler(markdown, { ast: true })
/** v9 */ parser(markdown)
```

2. **将 React 导入迁移到 `/react` 入口点**（可选但推荐）：

```typescript
/** 旧版 */ import from 'markdown-to-jsx'
/** 推荐 */ import from 'markdown-to-jsx/react'
```

3. **移除 `namedCodesToUnicode` 选项**：现在自动支持所有命名的 HTML 实体，因此您可以移除任何自定义实体映射。

```typescript
/** v8 */ compiler('&le; symbol', { namedCodesToUnicode: { le: '\u2264' } })
/** v9 */ compiler('&le; symbol')
```

**注意：** 主入口点 (`markdown-to-jsx`) 仍可继续使用以保持向后兼容性，但其中的 React 代码已被弃用，并将在未来的主要版本中移除。请考虑迁移到 `markdown-to-jsx/react` 以供 React 特定使用。

<details>
<summary>### 旧版迁移指南</summary>

### 从 v7.x 升级到 v8.x

**破坏性变更 (Breaking Changes)：**

- 类型 `ParserResult` 重命名为 `ASTNode` - 如果您在代码中使用 `MarkdownToJSX.ParserResult`，请更新为 `MarkdownToJSX.ASTNode`

```typescript
/** v7 */ MarkdownToJSX.ParserResult[]
/** v8+ */ MarkdownToJSX.ASTNode[]
```

- 多个 `RuleType` 枚举合并为 `RuleType.textFormatted` - 如果您之前在检查 `RuleType.textBolded`, `RuleType.textEmphasized`, `RuleType.textMarked` 或 `RuleType.textStrikethroughed`，请更新为检查 `RuleType.textFormatted` 并读取节点的 `tag` (`strong`、`em`、`mark` 或 `del`)：

```typescript
/** v7 */ RuleType.textBolded
/** v8+ */ RuleType.textFormatted && node.tag === 'strong'
```

</details>

## 安装 (Installation)

使用您喜欢的包管理器安装 `markdown-to-jsx`。

```shell
npm i markdown-to-jsx
```

## 用法 (Usage)

`markdown-to-jsx` 默认导出一个 React 组件，方便 JSX 组合：

ES6 风格用法\*：

```tsx
import Markdown from 'markdown-to-jsx'
import React from 'react'
import { createRoot } from 'react-dom/client'

createRoot(document.body).render(<Markdown># 你好世界!</Markdown>)

/*
    渲染结果：

    <h1>你好世界!</h1>
 */
```

\* **注意：JSX 原生并不保留多行文本中的换行符。通常情况下，不鼓励直接在 JSX 中编写 Markdown，更好的做法是将内容保存在单独的 .md 文件中并导入它们，例如使用 webpack 的 [raw-loader](https://github.com/webpack-contrib/raw-loader)。**

### 入口点 (Entry Points)

`markdown-to-jsx` 为不同的用例提供了多个入口点：

#### 主入口 (Main)

旧版默认入口点导出所有内容，包括 React 编译器和组件：

```tsx
import Markdown, { compiler, parser } from 'markdown-to-jsx'
```

_此入口点中的 React 代码已被弃用，并将在未来的主要版本中移除，请迁移到 `markdown-to-jsx/react`。_

#### React

对于 React 特定用法，从 `/react` 入口点导入：

```tsx
import Markdown, { compiler, parser, astToJSX } from 'markdown-to-jsx/react'

const jsxElement = compiler('# 你好世界')

function App() {
  return <Markdown children="# 你好世界" />
}

/** 或者使用 parser + astToJSX */
const ast = parser('# 你好世界')
const jsxElement2 = astToJSX(ast)
```

##### React Server Components (RSC)

`Markdown` 组件会自动检测它是在 React Server Component (RSC) 还是客户端环境中运行并进行相应调整。无需 'use client' 指令。

**Server Component (RSC) 用法：**

```tsx
// Server Component - 自动工作
import Markdown from 'markdown-to-jsx/react'

export default async function Page() {
  const content = await fetchMarkdownContent()
  return <Markdown>{content}</Markdown>
}
```

**Client Component 用法：**

```tsx
// Client Component - 同样自动工作
'use client'
import Markdown from 'markdown-to-jsx/react'

export function ClientMarkdown({ content }: { content: string }) {
  return <Markdown>{content}</Markdown>
}
```

**注意：**

- `MarkdownProvider` 和 `MarkdownContext` 仅限客户端，在 RSC 环境中将变为无操作 (no-ops)。
- RSC 渲染通过避免客户端水合作用 (Hydration) 提供更好的性能。
- 组件在两种环境中保持相同的输出。
- 现有代码无需迁移。

#### React Native

对于 React Native 用法，从 `/native` 入口点导入：

```tsx
import Markdown, { compiler, parser, astToNative } from 'markdown-to-jsx/native'
import { View, Text, StyleSheet, Linking } from 'react-native'

const nativeElement = compiler('# 你好世界', {
  styles: {
    heading1: { fontSize: 32, fontWeight: 'bold' },
    paragraph: { marginVertical: 8 },
    link: { color: 'blue', textDecorationLine: 'underline' },
  },
  onLinkPress: url => {
    Linking.openURL(url)
  },
})

const markdown = `# 你好世界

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

**React Native 特定选项：**

- `onLinkPress?: (url: string, title?: string) => void` - 自定义链接点击处理器（默认为 `Linking.openURL`）
- `onLinkLongPress?: (url: string, title?: string) => void` - 链接长按处理器
- `styles?: NativeStyles` - 按元素类型分键的样式覆盖。每个键根据其目标组件收窄为对应的样式类型（内联内容和标题为 `TextStyle`，容器为 `ViewStyle`，图片为 `ImageStyle`）。
- `wrapperProps?: ViewProps | TextProps` - 包装组件的属性（块级元素默认为 `View`，内联元素默认为 `Text`）

**默认样式：**

React Native 的输出自带一份简洁、精简的基础样式表，使 Markdown 开箱即用地呈现出清晰的层次结构：标题字号级联、等宽字体代码、块级间距、引用竖线，以及带表头和对齐列的表格。所有内容都可自定义。`styles` 中的每个键都会与对应元素的默认样式逐属性合并，因此只设置一个属性（例如 `heading1.color`）时，其余默认值会保留。`styles.text` 是应用于所有渲染文本之下的基础样式，因此您可以一次性为整个文档设置字体、颜色和大小：

```tsx
<Markdown options={{ styles: { text: { color: '#333', fontSize: 17 } } }}>{content}</Markdown>
```

通过键覆盖任意元素。每个键都是可选的，且会与默认值合并，因此您只需修改想要更改的属性：

```tsx
<Markdown
  options={{
    styles: {
      heading1: { color: '#b91c1c' }, // 只修改一个属性，其余保留默认值
      blockquote: { borderLeftColor: '#b91c1c' },
      codeInline: { backgroundColor: '#f4f4f5' },
    },
  }}
>
  {content}
</Markdown>
```

可用的键如下，每个键都对应其目标组件所接受的样式类型（`TextStyle`、`ViewStyle` 或 `ImageStyle`）：

- 文本：`text`（应用于所有渲染文本的基础样式）、`paragraph`、`heading1` 到 `heading6`、`link`、`footnote`、`codeInline`、`strong`、`em`、`del`、`mark`、`listItemBullet`、`listItemNumber`
- 块级元素：`blockquote`、`codeBlock`、`thematicBreak`、`image`
- 列表：`listOrdered`、`listUnordered`、`listItem`
- 表格：`table`、`tableHeader`、`tableHeaderCell`、`tableHeaderText`（加粗的表头文本）、`tableRow`、`tableCell`、`tableCellDivider` 和 `tableRowDivider`（网格线）
- GFM 任务：`gfmTask`（绘制的复选框）、`gfmTaskChecked`（选中状态的强调填充）、`checkmark`（对勾字形）

原始 HTML 容器标签（`div`、`section`、`article`、`ul`、`ol`、`li`、`th`、`td` 等）也可以用自己的标签名设置样式。

要完全替换某个元素的渲染方式而非仅重新设置样式，请使用 `overrides`。下面是一个结合两者的完整主题配置示例，并附带一个将围栏代码替换为语法高亮器的 `renderRule`：

```tsx
const Callout = ({ children }) => (
  <View style={{ borderLeftColor: '#3fb950', borderLeftWidth: 4, paddingLeft: 12 }}>{children}</View>
)

<Markdown
  options={{
    styles: {
      text: { color: '#c9d1d9' }, // 所有文本的基础颜色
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

围栏代码块渲染为 `<pre><code>`，且这两个元素都不会接收到围栏的语言信息，因此需要感知语言的代码渲染（语法高亮、为 ```` ```latex ```` 渲染 KaTeX 代码块）应放在 `renderRule` 中处理，此处可以获取 `node.lang` 和 `node.text`。

**覆盖（Overrides）：**

Native 端的覆盖与 Web 端一致——`overrides` 的键对应 HTML 标签名，对解析后的 Markdown 和原始 HTML 都生效。例如，覆盖 `code` 可同时替换行内反引号和围栏代码块的内层元素，覆盖 `pre` 可包裹围栏代码，覆盖 `input` 可为 GFM 任务渲染真实的复选框，覆盖 `ul`/`ol`/`li` 可替换列表容器与每行。项目符号和编号仍由库在 `li` 内控制。

当渲染器提供的样式（`styles.codeInline`、`styles.gfmTask` 等）与 `overrides[tag].props.style` 同时存在时，会合并为 React Native 样式数组——冲突时覆盖级样式胜出。

**GFM 任务复选框：**

任务复选框（`- [x]`、`- [ ]`）通过一个默认映射为 `View` 的 `<input type="checkbox">` 标签渲染，呈现为一个绘制的复选框：一个带描边的方框，任务完成时会填充强调色并显示对勾。该复选框取代了列表项符号的位置，任务项的列表符号会被隐藏。使用 `styles.gfmTask` 重新设置方框的样式，或覆盖 `input` 完全替换复选框的视觉表现（例如使用真实的 `<Image>` 复选框、添加动画状态等）。你的覆盖组件会接收 `checked`、`type: 'checkbox'`、`readOnly`、合并后的 `style`，以及一个渲染 `[x]` 或 `[ ]` 作为后备标记的 `<Text>` 子元素；打算完全自定义视觉表现的使用者应忽略该子元素，转而基于 `props.checked` 自行渲染指示器。

任务项外层的列表项包装器默认会应用 `flexDirection: 'row'` 和 `alignItems: 'flex-start'`，让复选框与标签的第一行对齐；复选框自身的顶部外边距会将其在该行内居中，因此即便标签换行为多行也能保持位置正确。传入自定义的 `styles.listItem` 即可覆盖这些值——`mergeStyle` 会保留行布局默认值在底层，因此你设置的任何属性在冲突时都会胜出（例如传入 `alignItems: 'center'`，即可让复选框相对于整个标签垂直居中）。

**HTML 标签映射：**
HTML 标签会自动映射到 React Native 组件：

- `<img>` → `Image` 组件
- 块级元素 (`<div>`, `<section>`, `<article>`, `<blockquote>`, `<hr>`, `<input>`, `<ul>`, `<ol>`, `<li>`, `<table>` 等) → `View` 组件
- 内联元素 (`<span>`, `<strong>`, `<em>`, `<a>`, 标题, `<code>` 等) → `Text` 组件
- 类型 1 块 (`<pre>`, `<script>`, `<style>`, `<textarea>`) → `View` 组件

**混合文本与块级内容：** React Native 无法在文本中嵌套图像或视图，因此当内联容器（段落、标题、强调或链接）包含图像或块级内容时，它会渲染为 `View` 而非 `Text`。其中的文本会归入一个 `Text`，以便仍在同一行中排布；图像作为独立元素渲染；链接内的图像则通过 `Pressable` 保持可点按。只包含文本的容器渲染为 `Text`。

**注意：** 为了更好的可访问性和可发现性，链接默认带有下划线。您可以通过 `styles.link` 选项覆盖此行为。

**注意：** 脚注引用标记（`[^1]`，需有定义）渲染为上标，与 Web 渲染器输出的 `<sup>` 一致。React Native 无法通过样式让内联文本升高或缩小（会忽略内联文本上的 `verticalAlign` 和变换），因此数字标记使用 Unicode 上标字形（`¹²³`），字体会自行以相对周围文本升高、缩小的方式绘制这些字形。非数字标识符（`[^note]`）则渲染为纯文本。可通过 `styles.footnote` 选项设置该标记的样式。

#### SolidJS

对于 SolidJS 用法，从 `/solid` 入口点导入：

```tsx
import Markdown, {
  compiler,
  parser,
  astToJSX,
  MarkdownProvider,
} from 'markdown-to-jsx/solid'
import { createSignal } from 'solid-js'

// 静态内容
const solidElement = compiler('# 你好世界')

function App() {
  return <Markdown children="# 你好世界" />
}

// 响应式内容 (内容更改时自动更新)
function ReactiveApp() {
  const [content, setContent] = createSignal('# 你好世界')
  return <Markdown>{content}</Markdown>
}

// 或者使用 parser + astToJSX
const ast = parser('# 你好世界')
const solidElement2 = astToJSX(ast)

// 使用 Context 提供默认选项
function AppWithContext() {
  return (
    <MarkdownProvider options={{ sanitizer: customSanitizer }}>
      <Markdown># Content</Markdown>
    </MarkdownProvider>
  )
}
```

**SolidJS 特定功能：**

- **响应式内容**：`Markdown` 组件接受信号 (Signals)/访问器 (Accessors)，以便在 Markdown 内容更改时自动更新。
- **记忆化 (Memoization)**：组件只在其内容或选项变化时重新解析。
- **Context API**：使用 `MarkdownProvider` 提供默认选项，避免属性钻取 (Prop drilling)。

#### Vue.js

对于 Vue.js 3 用法，从 `/vue` 入口点导入：

```tsx
import Markdown, { compiler, parser, astToJSX } from 'markdown-to-jsx/vue'
import { h } from 'vue'

// 使用编译器
const vnode = compiler('# 你好世界')

// 使用组件
<Markdown children="# 你好世界" />

// 或者使用 parser + astToJSX
const ast = parser('# 你好世界')
const vnode2 = astToJSX(ast)
```

**Vue.js 特定功能：**

- **Vue 3 支持**：使用 Vue 3 的 `h()` 渲染函数 API。
- **JSX 支持**：通过 `@vue/babel-plugin-jsx` 或 `@vitejs/plugin-vue-jsx` 支持 Vue 3 JSX。
- **HTML 属性**：使用标准 HTML 属性（使用 `class` 而非 `className`）。
- **组件覆盖**：支持 Options API 和 Composition API 组件。

#### HTML

对于 HTML 字符串输出 (服务端渲染)，从 `/html` 入口点导入：

```tsx
import { compiler, astToHTML, parser } from 'markdown-to-jsx/html'

const htmlString = compiler('# 你好世界')

/** 或者使用 parser + astToHTML */
const ast = parser('# 你好世界')
const htmlString2 = astToHTML(ast)
```

#### Markdown

对于 Markdown 到 Markdown 的编译 (归一化和格式化)，从 `/markdown` 入口点导入：

```typescript
import { compiler, astToMarkdown, parser } from 'markdown-to-jsx/markdown'

const normalizedMarkdown = compiler('你好世界\n========\n\n* 一\n* 二')
// '# 你好世界\n\n- 一\n- 二'

/** 或者使用 AST */
const ast = parser('你好世界\n========')
const normalizedMarkdown2 = astToMarkdown(ast)
```

两个选项决定 Markdown 的写出方式：

- `useReferenceLinks` (默认 `false`) 将链接和图像写成引用式链接。每个链接或图像在文档末尾都有各自带编号的定义。
- `useSetextHeaders` (默认 `false`) 将 1 级和 2 级标题写成以 `=` 或 `-` 作下划线的文本。3 到 6 级标题保留 `#`。

```typescript
compiler('# 标题\n\n参见[文档](https://example.com)。', {
  useReferenceLinks: true,
  useSetextHeaders: true,
})
// '标题\n==\n\n参见[文档][ref1]。\n\n[ref1]: https://example.com'
```

如果代码块或行内代码的内容被当作原始 HTML 或链接读取时不安全，它会以带实体的 `<pre><code>` 或 `<code>` 形式写出，因为其他渲染器可能把它周围的标记读作原始 HTML。浏览器显示的字符相同，其他代码仍保留围栏或反引号。链接和图像地址中的控制字符以百分号编码 (`%01`) 写出，因此输出再次解析时含义不变。

### 库选项 (Library Options)

#### 所有选项

| 选项                            | 类型                          | 默认值  | 说明                                                                                                           |
| :------------------------------ | :---------------------------- | :------ | :------------------------------------------------------------------------------------------------------------- |
| `breaks`                        | `boolean`                     | `false` | 将段落、标题或脚注内的单个换行渲染为 `<br>`，而不是用空格连接两行。内联 HTML 标签内的文本保留原有换行。 |
| `createElement`                 | `function`                    | -       | 自定义 createElement 行为 (仅限 React/React Native/SolidJS/Vue)。详见 [createElement](#optionscreateelement)。 |
| `disableAutoLink`               | `boolean`                     | `false` | 禁用将裸 URL 自动转换为锚点标签。                                                                              |
| `disableFrontmatter`            | `boolean`                     | `false` | 把文档第一行的 `---` 读作分隔线，而不是 YAML 前置元数据的开头。                                                  |
| `disableParsingRawHTML`         | `boolean`                     | `false` | 禁用将原始 HTML 解析为 JSX。                                                                                   |
| `enforceAtxHeadings`            | `boolean`                     | `true`  | 要求 `#` 与标题文本之间有空格 (符合 CommonMark)。设为 `false` 时，`#heading` 也会被识别为标题。                |
| `evalUnserializableExpressions` | `boolean`                     | `false` | ⚠️ 计算不可序列化的属性 (危险)。详见 [evalUnserializableExpressions](#optionsevalunserializableexpressions)。  |
| `forceBlock`                    | `boolean`                     | `false` | 强制将所有内容视为块级元素。                                                                                   |
| `forceInline`                   | `boolean`                     | `false` | 强制将所有内容视为内联元素。                                                                                   |
| `ignoreHTMLBlocks`              | `boolean`                     | `false` | 禁用 HTML 块的解析，将其视为纯文本。                                                                            |
| `forceWrapper`                  | `boolean`                     | `false` | 即使只有单个子元素也强制使用包装器 (Markdown 以外的所有输出)。详见 [forceWrapper](#optionsforcewrapper)。  |
| `overrides`                     | `object`                      | -       | 覆盖 HTML 标签渲染。详见 [overrides](#optionsoverrides)。                                                      |
| `preserveFrontmatter`           | `boolean`                     | `false` | 在渲染输出中包含 Frontmatter (对于 HTML/JSX 为 `<pre>`，Markdown 则直接包含)。行为因编译器类型而异。           |
| `renderRule`                    | `function`                    | -       | 自定义 AST 规则的渲染。详见 [renderRule](#optionsrenderrule)。                                                 |
| `sanitizer`                     | `function`                    | 内置    | 自定义 URL 清理函数。详见 [sanitizer](#optionssanitizer)。                                                     |
| `slugify`                       | `function`                    | 内置    | 自定义标题 ID 的 Slug 生成。详见 [slugify](#optionsslugify)。                                                  |
| `optimizeForStreaming`          | `boolean`                     | `false` | 抑制不完整 markdown 语法的渲染，适用于流式场景。详见 [流式 Markdown](#流式-markdown)。                         |
| `tagfilter`                     | `boolean`                     | `true`  | 转义危险的 HTML 标签 (`script`, `iframe`, `style` 等)，使原始 HTML 无法运行脚本或接管页面。                                |
| `useReferenceLinks`             | `boolean`                     | `false` | 将链接和图像写成引用式链接，每个都在文档末尾有各自带编号的定义 (仅限 Markdown 输出)。                                         |
| `useSetextHeaders`              | `boolean`                     | `false` | 将 1 级和 2 级标题写成以 `=` 或 `-` 作下划线的形式，而不是 `#` (仅限 Markdown 输出)。                       |
| `wrapper`                       | `string \| component \| null` | `'div'` | 多个子元素的包装元素 (Markdown 以外的所有输出；设置 `forceInline` 时为 `'span'`)。详见 [wrapper](#optionswrapper)。 |
| `wrapperProps`                  | `object`                      | -       | 包装元素的属性 (Markdown 以外的所有输出)。详见 [wrapperProps](#optionswrapperprops)。                      |

#### options.createElement

有时，您可能想要覆盖 `React.createElement` 的默认行为，以便在渲染 JSX 之前切入渲染过程。这对于添加额外的子元素或根据运行时条件修改某些属性很有用。该函数的参数与 `React.createElement` 一致：[`type, [props], [...children]`](https://reactjs.org/docs/react-api.html#createelement)：

```javascript
import Markdown from 'markdown-to-jsx'
import React from 'react'
import { createRoot } from 'react-dom/client'

const md = `
# 你好世界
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

#### options.forceWrapper

默认情况下，如果只有一个子元素，编译器不会包装渲染的内容。您可以通过将 `forceWrapper` 设置为 `true` 来更改此设置。如果子元素是内联的，它不一定会被包装在 `span` 中。

```tsx
// 对单个内联子元素使用 `forceWrapper`…
<Markdown options={{ wrapper: 'aside', forceWrapper: true }}>
  Mumble, mumble…
</Markdown>

// 渲染为：

<aside>Mumble, mumble…</aside>
```

#### options.overrides

覆盖 HTML 标签渲染或渲染自定义 React 组件。三种用例：

**1. 移除标签**：返回 `null` 以完全移除标签 (超出 `tagfilter` 的转义范围)：

```tsx
<Markdown options={{ overrides: { iframe: () => null } }}>
  <iframe src="..."></iframe>
</Markdown>
```

**2. 覆盖 HTML 标签**：更改组件、属性或两者：

```tsx
const MyParagraph = ({ children, ...props }) => <div {...props}>{children}</div>

<Markdown options={{ overrides: { h1: { component: MyParagraph, props: { className: 'foo' } } } }}>
  # Hello
</Markdown>

/** 简化用法 */ { overrides: { h1: MyParagraph } }
```

**3. 渲染 React 组件**：在 Markdown 中使用自定义组件：

```tsx
import DatePicker from './date-picker'

const md = `<DatePicker timezone="UTC+5" startTime={1514579720511} />`

<Markdown options={{ overrides: { DatePicker } }}>{md}</Markdown>
```

**重要说明：**

- **标签匹配哪个键：** 以大写字母开头的标签是组件，匹配其键时忽略大小写，因此 `<Card>`、`<CARD>` 和 `<CaRd>` 都能找到 `Card`、`card` 或 `CARD` 键。以小写字母开头的标签是 HTML，因此 `<card>` 永远找不到 `Card` 键。
- **小写标签的覆盖接收的属性是原样书写的文本**，包括 `{…}`：使用 `{ a: MyLink }` 时，`<a data={{"a":1}}>` 会给 MyLink 传入 `data="{{"a":1}}"`，由它自行解析。该标签上的事件处理器会保留在已解析的节点上，供 [renderRule](#optionsrenderrule) 和 `parser()` 使用，但永远不会到达 MyLink 或页面。
- **JSX 属性会被智能解析** (v9.1+)，前提是大写标签匹配 `overrides` 中的某个键：
  - 数组和对象：`data={[1, 2, 3]}` → 解析为 `[1, 2, 3]`
  - 布尔值：`enabled={true}` → 解析为 `true`
  - 事件处理器：`onClick={() => ...}` 和其他非函数的 `on*` 属性 (花括号表达式、字符串和裸布尔属性，包括 `attr:on*`、`bool:on*` 和 `prop:on*`) → 保留在已解析的节点上供 [renderRule](#optionsrenderrule) 和 `parser()` 使用，并在每个编译器中渲染前移除，除非显式启用 [evalUnserializableExpressions](#optionsevalunserializableexpressions) 将其求值为真实函数
  - 其他不可序列化的表达式：非 `on*` 函数 (`renderRow={() => ...}`) 和变量 (`value={someVar}`) → 仍作为字符串传入
- **没有匹配键的标签就是 HTML**，无论大小写如何：每个属性值都保持原样书写，包括 `{…}`，并且事件处理器会被移除。没有 `Table` 键时，`<Table data={[1, 2, 3]} />` 得到 `data="{[1, 2, 3]}"`。若要接收已解析的属性，无论是在组件中还是在 [renderRule](#optionsrenderrule) 中，都请将该标签列入 `overrides`。
- 某些属性会被保留：`a` (`href`, `title`)，`img` (`src`, `alt`, `title`)，`input[type="checkbox"]` (`checked`, `readonly`)，`ol` (`start`)，`td`/`th` (`style`)。
- 元素映射：内联文本使用 `span`，内联代码使用 `code`，代码块使用 `pre > code`。

#### options.evalUnserializableExpressions

**⚠️ 安全警告：强烈建议不要用于用户输入的内容**

启用后，尝试计算 JSX 属性中无法序列化为 JSON 的表达式 (函数、变量、复杂表达式)，前提是大写标签匹配 `overrides` 中的某个键。这使用 `eval()`，可能会执行任意代码。任何其他标签都是 HTML，永远不会被计算。

**默认情况下 (推荐)**，为了安全起见，不可序列化的表达式保持为字符串：

```tsx
import { parser } from 'markdown-to-jsx'

const ast = parser('<Button onClick={() => alert("hi")} />', {
  overrides: { Button: 'button' },
})
// ast[0].attrs.onClick === "() => alert(\"hi\")" (字符串，安全)

// 数组和对象会被自动解析 (无需 eval)：
const ast2 = parser('<Table data={[1, 2, 3]} />', {
  overrides: { Table: 'table' },
})
// ast2[0].attrs.data === [1, 2, 3] (通过 JSON.parse 解析)
```

**仅在以下情况下启用此选项：**

- Markdown 源码是完全可信的 (例如您自己的文档)。
- 您控制所有 JSX 组件及其属性。
- 内容不是用户生成的或用户可编辑的。

**危险示例：**

```tsx
// 包含恶意代码的用户提交的 Markdown
const userMarkdown = '<Component onClick={() => fetch("/admin/delete-all")} />'

// ❌ 危险 - 函数将可执行
parser(userMarkdown, {
  evalUnserializableExpressions: true,
  overrides: { Component },
})

// ✅ 安全 - 函数保持为字符串
parser(userMarkdown, { overrides: { Component } }) // 默认行为
```

**安全替代方案：使用 renderRule 进行逐例处理：**

```tsx
// 与其 eval 任意表达式，不如在 renderRule 中选择性地处理它们。
// 该标签需要在 `overrides` 中有一个键：没有键的标签就是 HTML，会失去它的处理器。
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
      // 选项 1：命名处理器查找 (最安全)
      const handler = handlers[node.attrs.onClick]
      if (handler) {
        return <button onClick={handler}>{/* ... */}</button>
      }

      // 选项 2：带白名单的选择性 eval (仍有风险)
      if (
        node.tag === 'TrustedComponent' &&
        node.attrs.onClick.startsWith('() =>')
      ) {
        try {
          const fn = eval(`(${node.attrs.onClick})`)
          return <button onClick={fn}>{/* ... */}</button>
        } catch (e) {
          // 处理错误
        }
      }
    }
    return next()
  },
})
```

这种方法让您可以完全控制在什么条件下评估哪些表达式。

#### options.ignoreHTMLBlocks

启用后，解析器将不会尝试解析 HTML 块。HTML 语法将被视为纯文本并按原样渲染。

```tsx
<Markdown options={{ ignoreHTMLBlocks: true }}>
  {'<div class="custom">这将被渲染为文本</div>'}
</Markdown>
```

#### options.renderRule

提供您自己的渲染函数，可以有选择地覆盖规则 (Rules) 的渲染方式 (注意，这与 `options.overrides` 不同，后者在 HTML 标签级别运行且更为通用)。`renderRule` 函数始终在任何其他渲染代码之前执行，让您可以完全控制节点的渲染方式。在 React、React Native、Solid 和 Vue 中，它还能看到这些渲染器通常跳过的节点 (`refCollection`、`footnote` 和 `frontmatter`)；Markdown 编译器会把 `refCollection` 和 `frontmatter` 交给它，HTML 编译器则三者都不交给它。

您可以使用此功能对已建立的 AST 节点执行任何操作；这里有一个选择性覆盖 "codeBlock" 规则以使用 `@matejmazur/react-katex` 库处理 LaTeX 语法的示例：

````tsx
import Markdown, { RuleType } from 'markdown-to-jsx'
import TeX from '@matejmazur/react-katex'

const exampleContent =
  '一些重要公式：\n\n```latex\nmathbb{N} = { a in mathbb{Z} : a > 0 }\n```\n'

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

**访问已解析的 HTML 内容**：对于 HTML 块 (如 `<script>`, `<style>`, `<pre>`)，`renderRule` 可以访问 `children` 中完整解析的 AST：

```tsx
<Markdown
  options={{
    renderRule(next, node, renderChildren) {
      if (node.type === RuleType.htmlBlock && node.tag === 'script') {
        // 访问解析后的子节点进行自定义渲染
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

#### options.sanitizer

内置的 URL 清理函数 (Sanitizer) 会检查每个链接和图像地址，因此 `javascript:` 链接或图像源永远不会到达页面。通过检查的地址在两种情况下都以相同方式进行百分号编码。清理函数接收地址、它所属的 HTML 标签和属性名称 (链接为 `'a', 'href'`，图像为 `'img', 'src'`)，并返回要保留的地址，或返回 `null` 以丢弃它。在获得标签和属性时，内置函数还会在图像源以外的所有位置丢弃 SVG data URL (`data:image/svg+xml`)，因为浏览器将其作为页面打开时会运行 SVG 中的脚本。仅传入地址调用时，它会保留该地址。内置函数作为名为 `sanitizer` 的库导出提供。

要使用您自己的规则，请将一个函数传给 `options.sanitizer`：

<!-- biome-ignore format: keep example fences intact -->
```tsx
// 在这种情况下，sanitizer 将接收：
// ('javascript:alert("foo")', 'a', 'href')

<Markdown options={{ sanitizer: (value, tag, attribute) => value }}>
  {`[foo](javascript:alert("foo"))`}
</Markdown>

// 或者

compiler('[foo](javascript:alert("foo"))', {
  sanitizer: value => value,
})
```

#### 原始 HTML 清理 (Raw HTML sanitization)

您的 markdown 中的原始 HTML 会在每个渲染器 (React、React Native、HTML、Markdown、Solid 和 Vue) 中自动清理，因此不受信任的输入无法将脚本潜入您的输出。此功能始终启用，且独立于 `options.sanitizer`，后者仅控制 URL scheme。

渲染前移除：

- 内联事件处理程序：`onclick`、`onerror`、`onload` 以及任何其他 `on*` 属性。
- 在 `href`、`src`、`action`、`formaction`、`poster`、`cite`、`background`、`data`、`longdesc` 和 `xlink:href` (或 `xlinkHref`) 中携带 `javascript:`、`vbscript:` 或非图像 `data:` scheme 的 URL 属性。隐藏在 HTML 实体后面的 scheme，例如 `java&#9;script:` 或无分号的 `&#106avascript:`，也会被解码并捕获。
- 上述属性中的 SVG data URL (`data:image/svg+xml`)，图像源除外 (除非 `overrides` 将该标签映射到组件或其他标签)：`img` 的 `src` 和 `srcset`、`source` 的 `src` 和 `srcset`、`video` 的 `poster`、`input` 的 `src`，以及 `image` 的 `src`、`srcset`、`href` 和 `xlink:href`。`<meta>` 刷新 URL 视为链接。
- URL 携带上述 scheme 的 `<meta>` 刷新的 `content` 属性，例如 `content="0;url=javascript:alert(1)"`。
- 任何标签上的 `srcdoc` 属性。
- 加载上述 scheme (`background:url(javascript:…)`、`image-set(…)`) 或使用旧式脚本钩子 (`expression()`、`-moz-binding`、`behavior`) 的 `style` 属性，即使 CSS 注释或转义隐藏了它们。
- 仅对框架有意义的属性：`innerHTML`、`outerHTML`、`dangerouslySetInnerHTML`、`ref` 和 `children` (在您自己的组件上保留)，以及位于 Solid 的 `attr:`、`prop:` 或 `bool:` 前缀之后的上述任何一项。

保留：保持原始格式的安全属性、`data:image` URL，以及作为表达式传递给您自己组件的非事件处理器属性 (`<Table data={[1, 2, 3]} />`，其中 `Table` 是一个 `overrides` 键)。非函数的 `on*` 事件处理器属性 (包括花括号表达式如 `<MyButton onClick={fn} />` 和裸布尔属性如 `<MyButton onClick />`) 会保留在已解析的节点上供 `renderRule` 和 `parser()` 使用，并在每个编译器 (React、React Native、Solid、Vue、HTML 和 markdown) 中渲染前移除，使将属性展开到 DOM 元素上的组件无法执行它们；显式启用 `evalUnserializableExpressions: true` 时产生的真实函数处理器仍会到达组件。

危险的标签名称 (`script`、`iframe`、`style` 等) 由 [`tagfilter`](#all-options) 选项单独转义，该选项默认启用。

#### options.slugify

每个标题都会获得一个由其纯文本内容生成的 HTML ID（格式标记、链接目标和图像 alt 文本不参与；脚注标记贡献其显示文本）。内置函数会把文本转为小写，保留 a 到 z 的字母 (带重音的拉丁字母会被简化，例如 `é` 变为 `e`，`ß` 变为 `ss`)、数字和连字符，把空格转为连字符，并丢弃其他所有字符，因此 `# Hello World` 得到 `id="hello-world"`。当多个标题生成相同的 ID 时，会自动追加数字后缀 (`foo`、`foo-1`、`foo-2`)，确保同一次解析内的每个 ID 都唯一。ID 为空的标题 (例如 `# !!!`) 不会带 `id` 属性。

要以您自己的方式生成 ID，请将一个函数传给 `options.slugify`。该函数接收标题的纯文本和内置函数，唯一性后缀会作用于它的返回值。当标题使用拉丁字母以外的字符 (例如中文或日文，内置函数会丢弃这些字符) 时，这很有用。例如：

<!-- biome-ignore format: keep example fences intact -->
```tsx
<Markdown options={{ slugify: str => str }}># 中文</Markdown>
compiler('# 中文', { slugify: str => str })
```

原始函数作为名为 `slugify` 的库导出提供。

#### options.wrapper

当有多个子元素要渲染时，编译器默认会将输出包装在 `div` 中，设置 `forceInline` 时则包装在 `span` 中。此时 HTML 编译器即使只有一个子元素，也会将其包装在 `span` 中。您可以通过将 `wrapper` 选项设置为字符串 (React 元素) 或组件来覆盖此默认设置。

```tsx
const str = '# Heck Yes\n\nThis is great!'

<Markdown options={{ wrapper: 'article' }}>{str}</Markdown>

compiler(str, { wrapper: 'article' })
```

##### 其他有用示例

要获得子元素数组而不使用包装器，请将 `wrapper` 设置为 `null`。这在直接使用 `compiler(…)` 时特别有用。

```tsx
compiler('One\n\nTwo\n\nThree', { wrapper: null })
// 返回 [<p>One</p>, <p>Two</p>, <p>Three</p>]
```

要在与 `<Markdown>` 相同的 DOM 级别渲染子元素且不使用 HTML 包装器，请将 `wrapper` 设置为 `React.Fragment`。出于渲染目的，这仍会将您的子元素包装在 React 节点中，但包装元素不会显示在 DOM 中。

#### options.wrapperProps

使用 `wrapper` 时应用于包装元素的属性。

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

### 语法高亮 (Syntax highlighting)

使用带有语言注释的[围栏代码块 (Fenced code blocks)](https://www.markdownguide.org/extended-syntax/#syntax-highlighting) 时，该语言将作为 `class="language-${language}"` 添加到 `<code>` 元素中。React、Solid 和 Vue 会同时添加旧版的 `lang-${language}`。React Native 不会把语言传给元素；在那里实现高亮请参阅 [React Native](#react-native)。在 Web 上，您可以使用 `options.overrides` 接入语法高亮工具，例如下面这个使用 `highlight.js` 的示例：

```html
<!-- 将以下标签添加到页面的 <head> 中以自动加载 hljs 和样式： -->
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

const mdContainingFencedCodeBlock = '```js\nconsole.log("你好世界!");\n```\n'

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

      // hljs 不会重新处理元素，除非移除此属性
      ref.current.removeAttribute('data-highlighted')
    }
  }, [props.className, props.children])

  return <code {...props} ref={ref} />
}
````

### 处理短代码 (Handling shortcodes)

对于像 `:smile:` 这样具有任意短代码的 Slack 风格消息，您可以使用 `options.renderRule` 切入纯文本渲染并根据您的喜好进行调整，例如：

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
      {`在一个美丽的夏日，我只想 :smile:。`}
    </Markdown>
  )
}
```

当您使用 `options.renderRule` 时，可以返回任何可渲染的 React JSX，包括图像和 GIF。请务必对您的解决方案进行基准测试，因为 `text` 规则是系统中压力最大的路径之一！

### 流式 Markdown

当渲染增量到达的 Markdown 内容时（例如来自 AI/LLM API、WebSocket 或服务器发送事件），您可能会注意到原始 Markdown 语法在正确渲染之前短暂出现。这是因为像 `**粗体文本` 或 `<CustomComponent>部分内容` 这样的不完整语法在闭合分隔符到达之前被渲染为文本。

`optimizeForStreaming` 选项会隐藏写到一半的语法，直到其闭合分隔符到达，让读者看到的是文本，而不是零散的标记。它在每一种渲染器中都能生效：

```tsx
import Markdown from 'markdown-to-jsx/react'

function StreamingMarkdown({ content }) {
  return <Markdown options={{ optimizeForStreaming: true }}>{content}</Markdown>
}
```

**LLM / AI 聊天机器人集成：**

一个常见的模式是渲染来自 LLM API (OpenAI, Anthropic 等) 的流式响应，其中 token 逐个到达。如果不启用 `optimizeForStreaming`，用户会在每个 token 之间看到原始 Markdown 语法的闪烁。启用后，不完整的结构会被抑制直到闭合分隔符到达，从而提供流畅的阅读体验：

```tsx
import Markdown from 'markdown-to-jsx/react'
import { useState, useEffect } from 'react'

function ChatMessage({ stream }) {
  const [content, setContent] = useState('')
  const [done, setDone] = useState(false)

  useEffect(() => {
    // 从 LLM 流中累积 token
    stream.on('token', token => setContent(prev => prev + token))
    // 按原样渲染已完成的消息
    stream.on('end', () => setDone(true))
  }, [stream])

  return <Markdown options={{ optimizeForStreaming: !done }}>{content}</Markdown>
}
```

最终渲染时请关闭该选项。启用期间，解析器无法区分写到一半的语法和已完成的文本，因此始终没有闭合配对的 `*` 或 `_`（例如 `*args` 或 `_id`）会一直被隐藏。使用 `optimizeForStreaming: false` 渲染完整消息，即可按原样显示。

**它隐藏的内容：**

以下内容的标记会被隐藏，而其文本随到随显：

- 未闭合的粗体/斜体（`**文本` 或 `*文本` 没有闭合）：显示 `文本`
- 未闭合的删除线（`~~文本` 没有闭合 `~~`）：显示 `文本`
- 未闭合的链接（`[文本](url` 没有闭合 `)`）：显示 `文本`
- 未闭合的 HTML 标签（`<div>内容` 没有 `</div>`）：显示 `内容`

以下内容在完整之前整体隐藏：

- 不完整的标签语法（`<div attr="value` 没有闭合 `>`）
- 未闭合的 HTML 注释（`<!-- 注释` 没有 `-->`）
- 未闭合的行内代码（`` `代码 `` 没有闭合反引号）
- 不完整的表格（在第一行数据到达前只有表头行或分隔行）；表格一旦渲染就会保持不变，即便后续行继续流入也是如此，因此不会闪现原始的竖线字符，也不会在行与行之间闪烁

当没有任何内容可显示时，React 和 React Native 返回 `null`。

**正常渲染的内容（流式传输时内容可见）：**

- 围栏代码块 - 内容在到达时显示，等待闭合围栏

### 在 Preact 中使用

一切都会正常工作！只需像您可能已经在做的那样[将 `react` 别名设为 `preact/compat`](https://preactjs.com/guide/v10/switching-to-preact#setting-up-compat) 即可。

### AST 结构解析 (AST Anatomy)

抽象语法树 (AST) 是解析后的 Markdown 的结构化表示。AST 中的每个节点都有一个 `type` 属性来标识其类型，以及特定于类型的属性。

**重要提示：** 当文档定义了参考或脚注时，AST 中的第一个节点是 `RuleType.refCollection` 节点，它包含所有这些定义 (脚注以 `^` 为前缀的键存储)。此节点在渲染期间会被跳过，但对于访问参考数据很有用。`compiler()` 和 `astToJSX()` 都会自动从 refCollection 中提取脚注并在 `<footer>` 元素中渲染。

#### 节点类型 (Node Types)

AST 由以下节点类型组成 (使用 `RuleType` 检查节点类型)：

**块级节点 (Block-level nodes)：**

- `RuleType.heading` - 标题 (`# Heading`)
  ```tsx
  { type: RuleType.heading, level: 1, id: "heading", children: [...] }
  ```
- `RuleType.paragraph` - 段落
  ```tsx
  { type: RuleType.paragraph, children: [...] }
  ```
- `RuleType.codeBlock` - 围栏代码块 (```)
  ```tsx
  { type: RuleType.codeBlock, lang: "javascript", text: "code content", attrs?: { "data-line": "1" } }
  ```
- `RuleType.blockQuote` - 引用 (`>`)
  ```tsx
  { type: RuleType.blockQuote, children: [...], alert?: "NOTE" }
  ```
- `RuleType.orderedList` / `RuleType.unorderedList` - 列表
  ```tsx
  { type: RuleType.orderedList, items: [[...]], start?: 1 }
  { type: RuleType.unorderedList, items: [[...]] }
  ```
- `RuleType.table` - 表格
  ```tsx
  { type: RuleType.table, header: [...], cells: [[...]], align: [...] }
  ```
- `RuleType.htmlBlock` - HTML 块和 JSX 组件

  ```tsx
  { type: RuleType.htmlBlock, tag: "div", attrs?: Record<string, any>, children?: ASTNode[], text?: string /* 已弃用 */ }
  ```

  **注意：** PascalCase 的 JSX 组件以及带连字符的自定义元素，在开始/结束标签之间出现空行时会正确嵌套子节点，而不会让后续内容泄漏为兄弟节点。已知的 HTML 块级标签 (`div`、`figure` 以及 CommonMark 块级标签集合中的其余标签) 行为相同。未知的小写标签遵循 CommonMark Type 7，并在第一个空行处结束。

  **HTML 块解析 (v9.2+)：** HTML 块始终会被完整解析到 `children` 属性中。`renderRule` 回调可以访问所有 HTML 块中 `children` 里完整解析的 AST。

**内联节点 (Inline nodes)：**

- `RuleType.text` - 纯文本
  ```tsx
  { type: RuleType.text, text: "你好世界" }
  ```
- `RuleType.textFormatted` - 加粗、斜体、删除线 (`~~`) 和高亮 (`==`)，`tag` 为 `strong`、`em`、`del` 或 `mark`
  ```tsx
  { type: RuleType.textFormatted, tag: "strong", children: [...] }
  ```
- `RuleType.codeInline` - 内联代码 (`` ` ``)
  ```tsx
  { type: RuleType.codeInline, text: "code" }
  ```
- `RuleType.link` - 链接
  ```tsx
  { type: RuleType.link, target: "https://example.com", title?: "链接标题", children: [...] }
  ```
- `RuleType.image` - 图像
  ```tsx
  { type: RuleType.image, target: "image.png", alt?: "描述", title?: "图像标题" }
  ```

**其他节点：**

- `RuleType.breakLine` - 硬换行 (`  `)
- `RuleType.breakThematic` - 分隔线 (`---`)
- `RuleType.gfmTask` - GFM 任务列表项 (`- [ ]`)
  ```tsx
  { type: RuleType.gfmTask, completed: false }
  ```
- `RuleType.ref` - 参考定义节点 (不渲染，存储在 refCollection 中)
- `RuleType.refCollection` - 参考定义集合 (出现在 AST 根部，包括带 `^` 前缀的脚注)
  ```tsx
  { type: RuleType.refCollection, refs: { "label": { target: "url", title: "标题" } } }
  ```
- `RuleType.footnote` - 脚注定义节点 (不渲染，存储在 refCollection 中)
- `RuleType.footnoteReference` - 脚注引用 (`[^identifier]`)
  ```tsx
  { type: RuleType.footnoteReference, target: "#1", text: "1" }
  ```
- `RuleType.frontmatter` - YAML Frontmatter 块
  ```tsx
  { type: RuleType.frontmatter, text: "---\ntitle: My Title\n---" }
  ```
- `RuleType.htmlComment` - HTML 注释节点
  ```tsx
  { type: RuleType.htmlComment, text: " 注释文本 " } // 内联：标记之间的文本
  { type: RuleType.htmlComment, text: "<!-- 注释文本 -->" } // 独占一行：整个注释，按原样输出
  ```
- `RuleType.htmlSelfClosing` - 自闭合 HTML 标签
  ```tsx
  { type: RuleType.htmlSelfClosing, tag: "img", attrs?: { src: "image.png" } }
  ```

**JSX 属性解析 (v9.1+)：**

解析器会智能解析 JSX 属性值，前提是大写标签匹配 `overrides` 中的某个键；其他所有标签都保持每个值的原样书写：

- 数组/对象通过 `JSON.parse()` 解析：`rows={[["a", "b"]]}` → `attrs.rows = [["a", "b"]]`
- 非函数的 `on*` 事件处理器属性 (花括号表达式、字符串和裸布尔属性，包括 `attr:on*`、`bool:on*` 和 `prop:on*`) 会保留在已解析的 AST 上供 `renderRule` 和 `parser()` 使用 (`onClick={() => ...}` → `attrs.onClick = "() => ..."`)，并在每个编译器中渲染前移除，除非启用 `evalUnserializableExpressions: true` 将其求值为真实函数；非 `on*` 函数 (`renderRow={() => ...}`) 和变量 (`value={someVar}`) 仍作为字符串传入
- 布尔值会被解析：`enabled={true}` → `attrs.enabled = true`

#### AST 结构示例

````tsx
import { parser, RuleType } from 'markdown-to-jsx'

const ast = parser(`# Hello World

This is a **paragraph** with [a link](https://example.com).

[linkref]: https://example.com

```javascript
console.log('code')
```

`)

// AST 结构：
[
  // 参考集合 (如果存在参考，则为第一个节点)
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

#### 类型检查

使用 `RuleType` 枚举来标识 AST 节点：

```tsx
import { type MarkdownToJSX, RuleType } from 'markdown-to-jsx'

if (node.type === RuleType.heading) {
  const heading = node as MarkdownToJSX.HeadingNode
  console.log(`标题级别 ${heading.level}: ${heading.id}`)
}
```

**何时使用 `compiler` vs `parser` vs `<Markdown>`：**

- 当您需要一个简单的 React 组件来将 Markdown 渲染为 JSX 时，请使用 `<Markdown>`。
- 当您需要从 Markdown 获取 React JSX 输出时，请使用 `compiler` (组件内部使用它)。
- 当您在渲染为 JSX 之前需要 AST 进行自定义处理，或者只需要 AST 本身时，请使用 `parser` + `astToJSX`。

### 注意事项 (Gotchas)

**JSX 属性解析 (v9.1+)**：JSX 属性中的数组和对象，在列入 `overrides` 的大写标签上 (此处为 `{ Table }`)，会被自动解析：

<!-- biome-ignore format: keep example fences intact -->
```tsx
// 在 Markdown 中：
<Table
  columns={['Name', 'Age']}
  data={[
    ['Alice', 30],
    ['Bob', 25],
  ]}
/>

// 在您的组件中 (v9.1+)：
const Table = ({ columns, data, ...props }) => {
  // columns 已经是一个数组：["Name", "Age"]
  // data 已经是一个数组：[["Alice", 30], ["Bob", 25]]
  // 无需 JSON.parse！
}

// 为了向后兼容，请检查类型：
const Table = ({ columns, data, ...props }) => {
  const parsedColumns =
    typeof columns === 'string' ? JSON.parse(columns) : columns
  const parsedData = typeof data === 'string' ? JSON.parse(data) : data
}
```

**事件处理器属性在渲染前会被移除。** 非函数的 `on*` 事件处理器属性 (花括号表达式、字符串和裸布尔属性，包括 `attr:on*`、`bool:on*` 和 `prop:on*`) 会保留在已解析的节点上供 [renderRule](#optionsrenderrule) 和 `parser()` 使用，并在每个编译器中渲染前移除，除非显式启用 [evalUnserializableExpressions](#optionsevalunserializableexpressions) 将其求值为真实函数。非 `on*` 的不可序列化表达式 (包括非处理器函数如 `renderRow={() => ...}` 和变量如 `value={someVar}`) 仍作为字符串传入。

**HTML 缩进**：您可以在 Markdown 中自由缩进 HTML。HTML 块中的前导空格会根据第一行的缩进进行修剪，因此其中缩进的行不会被读作代码块。

**HTML 中的代码**：要在 HTML 标签内放置围栏代码块，请在开始标签之后和结束标签之前各留一个空行。如果没有这些空行，HTML 输出会按 CommonMark 的要求把围栏保留为原始文本：

````md
<div>

```js
var code = here();
```

</div>
````

**极深的嵌套**：超过固定深度的强调或引用嵌套会保持为纯文本，并且每个渲染器在超过固定深度后都会停止渲染 AST，因此专门用来耗尽调用栈的输入会被正常渲染，而不会让您的应用崩溃。

## 更新日志 (Changelog)

参阅 [Github Releases](https://github.com/quantizor/markdown-to-jsx/releases)。

## 捐赠 (Donate)

喜欢这个库吗？它完全是在志愿服务的基础上开发的；如果您可以的话，请通过 [Sponsor 链接](https://github.com/sponsors/quantizor)捐赠几美元！
