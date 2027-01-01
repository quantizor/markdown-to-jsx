import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import type { JSX } from 'solid-js'
import { astToHTML, compiler as htmlCompiler } from './html.ts'
import { compiler as markdownCompiler } from './markdown.ts'
import { astToNative, compiler as nativeCompiler } from './native.tsx'
import { parser } from './parse.ts'
import {
  astToJSX as reactAstToJSX,
  compiler as reactCompiler,
} from './react.tsx'
import {
  astToJSX as solidAstToJSX,
  compiler as solidCompiler,
} from './solid.tsx'
import { elementTypes, treeProps } from './test-tree.ts'
import { astToJSX as vueAstToJSX, compiler as vueCompiler } from './vue.tsx'

interface DangerCase {
  id: string
  md: string
  absentFromHtml: string[]
  absentFromMarkdown: string[]
  absentFromNativeProps?: string[]
}

const LINK_PROPS = ['href', 'onPress']

const CASES: DangerCase[] = [
  {
    id: 'javascript-href',
    md: '[x](javascript:alert(1))',
    absentFromHtml: ['javascript:'],
    absentFromMarkdown: ['javascript:'],
    absentFromNativeProps: LINK_PROPS,
  },
  {
    id: 'javascript-href-encoded',
    md: '[x](java%73cript:alert(1))',
    absentFromHtml: ['javascript:', 'java%73cript'],
    absentFromMarkdown: ['javascript:', 'java%73cript'],
    absentFromNativeProps: LINK_PROPS,
  },
  {
    id: 'javascript-href-entity',
    md: '[x](&#106;avascript:alert(1))',
    absentFromHtml: ['javascript:'],
    absentFromMarkdown: ['javascript:'],
    absentFromNativeProps: LINK_PROPS,
  },
  {
    id: 'javascript-href-named-entity',
    md: '<a href="javascript&colon;alert(1)">x</a>',
    absentFromHtml: ['alert(1)'],
    absentFromMarkdown: ['alert(1)'],
    absentFromNativeProps: LINK_PROPS,
  },
  {
    id: 'javascript-href-named-entity-tab',
    md: '<a href="java&Tab;script:alert(1)">x</a>',
    absentFromHtml: ['alert(1)'],
    absentFromMarkdown: ['alert(1)'],
    absentFromNativeProps: LINK_PROPS,
  },
  {
    id: 'javascript-href-control-character',
    md: '<a href="java\u0001script:alert(1)">x</a>',
    absentFromHtml: ['alert(1)'],
    absentFromMarkdown: ['alert(1)'],
    absentFromNativeProps: LINK_PROPS,
  },
  {
    id: 'formaction-button',
    md: '<button formaction="javascript:alert(1)">b</button>',
    absentFromHtml: ['alert(1)'],
    absentFromMarkdown: ['alert(1)'],
  },
  {
    id: 'formaction-input',
    md: '<input type="image" formaction="javascript:alert(1)">',
    absentFromHtml: ['alert(1)'],
    absentFromMarkdown: ['alert(1)'],
  },
  {
    id: 'onerror-attr',
    md: '<img src="x" onerror="alert(1)">',
    absentFromHtml: ['onerror'],
    absentFromMarkdown: ['onerror'],
  },
  {
    id: 'onclick-attr',
    md: '<div onclick="alert(1)">x</div>',
    absentFromHtml: ['onclick'],
    absentFromMarkdown: ['onclick'],
  },
  {
    id: 'srcdoc',
    md: '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
    absentFromHtml: ['srcdoc'],
    absentFromMarkdown: ['srcdoc'],
  },
  {
    id: 'style-js-url',
    md: '<div style="background:url(javascript:alert(1))">x</div>',
    absentFromHtml: ['javascript:'],
    absentFromMarkdown: ['javascript:'],
  },
  {
    id: 'style-js-url-css-comment',
    md: '<div style="background:url(/**/javascript:alert(1))">x</div>',
    absentFromHtml: ['javascript:'],
    absentFromMarkdown: ['javascript:'],
  },
  {
    id: 'style-js-url-css-escape',
    md: '<div style="background:url(\\6a avascript:alert(1))">x</div>',
    absentFromHtml: ['6a avascript'],
    absentFromMarkdown: ['6a avascript'],
  },
  {
    id: 'style-js-image-set',
    md: '<div style="background:image-set(&quot;javascript:alert(1)&quot; 1x)">x</div>',
    absentFromHtml: ['javascript:'],
    absentFromMarkdown: ['javascript:'],
  },
  {
    id: 'style-expression',
    md: '<div style="width:expression(alert(1))">x</div>',
    absentFromHtml: ['expression('],
    absentFromMarkdown: ['expression('],
  },
  {
    id: 'style-expression-comment-split',
    md: '<div style="width:expr/**/ession(alert(1))">x</div>',
    absentFromHtml: ['ession(alert'],
    absentFromMarkdown: ['ession(alert'],
  },
  {
    id: 'style-moz-binding',
    md: '<div style="-moz-binding:url(x.xml#xss)">x</div>',
    absentFromHtml: ['binding'],
    absentFromMarkdown: ['binding'],
  },
  {
    id: 'style-ie-behavior',
    md: '<div style="behavior:url(x.htc)">x</div>',
    absentFromHtml: ['behavior'],
    absentFromMarkdown: ['behavior'],
  },
  {
    id: 'image-javascript-tab',
    md: '![x](<java\tscript:alert(1)>)',
    absentFromHtml: ['javascript:', 'script:alert'],
    absentFromMarkdown: ['javascript:', 'script:alert'],
  },
  {
    id: 'image-javascript-tab-entity-mixed-case',
    md: '![x](JaVa&#9;ScRiPt:alert(1))',
    absentFromHtml: ['javascript:', 'script:alert'],
    absentFromMarkdown: ['javascript:', 'script:alert'],
  },
  {
    id: 'image-javascript-percent-control',
    md: '![x](java%01script:alert(1))',
    absentFromHtml: ['javascript:', 'script:alert', '%01'],
    absentFromMarkdown: ['javascript:', 'script:alert', '%01'],
  },
  {
    id: 'image-raw-control-character-encoded-in-every-output',
    md: '![x](java\u0001script:alert(1))',
    absentFromHtml: ['\u0001', '\\u0001'],
    absentFromMarkdown: ['\u0001'],
  },
  {
    id: 'meta-refresh-javascript',
    md: '<meta http-equiv="refresh" content="0;url=javascript:alert(1)">',
    absentFromHtml: ['javascript:'],
    absentFromMarkdown: ['javascript:'],
  },
  {
    id: 'meta-refresh-uppercase-spaced-quoted',
    md: `<meta http-equiv="refresh" content="0; URL = 'JavaScript:alert(1)'">`,
    absentFromHtml: ['javascript:'],
    absentFromMarkdown: ['javascript:'],
  },
  {
    id: 'meta-refresh-entity',
    md: '<meta http-equiv="refresh" content="0;url=&#106;avascript:alert(1)">',
    absentFromHtml: ['javascript:', '&#106;'],
    absentFromMarkdown: ['javascript:', '&#106;'],
  },
  {
    id: 'meta-refresh-percent',
    md: '<meta http-equiv="refresh" content="0;url=java%73cript:alert(1)">',
    absentFromHtml: ['java%73cript'],
    absentFromMarkdown: ['java%73cript'],
  },
  {
    id: 'meta-refresh-data',
    md: '<meta http-equiv="refresh" content="0; url=data:text/html,x">',
    absentFromHtml: ['data:text/html'],
    absentFromMarkdown: ['data:text/html'],
  },
  {
    id: 'meta-refresh-no-url-prefix',
    md: '<meta http-equiv="refresh" content="0;javascript:alert(1)">',
    absentFromHtml: ['javascript:'],
    absentFromMarkdown: ['javascript:'],
  },
  {
    id: 'svg-data-link',
    md: '[x](data:image/svg+xml;base64,PHN2Zz4=)',
    absentFromHtml: ['data:image/svg'],
    absentFromMarkdown: ['data:image/svg'],
    absentFromNativeProps: LINK_PROPS,
  },
  {
    id: 'svg-data-link-uppercase-spaced',
    md: '[x](<DATA:Image/SVG+XML ;base64,PHN2Zz4=>)',
    absentFromHtml: ['data:image/svg'],
    absentFromMarkdown: ['data:image/svg'],
    absentFromNativeProps: LINK_PROPS,
  },
  {
    id: 'svg-data-link-percent-plus',
    md: '[x](data:image/svg%2Bxml;base64,PHN2Zz4=)',
    absentFromHtml: ['data:image/svg'],
    absentFromMarkdown: ['data:image/svg'],
    absentFromNativeProps: LINK_PROPS,
  },
  {
    id: 'svg-data-autolink',
    md: '<data:image/svg+xml;base64,PHN2Zz4=>',
    absentFromHtml: ['href="data:image/svg', '"href":"data:image/svg'],
    absentFromMarkdown: ['](data:image/svg', '<data:image/svg'],
    absentFromNativeProps: LINK_PROPS,
  },
  {
    id: 'svg-data-raw-anchor',
    md: '<a href="data:image/svg+xml;base64,PHN2Zz4=">x</a>',
    absentFromHtml: ['data:image/svg'],
    absentFromMarkdown: ['data:image/svg'],
    absentFromNativeProps: LINK_PROPS,
  },
  {
    id: 'svg-data-object',
    md: '<object data="data:image/svg+xml;base64,PHN2Zz4="></object>',
    absentFromHtml: ['data:image/svg'],
    absentFromMarkdown: ['data:image/svg'],
  },
  {
    id: 'svg-data-embed-entity',
    md: '<embed src="data&colon;image/svg+xml;base64,PHN2Zz4=">',
    absentFromHtml: ['data:image/svg', 'data&colon;image'],
    absentFromMarkdown: ['data:image/svg', 'data&colon;image'],
  },
  {
    id: 'svg-data-meta-refresh',
    md: '<meta http-equiv="refresh" content="0; URL=\'data:image/svg+xml;base64,PHN2Zz4=\'">',
    absentFromHtml: ['data:image/svg'],
    absentFromMarkdown: ['data:image/svg'],
  },
]

