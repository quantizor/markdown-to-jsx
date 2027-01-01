/** @jsxImportSource vue */

import { afterEach, describe, expect, it, mock } from 'bun:test'
import { createSSRApp, defineComponent, h, type Slots, type VNode } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { $ } from './constants.ts'
import { compiler as normalizeMarkdown } from './markdown.ts'
import { escapeText, quotesDeep, storedAST, treeProps } from './test-tree.ts'
import type { MarkdownToJSX } from './types.ts'
import Markdown, {
  astToJSX,
  compiler,
  MarkdownOptionsKey,
  MarkdownProvider,
  parser,
  RuleType,
  sanitizer,
  type VueOptions,
} from './vue.tsx'

afterEach(() => {
  mock.clearAllMocks()
})

function extractTextContent(
  element: VNode | VNode[] | string | null | undefined
): string {
  if (!element) {
    return ''
  }
  if (typeof element === 'string') {
    return element
  }
  if (typeof element === 'number') {
    return String(element)
  }
  if (Array.isArray(element)) {
    let text = ''
    for (let i = 0; i < element.length; i++) {
      text += extractTextContent(element[i])
    }
    return text
  }
  if (typeof element === 'object' && element !== null) {
    const vnode = element as VNode
    const props =
      vnode.props && typeof vnode.props === 'object'
        ? (vnode.props as Record<string, unknown>)
        : null
    if (
      typeof vnode.type === 'string' &&
      vnode.type === 'img' &&
      props &&
      typeof props.alt === 'string'
    ) {
      return props.alt
    }
    if (props?.innerHTML !== undefined) {
      return extractTextContent(props.innerHTML as VNode | VNode[] | string)
    }
    const children =
      props?.children === undefined
        ? 'children' in vnode
          ? vnode.children
          : undefined
        : props.children
    if (children !== undefined) {
      if (
        typeof children === 'object' &&
        children !== null &&
        !Array.isArray(children) &&
        typeof (children as Record<string, unknown>).default === 'function'
      ) {
        return extractTextContent(
          (children as Record<string, () => VNode[]>).default() as VNode[]
        )
      }
      return extractTextContent(children as VNode | VNode[] | string)
    }
  }
  return ''
}

function serialize(el: unknown): string {
  if (el === null || typeof el === 'boolean') {
    return ''
  }
  if (typeof el === 'string' || typeof el === 'number') {
    return escapeText(String(el))
  }
  if (Array.isArray(el)) {
    return el.map(serialize).join('')
  }
  const vnode = el as VNode
  const props = (vnode.props as Record<string, unknown>) || {}
  let kids: unknown = vnode.children
  if (
    kids &&
    typeof kids === 'object' &&
    !Array.isArray(kids) &&
    typeof (kids as Record<string, unknown>).default === 'function'
  ) {
    kids = (kids as { default: () => unknown }).default()
  }
  if (props.innerHTML !== undefined) {
    const raw = String(props.innerHTML)

    if (typeof vnode.type !== 'string') {
      return `<innerHTML>${raw}</innerHTML>`
    }

    return `<${vnode.type} innerHTML>${raw}</${vnode.type}>`
  }

  const inner = serialize(kids)
  return typeof vnode.type === 'string'
    ? `<${vnode.type}>${inner}</${vnode.type}>`
    : inner
}

function isSingleVNode(
  vnode: VNode | VNode[] | null | undefined
): vnode is VNode {
  return vnode != null && !Array.isArray(vnode)
}

function getProp(
  vnode: VNode | VNode[] | null | undefined,
  prop: string
): unknown {
  if (!isSingleVNode(vnode)) {
    return
  }
  if (vnode.props && typeof vnode.props === 'object') {
    return (vnode.props as Record<string, unknown>)[prop]
  }
}

function isVNode(value: unknown): value is VNode {
  return typeof value === 'object' && value !== null && 'type' in value
}

function vnodeChildAt(vnode: VNode, index: number): VNode | undefined {
  const kids = vnode.children
  if (!Array.isArray(kids)) {
    return
  }
  const child = kids[index]
  return isVNode(child) ? child : undefined
}

function getVNodeType(
  vnode: VNode | VNode[] | null | undefined
): string | undefined {
  if (!isSingleVNode(vnode)) {
    return
  }
  if (typeof vnode.type === 'string') {
    return vnode.type
  }
}

function findByTag(
  vnode: VNode | VNode[] | null,
  tag: string
): VNode | undefined {
  if (!isSingleVNode(vnode)) {
    return
  }
  if (Array.isArray(vnode.children)) {
    for (let i = 0; i < vnode.children.length; i++) {
      const child = vnode.children[i]
      if (
        isVNode(child) &&
        typeof child.type === 'string' &&
        child.type === tag
      ) {
        return child
      }
    }
  }
}

it('should throw, and fail type-checking, if not passed a string (first arg)', () => {
  expect(() => compiler('')).not.toThrow()
  expect(() => compiler()).not.toThrow()
  // @ts-expect-error -- negative-behavior test: non-string input must throw
  expect(() => compiler(1)).toThrow()
  // @ts-expect-error -- negative-behavior test: non-string input must throw
  expect(() => compiler(() => {})).toThrow()
  // @ts-expect-error -- negative-behavior test: non-string input must throw
  expect(() => compiler({})).toThrow()
  // @ts-expect-error -- negative-behavior test: non-string input must throw
  expect(() => compiler([])).toThrow()
  // @ts-expect-error -- negative-behavior test: non-string input must throw
  expect(() => compiler(null)).toThrow()
  // @ts-expect-error -- negative-behavior test: non-string input must throw
  expect(() => compiler(true)).toThrow()
})

it('should handle a basic string', () => {
  const result = compiler('Hello.')
  expect(extractTextContent(result)).toBe('Hello.')
  expect(typeof result).toBe('string')
})

it('wraps multiple block element returns in a div to avoid invalid nesting errors', () => {
  const result = compiler('# Boop\n\n## Blep')
  expect(getVNodeType(result)).toBe('div')
  const text = extractTextContent(result)
  expect(text).toBe('BoopBlep')
  if (!isSingleVNode(result)) {
    throw new Error('Expected single VNode')
  }
  expect(Array.isArray(result.children)).toBe(true)
  expect(result.children?.length).toBe(2)
  const child0 = isSingleVNode(result) ? vnodeChildAt(result, 0) : undefined
  const child1 = isSingleVNode(result) ? vnodeChildAt(result, 1) : undefined
  if (child0) {
    expect(getVNodeType(child0)).toBe('h1')
  }
  if (child1) {
    expect(getVNodeType(child1)).toBe('h2')
  }
})

it('wraps solely inline elements in a span, rather than a div', () => {
  const result = compiler("Hello. _Beautiful_ day isn't it?")
  expect(getVNodeType(result)).toBe('span')
  const text = extractTextContent(result)
  expect(text).toBe("Hello. Beautiful day isn't it?")
})

describe('break elements', () => {
  it('should handle breakLine (hard break)', () => {
    const result = compiler('Line 1  \nLine 2')
    const text = extractTextContent(result)
    expect(text).toBe('Line 1Line 2')
  })

  it('breaks: true renders every soft line break as a hard break, outside raw inline HTML', () => {
    expect(
      serialize(
        compiler('a\nb\n\n> c\n> d\n\n- e\n  f\n\ng <span>h\ni</span>', {
          breaks: true,
        })
      )
    ).toBe(
      '<div><p>a<br></br>b</p><blockquote><p>c<br></br>d</p></blockquote><ul><li>e<br></br>f</li></ul><p>g <span>h\ni</span></p></div>'
    )
  })

  it('renders hard breaks in forceInline text and footnote bodies, and soft ones too under breaks: true', () => {
    const footnote = 'x[^1]\n\n[^1]: a  \n    b\n    c'

    expect([
      serialize(compiler('a  \nb\nc', { forceInline: true })),
      serialize(compiler('a  \nb\nc', { breaks: true, forceInline: true })),
      serialize(compiler(footnote)),
      serialize(compiler(footnote, { breaks: true })),
    ]).toEqual([
      '<span>a<br></br>b\nc</span>',
      '<span>a<br></br>b<br></br>c</span>',
      '<div><p>x<a><sup>1</sup></a></p><footer><div>1: a<br></br>b\nc</div></footer></div>',
      '<div><p>x<a><sup>1</sup></a></p><footer><div>1: a<br></br>b<br></br>c</div></footer></div>',
    ])
  })

  it('wraps forceInline output in a span by default, including under forceWrapper, and in the wrapper tag when one is given', () => {
    expect([
      serialize(compiler('a *b*', { forceInline: true })),
      serialize(compiler('a *b*', { forceInline: true, forceWrapper: true })),
      serialize(compiler('a *b*', { forceInline: true, wrapper: 'section' })),
      serialize(
        compiler('a *b*', {
          forceInline: true,
          forceWrapper: true,
          wrapper: 'section',
        })
      ),
    ]).toEqual([
      '<span>a <em>b</em></span>',
      '<span>a <em>b</em></span>',
      '<section>a <em>b</em></section>',
      '<section>a <em>b</em></section>',
    ])
  })

  it('parses forceInline source as one inline run: blank lines stay as text, block syntax stays literal, footnote and reference definitions stay text, and a single node is returned without a wrapper', () => {
    expect(
      [
        'a *b*\n\nc',
        '# h',
        '- a\n- b',
        '> q',
        '[a][1]\n\n[1]: http://x',
        'x[^1]\n\n[^1]: note',
      ].map(markdown => serialize(compiler(markdown, { forceInline: true })))
    ).toEqual([
      '<span>a <em>b</em>\n\nc</span>',
      '# h',
      '- a\n- b',
      '&gt; q',
      '<span><a>a</a>\n\n<a>1</a>: <a>http://x</a></span>',
      'x[^1]\n\n[^1]: note',
    ])
  })

  it('resolves a reference link in forceInline source to the target of its definition', () => {
    const link = findByTag(
      compiler('[a][1]\n\n[1]: http://x', { forceInline: true }),
      'a'
    )

    expect(getProp(link, 'href')).toBe('http://x')
  })

  it('drops one leading byte order mark from block source, so a leading heading is still a heading', () => {
    expect(serialize(compiler('\u{FEFF}# H\n\nx'))).toBe(
      '<div><h1>H</h1><p>x</p></div>'
    )
  })

  it('drops one leading byte order mark from forceInline source and keeps every other one', () => {
    expect(
      [
        '\u{FEFF}a *b*',
        '\u{FEFF}# h',
        'a \u{FEFF}b',
        '\u{FEFF}\u{FEFF}a',
        '\u{FEFF}',
      ].map(markdown => serialize(compiler(markdown, { forceInline: true })))
    ).toEqual([
      '<span>a <em>b</em></span>',
      '# h',
      'a \u{FEFF}b',
      '\u{FEFF}a',
      '',
    ])
  })

  it('should handle breakThematic (horizontal rule)', () => {
    const result = compiler('---')
    expect(getVNodeType(result)).toBe('hr')
  })
})

describe('inline textual elements', () => {
  it('should handle triple-emphasized text with mixed syntax 1/2', () => {
    const result = compiler('**_Hello._**')
    const text = extractTextContent(result)
    expect(text).toBe('Hello.')
  })

  it('should handle triple-emphasized text with mixed syntax 2/2', () => {
    const result = compiler('_**Hello.**_')
    const text = extractTextContent(result)
    expect(text).toBe('Hello.')
  })

  it('should handle the alternate form of bold/italic', () => {
    const result = compiler('___Hello.___')
    const text = extractTextContent(result)
    expect(text).toBe('Hello.')
  })

  it('should handle deleted text', () => {
    const result = compiler('~~Hello.~~')
    const text = extractTextContent(result)
    expect(text).toBe('Hello.')
  })

  it('strikes through only tilde runs of exactly two', () => {
    expect(
      serialize(compiler('a ~~~c~~~ b ~~~~ ~~d~~~e~~'))
    ).toMatchInlineSnapshot(`"<span>a ~~~c~~~ b ~~~~ <del>d~~~e</del></span>"`)
  })

  it.each([
    ['==``==b==`', '<p>==``<mark>b</mark>`</p>'],
    ['~~``~~b~~`', '<p>~~``<del>b</del>`</p>'],
    ['[a ``b](/u) `c', '<p><a>a ``b</a> `c</p>'],
    ['~~a ~~', '<p>~~a ~~</p>'],
    ['~~ a~~', '<p>~~ a~~</p>'],
    ['~~a~~~\n~~<', '<p>~~a~~~\n~~&lt;</p>'],
    ['a ===c=== b', '<p>a ===c=== b</p>'],
    ['==a===b==', '<p><mark>a===b</mark></p>'],
    ['==x==', '<p><mark>x</mark></p>'],
    ['== x==', '<p>== x==</p>'],
    ['a \\==b==', '<p>a ==b==</p>'],
    ['~~foo ~~bar baz~~', '<p>~~foo <del>bar baz</del></p>'],
    ['~~a ~~b~~ c~~', '<p><del>a <del>b</del> c</del></p>'],
    ['==a ==b== c==', '<p><mark>a <mark>b</mark> c</mark></p>'],
    ['~~**a**~~', '<p><del><strong>a</strong></del></p>'],
    ['**~~a~~**', '<p><strong><del>a</del></strong></p>'],
    ['*~~a*~~', '<p><em>~~a</em>~~</p>'],
    ['~~*a~~*', '<p><del>*a</del>*</p>'],
  ])('pairs strikethrough and mark runs like emphasis: %j', (input, expected) => {
    expect(serialize(compiler(input, { forceBlock: true }))).toBe(expected)
  })

  it('should handle escaped text', () => {
    const result = compiler('Hello.\\_\\_foo\\_\\_')
    const text = extractTextContent(result)
    expect(text).toBe('Hello.__foo__')
  })
})

describe('headings', () => {
  it('should render h1 headings', () => {
    const result = compiler('# Hello World')
    expect(getVNodeType(result)).toBe('h1')
    expect(extractTextContent(result)).toBe('Hello World')
  })

  it('should render h2 headings', () => {
    const result = compiler('## Hello World')
    expect(getVNodeType(result)).toBe('h2')
    expect(extractTextContent(result)).toBe('Hello World')
  })

  it('should generate IDs for headings', () => {
    const result = compiler('# Hello World')
    expect(getVNodeType(result)).toBe('h1')
    const id = getProp(result, 'id')
    expect(typeof id).toBe('string')
    expect(id).toBe('hello-world')
  })

  it('should handle setext level 1 style', () => {
    const result = compiler('Hello World\n===========\n\nsomething')
    expect(getVNodeType(result)).toBe('div')
    const text = extractTextContent(result)
    expect(text).toBe('Hello Worldsomething')
  })

  it('should handle setext level 2 style', () => {
    const result = compiler('Hello World\n-----------\n\nsomething')
    expect(getVNodeType(result)).toBe('div')
    const text = extractTextContent(result)
    expect(text).toBe('Hello Worldsomething')
  })
})

describe('links', () => {
  it('ends link text at a bracket inside a raw HTML element, and hides only a bracket inside the tag itself', () => {
    expect(
      serialize(
        compiler('[see <b>this]</b> note](/docs)\n\n[a <b title="]">x</b>](/u)')
      )
    ).toMatchInlineSnapshot(
      `"<div><p>[see <b>this]</b> note](/docs)</p><p><a>a <b>x</b></a></p></div>"`
    )
  })

  it('should render inline links', () => {
    const result = compiler('[Link](https://example.com)')
    expect(getVNodeType(result)).toBe('a')
    expect(extractTextContent(result)).toBe('Link')
    expect(getProp(result, 'href')).toBe('https://example.com')
  })

  it('should render reference links', () => {
    const result = compiler('[Link][ref]\n\n[ref]: https://example.com')
    expect(getVNodeType(result)).toBe('p')
    const text = extractTextContent(result)
    expect(text).toBe('Link')
    if (!isSingleVNode(result)) {
      throw new Error('Expected single VNode')
    }
    const vnode = result
    expect(Array.isArray(vnode.children)).toBe(true)
  })

  it('should handle links without target', () => {
    const result = compiler('[Link]()')
    expect(getVNodeType(result)).toBe('a')
    expect(extractTextContent(result)).toBe('Link')
    expect(getProp(result, 'href')).toBe('')
  })

  it('should handle links with title', () => {
    const result = compiler('[Link](https://example.com "Title")')
    expect(getProp(result, 'title')).toBe('Title')
    expect(getProp(result, 'href')).toBe('https://example.com')
  })

  it('should encode backslashes in URLs', () => {
    const result = compiler('[Link](path\\to\\file)')
    const href = getProp(result, 'href')
    expect(typeof href).toBe('string')
    expect(href as string).toContain('%5C')
  })

  it('should encode backticks in URLs', () => {
    const result = compiler('[Link](path`to`file)')
    const href = getProp(result, 'href')
    expect(typeof href).toBe('string')
    expect(href as string).toContain('%60')
  })

  it('should not link bare URL if disabled via options', () => {
    const result = compiler('https://google.com', { disableAutoLink: true })
    expect(extractTextContent(result)).toBe('https://google.com')
  })
})

describe('images', () => {
  it('should render images', () => {
    const result = compiler('![Alt text](image.png)')
    expect(getVNodeType(result)).toBe('img')
    expect(getProp(result, 'alt')).toBe('Alt text')
    expect(getProp(result, 'src')).toBe('image.png')
  })

  it('should handle images without alt text', () => {
    const result = compiler('![](image.png)')
    expect(getVNodeType(result)).toBe('img')
    expect(getProp(result, 'src')).toBe('image.png')
  })

  it('should handle images with title', () => {
    const result = compiler('![Alt](image.png "Title")')
    expect(getVNodeType(result)).toBe('img')
    expect(getProp(result, 'alt')).toBe('Alt')
    expect(getProp(result, 'title')).toBe('Title')
    expect(getProp(result, 'src')).toBe('image.png')
  })
})