const KEPT_VALUES = [
  [
    'an SVG data URL in a raw image tag, which a browser reads as img',
    '<image src="data:image/svg+xml;base64,PHN2Zz4=">',
    'data:image/svg+xml;base64,PHN2Zz4=',
  ],
  [
    'an SVG data URL in a markdown image',
    '![x](data:image/svg+xml;base64,PHN2Zz4=)',
    'data:image/svg+xml;base64,PHN2Zz4=',
  ],
  [
    'an SVG data URL in a raw img',
    '<img src="data:image/svg+xml;base64,PHN2Zz4=">',
    'data:image/svg+xml;base64,PHN2Zz4=',
  ],
  [
    'a scroll-behavior style',
    '<div style="scroll-behavior:smooth">x</div>',
    'smooth',
  ],
  [
    'an https background style',
    '<div style="background:url(https://example.com/a.png)">x</div>',
    'https://example.com/a.png',
  ],
  [
    'a PNG data URL background style',
    '<div style="background:url(&quot;data:image/png;base64,AA==&quot;)">x</div>',
    'data:image/png;base64,AA==',
  ],
  [
    'a safe attr:style string',
    '<div attr:style="color: red">x</div>',
    'color: red',
  ],
] as const

function dumpJsx(value: unknown): string {
  return JSON.stringify(value)
}

function assertNoScriptElement(tree: unknown): void {
  expect(elementTypes(tree)).not.toContain('script')
}

describe('a safe value next to a blocked one', () => {
  for (const [shape, md, kept] of KEPT_VALUES) {
    it.each([
      ['html', () => htmlCompiler(md)],
      ['markdown', () => markdownCompiler(md)],
      ['react', () => dumpJsx(reactCompiler(md))],
      ['solid', () => dumpJsx(solidCompiler(md))],
      ['vue', () => dumpJsx(vueCompiler(md))],
      ['native', () => dumpJsx(nativeCompiler(md))],
    ] as const)(`stays in %s output for ${shape}`, (_name, run) => {
      expect(run()).toContain(kept)
    })
  }
})

describe('a brace handler on a tag `overrides` registers', () => {
  const md = '<Card onclick={alert(1)}>x</Card>'
  const element = { Card: { component: 'a' as const } }

  it.each([
    ['html', () => htmlCompiler(md, { overrides: element })],
    ['markdown', () => markdownCompiler(md, { overrides: element })],
    ['react', () => dumpJsx(reactCompiler(md, { overrides: element }))],
    ['solid', () => dumpJsx(solidCompiler(md, { overrides: element }))],
    ['vue', () => dumpJsx(vueCompiler(md, { overrides: element }))],
    ['native', () => dumpJsx(nativeCompiler(md, { overrides: element }))],
  ] as const)('leaves %s output no handler when the override renders an element', (_name, run) => {
    expect(run()).not.toContain('alert(1)')
  })
})