describe('lists', () => {
  it('should render unordered lists', () => {
    const result = compiler('- Item 1\n- Item 2')
    expect(getVNodeType(result)).toBe('ul')
    const text = extractTextContent(result)
    expect(text).toBe('Item 1Item 2')
    if (!isSingleVNode(result)) {
      throw new Error('Expected single VNode')
    }
    const vnode = result
    expect(Array.isArray(vnode.children)).toBe(true)
    expect(vnode.children?.length).toBe(2)
    expect(getVNodeType(vnodeChildAt(vnode, 0))).toBe('li')
    expect(getVNodeType(vnodeChildAt(vnode, 1))).toBe('li')
  })

  it('should render ordered lists', () => {
    const result = compiler('1. Item 1\n2. Item 2')
    expect(getVNodeType(result)).toBe('ol')
    const text = extractTextContent(result)
    expect(text).toBe('Item 1Item 2')
    if (!isSingleVNode(result)) {
      throw new Error('Expected single VNode')
    }
    const vnode = result
    expect(Array.isArray(vnode.children)).toBe(true)
    expect(vnode.children?.length).toBe(2)
    expect(getVNodeType(vnodeChildAt(vnode, 0))).toBe('li')
    expect(getVNodeType(vnodeChildAt(vnode, 1))).toBe('li')
  })

  it('should handle ordered lists with start attribute', () => {
    const result = compiler('3. Item 3\n4. Item 4')
    expect(getVNodeType(result)).toBe('ol')
    expect(getProp(result, 'start')).toBe(3)
    if (!isSingleVNode(result)) {
      throw new Error('Expected single VNode')
    }
    const vnode = result
    expect(Array.isArray(vnode.children)).toBe(true)
    expect(vnode.children?.length).toBe(2)
  })

  it.each([
    [
      'keeps a list loose when an HTML block ends at the blank line before a paragraph',
      '- <div>x</div>\n\n  i\n- b',
      '<ul><li><div>x</div><p>i</p></li><li><p>b</p></li></ul>',
    ],
    [
      'keeps a list loose when an unclosed HTML block ends at a blank line',
      '- <div>a\n\n  b',
      '<ul><li><div>a</div><p>b</p></li></ul>',
    ],
    [
      'keeps a list tight when a void tag is followed by a line remainder',
      '- <img src="a.png"> \n  caption\n- b',
      '<ul><li><img></img>caption</li><li>b</li></ul>',
    ],
    [
      'keeps a list tight when a self-closing component is followed by a line remainder',
      '- <MyComponent /> \n  text\n- two',
      '<ul><li><MyComponent></MyComponent>text</li><li>two</li></ul>',
    ],
  ])('%s', (_name, source, expected) => {
    expect(serialize(compiler(source))).toBe(expected)
  })

  it.each([
    ['-\n  _\n\n  )', '<ul><li><p>_</p><p>)</p></li></ul>'],
    ['-\n\n  -', '<ul><li></li><li></li></ul>'],
    ['>a\n-', '<div><blockquote><p>a</p></blockquote><ul><li></li></ul></div>'],
  ])('renders the item structure of %j as %j', (input, expected) => {
    expect(serialize(compiler(input))).toBe(expected)
  })
})

describe('code blocks', () => {
  it('should render fenced code blocks', () => {
    const result = compiler('```js\nconsole.log("hello");\n```')
    expect(getVNodeType(result)).toBe('pre')
    const text = extractTextContent(result)
    expect(text).toBe('console.log("hello");')
  })

  it('should render inline code', () => {
    const result = compiler('This is `inline code`')
    const text = extractTextContent(result)
    expect(text).toBe('This is inline code')
  })

  it('should handle code blocks with language', () => {
    const result = compiler('```javascript\ncode\n```')
    expect(getVNodeType(result)).toBe('pre')
    const codeElement = isSingleVNode(result)
      ? vnodeChildAt(result, 0)
      : undefined
    expect(getVNodeType(codeElement)).toBe('code')
    const codeClass = getProp(codeElement, 'class')
    expect(typeof codeClass).toBe('string')
    expect(codeClass as string).toContain('language-javascript')
    expect(extractTextContent(result)).toBe('code')
  })
})

describe('Vue-specific features', () => {
  it('should use class instead of className', () => {
    const result = compiler('# Hello', {
      overrides: {
        h1: { props: { class: 'custom-class' } },
      },
    })
    expect(getVNodeType(result)).toBe('h1')
    expect(getProp(result, 'class')).toBe('custom-class')
    expect(getProp(result, 'className')).toBeUndefined()
  })

  it('should handle component overrides', () => {
    const CustomHeading = (props: Record<string, unknown>) =>
      h('h1', { ...props, class: 'custom' })
    const result = compiler('# Hello', {
      overrides: {
        h1: CustomHeading,
      },
    })
    if (!isSingleVNode(result)) {
      throw new Error('Expected single VNode')
    }
    expect(typeof result.type).toBe('function')
    expect(result.type).toBe(CustomHeading)
    expect(extractTextContent(result)).toBe('Hello')
  })

  it('should handle Options API component overrides with render function', () => {
    const OptionsApiComponent = {
      render() {
        return h('h1', { class: 'options-api' }, 'Options API Heading')
      },
    }
    const result = compiler('# Hello', {
      overrides: {
        h1: OptionsApiComponent,
      },
    })
    if (!isSingleVNode(result)) {
      throw new Error('Expected single VNode')
    }
    expect(typeof result.type).toBe('object')
    expect(result.type).toBe(OptionsApiComponent)
    expect('render' in OptionsApiComponent).toBe(true)
    expect(typeof OptionsApiComponent.render).toBe('function')
    const renderedOutput = OptionsApiComponent.render()
    expect(getVNodeType(renderedOutput as VNode)).toBe('h1')
    expect(getProp(renderedOutput as VNode, 'class')).toBe('options-api')
    expect(extractTextContent(renderedOutput)).toBe('Options API Heading')
  })

  it('should handle Composition API component overrides with setup function', () => {
    const CompositionApiComponent = {
      setup() {
        return () =>
          h('h1', { class: 'composition-api' }, 'Composition API Heading')
      },
    }
    const result = compiler('# Hello', {
      overrides: {
        h1: CompositionApiComponent,
      },
    })
    if (!isSingleVNode(result)) {
      throw new Error('Expected single VNode')
    }
    expect(typeof result.type).toBe('object')
    expect(result.type).toBe(CompositionApiComponent)
    expect('setup' in CompositionApiComponent).toBe(true)
    expect(typeof CompositionApiComponent.setup).toBe('function')
    const renderFn = CompositionApiComponent.setup()
    expect(typeof renderFn).toBe('function')
    const renderedOutput = renderFn()
    expect(getVNodeType(renderedOutput as VNode)).toBe('h1')
    expect(getProp(renderedOutput as VNode, 'class')).toBe('composition-api')
    expect(extractTextContent(renderedOutput)).toBe('Composition API Heading')
  })
})

describe('tables', () => {
  it('should render tables', () => {
    const result = compiler('| Header |\n|--------|\n| Cell   |')
    expect(getVNodeType(result)).toBe('table')
    const text = extractTextContent(result)
    expect(text).toBe('HeaderCell')
    if (!isSingleVNode(result)) {
      throw new Error('Expected single VNode')
    }
    const vnode = result
    expect(Array.isArray(vnode.children)).toBe(true)
    expect(vnode.children?.length).toBe(2)
    expect(getVNodeType(vnodeChildAt(vnode, 0))).toBe('thead')
    expect(getVNodeType(vnodeChildAt(vnode, 1))).toBe('tbody')
  })

  it('#513 should not render empty tbody when table has no data rows', () => {
    const result = compiler('| A | B |\n|---|---|')
    if (!isSingleVNode(result)) {
      throw new Error('Expected single VNode')
    }
    const vnode = result
    expect(vnode.children?.length).toBe(1)
    expect(getVNodeType(vnodeChildAt(vnode, 0))).toBe('thead')
  })

  it.each([
    ['`a| b |\n|---|', '<p>`a| b |\n|---|</p>'],
    ['`|]\n-', '<h2>`|]</h2>'],
  ])('renders %j, a delimiter row with the wrong cell count, as %j', (input, expected) => {
    expect(serialize(compiler(input))).toBe(expected)
  })
})

describe('blockquotes', () => {
  it('should render blockquotes', () => {
    const result = compiler('> This is a quote')
    expect(getVNodeType(result)).toBe('blockquote')
    const text = extractTextContent(result)
    expect(text).toBe('This is a quote')
  })

  it.each([
    [
      '>     code\n> para\nlazy',
      '<blockquote><pre><code>code</code></pre><p>para\nlazy</p></blockquote>',
    ],
    [
      '> para\n>     code\nlazy',
      '<blockquote><p>para\ncode\nlazy</p></blockquote>',
    ],
    [
      '> # h\nlazy',
      '<div><blockquote><h1>h</h1></blockquote><p>lazy</p></div>',
    ],
    ['- # h\nlazy', '<div><ul><li><h1>h</h1></li></ul><p>lazy</p></div>'],
    ['> ---\nlazy', '<div><blockquote><hr></hr></blockquote><p>lazy</p></div>'],
    [
      '> ```\n> a\nlazy',
      '<div><blockquote><pre><code>a</code></pre></blockquote><p>lazy</p></div>',
    ],
    [
      '- | a | b |\n  | - | - |\nlazy',
      '<div><ul><li><table><thead><tr><th>a</th><th>b</th></tr></thead></table></li></ul><p>lazy</p></div>',
    ],
    [
      '> <pre>\nlazy',
      '<div><blockquote><pre></pre></blockquote><p>lazy</p></div>',
    ],
    ['- <pre>\nlazy', '<div><ul><li><pre></pre></li></ul><p>lazy</p></div>'],
    [
      '> <div>\nlazy',
      '<div><blockquote><div></div></blockquote><p>lazy</p></div>',
    ],
    ['- <div>\nlazy', '<div><ul><li><div></div></li></ul><p>lazy</p></div>'],
    ['- </pre>\nm', '<div><ul><li><pre></pre></li></ul><p>m</p></div>'],
    ['> </pre>\nm', '<div><blockquote><pre></pre></blockquote><p>m</p></div>'],
    ['> - a\nlazy', '<blockquote><ul><li>a\nlazy</li></ul></blockquote>'],
    [
      '> > a\nlazy',
      '<blockquote><blockquote><p>a\nlazy</p></blockquote></blockquote>',
    ],
    ['> f\nbar\n> # x', '<blockquote><p>f\nbar</p><h1>x</h1></blockquote>'],
    [
      '- 10. a\n\n      b\nlazy',
      '<ul><li><ol><li><p>a</p><p>b\nlazy</p></li></ol></li></ul>',
    ],
    [
      '> 1.  one\n>\n>     two\nthree',
      '<blockquote><ol><li><p>one</p><p>two\nthree</p></li></ol></blockquote>',
    ],
    [
      '> [x]: /u\n[y]: /v\n\n[y]',
      '<div><blockquote></blockquote><p><a>y</a></p></div>',
    ],
  ])('ends or extends a container for the lazy line of %j as %j', (input, expected) => {
    expect(serialize(compiler(input))).toBe(expected)
  })
})

describe('footnotes', () => {
  it('should handle footnote references', () => {
    const result = compiler('Text[^1]\n\n[^1]: Footnote')
    expect(getVNodeType(result)).toBe('div')
    const text = extractTextContent(result)
    expect(text).toContain('Text')
    expect(text).toContain('Footnote')
    if (!isSingleVNode(result)) {
      throw new Error('Expected single VNode')
    }
    const vnode = result
    expect(Array.isArray(vnode.children)).toBe(true)
    const footer = findByTag(vnode, 'footer')
    expect(serialize(footer)).toBe('<footer><div>1: Footnote</div></footer>')
  })
})

describe('parser and astToJSX', () => {
  it('should parse markdown to AST', () => {
    const ast = parser('# Hello')
    expect(ast.length).toBe(1)
    expect(ast[0].type).toBe(RuleType.heading)
  })

  it('should convert AST to Vue VNodes', () => {
    const ast = parser('# Hello')
    const vnodes = astToJSX(ast)
    expect(getVNodeType(vnodes)).toBe('h1')
    expect(extractTextContent(vnodes)).toBe('Hello')
  })
})

describe('Markdown component', () => {
  afterEach(() => {
    mock.restore()
  })

  it('should render markdown via component', async () => {
    const app = createSSRApp({
      render() {
        return h(Markdown, { children: '# Hello' })
      },
    })
    expect(await renderToString(app)).toBe('<h1 id="hello">Hello</h1>')
  })

  it('should convert null children to an empty string and render null', async () => {
    const app = createSSRApp({
      render() {
        return h(Markdown, { children: null })
      },
    })
    expect(await renderToString(app)).toBe('<!---->')
  })

  it('should merge additional props into wrapperProps', async () => {
    const app = createSSRApp({
      render() {
        return h(Markdown, {
          children: '# Hello\n\n## World',
          'data-testid': 'markdown-wrapper',
          id: 'test-id',
        })
      },
    })
    expect(await renderToString(app)).toBe(
      '<div data-testid="markdown-wrapper" id="test-id"><h1 id="hello">Hello</h1><h2 id="world">World</h2></div>'
    )
  })

  it('should pass options through to compiler', async () => {
    const app = createSSRApp({
      render() {
        return h(Markdown, {
          children: '# Hello',
          options: {
            overrides: {
              h1: { props: { class: 'custom-class' } },
            },
          },
        })
      },
    })
    expect(await renderToString(app)).toBe(
      '<h1 id="hello" class="custom-class">Hello</h1>'
    )
  })
})

describe('sanitizer', () => {
  it('should sanitize dangerous URLs', () => {
    const result = sanitizer('javascript:alert(1)')
    expect(result).toBeNull()
  })

  it('should allow safe URLs', () => {
    const result = sanitizer('https://example.com')
    expect(result).toBe('https://example.com')
  })

  it('should sanitize data URLs', () => {
    const result = sanitizer('data:text/html,<script>alert(1)</script>')
    expect(result).toBeNull()
  })
})

describe('blockquotes with alerts', () => {
  it('should handle alert blockquotes', () => {
    const result = compiler('> [!NOTE]\n> Something important')
    expect(getVNodeType(result)).toBe('blockquote')
    const classProp = getProp(result, 'class')
    expect(typeof classProp).toBe('string')
    expect(classProp as string).toContain('markdown-alert-note')
    const text = extractTextContent(result)
    expect(text).toBe('NOTESomething important')
    if (!isSingleVNode(result)) {
      throw new Error('Expected single VNode')
    }
    const vnode = result
    expect(Array.isArray(vnode.children)).toBe(true)
  })

  it('should keep an alert when the marker is followed by an ideographic space', () => {
    const result = compiler('> [!NOTE]　\n> body')
    expect(serialize(result)).toBe(
      '<blockquote><header>NOTE</header><p>body</p></blockquote>'
    )
    expect(getProp(result, 'class')).toBe('markdown-alert-note')
  })
})

describe('frontmatter', () => {
  it('should preserve frontmatter when option is set', () => {
    const result = compiler('---\ntitle: Test\n---\n\nContent', {
      preserveFrontmatter: true,
    })
    expect(getVNodeType(result)).toBe('div')
    const text = extractTextContent(result)
    expect(text).toContain('title: Test')
    expect(text).toContain('Content')
    if (!isSingleVNode(result)) {
      throw new Error('Expected single VNode')
    }
    const vnode = result
    const preElement = findByTag(vnode, 'pre')
    expect(serialize(preElement)).toBe('<pre>---\ntitle: Test\n---</pre>')
  })

  it('should not preserve frontmatter by default', () => {
    const result = compiler('---\ntitle: Test\n---\n\nContent')
    const text = extractTextContent(result)
    expect(text).not.toContain('title: Test')
    expect(text).toBe('Content')
  })
})

describe('GFM task lists', () => {
  it('should handle unchecked task items', () => {
    const result = compiler('- [ ] Task 1')
    expect(getVNodeType(result)).toBe('ul')
    const text = extractTextContent(result)
    expect(text).toBe(' Task 1')
    if (!isSingleVNode(result)) {
      throw new Error('Expected single VNode')
    }
    const vnode = result
    expect(Array.isArray(vnode.children)).toBe(true)
    const li = vnodeChildAt(vnode, 0)
    if (li) {
      expect(getVNodeType(li)).toBe('li')
      const checkbox = vnodeChildAt(li, 0)
      if (checkbox) {
        expect(getVNodeType(checkbox)).toBe('input')
        expect(getProp(checkbox, 'type')).toBe('checkbox')
        expect(getProp(checkbox, 'checked')).toBe(false)
      }
    }
  })

  it('should handle checked task items', () => {
    const result = compiler('- [x] Task 1')
    expect(getVNodeType(result)).toBe('ul')
    const text = extractTextContent(result)
    expect(text).toBe(' Task 1')
    if (!isSingleVNode(result)) {
      throw new Error('Expected single VNode')
    }
    const vnode = result
    expect(Array.isArray(vnode.children)).toBe(true)
    const li = vnodeChildAt(vnode, 0)
    expect(getVNodeType(li)).toBe('li')
    const checkbox = li ? vnodeChildAt(li, 0) : undefined
    expect(getVNodeType(checkbox)).toBe('input')
    expect(getProp(checkbox, 'type')).toBe('checkbox')
    expect(getProp(checkbox, 'checked')).toBe(true)
  })

  it('keeps adjacent lists distinct after Markdown serialization', () => {
    expect(serialize(compiler(normalizeMarkdown('- a\n\n* b')))).toBe(
      '<div><ul><li>a</li></ul><ul><li>b</li></ul></div>'
    )
  })

  it('keeps a marker as text unless whitespace and content follow it', () => {
    expect(
      serialize(compiler('- [x]foo\n- [ ] \n- [x] baz'))
    ).toMatchInlineSnapshot(
      `"<ul><li>[x]foo</li><li>[ ]</li><li><input></input> baz</li></ul>"`
    )
  })

  it('keeps a content tab inside a quote or list item, and drops a code span continuation line indent', () => {
    expect(
      serialize(compiler('> ```\n> a\tb\n> ```\n\n- `a\tb`\n\n``a\n b``'))
    ).toBe(
      '<div><blockquote><pre><code>a\tb</code></pre></blockquote><ul><li><code>a\tb</code></li></ul><p><code>a b</code></p></div>'
    )
  })

  it('reads a tab in a quote or list item as whitespace around a link title, a closing heading sequence, and a soft break, and as content in indented code', () => {
    expect(
      serialize(
        compiler('> [a](/u\t"t")\n\n- # x #\t\n\n> a\t\n> b\n\n>     -\tfoo')
      )
    ).toBe(
      '<div><blockquote><p><a>a</a></p></blockquote><ul><li><h1>x</h1></li></ul><blockquote><p>a\nb</p></blockquote><blockquote><pre><code>-\tfoo</code></pre></blockquote></div>'
    )
  })

  it('keeps the rest of a marker line as text, never a block', () => {
    expect(
      serialize(compiler('- [x] # heading\n- [x] > quote'))
    ).toMatchInlineSnapshot(
      `"<ul><li><input></input> # heading</li><li><input></input> &gt; quote</li></ul>"`
    )
  })
})

describe('code blocks with attributes', () => {
  it('should handle code blocks with custom attributes', () => {
    const result = compiler('```js data-line="1"\ncode\n```')
    expect(getVNodeType(result)).toBe('pre')
    const codeElement = isSingleVNode(result)
      ? vnodeChildAt(result, 0)
      : undefined
    expect(getVNodeType(codeElement)).toBe('code')
    const dataLine = getProp(codeElement, 'data-line')
    expect(dataLine).toBe('1')
    expect(extractTextContent(result)).toBe('code')
  })
})