describe('a colon inside an attribute name', () => {
  const inputs = [
    ['<a h:ref="javascript:alert(1)">x</a>', 'href', {}],
    ['<a :href="javascript:alert(1)">x</a>', 'href', {}],
    ['<iframe s:rcdoc="<b>x</b>"></iframe>', 'srcdoc', { tagfilter: false }],
    [
      '<Card dangerously:setInnerHTML={{"__html":"<img src=x>"}} />',
      'dangerouslysetinnerhtml',
      { overrides: { Card: { component: 'div' } } },
    ],
    ['<div dangerously:setInnerHTML="x" />', 'dangerouslysetinnerhtml', {}],
  ] as const

  for (const [md, target, options] of inputs) {
    it.each([
      ['react', () => reactCompiler(md, options)],
      ['solid', () => solidCompiler(md, options)],
      ['vue', () => vueCompiler(md, options)],
      ['native', () => nativeCompiler(md, options)],
    ] as const)(`never reaches %s output as ${target} from ${md}`, (_name, run) => {
      const names = treeProps(run()).map(([name]) => name)
      expect(names.filter(name => name.toLowerCase() === target)).toEqual([])
    })
  }

  it.each([
    ['html', htmlCompiler],
    ['markdown', markdownCompiler],
  ] as const)('stays written with its colon in %s output', (_name, compile) => {
    expect(inputs.map(([md, , options]) => compile(md, options))).toEqual([
      expect.stringContaining('h:ref="javascript:alert(1)"'),
      expect.stringContaining(':href="javascript:alert(1)"'),
      expect.stringContaining('s:rcdoc="<b>x</b>"'),
      expect.stringContaining('dangerously:setInnerHTML='),
      expect.stringContaining('dangerously:setInnerHTML="x"'),
    ])
  })
})

describe('an attribute name that reaches the page as another one', () => {
  const svg = '<svg><a><text>x</text></a></svg>'

  it.each([
    [
      '<svg><a xlink::href="javascript:alert(1)"><text>x</text></a></svg>',
      svg,
      'href',
    ],
    [
      '<svg><a xlink:href:="javascript:alert(1)"><text>x</text></a></svg>',
      svg,
      'href',
    ],
    [
      '<svg><a XLINK:HREF:x="javascript:alert(1)"><text>x</text></a></svg>',
      svg,
      'href',
    ],
    [
      '<a href="foo:x" protocol="javascript:">x</a>',
      '<a href="foo:x">x</a>',
      'protocol',
    ],
    [
      '<a href="foo:x" prop:Protocol="&#106;avascript">x</a>',
      '<a href="foo:x">x</a>',
      'protocol',
    ],
    [
      '<a href="foo:x" protocol="data:image">x</a>',
      '<a href="foo:x">x</a>',
      'protocol',
    ],
    [
      '<button is="x" form-action="javascript:alert(1)">x</button>',
      '<button is="x">x</button>',
      'action',
    ],
    ['<b is="x" prop:inner-html="<i>y</i>">x</b>', '<b is="x">x</b>', 'inner'],
    ['<b is="x" inner-h-t-m-l="<i>y</i>">x</b>', '<b is="x">x</b>', 'inner'],
  ])('is gone from %j in every output', (md, screened, target) => {
    const names = [reactCompiler, solidCompiler, vueCompiler, nativeCompiler]
      .flatMap(compile => treeProps(compile(md)))
      .map(([name]) => name.toLowerCase())
    expect(names.filter(name => name.includes(target))).toEqual([])
    expect(htmlCompiler(md)).toBe(`<p>${screened}</p>`)
    expect(markdownCompiler(md)).toBe(screened.replace('<a>', '<a >'))
  })

  it.each([
    '<a href="/u" protocol="https">x</a>',
    '<b a:b:c="d">x</b>',
    '<b data-inner="d" form-action="/u">x</b>',
  ])('stays in %j when its value is harmless', md => {
    expect(htmlCompiler(md)).toBe(`<p>${md}</p>`)
    expect(markdownCompiler(md)).toBe(md)
  })
})

describe('a code fence info string naming a renderer property', () => {
  const md =
    '```js is="x" inner-h-t-m-l="y<img src=x onerror=alert(1)>" protocol="javascript:"\nz\n```'

  it.each([
    ['react', reactCompiler],
    ['solid', solidCompiler],
    ['vue', vueCompiler],
    ['native', nativeCompiler],
  ] as const)('gives %s output no such prop, with raw HTML parsing off', (_name, compile) => {
    const names = treeProps(compile(md, { disableParsingRawHTML: true })).map(
      ([name]) => name
    )
    expect(names.filter(name => /inner|protocol/i.test(name))).toEqual([])
  })

  it('writes neither in the string outputs', () => {
    const options = { disableParsingRawHTML: true }
    expect(htmlCompiler(md, options)).toBe(
      '<pre><code is="x" class="language-js">z</code></pre>'
    )
    expect(markdownCompiler(md, options)).toBe('```js\nz\n```')
  })
})

describe('a brace array on a component-like tag', () => {
  const md =
    '<svg><a><Anim attributeName={["href"]} to="javascript:alert(1)" begin="0s" /><text>x</text></a></svg>'
  const overrides = { Anim: { component: 'animate' as const } }

  it.each([
    ['html', () => htmlCompiler(md, { overrides })],
    ['markdown', () => markdownCompiler(md, { overrides })],
    ['react', () => dumpJsx(reactCompiler(md, { overrides }))],
    ['solid', () => dumpJsx(solidCompiler(md, { overrides }))],
    ['vue', () => dumpJsx(vueCompiler(md, { overrides }))],
    ['native', () => dumpJsx(nativeCompiler(md, { overrides }))],
  ] as const)('leaves %s output no attributeName that names href', (_name, run) => {
    expect(run().toLowerCase().indexOf('attributename')).toBe(-1)
  })
})

describe('a fenced code block with a raw-text tag inside an HTML block', () => {
  const md = '<details>\n\n```js\n<script>x</script>\n```\n\n</details>'

  it('keeps the fenced code block inside details in html and markdown outputs', () => {
    expect(htmlCompiler(md)).toBe(
      '<details><pre><code class="language-js">&lt;script&gt;x&lt;/script&gt;</code></pre></details>'
    )
    expect(markdownCompiler(md)).toBe(md)
  })

  it.each([
    ['react', reactCompiler],
    ['solid', solidCompiler],
    ['vue', vueCompiler],
  ] as const)('keeps the fenced code block inside details in %s output', (_name, compile) => {
    expect(elementTypes(compile(md))).toEqual(['details', 'pre', 'code'])
  })

  it('keeps the fenced code block inside details in native output', () => {
    const plain = '<details>\n\n```js\nconst x = 1;\n```\n\n</details>'
    expect(dumpJsx(nativeCompiler(md))).toBe(
      dumpJsx(nativeCompiler(plain)).replace(
        'const x = 1;',
        '<script>x</script>'
      )
    )
  })
})

describe('security sink parity', () => {
  for (const c of CASES) {
    it(`html: ${c.id}`, () => {
      const out = htmlCompiler(c.md)
      for (const needle of c.absentFromHtml) {
        expect(out.toLowerCase()).not.toContain(needle.toLowerCase())
      }
    })

    it(`markdown: ${c.id}`, () => {
      const out = markdownCompiler(c.md)
      for (const needle of c.absentFromMarkdown) {
        expect(out.toLowerCase()).not.toContain(needle.toLowerCase())
      }
    })

    it(`react: ${c.id}`, () => {
      const out = dumpJsx(reactCompiler(c.md))
      for (const needle of c.absentFromHtml) {
        expect(out.toLowerCase()).not.toContain(needle.toLowerCase())
      }
    })

    it(`solid: ${c.id}`, () => {
      const out = dumpJsx(solidCompiler(c.md))
      for (const needle of c.absentFromHtml) {
        expect(out.toLowerCase()).not.toContain(needle.toLowerCase())
      }
    })

    it(`vue: ${c.id}`, () => {
      const out = dumpJsx(vueCompiler(c.md))
      for (const needle of c.absentFromHtml) {
        expect(out.toLowerCase()).not.toContain(needle.toLowerCase())
      }
    })

    it(`native: ${c.id}`, () => {
      const tree = nativeCompiler(c.md)
      const out = dumpJsx(tree)
      for (const needle of c.absentFromHtml) {
        expect(out.toLowerCase()).not.toContain(needle.toLowerCase())
      }

      const propNames = treeProps(tree).map(([name]) => name)
      for (const prop of c.absentFromNativeProps ?? []) {
        expect(propNames).not.toContain(prop)
      }
    })
  }

  it('finds a script element in React, Solid, and Vue tree shapes', () => {
    expect(
      elementTypes({
        type: 'div',
        props: { children: [{ type: 'script', props: { children: 'x' } }] },
      })
    ).toEqual(['div', 'script'])
    expect(
      elementTypes({
        t: 'div',
        p: { children: [{ t: 'script', p: { children: 'x' } }] },
      })
    ).toEqual(['div', 'script'])
    expect(
      elementTypes({
        type: 'div',
        props: {},
        children: [{ type: 'script', props: {}, children: 'x' }],
      })
    ).toEqual(['div', 'script'])
    expect(
      elementTypes({
        type: 'div',
        props: {},
        children: {
          default: () => [{ type: 'script', props: {}, children: 'x' }],
        },
      })
    ).toEqual(['div', 'script'])
  })

  it('tagfilter escapes script for html and JSX compilers (markdown is fidelity)', () => {
    const md = '<script>alert(1)</script>'
    expect(htmlCompiler(md)).toContain('&lt;script')
    expect(htmlCompiler(md)).not.toMatch(/<script>/i)

    assertNoScriptElement(reactCompiler(md))
    assertNoScriptElement(solidCompiler(md))
    assertNoScriptElement(vueCompiler(md))
    assertNoScriptElement(nativeCompiler(md))

    expect(markdownCompiler(md)).toContain('<script>')
  })
})