describe('HTML blocks', () => {
  it('should filter dangerous HTML tags by wrapping in span when tagfilter is enabled', () => {
    const result = compiler('<script>alert("xss")</script>', {
      tagfilter: true,
    })
    expect(getVNodeType(result)).toBe('span')
    expect(extractTextContent(result)).toBe('<script>alert("xss")</script>')
  })

  it('should process markdown within HTML blocks', () => {
    const result = compiler('<div>**Bold** text</div>')
    expect(getVNodeType(result)).toBe('div')
    const text = extractTextContent(result)
    expect(text).toBe('Bold text')
  })

  it('should handle HTML blocks with verbatim', () => {
    const result = compiler('<pre>code here</pre>')
    expect(getVNodeType(result)).toBe('pre')
    const text = extractTextContent(result)
    expect(text).toBe('code here')
  })

  it('should handle self-closing HTML tags', () => {
    const result = compiler('<br />')
    expect(getVNodeType(result)).toBe('br')
  })

  it('should filter dangerous self-closing tags by wrapping in span when tagfilter is enabled', () => {
    const result = compiler('<script />', { tagfilter: true })
    expect(getVNodeType(result)).toBe('span')
    const text = extractTextContent(result)
    expect(text).toContain('<script')
  })

  it('should format filtered tag attributes with boolean values', () => {
    const result = compiler('<iframe src="test" allowfullscreen />', {
      tagfilter: true,
    })
    expect(getVNodeType(result)).toBe('span')
    const text = extractTextContent(result)
    expect(text).toContain('allowfullscreen')
    expect(text).toContain('src="test"')
  })

  it('should handle HTML blocks with pre tags using innerHTML, whose raw body keeps its stray closer as React does and a browser ignores', () => {
    const result = compiler('<div><pre>code\nhere</pre>text</div>')
    expect(getVNodeType(result)).toBe('div')
    expect(getProp(result, 'innerHTML')).toBe('<pre>code\nhere</pre>text</div>')
  })

  it('should handle self-closing tag regex match with attributes', () => {
    const result = compiler('<div class="test"></div>')
    expect(getVNodeType(result)).toBe('div')
    expect(getProp(result, 'class')).toBe('test')
  })

  it.each([
    ['x<span></span></span', '<span>x<span></span>&lt;/span</span>'],
    ['x<div></div></div', '<span>x<div></div>&lt;/div</span>'],
    ['x<Foo></Foo></Foo', '<span>x<Foo></Foo>&lt;/Foo</span>'],
  ])('leaves the second closer of %j as text', (input, expected) => {
    expect(serialize(compiler(input))).toBe(expected)
  })

  it.each([
    '<!--@/>',
    '<!A[@e>',
  ])('renders %j as a raw block, which writes no markup', markup => {
    expect(serialize(compiler(markup, { forceBlock: true }))).toBe('')
  })

  it('renders the children of a stored block with its private fields dropped', () => {
    expect(
      serialize(
        astToJSX(storedAST('<div>\n  <div/>\n  <span>content</span>\n</div>'))
      )
    ).toBe('<div><div></div><p><span>content</span></p></div>')
  })
})

describe('headings with all levels', () => {
  it('should render h3 headings', () => {
    const result = compiler('### Hello')
    expect(getVNodeType(result)).toBe('h3')
    expect(extractTextContent(result)).toBe('Hello')
  })

  it('should render h4 headings', () => {
    const result = compiler('#### Hello')
    expect(getVNodeType(result)).toBe('h4')
    expect(extractTextContent(result)).toBe('Hello')
  })

  it('should render h5 headings', () => {
    const result = compiler('##### Hello')
    expect(getVNodeType(result)).toBe('h5')
    expect(extractTextContent(result)).toBe('Hello')
  })

  it('should render h6 headings', () => {
    const result = compiler('###### Hello')
    expect(getVNodeType(result)).toBe('h6')
    expect(extractTextContent(result)).toBe('Hello')
  })
})

describe('URL encoding', () => {
  it('should preserve percent-encoded sequences in URLs', () => {
    const result = compiler('[Link](http://example.com/path%20with%20spaces)')
    const href = getProp(result, 'href')
    expect(href).toBe('http://example.com/path%20with%20spaces')
  })
})

describe('options.wrapper', () => {
  it('should use custom wrapper element', () => {
    const result = compiler('# Hello\n\n## World', { wrapper: 'article' })
    expect(getVNodeType(result)).toBe('article')
    const text = extractTextContent(result)
    expect(text).toBe('HelloWorld')
  })

  it('should return unwrapped result when wrapper is null', () => {
    const result = compiler('# Hello', { wrapper: null })
    expect(getVNodeType(result)).toBe('h1')
    expect(extractTextContent(result)).toBe('Hello')
  })
})

describe('options.forceWrapper', () => {
  it('should force wrapper even with single child', () => {
    const result = compiler('Hello', { wrapper: 'div', forceWrapper: true })
    expect(getVNodeType(result)).toBe('div')
    const text = extractTextContent(result)
    expect(text).toBe('Hello')
  })
})

describe('options.renderRule', () => {
  it('should allow custom rendering rules', () => {
    const result = compiler('# Hello', {
      renderRule: (next, node) => {
        if (node.type === RuleType.heading) {
          return h('h1', { class: 'custom' }, 'Custom Heading')
        }
        return next()
      },
    })
    expect(getVNodeType(result)).toBe('h1')
    const text = extractTextContent(result)
    expect(text).toBe('Custom Heading')
    expect(getProp(result, 'class')).toBe('custom')
  })
})

describe('options.overrides with props', () => {
  it('should apply props from overrides', () => {
    const result = compiler('# Hello', {
      overrides: {
        h1: { props: { class: 'custom-class', id: 'custom-id' } },
      },
    })
    expect(getProp(result, 'class')).toBe('custom-class')
    expect(getProp(result, 'id')).toBe('custom-id')
  })

  it('#248 should apply mixed-case mid-string HTML tag overrides', () => {
    const CustomDiv = (props: Record<string, unknown>) =>
      h('section', { ...props, class: 'custom-mixed' })
    const result = compiler('<dIV>hello</dIV>', {
      overrides: { div: CustomDiv },
    })
    if (!isSingleVNode(result)) {
      throw new Error('Expected single VNode')
    }
    expect(result.type).toBe(CustomDiv)
    expect(extractTextContent(result)).toBe('hello')
  })
})

describe('nested lists', () => {
  it('should handle nested unordered lists', () => {
    const result = compiler('- Item 1\n  - Nested 1\n  - Nested 2')
    expect(getVNodeType(result)).toBe('ul')
    const text = extractTextContent(result)
    expect(text).toBe('Item 1Nested 1Nested 2')
    if (!isSingleVNode(result)) {
      throw new Error('Expected single VNode')
    }
    const vnode = result
    expect(Array.isArray(vnode.children)).toBe(true)
    const firstLi = vnodeChildAt(vnode, 0)
    expect(getVNodeType(firstLi)).toBe('li')
    expect(firstLi && Array.isArray(firstLi.children)).toBe(true)
    const nestedUl = firstLi ? findByTag(firstLi, 'ul') : undefined
    expect(serialize(nestedUl)).toBe(
      '<ul><li>Nested 1</li><li>Nested 2</li></ul>'
    )
  })

  it('should handle nested ordered lists', () => {
    const result = compiler('1. Item 1\n   1. Nested 1\n   2. Nested 2')
    expect(getVNodeType(result)).toBe('ol')
    const text = extractTextContent(result)
    expect(text).toBe('Item 1Nested 1Nested 2')
    if (!isSingleVNode(result)) {
      throw new Error('Expected single VNode')
    }
    const vnode = result
    expect(Array.isArray(vnode.children)).toBe(true)
    const firstLi = vnodeChildAt(vnode, 0)
    expect(getVNodeType(firstLi)).toBe('li')
    const nestedOl = firstLi ? findByTag(firstLi, 'ol') : undefined
    expect(serialize(nestedOl)).toBe(
      '<ol><li>Nested 1</li><li>Nested 2</li></ol>'
    )
  })
})

describe('tables with alignment', () => {
  it('should handle table alignment', () => {
    const result = compiler(
      '| Left | Center | Right |\n|:-----|:------:|------:|\n| L    |   C    |     R |'
    )
    expect(getVNodeType(result)).toBe('table')
    const text = extractTextContent(result)
    expect(text).toBe('LeftCenterRightLCR')
    if (!isSingleVNode(result)) {
      throw new Error('Expected single VNode')
    }
    const vnode = result
    const thead = vnodeChildAt(vnode, 0)
    const tbody = vnodeChildAt(vnode, 1)
    expect(getVNodeType(thead)).toBe('thead')
    expect(getVNodeType(tbody)).toBe('tbody')
    expect(tbody && Array.isArray(tbody.children)).toBe(true)
  })
})

describe('links without target', () => {
  it('should handle links with null target', () => {
    const result = compiler('[Link]()')
    expect(getVNodeType(result)).toBe('a')
    const text = extractTextContent(result)
    expect(text).toBe('Link')
    expect(getProp(result, 'href')).toBe('')
  })
})

describe('images with various attributes', () => {
  it('should leave an image with empty alt undefined rather than an empty string', () => {
    const result = compiler('![](image.png)')
    expect(getVNodeType(result)).toBe('img')
    if (
      result &&
      typeof result === 'object' &&
      !Array.isArray(result) &&
      result.props &&
      typeof result.props === 'object'
    ) {
      const props = result.props as Record<string, unknown>
      expect(props.alt).toBeUndefined()
    }
  })
})

describe('text formatting combinations', () => {
  it('should handle bold and italic together', () => {
    const result = compiler('***bold italic***')
    const text = extractTextContent(result)
    expect(text).toBe('bold italic')
  })

  it('should handle strikethrough', () => {
    const result = compiler('~~deleted~~')
    const text = extractTextContent(result)
    expect(text).toBe('deleted')
  })
})

describe('URL encoding edge cases', () => {
  it('should encode Unicode characters in URLs', () => {
    const result = compiler('[Link](http://example.com/测试)')
    const href = getProp(result, 'href')
    expect(typeof href).toBe('string')
    expect(href as string).toContain('%')
  })

  it('should encode non-BMP characters in internationalized URLs', () => {
    const result = compiler(
      '[Author post](https://例え.テスト/著者/𠮷田/投稿-🚀)'
    )
    expect(getProp(result, 'href')).toBe(
      'https://%E4%BE%8B%E3%81%88.%E3%83%86%E3%82%B9%E3%83%88/%E8%91%97%E8%80%85/%F0%A0%AE%B7%E7%94%B0/%E6%8A%95%E7%A8%BF-%F0%9F%9A%80'
    )
  })

  it('should handle URLs with existing percent encoding', () => {
    const result = compiler('[Link](http://example.com/path%5Cfile)')
    const href = getProp(result, 'href')
    expect(href).toBe('http://example.com/path%5Cfile')
  })

  it('should preserve valid percent-encoded sequences', () => {
    const result = compiler('[Link](http://example.com/path%41%42%43)')
    const href = getProp(result, 'href')
    expect(href).toBe('http://example.com/path%41%42%43')
  })
})

describe('HTML block processing', () => {
  it('should handle Type 1 blocks with and without tagfilter', () => {
    const result1 = compiler('<pre>code here</pre>')
    expect(getVNodeType(result1 as VNode)).toBe('pre')
    expect(extractTextContent(result1)).toBe('code here')
    const result2 = compiler('<pre>code here</pre>', { tagfilter: true })
    expect(getVNodeType(result2 as VNode)).toBe('pre')
    expect(extractTextContent(result2)).toBe('code here')
  })

  it('should handle HTML blocks with pre tags', () => {
    const result1 = compiler('<div><pre>code</pre></div>')
    expect(getVNodeType(result1 as VNode)).toBe('div')
    expect(getProp(result1, 'innerHTML')).toBe('<pre>code</pre></div>')
    const result2 = compiler('<div><pre>code</pre></div>', { tagfilter: true })
    expect(getVNodeType(result2 as VNode)).toBe('div')
    expect(getProp(result2, 'innerHTML')).toBe('<pre>code</pre></div>')
  })

  it('should process markdown within HTML blocks', () => {
    const result1 = compiler('<div>**bold** text</div>')
    expect(getVNodeType(result1 as VNode)).toBe('div')
    expect(extractTextContent(result1)).toBe('bold text')
    const vnode1 = result1 as VNode
    expect(Array.isArray(vnode1.children)).toBe(true)
    const strongElement = findByTag(vnode1, 'strong')
    expect(serialize(strongElement)).toBe('<strong>bold</strong>')
    expect(getVNodeType(strongElement)).toBe('strong')
    expect(extractTextContent(strongElement)).toBe('bold')
    const result2 = compiler('<div><p>paragraph</p></div>')
    expect(getVNodeType(result2 as VNode)).toBe('div')
    expect(extractTextContent(result2)).toBe('paragraph')
  })

  it('should handle HTML blocks with empty or whitespace-only content', () => {
    const result1 = compiler('<div><p></p></div>')
    expect(getVNodeType(result1 as VNode)).toBe('div')
    expect(extractTextContent(result1).trim()).toBe('')
    const result2 = compiler('<div>   </div>')
    expect(getVNodeType(result2 as VNode)).toBe('div')
    expect(extractTextContent(result2).trim()).toBe('')
  })

  it('should handle HTML blocks with text and nested HTML', () => {
    const result1 = compiler('<div>text content</div>')
    expect(getVNodeType(result1 as VNode)).toBe('div')
    expect(extractTextContent(result1)).toBe('text content')
    const result2 = compiler('<div><div>nested</div></div>')
    expect(getVNodeType(result2 as VNode)).toBe('div')
    expect(extractTextContent(result2)).toBe('nested')
  })

  it('should handle HTML blocks with comments and nested structures', () => {
    const result1 = compiler('<div><!-- comment --></div>')
    expect(getVNodeType(result1 as VNode)).toBe('div')
    expect(extractTextContent(result1)).toBe('')
    const result2 = compiler('<div><div>inner</div>outer</div>')
    expect(getVNodeType(result2 as VNode)).toBe('div')
    expect(extractTextContent(result2)).toBe('innerouter')
  })
})

describe('HTML block edge cases', () => {
  it('should combine HTML blocks with following paragraphs', () => {
    const result = compiler('<pre>code</pre>\nparagraph')
    expect(getVNodeType(result)).toBe('div')
    const text = extractTextContent(result)
    expect(text).toBe('codeparagraph')
  })
})

describe('hHelper edge cases', () => {
  it('should handle HTML content in props', () => {
    const result = compiler('# Hello', {
      overrides: {
        h1: {
          props: {
            'data-html': '<span>test</span>',
          },
        },
      },
    })
    const dataHtmlProp = getProp(result, 'data-html')
    expect(dataHtmlProp).toBe('<span>test</span>')
  })

  it('should handle HTML content in props with uppercase tag', () => {
    const result = compiler('# Hello', {
      overrides: {
        h1: {
          props: {
            'data-html': '<DIV>test</DIV>',
          },
        },
      },
    })
    const dataHtmlProp = getProp(result, 'data-html')
    expect(dataHtmlProp).toBe('<DIV>test</DIV>')
  })

  it('should merge class names correctly', () => {
    const result = compiler('# Hello', {
      overrides: {
        h1: {
          props: {
            class: 'override-class',
          },
        },
      },
    })
    expect(getProp(result, 'class')).toBe('override-class')
  })

  it('should handle innerHTML prop when not overridden', () => {
    const result = compiler('<div>content</div>')
    expect(getVNodeType(result)).toBe('div')
    const text = extractTextContent(result)
    expect(text).toBe('content')
  })

  it('should not set innerHTML when override has innerHTML', () => {
    const result = compiler('<div>original</div>', {
      overrides: {
        div: {
          props: {
            innerHTML: 'override',
          },
        },
      },
    })
    const innerHtml = getProp(result, 'innerHTML')
    expect(innerHtml).toBe('override')
  })
})

describe('renderRule edge cases', () => {
  it('should handle renderRule returning null', () => {
    const result = compiler('# Hello', {
      renderRule: () => null,
    })
    expect(result).toBeNull()
  })

  it('should handle renderRule with custom renderChildren', () => {
    const result = compiler('# Hello', {
      renderRule: (next, node, _renderChildren) => {
        if (node.type === RuleType.heading) {
          return h('h1', {}, 'Custom')
        }
        return next()
      },
    })
    expect(extractTextContent(result)).toBe('Custom')
  })
})

describe('createElement override', () => {
  it('should use custom createElement function', () => {
    const result = compiler('# Hello\n\n## World', {
      wrapper: 'article',
    })
    expect(getVNodeType(result)).toBe('article')
  })
})

describe('error handling', () => {
  it('should throw error, and fail type-checking, for invalid overrides type', () => {
    expect(() => {
      // @ts-expect-error -- negative-behavior test: invalid overrides option must throw
      compiler('# Hello', { overrides: 'invalid' })
    }).toThrow('options.overrides')
  })

  it('should throw error, and fail type-checking, for invalid overrides array', () => {
    expect(() => {
      // @ts-expect-error -- negative-behavior test: invalid overrides option must throw
      compiler('# Hello', { overrides: [] })
    }).toThrow('options.overrides')
  })
})

describe('renderer edge cases', () => {
  it('should handle a single VNode from renderRule, since arrays are handled internally', () => {
    const result = compiler('# Hello', {
      renderRule: (next, node, _renderChildren, state) => {
        if (node.type === RuleType.heading) {
          return h('h1', { key: state.key }, 'First')
        }
        return next()
      },
    })
    expect(getVNodeType(result)).toBe('h1')
    const text = extractTextContent(result)
    expect(text).toBe('First')
  })

  it('should concatenate consecutive string outputs, preserving the space', () => {
    const result = compiler('text1 text2', {
      renderRule: (next, node) => {
        if (node.type === RuleType.text) {
          return (node as MarkdownToJSX.TextNode).text
        }
        return next()
      },
    })
    const text = extractTextContent(result)
    expect(text).toBe('text1 text2')
  })

  it('should handle multiple nodes from renderRule', () => {
    const result = compiler('# Hello\n\n## World', {
      renderRule: (next, node, _renderChildren, state) => {
        if (
          node.type === RuleType.heading &&
          (node as MarkdownToJSX.HeadingNode).level === 1
        ) {
          return h('h1', { key: state.key }, 'First')
        }
        return next()
      },
    })
    expect(getVNodeType(result)).toBe('div')
    const text = extractTextContent(result)
    expect(text).toBe('FirstWorld')
  })
})

describe('MarkdownProvider (provide/inject)', () => {
  it('propagates options through provide/inject and renders default slot content', async () => {
    const app = createSSRApp({
      render() {
        return h(
          MarkdownProvider,
          {
            options: {
              overrides: {
                h1: { props: { class: 'ctx-heading' } },
              },
            },
          },
          {
            default: () =>
              h(Markdown, { class: 'wrap' }, { default: () => '# Hello' }),
          }
        )
      },
    })
    expect(typeof MarkdownOptionsKey).toBe('symbol')
    expect(await renderToString(app)).toBe(
      '<!--[--><h1 id="hello" class="ctx-heading">Hello</h1><!--]-->'
    )
  })

  it('merges context and local overrides and forwards attrs to wrapperProps', async () => {
    const app = createSSRApp({
      render() {
        return h(
          MarkdownProvider,
          {
            options: {
              forceWrapper: true,
              overrides: {
                em: { props: { class: 'ctx-em' } },
              },
            },
          },
          {
            default: () =>
              h(
                Markdown,
                {
                  class: 'local-wrap',
                  options: {
                    overrides: {
                      strong: { props: { class: 'local-strong' } },
                    },
                  },
                },
                { default: () => '*a* **b**' }
              ),
          }
        )
      },
    })
    expect(await renderToString(app)).toBe(
      '<!--[--><span class="local-wrap"><em class="ctx-em">a</em> <strong class="local-strong">b</strong></span><!--]-->'
    )
  })
})