describe('attributes a DOM setter rejects', () => {
  const md =
    '<input type="file" value="x"> <x-y outerText="a" insertBefore="b" mine="c">y</x-y>'
  const propNames = (tree: unknown) =>
    treeProps(tree)
      .map(([name]) => name)
      .filter(name => /value|text|before|mine/i.test(name))

  class FakeElement {
    get outerText() {
      return ''
    }
    insertBefore() {}
  }

  beforeEach(() => {
    Object.defineProperty(globalThis, 'HTMLElement', {
      configurable: true,
      value: FakeElement,
    })
  })

  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'HTMLElement')
  })

  it('has Vue write a native member and a file input value as attributes', async () => {
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {},
    })
    const inDom: typeof import('./vue.tsx') = await import(`./vue.tsx?${'dom'}`)
    Reflect.deleteProperty(globalThis, 'document')
    expect(propNames(inDom.compiler(md)).sort()).toEqual([
      '^insertBefore',
      '^outerText',
      '^value',
      'mine',
    ])
  })

  it('leaves React no property of the element to set', () => {
    expect(propNames(reactCompiler(md))).toEqual(['outertext', 'mine'])
  })

  it.each([
    ['solid', solidCompiler],
    ['vue', vueCompiler],
    ['native', nativeCompiler],
  ] as const)('keeps the names in %s output, which this module loaded without a DOM', (_name, compile) => {
    expect(propNames(compile(md))).toEqual([
      'value',
      'outerText',
      'insertBefore',
      'mine',
    ])
  })

  it('keeps the names in the string outputs', () => {
    expect(htmlCompiler(md)).toBe(`<p>${md}</p>`)
    expect(markdownCompiler(md)).toBe(md)
  })
})