describe('regression #881 - trailing text after a nested HTML element', () => {
  it('text line after a nested block element is preserved', () => {
    expect(
      serialize(compiler('<details>\n<summary>a</summary>\nx\n</details>'))
    ).toMatchInlineSnapshot(`"<details><summary>a</summary> x </details>"`)
  })

  it('text line after a nested paragraph is preserved', () => {
    expect(
      serialize(compiler('<div>\n<p>a</p>\nx\n</div>'))
    ).toMatchInlineSnapshot(`"<div><p>a</p> x </div>"`)
  })

  it('markdown in the trailing text line is processed', () => {
    expect(
      serialize(
        compiler('<details>\n<summary>a</summary>\n**bold** text\n</details>')
      )
    ).toMatchInlineSnapshot(
      `"<details><summary>a</summary><strong>bold</strong> text </details>"`
    )
  })

  it('text line between nested paragraphs is preserved', () => {
    expect(
      serialize(compiler('<div>\n<p>a</p>\nx\n<p>b</p>\n</div>'))
    ).toMatchInlineSnapshot(`"<div><p>a</p> x <p>b</p></div>"`)
  })

  it('text after the element own closing tag renders as a sibling of the span div, wrapped in the multi-root container Vue builds', () => {
    expect(
      serialize(compiler('<div>\n<span>a</span>\n</div>\ntail'))
    ).toMatchInlineSnapshot(`"<div><div><span>a</span></div> tail</div>"`)
  })

  it('regression #927 - text after a closing tag is kept when the next line starts an HTML block', () => {
    expect(
      serialize(compiler('<p>A</p>T\n<ul><li>x</li></ul>'))
    ).toMatchInlineSnapshot(`"<div><p>A</p>T <ul><li>x</li></ul></div>"`)
  })

  it('never injects dangerous raw HTML attributes, because Vue injects verbatim blocks via innerHTML with no framework backstop and parser-level stripping is the only defense', () => {
    const dump = (s: string) => JSON.stringify(compiler(s))
    expect(dump('<div><img onerror=alert(1)></div>')).not.toContain('onerror')
    expect(dump('<pre onclick=alert(1)>code</pre>')).not.toContain('onclick')
    const urls = dump(
      '<div onclick="alert(1)"><a href="javascript:x">y</a></div>'
    )
    expect(urls).not.toContain('onclick')
    expect(urls).not.toContain('javascript:')
  })
})

describe('unique heading IDs (#857)', () => {
  function collectIds(vnode: VNode | VNode[] | null): string[] {
    const ids: string[] = []
    const walk = (node: VNode | VNode[] | null | undefined) => {
      if (node == null) {
        return
      }
      if (Array.isArray(node)) {
        for (const child of node) {
          walk(child)
        }
        return
      }
      const id = getProp(node, 'id')
      if (typeof id === 'string') {
        ids.push(id)
      }
      const kids = node.children
      if (Array.isArray(kids)) {
        for (const child of kids) {
          if (isVNode(child)) {
            walk(child)
          }
        }
      } else if (kids && typeof kids === 'object') {
        walk(kids as unknown as VNode)
      }
    }
    walk(vnode)
    return ids
  }

  it('suffixes duplicate heading ids in rendered output', () => {
    expect(
      collectIds(
        compiler(`# Foo

# Bar

## Foo`)
      )
    ).toEqual(['foo', 'bar', 'foo-1'])
  })

  it('slugs headings from inline text content, not raw source', () => {
    expect(collectIds(compiler('## [text](https://e.com)'))).toEqual(['text'])
  })

  it('folds accented Latin letters and ß into the heading id', () => {
    expect(collectIds(compiler('# Öl Straße\n\n# Łódź'))).toEqual([
      'ol-strasse',
      'lodz',
    ])
  })

  it.each([
    '# !!!',
    '# `]`',
  ])('omits the id of %j, a heading with an empty slug', input => {
    expect(collectIds(compiler(input))).toEqual([])
  })

  it('omits the id of a heading whose slug is only whitespace', () => {
    expect(collectIds(compiler('# Hi', { slugify: () => ' ' }))).toEqual([])
  })
})

describe('destination entity decode before sanitize', () => {
  function firstAttr(vnode: VNode | VNode[] | null, prop: string): unknown {
    if (vnode === null) {
      return
    }
    if (Array.isArray(vnode)) {
      for (const child of vnode) {
        const found = firstAttr(child, prop)
        if (found !== undefined) {
          return found
        }
      }
      return
    }
    const value = getProp(vnode, prop)
    if (value !== undefined) {
      return value
    }
    const kids = vnode.children
    if (Array.isArray(kids)) {
      for (const child of kids) {
        if (isVNode(child)) {
          const found = firstAttr(child, prop)
          if (found !== undefined) {
            return found
          }
        }
      }
    } else if (kids && typeof kids === 'object') {
      return firstAttr(kids as unknown as VNode, prop)
    }
  }

  const firstSrcOrHref = (el: unknown) =>
    treeProps(el).find(
      ([name, value]) =>
        (name === 'href' || name === 'src') && value !== undefined
    )?.[1]

  const metaProps = (md: string) =>
    treeProps(compiler(md, { tagfilter: false })).filter(
      ([name]) => name !== 'key'
    )

  it('percent-encodes a control character in an image src as in a link href', () => {
    expect(firstSrcOrHref(compiler('![x](java\u0001script:alert(1))'))).toBe(
      'java%01script:alert(1)'
    )
    expect(firstSrcOrHref(compiler('![x](java&#1;script:alert(1))'))).toBe(
      'java%01script:alert(1)'
    )
    expect(firstSrcOrHref(compiler('[x](java\u0001script:alert(1))'))).toBe(
      'java%01script:alert(1)'
    )
  })

  it.each([
    ['tab in an angle-bracket destination', '![x](<java\tscript:alert(1)>)'],
    ['tab entity', '![x](java&#9;script:alert(1))'],
    ['newline entity', '![x](java&#10;script:alert(1))'],
    ['percent tab, mixed case', '![x](JaVa%09ScRiPt:alert(1))'],
    ['percent control character', '![x](java%01script:alert(1))'],
    ['percent letter', '![x](java%73cript:alert(1))'],
  ])('drops an image src whose stripped form is a dangerous scheme: %s', (_, input) => {
    expect(firstSrcOrHref(compiler(input))).toBeUndefined()
  })

  it('keeps and encodes a safe image src', () => {
    expect(firstSrcOrHref(compiler('![x](https://a.b/c.png)'))).toBe(
      'https://a.b/c.png'
    )
    expect(firstSrcOrHref(compiler('![x](<a b.png>)'))).toBe('a%20b.png')
  })

  it.each([
    ['0;url=javascript:alert(1)'],
    ['0;URL=javascript:alert(1)'],
    ["0; url = 'javascript:alert(1)'"],
    ['0;url=&#106;avascript:alert(1)'],
    ['0;url=java%73cript:alert(1)'],
    ['0;url=data:text/html,x'],
    ['0;javascript:alert(1)'],
  ])('strips a meta refresh content whose URL is dangerous: %s', content => {
    expect(
      metaProps(`<meta http-equiv="refresh" content="${content}">`)
    ).toEqual([['http-equiv', 'refresh']])
  })

  it('keeps a meta refresh content whose URL is safe', () => {
    expect(
      metaProps('<meta http-equiv="refresh" content="0;url=https://x.y">')
    ).toEqual([
      ['http-equiv', 'refresh'],
      ['content', '0;url=https://x.y'],
    ])
  })

  it('drops entity-obfuscated javascript: href and src', () => {
    expect(firstAttr(compiler('[x](&#106;avascript:alert(1))'), 'href')).toBe(
      undefined
    )
    expect(firstAttr(compiler('![x](&#106;avascript:alert(1))'), 'src')).toBe(
      undefined
    )
  })

  it('re-sanitizes direct astToJSX link targets before href encoding', () => {
    expect(
      firstAttr(
        astToJSX([
          {
            type: RuleType.link,
            target: 'javascript:alert(1)',
            children: [{ type: RuleType.text, text: 'x' }],
          },
        ]),
        'href'
      )
    ).toBeUndefined()
  })
})

describe('inline Type 1 content with tagfilter off', () => {
  it('preserves single-line script content including forceInline', () => {
    expect(
      serialize(compiler('<script>x</script>', { tagfilter: false }))
    ).toBe('<script>x</script>')
    expect(
      serialize(
        compiler('<script>x</script>', { tagfilter: false, forceInline: true })
      )
    ).toBe('<script>x</script>')
  })

  it('writes a textarea body, markup and references included, as written, which a browser shows as text', async () => {
    expect(
      await ssr('<textarea><b>x</b> &amp;</textarea>', { tagfilter: false })
    ).toBe('<textarea><b>x</b> &amp;</textarea>')
  })

  it('writes the body of a textarea written in capitals', async () => {
    expect(
      await ssr('<TEXTAREA>a &lt; b</TEXTAREA>', { tagfilter: false })
    ).toBe('<TEXTAREA>a &lt; b</TEXTAREA>')
  })
})

describe('component-like HTML blank-line nesting (#870)', () => {
  it('keeps blank-line content inside a PascalCase component', () => {
    expect(
      serialize(
        compiler(`<MyComponent>
## My header

Some paragraph
</MyComponent>`)
      )
    ).toMatchInlineSnapshot(
      `"<MyComponent><h2>My header</h2><p>Some paragraph</p></MyComponent>"`
    )
  })
})

describe('tagfilter escapes dangerous tags by default', () => {
  it('escapes script with default options via compiler()', () => {
    expect(serialize(compiler('<script>alert(1)</script>'))).toBe(
      '<span>&lt;script&gt;alert(1)&lt;/script&gt;</span>'
    )
  })

  it('escapes iframe with default options via compiler()', () => {
    expect(serialize(compiler('<iframe src="evil.com"></iframe>'))).toBe(
      '<span>&lt;iframe src="evil.com"&gt;&lt;/iframe&gt;</span>'
    )
  })

  it('escapes dangerous tags by default via astToJSX(), as compiler() does (regression: the render-time tag filter defaulted off)', () => {
    expect(serialize(astToJSX(parser('<script>alert(1)</script>')))).toBe(
      '<span>&lt;script&gt;alert(1)&lt;/script&gt;</span>'
    )
  })

  it('keeps allowed nested tags live inside a filtered parent', () => {
    expect(
      serialize(compiler('<iframe>hi <em>x</em></iframe>', { tagfilter: true }))
    ).toBe('<span>&lt;iframe&gt;hi <em>x</em>&lt;/iframe&gt;</span>')
  })

  it('passes dangerous tags through only when tagfilter is explicitly disabled', () => {
    expect(
      serialize(compiler('<script>\nx\n</script>', { tagfilter: false }))
    ).toBe('<script>x</script>')
  })

  it.each([
    [
      'base',
      '<base href="https://evil.example/">',
      '<span>&lt;base href="https://evil.example/"&gt;</span>',
    ],
    [
      'meta',
      '<meta http-equiv="refresh" content="0;url=https://evil.example">',
      '<span>&lt;meta http-equiv="refresh" content="0;url=https://evil.example"&gt;</span>',
    ],
    [
      'link',
      '<link rel="stylesheet" href="https://evil.example/x.css">',
      '<span>&lt;link rel="stylesheet" href="https://evil.example/x.css"&gt;</span>',
    ],
    [
      'body',
      '<body style="display:none">',
      '<span>&lt;body style="display:none"&gt;</span>',
    ],
    ['html', '<html dir="rtl">', '<span>&lt;html dir="rtl"&gt;</span>'],
    [
      'self-closed meta',
      '<meta charset="utf-8" />',
      '<span>&lt;meta charset="utf-8" /&gt;</span>',
    ],
    ['self-closed title', '<title />', '<span>&lt;title /&gt;</span>'],
  ])('tagfilter escapes %s, which changes the whole page (relative URL base, redirect, stylesheet, body or root attributes), as block and inline text without a synthesized closer and with the author slash kept', (_tag, source, block) => {
    expect(serialize(compiler(source, { forceBlock: true }))).toBe(block)
    expect(serialize(compiler(`a ${source} b`))).toBe(
      `<span>a ${block} b</span>`
    )
  })

  it('tagfilter keeps a closer the author wrote for a void tag, and adds none when the author wrote none', () => {
    expect(serialize(compiler('<base href=x></base>'))).toBe(
      '<span><span>&lt;base href=x&gt;</span><span>&lt;/base&gt;</span></span>'
    )
    expect(serialize(compiler('<base href=x>', { forceBlock: true }))).toBe(
      '<span>&lt;base href=x&gt;</span>'
    )
    expect(
      serialize(
        astToJSX([
          {
            type: RuleType.htmlBlock,
            tag: 'base',
            attrs: { href: 'x' },
            children: [],
          },
        ])
      )
    ).toBe('<span>&lt;base href="x"&gt;</span>')
  })

  it('should escape all filtered tags, the void ones with their text after them', () => {
    for (const tag of [
      'title',
      'textarea',
      'style',
      'xmp',
      'iframe',
      'noembed',
      'noframes',
      'script',
      'plaintext',
      'body',
      'html',
    ]) {
      expect(
        serialize(compiler(`<${tag}>content</${tag}>`, { tagfilter: true }))
      ).toBe(`<span>&lt;${tag}&gt;content&lt;/${tag}&gt;</span>`)
    }
    for (const tag of ['base', 'link', 'meta']) {
      expect(
        serialize(compiler(`<${tag}>content</${tag}>`, { tagfilter: true }))
      ).toBe(
        `<span><span>&lt;${tag}&gt;</span>content<span>&lt;/${tag}&gt;</span></span>`
      )
    }
  })

  describe('tagfilter honors an override that renames the tag', () => {
    const Link = defineComponent({ render: () => h('a') })

    it('renders a registered component named like a filtered tag, block and inline', () => {
      const block = compiler('<Link href="/docs" />', {
        forceBlock: true,
        overrides: { Link },
      }) as VNode
      expect(block.type).toBe(Link)
      const inline = compiler('a <Link href="/docs" /> b', {
        overrides: { Link },
      }) as VNode
      expect(
        (inline.children as unknown[]).map(kid =>
          typeof kid === 'string' ? kid : (kid as VNode).type
        )
      ).toEqual(['a ', Link, ' b'])
    })

    it('keeps an unregistered tag named like a filtered tag as inert text, since a browser reads it as the filtered tag', () => {
      expect(
        serialize(compiler('<Link href="/docs" />', { forceBlock: true }))
      ).toBe('<span>&lt;Link href="/docs" /&gt;</span>')
      expect(serialize(compiler('a <Link href="/docs" /> b'))).toBe(
        '<span>a <span>&lt;Link href="/docs" /&gt;</span> b</span>'
      )
    })

    it('renders a filtered tag whose override resolves to another string tag as that tag', () => {
      expect(
        serialize(
          compiler('<base href="/x" />', {
            forceBlock: true,
            overrides: { base: { component: 'span' } },
          })
        )
      ).toBe('<span></span>')
      expect(
        serialize(
          compiler('hi <base href="/x"> there', {
            overrides: { base: { component: 'span' } },
          })
        )
      ).toBe('<span>hi <span></span> there</span>')
    })

    it('renders a tag whose override resolves to a filtered string tag as that tag, block and inline', () => {
      expect(
        serialize(
          compiler('<Foo href="/x"></Foo>', {
            forceBlock: true,
            overrides: { Foo: { component: 'base' } },
          })
        )
      ).toBe('<base></base>')
      expect(
        serialize(
          compiler('hi <Foo>t</Foo> there', {
            overrides: { Foo: { component: 'base' } },
          })
        )
      ).toBe('<span>hi <base>t</base> there</span>')
      expect(
        serialize(
          compiler('hi <Foo href="/x"> there', {
            overrides: { Foo: { component: 'base' } },
          })
        )
      ).toBe('<span>hi <base></base> there</span>')
    })

    it('renders an Embed tag whose override resolves to iframe as that iframe, block and inline', () => {
      const overrides = { Embed: { component: 'iframe' } }
      expect(
        serialize(
          compiler('<Embed src="https://x.example/v" />', {
            forceBlock: true,
            overrides,
          })
        )
      ).toBe('<iframe></iframe>')
      expect(
        serialize(
          compiler('a <Embed src="https://x.example/v" /> b', { overrides })
        )
      ).toBe('<span>a <iframe></iframe> b</span>')
    })

    it('keeps a filtered tag inert when its override only adds props', () => {
      const overrides = { iframe: { props: { title: 'x' } } }
      expect(
        serialize(
          compiler('<iframe src="https://x.example/v"></iframe>', {
            forceBlock: true,
            overrides,
          })
        )
      ).toBe(
        '<span>&lt;iframe src="https://x.example/v"&gt;&lt;/iframe&gt;</span>'
      )
      expect(
        serialize(
          compiler('a <iframe src="https://x.example/v" /> b', { overrides })
        )
      ).toBe(
        '<span>a <span>&lt;iframe src="https://x.example/v" /&gt;</span> b</span>'
      )
    })

    it.each([
      [
        '<SCRIPT>alert(1)</SCRIPT>',
        { script: { component: 'script', props: { nonce: 'n' } } },
        '<span>&lt;SCRIPT&gt;alert(1)&lt;/SCRIPT&gt;</span>',
      ],
      [
        '<Iframe src="https://x.example/v"></Iframe>',
        { iframe: { component: 'iframe' } },
        '<span>&lt;Iframe src="https://x.example/v"&gt;&lt;/Iframe&gt;</span>',
      ],
      [
        '<Base href="/x" />',
        { base: { component: 'base' } },
        '<span>&lt;Base href="/x" /&gt;</span>',
      ],
      [
        'a <Base href="/x" /> b',
        { base: { component: 'base' } },
        '<p>a <span>&lt;Base href="/x" /&gt;</span> b</p>',
      ],
      [
        '<META http-equiv=refresh content="0;url=x">',
        { meta: { component: 'meta', props: { a: 1 } } },
        '<span>&lt;META http-equiv=refresh content="0;url=x"&gt;</span>',
      ],
    ])('keeps %j inert when its override names the same tag in another case: %j', (input, overrides, expected) => {
      expect(serialize(compiler(input, { forceBlock: true, overrides }))).toBe(
        expected
      )
    })

    it.each([
      ['<pre>x</preamble> y</pre>', '<pre>x&lt;/preamble&gt; y</pre>'],
      ['<pre>x</pre/> y', '<pre>x</pre>'],
      [
        '<textarea title="</textarea/"><script>alert(1)</script></textarea>',
        '<span>&lt;textarea title="&lt;/textarea/"&gt;&lt;script&gt;alert(1)&lt;/script&gt;&lt;/textarea&gt;</span>',
      ],
    ] as const)('ends a type 1 block only at a closer whose whole tag name matches: %j as %j', (input, expected) => {
      expect(serialize(compiler(input, { forceBlock: true }))).toBe(expected)
    })

    it('renders a registered component named like a verbatim-body tag, block and inline', () => {
      const Textarea = defineComponent({ render: () => h('em') })
      const block = compiler('<Textarea>hi</Textarea>', {
        forceBlock: true,
        overrides: { Textarea },
      }) as VNode
      expect(block.type).toBe(Textarea)
      const inline = compiler('a <Textarea>hi</Textarea> b', {
        overrides: { Textarea },
      }) as VNode
      expect(
        (inline.children as unknown[]).map(kid =>
          typeof kid === 'string' ? kid : (kid as VNode).type
        )
      ).toEqual(['a ', Textarea, ' b'])
    })

    it('renders a verbatim-body tag whose override resolves to another string tag as that tag with its body', () => {
      expect(
        serialize(
          compiler('<textarea>hi</textarea>', {
            forceBlock: true,
            overrides: { textarea: { component: 'div' } },
          })
        )
      ).toBe('<div>hi</div>')
      expect(
        serialize(
          compiler('a <textarea>hi</textarea> b', {
            overrides: { textarea: { component: 'div' } },
          })
        )
      ).toBe('<span>a <div>hi</div> b</span>')
    })
  })
})

describe('prototype-slot reference labels (#900)', () => {
  it('renders [__proto__] and [constructor] without throwing', () => {
    expect(serialize(compiler('[__proto__]'))).toBe(
      '<span>[<strong>proto</strong>]</span>'
    )
    expect(serialize(compiler('[constructor]'))).toBe('[constructor]')
  })

  it('resolves __proto__ and constructor reference definitions', () => {
    const proto = compiler('[__proto__]: /x\n\n[__proto__]')
    expect(serialize(proto)).toBe('<p><a><strong>proto</strong></a></p>')
    expect(getVNodeType(proto)).toBe('p')
    if (!isSingleVNode(proto)) {
      throw new Error('Expected single VNode')
    }
    const protoLink = findByTag(proto, 'a')
    expect(serialize(protoLink)).toBe('<a><strong>proto</strong></a>')
    expect(getProp(protoLink, 'href')).toBe('/x')

    const ctor = compiler('[constructor]: /y\n\n[constructor]')
    expect(serialize(ctor)).toBe('<p><a>constructor</a></p>')
    if (!isSingleVNode(ctor)) {
      throw new Error('Expected single VNode')
    }
    const ctorLink = findByTag(ctor, 'a')
    expect(serialize(ctorLink)).toBe('<a>constructor</a>')
    expect(getProp(ctorLink, 'href')).toBe('/y')
  })
})

describe('optimizeForStreaming keeps literal delimiters', () => {
  it('removes only the genuinely unclosed emphasis opener on the last line, keeping literal `_` and `*` in finished text (issue #905)', () => {
    expect(
      serialize(
        compiler(
          'pass *args and **kwargs\n\ncustomer_id and `customer_id`\n\nSELECT * FROM t WHERE 2*3=6\n\nhttps://example.com/a_b and <https://example.com/c_d>\n\n**held',
          { optimizeForStreaming: true }
        )
      )
    ).toMatchInlineSnapshot(
      `"<div><p>pass *args and **kwargs</p><p>customer_id and <code>customer_id</code></p><p>SELECT * FROM t WHERE 2*3=6</p><p><a>https://example.com/a_b</a> and <a>https://example.com/c_d</a></p><p>held</p></div>"`
    )
  })

  it('hides a never-closed opener while the option is on, since the parser cannot tell a streaming edge from finished text, and shows it as written in the final render with the option off (issue #909)', () => {
    const md = 'Use _trace and *args'
    expect(
      serialize(compiler(md, { optimizeForStreaming: true }))
    ).toMatchInlineSnapshot(`"Use trace and args"`)
    expect(
      serialize(compiler(md, { optimizeForStreaming: false }))
    ).toMatchInlineSnapshot(`"Use _trace and *args"`)
  })

  it('keeps complete HTML, and incomplete-looking links and code in a block that is no longer the last one, rendering exactly as without the option', () => {
    const md = 'a <span>z</span> <br> b\n\nsee [a](b and `code\n\nlast'
    const streamed = serialize(compiler(md, { optimizeForStreaming: true }))
    expect(streamed).toBe(serialize(compiler(md)))
    expect(streamed).toMatchInlineSnapshot(
      `"<div><p>a <span>z</span> <br></br> b</p><p>see [a](b and \`code</p><p>last</p></div>"`
    )
  })
})

describe('optimizeForStreaming preserves literal less-than', () => {
  it('keeps comparison prose and defers incomplete tag prefixes, on single-line input that auto-inlines so serialize sees a bare text node', () => {
    expect(
      serialize(compiler('5 < 3 is false', { optimizeForStreaming: true }))
    ).toBe('5 &lt; 3 is false')
    expect(
      serialize(compiler('Hello <Citation', { optimizeForStreaming: true }))
    ).toBe('Hello ')
    expect(
      serialize(
        compiler('x < y\n\nsecond para', { optimizeForStreaming: true })
      )
    ).toBe('<div><p>x &lt; y</p><p>second para</p></div>')
  })

  it('reads a closing tag after an unfinished opener the way a full parse does', () => {
    expect(
      serialize(compiler('x <Comp </b>y', { optimizeForStreaming: true }))
    ).toBe('<span>x &lt;Comp <b></b>y</span>')
  })
})

describe('inline HTML keeps the spaces at the edges of its content (#904)', () => {
  it.each([
    ['a<span> b </span>c', '<p>a<span> b </span>c</p>'],
    ['<b>bold </b>next', '<p><b>bold </b>next</p>'],
    ['<span> </span>', '<p><span> </span></p>'],
    ['<span> x </span>', '<p><span> x </span></p>'],
    ['a<span> <em>x</em> </span>b', '<p>a<span> <em>x</em> </span>b</p>'],
  ])('renders %j as written', (input, expected) => {
    expect(serialize(compiler(input, { forceBlock: true }))).toBe(expected)
    expect(
      serialize(
        compiler(input, { forceBlock: true, optimizeForStreaming: true })
      )
    ).toBe(expected)
  })
})

describe('enforceAtxHeadings (#903)', () => {
  it.each([
    [undefined, '#heading', '<p>#heading</p>'],
    [true, '#heading', '<p>#heading</p>'],
    [false, '#heading', '<h1>heading</h1>'],
    [undefined, '# heading', '<h1>heading</h1>'],
    [true, '# heading', '<h1>heading</h1>'],
    [false, '# heading', '<h1>heading</h1>'],
    [undefined, 'foo\n#bar', '<p>foo\n#bar</p>'],
    [true, 'foo\n#bar', '<p>foo\n#bar</p>'],
    [false, 'foo\n#bar', '<div><p>foo</p><h1>bar</h1></div>'],
    [false, '#######x', '<p>#######x</p>'],
    [undefined, 'a<span>#</span>b', '<span>a<span>#</span>b</span>'],
    [false, 'a<span>#</span>b', '<span>a<span>#</span>b</span>'],
    [undefined, '<div>\n#x\n</div>', '<div>#x</div>'],
    [false, '<div>\n#x\n</div>', '<div><h1>x</h1></div>'],
  ])('with enforceAtxHeadings %j renders %j as %j', (enforceAtxHeadings, input, expected) => {
    expect(serialize(compiler(input, { enforceAtxHeadings }))).toBe(expected)
  })
})

const handlerProps = (el: unknown) =>
  treeProps(el)
    .filter(([name]) => name.toLowerCase().startsWith('on'))
    .map(([name, value]) => `${name}=${typeof value}`)

const propNames = (el: unknown) =>
  treeProps(el)
    .map(([name]) => name)
    .filter(name => name !== 'key' && name !== 'innerHTML')

const firstHref = (el: unknown) =>
  treeProps(el).find(
    ([name, value]) => name === 'href' && value !== undefined
  )?.[1]

describe('attribute names a renderer acts on rather than writes', () => {
  it('passes a name that ends in a colon on as written', () => {
    const result = compiler('<span a:="1">b</span>')

    expect(serialize(result)).toBe('<span>b</span>')
    expect(propNames(result)).toEqual(['a:'])
  })

  it('removes an object children value from a registered tag, checking the key directly because the walker behind propNames skips `children` and Vue keeps a markdown `children` attribute in vnode.props', () => {
    const result = compiler('<Foo children={{"a":1}}>y</Foo>', {
      overrides: { Foo: { props: {} } },
    })

    expect(serialize(result)).toBe('<Foo>y</Foo>')
    expect(propNames(result)).toEqual([])
    expect(isSingleVNode(result)).toBe(true)
    expect(getProp(result, 'children')).toBeUndefined()
  })

  it.each([
    ['<div innerHTML="x<img src=x onerror=alert(1)>">y</div>', '<div>y</div>'],
    [
      '<div prop:innerHTML="x<img src=x onerror=alert(1)>">y</div>',
      '<div>y</div>',
    ],
    ['<div attr:onclick="alert(1)">y</div>', '<div>y</div>'],
    ['<a attr:href="javascript:alert(1)">y</a>', '<a>y</a>'],
    ['<a prop:href="javascript:alert(1)">y</a>', '<a>y</a>'],
    [
      '<svg><a xlinkHref="javascript:alert(1)"><text>y</text></a></svg>',
      '<svg><a><text>y</text></a></svg>',
    ],
    ['<div ref="x">y</div>', '<div>y</div>'],
    ['<div ref={{"current":1}}>y</div>', '<div>y</div>'],
    [
      '<div dangerouslySetInnerHTML={{"__html":"<img src=x onerror=alert(1)>"}}></div>',
      '<div></div>',
    ],
    ['<pre><b>x</b></pre>', '<pre innerHTML><b>x</b></pre>'],
    ['<div><pre>a</pre></div>', '<div innerHTML><pre>a</pre></div></div>'],
  ])('renders %j with no prop, as %j', (input, expected) => {
    const result = compiler(input)
    expect(serialize(result)).toBe(expected)
    expect(propNames(result)).toEqual([])
  })

  it('renders no text for a brace value holding markup on a self-closing tag while streaming', () => {
    expect(
      serialize(
        compiler(
          '<A dangerouslySetInnerHTML={{__html: "<img src=x onerror=alert(1)>"}} />',
          { optimizeForStreaming: true }
        )
      )
    ).toBe('<A></A>')
  })

  it.each([
    [
      '<svg><a><set attributeName="href" to="javascript:alert(1)"/><rect/></a></svg>',
      '<svg><a><set></set><rect></rect></a></svg>',
      ['to'],
    ],
    [
      '<svg><a><animate attributeName="&#104;ref" values="javascript:alert(1)"/></a></svg>',
      '<svg><a><animate></animate></a></svg>',
      ['values'],
    ],
    [
      'x <svg><a><set attributename="xlink:href" to="javascript:alert(1)"/></a></svg>',
      '<span>x <svg><a><set></set></a></svg></span>',
      ['to'],
    ],
    [
      '<svg><a><set attributeName={href} to="javascript:alert(1)"/></a></svg>',
      '<svg><a><set></set></a></svg>',
      ['to'],
    ],
    [
      '<svg><g><animate attributeName="opacity" values="0;1"/></g></svg>',
      '<svg><g><animate></animate></g></svg>',
      ['attributeName', 'values'],
    ],
    ['<Btn action={javascript:alert(1)}>x</Btn>', '<Btn>x</Btn>', []],
    ['<Btn srcDoc={"<script>alert(1)</script>"}>x</Btn>', '<Btn>x</Btn>', []],
    ['<Btn attributeName={href}>x</Btn>', '<Btn>x</Btn>', []],
    ['<Btn attributeName={opacity}>x</Btn>', '<Btn>x</Btn>', ['attributeName']],
    ['<Btn href={link}>x</Btn>', '<Btn>x</Btn>', ['href']],
    [
      '<!-- c --> <script>alert(1)</script>',
      '<span> <span>&lt;script&gt;alert(1)&lt;/script&gt;</span></span>',
      [],
    ],
    [
      '- a <!-- c --> <script>alert(1)</script>',
      '<ul><li>a  <span>&lt;script&gt;alert(1)&lt;/script&gt;</span></li></ul>',
      [],
    ],
    ['<!-- <script> -->', '', []],
    ['<p><? a\n\n<!-- x><script>alert(1)</script>', '<p></p>', []],
    [
      '<p><? a\n\n<div title="x><script>alert(1)</script>">body</div>',
      '<div><p></p><div>body</div></div>',
      ['title'],
    ],
    [
      '<p><!-- a\n\nb <br title="--><script>alert(1)</script>"> c',
      '<div><p></p><p>b <br></br> c</p></div>',
      ['title'],
    ],
    ['<div x={a><script>alert(1)</script>}>y</div>', '<div>y</div>', ['x']],
    ['<img children="z" src="/x">', '<img></img>', ['src']],
    ['![" onclick=alert(1)>](/x)', '<img></img>', ['alt', 'title', 'src']],
  ])('renders %j as %j, with props %j', (input, expected, props) => {
    const result = compiler(input)
    expect(serialize(result)).toBe(expected)
    expect(propNames(result)).toEqual(props)
  })

  it('drops a brace srcDoc and a brace attributeName naming a link from a tag an override renders as an element', () => {
    const result = compiler(
      '<Card srcDoc={"<script>alert(1)</script>"} attributeName={href} title="t">a</Card>',
      { overrides: { Card: { component: 'iframe' } }, tagfilter: false }
    )
    expect(propNames(result)).toEqual(['title'])
  })
})

describe('a children attribute on a tag with an override', () => {
  const card = { card: { component: 'i' } }

  it.each([
    ['<card children="z" />', card, '<i>z</i>'],
    ['<CARD children="z" />', card, '<i>z</i>'],
    ['<card children="z" />', Object.create(card), '<card>z</card>'],
  ])('gives %j the value as a child, never as a prop, with overrides %j, since Vue writes a children prop as an attribute and a component override receives a vnode child as its default slot, and Vue lists overrides with Object.keys so an inherited one is not applied as React applies it', (input, overrides, expected) => {
    const result = compiler(input, { overrides })

    expect(serialize(result)).toBe(expected)
    expect(getProp(result, 'children')).toBe(undefined)
  })

  it.each([
    ['<Card children="z" />', card, '<i>z</i>'],
    ['<card children="z"></card>', card, '<i>z</i>'],
    ['<Card children="z">inner</Card>', card, '<i>inner</i>'],
    ['<Card children="z" />', { Card: { props: {} } }, '<Card>z</Card>'],
    [
      'a\n\n<Card children="z" />\n\nb',
      card,
      '<div><p>a</p><i>z</i><p>b</p></div>',
    ],
    ['<Card children="z" />', { card: { component: 'img' } }, '<img>'],
    [
      '<div>\n<Card children="<img src=x onerror=alert(1)>" />\n</div>',
      card,
      '<div><i>&lt;img src=x onerror=alert(1)&gt;</i></div>',
    ],
  ])('renders %j through Vue as %j', async (input, overrides, expected) => {
    const result = compiler(input, { overrides })

    expect(await renderToString(createSSRApp({ render: () => result }))).toBe(
      expected
    )
  })

  it('gives a component override the value as its default slot', async () => {
    const Card = (_props: object, { slots }: { slots: Slots }) =>
      h('b', slots.default?.())
    const result = compiler('<Card children="z" />', {
      overrides: { card: { component: Card } },
    })

    expect(await renderToString(createSSRApp({ render: () => result }))).toBe(
      '<b>z</b>'
    )
  })

  it('does not take a built-in object property for an override', () => {
    expect(
      getProp(
        compiler('<constructor children="z" />', { overrides: {} }),
        'children'
      )
    ).toBe(undefined)
  })

  it.each([
    [
      '<img children="z" src="/x">',
      { img: { props: { title: 't' } } },
      '<img></img>',
    ],
    ['<card children="z" />', { card: { component: 'img' } }, '<img></img>'],
  ])('does not throw on %j with void override %j', (input, overrides, expected) => {
    expect(serialize(compiler(input, { overrides }))).toBe(expected)
  })

  it.each([
    [
      'a capitalized self-closing tag',
      '<Card children="z" />',
      card,
      '<i>z</i>',
    ],
    [
      'a self-closing tag with a trailing newline',
      '<Card children="z" />\n',
      card,
      '<i>z</i>',
    ],
    [
      'a self-closing tag between blocks',
      'a\n\n<Card children="z" />\n\nb',
      card,
      '<div><p>a</p><i>z</i><p>b</p></div>',
    ],
    [
      'a self-closing tag inside a paragraph',
      'x <Card children="z" /> y',
      card,
      '<span>x <i>z</i> y</span>',
    ],
    ['a lowercase self-closing tag', '<card children="z" />', card, '<i>z</i>'],
    [
      'an uppercase self-closing tag',
      '<CARD children="z" />',
      card,
      '<i>z</i>',
    ],
    [
      'a hyphenated self-closing tag',
      '<my-el children="z" />',
      { 'my-el': { component: 'i' } },
      '<i>z</i>',
    ],
    ['a lowercase empty pair', '<card children="z"></card>', card, '<i>z</i>'],
    [
      'a lowercase empty pair between blocks',
      'a\n\n<card children="z"></card>\n\nb',
      card,
      '<div><p>a</p><p><i>z</i></p><p>b</p></div>',
    ],
    [
      'a capitalized empty pair',
      '<Card children="z"></Card>',
      card,
      '<i>z</i>',
    ],
    [
      'a capitalized empty pair inside a paragraph',
      'x <Card children="z"></Card> y',
      card,
      '<span>x <i>z</i> y</span>',
    ],
    [
      'a registered tag kept as written',
      '<Card children="z" />',
      { Card: { props: {} } },
      '<Card>z</Card>',
    ],
    [
      'an attribute name in uppercase',
      '<Card CHILDREN="z" />',
      card,
      '<i>z</i>',
    ],
    [
      'a value read as text, with its entity and markup as written',
      '<Card children="a &amp; <b>" />',
      card,
      '<i>a &amp;amp; &lt;b&gt;</i>',
    ],
    ['a brace value', '<Card children={x} />', card, '<i>x</i>'],
    ['a quoted brace value', '<Card children={"q"} />', card, '<i>"q"</i>'],
    ['a bare name, which holds no text', '<Card children />', card, '<i></i>'],
    [
      'an object value, which no element can hold',
      '<Card children={{"a":1}} />',
      card,
      '<i></i>',
    ],
    [
      'a Solid-prefixed name, which is not children',
      '<Card attr:children="z" />',
      card,
      '<i></i>',
    ],
    [
      'a void override',
      '<Card children="z" />',
      { card: { component: 'img' } },
      '<img></img>',
    ],
    [
      'a pair with content of its own',
      '<card children="z">inner</card>',
      card,
      '<i>inner</i>',
    ],
    [
      'a capitalized pair with content of its own',
      '<Card children="z">inner</Card>',
      card,
      '<i>inner</i>',
    ],
    ['an unregistered tag', '<Card children="z" />', {}, '<Card></Card>'],
    [
      'a lowercase tag no override names',
      '<card children="z" />',
      {},
      '<card></card>',
    ],
    ['an unclosed tag', '<Card children="z">', card, '<i>z</i>'],
    [
      'an unclosed tag with a trailing newline',
      '<Card children="z">\n',
      card,
      '<i>z</i>',
    ],
    [
      'an unclosed tag between blocks, which closes before the next block',
      'a\n\n<Card children="z">\n\nb',
      card,
      '<div><p>a</p><i>z</i><p>b</p></div>',
    ],
    [
      'an unclosed tag with a void override',
      '<Card children="z">',
      { card: { component: 'img' } },
      '<img></img>',
    ],
    [
      'an unclosed pre block with content of its own',
      '<pre children="z">a',
      { pre: { props: {} } },
      '<pre>a</pre>',
    ],
    [
      'a value with markup characters and a run of spaces',
      '<Card children="a >  < b" />',
      card,
      '<i>a &gt;  &lt; b</i>',
    ],
    [
      'a value with a line break',
      '<Card children="a\nb" />',
      card,
      '<i>a\nb</i>',
    ],
    [
      'a value with a CRLF line break, read as a line feed',
      '<Card children="a\r\nb" />',
      card,
      '<i>a\nb</i>',
    ],
    [
      'a value with markup characters and a run of spaces inside a raw block',
      '<div>\n<Card children="a >  < b" />\n</div>',
      card,
      '<div><i>a &gt;  &lt; b</i></div>',
    ],
    [
      'a value with a line break inside a raw block',
      '<div>\n<Card children="a\nb" />\n</div>',
      card,
      '<div><i>a\nb</i></div>',
    ],
    [
      'a value with a CRLF line break inside a raw block',
      '<div>\r\n<Card children="a\r\nb" />\r\n</div>',
      card,
      '<div><i>a\nb</i></div>',
    ],
    [
      'a registered tag inside a raw block',
      '<div>\n<Card children="z" />\n</div>',
      card,
      '<div><i>z</i></div>',
    ],
    [
      'a lowercase pair inside a raw block',
      '<div>\n<card children="z"></card>\n</div>',
      card,
      '<div><i>z</i></div>',
    ],
    [
      'a capitalized pair inside a raw block',
      '<div>\n<Card children="z"></Card>\n</div>',
      card,
      '<div><i>z</i></div>',
    ],
    [
      'a registered tag two raw blocks deep',
      '<div>\n<section>\n<Card children="z" />\n</section>\n</div>',
      card,
      '<div><section><i>z</i></section></div>',
    ],
    [
      'a registered tag inside a raw block with a line after its closer',
      '<div>\n<card children="z"></card>\n</div>\ntail',
      card,
      '<div><div><i>z</i></div> tail</div>',
    ],
    [
      'a pair with content of its own inside a raw block',
      '<div>\n<Card children="z">inner</Card>\n</div>',
      card,
      '<div><i>inner</i></div>',
    ],
  ])('renders %s as its content, since an element with no content of its own takes the value as text in any document shape', (_title, input, overrides, expected) => {
    expect(serialize(compiler(input, { overrides }))).toBe(expected)
  })

  it('keeps a registered tag inside a pre block as written, without the attribute', () => {
    expect(
      serialize(
        compiler('<pre>\n<Card children="z" />\n</pre>', { overrides: card })
      )
    ).toBe('<pre innerHTML><Card  /></pre>')
  })
})