describe('non-function handler and brace-prop screening parity', () => {
  const registered = { Btn: { props: {} } }
  const Echo = (props: Record<string, unknown>) => JSON.stringify(props)
  const SolidEcho = (props: Record<string, unknown>) =>
    ({ p: props, t: 'div' }) as unknown as JSX.Element
  const component = { Btn: Echo }
  const solidComponent = { Btn: SolidEcho }

  it.each([
    '<Btn onclick={alert(1)}>x</Btn>',
    '<Btn ONERROR={window.__pwn=1}>x</Btn>',
    '<Btn Onclick={alert(1)}>x</Btn>',
    '<Btn attr:onerror={alert(1)}>x</Btn>',
    '<Btn attr:onClick={alert(1)}>x</Btn>',
    '<Btn bool:onerror={true}>x</Btn>',
    '<Btn prop:onerror={alert(1)}>x</Btn>',
    '<Btn on:error={alert(1)}>x</Btn>',
    '<Btn oncapture:error={alert(1)}>x</Btn>',
    '<Btn ONERROR>x</Btn>',
    '<Btn attr:onerror>x</Btn>',
  ])('drops non-function handler %s across all six compilers', md => {
    expect(htmlCompiler(md, { overrides: registered })).toBe('<Btn >x</Btn>')
    expect(markdownCompiler(md, { overrides: registered })).toBe(
      '<Btn >x</Btn>'
    )
    expect(treeProps(reactCompiler(md, { overrides: component }))).toEqual([
      ['className', undefined],
    ])
    expect(treeProps(solidCompiler(md, { overrides: solidComponent }))).toEqual(
      []
    )
    expect(treeProps(vueCompiler(md, { overrides: component }))).toEqual([
      ['key', 0],
    ])
    expect(treeProps(nativeCompiler(md, { overrides: component }))).toEqual([
      ['style', [{ fontSize: 16, lineHeight: 24 }, undefined]],
    ])
  })

  it.each([
    '<Btn style={background:url(javascript:alert(1))}>x</Btn>',
    '<Btn attr:style={{"\\u0062ehavior":"url(x.htc)"}}>x</Btn>',
    '<Btn style={[{"background":"url(\\u006aavascript:alert(1))"}]}>x</Btn>',
    '<Btn content={0;url=javascript:alert(1)}>x</Btn>',
    '<Btn content={"0;url=javascript:alert(1)"}>x</Btn>',
    '<Btn content={0;url=data:image/svg+xml;base64,PHN2Zz4=}>x</Btn>',
    '<Btn action={data:image/svg+xml;base64,PHN2Zz4=}>x</Btn>',
    '<Btn action={"data:image/svg+xml;base64,PHN2Zz4="}>x</Btn>',
    '<Btn action={ ["javascript:alert(1)"] }>x</Btn>',
    '<Btn attributeName={ ["href"] }>x</Btn>',
  ])('drops unsafe brace prop %s across all six compilers', md => {
    expect(htmlCompiler(md, { overrides: registered })).toBe('<Btn >x</Btn>')
    expect(markdownCompiler(md, { overrides: registered })).toBe(
      '<Btn >x</Btn>'
    )
    expect(treeProps(reactCompiler(md, { overrides: component }))).toEqual([
      ['className', undefined],
    ])
    expect(treeProps(solidCompiler(md, { overrides: solidComponent }))).toEqual(
      []
    )
    expect(treeProps(vueCompiler(md, { overrides: component }))).toEqual([
      ['key', 0],
    ])
    expect(treeProps(nativeCompiler(md, { overrides: component }))).toEqual([
      ['style', [{ fontSize: 16, lineHeight: 24 }, undefined]],
    ])
  })

  it('rejects data:image/svg+xml on overridden Image tags across all six compilers', () => {
    const md = '<Image href="data:image/svg+xml;base64,PHN2Zz4=" />'
    const asLink = { Image: { component: 'a' as const } }
    const asComp = { Image: Echo }
    const asSolidComp = { Image: SolidEcho }
    expect(htmlCompiler(md, { overrides: asLink })).toBe('<a ></a>')
    expect(markdownCompiler(md, { overrides: asLink })).toBe('<a></a>')
    expect(treeProps(reactCompiler(md, { overrides: asComp }))).toEqual([
      ['className', undefined],
    ])
    expect(treeProps(solidCompiler(md, { overrides: asSolidComp }))).toEqual([])
    expect(treeProps(vueCompiler(md, { overrides: asComp }))).toEqual([
      ['key', 0],
    ])
    expect(treeProps(nativeCompiler(md, { overrides: asComp }))).toEqual([
      ['style', undefined],
    ])
  })

  it('rejects data:image/svg+xml on overridden markdown images across all five non-markdown compilers', () => {
    const svgUrl =
      'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+'
    const md = `![x](${svgUrl})`
    const asIframe = { img: { component: 'iframe' as const } }
    const asComp = { img: Echo }
    const asSolidComp = { img: SolidEcho }

    expect(htmlCompiler(md, { overrides: asIframe })).toBe(
      '<p><iframe src="" alt="x" /></p>'
    )
    expect(treeProps(reactCompiler(md, { overrides: asIframe }))).toEqual([
      ['alt', 'x'],
      ['title', undefined],
      ['src', undefined],
      ['className', undefined],
    ])
    expect(treeProps(reactCompiler(md, { overrides: asComp }))).toEqual([
      ['alt', 'x'],
      ['title', undefined],
      ['src', undefined],
      ['className', undefined],
    ])
    expect(treeProps(solidCompiler(md, { overrides: asIframe }))).toEqual([
      ['alt', 'x'],
      ['title', undefined],
      ['src', undefined],
    ])
    expect(treeProps(solidCompiler(md, { overrides: asSolidComp }))).toEqual([
      ['alt', 'x'],
      ['title', undefined],
      ['src', undefined],
    ])
    expect(treeProps(vueCompiler(md, { overrides: asIframe }))).toEqual([
      ['key', 0],
      ['alt', 'x'],
      ['title', undefined],
      ['src', undefined],
    ])
    expect(treeProps(vueCompiler(md, { overrides: asComp }))).toEqual([
      ['key', 0],
      ['alt', 'x'],
      ['title', undefined],
      ['src', undefined],
    ])
    expect(treeProps(nativeCompiler(md, { overrides: asComp }))).toEqual([])
  })

  it('rejects data:image/svg+xml on render-time overridden HTML img nodes in astToHTML and astToJSX', () => {
    const svgUrl =
      'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+'
    const ast = parser(`<img src="${svgUrl}">`)
    const asIframe = { img: 'iframe' as const }
    const asComp = { img: Echo }
    const asSolidComp = { img: SolidEcho }

    expect(astToHTML(ast, { overrides: asIframe })).toBe('<iframe></iframe>')
    expect(treeProps(reactAstToJSX(ast, { overrides: asComp }))).toEqual([
      ['className', undefined],
    ])
    expect(treeProps(solidAstToJSX(ast, { overrides: asSolidComp }))).toEqual(
      []
    )
    expect(treeProps(vueAstToJSX(ast, { overrides: asComp }))).toEqual([
      ['key', 0],
    ])
    expect(treeProps(astToNative(ast, { overrides: asComp }))).toEqual([
      ['style', undefined],
    ])
  })

  it.each([
    [
      'list item after div with unsafe textarea',
      '- <div>\n  <textarea title="<img onerror=1>">\n  </div>\n- <script>alert(1)</script>',
      '<ul><li><div>&lt;textarea title="&lt;img onerror=1>">\n&lt;/div></li><li>&lt;script&gt;alert(1)&lt;/script&gt;</li></ul>',
    ],
    [
      'list item after inline raw markup with unsafe textarea',
      '- x <?><textarea 0=1 onclick=1> ?>\n- <script>alert(1)</script>',
      '<ul><li>x <?>&lt;textarea 0=1 onclick=1> ?></li><li>&lt;script&gt;alert(1)&lt;/script&gt;</li></ul>',
    ],
    [
      'inline pre with unclosed unsafe textarea',
      'x <pre><textarea 0=1 onclick=1></pre><script>alert(1)</script>',
      '<p>x <pre>&lt;textarea 0=1 onclick=1></pre>&lt;script&gt;alert(1)&lt;/script&gt;</p>',
    ],
    [
      'nested span with raw markup unclosed textarea',
      'x <span><?><textarea 0=1 onclick=1> ?></span><script>alert(1)</script>',
      '<p>x <span><?>&lt;textarea 0=1 onclick=1> ?></span>&lt;script&gt;alert(1)&lt;/script&gt;</p>',
    ],
    [
      'link text with raw markup unclosed textarea',
      'x [<?><textarea 0=1 onclick=1> ?>](/u)<script>alert(1)</script>',
      '<p>x <a href="/u"><?>&lt;textarea 0=1 onclick=1> ?></a>&lt;script&gt;alert(1)&lt;/script&gt;</p>',
    ],
    [
      'table cell with raw markup unclosed textarea',
      '| a | b |\n| - | - |\n| <?><textarea 0=1 onclick=1> ?> | <script>alert(1)</script> |',
      '<table><thead><tr><th>a</th><th>b</th></tr></thead><tbody><tr><td><?>&lt;textarea 0=1 onclick=1> ?></td><td>&lt;script&gt;alert(1)&lt;/script&gt;</td></tr></tbody></table>',
    ],
    [
      'same-paragraph svg opener before CDATA',
      'x <?><svg 0=1 onclick=1> ?><![CDATA[<script>alert(1)</script>]]>',
      '<p>x <?>&lt;svg 0=1 onclick=1> ?>&lt;![CDATA[&lt;script&gt;alert(1)&lt;/script&gt;]]&gt;</p>',
    ],
  ])('neutralizes trailing script across %s', (_label, md, expectedHtml) => {
    expect(htmlCompiler(md)).toBe(expectedHtml)
    assertNoScriptElement(reactCompiler(md))
    assertNoScriptElement(solidCompiler(md))
    assertNoScriptElement(vueCompiler(md))
    assertNoScriptElement(nativeCompiler(md))
  })

  it('keeps Object.prototype property entity names as literal text across all 6 compilers', () => {
    const md = '&constructor;&toString;&hasOwnProperty;'
    expect(htmlCompiler(md)).toBe(
      '<p>&amp;constructor;&amp;toString;&amp;hasOwnProperty;</p>'
    )
    expect(markdownCompiler(md)).toBe(
      '&amp;constructor;&amp;toString;&amp;hasOwnProperty;'
    )
    expect(reactCompiler(md)).toBe(md)
    expect(solidCompiler(md)).toBe(md)
    expect(vueCompiler(md) as unknown).toBe(md)
    expect(
      (nativeCompiler(md) as { props: { children: string } }).props.children
    ).toBe(md)
  })

  it('drops unsafe style containing fake comment inside quotes across all 6 compilers', () => {
    const md = `<div style="a: '/*'; background: url(javascript:alert(1))">x</div>`
    expect(htmlCompiler(md)).toBe('<div >x</div>')
    expect(markdownCompiler(md)).toBe('<div >x</div>')
    expect(treeProps(reactCompiler(md))).toEqual([])
    expect(treeProps(solidCompiler(md))).toEqual([])
    expect(treeProps(vueCompiler(md))).toEqual([['key', 0]])
    expect(treeProps(nativeCompiler(md))).toEqual([
      ['style', [{ fontSize: 16, lineHeight: 24 }, undefined]],
    ])
  })
})