describe('code naming a filtered tag', () => {
  it.each([
    [{}],
    [{ disableParsingRawHTML: true }],
  ])('stays code with %j, as only the markdown output writes it differently', options => {
    expect(serialize(compiler('`<script>`', options))).toBe(
      '<code>&lt;script&gt;</code>'
    )
  })
})

describe('a URL that names a dangerous scheme', () => {
  it.each([
    [
      '[a](https://en.wikipedia.org/wiki/Javascript:_The_Good_Parts)',
      'https://en.wikipedia.org/wiki/Javascript:_The_Good_Parts',
    ],
    [
      '<https://example.com/?q=javascript:x>',
      'https://example.com/?q=javascript:x',
    ],
    ['<a href="/docs/javascript:intro">x</a>', '/docs/javascript:intro'],
    ['[l](/[x](javascript:alert(1)))', '/%5Bx%5D(javascript:alert(1))'],
    ['[a](javascript:alert(1))', undefined],
    ['[a](feed:javascript:alert(1))', undefined],
  ])('gives %j the href %j, by where a browser reads a scheme', (input, expected) => {
    expect(firstHref(compiler(input))).toBe(expected)
  })
})

describe('markup a browser reads differently from the parser', () => {
  it('keeps the line breaks of a renderRule result for a raw element in a list item', () => {
    expect(
      serialize(
        compiler('- <b>x</b>', {
          renderRule: (next, node) =>
            node.type === RuleType.htmlBlock ? 'alpha\nbeta' : next(),
        })
      )
    ).toBe('<ul><li>alpha\nbeta</li></ul>')
  })

  it.each([
    ['<!--><svg onload=alert(1)>', '<svg></svg>'],
    ['<?"><b onclick=alert(1)>b</b>', '<span>&lt;?"&gt;<b>b</b></span>'],
    [
      '<div>\n<!-- x\n\n<a title="--><img src=x onerror=alert(1)>">',
      '<div><div></div><a></a></div>',
    ],
    [
      '<!---><noscript><a title="</noscript><img src=x onerror=alert(1)>">',
      '<span><noscript>&lt;a title="</noscript><img></img>"&gt;</span>',
    ],
    [
      '<!-- x\n\n<a title="--><b y=\'">\n\n\' onclick=alert(1)>',
      "<p>' onclick=alert(1)&gt;</p>",
    ],
    ['<a x="<b" y=z>', '<a></a>'],
    ["<div onclick='alert(1)'--!>", "&lt;div onclick='alert(1)'--!&gt;"],
    ['<div onclick={alert(1)}<xmp>', '&lt;div onclick={alert(1)}&lt;xmp&gt;'],
    ['<div x={a><img src=x onerror=alert(1)>}>\nhi\n</div>', '<div>hi</div>'],
    [
      'p <span x={a><img src=x onerror=alert(1)>}>hi</span>',
      '<span>p <span>hi</span></span>',
    ],
    ['<pre><Img onclick={alert(1)}', '<pre>&lt;Img onclick={alert(1)}</pre>'],
    [
      '<iframe <x=" onclick=alert(1) ">',
      '&lt;iframe &lt;x=" onclick=alert(1) "&gt;',
    ],
    [
      '<pre><iframe a=<img/onerror=alert(1)// src=x></pre>',
      '<pre>&lt;iframe a=&lt;img/onerror=alert(1)// src=x&gt;</pre>',
    ],
    [
      '<pre><iframe a={<img/onerror=alert(1)//} src=x></pre>',
      '<pre>&lt;iframe a={&lt;img/onerror=alert(1)//} src=x&gt;</pre>',
    ],
    [
      '<pre></b <="><c t="> " a=<img/onerror=alert(1)// src=x></pre>',
      '<pre>&lt;/b &lt;="&gt;&lt;c t="&gt; " a=&lt;img/onerror=alert(1)// src=x&gt;</pre>',
    ],
    [
      '<pre><!--<c t="--><b t=" x="> " a=<img/onerror=alert(1)// src=x></pre>',
      '<pre>&lt;!--&lt;c t="--&gt;&lt;b t=" x="&gt; " a=&lt;img/onerror=alert(1)// src=x&gt;</pre>',
    ],
    ['<pre><b a=<i c=d></pre>', '<pre innerHTML><b a=<i c=d></pre>'],
    [
      '<pre><b a={}b=" onclick=alert(1) ">x</b></pre>',
      '<pre>&lt;b a={}b=" onclick=alert(1) "&gt;x&lt;/b&gt;</pre>',
    ],
    [
      '<pre><b a=\f b=" onclick=alert(1) ">x</b></pre>',
      '<pre>&lt;b a=\f b=" onclick=alert(1) "&gt;x&lt;/b&gt;</pre>',
    ],
    [
      '<pre><b a={1}b={2}>x</b></pre>',
      '<pre innerHTML><b a={1}b={2}>x</b></pre>',
    ],
    ['<div>\n<b onclick=alert(1)', '<div>&lt;b onclick=alert(1)</div>'],
    ['```x onmouseover="alert(1)"\ny\n```', '<pre><code>y</code></pre>'],
    ['```x style="color:red"\ny\n```', '<pre><code>y</code></pre>'],
    [
      '<iframe><img src=x onerror=alert(1)',
      '<span><span>&lt;iframe&gt;</span>&lt;img src=x onerror=alert(1)</span>',
    ],
    ['\\<svg onload=alert(1)>', '&lt;svg onload=alert(1)&gt;'],
    [
      '&lt;img src=x onerror=alert(1)&gt;',
      '&lt;img src=x onerror=alert(1)&gt;',
    ],
    [
      'a[^1]\n\n[^1]: javascript:alert(1)',
      '<div><p>a<a><sup>1</sup></a></p><footer><div>1: javascript:alert(1)</div></footer></div>',
    ],
    [
      'a[^1]\n\n[^1]: hi [x](javascript:alert(1))',
      '<div><p>a<a><sup>1</sup></a></p><footer><div>1: hi <a>x</a></div></footer></div>',
    ],
    ['![a](&amp;#106;avascript:alert(1))', '<img></img>'],
    ['[x](javascript:alert(1) "t")', '<a>x</a>'],
    [
      '<!-- x -->İİİİİİİİİİ</pre><pre>',
      '<span>İİİİİİİİİİ<pre></pre><pre></pre></span>',
    ],
    ['<span>[l](javascript:alert(1))</span>', '<span><a>l</a></span>'],
    [
      'x <javascript:alert(1)> y',
      '<span>x <a>javascript:alert(1)</a> y</span>',
    ],
    [
      'x <span><javascript:alert(1)//\xa0></span>',
      '<span>x <span><a>javascript:alert(1)//\xa0</a></span></span>',
    ],
    [
      'x <span><JavaScript:alert&#40;1&#41;\u{2003}x></span>',
      '<span>x <span><a>JavaScript:alert&amp;#40;1&amp;#41;\u{2003}x</a></span></span>',
    ],
    [
      'x <span><a:b\xa0<javascript:alert(1)\u{2028}x></span>',
      '<span>x <span>&lt;a:b\xa0<a>javascript:alert(1)\u{2028}x</a></span></span>',
    ],
    [
      'x <span>[y <https:a\xa0](javascript:alert(1))></span>',
      '<span>x <span>[y <a>https:a\xa0](javascript:alert(1))</a></span></span>',
    ],
    [
      'x <span><javascript:a](<javascript:alert(1)>)></span>',
      '<span>x <span>&lt;javascript:a](<a>javascript:alert(1)</a>)&gt;</span></span>',
    ],
    ['[l](&amp;amp;#106;avascript:alert(1))', '<a>l</a>'],
    ['[l](&#106avascript:alert(1))', '<a>l</a>'],
    ['a\nb\n=', '<h1>a\nb</h1>'],
    [
      '- [^1]: a )\n[^1]:&#106avascript:alert(1)',
      '<div><ul><li><a><sup>1</sup></a>:&amp;#106avascript:alert(1)</li></ul><footer><div>1: a )</div></footer></div>',
    ],
    ['<q> <b>x</b>', '<span><q></q> <b>x</b></span>'],
    ['&amp;copy; a &amp; b', '&amp;copy; a &amp; b'],
    [
      '\n﻿[^1]:javascript:alert(1)\n[^1]',
      '<p>﻿[^1]:javascript:alert(1)\n[^1]</p>',
    ],
    [
      '<title>a\n\n<!--</title>\n\n```\n<b>\n```',
      '<div><span>&lt;title&gt;<p>a</p>&lt;/title&gt;</span><pre><code>&lt;b&gt;</code></pre></div>',
    ],
    [
      '1. # [^1]\n[^1]:&#106avascript:alert(1)',
      '<div><ol><li><h1><a><sup>1</sup></a></h1></li></ol><footer><div>1: &amp;#106avascript:alert(1)</div></footer></div>',
    ],
    [
      '1. a [^1]\n[^1]:&#106avascript:alert(1)',
      '<ol><li>a [^1]\n[^1]:&amp;#106avascript:alert(1)</li></ol>',
    ],
    [
      '1. <!-- c --> x\n[^1]:&#106avascript:alert(1)\n\n[^1]',
      '<div><ol><li></li></ol><p><a><sup>1</sup></a></p><footer><div>1: &amp;#106avascript:alert(1)</div></footer></div>',
    ],
    [
      '- <pre>x\ny</pre>',
      '<div><ul><li><pre>x</pre></li></ul><p>y<pre></pre></p></div>',
    ],
    ['- <!-- x\ny -->', '<div><ul><li></li></ul><p>y --&gt;</p></div>'],
    [
      '- <div\nonclick=alert(1)>x</div>',
      '<div><ul><li>&lt;div</li></ul><p>onclick=alert(1)&gt;x<div></div></p></div>',
    ],
    ['- a <div\nonclick=alert(1)>x</div>', '<ul><li>a <div>x</div></li></ul>'],
    ['- <x-y\nonclick=alert(1)>y</x-y>', '<ul><li><x-y>y</x-y></li></ul>'],
    ['- <Foo x="1\n2">y</Foo>', '<ul><li><Foo>y</Foo></li></ul>'],
    [
      '- ```\ny',
      '<div><ul><li><pre><code></code></pre></li></ul><p>y</p></div>',
    ],
    ['1. <x-y>x\ny', '<ol><li><x-y>x y</x-y></li></ol>'],
    ['1. [r]:\n/u "a\nb"\n\n   [r]', '<ol><li><p><a>r</a></p></li></ol>'],
    [
      '- <b>f</b><!-- c --><img\nsrc=x>z onclick=alert(1)',
      '<ul><li><b>f</b><img></img>z onclick=alert(1)</li></ul>',
    ],
    [
      '- # h\na | b\n  --- | ---',
      '<div><ul><li><h1>h</h1></li></ul><table><thead><tr><th>a</th><th>b</th></tr></thead></table></div>',
    ],
    [
      '- - [^1]:\nz\n\n  [^1]',
      '<div><ul><li><ul><li></li></ul><p><a><sup>1</sup></a></p></li></ul><footer><div>1: z</div></footer></div>',
    ],
    ['[r]: a\\\nb\n\n[r]', '<div><p>b</p><p><a>r</a></p></div>'],
    ['[r]: a\\ "t"\n\n[r]', '<p><a>r</a></p>'],
    ['[r]: <a\\\nb>', '<p>[r]: &lt;a<br></br>b&gt;</p>'],
    ['[x](a\\\\)', '<a>x</a>'],
    [
      '- a | b\n  --- | ---\nc | d',
      '<div><ul><li><table><thead><tr><th>a</th><th>b</th></tr></thead></table></li></ul><p>c | d</p></div>',
    ],
    [
      '1. [^1]:\nb\n\n   [^1]',
      '<div><ol><li><p><a><sup>1</sup></a></p></li></ol><footer><div>1: b</div></footer></div>',
    ],
    ['- <b>x</b>\ny\n===', '<ul><li><b>x</b>\ny\n===</li></ul>'],
    [
      '<div <b c="d"/>\n<![CDATA[</pre>\n\n```\n<b>\n```',
      '<div><div innerHTML><div <b c="d"/>\n<![CDATA[</pre>\n</div><pre><code>&lt;b&gt;</code></pre></div>',
    ],
    [
      '<p><!--\n\n<a e="--><b e=">">\n<div>"onclick=alert(1)>',
      '<div><p></p><p><a></a>"&gt;</p><div>"onclick=alert(1)&gt;</div></div>',
    ],
    [
      '<textarea>```\n```\n</script>\n    [x](&#106avascript:alert(1))',
      '<div><span>&lt;textarea&gt;```\n```\n&lt;/script&gt;</span><pre><code>[x](&amp;#106avascript:alert(1))</code></pre></div>',
    ],
    [
      '<details>\n<summary>x</summary>\n\n```js\ncode\n```\n\n</details>',
      '<details><summary>x</summary><pre><code>code</code></pre></details>',
    ],
    [
      '<div>\n\n```\n``` \n\n</div>\n\n```\n<img src=x onerror=alert(1)>\n',
      '<div><div><pre><code>``` \n</code></pre></div><pre><code>&lt;img src=x onerror=alert(1)&gt;</code></pre></div>',
    ],
    [
      '<![CDATA[a]]]>\n\n```\n<img src=x onerror=alert(1)>\n```',
      '<pre><code>&lt;img src=x onerror=alert(1)&gt;</code></pre>',
    ],
    [
      '- <?p ?> <?q ?>[x](\njavascript:alert(1))',
      '<div><ul><li></li></ul><p>javascript:alert(1))</p></div>',
    ],
    [
      '- a <?p ?> <?q ?>[x](\njavascript:alert(1))',
      '<ul><li>a  <a>x</a></li></ul>',
    ],
    [
      '<div>\n\n```\n```\t\n\n</div>\n\n```\n<img src=x onerror=alert(1)>\n',
      '<div><div><pre><code></code></pre></div><pre><code>&lt;img src=x onerror=alert(1)&gt;</code></pre></div>',
    ],
    [
      '<div>\n\n```\n```~\n```\n\n</div>\n\n```\n<img src=x onerror=alert(1)>\n',
      '<div><div><pre><code>```~</code></pre></div><pre><code>&lt;img src=x onerror=alert(1)&gt;</code></pre></div>',
    ],
    [
      '<details>\n\n```\n```js\n```\n\n</details>',
      '<details><pre><code>```js</code></pre></details>',
    ],
    [
      '<script></textarea></script >\n\n```\n<img src=x onerror=alert(1)>\n```',
      '<div><span>&lt;script&gt;&lt;/textarea&gt;&lt;/script &gt;</span><pre><code>&lt;img src=x onerror=alert(1)&gt;</code></pre></div>',
    ],
    ['[^a](javascript:alert(1))', '<a>^a</a>'],
    [
      '[^a](javascript:alert(1))\n\n[^a]: y',
      '<div><p><a><sup>a</sup></a>(javascript:alert(1))</p><footer><div>a: y</div></footer></div>',
    ],
    [
      'y [^a<img src=x onerror=alert(1)>]\n\n[^a<img src=x onerror=alert(1)>]: a',
      '<div><p>y <a><sup>a&lt;img src=x onerror=alert(1)&gt;</sup></a></p><footer><div>a&lt;img src=x onerror=alert(1)&gt;: a</div></footer></div>',
    ],
    [
      '[^1]: a [\n[r]: a "](javascript:alert(1))"',
      '<footer><div>1: a [</div></footer>',
    ],
    [
      '[^1]: a b\n[r]: a "[x](javascript:alert(1))"',
      '<footer><div>1: a b</div></footer>',
    ],
    ['[\\[a\\](javascript:alert(1))](/u)', '<a>[a](javascript:alert(1))</a>'],
    [
      '\\\n[^1]:&#106avascript:alert(1)\n[^1]',
      '<p><br></br>[^1]:&amp;#106avascript:alert(1)\n[^1]</p>',
    ],
    ['x&#60;~~~~javascript:alert(1)>', 'x&lt;~~~~javascript:alert(1)&gt;'],
    ["<C><?><a e='?>'> onclick/", "<span><C></C>'&gt; onclick/</span>"],
    ['<![CDATA[<?><a e="?>"\n<!--"onclick>]', ''],
    [
      '<?e><a e="?>">\n<style>"onclick=alert(1)>',
      '<span>&lt;style&gt;"onclick=alert(1)&gt;</span>',
    ],
    [
      '[x][^1]\n\n[^1]: &amp;#106;avascript:alert(1)',
      '<div><p>[x]<a><sup>1</sup></a></p><footer><div>1: &amp;#106;avascript:alert(1)</div></footer></div>',
    ],
    ['[x][^1]', '[x][^1]'],
    [
      '[^1][^2]\n\n[^1]: see [^3]',
      '<div><p><a><sup>1</sup></a>[^2]</p><footer><div>1: see [^3]</div></footer></div>',
    ],
    [
      '[^1]\n\n[^1]: see [^2]\n\n[^2]: y',
      '<div><p><a><sup>1</sup></a></p><footer><div>1: see <a><sup>2</sup></a></div><div>2: y</div></footer></div>',
    ],
    [
      '<?p ?><!DOCTYPE html>```\n```\n<svg onload=alert(1)>',
      '<pre><code>&lt;svg onload=alert(1)&gt;</code></pre>',
    ],
    ['[l](/u "--><img src=x onerror=alert(1)>")', '<a>l</a>'],
    ['![a"--><img src=x onerror=alert(1)>](/x)', '<img></img>'],
    [
      '<svg>](<javascript:alert(1)></svg>',
      '<svg>](<a>javascript:alert(1)</a></svg>',
    ],
    [
      '<!DOCTYPE html>](<javascript:alert(1)>',
      '<span>](<a>javascript:alert(1)</a></span>',
    ],
    [
      '| a | b |\n|---|---|\n[l](javascript:alert(1)',
      '<table><thead><tr><th>a</th><th>b</th></tr></thead><tbody><tr><td>[l](javascript:alert(1)</td><td></td></tr></tbody></table>',
    ],
    [
      '| h | i |\n|---|---|\n| a\\\\\\|b | z |',
      '<table><thead><tr><th>h</th><th>i</th></tr></thead><tbody><tr><td>a\\|b</td><td>z</td></tr></tbody></table>',
    ],
    [
      '[^1]: data:text/html,x\n[^1]',
      '<div><p><a><sup>1</sup></a></p><footer><div>1: data:text/html,x</div></footer></div>',
    ],
    [
      '<foreignObject>~~~~```x onmouseover="alert(1)"\n<svg onload=alert(1)>```\n',
      '<p><foreignObject></foreignObject>~~~~<code>x onmouseover="alert(1)" &lt;svg onload=alert(1)&gt;</code></p>',
    ],
    [
      '[^1]: <iframe srcdoc="x"></iframe>[r][^1]',
      '<span>[^1]: <span>&lt;iframe&gt;&lt;/iframe&gt;</span>[r][^1]</span>',
    ],
    [
      '<annotation-xml>[^1]: ](javascript:alert(1)',
      '<span><annotation-xml></annotation-xml>[^1]: ](javascript:alert(1)</span>',
    ],
    ['<pre>a', '<pre>a</pre>'],
    ['<div><pre>a', '<div innerHTML><pre>a</div>'],
    ['<div>\n\n', '<div></div>'],
    ["<div </div>'", "&lt;div &lt;/div&gt;'"],
    ['<?php echo 1 ?>', ''],
    ['<!DOCTYPE html>', ''],
    ['<!doctype html>', ''],
    ['<![CDATA[x]]>', ''],
    [
      '<![CDATA[<a title="</style><a title="</textarea><a href="javascript:alert(1)">l</a> x" onclick=alert(1)>',
      '<span>&lt;![CDATA[&lt;a title="<span>&lt;/style&gt;</span>&lt;a title="<span>&lt;/textarea&gt;</span><a>l</a> x" onclick=alert(1)&gt;</span>',
    ],
    ['a <?b?> c', '<span>a  c</span>'],
    ['a <!B c> d', '<span>a  d</span>'],
    ['x <!a b> y', '<span>x  y</span>'],
    ['a <![CDATA[b]]> c', '<span>a  c</span>'],
    ['a <!-- b --> c', '<span>a  c</span>'],
    ['[l](java&Tab;script:alert(1))', '<a>l</a>'],
    ['<a href="java\tscript:alert(1)">l</a>', '<a>l</a>'],
    ['<a href="java\nscript:alert(1)">l</a>', '<p><a>l</a></p>'],
    ['<my-widget onclick={alert(1)}>x</my-widget>', '<my-widget>x</my-widget>'],
    ['<my-widget items={x}>y</my-widget>', '<my-widget>y</my-widget>'],
    [
      '<my-widget href={javascript:x}>z</my-widget>',
      '<my-widget>z</my-widget>',
    ],
    [
      '<a title="?><!--[^1]: ![a](javascript:alert(1))\n</div\n-->',
      '<div><p>&lt;a title="?&gt;&lt;!--[^1]: <img></img></p><div></div></div>',
    ],
    [
      '1. </div x={a ><img src=x onerror=alert(1)>}>    innerHTML="x<img src=x onerror=alert(1)>"',
      '<span>1. &lt;/div x={a &gt;<img></img>}&gt;    innerHTML="x<img></img>"</span>',
    ],
    [
      '- </div x={a ><img src=x onerror=alert(1)>}>    <b onclick=alert(1)>b</b>',
      '<ul><li><div><b>b</b></div></li></ul>',
    ],
    [
      '<div x={a><a title="</textarea>[^1]: ![a](javascript:alert(1))\nprop:innerHTML="x<img src=x onerror=alert(1)>"](onclick={alert(1)}',
      '<div>&lt;a title="&lt;/textarea&gt;[^1]: <img></img> prop:innerHTML="x&lt;img src=x onerror=alert(1)&gt;"](onclick={alert(1)}</div>',
    ],
    [
      '![<!---></span ](javascript:alert(1))>![a"--><img src=x onerror=alert(1)>](/x)',
      '<img></img>',
    ],
    ['![a\\\\\\](javascript:alert(1))b](/x)', '<img></img>'],
    [
      `> <div a=1${String.fromCharCode(0x20_28)}>  onclick=alert(1) b>y</div>`,
      '<blockquote><div>onclick=alert(1) b&gt;y</div></blockquote>',
    ],
    ['<pre>a &lt; b &amp; c</pre>', '<pre>a &lt; b &amp; c</pre>'],
    [
      `> <div </div${String.fromCharCode(0x20_28)}>\nonclick='alert(1)'`,
      "<div><blockquote><div></div></blockquote><p>onclick='alert(1)'</p></div>",
    ],
    [
      `> a <div </div${String.fromCharCode(0x20_28)}>\nonclick='alert(1)'`,
      `<blockquote><p>a &lt;div &lt;/div${String.fromCharCode(0x20_28)}&gt;\nonclick='alert(1)'</p></blockquote>`,
    ],
    [
      '/\n    <pre>\n```\n<img src=x onerror=alert(1)>\n```',
      '<div><p>/\n<pre></pre></p><pre><code>&lt;img src=x onerror=alert(1)&gt;</code></pre></div>',
    ],
    [
      '- <div/>`<img src=x onerror=alert(1)>`',
      '<ul><li><div></div><code>&lt;img src=x onerror=alert(1)&gt;</code></li></ul>',
    ],
    [
      '- z\n  <b/>\n  `<img src=x onerror=alert(1)>`',
      '<ul><li>z\n<b></b>\n<code>&lt;img src=x onerror=alert(1)&gt;</code></li></ul>',
    ],
    [
      '- <br>\n  `<img src=x onerror=alert(1)>`',
      '<ul><li><br></br><code>&lt;img src=x onerror=alert(1)&gt;</code></li></ul>',
    ],
    [
      '- a\n  - <div/>\n  `<img src=x onerror=alert(1)>`',
      '<ul><li>a<ul><li><div></div></li></ul><code>&lt;img src=x onerror=alert(1)&gt;</code></li></ul>',
    ],
    [
      '- a\n\n- z\n  <b/>\n  `<img src=x onerror=alert(1)>`',
      '<ul><li><p>a</p></li><li><p>z\n<b></b>\n<code>&lt;img src=x onerror=alert(1)&gt;</code></p></li></ul>',
    ],
    [
      '<b>`</b>x`<img src=x onerror=alert(1)>`',
      '<span><b>`</b>x<code>&lt;img src=x onerror=alert(1)&gt;</code></span>',
    ],
    [
      'z\n    <div>`<img src=x onerror=alert(1)>`',
      '<p>z\n<div></div><code>&lt;img src=x onerror=alert(1)&gt;</code></p>',
    ],
    ['~~~<a href="javascript:alert(1)">\nq\n~~~', '<pre><code>q</code></pre>'],
    ['`[x](javascript:alert(1))`', '<code>[x](javascript:alert(1))</code>'],
    [
      '- <?a ?>[x]:\n  javascript:alert(1)\n\n<span>[x]</span>',
      '<div><ul><li>javascript:alert(1)</li></ul><p><span>[x]</span></p></div>',
    ],
    [
      'a[^1]\n\n[^1]: 100% of people',
      '<div><p>a<a><sup>1</sup></a></p><footer><div>1: 100% of people</div></footer></div>',
    ],
    ['1. ```\n   foo\n   ```', '<ol><li><pre><code>foo</code></pre></li></ol>'],
    ['a #\n=', '<h1>a #</h1>'],
    ['`<script> https://a.b/c`', '<code>&lt;script&gt; https://a.b/c</code>'],
    [
      `> <div </div ${String.fromCharCode(0x20_28)}>\nonclick='alert(1)'`,
      "<div><blockquote><div></div></blockquote><p>onclick='alert(1)'</p></div>",
    ],
    [
      '<pre/>\n\n```\n<img src=x onerror=alert(1)>\n```',
      '<div><pre>\n</pre><pre><code>&lt;img src=x onerror=alert(1)&gt;</code></pre></div>',
    ],
    [
      '<pre/>y\n\n```\n<img src=x onerror=alert(1)>\n```',
      '<div><pre>y\n</pre><pre><code>&lt;img src=x onerror=alert(1)&gt;</code></pre></div>',
    ],
    [
      '<![CDATA[\n<![CDATA[]]]>\n\n```\n<img src=x onerror=alert(1)>\n```',
      '<pre><code>&lt;img src=x onerror=alert(1)&gt;</code></pre>',
    ],
    [
      '<!X><?x\n\nfoo ?>- <script>f</script><img\nsrc=x> onclick=alert(1)',
      '<p>foo ?&gt;- <span>&lt;script&gt;f&lt;/script&gt;</span><img></img> onclick=alert(1)</p>',
    ],
    [
      '> <div>\n> <title title="<img onerror=1>">\n> </div>\n\n<script>window.__pwned=1</script>',
      '<div><blockquote><div>&lt;title title="&lt;img onerror=1&gt;"&gt; &lt;/div&gt;</div></blockquote><p>&lt;script&gt;window.__pwned=1&lt;/script&gt;</p></div>',
    ],
    [
      '<div>\n<a title="x\n\n<script>alert(1)</script>',
      '<div><div>&lt;a title="x</div><p>&lt;script&gt;alert(1)&lt;/script&gt;</p></div>',
    ],
    [
      '<div>\n<title title="<img onerror=1>">\n\n</title a="\n\n<script>alert(1)</script>"',
      '<div><div>&lt;title title="&lt;img onerror=1&gt;"&gt;</div><p>&lt;/title a="</p><p>&lt;script&gt;alert(1)&lt;/script&gt;"</p></div>',
    ],
  ])('renders %j as %j with no handler prop', (input, expected) => {
    const result = compiler(input)
    expect(serialize(result)).toBe(expected)
    expect(handlerProps(result)).toEqual([])
  })

  it.each([
    [
      '<br>\n\n```\n<img src=x onerror=alert(1)>\n```',
      '<div><pre></pre><pre><code>&lt;img src=x onerror=alert(1)&gt;</code></pre></div>',
      'br',
      'pre',
    ],
    [
      '<div>\nx\n\n```\n<img src=x onerror=alert(1)>\n```',
      '<div><pre>x</pre><pre><code>&lt;img src=x onerror=alert(1)&gt;</code></pre></div>',
      'div',
      'pre',
    ],
    [
      '<b/>\n\n```\n<img src=x onerror=alert(1)>\n```',
      '<div><script></script><pre><code>&lt;img src=x onerror=alert(1)&gt;</code></pre></div>',
      'b',
      'script',
    ],
    [
      '<span>y</span>`<img src=x onerror=alert(1)>`',
      '<span><div>y</div><code>&lt;img src=x onerror=alert(1)&gt;</code></span>',
      'span',
      'div',
    ],
    [
      '<pre/>`<img src=x onerror=alert(1)>`',
      '<script innerHTML>`<img src=x>`</script>',
      'pre',
      'script',
    ],
    [
      '<div>\n<a title="></textarea>\nplain "text"\n<div>"onclick=alert(1)>',
      '<pre>&lt;a title="&gt;\nplain "text" <pre></pre>"onclick=alert(1)&gt;</pre>',
      'div',
      'pre',
    ],
    [
      '<pre>\n<a title=">\n\nplain "text"\n\n<div>"onclick=alert(1)>\n</pre>',
      '<div innerHTML><a title=">\n\nplain "text"\n\n<div>"onclick=alert(1)></div>',
      'pre',
      'div',
    ],
    ['<pre>x</pre>', '<script>x</script>', 'pre', 'script'],
    ['<pre>x</pre>', '<div>x</div>', 'pre', 'div'],
    [
      '<!DOCTYPE html><?x > ﻿\n<a title="?>- <b>f</b><!-- c --><img\nsrc=x> onclick=alert(1)',
      '<p>&lt;a title="?&gt;- <script>f</script><img></img> onclick=alert(1)</p>',
      'b',
      'script',
    ],
  ])('renders %j as %j when %j is renamed to %j', (input, expected, tag, component) => {
    const result = compiler(input, { overrides: { [tag]: { component } } })
    expect(serialize(result)).toBe(expected)
    expect(handlerProps(result)).toEqual([])
  })

  it('escapes a tag hidden in a quoted value that runs past the read limit', () => {
    const long = 'x'.repeat(1100)
    expect(
      serialize(compiler(`<div>\n<a title="<b ${long}">y</a>\n</div>`))
    ).toBe(`<div>&lt;a title="&lt;b ${long}"&gt;y</div>`)
  })

  it.each([
    ['<Img onclick={alert(1)} />', undefined, '<Img></Img>', []],
    ['<Img attr:onerror={alert(1)} />', undefined, '<Img></Img>', []],
    ['<Btn onclick={[1]}>x</Btn>', undefined, '<Btn>x</Btn>', []],
    ['<Img onerror />', undefined, '<Img></Img>', []],
    [
      '<my-widget online>x</my-widget>',
      undefined,
      '<my-widget>x</my-widget>',
      [],
    ],
    [
      '<Img onerror />',
      { overrides: { Img: { props: {} } } },
      '<Img></Img>',
      [],
    ],
    [
      '<constructor>hi</constructor>',
      { overrides: {} },
      '<constructor>hi</constructor>',
      [],
    ],
    [
      '<Constructor>hi</Constructor>',
      { overrides: {} },
      '<Constructor>hi</Constructor>',
      [],
    ],
    [
      '<my-widget onclick={alert(1)}>x</my-widget>',
      { overrides: { 'my-widget': { props: {} } } },
      '<my-widget>x</my-widget>',
      [],
    ],
    [
      '<my-widget onclick={() => 1}>x</my-widget>',
      { evalUnserializableExpressions: true },
      '<my-widget>x</my-widget>',
      [],
    ],
    [
      '<Img onclick={() => 1} />',
      {
        evalUnserializableExpressions: true,
        overrides: { IMG: { props: {} } },
      },
      '<Img></Img>',
      ['onclick=function'],
    ],
    [
      '<div>\n<Btn onClick={() => 1}>x</Btn>\n</div>',
      {
        evalUnserializableExpressions: true,
        overrides: { Btn: { props: {} } },
      },
      '<div><Btn>x</Btn></div>',
      ['onClick=function'],
    ],
  ])('with its options keeps %j and %j as %j with props %j', (input, options, expected, handlers) => {
    const result = compiler(input, options)
    expect(serialize(result)).toBe(expected)
    expect(handlerProps(result)).toEqual(handlers)
  })
})

describe('a capitalized tag an override matches is a component, and every other tag is HTML', () => {
  const ATTR_NAMES = ['class', 'data', 'href', 'onClick', 'onclick', 'title']
  const attrProps = (el: unknown) =>
    treeProps(el).filter(([name]) => ATTR_NAMES.includes(name))

  it.each(
    ['Card', 'CARD', 'CaRd'].flatMap(tag =>
      ['Card', 'card', 'CARD'].map(key => [tag, key])
    )
  )('renders <%s> with the component a %j key names', (tag, key) => {
    const result = compiler(`a <${tag} data={[1]}>x</${tag}>`, {
      overrides: { [key]: { component: 'aside' } },
    })
    expect(serialize(result)).toBe('<span>a <aside>x</aside></span>')
    expect(attrProps(result)).toEqual([['data', [1]]])
  })

  it('renders <card> as HTML against a `Card` key', () => {
    const result = compiler('a <card data={[1]}>x</card>', {
      overrides: { Card: { component: 'aside' } },
    })
    expect(serialize(result)).toBe('<span>a <card>x</card></span>')
    expect(attrProps(result)).toEqual([['data', '{[1]}']])
  })

  it.each([
    ['<Card data={[1]} title="t" onClick={go}>x</Card>', '<Card>x</Card>'],
    [
      '<div>\n<Card data={[1]} title="t" onClick={go}>x</Card>\n</div>',
      '<div><Card>x</Card></div>',
    ],
    [
      'a <Card data={[1]} title="t" onClick={go}>x</Card> b',
      '<span>a <Card>x</Card> b</span>',
    ],
  ])('renders the unmatched capitalized tag in %j as HTML: %j', (input, expected) => {
    const result = compiler(input)
    expect(serialize(result)).toBe(expected)
    expect(attrProps(result)).toEqual([
      ['data', '{[1]}'],
      ['title', 't'],
    ])
  })

  it('strips a brace handler from a lowercase tag an override restyles', () => {
    const result = compiler('x <a href="/" onclick={alert(1)}>y</a>', {
      overrides: { a: { props: { class: 'x' } } },
    })
    expect(serialize(result)).toBe('<span>x <a>y</a></span>')
    expect(attrProps(result)).toEqual([
      ['href', '/'],
      ['class', 'x'],
    ])
  })

  const MyLink = defineComponent(
    (_, { slots }) =>
      () =>
        h('a', null, slots.default?.())
  )
  const Box = (_: unknown, { slots }: { slots: Slots }) =>
    h('b', null, slots.default?.())
  const widget = { 'my-widget': { props: {} } }
  const link = '<span>x <a href="/">y</a></span>'
  const page = (tree: unknown) =>
    renderToString(createSSRApp({ render: () => tree }))

  it.each([
    ['x <a href="/" onclick="alert(1)">y</a>', { a: MyLink }, link],
    ['x <a href="/" onclick={alert(1)}>y</a>', { a: MyLink }, link],
    ['x <a href="/" onclick>y</a>', { a: MyLink }, link],
    [
      'x <a href="/" onclick="alert(1)">y</a>',
      { a: { props: { class: 'x' } } },
      '<span>x <a href="/" class="x">y</a></span>',
    ],
    [
      'x <a href="/" onclick={alert(1)}>y</a>',
      { a: { component: 'span' } },
      '<span>x <span href="/">y</span></span>',
    ],
    ['x <a href="/" onclick={alert(1)}>y</a>', { a: 'span' }, link],
    [
      '<my-widget onclick={alert(1)}>x</my-widget>',
      widget,
      '<my-widget>x</my-widget>',
    ],
    [
      '<my-widget onclick="alert(1)">x</my-widget>',
      widget,
      '<my-widget>x</my-widget>',
    ],
    [
      'a <my-widget onclick={alert(1)}>x</my-widget>',
      widget,
      '<span>a <my-widget>x</my-widget></span>',
    ],
    [
      'a <my-widget onclick="alert(1)">x</my-widget>',
      widget,
      '<span>a <my-widget>x</my-widget></span>',
    ],
    [
      '<div>\n<my-widget onclick={alert(1)}>x</my-widget>\n</div>',
      widget,
      '<div><my-widget>x</my-widget></div>',
    ],
    [
      '<div>\n<my-widget onclick="alert(1)">x</my-widget>\n</div>',
      widget,
      '<div><my-widget>x</my-widget></div>',
    ],
    ['x <a href="/" onclick={alert(1)}>y</a>', undefined, link],
  ])('renders %j with %j as %j, passing no handler on', async (input, overrides, expected) => {
    const result = compiler(input, { overrides })
    expect(await page(result)).toBe(expected)
    expect(handlerProps(result)).toEqual([])
  })

  it('drops the non-function handler of a capitalized tag an override makes a component', async () => {
    const result = compiler('<Btn onclick={alert(1)}>x</Btn>', {
      overrides: { Btn: Box },
    })
    expect(await page(result)).toBe('<b>x</b>')
    expect(handlerProps(result)).toEqual([])
  })

  it('gives renderRule the handler of a lowercase tag an override matches, as written', async () => {
    const seen: unknown[] = []
    const result = compiler(
      'x <a href="/" onclick={alert(1)}>y</a> <a onclick="go()">z</a>',
      {
        overrides: { a: MyLink },
        renderRule(next, node) {
          if (node.type === RuleType.htmlBlock && node.tag === 'a') {
            seen.push(node.attrs?.onclick)
          }
          return next()
        },
      }
    )
    expect(seen).toEqual(['{alert(1)}', 'go()'])
    expect(await page(result)).toBe('<span>x <a href="/">y</a> <a>z</a></span>')
    expect(handlerProps(result)).toEqual([])
  })

  it.each([
    ['an override component', { a: MyLink }],
    ['no override', undefined],
  ])('passes no handler string in a hand-built AST on, with %s', async (_, overrides) => {
    const result = astToJSX(
      [
        {
          attrs: { href: '/', onclick: 'alert(1)' },
          tag: 'a',
          type: RuleType.htmlSelfClosing,
        },
      ],
      { overrides }
    )
    expect(await page(result)).toBe('<a href="/"></a>')
    expect(handlerProps(result)).toEqual([])
  })

  it('passes a capitalized tag no handler string, with or without an override component', () => {
    const ast: MarkdownToJSX.ASTNode[] = [
      { attrs: { onClick: 'go' }, tag: 'Btn', type: RuleType.htmlSelfClosing },
    ]
    expect(handlerProps(astToJSX(ast))).toEqual([])
    expect(handlerProps(astToJSX(ast, { overrides: { Btn: Box } }))).toEqual([])
  })

  it('passes the attributes of a hand-built code block on without its handler', async () => {
    const ast = parser('```js\nx\n```')
    Object.assign(ast[0], { attrs: { 'data-x': 'y', onclick: 'alert(1)' } })
    const result = astToJSX(ast)
    expect(await page(result)).toBe(
      '<pre><code data-x="y" class="language-js lang-js">x</code></pre>'
    )
    expect(handlerProps(result)).toEqual([])
  })

  it.each([
    [
      '<my-widget onclick={alert(1)}>x</my-widget>',
      undefined,
      '<my-widget>x</my-widget>',
    ],
    [
      '<my-widget onclick={alert(1)}>x</my-widget>',
      widget,
      '<my-widget>x</my-widget>',
    ],
    [
      '<div><img src=x onerror="alert(1)"></div>',
      undefined,
      '<div><img src="x"></div>',
    ],
  ])('renders %j with %j, stored without its private fields, as %j', async (input, overrides, expected) => {
    const result = astToJSX(storedAST(input, overrides), { overrides })
    expect(await page(result)).toBe(expected)
    expect(handlerProps(result)).toEqual([])
  })
})

describe('emphasis that follows emphasis', () => {
  it('renders as two elements', async () => {
    const tree = compiler('_a_*b*')
    expect(await renderToString(createSSRApp({ render: () => tree }))).toBe(
      '<span><em>a</em><em>b</em></span>'
    )
  })

  it('renders as three elements across a chain of alternating delimiters', async () => {
    const tree = compiler('*a*_b_*c*')
    expect(await renderToString(createSSRApp({ render: () => tree }))).toBe(
      '<span><em>a</em><em>b</em><em>c</em></span>'
    )
  })
})

describe('emphasis nested past the inline depth limit', () => {
  it('leaves the delimiters outside the 199th level as literal text', async () => {
    const tree = compiler(`${'*'.repeat(6000)}a${'*'.repeat(6000)}`)
    expect(await renderToString(createSSRApp({ render: () => tree }))).toBe(
      `<span>${'*'.repeat(5602)}${'<strong>'.repeat(199)}a${'</strong>'.repeat(199)}${'*'.repeat(5602)}</span>`
    )
  })
})

describe('a www. bare URL needs a dot inside its own span', () => {
  const page = (input: string) => {
    const tree = compiler(input)
    return renderToString(createSSRApp({ render: () => tree }))
  }

  it('ignores a dot in the text after the URL, rendering text with no element in it as a bare string with no wrapper', async () => {
    expect(await page('www.foo bar.com')).toBe('www.foo bar.com')
  })

  it('links a URL whose own span holds a dot', async () => {
    expect(await page('www.foo.com bar')).toBe(
      '<span><a href="http://www.foo.com">www.foo.com</a> bar</span>'
    )
  })

  it('counts a trailing dot that ends the sentence', async () => {
    expect(await page('www.foo. bar')).toBe(
      '<span><a href="http://www.foo">www.foo</a>. bar</span>'
    )
  })
})

describe('bare URLs in a run without spaces', () => {
  const page = (input: string) => {
    const tree = compiler(input)
    return renderToString(createSSRApp({ render: () => tree }))
  }

  const hrefs = (input: string) =>
    treeProps(compiler(input))
      .filter(([name]) => name === 'href')
      .map(([, value]) => value)

  it('links a later www. address whose own paren balance trims differently', async () => {
    expect(await page('www.(www.ab_.))')).toBe(
      '<span>www.(<a href="http://www.ab">www.ab</a>_.))</span>'
    )
    expect(hrefs('www.(www.ab_.))')).toEqual(['http://www.ab'])
  })

  it('links the earliest candidate whose trailing parens leave a clean domain', async () => {
    expect(await page('www._)www._(www.c).).')).toBe(
      '<span>www.<em>)www.</em>(<a href="http://www.c">www.c</a>).).</span>'
    )
    expect(hrefs('www._)www._(www.c).).')).toEqual(['http://www.c'])
  })

  it('links the whole run once its last two segments are clean', async () => {
    expect(await page('www._)www._(www.c.d).).')).toBe(
      '<span><a href="http://www._)www._(www.c.d">www._)www._(www.c.d</a>).).</span>'
    )
    expect(hrefs('www._)www._(www.c.d).).')).toEqual([
      'http://www._)www._(www.c.d',
    ])
  })

  it('links a scheme URL after a rejected one', async () => {
    expect(await page('http://a_b.c_dhttp://x.y')).toBe(
      '<span>http://a_b.c_d<a href="http://x.y">http://x.y</a></span>'
    )
    expect(hrefs('http://a_b.c_dhttp://x.y')).toEqual(['http://x.y'])
  })

  it('links a www. address past a slash that ended a rejected domain', async () => {
    expect(await page('www.a_/www.b.c')).toBe(
      '<span>www.a_/<a href="http://www.b.c">www.b.c</a></span>'
    )
    expect(hrefs('www.a_/www.b.c')).toEqual(['http://www.b.c'])
  })

  it('links a later candidate past a slash that reuses the rejected domain verdict', async () => {
    expect(await page('www.x_www.y/a.b')).toBe(
      '<span>www.x_<a href="http://www.y/a.b">www.y/a.b</a></span>'
    )
    expect(hrefs('www.x_www.y/a.b')).toEqual(['http://www.y/a.b'])
  })

  it('keeps a ] inside the domain and trims the unmatched trailing ) and ]', async () => {
    expect(await page('www._]www.a.b)].')).toBe(
      '<span><a href="http://www._%5Dwww.a.b">www._]www.a.b</a>)].</span>'
    )
    expect(hrefs('www._]www.a.b)].')).toEqual(['http://www._%5Dwww.a.b'])
  })

  it('keeps a trailing ] its [ opened while trimming the unmatched one', async () => {
    expect(await page('www._[www.a.b)]].')).toBe(
      '<span><a href="http://www._%5Bwww.a.b)%5D">www._[www.a.b)]</a>].</span>'
    )
    expect(hrefs('www._[www.a.b)]].')).toEqual(['http://www._%5Bwww.a.b)%5D'])
  })

  it('links a later www. address past a [ that the first candidate never closes', async () => {
    expect(await page('www.[www.a.b_]')).toBe(
      '<span>www.[<a href="http://www.a.b">www.a.b</a>_]</span>'
    )
    expect(hrefs('www.[www.a.b_]')).toEqual(['http://www.a.b'])
  })

  it('keeps a trailing ] a later candidate shares with a [ inside its own run', async () => {
    expect(await page('www._[www.a.b])')).toBe(
      '<span><a href="http://www._%5Bwww.a.b%5D">www._[www.a.b]</a>)</span>'
    )
    expect(hrefs('www._[www.a.b])')).toEqual(['http://www._%5Bwww.a.b%5D'])
  })

  it('stays text, as a lone text node with no wrapper element, when a ] before a later candidate leaves it no clean domain', async () => {
    expect(await page('www.]www.a.b_[]')).toBe('www.]www.a.b_[]')
    expect(hrefs('www.]www.a.b_[]')).toEqual([])
  })

  it('stays text when a nested [ pair closes after an underscore in the last segment', async () => {
    expect(await page('www.[[a.b]_]')).toBe('www.[[a.b]_]')
    expect(hrefs('www.[[a.b]_]')).toEqual([])
  })

  it('ends the link at the last closer when a kept ) and a kept ] both remain', async () => {
    expect(await page('www.[.()]')).toBe(
      '<a href="http://www.%5B.()%5D">www.[.()]</a>'
    )
    expect(hrefs('www.[.()]')).toEqual(['http://www.%5B.()%5D'])
  })

  it('stays text when a scheme URL has an empty domain', async () => {
    expect(await page('http://.')).toBe('http://.')
    expect(hrefs('http://.')).toEqual([])
  })

  it('stays text when a www. address trims away to nothing', async () => {
    expect(await page('www._www..')).toBe('www._www..')
    expect(hrefs('www._www..')).toEqual([])
  })
})

describe('a bare URL inside [ ] text ends at the ] that closes it', () => {
  it.each([
    [
      '[GitHub repo][https://github.com/litejs/natural-compare-lite]',
      '<p>[GitHub repo][<a>https://github.com/litejs/natural-compare-lite</a>]</p>',
    ],
    [
      '[see https://example.com/a]',
      '<p>[see <a>https://example.com/a</a>]</p>',
    ],
    ['[see www.example.com/a]', '<p>[see <a>www.example.com/a</a>]</p>'],
    [
      '[see **https://example.com/a**]',
      '<p>[see <strong><a>https://example.com/a</a></strong>]</p>',
    ],
    [
      '[see https://example.com/?a[0]=1]',
      '<p>[see <a>https://example.com/?a[0]=1</a>]</p>',
    ],
    ['see https://example.com/a]', '<p>see <a>https://example.com/a</a>]</p>'],
    ['[a] https://example.com/a]', '<p>[a] <a>https://example.com/a</a>]</p>'],
    [
      '\\[see https://example.com/a]',
      '<p>[see <a>https://example.com/a</a>]</p>',
    ],
    [
      '[see ~~https://example.com/a]~~',
      '<p>[see <del><a>https://example.com/a</a>]</del></p>',
    ],
    [
      '[see ==https://example.com/a]==',
      '<p>[see <mark><a>https://example.com/a</a>]</mark></p>',
    ],
    [
      '==https://example.com/a==',
      '<p><mark><a>https://example.com/a</a></mark></p>',
    ],
    [
      '==https://x.y/?t=YQ== b',
      '<p><mark><a>https://x.y/?t=YQ</a></mark> b</p>',
    ],
    ['https://x.y/?t=YQ== b', '<p><a>https://x.y/?t=YQ==</a> b</p>'],
    [
      '~~a https://x.y/?t=YQ== b~~',
      '<p><del>a <a>https://x.y/?t=YQ==</a> b</del></p>',
    ],
    [
      "~~https://example.com/a~~'",
      "<p><del><a>https://example.com/a</a></del>'</p>",
    ],
    [
      '[see <span>https://example.com/a]</span>',
      '<p>[see <span><a>https://example.com/a</a>]</span></p>',
    ],
    [
      '[see https://example.com/a\\]]',
      '<p>[see <a>https://example.com/a</a>]]</p>',
    ],
    [
      '![see https://example.com/a]',
      '<p>![see <a>https://example.com/a</a>]</p>',
    ],
    [
      '[^see https://example.com/a]',
      '<p>[^see <a>https://example.com/a</a>]</p>',
    ],
    [
      '[see `]` https://example.com/a]',
      '<p>[see <code>]</code> <a>https://example.com/a</a>]</p>',
    ],
    [
      '[[see https://example.com/a]]',
      '<p>[[see <a>https://example.com/a</a>]]</p>',
    ],
    [
      '[see https://example.com/a.]',
      '<p>[see <a>https://example.com/a</a>.]</p>',
    ],
    [
      '[see https://example.com/?a[0=1]',
      '<p>[see <a>https://example.com/?a[0=1]</a></p>',
    ],
  ])('renders %j as %j', (input, expected) => {
    expect(serialize(compiler(input, { forceBlock: true }))).toBe(expected)
  })

  it('ends it there with optimizeForStreaming too', () => {
    const input = '[see https://example.com/a] after'
    const expected = '<p>[see <a>https://example.com/a</a>] after</p>'
    expect(serialize(compiler(input, { forceBlock: true }))).toBe(expected)
    expect(
      serialize(
        compiler(input, { forceBlock: true, optimizeForStreaming: true })
      )
    ).toBe(expected)
  })

  it.each([
    ['[see https://example.com/a]', 'https://example.com/a'],
    ['[see https://example.com/?a[0]=1]', 'https://example.com/?a%5B0%5D=1'],
  ])('links %j to %j, reading the href from the vnode tree because serialize drops props', (input, expected) => {
    expect(firstHref(compiler(input, { forceBlock: true }))).toBe(expected)
  })
})

describe('override props that have no attribute form in the html compiler', () => {
  it('hands the element every value, leaving the DOM renderer to decide what each writes', () => {
    const noop = () => {}
    const result = compiler('# hi', {
      overrides: {
        h1: {
          props: {
            'data-a': false,
            'data-b': noop,
            'data-c': { x: 1 },
            'data-d': 'k',
            style: {},
          },
        },
      },
    })

    expect(
      treeProps(result).filter(
        ([name]) => name.startsWith('data-') || name === 'style'
      )
    ).toEqual([
      ['data-a', false],
      ['data-b', noop],
      ['data-c', { x: 1 }],
      ['data-d', 'k'],
      ['style', {}],
    ])
    expect(serialize(result)).toBe('<h1>hi</h1>')
  })
})

describe('render depth limit', () => {
  function vnodeDepth(tree: unknown): number {
    let depth = 0
    let current = tree
    while (current && typeof current === 'object') {
      if (Array.isArray(current)) {
        current = current[0]
      } else if ('children' in current) {
        depth++
        current = (current as VNode).children
      } else {
        break
      }
    }
    return depth
  }

  it.each([
    [$.MAX_RENDER_DEPTH - 1, $.MAX_RENDER_DEPTH - 1],
    [$.MAX_RENDER_DEPTH, $.MAX_RENDER_DEPTH],
    [$.MAX_RENDER_DEPTH + 1, $.MAX_RENDER_DEPTH],
    [$.MAX_RENDER_DEPTH * 2, $.MAX_RENDER_DEPTH],
  ])('renders %i nested block quotes %i levels deep', (count, expected) => {
    expect(vnodeDepth(astToJSX(quotesDeep(count), { wrapper: null }))).toBe(
      expected
    )
  })

  it.each([
    [$.MAX_RENDER_DEPTH, 'x'],
    [$.MAX_RENDER_DEPTH + 1, ''],
    [$.MAX_RENDER_DEPTH * 2, ''],
  ])('continues the depth through renderChildren in a renderRule for %i nested block quotes', (count, expected) => {
    expect<unknown>(
      astToJSX(quotesDeep(count), {
        wrapper: null,
        renderRule: (next, node, renderChildren) =>
          node.type === RuleType.blockQuote
            ? renderChildren(node.children)
            : next(),
      })
    ).toBe(expected)
  })
})

function ssr(input: string, options?: VueOptions) {
  const tree = compiler(input, options)
  return renderToString(createSSRApp({ render: () => tree }))
}

describe('a setext underline after a lazy line in a block quote', () => {
  it.each([
    ['> a\nb\n> ---', '<blockquote><h2 id="ab">a\nb</h2></blockquote>'],
    [
      '> a\nb\n>\n> c\n> ===',
      '<blockquote><p>a\nb</p><h1 id="c">c</h1></blockquote>',
    ],
    ['> a\nb\n===', '<blockquote><p>a\nb\n===</p></blockquote>'],
  ])('renders %j as %j', async (input, expected) => {
    expect(await ssr(input)).toBe(expected)
  })
})

describe('code span edge spaces', () => {
  it.each([
    ['` a `', '<code>a</code>'],
    ['` \t `', '<code>\t</code>'],
    ['`   `', '<code> </code>'],
  ])('renders %j as %j', async (input, expected) => {
    expect(await ssr(input)).toBe(expected)
  })
})

describe('code spans at the streaming edge', () => {
  it.each([
    ['x `` a ` b `` y', '<span>x <code>a ` b</code> y</span>'],
    ['x \\` y', 'x ` y'],
  ])('renders %j as %j with optimizeForStreaming, as without it', async (input, expected) => {
    expect(await ssr(input, { optimizeForStreaming: true })).toBe(expected)
    expect(await ssr(input)).toBe(expected)
  })
})

describe('a bare email address with an underscore', () => {
  it.each([
    ['foo@a_b.c', '<a href="mailto:foo@a_b.c">foo@a_b.c</a>'],
    ['foo@a.b_c.d', '<a href="mailto:foo@a.b_c.d">foo@a.b_c.d</a>'],
    ['a.b-c_d@a.b_', 'a.b-c_d@a.b_'],
  ])('renders %j as %j', async (input, expected) => {
    expect(await ssr(input)).toBe(expected)
  })
})

describe('entity text in image alt and link title', () => {
  it('shows the literal text &copy; in an image alt', async () => {
    expect(await ssr('![&amp;copy;](x)')).toBe('<img alt="&amp;copy;" src="x">')
  })

  it('shows the literal text &copy; in a link title', async () => {
    expect(await ssr('[a](x "&amp;copy;")')).toBe(
      '<a href="x" title="&amp;copy;">a</a>'
    )
  })
})

describe('frontmatter above a reference definition', () => {
  const input = '---\ntitle: x\n---\n\n# H\n\n[a]\n\n[a]: /u'

  it('drops the frontmatter and links the reference', async () => {
    expect(await ssr(input)).toBe(
      '<div><h1 id="h">H</h1><p><a href="/u">a</a></p></div>'
    )
  })

  it('keeps the frontmatter with preserveFrontmatter and links the reference', async () => {
    expect(await ssr(input, { preserveFrontmatter: true })).toBe(
      '<div><pre>---\ntitle: x\n---</pre><h1 id="h">H</h1><p><a href="/u">a</a></p></div>'
    )
  })

  it('keeps a document that is only frontmatter, closed at the end of input, as frontmatter', async () => {
    expect(
      await ssr('---\ntitle: Draft\n---', { preserveFrontmatter: true })
    ).toBe('<pre>---\ntitle: Draft\n---</pre>')
  })
})
