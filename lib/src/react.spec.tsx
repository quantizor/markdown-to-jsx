/// <reference path="./theredoc.d.ts" />

import { afterEach, describe, expect, it, mock, spyOn } from 'bun:test'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as React from 'react'
import { renderToStaticMarkup, renderToString } from 'react-dom/server'
import theredoc from 'theredoc'
import { $ } from './constants.ts'
import { compiler as normalizeMarkdown } from './markdown.ts'
import Markdown, {
  astToJSX,
  compiler,
  parser,
  RuleType,
  sanitizer,
} from './react.tsx'
import { supportsRawElements } from './runtime-probe.ts'
import { quotesDeep, storedAST, treeProps } from './test-tree.ts'
import type { MarkdownToJSX } from './types.ts'

const root = { innerHTML: '' }

function render(jsx: React.ReactNode) {
  root.innerHTML = renderToString(jsx as React.ReactElement)
}

function html(markdown: string, options: MarkdownToJSX.Options) {
  render(compiler(markdown, options))
  return root.innerHTML
}

afterEach(() => {
  root.innerHTML = ''
  mock.clearAllMocks()
})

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

it('keeps adjacent lists distinct after Markdown serialization', () => {
  expect(renderToStaticMarkup(compiler(normalizeMarkdown('- a\n\n* b')))).toBe(
    '<div><ul><li>a</li></ul><ul><li>b</li></ul></div>'
  )
})

it('should handle a basic string', () => {
  render(compiler('Hello.'))

  expect(root.innerHTML).toBe('Hello.')
})

it('raw elements have _store, so the React dev-mode reconciler setting element._store.validated does not throw (issue #821)', () => {
  expect(() =>
    render(compiler('# Title\n\nParagraph\n\n- item 1\n- item 2'))
  ).not.toThrow()
  expect(root.innerHTML).toContain('Title')
  expect(root.innerHTML).toContain('Paragraph')
})

it('wraps multiple block element returns in a div to avoid invalid nesting errors', () => {
  render(compiler('# Boop\n\n## Blep'))

  expect(root.innerHTML).toMatchInlineSnapshot(
    `"<div><h1 id="boop">Boop</h1><h2 id="blep">Blep</h2></div>"`
  )
})

it('wraps solely inline elements in a span, rather than a div', () => {
  render(compiler("Hello. _Beautiful_ day isn't it?"))

  expect(root.innerHTML).toMatchInlineSnapshot(
    `"<span>Hello. <em>Beautiful</em> day isn&#x27;t it?</span>"`
  )
})

describe('inline textual elements', () => {
  it('should handle triple-emphasized text with mixed syntax 1/2', () => {
    render(compiler('**_Hello._**'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<strong><em>Hello.</em></strong>"`
    )
  })

  it('should handle triple-emphasized text with mixed syntax 2/2', () => {
    render(compiler('_**Hello.**_'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<em><strong>Hello.</strong></em>"`
    )
  })

  it('should handle the alternate form of bold/italic', () => {
    render(compiler('___Hello.___'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<em><strong>Hello.</strong></em>"`
    )
  })

  it('should handle deleted text', () => {
    render(compiler('~~Hello.~~'))

    expect(root.innerHTML).toMatchInlineSnapshot(`"<del>Hello.</del>"`)
  })

  it('should handle deleted text containing other syntax with a tilde', () => {
    render(compiler('~~Foo `~~bar` baz.~~'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<del>Foo <code>~~bar</code> baz.</del>"`
    )
  })

  it('should handle consecutive marked text', () => {
    render(compiler('==Hello== ==World=='))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<span><mark>Hello</mark> <mark>World</mark></span>"`
    )
  })

  it('should handle marked text containing other syntax with an equal sign', () => {
    render(compiler('==Foo `==bar` baz.=='))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<mark>Foo <code>==bar</code> baz.</mark>"`
    )
  })

  it('should handle block deleted text containing other syntax with a tilde', () => {
    render(compiler('~~Foo `~~bar` baz.~~\n\nFoo ~~bar~~.'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p><del>Foo <code>~~bar</code> baz.</del></p><p>Foo <del>bar</del>.</p></div>"`
    )
  })

  it('should handle escaped text', () => {
    render(compiler('Hello.\\_\\_foo\\_\\_'))

    expect(root.innerHTML).toMatchInlineSnapshot(`"Hello.__foo__"`)
  })

  it('regression test for #188, mismatched syntaxes triggered the wrong result', () => {
    render(compiler('*This should render as normal text, not emphasized._'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"*This should render as normal text, not emphasized._"`
    )
  })

  it('strikes through only tilde runs of exactly two', () => {
    render(compiler('a ~~~c~~~ b ~~~~ ~~d~~~e~~'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<span>a ~~~c~~~ b ~~~~ <del>d~~~e</del></span>"`
    )
  })

  it.each([
    ['==``==b==`', '<p>==``<mark>b</mark>`</p>'],
    ['~~``~~b~~`', '<p>~~``<del>b</del>`</p>'],
    ['[a ``b](/u) `c', '<p><a href="/u">a ``b</a> `c</p>'],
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
    render(compiler(input, { forceBlock: true }))
    expect(root.innerHTML.replaceAll('<!-- -->', '')).toBe(expected)
  })

  it('ignore similar syntax inside inline syntax', () => {
    render(
      compiler(
        '*This should not misinterpret the asterisk <span>*</span> in the HTML.*'
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<em>This should not misinterpret the asterisk <span>*</span> in the HTML.</em>"`
    )

    render(
      compiler(
        '*This should not misinterpret the asterisk [*](x) in the anchor text.*'
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<em>This should not misinterpret the asterisk <a href="x">*</a> in the anchor text.</em>"`
    )

    render(
      compiler(
        '*This should not misinterpret the asterisk [foo](x*) in the link href.*'
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<em>This should not misinterpret the asterisk <a href="x*">foo</a> in the link href.</em>"`
    )

    render(
      compiler(
        String.raw`*This should not misinterpret the asterisk ~~\*~~ in the strikethrough.*`
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<em>This should not misinterpret the asterisk <del>*</del> in the strikethrough.</em>"`
    )

    render(
      compiler(
        '*This should not misinterpret the asterisk `*` in the backticks.*'
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<em>This should not misinterpret the asterisk <code>*</code> in the backticks.</em>"`
    )

    render(
      compiler(
        '_This should not misinterpret the under\\_score that forms part of a word._'
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<em>This should not misinterpret the under_score that forms part of a word.</em>"`
    )
  })

  it('replaces common HTML character codes with unicode equivalents so React will render correctly', () => {
    render(compiler('Foo &nbsp; bar&amp;baz.'))

    expect(root.innerHTML).toMatchInlineSnapshot(`"Foo   bar&amp;baz."`)
  })

  it('replaces named character codes with unicode equivalents so React will render correctly', () => {
    render(compiler('Apostrophe&#39;s and &le; equal'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"Apostrophe&#x27;s and ≤ equal"`
    )
  })
})

describe('misc block level elements', () => {
  it('should handle blockquotes', () => {
    render(compiler('> Something important, perhaps?'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<blockquote><p>Something important, perhaps?</p></blockquote>"`
    )
  })

  it('should handle lazy continuation lines of blockquotes', () => {
    render(compiler('> Line 1\nLine 2\n>Line 3'))

    expect(root.innerHTML).toMatchInlineSnapshot(`
      "<blockquote><p>Line 1
      Line 2
      Line 3</p></blockquote>"
    `)
  })

  it.each([
    [
      '>     code\n> para\nlazy',
      '<blockquote><pre><code class="">code</code></pre><p>para\nlazy</p></blockquote>',
    ],
    [
      '> para\n>     code\nlazy',
      '<blockquote><p>para\ncode\nlazy</p></blockquote>',
    ],
    [
      '> # h\nlazy',
      '<div><blockquote><h1 id="h">h</h1></blockquote><p>lazy</p></div>',
    ],
    [
      '- # h\nlazy',
      '<div><ul><li><h1 id="h">h</h1></li></ul><p>lazy</p></div>',
    ],
    ['> ---\nlazy', '<div><blockquote><hr/></blockquote><p>lazy</p></div>'],
    [
      '> ```\n> a\nlazy',
      '<div><blockquote><pre><code class="">a</code></pre></blockquote><p>lazy</p></div>',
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
    [
      '> f\nbar\n> # x',
      '<blockquote><p>f\nbar</p><h1 id="x">x</h1></blockquote>',
    ],
    [
      '- 10. a\n\n      b\nlazy',
      '<ul><li><ol start="10"><li><p>a</p><p>b\nlazy</p></li></ol></li></ul>',
    ],
    [
      '> 1.  one\n>\n>     two\nthree',
      '<blockquote><ol start="1"><li><p>one</p><p>two\nthree</p></li></ol></blockquote>',
    ],
    [
      '> [x]: /u\n[y]: /v\n\n[y]',
      '<div><blockquote></blockquote><p><a href="/v">y</a></p></div>',
    ],
  ])('ends or extends a container for the lazy line of %j as %j', (input, expected) => {
    render(compiler(input))

    expect(root.innerHTML).toBe(expected)
  })

  it('should handle consecutive blockquotes', () => {
    render(compiler('> Something important, perhaps?\n\n> Something else'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><blockquote><p>Something important, perhaps?</p></blockquote><blockquote><p>Something else</p></blockquote></div>"`
    )
  })

  it('should handle alert blockquotes', () => {
    render(compiler('> [!NOTE]\n> Something important, perhaps?'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<blockquote class="markdown-alert-note"><header>NOTE</header><p>Something important, perhaps?</p></blockquote>"`
    )
  })

  it('should keep an alert when the marker is followed by an ideographic space', () => {
    render(compiler('> [!NOTE]　\n> body'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<blockquote class="markdown-alert-note"><header>NOTE</header><p>body</p></blockquote>"`
    )
  })

  it('should handle mixed-case alert types', () => {
    render(compiler('> [!Tip]\n> Something something'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<blockquote class="markdown-alert-tip"><header>TIP</header><p>Something something</p></blockquote>"`
    )
  })

  it('should handle lowercase alert types', () => {
    render(compiler('> [!warning]\n> Be careful'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<blockquote class="markdown-alert-warning"><header>WARNING</header><p>Be careful</p></blockquote>"`
    )
  })
})

describe('headings', () => {
  it('should handle level 1 properly', () => {
    render(compiler('# Hello World'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<h1 id="hello-world">Hello World</h1>"`
    )
  })

  it('should enforce atx when option is passed', () => {
    render(compiler('#Hello World', { enforceAtxHeadings: true }))

    expect(root.innerHTML).toMatchInlineSnapshot(`"<p>#Hello World</p>"`)
  })

  it('should handle level 2 properly', () => {
    render(compiler('## Hello World'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<h2 id="hello-world">Hello World</h2>"`
    )
  })

  it('should handle level 3 properly', () => {
    render(compiler('### Hello World'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<h3 id="hello-world">Hello World</h3>"`
    )
  })

  it('should handle level 4 properly', () => {
    render(compiler('#### Hello World'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<h4 id="hello-world">Hello World</h4>"`
    )
  })

  it('should handle level 5 properly', () => {
    render(compiler('##### Hello World'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<h5 id="hello-world">Hello World</h5>"`
    )
  })

  it('should handle level 6 properly', () => {
    render(compiler('###### Hello World'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<h6 id="hello-world">Hello World</h6>"`
    )
  })

  it('should handle setext level 1 style', () => {
    render(compiler('Hello World\n===========\n\nsomething'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><h1 id="hello-world">Hello World</h1><p>something</p></div>"`
    )
  })

  it('should handle setext level 2 style', () => {
    render(compiler('Hello World\n-----------\n\nsomething'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><h2 id="hello-world">Hello World</h2><p>something</p></div>"`
    )
  })

  it('should handle consecutive headings without a padding newline', () => {
    render(compiler('# Hello World\n## And again'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><h1 id="hello-world">Hello World</h1><h2 id="and-again">And again</h2></div>"`
    )
  })

  it('trims closing hashes in headers', () => {
    render(compiler('# Hello World #########\nHere is the body'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><h1 id="hello-world">Hello World</h1><p>Here is the body</p></div>"`
    )
  })

  it('keeps hashes before closing hashes in headers and hashes without whitespace preceding', () => {
    render(compiler('# Hello World # #\n## Subheader#\nHere is the body'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><h1 id="hello-world-">Hello World #</h1><h2 id="subheader">Subheader#</h2><p>Here is the body</p></div>"`
    )
  })

  it('adds an "id" attribute to headings for deeplinking purposes', () => {
    render(compiler("# This is~ a very' complicated> header!"))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<h1 id="this-is-a-very-complicated-header">This is~ a very&#x27; complicated&gt; header!</h1>"`
    )
  })

  it('#595 regression - handle pipe character inside header', () => {
    render(compiler('# Heading | text'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<h1 id="heading--text">Heading | text</h1>"`
    )
  })
})

describe('images', () => {
  it('should handle a basic image', () => {
    render(compiler('![](/xyz.png)'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<link rel="preload" as="image" href="/xyz.png"/><img src="/xyz.png"/>"`
    )
  })

  it('should handle a base64-encoded image', () => {
    render(
      compiler(
        '![Red Dot](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUAAAAFCAYAAACNbyblAAAAHElEQVQI12P4//8/w38GIAXDIBKE0DHxgljNBAAO9TXL0Y4OHwAAAABJRU5ErkJggg==)'
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<img alt="Red Dot" src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUAAAAFCAYAAACNbyblAAAAHElEQVQI12P4//8/w38GIAXDIBKE0DHxgljNBAAO9TXL0Y4OHwAAAABJRU5ErkJggg=="/>"`
    )
  })

  it('should handle an image with alt text', () => {
    render(compiler('![test](/xyz.png)'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<link rel="preload" as="image" href="/xyz.png"/><img alt="test" src="/xyz.png"/>"`
    )
  })

  it('should handle an image with escaped alt text', () => {
    render(compiler('![\\-\\<stuff](https://somewhere)'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<link rel="preload" as="image" href="https://somewhere"/><img alt="-&lt;stuff" src="https://somewhere"/>"`
    )
  })

  it('should handle an image with title', () => {
    render(compiler('![test](/xyz.png "foo")'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<link rel="preload" as="image" href="/xyz.png"/><img alt="test" title="foo" src="/xyz.png"/>"`
    )
  })

  it('should handle an image reference', () => {
    render(
      compiler(theredoc`
        ![][1]

        [1]: /xyz.png
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<link rel="preload" as="image" href="/xyz.png"/><p><img src="/xyz.png"/></p>"`
    )
  })

  it('should gracefully handle an empty image reference', () => {
    render(
      compiler(theredoc`
        ![][1]

        [2]: /xyz.png
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`"<p>![][1]</p>"`)
  })

  it('should handle an image reference with alt text', () => {
    render(
      compiler(theredoc`
        ![test][1]

        [1]: /xyz.png
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<link rel="preload" as="image" href="/xyz.png"/><p><img alt="test" src="/xyz.png"/></p>"`
    )
  })

  it('should handle an image reference with title', () => {
    render(
      compiler(theredoc`
        ![test][1]

        [1]: /xyz.png "foo"
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<link rel="preload" as="image" href="/xyz.png"/><p><img alt="test" title="foo" src="/xyz.png"/></p>"`
    )
  })

  it('should handle an image inside a link', () => {
    render(
      compiler(
        '[![youtubeImg](https://www.gstatic.com/youtube/img/promos/growth/ytp_lp2_logo_phone_landscape_300x44.png)](https://www.youtube.com/)'
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<link rel="preload" as="image" href="https://www.gstatic.com/youtube/img/promos/growth/ytp_lp2_logo_phone_landscape_300x44.png"/><a href="https://www.youtube.com/"><img alt="youtubeImg" src="https://www.gstatic.com/youtube/img/promos/growth/ytp_lp2_logo_phone_landscape_300x44.png"/></a>"`
    )
  })
})

describe('links', () => {
  it('ends link text at a bracket inside a raw HTML element, and hides only a bracket inside the tag itself', () => {
    render(
      compiler('[see <b>this]</b> note](/docs)\n\n[a <b title="]">x</b>](/u)')
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p>[see <b>this]</b> note](/docs)</p><p><a href="/u">a <b title="]">x</b></a></p></div>"`
    )
  })

  it('should handle a link reference', () => {
    render(compiler('[foo][1]\n\n[1]: /xyz.png'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<p><a href="/xyz.png">foo</a></p>"`
    )
  })

  it('should handle a link reference with title', () => {
    render(compiler(`[foo][1]\n\n[1]: /xyz.png "bar"`))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<p><a href="/xyz.png" title="bar">foo</a></p>"`
    )
  })

  it('should handle a link reference with angle brackets', () => {
    render(compiler('[foo][1]\n\n[1]: </xyz.png>'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<p><a href="/xyz.png">foo</a></p>"`
    )
  })

  it('should handle a link reference with angle brackets and a title', () => {
    render(compiler(`[foo][1]\n\n[1]: </xyz.png> "bar"`))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<p><a href="/xyz.png" title="bar">foo</a></p>"`
    )
  })

  it('should gracefully handle an empty link reference', () => {
    render(
      compiler(theredoc`
        [][1]
        [2]: foo
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`
      "<p>[][1]
      [2]: foo</p>"
    `)
  })

  it('should not crash on __proto__ or constructor shortcut refs (#900)', () => {
    render(compiler('[__proto__]'))
    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<span>[<strong>proto</strong>]</span>"`
    )

    render(compiler('[constructor]'))
    expect(root.innerHTML).toMatchInlineSnapshot(`"[constructor]"`)

    render(compiler('[__proto__]: /x\n\n[__proto__]'))
    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<p><a href="/x"><strong>proto</strong></a></p>"`
    )

    render(compiler('[constructor]: /y\n\n[constructor]'))
    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<p><a href="/y">constructor</a></p>"`
    )
  })

  it('list item should break paragraph', () => {
    render(compiler('foo\n- item'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p>foo</p><ul><li>item</li></ul></div>"`
    )
  })

  it('#474 link regression test', () => {
    render(
      compiler(
        '[Markdown](https://cdn.vox-cdn.com/thumbor/ZGzvLsLuAaPPVW8yZMGqL77xyY8=/0x0:1917x789/1720x0/filters:focal(0x0:1917x789):format(webp):no_upscale()/cdn.vox-cdn.com/uploads/chorus_asset/file/24148777/cavill6.png)'
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<a href="https://cdn.vox-cdn.com/thumbor/ZGzvLsLuAaPPVW8yZMGqL77xyY8=/0x0:1917x789/1720x0/filters:focal(0x0:1917x789):format(webp):no_upscale()/cdn.vox-cdn.com/uploads/chorus_asset/file/24148777/cavill6.png">Markdown</a>"`
    )
  })

  it('header should break paragraph', () => {
    render(compiler('foo\n# header'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p>foo</p><h1 id="header">header</h1></div>"`
    )
  })

  it('should handle autolinks after a paragraph (regression)', () => {
    render(
      compiler(theredoc`
        **autolink** style

        <https://google.com>
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p><strong>autolink</strong> style</p><p><a href="https://google.com">https://google.com</a></p></div>"`
    )
  })

  it('should handle mailto autolinks after a paragraph', () => {
    render(
      compiler(theredoc`
        **autolink** style

        <mailto:probablyup@gmail.com>
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p><strong>autolink</strong> style</p><p><a href="mailto:probablyup@gmail.com">mailto:probablyup@gmail.com</a></p></div>"`
    )
  })

  it('should handle a mailto autolink', () => {
    render(compiler('<mailto:probablyup@gmail.com>'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<a href="mailto:probablyup@gmail.com">mailto:probablyup@gmail.com</a>"`
    )
  })

  it('should an email autolink and add a mailto: prefix', () => {
    render(compiler('<probablyup@gmail.com>'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<a href="mailto:probablyup@gmail.com">probablyup@gmail.com</a>"`
    )
  })

  it('should still parse angle autolinks when raw HTML parsing is disabled', () => {
    render(
      compiler('<https://example.com>', {
        disableParsingRawHTML: true,
        tagfilter: false,
      })
    )

    expect(root.innerHTML).toBe(
      '<a href="https://example.com">https://example.com</a>'
    )
  })

  it('should preserve mailto autolink labels when raw HTML parsing is disabled', () => {
    render(
      compiler('<mailto:user@example.com>', {
        disableParsingRawHTML: true,
        tagfilter: false,
      })
    )

    expect(root.innerHTML).toBe(
      '<a href="mailto:user@example.com">mailto:user@example.com</a>'
    )
  })

  it('should reject angle autolinks containing newlines', () => {
    render(
      compiler(
        theredoc`
          paragraph

          <https://example.com
          next>
        `,
        {
          disableParsingRawHTML: true,
          tagfilter: false,
        }
      )
    )

    expect(root.innerHTML).toBe(
      '<div><p>paragraph</p><p>&lt;https://example.com\nnext&gt;</p></div>'
    )
  })

  it('should keep bare autolinks disabled when requested alongside raw HTML disable', () => {
    render(
      compiler('https://example.com', {
        disableParsingRawHTML: true,
        disableAutoLink: true,
        tagfilter: false,
      })
    )

    expect(root.innerHTML).toBe('https://example.com')
  })

  it('should automatically link found URLs', () => {
    render(compiler('https://google.com'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<a href="https://google.com">https://google.com</a>"`
    )
  })

  it('should not link bare URLs with invalid domains', () => {
    render(compiler('https://example.invalid_domain'))

    expect(root.innerHTML).toBe('https://example.invalid_domain')
  })

  it('should allow underscores outside the final two domain segments', () => {
    render(compiler('https://a_b.c_d.example.com/path'))

    expect(root.innerHTML).toBe(
      '<a href="https://a_b.c_d.example.com/path">https://a_b.c_d.example.com/path</a>'
    )
  })

  it('should not link bare URL if it is already inside an anchor tag', () => {
    render(compiler('<a href="https://google.com">https://google.com</a>'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<a href="https://google.com">https://google.com</a>"`
    )
  })

  it('should not link URL if it is nested inside an anchor tag', () => {
    render(
      compiler(
        '<a href="https://google.com">some text <span>with a link https://google.com</span></a>'
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<a href="https://google.com">some text <span>with a link https://google.com</span></a>"`
    )

    render(
      compiler(
        '<a href="https://google.com">some text <span>with a nested link <span>https://google.com</span></span></a>'
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<a href="https://google.com">some text <span>with a nested link <span>https://google.com</span></span></a>"`
    )
  })

  it('should not link bare URL if disabled via options', () => {
    render(compiler('https://google.com', { disableAutoLink: true }))

    expect(root.innerHTML).toMatchInlineSnapshot(`"https://google.com"`)
  })

  it('breaks: true renders every soft line break as a hard break, outside raw inline HTML', () => {
    render(
      compiler('a\nb\n\n> c\n> d\n\n- e\n  f\n\ng <span>h\ni</span>', {
        breaks: true,
      })
    )

    expect(root.innerHTML).toBe(
      '<div><p>a<br/>b</p><blockquote><p>c<br/>d</p></blockquote><ul><li>e<br/>f</li></ul><p>g <span>h\ni</span></p></div>'
    )
  })

  it('renders hard breaks in forceInline text and footnote bodies, and soft ones too under breaks: true', () => {
    const footnote = 'x[^1]\n\n[^1]: a  \n    b\n    c'

    expect([
      html('a  \nb\nc', { forceInline: true }),
      html('a  \nb\nc', { breaks: true, forceInline: true }),
      html(footnote, {}),
      html(footnote, { breaks: true }),
    ]).toEqual([
      '<span>a<br/>b\nc</span>',
      '<span>a<br/>b<br/>c</span>',
      '<div><p>x<a href="#1"><sup>1</sup></a></p><footer><div id="1">1: <!-- -->a<br/>b\nc</div></footer></div>',
      '<div><p>x<a href="#1"><sup>1</sup></a></p><footer><div id="1">1: <!-- -->a<br/>b<br/>c</div></footer></div>',
    ])
  })

  it('wraps forceInline output in a span by default, including under forceWrapper, and in the wrapper tag when one is given', () => {
    expect([
      html('a *b*', { forceInline: true }),
      html('a *b*', { forceInline: true, forceWrapper: true }),
      html('a *b*', { forceInline: true, wrapper: 'section' }),
      html('a *b*', {
        forceInline: true,
        forceWrapper: true,
        wrapper: 'section',
      }),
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
      ].map(markdown => html(markdown, { forceInline: true }))
    ).toEqual([
      '<span>a <em>b</em>\n\nc</span>',
      '# h',
      '- a\n- b',
      '&gt; q',
      '<span><a href="http://x">a</a>\n\n<a href="http://x">1</a>: <a href="http://x">http://x</a></span>',
      'x[^1]\n\n[^1]: note',
    ])
  })

  it('drops one leading byte order mark from block source, so a leading heading is still a heading', () => {
    expect(html('\u{FEFF}# H\n\nx', {})).toBe(
      '<div><h1 id="h">H</h1><p>x</p></div>'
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
      ].map(markdown => html(markdown, { forceInline: true }))
    ).toEqual([
      '<span>a <em>b</em></span>',
      '# h',
      'a \u{FEFF}b',
      '\u{FEFF}a',
      '',
    ])
  })

  it('should not sanitize markdown when explicitly disabled', () => {
    spyOn(console, 'warn').mockImplementation(() => {})
    spyOn(console, 'error').mockImplementation(() => {})

    render(compiler('[foo](javascript:doSomethingBad)', { sanitizer: x => x }))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<a href="javascript:throw new Error(&#x27;React has blocked a javascript: URL as a security precaution.&#x27;)">foo</a>"`
    )

    expect(console.warn).not.toHaveBeenCalled()
  })

  it('tag and attribute are provided to allow for conditional override', () => {
    spyOn(console, 'warn').mockImplementation(() => {})
    spyOn(console, 'error').mockImplementation(() => {})

    render(
      compiler(
        '[foo](javascript:doSomethingBad)\n![foo](javascript:doSomethingBad)',
        {
          sanitizer: (value, tag) => (tag === 'a' ? value : sanitizer(value)),
        }
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`
      "<p><a href="javascript:throw new Error(&#x27;React has blocked a javascript: URL as a security precaution.&#x27;)">foo</a>
      <img alt="foo"/></p>"
    `)

    expect(console.warn).toHaveBeenCalledTimes(1)
  })

  it('should sanitize markdown links containing JS expressions', () => {
    spyOn(console, 'warn').mockImplementation(() => {})
    spyOn(console, 'error').mockImplementation(() => {})

    render(compiler('[foo](javascript:doSomethingBad)'))

    expect(root.innerHTML).toMatchInlineSnapshot(`"<a>foo</a>"`)

    expect(console.warn).toHaveBeenCalled()
  })

  it('should sanitize markdown links containing JS expressions', () => {
    spyOn(console, 'warn').mockImplementation(() => {})
    spyOn(console, 'error').mockImplementation(() => {})

    render(compiler('![foo](javascript:doSomethingBad)'))

    expect(root.innerHTML).toMatchInlineSnapshot(`"<img alt="foo"/>"`)

    expect(console.warn).toHaveBeenCalled()
  })

  it('should sanitize markdown links containing Data expressions', () => {
    spyOn(console, 'warn').mockImplementation(() => {})
    spyOn(console, 'error').mockImplementation(() => {})

    render(compiler('[foo](data:doSomethingBad)'))
    expect(root.innerHTML).toMatchInlineSnapshot(`"<a>foo</a>"`)
    expect(console.warn).toHaveBeenCalled()
  })

  it('should sanitize markdown links containing VBScript expressions', () => {
    spyOn(console, 'warn').mockImplementation(() => {})
    spyOn(console, 'error').mockImplementation(() => {})

    render(compiler('[foo](vbScript:doSomethingBad)'))
    expect(root.innerHTML).toMatchInlineSnapshot(`"<a>foo</a>"`)
    expect(console.warn).toHaveBeenCalled()
  })

  it('should sanitize markdown links containing encoded JS expressions', () => {
    spyOn(console, 'warn').mockImplementation(() => {})
    spyOn(console, 'error').mockImplementation(() => {})

    render(compiler('[foo](javascript%3AdoSomethingBad)'))

    expect(root.innerHTML).toMatchInlineSnapshot(`"<a>foo</a>"`)

    expect(console.warn).toHaveBeenCalled()
  })

  it('should sanitize markdown links containing padded JS expressions', () => {
    spyOn(console, 'warn').mockImplementation(() => {})
    spyOn(console, 'error').mockImplementation(() => {})

    render(compiler('[foo](  javascript%3AdoSomethingBad)'))

    expect(root.innerHTML).toMatchInlineSnapshot(`"<a>foo</a>"`)

    expect(console.warn).toHaveBeenCalled()
  })

  it('should sanitize markdown links containing padded encoded vscript expressions', () => {
    spyOn(console, 'warn').mockImplementation(() => {})
    spyOn(console, 'error').mockImplementation(() => {})

    render(compiler('[foo](  VBScript%3AdoSomethingBad)'))

    expect(root.innerHTML).toMatchInlineSnapshot(`"<a>foo</a>"`)
    expect(console.warn).toHaveBeenCalled()
  })

  it('should sanitize markdown images containing padded encoded vscript expressions', () => {
    spyOn(console, 'warn').mockImplementation(() => {})
    spyOn(console, 'error').mockImplementation(() => {})

    render(compiler('![foo](  VBScript%3AdoSomethingBad)'))
    expect(root.innerHTML).toMatchInlineSnapshot(`"<img alt="foo"/>"`)
    expect(console.warn).toHaveBeenCalled()
  })

  it('should sanitize markdown links containing padded encoded data expressions', () => {
    spyOn(console, 'warn').mockImplementation(() => {})
    spyOn(console, 'error').mockImplementation(() => {})

    render(compiler('[foo](`<data:doSomethingBad)'))
    expect(root.innerHTML).toMatchInlineSnapshot(`"<a>foo</a>"`)
    expect(console.warn).toHaveBeenCalled()
  })

  it('should sanitize markdown images containing padded encoded data expressions', () => {
    spyOn(console, 'warn').mockImplementation(() => {})
    spyOn(console, 'error').mockImplementation(() => {})

    render(compiler('![foo](`<data:doSomethingBad)'))
    expect(root.innerHTML).toMatchInlineSnapshot(`"<img alt="foo"/>"`)
    expect(console.warn).toHaveBeenCalled()
  })

  it('should sanitize markdown links containing invalid characters', () => {
    spyOn(console, 'warn').mockImplementation(() => {})
    spyOn(console, 'error').mockImplementation(() => {})

    render(compiler('[foo](https://google.com/%AF)'))

    expect(root.innerHTML).toMatchInlineSnapshot(`"<a>foo</a>"`)
    expect(console.warn).toHaveBeenCalled()
  })

  it('should sanitize html links containing JS expressions', () => {
    spyOn(console, 'warn').mockImplementation(() => {})
    spyOn(console, 'error').mockImplementation(() => {})

    render(compiler('<a href="javascript:doSomethingBad">foo</a>'))

    expect(root.innerHTML).toMatchInlineSnapshot(`"<a>foo</a>"`)

    expect(console.warn).toHaveBeenCalled()
  })

  it('should sanitize html links containing encoded, prefixed data expressions', () => {
    spyOn(console, 'warn').mockImplementation(() => {})
    spyOn(console, 'error').mockImplementation(() => {})

    render(compiler('<a href="<`data:doSomethingBad">foo</a>'))
    expect(root.innerHTML).toMatchInlineSnapshot(`"<a>foo</a>"`)
    expect(console.warn).toHaveBeenCalled()
  })

  it('should sanitize html images containing encoded, prefixed JS expressions', () => {
    spyOn(console, 'warn').mockImplementation(() => {})
    spyOn(console, 'error').mockImplementation(() => {})

    render(compiler('<img src="`<javascript:alert>`(\'alertstr\')" />'))
    expect(root.innerHTML).toMatchInlineSnapshot(`"<img/>"`)
    expect(console.warn).toHaveBeenCalled()
  })

  it('should sanitize html images containing weird parsing src=s', () => {
    spyOn(console, 'warn').mockImplementation(() => {})
    spyOn(console, 'error').mockImplementation(() => {})

    render(compiler('<img src="<src=\\"javascript:alert(`xss`)">'))
    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<span>&lt;img src=&quot;&lt;src=&quot;javascript:alert(<code>xss</code>)&quot;&gt;</span>"`
    )
  })

  it('should sanitize style attribute containing known XSS payloads', () => {
    spyOn(console, 'warn').mockImplementation(() => {})
    spyOn(console, 'error').mockImplementation(() => {})

    render(
      compiler(
        '<div style="background-image: url(javascript:alert(`xss`)); color: red;">'
      )
    )
    expect(root.innerHTML).toMatchInlineSnapshot(`"<div></div>"`)
    expect(console.warn).toHaveBeenCalled()
  })

  it('should not sanitize style attribute with an acceptable data image payload', () => {
    spyOn(console, 'warn').mockImplementation(() => {})
    spyOn(console, 'error').mockImplementation(() => {})

    render(
      compiler(
        '<div style="background-image: url(data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUAAAAFCAYAAACNbyblAAAAHElEQVQI12P4//8/w38GIAXDIBKE0DHxgljNBAAO9TXL0Y4OHwAAAABJRU5ErkJggg==); color: red;">'
      )
    )
    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div style="background-image:url(data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUAAAAFCAYAAACNbyblAAAAHElEQVQI12P4//8/w38GIAXDIBKE0DHxgljNBAAO9TXL0Y4OHwAAAABJRU5ErkJggg==);color:red"></div>"`
    )
    expect(console.warn).not.toHaveBeenCalled()
  })

  it('should handle a link with a URL in the text', () => {
    render(
      compiler('[https://www.google.com *heck yeah*](http://www.google.com)')
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<a href="http://www.google.com">https://www.google.com <em>heck yeah</em></a>"`
    )
  })

  it('regression test for #188, link inside underscore emphasis with underscore', () => {
    render(
      compiler(
        '_This is emphasized text with [a link](https://example.com/asdf_asdf.pdf), and another [link](https://example.com)._'
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<em>This is emphasized text with <a href="https://example.com/asdf_asdf.pdf">a link</a>, and another <a href="https://example.com">link</a>.</em>"`
    )
  })

  it('regression test for #188, link inside underscore bolding with underscore', () => {
    render(
      compiler(
        '__This is emphasized text with [a link](https://example.com/asdf__asdf.pdf), and another [link](https://example.com).__'
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<strong>This is emphasized text with <a href="https://example.com/asdf__asdf.pdf">a link</a>, and another <a href="https://example.com">link</a>.</strong>"`
    )
  })

  it('renders plain links preceded by text', () => {
    render(compiler('Some text http://www.test.com/some-resource/123'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<span>Some text <a href="http://www.test.com/some-resource/123">http://www.test.com/some-resource/123</a></span>"`
    )
  })

  it('should encode backslashes in URLs per CommonMark spec', () => {
    render(compiler('[link](http://example.com/path\\with\\backslashes)'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<a href="http://example.com/path%5Cwith%5Cbackslashes">link</a>"`
    )
  })

  it('should encode backticks in URLs per CommonMark spec', () => {
    render(compiler('[link](http://example.com/path`with`backticks)'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<a href="http://example.com/path%60with%60backticks">link</a>"`
    )
  })

  it('should preserve existing percent-encoded sequences in URLs', () => {
    render(
      compiler(
        '[link](http://example.com/path%20with\\backslashes%60and`backticks)'
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<a href="http://example.com/path%20with%5Cbackslashes%60and%60backticks">link</a>"`
    )
  })

  it('should encode non-BMP characters in internationalized URLs', () => {
    render(compiler('[Author post](https://例え.テスト/著者/𠮷田/投稿-🚀)'))

    expect(root.innerHTML).toBe(
      '<a href="https://%E4%BE%8B%E3%81%88.%E3%83%86%E3%82%B9%E3%83%88/%E8%91%97%E8%80%85/%F0%A0%AE%B7%E7%94%B0/%E6%8A%95%E7%A8%BF-%F0%9F%9A%80">Author post</a>'
    )
  })

  it('should encode mixed backslashes and backticks in URLs', () => {
    render(compiler('[link](http://example.com/path\\with`mixed`\\chars)'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<a href="http://example.com/path%5Cwith%60mixed%60%5Cchars">link</a>"`
    )
  })

  it('should handle inline HTML with empty content', () => {
    render(compiler('text <span></span> more'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<span>text <span></span> more</span>"`
    )
  })

  it('should handle trailing whitespace in paragraphs', () => {
    render(compiler('paragraph with trailing spaces   \n\nnext paragraph'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p>paragraph with trailing spaces</p><p>next paragraph</p></div>"`
    )
  })

  it('should handle self-closing HTML tags, which React renders as <br/>', () => {
    render(compiler('text <br> more'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<span>text <br/> more</span>"`
    )
  })
})

describe('lists', () => {
  it('should handle a tight list', () => {
    render(compiler(['- xyz', '- abc', '- foo'].join('\n')))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<ul><li>xyz</li><li>abc</li><li>foo</li></ul>"`
    )
  })

  it('should handle a loose list', () => {
    render(compiler(['- xyz', '', '- abc', '', '- foo'].join('\n')))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<ul><li><p>xyz</p></li><li><p>abc</p></li><li><p>foo</p></li></ul>"`
    )
  })

  it('should handle an ordered list', () => {
    render(compiler(['1. xyz', '1. abc', '1. foo'].join('\n')))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<ol start="1"><li>xyz</li><li>abc</li><li>foo</li></ol>"`
    )
  })

  it('should handle an ordered list with a specific start index', () => {
    render(compiler(['2. xyz', '3. abc', '4. foo'].join('\n')))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<ol start="2"><li>xyz</li><li>abc</li><li>foo</li></ol>"`
    )
  })

  it('should handle a nested list', () => {
    render(compiler(['- xyz', '  - abc', '- foo'].join('\n')))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<ul><li>xyz<ul><li>abc</li></ul></li><li>foo</li></ul>"`
    )
  })

  it('should keep a list loose when an HTML block ends at the blank line before a paragraph', () => {
    render(compiler('- <div>x</div>\n\n  i\n- b'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<ul><li><div>x</div><p>i</p></li><li><p>b</p></li></ul>"`
    )
  })

  it('should keep a list tight when a void tag is followed by a line remainder, using <br> because React hoists a preload link for <img>', () => {
    render(compiler('- <br> \n  caption\n- b'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<ul><li><br/>caption</li><li>b</li></ul>"`
    )
  })

  it('should not add an extra wrapper around a list', () => {
    render(
      compiler(theredoc`

        - xyz
          1. abc
            - def
        - foo

      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<ul><li>xyz<ol start="1"><li>abc</li></ol><ul><li>def</li></ul></li><li>foo</li></ul>"`
    )
  })

  it('should handle link trees', () => {
    render(
      compiler(`
- [buttermilk](#buttermilk)
- [installation](#installation)
- [usage](#usage)
    - [configuration](#configuration)
    - [components](#components)
        - [\`<Router>\`](#router)
        - [\`<RoutingState>\`](#routingstate)
        - [\`<Link>\`](#link)
    - [utilities](#utilities)
        - [\`route(url: String, addNewHistoryEntry: Boolean = true)\`](#routeurl-string-addnewhistoryentry-boolean--true)
    - [holistic example](#holistic-example)
- [goals](#goals)
            `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<ul><li><a href="#buttermilk">buttermilk</a></li><li><a href="#installation">installation</a></li><li><a href="#usage">usage</a><ul><li><a href="#configuration">configuration</a></li><li><a href="#components">components</a><ul><li><a href="#router"><code>&lt;Router&gt;</code></a></li><li><a href="#routingstate"><code>&lt;RoutingState&gt;</code></a></li><li><a href="#link"><code>&lt;Link&gt;</code></a></li></ul></li><li><a href="#utilities">utilities</a><ul><li><a href="#routeurl-string-addnewhistoryentry-boolean--true"><code>route(url: String, addNewHistoryEntry: Boolean = true)</code></a></li></ul></li><li><a href="#holistic-example">holistic example</a></li></ul></li><li><a href="#goals">goals</a></li></ul>"`
    )
  })

  it('handles horizontal rules after lists', () => {
    render(
      compiler(`
-   one
-   two

* * *
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><ul><li>one</li><li>two</li></ul><hr/></div>"`
    )
  })

  it('regression #613 - list false detection inside inline syntax', () => {
    render(
      compiler(`
- foo
- bar **+ baz** qux **quux**
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<ul><li>foo</li><li>bar <strong>+ baz</strong> qux <strong>quux</strong></li></ul>"`
    )
  })

  it.each([
    ['-\n  _\n\n  )', '<ul><li><p>_</p><p>)</p></li></ul>'],
    ['-\n\n  -', '<ul><li></li><li></li></ul>'],
    ['>a\n-', '<div><blockquote><p>a</p></blockquote><ul><li></li></ul></div>'],
  ])('renders the item structure of %j as %j', (input, expected) => {
    render(compiler(input))

    expect(root.innerHTML).toBe(expected)
  })
})

it('should continue an indented list', () => {
  render(
    compiler(theredoc`
*   An exclamation mark: \`!\`;
*   followed by a set of square brackets, containing the \`alt\`
    attribute text for the image;
*   followed by a set of parentheses, containing the URL or path to
    the image, and an optional \`title\` attribute enclosed in double
    or single quotes.
      `)
  )

  expect(root.innerHTML).toMatchInlineSnapshot(`
    "<ul><li>An exclamation mark: <code>!</code>;</li><li>followed by a set of square brackets, containing the <code>alt</code>
    attribute text for the image;</li><li>followed by a set of parentheses, containing the URL or path to
    the image, and an optional <code>title</code> attribute enclosed in double
    or single quotes.</li></ul>"
  `)
})

describe('GFM task lists', () => {
  it('should handle unchecked items', () => {
    render(compiler('- [ ] foo'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<ul><li><input readOnly="" type="checkbox"/> foo</li></ul>"`
    )
  })

  it('should handle checked items', () => {
    render(compiler('- [x] foo'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<ul><li><input readOnly="" type="checkbox" checked=""/> foo</li></ul>"`
    )
  })

  it('should mark the checkboxes as readonly', () => {
    render(compiler('- [x] foo'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<ul><li><input readOnly="" type="checkbox" checked=""/> foo</li></ul>"`
    )
  })

  it('keeps a marker as text unless whitespace and content follow it', () => {
    render(compiler('- [x]foo\n- [ ] \n- [x] baz'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<ul><li>[x]foo</li><li>[ ]</li><li><input readOnly="" type="checkbox" checked=""/> baz</li></ul>"`
    )
  })

  it('keeps a content tab inside a quote or list item, and drops a code span continuation line indent', () => {
    render(compiler('> ```\n> a\tb\n> ```\n\n- `a\tb`\n\n``a\n b``'))

    expect(root.innerHTML).toBe(
      '<div><blockquote><pre><code class="">a\tb</code></pre></blockquote><ul><li><code>a\tb</code></li></ul><p><code>a b</code></p></div>'
    )
  })

  it('reads a tab in a quote or list item as whitespace around a link title, a closing heading sequence, and a soft break, and as content in indented code', () => {
    render(
      compiler('> [a](/u\t"t")\n\n- # x #\t\n\n> a\t\n> b\n\n>     -\tfoo')
    )

    expect(root.innerHTML).toBe(
      '<div><blockquote><p><a href="/u" title="t">a</a></p></blockquote><ul><li><h1 id="x">x</h1></li></ul><blockquote><p>a\nb</p></blockquote><blockquote><pre><code class="">-\tfoo</code></pre></blockquote></div>'
    )
  })

  it('keeps the rest of a marker line as text, never a block', () => {
    render(compiler('- [x] # heading\n- [x] > quote'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<ul><li><input readOnly="" type="checkbox" checked=""/> # heading</li><li><input readOnly="" type="checkbox" checked=""/> &gt; quote</li></ul>"`
    )
  })
})

describe('GFM tables', () => {
  it('should handle a basic table', () => {
    render(
      compiler(theredoc`
        |foo|bar|
        ---|---
        1  |2
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<table><thead><tr><th>foo</th><th>bar</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>"`
    )
  })

  it('should handle a table with aligned columns', () => {
    render(
      compiler(theredoc`
        |foo|bar|baz|
        --:|:---:|:--
        1|2|3
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<table><thead><tr><th style="text-align:right">foo</th><th style="text-align:center">bar</th><th style="text-align:left">baz</th></tr></thead><tbody><tr><td style="text-align:right">1</td><td style="text-align:center">2</td><td style="text-align:left">3</td></tr></tbody></table>"`
    )
  })

  it('should handle the other syntax for tables', () => {
    render(
      compiler(theredoc`
        | Foo | Bar |
        | --- | --- |
        | 1   | 2   |
        | 3   | 4   |
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<table><thead><tr><th>Foo</th><th>Bar</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr><tr><td>3</td><td>4</td></tr></tbody></table>"`
    )
  })

  it('should handle the other syntax for tables with alignment', () => {
    render(
      compiler(theredoc`
        | Foo | Bar | Baz |
        | --: | :-: | :-- |
        | 1   | 2   | 3   |
        | 4   | 5   | 6   |
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<table><thead><tr><th style="text-align:right">Foo</th><th style="text-align:center">Bar</th><th style="text-align:left">Baz</th></tr></thead><tbody><tr><td style="text-align:right">1</td><td style="text-align:center">2</td><td style="text-align:left">3</td></tr><tr><td style="text-align:right">4</td><td style="text-align:center">5</td><td style="text-align:left">6</td></tr></tbody></table>"`
    )
  })

  it('#241 should not ignore the first cell when its contents is empty', () => {
    render(
      compiler(theredoc`
        | Foo | Bar | Baz |
        | --- | --- | --- |
        |   | 2   | 3   |
        |   | 5   | 6   |
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<table><thead><tr><th>Foo</th><th>Bar</th><th>Baz</th></tr></thead><tbody><tr><td></td><td>2</td><td>3</td></tr><tr><td></td><td>5</td><td>6</td></tr></tbody></table>"`
    )
  })

  it('should handle other content after a table', () => {
    render(
      compiler(theredoc`
        | Foo | Bar | Baz |
        | --: | :-: | :-- |
        | 1   | 2   | 3   |
        | 4   | 5   | 6   |

        Foo
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><table><thead><tr><th style="text-align:right">Foo</th><th style="text-align:center">Bar</th><th style="text-align:left">Baz</th></tr></thead><tbody><tr><td style="text-align:right">1</td><td style="text-align:center">2</td><td style="text-align:left">3</td></tr><tr><td style="text-align:right">4</td><td style="text-align:center">5</td><td style="text-align:left">6</td></tr></tbody></table><p>Foo</p></div>"`
    )
  })

  it('should handle escaped pipes inside a table', () => {
    render(
      compiler(theredoc`
        | \\|Attribute\\| | \\|Type\\|         |
        | --------------- | ------------------ |
        | pos\\|position  | "left" \\| "right" |
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<table><thead><tr><th>|Attribute|</th><th>|Type|</th></tr></thead><tbody><tr><td>pos|position</td><td>&quot;left&quot; | &quot;right&quot;</td></tr></tbody></table>"`
    )
  })

  it('should handle pipes in code inside a table', () => {
    render(
      compiler(theredoc`
        | Attribute    | Type                  |
        | ------------ | --------------------- |
        | \`position\`   | \`"left" | "right"\`    |
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<table><thead><tr><th>Attribute</th><th>Type</th></tr></thead><tbody><tr><td><code>position</code></td><td><code>&quot;left&quot; | &quot;right&quot;</code></td></tr></tbody></table>"`
    )
  })

  it('processeses HTML inside of a table row', () => {
    render(
      compiler(theredoc`
        | Header                     |
        | -------------------------- |
        | <div>I'm in a "div"!</div> |
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<table><thead><tr><th>Header</th></tr></thead><tbody><tr><td><div>I&#x27;m in a &quot;div&quot;!</div></td></tr></tbody></table>"`
    )
  })

  it('regression #625 - processes self-closing HTML inside of a table row', () => {
    render(
      compiler(theredoc`
        | col1 | col2 | col3 |
        |------|-----------------|------------------|
        | col1 | <custom-element>col2</custom-element><br> col2 | <custom-element>col3</custom-element><br>col3 |
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<table><thead><tr><th>col1</th><th>col2</th><th>col3</th></tr></thead><tbody><tr><td>col1</td><td><custom-element>col2</custom-element><br/> col2</td><td><custom-element>col3</custom-element><br/>col3</td></tr></tbody></table>"`
    )
  })

  it('processes markdown inside of a table row when a preceeding column contains HTML', () => {
    render(
      compiler(theredoc`
        | Column A                   | Column B                 |
        | -------------------------- | ------------------------ |
        | <div>I'm in column A</div> | **Hello from column B!** |
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<table><thead><tr><th>Column A</th><th>Column B</th></tr></thead><tbody><tr><td><div>I&#x27;m in column A</div></td><td><strong>Hello from column B!</strong></td></tr></tbody></table>"`
    )
  })

  it('processes HTML inside of a table row when a preceeding column contains markdown', () => {
    render(
      compiler(theredoc`
        | Markdown         | HTML                          |
        | ---------------- | ----------------------------- |
        | **I'm Markdown** | <strong>And I'm HTML</strong> |
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<table><thead><tr><th>Markdown</th><th>HTML</th></tr></thead><tbody><tr><td><strong>I&#x27;m Markdown</strong></td><td><strong>And I&#x27;m HTML</strong></td></tr></tbody></table>"`
    )
  })

  it('processes markdown inside of a table row when a preceeding column contains HTML with nested elements', () => {
    render(
      compiler(theredoc`
        | Nested HTML                        | MD                   |
        | ---------------------------------- | -------------------- |
        | <div><strong>Nested</strong></div> | **I should be bold** |
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<table><thead><tr><th>Nested HTML</th><th>MD</th></tr></thead><tbody><tr><td><div><strong>Nested</strong></div></td><td><strong>I should be bold</strong></td></tr></tbody></table>"`
    )
  })

  it('processes a markdown link inside of a table row when a preceeding column contains HTML with nested elements', () => {
    render(
      compiler(theredoc`
        | Nested HTML                        | Link                         |
        | ---------------------------------- | ---------------------------- |
        | <div><strong>Nested</strong></div> | [I'm a link](www.google.com) |
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<table><thead><tr><th>Nested HTML</th><th>Link</th></tr></thead><tbody><tr><td><div><strong>Nested</strong></div></td><td><a href="www.google.com">I&#x27;m a link</a></td></tr></tbody></table>"`
    )
  })

  it('#568 handle inline syntax around table separators', () => {
    render(compiler('|_foo|bar_|\n|-|-|\n|1|2|'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<table><thead><tr><th>_foo</th><th>bar_</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>"`
    )
  })

  it('#568 handle inline code syntax around table separators', () => {
    render(compiler('|`foo|bar`|baz|\n|-|-|\n|1|2|'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<table><thead><tr><th><code>foo|bar</code></th><th>baz</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>"`
    )
  })

  it('#644 handles nested inlines within table cells', () => {
    render(
      compiler(theredoc`
      | Nested HTML                        | Link                         |
      | ---------------------------------- | ---------------------------- |
      | <div><strong>Nested</strong></div> | [I'm a \`link\`](www.google.com) |
    `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<table><thead><tr><th>Nested HTML</th><th>Link</th></tr></thead><tbody><tr><td><div><strong>Nested</strong></div></td><td><a href="www.google.com">I&#x27;m a <code>link</code></a></td></tr></tbody></table>"`
    )
  })

  it('#513 should not render empty tbody when table has no data rows', () => {
    render(
      compiler(theredoc`
        |9563|Some|Some text|
        | --- | --- | --- |
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<table><thead><tr><th>9563</th><th>Some</th><th>Some text</th></tr></thead></table>"`
    )
  })

  it('#641 handles only a single newline prior to the start of the table', () => {
    render(
      compiler(theredoc`
      Test
      | Nested HTML                        | Link                         |
      | ---------------------------------- | ---------------------------- |
      | <div><strong>Nested</strong></div> | [I'm a \`link\`](www.google.com) |
    `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p>Test</p><table><thead><tr><th>Nested HTML</th><th>Link</th></tr></thead><tbody><tr><td><div><strong>Nested</strong></div></td><td><a href="www.google.com">I&#x27;m a <code>link</code></a></td></tr></tbody></table></div>"`
    )
  })

  it('assigns key prop to thead and tbody', () => {
    const root = compiler(theredoc`
        |foo|bar|
        ---|---
        1  |2
      `) as React.ReactElement

    const children = (root.props as { children: React.ReactElement[] }).children

    expect(
      children.find(
        (c): c is React.ReactElement =>
          React.isValidElement(c) && c.type === 'thead'
      )?.key
    ).toMatchInlineSnapshot(`"thead"`)

    expect(
      children.find(
        (c): c is React.ReactElement =>
          React.isValidElement(c) && c.type === 'tbody'
      )?.key
    ).toMatchInlineSnapshot(`"tbody"`)
  })

  it.each([
    ['`a| b |\n|---|', '<p>`a| b |\n|---|</p>'],
    ['`|]\n-', '<h2>`|]</h2>'],
  ])('renders %j, a delimiter row with the wrong cell count, as %j', (input, expected) => {
    render(compiler(input))

    expect(root.innerHTML).toBe(expected)
  })
})

describe('arbitrary HTML', () => {
  it('preserves the HTML given', () => {
    const ast = compiler('<dd class="foo">Hello</dd>')
    expect(ast).toMatchInlineSnapshot(`
      {
        "$$typeof": Symbol(react.transitional.element),
        "_debugStack": null,
        "_debugTask": null,
        "_owner": null,
        "_store": {},
        "key": "0",
        "props": {
          "children": [
            "Hello",
          ],
          "className": "foo",
        },
        "ref": null,
        "type": "dd",
      }
    `)

    render(ast)
    expect(root.innerHTML).toMatchInlineSnapshot(`"<dd class="foo">Hello</dd>"`)
  })

  it('processes markdown within inline HTML', () => {
    render(compiler('<time>**Hello**</time>'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<time><strong>Hello</strong></time>"`
    )
  })

  it('processes markdown within nested inline HTML', () => {
    render(compiler('<time><span>**Hello**</span></time>'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<time><span><strong>Hello</strong></span></time>"`
    )
  })

  it('processes markdown within nested inline HTML where childen appear more than once', () => {
    render(
      compiler('<dl><dt>foo</dt><dd>bar</dd><dt>baz</dt><dd>qux</dd></dl>')
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<dl><dt>foo</dt><dd>bar</dd><dt>baz</dt><dd>qux</dd></dl>"`
    )
  })

  it('regression #871 - paired inline tag at start of a container keeps trailing text inline', () => {
    render(compiler('<ul><li><strong>bold</strong> text</li></ul>'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<ul><li><strong>bold</strong> text</li></ul>"`
    )
  })

  it('regression #872 - space before an inline HTML tag is preserved', () => {
    render(compiler('Click <strong>here</strong> for more'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<span>Click <strong>here</strong> for more</span>"`
    )
  })

  it('regression #872 - space before a self-closing tag is preserved', () => {
    render(compiler('Line one <br/>Line two'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<span>Line one <br/>Line two</span>"`
    )
  })

  it('regression #881 - text line after a nested block element is preserved', () => {
    render(compiler('<details>\n<summary>a</summary>\nx\n</details>'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<details><summary>a</summary> x </details>"`
    )
  })

  it('regression #881 - text line after a nested paragraph is preserved', () => {
    render(compiler('<div>\n<p>a</p>\nx\n</div>'))

    expect(root.innerHTML).toMatchInlineSnapshot(`"<div><p>a</p> x </div>"`)
  })

  it('regression #881 - markdown in the trailing text line is processed', () => {
    render(
      compiler('<details>\n<summary>a</summary>\n**bold** text\n</details>')
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<details><summary>a</summary><strong>bold</strong> text </details>"`
    )
  })

  it('regression #881 - text line between nested paragraphs is preserved', () => {
    render(compiler('<div>\n<p>a</p>\nx\n<p>b</p>\n</div>'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p>a</p> x <p>b</p></div>"`
    )
  })

  it('regression #927 - text after a closing tag is kept when the next line starts an HTML block', () => {
    render(compiler('<p>A</p>T\n<ul><li>x</li></ul>'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<p>A</p>T <ul><li>x</li></ul>"`
    )
  })

  it('processes attributes within inline HTML', () => {
    render(compiler('<time data-foo="bar">Hello</time>'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<time data-foo="bar">Hello</time>"`
    )
  })

  it('processes attributes that need JSX massaging within inline HTML', () => {
    render(compiler('<span tabindex="0">Hello</span>'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<span tabindex="0">Hello</span>"`
    )
  })

  it('processes inline HTML with inline styles', () => {
    render(
      compiler(
        '<span style="color: red; position: top; margin-right: 10px">Hello</span>'
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<span style="color:red;position:top;margin-right:10px">Hello</span>"`
    )
  })

  it('processes markdown within block-level arbitrary HTML', () => {
    render(compiler('<p>**Hello**</p>'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<p><strong>Hello</strong></p>"`
    )
  })

  it('processes markdown within block-level arbitrary HTML (regression)', () => {
    render(compiler('<div style="float: right">\n# Hello\n</div>'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div style="float:right"><h1 id="hello">Hello</h1></div>"`
    )
  })

  it('renders inline <code> tags', () => {
    render(compiler('Text and <code>**code**</code>'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<span>Text and <code><strong>code</strong></code></span>"`
    )
  })

  it('handles self-closing html inside parsable html (regression)', () => {
    render(
      compiler(
        '<a href="https://opencollective.com/react-dropzone/sponsor/0/website" target="_blank"><img src="https://opencollective.com/react-dropzone/sponsor/0/avatar.svg"></a>'
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<link rel="preload" as="image" href="https://opencollective.com/react-dropzone/sponsor/0/avatar.svg"/><a href="https://opencollective.com/react-dropzone/sponsor/0/website" target="_blank"><img src="https://opencollective.com/react-dropzone/sponsor/0/avatar.svg"/></a>"`
    )
  })

  it('throws out HTML comments', () => {
    render(compiler('Foo\n<!-- blah -->'))

    expect(root.innerHTML).toMatchInlineSnapshot(`"<p>Foo</p>"`)
  })

  it('throws out multiline HTML comments', () => {
    render(
      compiler(`Foo\n<!-- this is
a
multiline
comment -->`)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`"<p>Foo</p>"`)
  })

  it('block HTML regression test', () => {
    render(
      compiler(theredoc`
        <ul id="ProjectSubmenu">
          <li><a href="/projects/markdown/" title="Markdown Project Page">Main</a></li>
          <li><a href="/projects/markdown/basics" title="Markdown Basics">Basics</a></li>
          <li><a class="selected" title="Markdown Syntax Documentation">Syntax</a></li>
          <li><a href="/projects/markdown/license" title="Pricing and License Information">License</a></li>
          <li><a href="/projects/markdown/dingus" title="Online Markdown Web Form">Dingus</a></li>
        </ul>
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<ul id="ProjectSubmenu"><li><a href="/projects/markdown/" title="Markdown Project Page">Main</a></li><li><a href="/projects/markdown/basics" title="Markdown Basics">Basics</a></li><li><a class="selected" title="Markdown Syntax Documentation">Syntax</a></li><li><a href="/projects/markdown/license" title="Pricing and License Information">License</a></li><li><a href="/projects/markdown/dingus" title="Online Markdown Web Form">Dingus</a></li></ul>"`
    )
  })

  it('handles svg', () => {
    render(
      compiler(
        fs.readFileSync(`${import.meta.dirname}/../../public/icon.svg`, 'utf8')
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<svg width="500" height="500" viewBox="0 0 500 500" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M342.717 257.555H346.232C359.025 257.555 367.424 267.516 371.428 287.438C372.99 324.547 374.553 343.102 376.115 343.102C378.947 348.57 382.854 351.305 387.834 351.305C398.088 351.305 406.877 344.469 414.201 330.797C414.982 326.988 415.373 324.84 415.373 324.352C415.373 320.152 410.686 310.387 401.311 295.055C399.748 290.66 398.967 286.559 398.967 282.75C398.967 272.105 406.584 265.66 421.818 263.414C437.639 263.414 448.186 273.18 453.459 292.711V303.258C453.459 322.301 439.787 343.395 412.443 366.539C400.529 374.742 390.373 380.602 381.975 384.117L381.389 388.219C381.389 397.105 393.303 407.848 417.131 420.445C432.365 431.09 439.982 441.441 439.982 451.5C439.982 462.73 433.146 469.176 419.475 470.836H416.545C403.654 470.836 387.248 460.68 367.326 440.367L360.881 436.852C357.561 436.852 352.092 444.469 344.475 459.703C335.588 471.031 326.604 476.695 317.521 476.695H316.35C304.338 476.695 297.307 469.469 295.256 455.016V452.672C295.256 437.535 305.998 418.98 327.482 397.008C339.592 383.824 345.646 372.105 345.646 361.852V360.68C345.646 350.035 338.42 336.559 323.967 320.25C316.154 310.094 312.248 301.5 312.248 294.469V288.609C312.248 276.305 320.061 266.344 335.686 258.727C338.42 257.945 340.764 257.555 342.717 257.555Z" fill="#FF5A00"></path><path d="M257.756 268.102C274.553 268.102 287.248 276.695 295.842 293.883C298.576 300.23 299.943 306.285 299.943 312.047C299.943 329.332 291.74 341.246 275.334 347.789C273.088 348.57 270.549 348.961 267.717 348.961C255.51 348.961 247.111 341.93 242.521 327.867C241.057 315.758 239.689 309.703 238.42 309.703H237.834C234.709 311.559 233.146 315.074 233.146 320.25C233.146 331.188 243.498 348.961 264.201 373.57C274.748 389.391 280.021 405.016 280.021 420.445V421.031C280.021 448.668 267.131 466.637 241.35 474.938C237.639 475.719 234.709 476.109 232.561 476.109H227.287C206.389 476.109 188.42 464.391 173.381 440.953C167.912 428.551 165.178 418.199 165.178 409.898V402.867C165.178 387.438 172.209 375.523 186.271 367.125C191.35 365.172 195.842 364.195 199.748 364.195C214.201 364.195 225.334 372.008 233.146 387.633C233.928 391.246 234.318 394.176 234.318 396.422C234.318 406.578 226.701 415.562 211.467 423.375C209.123 424.938 207.756 426.695 207.365 428.648C207.365 433.141 214.006 436.266 227.287 438.023C245.256 435.973 254.24 428.16 254.24 414.586C254.24 401.988 245.256 383.434 227.287 358.922C217.131 343.004 212.053 328.941 212.053 316.734V315.562C212.053 293.688 223.771 278.258 247.209 269.273C252.971 268.492 256.486 268.102 257.756 268.102Z" fill="#FF5A00"></path><path d="M155.803 268.688H156.389C167.131 268.688 175.725 275.133 182.17 288.023C184.123 292.027 185.1 296.324 185.1 300.914V303.258C185.1 316.734 178.459 326.109 165.178 331.383L158.732 332.555C155.314 332.164 152.385 331.969 149.943 331.969H146.428C145.158 331.969 144.182 333.922 143.498 337.828C148.576 365.953 151.115 382.75 151.115 388.219V396.422C151.115 427.965 138.42 450.816 113.029 464.977C106.291 468.102 99.6504 469.664 93.1074 469.664H87.248C71.8184 469.664 59.709 461.266 50.9199 444.469C48.9668 439 47.9902 434.312 47.9902 430.406V424.547C47.9902 409.02 56.1934 395.738 72.5996 384.703C77.873 382.359 82.1699 381.188 85.4902 381.188H91.3496C97.502 381.188 102.58 384.508 106.584 391.148C107.756 393.004 108.342 395.543 108.342 398.766C108.342 403.355 104.045 412.145 95.4512 425.133C94.6699 427.672 94.2793 429.43 94.2793 430.406V430.992C94.6699 434.117 96.0371 435.68 98.3809 435.68C106.877 435.68 114.299 425.719 120.646 405.797C122.209 397.203 122.99 390.172 122.99 384.703V375.914C122.014 351.598 116.154 336.754 105.412 331.383C101.604 329.918 92.4238 327.965 77.873 325.523C65.7637 319.957 59.709 312.145 59.709 302.086C59.709 292.125 67.3262 285.289 82.5605 281.578C113.908 278.844 135.393 275.133 147.014 270.445C149.846 269.273 152.775 268.688 155.803 268.688Z" fill="#FF5A00"></path><path d="M410.832 31.6172H416.105C426.652 31.6172 436.418 36.3047 445.402 45.6797C453.605 55.6406 457.707 66.5781 457.707 78.4922C457.707 96.4609 446.574 119.117 424.309 146.461C415.324 158.18 410.832 166.969 410.832 172.828V173.414C410.832 174.293 411.809 174.879 413.762 175.172C418.742 175.172 431.633 168.336 452.434 154.664C459.562 150.758 465.617 148.805 470.598 148.805C480.266 148.805 487.102 154.859 491.105 166.969C491.887 169.898 492.277 172.633 492.277 175.172V179.859C492.277 199.781 482.121 215.211 461.809 226.148C455.461 228.492 449.016 229.664 442.473 229.664H441.887C439.152 229.664 427.434 228.492 406.73 226.148L382.707 229.664C373.723 229.664 368.645 223.414 367.473 210.914V209.742C367.473 194.02 381.145 168.434 408.488 132.984C421.77 114.82 428.41 98.4141 428.41 83.7656C428.41 78.5898 427.629 74.293 426.066 70.875C418.449 70.875 412.395 78.6875 407.902 94.3125C399.797 107.984 390.422 114.82 379.777 114.82H376.848C366.301 114.82 358.684 108.18 353.996 94.8984C353.605 90.0156 353.41 87.4766 353.41 87.2812C353.41 67.75 365.91 50.7578 390.91 36.3047C399.406 33.1797 406.047 31.6172 410.832 31.6172Z" fill="#FF5A00"></path><path d="M266.984 32.2031H270.5C295.402 32.2031 315.715 45.0938 331.438 70.875C339.25 86.6953 343.156 104.859 343.156 125.367C343.156 162.867 331.633 191.383 308.586 210.914C295.988 218.727 286.223 222.633 279.289 222.633C258.879 225.758 238.762 230.445 218.938 236.695C216.887 236.695 215.129 236.891 213.664 237.281C201.945 236.207 196.086 230.543 196.086 220.289V219.117C196.086 205.836 206.438 188.258 227.141 166.383C238.078 151.246 243.547 135.816 243.547 120.094C243.547 109.742 241.008 101.539 235.93 95.4844C231.145 98.2188 226.262 99.5859 221.281 99.5859H219.523C207.414 98.3164 201.359 92.2617 201.359 81.4219V80.8359C201.359 64.8203 213.664 50.7578 238.273 38.6484C247.844 34.3516 257.414 32.2031 266.984 32.2031ZM264.055 88.4531C266.398 105.445 267.57 115.992 267.57 120.094V121.266C267.57 128.688 264.836 143.922 259.367 166.969V173.414C260.93 184.742 266.203 190.406 275.188 190.406C302.141 175.758 315.617 155.055 315.617 128.297V123.609C315.617 100.465 307.609 83.082 291.594 71.4609C288.176 69.5078 284.66 68.5312 281.047 68.5312C271.379 68.5312 265.715 75.1719 264.055 88.4531Z" fill="#FF5A00"></path><path d="M149.211 24H149.797C165.91 24 177.629 38.4531 184.953 67.3594C186.516 76.2461 187.297 84.4492 187.297 91.9688C187.297 99.293 184.758 126.051 179.68 172.242V175.172C180.07 193.531 180.266 207.008 180.266 215.602C180.266 224.977 178.312 229.664 174.406 229.664C171.867 229.664 169.523 224.977 167.375 215.602L166.203 215.016C161.223 219.703 156.926 222.047 153.312 222.047C146.672 222.047 142.18 214.43 139.836 199.195C139.445 195.191 139.25 192.066 139.25 189.82C139.25 179.762 143.352 154.176 151.555 113.062C152.336 104.566 152.727 98.1211 152.727 93.7266C152.727 80.0547 150.188 70.875 145.109 66.1875C144.426 65.7969 143.645 65.6016 142.766 65.6016H142.18C138.762 65.6016 135.637 73.6094 132.805 89.625C131.73 97.0469 130.559 121.461 129.289 162.867C127.531 175.367 124.016 181.617 118.742 181.617C111.125 181.617 104.68 157.984 99.4062 110.719C93.0586 83.7656 85.0508 70.2891 75.3828 70.2891C69.6211 70.2891 66.3008 77.3203 65.4219 91.3828V91.9688C65.4219 104.273 70.3047 126.344 80.0703 158.18C82.0234 167.652 83 175.27 83 181.031C83 204.371 72.4531 219.996 51.3594 227.906C48.4297 228.688 45.6953 229.078 43.1562 229.078H41.3984C23.5273 229.078 12.3945 216.383 8 190.992C11.9062 180.934 17.9609 173.707 26.1641 169.312C42.5703 162.379 50.7734 154.371 50.7734 145.289V140.016C50.7734 137.77 47.8438 118.629 41.9844 82.5938V71.4609C41.9844 47.5352 49.4062 33.2773 64.25 28.6875C64.7383 28.2969 66.1055 28.1016 68.3516 28.1016H69.5234C80.0703 28.1016 92.1797 37.6719 105.852 56.8125C108.098 58.8633 110.441 60.6211 112.883 62.0859C115.715 61.6953 120.598 53.8828 127.531 38.6484C133.879 28.8828 141.105 24 149.211 24Z" fill="#FF5A00"></path></svg>"`
    )
  })

  it('handles nested HTML blocks of the same type (regression)', () => {
    render(
      compiler(theredoc`
        <table>
        <tbody>
            <tr>
            <td>Time</td>
            <td>Payment Criteria</td>
            <td>Payment</td>
            </tr>
            <tr>
            <td>Office Visit </td>
            <td>
                <ul>
                <li>
                    Complete full visit and enroll
                    <ul>
                    <li>Enrolling is fun!</li>
                    </ul>
                </li>
                </ul>
            </td>
            <td>$20</td>
            </tr>
        </tbody>
        </table>
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<table><tbody><tr><td>Time</td><td>Payment Criteria</td><td>Payment</td></tr><tr><td>Office Visit</td><td><ul><li>Complete full visit and enroll             <ul><li>Enrolling is fun!</li></ul></li></ul></td><td>$20</td></tr></tbody></table>"`
    )
  })

  it('regression test for #136', () => {
    render(
      compiler(theredoc`
        $25
        <br>
        <br>
        <br>$50
        <br>
        <br>
        <br>$50
        <br>
        <br>
        <br>$50
        <br>
        <br>
        <br>
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`
      "<p>$25
      <br/>
      <br/>
      <br/>$50
      <br/>
      <br/>
      <br/>$50
      <br/>
      <br/>
      <br/>$50
      <br/>
      <br/>
      <br/></p>"
    `)
  })

  it('regression test for #823 - void element after blank line', () => {
    render(compiler('\n<br>'))
    expect(root.innerHTML).toMatchInlineSnapshot(`"<br/>"`)
  })

  it('regression test for #823 - void element with trailing content', () => {
    render(compiler('\n<br>\nsome text'))
    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><br/><p>some text</p></div>"`
    )
  })

  it('regression test for #856 - hr without newline drops subsequent content', () => {
    render(compiler('<p></p><hr><p></p>'))
    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p></p><hr/><p></p></div>"`
    )
  })

  it('regression test for #856 - hr without newline drops text content after', () => {
    render(compiler('<p>before</p><hr><p>after</p>'))
    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p>before</p><hr/><p>after</p></div>"`
    )
  })

  it('regression test for #856 - self-closing hr without newline drops subsequent content', () => {
    render(compiler('<p>before</p><hr /><p>after</p>'))
    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p>before</p><hr/><p>after</p></div>"`
    )
  })

  it('regression test for #862 - markdown list inside HTML table cell', () => {
    render(
      compiler(theredoc`
        <table>
          <tbody>
            <tr>
              <td>Foo 1</td>
              <td>Bar 1</td>
            </tr>
            <tr>
              <td>Foo 2</td>
              <td>A list:

        - one
        - two
        - three
              </td>
            </tr>
          </tbody>
        </table>
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<table><tbody><tr><td>Foo 1</td><td>Bar 1</td></tr><tr><td>Foo 2</td><td><p>A list:</p><ul><li>one</li><li>two</li><li>three</li></ul></td></tr></tbody></table>"`
    )
  })

  it('regression test for #860 - HTML block content without blank lines is not processed as markdown, preserving it literally', () => {
    render(compiler('<div>\n*Emphasized* text.\n</div>'))
    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div>*Emphasized* text.</div>"`
    )
  })

  it('regression test for #860 - HTML block with blank-line-delimited content does parse markdown, since blank lines around content inside an HTML block allow markdown parsing', () => {
    render(compiler('<div>\n\n*Emphasized* text.\n\n</div>'))
    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p><em>Emphasized</em> text.</p></div>"`
    )
  })

  it('regression test for #170', () => {
    render(
      compiler(theredoc`
        <table>
          <tbody>
            <tr>
              <td>a</td>
              <td>b</td>
              <td>c</td>
            </tr>
            <tr>
              <td>left</td>
              <td>
                <p>Start of table</p>
                <ul>
                  <li>List 1</li>
                  <li>
                    <ul>
                      <li>Nested List 1</li>
                    </ul>
                  </li>
                  <li>
                    <ul>
                      <li>list 2</li>
                    </ul>
                  </li>
                </ul>
              </td>
              <td>right</td>
            </tr>
          </tbody>
        </table>
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<table><tbody><tr><td>a</td><td>b</td><td>c</td></tr><tr><td>left</td><td><p>Start of table</p><ul><li>List 1</li><li><ul><li>Nested List 1</li></ul></li><li><ul><li>list 2</li></ul></li></ul></td><td>right</td></tr></tbody></table>"`
    )
  })

  it('#140 self-closing HTML with indentation', () => {
    function DatePicker() {
      return <div className="datepicker" />
    }

    render(
      compiler(
        theredoc`
          <DatePicker
            biasTowardDateTime="2017-12-05T07:39:36.091Z"
            timezone="UTC+5"
          />
        `,
        { overrides: { DatePicker } }
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div class="datepicker"></div>"`
    )
  })

  it('handles jsx attribute interpolation as a string', () => {
    function DatePicker({
      endTime,
      startTime,
    }: {
      endTime: React.ReactNode
      startTime: React.ReactNode
    }) {
      return (
        <div>
          {startTime} to {endTime}
        </div>
      )
    }

    render(
      compiler(
        theredoc`
          <DatePicker
            startTime={1514579720511}
            endTime={"1514579720512"}
          />
        `,
        { overrides: { DatePicker } }
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div>1514579720511<!-- --> to <!-- -->&quot;1514579720512&quot;</div>"`
    )
  })

  it('handles jsx inside jsx interpolations', () => {
    function InterpolationTest({
      component,
      component2,
      component3,
      component4,
    }: {
      component: React.ReactNode
      component2: React.ReactNode
      component3: React.ReactNode
      component4: React.ReactNode
    }) {
      return (
        <div>
          {component} and {component2} and {component3} and {component4}
        </div>
      )
    }

    function Inner({
      children,
      ...props
    }: {
      children?: React.ReactNode
      [key: string]: unknown
    }) {
      return (
        <div {...props} className="inner">
          {children}
        </div>
      )
    }

    render(
      compiler(
        theredoc`
          <InterpolationTest
            component={<Inner children="bah" />}
            component2={<Inner>blah</Inner>}
            component3={<Inner disabled />}
            component4={<Inner disabled={false} />}
          />
        `,
        { overrides: { Inner, InterpolationTest } }
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><div class="inner">bah</div> and <div class="inner">blah</div> and <div disabled="" class="inner"></div> and <div class="inner"></div></div>"`
    )
  })

  it('handles malformed HTML', () => {
    render(
      compiler(
        theredoc`
          <g>
          <g>
          <path fill="#ffffff"/>
          </g>
          <path fill="#ffffff"/>
        `
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<g><g><path fill="#ffffff"></path></g><path fill="#ffffff"></path></g>"`
    )
  })

  it('allows whitespace between attribute and value', () => {
    render(
      compiler(
        theredoc`
          <div class = "foo" style= "background:red;" id ="baz">
          Bar
          </div>
        `
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div class="foo" style="background:red" id="baz">Bar</div>"`
    )
  })

  it('handles a raw hashtag inside HTML', () => {
    render(compiler(['"<span>#</span>"'].join('\n')))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<span>&quot;<span>#</span>&quot;</span>"`
    )
  })

  it('handles a heading inside HTML', () => {
    render(compiler('"<span># foo</span>"'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<span>&quot;<span><h1 id="foo">foo</h1></span>&quot;</span>"`
    )
  })

  it('does not parse the inside of <style> blocks', () => {
    render(
      compiler(
        theredoc`
          <style>
            .bar {
              color: red;
            }
          </style>
        `,
        { tagfilter: false }
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`
      "<style>  .bar {
          color: red;
        }</style>"
    `)
  })

  it('does not parse the inside of <script> blocks', () => {
    render(
      compiler(
        theredoc`
          <script>
            new Date();
          </script>
        `,
        { tagfilter: false }
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<script>  new Date();</script>"`
    )
  })

  it('does not parse the inside of <script> blocks with weird capitalization', () => {
    spyOn(console, 'error').mockImplementation(() => {})
    render(
      compiler(['<SCRIPT>', '  new Date();', '</SCRIPT>'].join('\n'), {
        tagfilter: false,
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<SCRIPT>  new Date();</SCRIPT>"`
    )
  })

  it.each([
    ['x<span></span></span', '<span>x<span></span>&lt;/span</span>'],
    ['x<div></div></div', '<span>x<div></div>&lt;/div</span>'],
    ['x<Foo></Foo></Foo', '<span>x<Foo></Foo>&lt;/Foo</span>'],
  ])('leaves the second closer of %j as text', (input, expected) => {
    spyOn(console, 'error').mockImplementation(() => {})
    render(compiler(input))

    expect(root.innerHTML).toBe(expected)
  })

  it.each([
    '<!--@/>',
    '<!A[@e>',
  ])('renders %j as a raw block, which writes no markup', markup => {
    render(compiler(markup, { forceBlock: true }))

    expect(root.innerHTML).toBe('')
  })

  it('renders the children of a stored block with its private fields dropped', () => {
    expect(
      renderToStaticMarkup(
        astToJSX(storedAST('<div>\n  <div/>\n  <span>content</span>\n</div>'))
      )
    ).toBe('<div><div></div><p><span>content</span></p></div>')
  })

  describe('tagfilter escapes dangerous tags by default', () => {
    it('escapes script with default options via compiler()', () => {
      render(compiler('<script>alert(1)</script>'))
      expect(root.innerHTML).toBe(
        '<span>&lt;script&gt;alert(1)&lt;/script&gt;</span>'
      )
    })

    it('escapes dangerous tags by default via astToJSX(), as compiler() does (regression: render paths read options.tagfilter directly while only the parse-time options were defaulted)', () => {
      render(astToJSX(parser('<script>alert(1)</script>')))
      expect(root.innerHTML).toBe(
        '<span>&lt;script&gt;alert(1)&lt;/script&gt;</span>'
      )
    })

    it('passes dangerous tags through only when tagfilter is explicitly disabled', () => {
      render(compiler('<script>\nx\n</script>', { tagfilter: false }))
      expect(root.innerHTML).toBe('<script>x</script>')
    })

    it.each([
      [
        'base',
        '<base href="https://evil.example/">',
        '<span>&lt;base href=&quot;https://evil.example/&quot;&gt;</span>',
      ],
      [
        'meta',
        '<meta http-equiv="refresh" content="0;url=https://evil.example">',
        '<span>&lt;meta http-equiv=&quot;refresh&quot; content=&quot;0;url=https://evil.example&quot;&gt;</span>',
      ],
      [
        'link',
        '<link rel="stylesheet" href="https://evil.example/x.css">',
        '<span>&lt;link rel=&quot;stylesheet&quot; href=&quot;https://evil.example/x.css&quot;&gt;</span>',
      ],
      [
        'body',
        '<body style="display:none">',
        '<span>&lt;body style=&quot;display:none&quot;&gt;</span>',
      ],
      [
        'html',
        '<html dir="rtl">',
        '<span>&lt;html dir=&quot;rtl&quot;&gt;</span>',
      ],
      [
        'self-closed meta',
        '<meta charset="utf-8" />',
        '<span>&lt;meta charset=&quot;utf-8&quot; /&gt;</span>',
      ],
      ['self-closed title', '<title />', '<span>&lt;title /&gt;</span>'],
    ])('tagfilter escapes %s, which changes the whole page (relative URL base, redirect, stylesheet, body or root attributes), as block and inline text without a synthesized closer and with the author slash kept', (_tag, source, block) => {
      render(compiler(source, { forceBlock: true }))
      expect(root.innerHTML).toBe(block)
      render(compiler(`a ${source} b`))
      expect(root.innerHTML).toBe(`<span>a ${block} b</span>`)
    })

    it('tagfilter keeps a closer the author wrote for a void tag, and adds none when the author wrote none', () => {
      render(compiler('<base href=x></base>'))
      expect(root.innerHTML).toBe(
        '<span><span>&lt;base href=x&gt;</span><span>&lt;/base&gt;</span></span>'
      )
      render(compiler('<base href=x>', { forceBlock: true }))
      expect(root.innerHTML).toBe('<span>&lt;base href=x&gt;</span>')
      render(
        astToJSX([
          {
            type: RuleType.htmlBlock,
            tag: 'base',
            attrs: { href: 'x' },
            children: [],
          },
        ])
      )
      expect(root.innerHTML).toBe(
        '<span>&lt;base href=&quot;x&quot;&gt;</span>'
      )
    })

    describe('tagfilter honors an override that renames the tag', () => {
      const Link = (props: Record<string, unknown>) => (
        <a data-component="Link" {...props} />
      )

      it('renders a registered component named like a filtered tag, block and inline', () => {
        render(
          compiler('<Link href="/docs" />', {
            forceBlock: true,
            overrides: { Link },
          })
        )
        expect(root.innerHTML).toBe(
          '<a data-component="Link" href="/docs"></a>'
        )
        render(compiler('a <Link href="/docs" /> b', { overrides: { Link } }))
        expect(root.innerHTML).toBe(
          '<span>a <a data-component="Link" href="/docs"></a> b</span>'
        )
      })

      it('keeps an unregistered tag named like a filtered tag as inert text, since a browser reads it as the filtered tag', () => {
        render(compiler('<Link href="/docs" />', { forceBlock: true }))
        expect(root.innerHTML).toBe(
          '<span>&lt;Link href=&quot;/docs&quot; /&gt;</span>'
        )
        render(compiler('a <Link href="/docs" /> b'))
        expect(root.innerHTML).toBe(
          '<span>a <span>&lt;Link href=&quot;/docs&quot; /&gt;</span> b</span>'
        )
      })

      it('renders a filtered tag whose override resolves to another string tag as that tag', () => {
        render(
          compiler('<base href="/x" />', {
            forceBlock: true,
            overrides: { base: { component: 'span' } },
          })
        )
        expect(root.innerHTML).toBe('<span href="/x"></span>')
        render(
          compiler('hi <base href="/x"> there', {
            overrides: { base: { component: 'span' } },
          })
        )
        expect(root.innerHTML).toBe(
          '<span>hi <span href="/x"></span> there</span>'
        )
      })

      it('renders a tag whose override resolves to a filtered string tag as that tag, block and inline', () => {
        render(
          compiler('<Foo href="/x"></Foo>', {
            forceBlock: true,
            overrides: { Foo: { component: 'base' } },
          })
        )
        expect(root.innerHTML).toBe('<base href="/x"/>')
        render(
          compiler('hi <Foo>t</Foo> there', {
            overrides: { Foo: { component: 'base' } },
          })
        )
        expect(root.innerHTML).toBe('<span>hi <base/> there</span>')
        render(
          compiler('hi <Foo href="/x"> there', {
            overrides: { Foo: { component: 'base' } },
          })
        )
        expect(root.innerHTML).toBe('<span>hi <base href="/x"/> there</span>')
      })

      it('renders an Embed tag whose override resolves to iframe as that iframe, block and inline', () => {
        const overrides = { Embed: { component: 'iframe' } } as const
        render(
          compiler('<Embed src="https://x.example/v" />', {
            forceBlock: true,
            overrides,
          })
        )
        expect(root.innerHTML).toBe(
          '<iframe src="https://x.example/v"></iframe>'
        )
        render(
          compiler('a <Embed src="https://x.example/v" /> b', { overrides })
        )
        expect(root.innerHTML).toBe(
          '<span>a <iframe src="https://x.example/v"></iframe> b</span>'
        )
      })

      it('keeps a filtered tag inert when its override only adds props', () => {
        const overrides = { iframe: { props: { title: 'x' } } }
        render(
          compiler('<iframe src="https://x.example/v"></iframe>', {
            forceBlock: true,
            overrides,
          })
        )
        expect(root.innerHTML).toBe(
          '<span>&lt;iframe src=&quot;https://x.example/v&quot;&gt;&lt;/iframe&gt;</span>'
        )
        render(
          compiler('a <iframe src="https://x.example/v" /> b', { overrides })
        )
        expect(root.innerHTML).toBe(
          '<span>a <span>&lt;iframe src=&quot;https://x.example/v&quot; /&gt;</span> b</span>'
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
          '<span>&lt;Iframe src=&quot;https://x.example/v&quot;&gt;&lt;/Iframe&gt;</span>',
        ],
        [
          '<Base href="/x" />',
          { base: { component: 'base' } },
          '<span>&lt;Base href=&quot;/x&quot; /&gt;</span>',
        ],
        [
          'a <Base href="/x" /> b',
          { base: { component: 'base' } },
          '<p>a <span>&lt;Base href=&quot;/x&quot; /&gt;</span> b</p>',
        ],
        [
          '<META http-equiv=refresh content="0;url=x">',
          { meta: { component: 'meta', props: { a: 1 } } },
          '<span>&lt;META http-equiv=refresh content=&quot;0;url=x&quot;&gt;</span>',
        ],
      ] as const)('keeps %j inert when its override names the same tag in another case: %j', (input, overrides, expected) => {
        render(compiler(input, { forceBlock: true, overrides }))
        expect(root.innerHTML).toBe(expected)
      })

      it.each([
        ['<pre>x</preamble> y</pre>', '<pre>x&lt;/preamble&gt; y</pre>'],
        ['<pre>x</pre/> y', '<pre>x</pre>'],
        [
          '<textarea title="</textarea/"><script>alert(1)</script></textarea>',
          '<span>&lt;textarea title=&quot;&lt;/textarea/&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;&lt;/textarea&gt;</span>',
        ],
      ] as const)('ends a type 1 block only at a closer whose whole tag name matches: %j as %j', (input, expected) => {
        render(compiler(input, { forceBlock: true }))
        expect(root.innerHTML).toBe(expected)
      })

      it('renders a registered component named like a verbatim-body tag, block and inline', () => {
        const Textarea = (props: { children?: React.ReactNode }) => (
          <em data-component="Textarea">{props.children}</em>
        )
        render(
          compiler('<Textarea>hi</Textarea>', {
            forceBlock: true,
            overrides: { Textarea },
          })
        )
        expect(root.innerHTML).toBe('<em data-component="Textarea">hi</em>')
        render(
          compiler('a <Textarea>hi</Textarea> b', { overrides: { Textarea } })
        )
        expect(root.innerHTML).toBe(
          '<span>a <em data-component="Textarea">hi</em> b</span>'
        )
      })

      it('renders a verbatim-body tag whose override resolves to another string tag as that tag with its body', () => {
        render(
          compiler('<textarea>hi</textarea>', {
            forceBlock: true,
            overrides: { textarea: { component: 'div' } },
          })
        )
        expect(root.innerHTML).toBe('<div>hi</div>')
        render(
          compiler('a <textarea>hi</textarea> b', {
            overrides: { textarea: { component: 'div' } },
          })
        )
        expect(root.innerHTML).toBe('<span>a <div>hi</div> b</span>')
      })
    })
  })

  it('handles nested tags of the same type with attributes', () => {
    render(
      compiler(theredoc`
        <div id="foo">
          <div id="bar">Baz</div>
        </div>
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div id="foo"><div id="bar">Baz</div></div>"`
    )
  })

  it('#180 handles invalid character error with angle brackets', () => {
    render(compiler('1<2 or 2>1'))

    expect(root.innerHTML).toMatchInlineSnapshot(`"1&lt;2 or 2&gt;1"`)
  })

  it('#181 handling of figure blocks', () => {
    render(
      compiler(
        theredoc`
          <figure>
          ![](//placehold.it/300x200)
          <figcaption>This is a placeholder image</figcaption>
          </figure>
        `
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<link rel="preload" as="image" href="//placehold.it/300x200"/><figure><img src="//placehold.it/300x200"/><figcaption>This is a placeholder image</figcaption></figure>"`
    )
  })

  it('#185 handles block syntax MD + HTML inside HTML', () => {
    render(
      compiler(theredoc`
        <details>
        <summary>Solution</summary>

        \`\`\`jsx
        import styled from 'styled-components';
        \`\`\`
        </details>
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<details><summary>Solution</summary><pre><code class="language-jsx lang-jsx">import styled from &#x27;styled-components&#x27;;</code></pre></details>"`
    )
  })

  it('#207 handles tables inside HTML', () => {
    render(
      compiler(theredoc`
        <details>
        <summary>Click here</summary>

        | Heading 1 | Heading 2 |
        | --------- | --------- |
        | Foo       | Bar       |

        </details>
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<details><summary>Click here</summary><table><thead><tr><th>Heading 1</th><th>Heading 2</th></tr></thead><tbody><tr><td>Foo</td><td>Bar</td></tr></tbody></table></details>"`
    )
  })

  it('#185 misc regression test', () => {
    render(
      compiler(theredoc`
        <details>
        <summary>View collapsed content</summary>

        # Title h1

        ## Title h2

        Text content

        * list 1
        * list 2
        * list 3


        </details>
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<details><summary>View collapsed content</summary><h1 id="title-h1">Title h1</h1><h2 id="title-h2">Title h2</h2><p>Text content</p><ul><li>list 1</li><li>list 2</li><li>list 3</li></ul></details>"`
    )
  })

  it('multiline left-trims by the same amount as the first line', () => {
    render(
      compiler(theredoc`
        <div>
        \`\`\`kotlin
        fun main() {
            print("Hello world")
        }
        \`\`\`
        </div>
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`
      "<div><pre><code class="language-kotlin lang-kotlin">fun main() {
          print(&quot;Hello world&quot;)
      }</code></pre></div>"
    `)
  })

  it('nested lists work inside html', () => {
    render(
      compiler(theredoc`
        <div>
        * hi
        * hello
            * how are you?
        </div>
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><ul><li>hi</li><li>hello<ul><li>how are you?</li></ul></li></ul></div>"`
    )
  })

  it('#214 nested paragraphs work inside html', () => {
    render(
      compiler(theredoc`
        <div>
          Hello

          World
        </div>
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p>Hello</p><p>World</p></div>"`
    )
  })

  it('does not consume trailing whitespace if there is no newline', () => {
    const Foo = () => <span>Hello</span>

    render(compiler('<Foo/> World!', { overrides: { Foo } }))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<span><span>Hello</span> World!</span>"`
    )
  })

  it('should not fail with lots of \\n in the middle of the text', () => {
    render(
      compiler(
        'Text\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\ntext',
        {
          forceBlock: true,
        }
      )
    )
    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p>Text</p><p>text</p></div>"`
    )
  })

  it('should not render html if disableParsingRawHTML is true', () => {
    render(
      compiler('Text with <span>html</span> inside', {
        disableParsingRawHTML: true,
      })
    )
    expect(root.innerHTML).toMatchInlineSnapshot(
      `"Text with &lt;span&gt;html&lt;/span&gt; inside"`
    )
  })

  it('should render html if disableParsingRawHTML is false', () => {
    render(
      compiler('Text with <span>html</span> inside', {
        disableParsingRawHTML: false,
      })
    )
    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<span>Text with <span>html</span> inside</span>"`
    )
  })

  it('#465 misc regression test', () => {
    render(compiler('hello [h]:m **world**'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<span>hello [h]:m <strong>world</strong></span>"`
    )
  })

  it('#455 fenced code block regression test', () => {
    render(
      compiler(`Hello world example

\`\`\`python data-start="2"
print("hello world")
\`\`\``)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p>Hello world example</p><pre><code data-start="2" class="language-python lang-python">print(&quot;hello world&quot;)</code></pre></div>"`
    )
  })

  it('#444 switching list formats regression test', () => {
    render(
      compiler(
        `
1.  One
2.  Two
3.  Three

*   Red
*   Green
*   Blue
        `
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><ol start="1"><li>One</li><li>Two</li><li>Three</li></ol><ul><li>Red</li><li>Green</li><li>Blue</li></ul></div>"`
    )
  })

  it('#466 list-like syntax inside link regression test', () => {
    render(
      compiler(
        'Hello, I think that [6. Markdown](http://daringfireball.net/projects/markdown/) lets you write content in a really natural way.'
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<span>Hello, I think that <a href="http://daringfireball.net/projects/markdown/">6. Markdown</a> lets you write content in a really natural way.</span>"`
    )
  })

  it('#540 multiline attributes are supported', () => {
    render(
      compiler(
        `<p>
Item detail
<span
  style="
    color: #fddb67;
    font-size: 11px;
    font-style: normal;
    font-weight: 500;
    line-height: 18px;
    text-decoration-line: underline;
  "
  >debug item 1</span
>
</p>`
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`
      "<p>Item detail
      <span style="color:#fddb67;font-size:11px;font-style:normal;font-weight:500;line-height:18px;text-decoration-line:underline">debug item 1</span></p>"
    `)
  })

  it('#781 custom elements with multi-line attributes should only render once', () => {
    render(
      compiler(`<dl-custom
  data-variant='horizontalTable'
>
  <dt>title 1</dt>
  <dd>description 1</dd>
</dl-custom>`)
    )

    const openingTagCount = (root.innerHTML.match(/<dl-custom/g) || []).length
    expect(openingTagCount).toBe(1)
    expect(root.innerHTML).toContain('data-variant="horizontalTable"')
    expect(root.innerHTML).toContain('title 1')
  })

  describe('#781 multi-line attribute variations', () => {
    it('should handle trailing newline', () => {
      render(
        compiler(`<dl-custom
  data-variant='horizontalTable'
>
  <dt>title 1</dt>
</dl-custom>
`)
      )
      expect(root.innerHTML).toMatchInlineSnapshot(
        `"<dl-custom data-variant="horizontalTable"><dt>title 1</dt></dl-custom>"`
      )
    })

    it('should handle CRLF line endings', () => {
      render(
        compiler(
          `<dl-custom\r\n  data-variant='horizontalTable'\r\n>\r\n  <dt>title</dt>\r\n</dl-custom>`
        )
      )
      expect(root.innerHTML).toMatchInlineSnapshot(
        `"<dl-custom data-variant="horizontalTable"><dt>title</dt></dl-custom>"`
      )
    })

    it('should handle attribute on same line as tag', () => {
      render(
        compiler(`<dl-custom data-variant='horizontalTable'>
  <dt>title</dt>
</dl-custom>`)
      )
      expect(root.innerHTML).toMatchInlineSnapshot(
        `"<dl-custom data-variant="horizontalTable"><dt>title</dt></dl-custom>"`
      )
    })

    it('should handle multiple attributes on separate lines', () => {
      render(
        compiler(`<custom-element
  data-a="1"
  data-b="2"
  data-c="3"
>
  content
</custom-element>`)
      )
      expect(root.innerHTML).toMatchInlineSnapshot(
        `"<custom-element data-a="1" data-b="2" data-c="3">content</custom-element>"`
      )
    })

    it('should handle JSX-style components with multi-line attributes', () => {
      render(
        compiler(`<my-component
  className="wrapper"
  onClick={handleClick}
>
  inner content
</my-component>`)
      )
      expect(root.innerHTML).toMatchInlineSnapshot(
        `"<my-component class="wrapper">inner content</my-component>"`
      )
    })

    it('should handle the full original issue example', () => {
      render(
        compiler(`<dl-custom
  data-variant='horizontalTable'
>
  <dt>title 1</dt>
  <dd>description 1</dd>
  <dt>title 2</dt>
  <dd>description 2</dd>
  <dt>title 3</dt>
  <dd>description 3</dd>
</dl-custom>`)
      )
      expect(root.innerHTML).toMatchInlineSnapshot(
        `"<dl-custom data-variant="horizontalTable"><dt>title 1</dt><dd>description 1</dd><dt>title 2</dt><dd>description 2</dd><dt>title 3</dt><dd>description 3</dd></dl-custom>"`
      )
    })
  })

  it('#686 should not add unnecessary paragraphs', () => {
    render(compiler('<tag1><tag2>text1</tag2>text2</tag1>'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<tag1><tag2>text1</tag2>text2</tag1>"`
    )
  })

  it('should not process pre blocks inside of arbitrary HTML', () => {
    render(
      compiler(`<table><tr><td>
<pre>
**Hello**,

_world_.
</pre>
</td></tr></table>`)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`
      "<div><table><tr><td>
      <pre>
      **Hello**,
      </table><p><em>world</em>.
      <pre></pre></p><td></td></div>"
    `)
  })
})

describe('horizontal rules', () => {
  it('should handle the various syntaxes', () => {
    render(
      compiler(theredoc`
        * * *

        ***

        *****

        - - -

        ---------------------------------------
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><hr/><hr/><hr/><hr/><hr/></div>"`
    )
  })
})

describe('line breaks', () => {
  it('should be added for 2-space sequences', () => {
    render(compiler(['hello  ', 'there'].join('\n')))

    expect(root.innerHTML).toMatchInlineSnapshot(`"<p>hello<br/>there</p>"`)
  })

  it('should be added for 2-space sequences inside list items (issue #766)', () => {
    render(compiler(['- c  ', '  d'].join('\n')))

    expect(root.innerHTML).toMatchInlineSnapshot(`"<ul><li>c<br/>d</li></ul>"`)
  })

  it('should be added for 2-space sequences inside blockquotes in list items (additional regression test for #766)', () => {
    render(compiler(['- > a  ', '  > b'].join('\n')))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<ul><li><blockquote><p>a<br/>b</p></blockquote></li></ul>"`
    )
  })
})

describe('fenced code blocks', () => {
  it('should be handled', () => {
    render(compiler(['```js', 'foo', '```'].join('\n')))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<pre><code class="language-js lang-js">foo</code></pre>"`
    )
  })

  it('should not strip HTML comments inside fenced blocks', () => {
    render(
      compiler(
        `
\`\`\`html
<!-- something -->
Yeah boi
\`\`\`
`.trim()
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`
      "<pre><code class="language-html lang-html">&lt;!-- something --&gt;
      Yeah boi</code></pre>"
    `)
  })

  it('regression 602 - should treat anything following ``` as code until the closing pair', () => {
    render(compiler('```\nfoo'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<pre><code class="">foo</code></pre>"`
    )
  })

  it('regression 670 - fenced code block intentional escape', () => {
    render(compiler('```\n\\%\n```'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<pre><code class="">\\%</code></pre>"`
    )
  })
})

describe('indented code blocks', () => {
  it('should be handled', () => {
    render(compiler('    foo\n\n'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<pre><code class="">foo</code></pre>"`
    )
  })
})

describe('inline code blocks', () => {
  it('naked backticks can be used unescaped if there are two or more outer backticks', () => {
    render(compiler('``hi `foo` there``'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<code>hi \`foo\` there</code>"`
    )
  })
})

describe('footnotes', () => {
  it('should handle conversion of references into links', () => {
    render(
      compiler(theredoc`
        foo[^abc] bar

        [^abc]: Baz baz
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p>foo<a href="#abc"><sup>abc</sup></a> bar</p><footer><div id="abc">abc: <!-- -->Baz baz</div></footer></div>"`
    )
  })

  it('should handle complex references', () => {
    render(
      compiler(theredoc`
        foo[^referencé heré 123] bar

        [^referencé heré 123]: Baz baz
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p>foo<a href="#reference-here-123"><sup>referencé heré 123</sup></a> bar</p><footer><div id="reference-here-123">referencé heré 123: <!-- -->Baz baz</div></footer></div>"`
    )
  })

  it('should handle conversion of multiple references into links', () => {
    render(
      compiler(theredoc`
        foo[^abc] bar. baz[^def]

        [^abc]: Baz baz
        [^def]: Def
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p>foo<a href="#abc"><sup>abc</sup></a> bar. baz<a href="#def"><sup>def</sup></a></p><footer><div id="abc">abc: <!-- -->Baz baz</div><div id="def">def: <!-- -->Def</div></footer></div>"`
    )
  })

  it('should inject the definitions in a footer at the end of the root', () => {
    render(
      compiler(theredoc`
        foo[^abc] bar

        [^abc]: Baz baz
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p>foo<a href="#abc"><sup>abc</sup></a> bar</p><footer><div id="abc">abc: <!-- -->Baz baz</div></footer></div>"`
    )
  })

  it('should handle single word footnote definitions', () => {
    render(
      compiler(theredoc`
        foo[^abc] bar

        [^abc]: Baz
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p>foo<a href="#abc"><sup>abc</sup></a> bar</p><footer><div id="abc">abc: <!-- -->Baz</div></footer></div>"`
    )
  })

  it('should not blow up if footnote syntax is seen but no matching footnote was found', () => {
    expect(() => render(compiler('[one] [two]'))).not.toThrow()
    expect(root.innerHTML).toMatchInlineSnapshot(`"[one] [two]"`)
  })

  it('should handle multiline footnotes', () => {
    render(
      compiler(theredoc`
        foo[^abc] bar

        [^abc]: Baz
          line2
          line3

        After footnotes content
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`
      "<div><p>foo<a href="#abc"><sup>abc</sup></a> bar</p><p>After footnotes content</p><footer><div id="abc">abc: <!-- -->Baz
      line2
      line3</div></footer></div>"
    `)
  })

  it('should handle mixed multiline and singleline footnotes', () => {
    render(
      compiler(theredoc`
        a[^a] b[^b] c[^c]

        [^a]: single
        [^b]: bbbb
          bbbb
          bbbb
        [^c]: single-c
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`
      "<div><p>a<a href="#a"><sup>a</sup></a> b<a href="#b"><sup>b</sup></a> c<a href="#c"><sup>c</sup></a></p><footer><div id="a">a: <!-- -->single</div><div id="b">b: <!-- -->bbbb
      bbbb
      bbbb</div><div id="c">c: <!-- -->single-c</div></footer></div>"
    `)
  })

  it('should handle indented multiline footnote', () => {
    render(
      compiler(theredoc`
        Here's a simple footnote,[^1] and here's a longer one.[^bignote]

        [^1]: This is the first footnote.

        [^bignote]: Here's one with multiple paragraphs and code.

            Indent paragraphs to include them in the footnote.

            \`{ my code }\`

            Add as many paragraphs as you like.
      `)
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`
      "<div><p>Here&#x27;s a simple footnote,<a href="#1"><sup>1</sup></a> and here&#x27;s a longer one.<a href="#bignote"><sup>bignote</sup></a></p><footer><div id="1">1: <!-- -->This is the first footnote.</div><div id="bignote">bignote: <!-- -->Here&#x27;s one with multiple paragraphs and code.

      Indent paragraphs to include them in the footnote.

      <code>{ my code }</code>

      Add as many paragraphs as you like.</div></footer></div>"
    `)
  })
})

describe('named character entity decoding', () => {
  const content =
    '&AElig;,&Aacute;,&Acirc;,&Agrave;,&Aring;,&Atilde;,&Auml;,&Ccedil;,&Eacute;,&Ecirc;,&Egrave;,&Euml;,&Iacute;,&Icirc;,&Igrave;,&Iuml;,&Ntilde;,&Oacute;,&Ocirc;,&Ograve;,&Oslash;,&Otilde;,&Ouml;,&Uacute;,&Ucirc;,&Ugrave;,&Uuml;,&Yacute;,&aacute;,&acirc;,&aelig;,&agrave;,&aring;,&atilde;,&auml;,&ccedil;,&coy;,&eacute;,&ecirc;,&egrave;,&euml;,&ge;,&iacute;,&icirc;,&igrave;,&iuml;,&laquo;,&le;,&nbsp;,&ntilde;,&oacute;,&ocirc;,&ograve;,&oslash;,&otilde;,&ouml;,&para;,&quot;,&raquo;,&szlig;,&uacute;,&ucirc;,&ugrave;,&uuml;,&yacute;'

  it('should replace special HTML characters', () => {
    render(compiler(content))
    expect(root.innerHTML).toMatchInlineSnapshot(
      `"Æ,Á,Â,À,Å,Ã,Ä,Ç,É,Ê,È,Ë,Í,Î,Ì,Ï,Ñ,Ó,Ô,Ò,Ø,Õ,Ö,Ú,Û,Ù,Ü,Ý,á,â,Æ,à,å,ã,ä,ç,&amp;coy;,é,ê,è,ë,≥,í,î,ì,ï,«,≤, ,ñ,ó,ô,ò,ø,õ,ö,¶,&quot;,»,ß,ú,û,ù,ü,ý"`
    )
  })
})

describe('options.forceBlock', () => {
  it('treats given markdown as block-context', () => {
    render(
      compiler("Hello. _Beautiful_ day isn't it?", {
        forceBlock: true,
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<p>Hello. <em>Beautiful</em> day isn&#x27;t it?</p>"`
    )
  })
})

describe('options.forceInline', () => {
  it('treats given markdown as inline-context, passing through any block-level markdown syntax', () => {
    render(compiler('# You got it babe!', { forceInline: true }))

    expect(root.innerHTML).toMatchInlineSnapshot(`"# You got it babe!"`)
  })
})

describe('options.wrapper', () => {
  it('is ignored when there is a single child', () => {
    render(compiler('Hello, world!', { wrapper: 'article' }))

    expect(root.innerHTML).toMatchInlineSnapshot(`"Hello, world!"`)
  })

  it('overrides the wrapper element when there are multiple children', () => {
    render(compiler('Hello\n\nworld!', { wrapper: 'article' }))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<article><p>Hello</p><p>world!</p></article>"`
    )
  })

  it('renders an array when `null`', () => {
    expect(
      compiler('Hello\n\nworld!', { wrapper: null })
    ).toMatchInlineSnapshot(`
      [
        {
          "$$typeof": Symbol(react.transitional.element),
          "_debugStack": null,
          "_debugTask": null,
          "_owner": null,
          "_store": {},
          "key": "0",
          "props": {
            "children": [
              "Hello",
            ],
          },
          "ref": null,
          "type": "p",
        },
        {
          "$$typeof": Symbol(react.transitional.element),
          "_debugStack": null,
          "_debugTask": null,
          "_owner": null,
          "_store": {},
          "key": "1",
          "props": {
            "children": [
              "world!",
            ],
          },
          "ref": null,
          "type": "p",
        },
      ]
    `)
  })

  it('works with `React.Fragment`', () => {
    render(compiler('Hello\n\nworld!', { wrapper: React.Fragment }))

    expect(root.innerHTML).toMatchInlineSnapshot(`"<p>Hello</p><p>world!</p>"`)
  })
})

describe('options.forceWrapper', () => {
  it('ensures wrapper element is present even with a single child', () => {
    render(compiler('Hi Evan', { wrapper: 'aside', forceWrapper: true }))

    expect(root.innerHTML).toMatchInlineSnapshot(`"<aside>Hi Evan</aside>"`)
  })
})

describe('options.createElement', () => {
  it('should render a <custom> element if render function overrides the element type', () => {
    render(
      compiler('Hello', {
        createElement(_tag, props, children) {
          return React.createElement('custom', props, children)
        },
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`"Hello"`)
  })

  it('should render an empty <div> element', () => {
    render(
      compiler('Hello', {
        createElement() {
          return React.createElement('div')
        },
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`"Hello"`)
  })
})

describe('options.renderRule', () => {
  it('should allow arbitrary modification of content', () => {
    render(
      compiler('Hello.\n\n```latex\n$$f(X,n) = X_n + X_{n-1}$$\n```\n', {
        renderRule(next, node, _renderChildren, state) {
          if (node.type === RuleType.codeBlock && node.lang === 'latex') {
            return <div key={state.key}>I'm latex.</div>
          }

          return next()
        },
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p>Hello.</p><div>I&#x27;m latex.</div></div>"`
    )
  })

  it('can be used to handle shortcodes', () => {
    const shortcodeMap: Record<string, string> = {
      'big-smile': '🙂',
    }

    const detector = /(:[^:]+:)/g

    const replaceEmoji = (text: string): React.ReactNode =>
      text.split(detector).map((part, index) => {
        if (part.startsWith(':') && part.endsWith(':')) {
          const shortcode = part.slice(1, -1)

          return <span key={index}>{shortcodeMap[shortcode] || part}</span>
        }

        return part
      })

    render(
      compiler('Hey there! :big-smile:', {
        renderRule(next, node) {
          if (node.type === RuleType.text && detector.test(node.text)) {
            return replaceEmoji(node.text)
          }

          return next()
        },
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<span>Hey there! <span>🙂</span></span>"`
    )
  })
})

describe('options.slugify', () => {
  it('should use a custom slugify function rather than the default if set and valid', () => {
    render(compiler('# 中文', { slugify: str => str }))

    expect(root.innerHTML).toMatchInlineSnapshot(`"<h1 id="中文">中文</h1>"`)
  })

  it('should use the default function if unset', () => {
    render(compiler('# 中文'))

    expect(root.innerHTML).toMatchInlineSnapshot(`"<h1>中文</h1>"`)
  })

  it('should throw error, and fail type-checking, if invalid', () => {
    expect(() => {
      // @ts-expect-error -- negative-behavior test: invalid slugify option must throw
      render(compiler('# 中文', { slugify: 'invalid' }))
    }).toThrow()
  })

  it('should throw error, and fail type-checking, if options.overrides is not an object', () => {
    expect(() => {
      // @ts-expect-error -- negative-behavior test: invalid overrides option must throw
      render(compiler('# test', { overrides: 'invalid' }))
    }).toThrow(/options\.overrides/)
  })

  it('should throw error, and fail type-checking, if options.overrides is an array', () => {
    expect(() => {
      // @ts-expect-error -- negative-behavior test: invalid overrides option must throw
      render(compiler('# test', { overrides: [] }))
    }).toThrow(/options\.overrides/)
  })
})

describe('overrides', () => {
  it('should substitute the appropriate JSX tag if given a component', () => {
    class FakeParagraph extends React.Component<React.PropsWithChildren<{}>> {
      render() {
        return <p className="foo">{this.props.children}</p>
      }
    }

    render(
      compiler('Hello.\n\n', {
        overrides: { p: { component: FakeParagraph } },
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`"<p class="foo">Hello.</p>"`)
  })

  it('should substitute custom components when found', () => {
    const CustomButton: React.FC<
      React.JSX.IntrinsicElements['button']
    > = props => <button {...props} />

    render(
      compiler('<CustomButton>Click me!</CustomButton>', {
        overrides: { CustomButton },
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`"<button>Click me!</button>"`)
  })

  it('should allow for particular html tags to be voided by configuration', () => {
    render(
      compiler(
        '<iframe src="https://my-malicious-web-page.ngrok-free.app/"></iframe>',
        {
          tagfilter: false,
          overrides: {
            iframe: () => null,
          },
        }
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`""`)
  })

  it('should accept an override shorthand if props do not need to be overidden', () => {
    class FakeParagraph extends React.Component<React.PropsWithChildren<{}>> {
      render() {
        return <p className="foo">{this.props.children}</p>
      }
    }

    render(compiler('Hello.\n\n', { overrides: { p: FakeParagraph } }))

    expect(root.innerHTML).toMatchInlineSnapshot(`"<p class="foo">Hello.</p>"`)
  })

  it('should add props to the appropriate JSX tag if supplied', () => {
    render(
      compiler('Hello.\n\n', {
        overrides: { p: { props: { className: 'abc', title: 'foo' } } },
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<p class="abc" title="foo">Hello.</p>"`
    )
  })

  it('should override the title property when parsing a link', () => {
    class FakeLink extends React.Component<
      React.PropsWithChildren<{ title: string }>
    > {
      render() {
        const { title, children } = this.props
        return <a title={title}>{children}</a>
      }
    }

    render(
      compiler('[link](https://example.org)', {
        overrides: { a: { component: FakeLink, props: { title: 'foo' } } },
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`"<a title="foo">link</a>"`)
  })

  it('should add props to pre & code tags if supplied', () => {
    render(
      compiler(['```', 'foo', '```'].join('\n'), {
        overrides: {
          code: {
            props: {
              'data-foo': 'bar',
            },
          },

          pre: {
            props: {
              className: 'abc',
            },
          },
        },
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<pre class="abc"><code data-foo="bar">foo</code></pre>"`
    )
  })

  it('should substitute pre & code tags if supplied with an override component', () => {
    class OverridenPre extends React.Component<React.PropsWithChildren<{}>> {
      render() {
        const { children, ...props } = this.props

        return (
          <pre {...props} data-bar="baz">
            {children}
          </pre>
        )
      }
    }

    class OverridenCode extends React.Component<React.PropsWithChildren<{}>> {
      render() {
        const { children, ...props } = this.props

        return (
          <code {...props} data-baz="fizz">
            {children}
          </code>
        )
      }
    }

    render(
      compiler(['```', 'foo', '```'].join('\n'), {
        overrides: {
          code: {
            component: OverridenCode,
            props: {
              'data-foo': 'bar',
            },
          },

          pre: {
            component: OverridenPre,
            props: {
              className: 'abc',
            },
          },
        },
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<pre class="abc" data-bar="baz"><code data-foo="bar" data-baz="fizz">foo</code></pre>"`
    )
  })

  it('should be able to override gfm task list items', () => {
    render(
      compiler('- [ ] foo', {
        overrides: { li: { props: { className: 'foo' } } },
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<ul><li class="foo"><input readOnly="" type="checkbox"/> foo</li></ul>"`
    )
  })

  it('should be able to override gfm task list item checkboxes', () => {
    render(
      compiler('- [ ] foo', {
        overrides: { input: { props: { className: 'foo' } } },
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<ul><li><input readOnly="" type="checkbox" class="foo"/> foo</li></ul>"`
    )
  })

  it('should substitute the appropriate JSX tag if given a component and disableParsingRawHTML is true', () => {
    const FakeParagraph = ({ children }: { children?: React.ReactNode }) => (
      <p className="foo">{children}</p>
    )

    render(
      compiler('Hello.\n\n', {
        disableParsingRawHTML: true,
        overrides: { p: { component: FakeParagraph } },
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`"<p class="foo">Hello.</p>"`)
  })

  it('should not substitute the appropriate JSX tag inline if given a component and disableParsingRawHTML is true', () => {
    const FakeSpan = ({ children }: { children?: React.ReactNode }) => (
      <span className="foo">{children}</span>
    )

    render(
      compiler('Hello.\n\n<FakeSpan>I am a fake span</FakeSpan>', {
        disableParsingRawHTML: true,
        overrides: { FakeSpan },
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p>Hello.</p><p>&lt;FakeSpan&gt;I am a fake span&lt;/FakeSpan&gt;</p></div>"`
    )
  })

  it('#248 should apply HTML tag overrides regardless of source casing', () => {
    const CustomInput = () => <div>custom input would go here</div>

    render(
      compiler('<INPUT />', {
        overrides: { input: CustomInput },
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div>custom input would go here</div>"`
    )
  })

  it('#248 exact-case custom component overrides still win over lowercase HTML keys', () => {
    const Input = () => <span>component</span>
    const htmlInput = () => <span>html</span>

    render(
      compiler('<Input />', {
        overrides: { Input, input: htmlInput },
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`"<span>component</span>"`)
  })

  it('#248 should apply block HTML tag overrides regardless of source casing', () => {
    const CustomDiv = ({ children }: { children?: React.ReactNode }) => (
      <section className="custom">{children}</section>
    )

    render(
      compiler('<DIV>hello</DIV>', {
        overrides: { div: CustomDiv },
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<section class="custom">hello</section>"`
    )
  })
  it('#248 should apply mixed-case mid-string HTML tag overrides (#248 completeness)', () => {
    const CustomDiv = ({ children }: { children?: React.ReactNode }) => (
      <section className="custom-mixed">{children}</section>
    )

    render(
      compiler('<dIV>hello</dIV>', {
        overrides: { div: CustomDiv },
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<section class="custom-mixed">hello</section>"`
    )
  })

  it('#530 nested overrides', () => {
    render(
      compiler('<Accordion><AccordionItem>test</AccordionItem></Accordion>', {
        overrides: {
          Accordion: ({ children }) => children,
          AccordionItem: ({ children }) => children,
        },
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`"test"`)
  })

  it('#520 handle deep nesting', () => {
    render(compiler('<div><div><div></div></div></div>'))

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><div><div></div></div></div>"`
    )
  })

  it('should pass complex data prop to custom CodeBlock component', () => {
    const expectedData = [{ a: [{ b: 1 }] }]
    let receivedData: unknown

    const CodeBlock: React.FC<{ data?: string }> = ({ data }) => {
      receivedData = data ? JSON.parse(data) : null
      return <pre>{data}</pre>
    }

    render(
      compiler(`<CodeBlock data='${JSON.stringify(expectedData)}' />`, {
        overrides: { CodeBlock },
      })
    )

    expect(receivedData).toEqual(expectedData)
  })
})

it('should remove YAML front matter', () => {
  render(
    compiler(theredoc`
      ---
      key: value
      other_key: different value
      ---
      Hello.
    `)
  )

  expect(root.innerHTML).toMatchInlineSnapshot(`"<p>Hello.</p>"`)
})

it('correctly parses YAML front matter inside a code block', () => {
  render(
    compiler(theredoc`
      \`\`\`
      ---
      key: value
      other_key: different value
      ---
      Hello.
      \`\`\`
    `)
  )

  expect(root.innerHTML).toMatchInlineSnapshot(`
    "<pre><code class="">---
    key: value
    other_key: different value
    ---
    Hello.</code></pre>"
  `)
})

it('handles <code> brackets in link text', () => {
  render(compiler('[`[text]`](https://example.com)'))

  expect(root.innerHTML).toMatchInlineSnapshot(
    `"<a href="https://example.com"><code>[text]</code></a>"`
  )
})

it('handles naked brackets in link text', () => {
  render(compiler('[[text]](https://example.com)'))

  expect(root.innerHTML).toMatchInlineSnapshot(
    `"<a href="https://example.com">[text]</a>"`
  )
})

it('handles multiple nested brackets in link text', () => {
  render(compiler('[title[bracket1][bracket2][3]](https://example.com)'))

  expect(root.innerHTML).toMatchInlineSnapshot(
    `"<a href="https://example.com">title[bracket1][bracket2][3]</a>"`
  )
})

it('#597 handles script tag with empty content', () => {
  render(compiler('<script src="dummy.js"></script>', { tagfilter: false }))

  expect(root.innerHTML).toMatchInlineSnapshot(
    `"<script src="dummy.js"></script>"`
  )
})

it('#678 handles various combinations of inline markup and html', () => {
  render(
    compiler(`
**bold** *italic*

*italic* **bold**

*italic* <u>underline</u>

<u>underline</u> *italic*

~~strikethrough~~ **bold*

*italic* ~~strikethrough~~

**bold** ~~strikethrough~~
  `)
  )

  expect(root.innerHTML).toMatchInlineSnapshot(
    `"<div><p><strong>bold</strong> <em>italic</em></p><p><em>italic</em> <strong>bold</strong></p><p><em>italic</em> <u>underline</u></p><p><u>underline</u> <em>italic</em></p><p><del>strikethrough</del> *<em>bold</em></p><p><em>italic</em> <del>strikethrough</del></p><p><strong>bold</strong> <del>strikethrough</del></p></div>"`
  )
})

it('handles a holistic example', () => {
  const md = fs.readFileSync(`${import.meta.dirname}/markdown-spec.md`, 'utf8')
  render(compiler(md))

  expect(root.innerHTML).toMatchSnapshot()
})

describe('Markdown component', () => {
  it('accepts markdown content', () => {
    render(<Markdown>_Hello._</Markdown>)

    expect(root.innerHTML).toMatchInlineSnapshot(`"<em>Hello.</em>"`)
  })

  it('handles a no-children scenario', () => {
    render(<Markdown>{''}</Markdown>)

    expect(root.innerHTML).toMatchInlineSnapshot(`""`)
  })

  it('handles a null-children scenario', () => {
    render(<Markdown>{null}</Markdown>)
    expect(root.innerHTML).toMatchInlineSnapshot(`""`)
  })

  it('accepts options', () => {
    class FakeParagraph extends React.Component<React.PropsWithChildren<{}>> {
      render() {
        return <p className="foo">{this.props.children}</p>
      }
    }

    render(
      <Markdown options={{ overrides: { p: { component: FakeParagraph } } }}>
        _Hello._
      </Markdown>
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`"<em>Hello.</em>"`)
  })

  it('merges className overrides, rather than overwriting', () => {
    const code = ['```js', 'foo', '```'].join('\n')

    renderToString(
      <Markdown
        options={{
          overrides: { code: { props: { className: 'foo' } } },
        }}
      >
        {code}
      </Markdown>
    )

    expect(root.innerHTML).toMatchInlineSnapshot(`""`)
  })

  it('passes along any additional props to the rendered wrapper element', () => {
    render(<Markdown className="foo"># Hello</Markdown>)

    expect(root.innerHTML).toMatchInlineSnapshot(`"<h1 id="hello">Hello</h1>"`)
  })

  it('can render simple math', () => {
    expect(
      renderToString(
        <Markdown>{`<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><semantics><mrow><mfrac><mrow>a</mrow><mrow>2</mrow></mfrac></mrow><annotation encoding="application/x-tex">\\frac{a}{2}</annotation></semantics></math>`}</Markdown>
      )
    ).toMatchInlineSnapshot(
      `"<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><semantics><mrow><mfrac><mrow>a</mrow><mrow>2</mrow></mfrac></mrow><annotation encoding="application/x-tex">\\frac{a}{2}</annotation></semantics></math>"`
    )
  })

  it('can render complex math', () => {
    expect(
      renderToString(
        <Markdown>{`<math xmlns="http://www.w3.org/1998/Math/MathML" display="block">
<semantics>
  <mrow><mfrac><mrow><msqrt><mrow>a</mrow></msqrt></mrow><mrow><mn>2</mn></mrow></mfrac></mrow>
  <annotation encoding="application/x-tex">\\frac{\\sqrt{a}}{2}</annotation>
</semantics>
</math>`}</Markdown>
      )
    ).toMatchInlineSnapshot(
      `"<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><semantics><mrow><mfrac><mrow><msqrt><mrow>a</mrow></msqrt></mrow><mrow><mn>2</mn></mrow></mfrac></mrow><annotation encoding="application/x-tex">\\frac{\\sqrt{a}}{2}</annotation></semantics></math>"`
    )
  })

  it('throws error, and fails type-checking, for non-string input to compiler', () => {
    expect(() => {
      // @ts-expect-error -- negative-behavior test: non-string input must throw
      compiler(123)
    }).toThrow(/must be/)
  })
})

describe('tagfilter option', () => {
  describe('HTML block with tagfilter enabled', () => {
    it('should escape script tags when tagfilter is enabled', () => {
      render(compiler('<script>alert("xss")</script>', { tagfilter: true }))
      expect(root.innerHTML).toBe(
        '<span>&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;</span>'
      )
    })

    it('should escape iframe tags when tagfilter is enabled', () => {
      render(compiler('<iframe src="evil.com"></iframe>', { tagfilter: true }))
      expect(root.innerHTML).toBe(
        '<span>&lt;iframe src=&quot;evil.com&quot;&gt;&lt;/iframe&gt;</span>'
      )
    })

    it('should escape all filtered tags when tagfilter is enabled', () => {
      const filteredTags = [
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
      ]

      filteredTags.forEach(tag => {
        render(compiler(`<${tag}>content</${tag}>`, { tagfilter: true }))
        expect(root.innerHTML).toBe(
          `<span>&lt;${tag}&gt;content&lt;/${tag}&gt;</span>`
        )
      })
    })

    it('should escape the filtered void tags with their text after them when tagfilter is enabled', () => {
      for (const tag of ['base', 'link', 'meta']) {
        render(compiler(`<${tag}>content</${tag}>`, { tagfilter: true }))
        expect(root.innerHTML).toBe(
          `<span><span>&lt;${tag}&gt;</span>content<span>&lt;/${tag}&gt;</span></span>`
        )
      }
    })

    it('should not escape non-filtered tags when tagfilter is enabled', () => {
      render(compiler('<div>safe content</div>', { tagfilter: true }))
      expect(root.innerHTML).toBe('<div>safe content</div>')
    })

    it('should handle case-insensitive tag matching', () => {
      render(compiler('<SCRIPT>alert("xss")</SCRIPT>', { tagfilter: true }))
      expect(root.innerHTML).toBe(
        '<span>&lt;SCRIPT&gt;alert(&quot;xss&quot;)&lt;/SCRIPT&gt;</span>'
      )
    })

    it('should escape filtered tags with attributes', () => {
      render(
        compiler('<script src="evil.js" type="text/javascript"></script>', {
          tagfilter: true,
        })
      )
      expect(root.innerHTML).toBe(
        '<span>&lt;script src=&quot;evil.js&quot; type=&quot;text/javascript&quot;&gt;&lt;/script&gt;</span>'
      )
    })

    it('keeps allowed nested tags live inside a filtered parent', () => {
      render(compiler('<iframe>hi <em>x</em></iframe>', { tagfilter: true }))
      expect(root.innerHTML).toBe(
        '<span>&lt;iframe&gt;hi <em>x</em>&lt;/iframe&gt;</span>'
      )
    })
  })

  describe('HTML block with tagfilter disabled', () => {
    it('should not escape script tags when tagfilter is false, keeping the text content of a single-line Type 1 block as inline and block shapes share the verbatim node contract', () => {
      render(compiler('<script>alert("xss")</script>', { tagfilter: false }))
      expect(root.innerHTML).toBe('<script>alert("xss")</script>')
    })

    it('should not escape iframe tags when tagfilter is false', () => {
      render(compiler('<iframe src="evil.com"></iframe>', { tagfilter: false }))
      expect(root.innerHTML).toBe('<iframe src="evil.com"></iframe>')
    })
  })

  describe('HTML block with default tagfilter', () => {
    it('should escape script tags by default (tagfilter default is true)', () => {
      render(compiler('<script>alert("xss")</script>'))
      expect(root.innerHTML).toBe(
        '<span>&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;</span>'
      )
    })

    it('should escape iframe tags by default (tagfilter default is true)', () => {
      render(compiler('<iframe src="evil.com"></iframe>'))
      expect(root.innerHTML).toBe(
        '<span>&lt;iframe src=&quot;evil.com&quot;&gt;&lt;/iframe&gt;</span>'
      )
    })
  })

  describe('HTML self-closing with tagfilter', () => {
    it('should escape self-closing script tags when tagfilter is enabled', () => {
      render(compiler('<script src="evil.js" />', { tagfilter: true }))
      expect(root.innerHTML).toBe(
        '<span>&lt;script src=&quot;evil.js&quot; /&gt;</span>'
      )
    })

    it('should escape self-closing iframe tags when tagfilter is enabled', () => {
      render(compiler('<iframe src="evil.com" />', { tagfilter: true }))
      expect(root.innerHTML).toBe(
        '<span>&lt;iframe src=&quot;evil.com&quot; /&gt;</span>'
      )
    })

    it('should not escape self-closing non-filtered tags when tagfilter is enabled', () => {
      render(compiler('<img src="safe.png" />', { tagfilter: true }))
      expect(root.innerHTML).toBe(
        '<link rel="preload" as="image" href="safe.png"/><img src="safe.png"/>'
      )
    })
  })

  describe('HTML block text content with tagfilter', () => {
    it('should escape dangerous tags within HTML block text content', () => {
      render(
        compiler(
          '<div>Content with <script>alert("xss")</script> inside</div>',
          { tagfilter: true }
        )
      )
      expect(root.innerHTML).toContain(
        '<span>&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;</span>'
      )
      expect(root.innerHTML).not.toContain('<script>')
    })

    it('should escape multiple dangerous tags within HTML block text content', () => {
      render(
        compiler(
          '<div>Content with <script>alert("xss")</script> and <iframe src="evil.com"></iframe> inside</div>',
          { tagfilter: true }
        )
      )
      expect(root.innerHTML).toContain(
        '<span>&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;</span>'
      )
      expect(root.innerHTML).toContain(
        '<span>&lt;iframe src=&quot;evil.com&quot;&gt;&lt;/iframe&gt;</span>'
      )
      expect(root.innerHTML).not.toContain('<script>')
      expect(root.innerHTML).not.toContain('<iframe>')
    })
  })
})

it('should handle list item continuation properly without indentation', () => {
  render(
    compiler(theredoc`
    1. **A**
    explanation about a
    2. **B**
    explanation about b
    ### h3 title
  `)
  )
  expect(root.innerHTML).toMatchInlineSnapshot(`
    "<div><ol start="1"><li><strong>A</strong>
    explanation about a</li><li><strong>B</strong>
    explanation about b</li></ol><h3 id="h3-title">h3 title</h3></div>"
  `)
})

describe('frontmatter', () => {
  it('should not render frontmatter by default', () => {
    render(compiler('---\ntitle: Test\n---\n\n# Content'))

    expect(root.innerHTML).toBe('<h1 id="content">Content</h1>')
  })

  it('should render frontmatter when preserveFrontmatter is true', () => {
    render(
      compiler('---\ntitle: Test\n---\n\n# Content', {
        preserveFrontmatter: true,
      })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `
        "<div><pre>---
        title: Test
        ---</pre><h1 id="content">Content</h1></div>"
      `
    )
  })

  it('should render frontmatter correctly with multiline content', () => {
    const frontmatter = `---
title: My Document
author: John Doe
date: 2023-11-22
tags:
  - test
  - example
---`

    render(
      compiler(`${frontmatter}\n\n# Content`, { preserveFrontmatter: true })
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `
        "<div><pre>---
        title: My Document
        author: John Doe
        date: 2023-11-22
        tags:
          - test
          - example
        ---</pre><h1 id="content">Content</h1></div>"
      `
    )
  })

  it('should not treat thematic break with colons in content as frontmatter (issue #861)', () => {
    render(
      compiler(
        '---\n\n**Subject: Hello World**\n\nSome content here.\n\n---\n\n> Final section'
      )
    )

    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><hr/><p><strong>Subject: Hello World</strong></p><p>Some content here.</p><hr/><blockquote><p>Final section</p></blockquote></div>"`
    )
  })
})

describe('options immutability', () => {
  it('should not mutate options object when calling astToJSX multiple times, so a reused options object has no side effects', () => {
    const markdown = '# Hello world'
    const ast = parser(markdown)
    const options: Parameters<typeof astToJSX>[1] = {
      slugify: (input: string) => input.toLowerCase(),
    }
    const originalOverrides = options.overrides

    astToJSX(ast, options)

    expect(options.overrides).toBe(originalOverrides)

    astToJSX(ast, options)

    expect(options.overrides).toBe(originalOverrides)
  })

  it('should not mutate options object when calling compiler multiple times', () => {
    const markdown = '# Hello world'
    const options: Parameters<typeof compiler>[1] = {
      slugify: (input: string) => input.toLowerCase(),
    }
    const originalOverrides = options.overrides

    compiler(markdown, options)

    expect(options.overrides).toBe(originalOverrides)

    compiler(markdown, options)

    expect(options.overrides).toBe(originalOverrides)
  })
})

describe('MarkdownProvider and MarkdownContext', () => {
  it('should provide context options to nested Markdown components', () => {
    const { MarkdownProvider } = require('./react.tsx')
    const contextOptions = {
      overrides: {
        h1: { props: { className: 'from-context' } },
      },
    }

    render(
      React.createElement(
        MarkdownProvider,
        { options: contextOptions },
        React.createElement(Markdown, null, '# Hello')
      )
    )

    expect(root.innerHTML).toContain('class="from-context"')
  })

  it('should merge component options with context options', () => {
    const { MarkdownProvider } = require('./react.tsx')
    const contextOptions = {
      overrides: {
        h1: { props: { className: 'from-context' } },
      },
    }
    const componentOptions = {
      overrides: {
        p: { props: { className: 'from-component' } },
      },
    }

    render(
      React.createElement(
        MarkdownProvider,
        { options: contextOptions },
        React.createElement(
          Markdown,
          { options: componentOptions },
          '# Hello\n\nWorld'
        )
      )
    )

    expect(root.innerHTML).toContain('class="from-context"')
    expect(root.innerHTML).toContain('class="from-component"')
  })

  it('should work without provider (backwards compatible)', () => {
    render(React.createElement(Markdown, null, '# Hello'))
    expect(root.innerHTML).toContain('<h1')
  })

  it('should allow component options to override context options', () => {
    const { MarkdownProvider } = require('./react.tsx')
    const contextOptions = {
      wrapper: 'section',
    }
    const componentOptions = {
      wrapper: 'article' as const,
    }

    render(
      React.createElement(
        MarkdownProvider,
        { options: contextOptions },
        React.createElement(
          Markdown,
          { options: componentOptions },
          '# One\n\n# Two'
        )
      )
    )

    expect(root.innerHTML).toContain('<article')
    expect(root.innerHTML).not.toContain('<section')
  })
})

describe('Markdown component memoization', () => {
  it('should produce same output for same content (memoization working)', () => {
    const result1 = renderToString(
      React.createElement(Markdown, null, '# Static Content')
    )
    const result2 = renderToString(
      React.createElement(Markdown, null, '# Static Content')
    )

    expect(result1).toBe(result2)
    expect(result1).toContain('<h1')
  })

  it('should produce different output for different content', () => {
    const result1 = renderToString(
      React.createElement(Markdown, null, '# Content 1')
    )
    const result2 = renderToString(
      React.createElement(Markdown, null, '# Content 2')
    )

    expect(result1).not.toBe(result2)
    expect(result1).toContain('Content 1')
    expect(result2).toContain('Content 2')
  })

  it('should produce different output for different options', () => {
    const result1 = renderToString(
      React.createElement(
        Markdown,
        { options: { wrapper: 'section' } },
        '# One\n\n# Two'
      )
    )
    const result2 = renderToString(
      React.createElement(
        Markdown,
        { options: { wrapper: 'article' } },
        '# One\n\n# Two'
      )
    )

    expect(result1).toContain('<section')
    expect(result2).toContain('<article')
  })
})

describe('optimizeForStreaming option', () => {
  it('should strip incomplete HTML tags but keep content', () => {
    render(
      compiler('Hello world <div>incomplete', { optimizeForStreaming: true })
    )
    expect(root.innerHTML).toContain('Hello world')
    expect(root.innerHTML).not.toContain('<div>')
  })

  it('should render incomplete fenced code blocks normally (content visible as it streams)', () => {
    render(compiler('```js\nconst x = 1;', { optimizeForStreaming: true }))
    expect(root.innerHTML).toContain('const x = 1')
  })

  it('should strip incomplete HTML comments but keep content', () => {
    render(
      compiler('Hello <!-- incomplete comment', { optimizeForStreaming: true })
    )
    expect(root.innerHTML).toContain('Hello')
    expect(root.innerHTML).not.toContain('<!--')
  })

  it('should strip incomplete inline code backticks but keep content', () => {
    render(
      compiler('Hello world `incomplete code', { optimizeForStreaming: true })
    )
    expect(root.innerHTML).toContain('Hello world')
  })

  it('should strip incomplete bold markers but keep text content', () => {
    render(compiler('Hello world **bold text', { optimizeForStreaming: true }))
    expect(root.innerHTML).toContain('Hello world')
    expect(root.innerHTML).toContain('bold text')
    expect(root.innerHTML).not.toContain('**')
  })

  it('should strip incomplete italic markers but keep text content', () => {
    render(compiler('Hello world *italic text', { optimizeForStreaming: true }))
    expect(root.innerHTML).toContain('Hello world')
    expect(root.innerHTML).toContain('italic text')
  })

  it('should strip incomplete strikethrough markers but keep text content', () => {
    render(
      compiler('Hello world ~~strikethrough text', {
        optimizeForStreaming: true,
      })
    )
    expect(root.innerHTML).toContain('Hello world')
    expect(root.innerHTML).toContain('strikethrough text')
    expect(root.innerHTML).not.toContain('~~')
  })

  it('should strip incomplete link brackets but keep text content', () => {
    render(
      compiler('Hello [link text](http://example.com', {
        optimizeForStreaming: true,
      })
    )
    expect(root.innerHTML).toContain('Hello')
    expect(root.innerHTML).toContain('link text')
    expect(root.innerHTML).not.toContain('[')
  })

  it('should render complete content normally when enabled', () => {
    render(compiler('<div>complete</div>', { optimizeForStreaming: true }))
    expect(root.innerHTML).toContain('complete')
  })

  it('should render complete fenced code blocks when enabled', () => {
    render(compiler('```js\ncode\n```', { optimizeForStreaming: true }))
    expect(root.innerHTML).toContain('code')
  })

  it('should render complete inline syntax when enabled', () => {
    render(
      compiler('some `code` and **bold** and *italic*', {
        optimizeForStreaming: true,
      })
    )
    expect(root.innerHTML).toContain('code')
    expect(root.innerHTML).toContain('bold')
    expect(root.innerHTML).toContain('italic')
  })

  it('should render content without special syntax normally when enabled', () => {
    render(compiler('Hello world', { optimizeForStreaming: true }))
    expect(root.innerHTML).toBe('Hello world')
  })

  it('should render incomplete content when option is disabled (default)', () => {
    render(compiler('<div>incomplete'))
    expect(root.innerHTML).toContain('incomplete')
  })

  it('should work with Markdown component, stripping an unclosed tag but keeping its content', () => {
    const result = renderToString(
      React.createElement(
        Markdown,
        { options: { optimizeForStreaming: true } },
        '<CustomComponent>streaming'
      )
    )
    expect(result).toContain('streaming')
    expect(result).not.toContain('CustomComponent')
  })

  it('should render Markdown component when content is complete', () => {
    const result = renderToString(
      React.createElement(
        Markdown,
        { options: { optimizeForStreaming: true } },
        '<strong>complete</strong>'
      )
    )
    expect(result).toContain('complete')
  })
})

describe('optimizeForStreaming preserves literal less-than', () => {
  it('keeps comparison prose and multi-paragraph literal less-than', () => {
    render(compiler('5 < 3 is false', { optimizeForStreaming: true }))
    expect(root.innerHTML).toBe('5 &lt; 3 is false')
    render(compiler('x < y\n\nsecond para', { optimizeForStreaming: true }))
    expect(root.innerHTML).toBe('<div><p>x &lt; y</p><p>second para</p></div>')
  })

  it('defers incomplete tag prefixes without truncating prior text', () => {
    render(compiler('Hello <Citation', { optimizeForStreaming: true }))
    expect(root.innerHTML).toBe('Hello ')
    render(compiler('<div>incomplete', { optimizeForStreaming: true }))
    expect(root.innerHTML).toBe('<p>incomplete</p>')
  })

  it('reads a closing tag after an unfinished opener the way a full parse does', () => {
    render(compiler('x <Comp </b>y', { optimizeForStreaming: true }))
    expect(root.innerHTML).toBe('<span>x &lt;Comp <b></b>y</span>')
  })

  it('keeps a completed tag plus a later literal less-than', () => {
    render(
      compiler('Hello <div>a</div> and 1 < 2', { optimizeForStreaming: true })
    )
    expect(root.innerHTML).toBe('<span>Hello <div>a</div> and 1 &lt; 2</span>')
  })
})

describe('optimizeForStreaming keeps literal delimiters', () => {
  it('removes only the genuinely unclosed emphasis opener on the last line, keeping literal `_` and `*` in finished text (issue #905)', () => {
    render(
      compiler(
        'pass *args and **kwargs\n\ncustomer_id and `customer_id`\n\nSELECT * FROM t WHERE 2*3=6\n\nhttps://example.com/a_b and <https://example.com/c_d>\n\n**held',
        { optimizeForStreaming: true }
      )
    )
    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p>pass *args and **kwargs</p><p>customer_id and <code>customer_id</code></p><p>SELECT * FROM t WHERE 2*3=6</p><p><a href="https://example.com/a_b">https://example.com/a_b</a> and <a href="https://example.com/c_d">https://example.com/c_d</a></p><p>held</p></div>"`
    )
  })

  it('hides a never-closed opener while the option is on, since the parser cannot tell a streaming edge from finished text, and shows it as written in the final render with the option off (issue #909)', () => {
    const md = 'Use _trace and *args'
    render(compiler(md, { optimizeForStreaming: true }))
    expect(root.innerHTML).toMatchInlineSnapshot(`"Use trace and args"`)
    render(compiler(md, { optimizeForStreaming: false }))
    expect(root.innerHTML).toMatchInlineSnapshot(`"Use _trace and *args"`)
  })

  it('keeps complete HTML, and incomplete-looking links and code in a block that is no longer the last one, rendering exactly as without the option', () => {
    const md = 'a <span>z</span> <br> b\n\nsee [a](b and `code\n\nlast'
    render(compiler(md))
    const plain = root.innerHTML
    render(compiler(md, { optimizeForStreaming: true }))
    expect(root.innerHTML).toBe(plain)
    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><p>a <span>z</span> <br/> b</p><p>see [a](b and \`code</p><p>last</p></div>"`
    )
  })
})

describe('optimizeForStreaming with custom JSX overrides', () => {
  it('strips a trailing incomplete custom tag in inline content', () => {
    const Citation: React.FC = () => <cite />
    render(
      compiler('Hello <Citation', {
        optimizeForStreaming: true,
        overrides: { Citation },
      })
    )
    expect(root.innerHTML).toContain('Hello')
    expect(root.innerHTML).not.toContain('Citation')
  })

  it('preserves successive self-closing override components', () => {
    const CustomButton: React.FC<
      React.JSX.IntrinsicElements['button']
    > = props => <button {...props} />
    render(
      compiler('<CustomButton /><CustomButton />', {
        optimizeForStreaming: true,
        overrides: { CustomButton },
      })
    )
    expect(root.innerHTML).toBe(
      '<span><button></button><button></button></span>'
    )
  })
  it('preserves self-closing override components with attributes', () => {
    const CustomButton: React.FC<
      React.JSX.IntrinsicElements['button']
    > = props => <button {...props} />
    render(
      compiler('<CustomButton label="hi" />', {
        optimizeForStreaming: true,
        overrides: { CustomButton },
      })
    )
    expect(root.innerHTML).toBe('<button label="hi"></button>')
  })
  it('strips a trailing bare < after complete override components', () => {
    const CustomButton: React.FC<
      React.JSX.IntrinsicElements['button']
    > = props => <button {...props} />
    render(
      compiler('<CustomButton /><CustomButton /><', {
        optimizeForStreaming: true,
        overrides: { CustomButton },
      })
    )
    expect(root.innerHTML).toBe(
      '<span><button></button><button></button></span>'
    )
  })
  it('strips a trailing incomplete tag name after complete override components', () => {
    const CustomButton: React.FC<
      React.JSX.IntrinsicElements['button']
    > = props => <button {...props} />
    render(
      compiler('<CustomButton /><CustomButton /><CustomButton', {
        optimizeForStreaming: true,
        overrides: { CustomButton },
      })
    )
    expect(root.innerHTML).toBe(
      '<span><button></button><button></button></span>'
    )
  })
  it('renders three complete self-closing override components', () => {
    const CustomButton: React.FC<
      React.JSX.IntrinsicElements['button']
    > = props => <button {...props} />
    render(
      compiler('<CustomButton /><CustomButton /><CustomButton />', {
        optimizeForStreaming: true,
        overrides: { CustomButton },
      })
    )
    expect(root.innerHTML).toBe(
      '<span><button></button><button></button><button></button></span>'
    )
  })
})

describe('strips dangerous raw HTML attributes', () => {
  it('removes on* handlers and dangerous URLs while keeping safe attributes', () => {
    render(compiler('<div onclick="alert(1)">hi</div>'))
    expect(root.innerHTML).toBe('<div>hi</div>')

    render(compiler('<a href="javascript:alert(1)" title="ok">x</a>'))
    expect(root.innerHTML).toBe('<a title="ok">x</a>')

    render(compiler('<div><p onmouseover=alert(1) title="t">hi</p></div>'))
    expect(root.innerHTML).toBe('<div><p title="t">hi</p></div>')
  })

  it('preserves brace-expression props on component overrides', () => {
    function MyComponent({
      data,
      onClick,
    }: {
      data?: number[]
      onClick?: unknown
    }) {
      return (
        <span>{`${typeof onClick}:${Array.isArray(data) ? data.join(',') : 'none'}`}</span>
      )
    }
    render(
      compiler('<MyComponent onClick={handler} data={[1,2,3]} />', {
        overrides: { MyComponent },
      })
    )
    expect(root.innerHTML).toBe('<span>undefined:1,2,3</span>')
  })
})

describe('unique heading IDs (#857)', () => {
  it('suffixes duplicate heading ids in rendered output', () => {
    render(
      compiler(`# Foo

# Bar

## Foo`)
    )
    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<div><h1 id="foo">Foo</h1><h1 id="bar">Bar</h1><h2 id="foo-1">Foo</h2></div>"`
    )
  })

  it('slugs headings from inline text content, not raw source', () => {
    render(compiler('## [text](https://e.com)'))
    expect(root.innerHTML).toBe(
      '<h2 id="text"><a href="https://e.com">text</a></h2>'
    )
  })

  it('folds accented Latin letters and ß into the heading id', () => {
    render(compiler('# Öl Straße\n\n# Łódź'))
    expect(root.innerHTML).toBe(
      '<div><h1 id="ol-strasse">Öl Straße</h1><h1 id="lodz">Łódź</h1></div>'
    )
  })

  it.each([
    ['# !!!', '<h1>!!!</h1>'],
    ['# `]`', '<h1><code>]</code></h1>'],
  ])('omits the id attribute of %j, a heading with an empty slug', (input, expected) => {
    render(compiler(input))
    expect(root.innerHTML).toBe(expected)
  })

  it('omits the id attribute of a heading whose slug is only whitespace', () => {
    render(compiler('# Hi', { slugify: () => ' ' }))
    expect(root.innerHTML).toBe('<h1>Hi</h1>')
  })
})

describe('destination entity decode before sanitize', () => {
  it('drops entity-obfuscated javascript: href and src', () => {
    render(compiler('[x](&#106;avascript:alert(1))'))
    expect(root.innerHTML).toBe('<a>x</a>')
    render(compiler('![x](&#106;avascript:alert(1))'))
    expect(root.innerHTML).toBe('<img alt="x"/>')
  })

  it('percent-encodes a control character in an image src as in a link href, with the preload link React 19 hoists ahead of an img that has a src', () => {
    render(compiler('![x](java\u0001script:alert(1))'))
    expect(root.innerHTML).toBe(
      '<link rel="preload" as="image" href="java%01script:alert(1)"/><img alt="x" src="java%01script:alert(1)"/>'
    )
    render(compiler('![x](java&#1;script:alert(1))'))
    expect(root.innerHTML).toBe(
      '<link rel="preload" as="image" href="java%01script:alert(1)"/><img alt="x" src="java%01script:alert(1)"/>'
    )
    render(compiler('[x](java\u0001script:alert(1))'))
    expect(root.innerHTML).toBe('<a href="java%01script:alert(1)">x</a>')
  })

  it.each([
    ['tab in an angle-bracket destination', '![x](<java\tscript:alert(1)>)'],
    ['tab entity', '![x](java&#9;script:alert(1))'],
    ['newline entity', '![x](java&#10;script:alert(1))'],
    ['percent tab, mixed case', '![x](JaVa%09ScRiPt:alert(1))'],
    ['percent control character', '![x](java%01script:alert(1))'],
    ['percent letter', '![x](java%73cript:alert(1))'],
  ])('drops an image src whose stripped form is a dangerous scheme: %s', (_, input) => {
    render(compiler(input))
    expect(root.innerHTML).toBe('<img alt="x"/>')
  })

  it('keeps and encodes a safe image src', () => {
    render(compiler('![x](https://a.b/c.png)'))
    expect(root.innerHTML).toBe(
      '<link rel="preload" as="image" href="https://a.b/c.png"/><img alt="x" src="https://a.b/c.png"/>'
    )
    render(compiler('![x](<a b.png>)'))
    expect(root.innerHTML).toBe(
      '<link rel="preload" as="image" href="a%20b.png"/><img alt="x" src="a%20b.png"/>'
    )
  })

  it.each([
    ['0;url=javascript:alert(1)'],
    ['0;URL=javascript:alert(1)'],
    ["0; url = 'javascript:alert(1)'"],
    ['0;url=&#106;avascript:alert(1)'],
    ['0;url=java%73cript:alert(1)'],
    ['0;url=data:text/html,x'],
    ['0;javascript:alert(1)'],
  ])('strips a meta refresh content whose URL is dangerous, written as httpEquiv because React warns on the hyphenated spelling: %s', content => {
    render(
      compiler(`<meta httpEquiv="refresh" content="${content}">`, {
        tagfilter: false,
      })
    )
    expect(root.innerHTML).toBe('<meta http-equiv="refresh"/>')
  })

  it('keeps a meta refresh content whose URL is safe', () => {
    render(
      compiler('<meta httpEquiv="refresh" content="0;url=https://x.y">', {
        tagfilter: false,
      })
    )
    expect(root.innerHTML).toBe(
      '<meta http-equiv="refresh" content="0;url=https://x.y"/>'
    )
  })

  it('re-sanitizes direct astToJSX link targets before href encoding', () => {
    render(
      astToJSX([
        {
          type: RuleType.link,
          target: 'javascript:alert(1)',
          children: [{ type: RuleType.text, text: 'x' }],
        },
      ])
    )
    expect(root.innerHTML).toBe('<a>x</a>')
  })

  it('applies a non-idempotent sanitizer rewrite at emit', () => {
    render(
      compiler('[x](https://e.com)', {
        sanitizer: () => 'https://rewritten.example',
      })
    )
    expect(root.innerHTML).toBe('<a href="https://rewritten.example">x</a>')
  })
})

describe('inline Type 1 content with tagfilter off', () => {
  it('preserves single-line script content including forceInline', () => {
    render(compiler('<script>x</script>', { tagfilter: false }))
    expect(root.innerHTML).toBe('<script>x</script>')
    render(
      compiler('<script>x</script>', { tagfilter: false, forceInline: true })
    )
    expect(root.innerHTML).toBe('<script>x</script>')
  })

  it('gives a textarea its decoded body, markup included, as its default value, which React accepts where it rejects inner HTML', () => {
    render(
      compiler('<textarea><b>x</b> &amp;</textarea>', { tagfilter: false })
    )
    expect(root.innerHTML).toBe(
      '<textarea>&lt;b&gt;x&lt;/b&gt; &amp;</textarea>'
    )
  })

  it('shows the body of a textarea written in capitals', () => {
    render(compiler('<TEXTAREA>a &lt; b</TEXTAREA>', { tagfilter: false }))
    expect(root.innerHTML).toBe('<textarea>a &lt; b</textarea>')
  })
})

describe('component-like HTML blank-line nesting (#870)', () => {
  it('keeps blank-line content inside a PascalCase component override', () => {
    function MyComponent({ children }: { children?: React.ReactNode }) {
      return <section data-component="MyComponent">{children}</section>
    }
    render(
      compiler(
        `<MyComponent>
## My header

Some paragraph
</MyComponent>`,
        { overrides: { MyComponent } }
      )
    )
    expect(root.innerHTML).toMatchInlineSnapshot(
      `"<section data-component="MyComponent"><h2 id="my-header">My header</h2><p>Some paragraph</p></section>"`
    )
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
    render(compiler(input, { forceBlock: true }))
    expect(root.innerHTML.replaceAll('<!-- -->', '')).toBe(expected)

    render(compiler(input, { forceBlock: true, optimizeForStreaming: true }))
    expect(root.innerHTML.replaceAll('<!-- -->', '')).toBe(expected)
  })
})

describe('enforceAtxHeadings (#903)', () => {
  it.each([
    [undefined, '#heading', '<p>#heading</p>'],
    [true, '#heading', '<p>#heading</p>'],
    [false, '#heading', '<h1 id="heading">heading</h1>'],
    [undefined, '# heading', '<h1 id="heading">heading</h1>'],
    [true, '# heading', '<h1 id="heading">heading</h1>'],
    [false, '# heading', '<h1 id="heading">heading</h1>'],
    [undefined, 'foo\n#bar', '<p>foo\n#bar</p>'],
    [true, 'foo\n#bar', '<p>foo\n#bar</p>'],
    [false, 'foo\n#bar', '<div><p>foo</p><h1 id="bar">bar</h1></div>'],
    [false, '#######x', '<p>#######x</p>'],
    [undefined, 'a<span>#</span>b', '<span>a<span>#</span>b</span>'],
    [false, 'a<span>#</span>b', '<span>a<span>#</span>b</span>'],
    [undefined, '<div>\n#x\n</div>', '<div>#x</div>'],
    [false, '<div>\n#x\n</div>', '<div><h1 id="x">x</h1></div>'],
  ])('with enforceAtxHeadings %j renders %j as %j', (enforceAtxHeadings, input, expected) => {
    render(compiler(input, { enforceAtxHeadings }))
    expect(root.innerHTML).toBe(expected)
  })
})

const handlerProps = (el: React.ReactNode) =>
  treeProps(el)
    .filter(([name]) => name.toLowerCase().startsWith('on'))
    .map(([name, value]) => `${name}=${typeof value}`)

const propNames = (el: React.ReactNode) => treeProps(el).map(([name]) => name)

describe('attribute names a renderer acts on rather than writes', () => {
  it('writes a name that ends in a colon as written', () => {
    expect(renderToStaticMarkup(compiler('<span a:="1">b</span>'))).toBe(
      '<span a:="1">b</span>'
    )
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
  ])('renders %j with no prop, as %j', (input, expected) => {
    const result = compiler(input)
    render(result)
    expect(root.innerHTML).toBe(expected)
    expect(propNames(result)).toEqual([])
  })

  it('renders no text for a brace value holding markup on a self-closing tag while streaming', () => {
    spyOn(console, 'error').mockImplementation(() => {})
    render(
      compiler(
        '<A dangerouslySetInnerHTML={{__html: "<img src=x onerror=alert(1)>"}} />',
        { optimizeForStreaming: true }
      )
    )
    expect(root.innerHTML).toBe('<A></A>')
  })

  it.each([
    [
      '<svg><a><set attributeName="href" to="javascript:alert(1)"/><rect/></a></svg>',
      '<svg><a><set to="javascript:alert(1)"></set><rect></rect></a></svg>',
      ['to'],
    ],
    [
      '<svg><a><animate attributeName="&#104;ref" values="javascript:alert(1)"/></a></svg>',
      '<svg><a><animate values="javascript:alert(1)"></animate></a></svg>',
      ['values'],
    ],
    [
      'x <svg><a><set attributename="xlink:href" to="javascript:alert(1)"/></a></svg>',
      '<span>x <svg><a><set to="javascript:alert(1)"></set></a></svg></span>',
      ['to'],
    ],
    [
      '<svg><a><set attributeName={href} to="javascript:alert(1)"/></a></svg>',
      '<svg><a><set to="javascript:alert(1)"></set></a></svg>',
      ['to'],
    ],
    [
      '<svg><g><animate attributeName="opacity" values="0;1"/></g></svg>',
      '<svg><g><animate attributeName="opacity" values="0;1"></animate></g></svg>',
      ['attributeName', 'values'],
    ],
    [
      '<!-- c --> <script>alert(1)</script>',
      '<span> <span>&lt;script&gt;alert(1)&lt;/script&gt;</span></span>',
      [],
    ],
    [
      '- a <!-- c --> <script>alert(1)</script>',
      '<ul><li>a <!-- --> <span>&lt;script&gt;alert(1)&lt;/script&gt;</span></li></ul>',
      ['start'],
    ],
    ['<!-- <script> -->', '', []],
    ['<p><? a\n\n<!-- x><script>alert(1)</script>', '<p></p>', []],
    [
      '<p><? a\n\n<div title="x><script>alert(1)</script>">body</div>',
      '<div><p></p><div title="x&gt;&lt;script&gt;alert(1)&lt;/script&gt;">body</div></div>',
      ['title'],
    ],
    [
      '<p><!-- a\n\nb <br title="--><script>alert(1)</script>"> c',
      '<div><p></p><p>b <br title="--&gt;&lt;script&gt;alert(1)&lt;/script&gt;"/> c</p></div>',
      ['title'],
    ],
    [
      '<div x={a><script>alert(1)</script>}>y</div>',
      '<div x="{a&gt;&lt;script&gt;alert(1)&lt;/script&gt;}">y</div>',
      ['x'],
    ],
  ])('renders %j as %j, with props %j', (input, expected, props) => {
    const result = compiler(input)
    render(result)
    expect(root.innerHTML).toBe(expected)
    expect(propNames(result)).toEqual(props)
  })

  it.each([
    [
      '<Btn action={javascript:alert(1)}>x</Btn>',
      '<button>x</button>',
      ['className'],
    ],
    [
      '<Btn srcDoc={"<script>alert(1)</script>"}>x</Btn>',
      '<button>x</button>',
      ['className'],
    ],
    ['<Btn attributeName={href}>x</Btn>', '<button>x</button>', ['className']],
    [
      '<Btn attributeName={opacity}>x</Btn>',
      '<button attributeName="opacity">x</button>',
      ['attributeName', 'className'],
    ],
    [
      '<Btn href={link}>x</Btn>',
      '<button href="{link}">x</button>',
      ['href', 'className'],
    ],
  ])('renders %j as %j, with props %j, registering the tag because React logs an error for a capitalized DOM tag', (input, expected, props) => {
    const result = compiler(input, {
      overrides: { Btn: { component: 'button' } },
    })
    render(result)
    expect(root.innerHTML).toBe(expected)
    expect(propNames(result)).toEqual(props)
  })

  it.each([
    [
      '<img children="z" src="/x">',
      '<link rel="preload" as="image" href="/x"/><img src="/x"/>',
    ],
    ['<pre><b>x</b></pre>', '<pre><b>x</b></pre>'],
    ['<div><pre>a</pre></div>', '<div><pre>a</pre></div></div>'],
    [
      '![" onclick=alert(1)>](/x)',
      '<link rel="preload" as="image" href="/x"/><img alt="&quot; onclick=alert(1)&gt;" src="/x"/>',
    ],
  ])('renders %j as %j', (input, expected) => {
    render(compiler(input))
    expect(root.innerHTML).toBe(expected)
  })

  it.each([
    ['<Foo children={{"a":1}} />', '<Foo></Foo>'],
    ['<Foo children={[{"a":1}]} />', '<Foo></Foo>'],
    ['<Br children={{"a":1}} />', '<Br></Br>'],
    ['<Img children={{"a":1}}></Img>', '<span><Img></Img><Img></Img></span>'],
  ])('renders unregistered %j without its object child, as %j', (input, expected) => {
    spyOn(console, 'error').mockImplementation(() => {})

    render(compiler(input))

    expect(root.innerHTML).toBe(expected)
  })

  it.each([
    ['<Foo children="z" />', '<i>z</i>'],
    ['<Foo children={{"a":1}} />', '<i></i>'],
    ['<Foo children={[{"a":1}]} />', '<i></i>'],
  ])('renders %j through a registered component as %j', (input, expected) => {
    const Foo = (props: { children?: React.ReactNode }) => (
      <i>{props.children}</i>
    )

    render(compiler(input, { overrides: { Foo } }))

    expect(root.innerHTML).toBe(expected)
  })
})

describe('a children attribute on a tag with an override', () => {
  const Card = (props: { children?: React.ReactNode }) => (
    <i>{props.children}</i>
  )

  it.each<[string, string, MarkdownToJSX.Overrides]>([
    ['<card children="z" />', 'keyed in lowercase', { card: Card }],
    ['<card children="z" />', 'inherited', Object.create({ card: Card })],
    ['<CARD children="z" />', 'keyed in lowercase', { card: Card }],
  ])('reaches the override for %j when it is %s, as the renderer finds it', (input, _keying, overrides) => {
    render(compiler(input, { overrides }))

    expect(root.innerHTML).toBe('<i>z</i>')
  })

  it('does not take a built-in object property for an override', () => {
    render(compiler('<constructor children="z" />', { overrides: {} }))

    expect(root.innerHTML).toBe('<constructor></constructor>')
  })

  it.each<[string, MarkdownToJSX.Overrides, string]>([
    [
      '<img children="z">',
      { img: { props: { title: 't' } } },
      '<img title="t"/>',
    ],
    ['<br children="z">', { br: { props: { title: 't' } } }, '<br title="t"/>'],
    ['<card children="z" />', { card: { component: 'img' } }, '<img/>'],
    ['<Foo children="z" />', { Foo: { component: 'img' } }, '<img/>'],
    ['<card>x</card>', { card: { component: 'img' } }, '<img/>'],
    ['<Card children="z" />', { card: { component: 'img' } }, '<img/>'],
  ])('renders %j with void override %j as %j, as React throws on children there', (input, overrides, expected) => {
    render(compiler(input, { overrides }))

    expect(root.innerHTML).toBe(expected)
  })

  const card = { card: { component: 'i' } }

  it.each<[string, string, MarkdownToJSX.Overrides, string]>([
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
      'a lowercase self-closing tag when the override is inherited',
      '<card children="z" />',
      Object.create(card),
      '<i>z</i>',
    ],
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
      'another attribute beside it',
      '<Card children="z" title="t" />',
      card,
      '<i title="t">z</i>',
    ],
    [
      'an attribute name in uppercase',
      '<Card CHILDREN="z" />',
      card,
      '<i>z</i>',
    ],
    [
      'a value read as text, with its entity and markup escaped',
      '<Card children="a &amp; <b>" />',
      card,
      '<i>a &amp;amp; &lt;b&gt;</i>',
    ],
    ['a brace value', '<Card children={x} />', card, '<i>x</i>'],
    [
      'a quoted brace value',
      '<Card children={"q"} />',
      card,
      '<i>&quot;q&quot;</i>',
    ],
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
      '<img/>',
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
      '<div><i>z</i></div> tail',
    ],
    [
      'a pair with content of its own inside a raw block',
      '<div>\n<Card children="z">inner</Card>\n</div>',
      card,
      '<div><i>inner</i></div>',
    ],
    [
      'a markup value inside a raw block, read as text',
      '<div>\n<Card children="<img src=x onerror=alert(1)>" />\n</div>',
      card,
      '<div><i>&lt;img src=x onerror=alert(1)&gt;</i></div>',
    ],
  ])('renders %s as its content, since an element with no content of its own takes the value as text in any document shape and the attribute is never written', (_title, input, overrides, expected) => {
    spyOn(console, 'error').mockImplementation(() => {})

    render(compiler(input, { overrides }))

    expect(root.innerHTML).toBe(expected)
  })

  it('keeps a registered tag inside a pre block as written, without the attribute', () => {
    render(
      compiler('<pre>\n<Card children="z" />\n</pre>', {
        overrides: { card: { component: 'i' } },
      })
    )

    expect(root.innerHTML).toBe('<pre><Card  /></pre>')
  })
})

describe('code naming a filtered tag', () => {
  it.each([
    [{}],
    [{ disableParsingRawHTML: true }],
  ])('stays code with %j, as only the markdown output writes it differently', options => {
    render(compiler('`<script>`', options))

    expect(root.innerHTML).toBe('<code>&lt;script&gt;</code>')
  })
})

describe('a URL that names a dangerous scheme', () => {
  it.each([
    [
      '[a](https://en.wikipedia.org/wiki/Javascript:_The_Good_Parts)',
      '<a href="https://en.wikipedia.org/wiki/Javascript:_The_Good_Parts">a</a>',
    ],
    [
      '<https://example.com/?q=javascript:x>',
      '<a href="https://example.com/?q=javascript:x">https://example.com/?q=javascript:x</a>',
    ],
    [
      '<a href="/docs/javascript:intro">x</a>',
      '<a href="/docs/javascript:intro">x</a>',
    ],
    [
      '[l](/[x](javascript:alert(1)))',
      '<a href="/%5Bx%5D(javascript:alert(1))">l</a>',
    ],
    ['[a](javascript:alert(1))', '<a>a</a>'],
    ['[a](feed:javascript:alert(1))', '<a>a</a>'],
  ])('renders %j as %j, by where a browser reads a scheme', (input, expected) => {
    render(compiler(input, { forceWrapper: false }))
    expect(root.innerHTML).toBe(expected)
  })
})

describe('markup a browser reads differently from the parser', () => {
  it('keeps the line breaks of a renderRule result for a raw element in a list item', () => {
    render(
      compiler('- <b>x</b>', {
        renderRule: (next, node) =>
          node.type === RuleType.htmlBlock ? 'alpha\nbeta' : next(),
      })
    )

    expect(root.innerHTML).toBe('<ul><li>alpha\nbeta</li></ul>')
  })

  it.each([
    ['<!--><svg onload=alert(1)>', '<svg></svg>'],
    ['<?"><b onclick=alert(1)>b</b>', '<span>&lt;?&quot;&gt;<b>b</b></span>'],
    [
      '<div>\n<!-- x\n\n<a title="--><img src=x onerror=alert(1)>">',
      '<div><div></div><a title="--&gt;&lt;img src=x onerror=alert(1)&gt;"></a></div>',
    ],
    [
      '<!---><noscript><a title="</noscript><img src=x onerror=alert(1)>">',
      '<link rel="preload" as="image" href="x"/><span><noscript>&lt;a title=&quot;</noscript><img src="x"/>&quot;&gt;</span>',
    ],
    [
      '<!-- x\n\n<a title="--><b y=\'">\n\n\' onclick=alert(1)>',
      '<p>&#x27; onclick=alert(1)&gt;</p>',
    ],
    ['<a x="<b" y=z>', '<a x="&lt;b" y="z"></a>'],
    [
      "<div onclick='alert(1)'--!>",
      '&lt;div onclick=&#x27;alert(1)&#x27;--!&gt;',
    ],
    ['<div onclick={alert(1)}<xmp>', '&lt;div onclick={alert(1)}&lt;xmp&gt;'],
    [
      '<div x={a><img src=x onerror=alert(1)>}>\nhi\n</div>',
      '<div x="{a&gt;&lt;img src=x onerror=alert(1)&gt;}">hi</div>',
    ],
    [
      'p <span x={a><img src=x onerror=alert(1)>}>hi</span>',
      '<span>p <span x="{a&gt;&lt;img src=x onerror=alert(1)&gt;}">hi</span></span>',
    ],
    ['<pre><Img onclick={alert(1)}', '<pre>&lt;Img onclick={alert(1)}</pre>'],
    [
      '<iframe <x=" onclick=alert(1) ">',
      '&lt;iframe &lt;x=&quot; onclick=alert(1) &quot;&gt;',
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
      '<pre>&lt;/b &lt;=&quot;&gt;&lt;c t=&quot;&gt; &quot; a=&lt;img/onerror=alert(1)// src=x&gt;</pre>',
    ],
    [
      '<pre><!--<c t="--><b t=" x="> " a=<img/onerror=alert(1)// src=x></pre>',
      '<pre>&lt;!--&lt;c t=&quot;--&gt;&lt;b t=&quot; x=&quot;&gt; &quot; a=&lt;img/onerror=alert(1)// src=x&gt;</pre>',
    ],
    ['<pre><b a=<i c=d></pre>', '<pre><b a=<i c=d></pre>'],
    [
      '<pre><b a={}b=" onclick=alert(1) ">x</b></pre>',
      '<pre>&lt;b a={}b=&quot; onclick=alert(1) &quot;&gt;x&lt;/b&gt;</pre>',
    ],
    [
      '<pre><b a=\f b=" onclick=alert(1) ">x</b></pre>',
      '<pre>&lt;b a=\f b=&quot; onclick=alert(1) &quot;&gt;x&lt;/b&gt;</pre>',
    ],
    ['<pre><b a={1}b={2}>x</b></pre>', '<pre><b a={1}b={2}>x</b></pre>'],
    ['<div>\n<b onclick=alert(1)', '<div>&lt;b onclick=alert(1)</div>'],
    [
      '```x onmouseover="alert(1)"\ny\n```',
      '<pre><code class="language-x lang-x">y</code></pre>',
    ],
    [
      '```x style="color:red"\ny\n```',
      '<pre><code style="color:red" class="language-x lang-x">y</code></pre>',
    ],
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
      '<div><p>a<a href="#1"><sup>1</sup></a></p><footer><div id="1">1: <!-- -->javascript:alert(1)</div></footer></div>',
    ],
    [
      'a[^1]\n\n[^1]: hi [x](javascript:alert(1))',
      '<div><p>a<a href="#1"><sup>1</sup></a></p><footer><div id="1">1: <!-- -->hi <a>x</a></div></footer></div>',
    ],
    [
      '![a](&amp;#106;avascript:alert(1))',
      '<link rel="preload" as="image" href="&amp;#106;avascript:alert(1)"/><img alt="a" src="&amp;#106;avascript:alert(1)"/>',
    ],
    ['[x](javascript:alert(1) "t")', '<a title="t">x</a>'],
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
    [
      '[l](&amp;amp;#106;avascript:alert(1))',
      '<a href="&amp;amp;#106;avascript:alert(1)">l</a>',
    ],
    [
      '[l](&#106avascript:alert(1))',
      '<a href="&amp;#106avascript:alert(1)">l</a>',
    ],
    ['a\nb\n=', '<h1 id="ab">a\nb</h1>'],
    [
      '- [^1]: a )\n[^1]:&#106avascript:alert(1)',
      '<div><ul><li><a href="#1"><sup>1</sup></a>:&amp;#106avascript:alert(1)</li></ul><footer><div id="1">1: <!-- -->a )</div></footer></div>',
    ],
    ['<q> <b>x</b>', '<span><q></q> <b>x</b></span>'],
    ['&amp;copy; a &amp; b', '&amp;copy; a &amp; b'],
    [
      '\n﻿[^1]:javascript:alert(1)\n[^1]',
      '<p>﻿[^1]:javascript:alert(1)\n[^1]</p>',
    ],
    [
      '<title>a\n\n<!--</title>\n\n```\n<b>\n```',
      '<div><span>&lt;title&gt;<p>a</p>&lt;/title&gt;</span><pre><code class="">&lt;b&gt;</code></pre></div>',
    ],
    [
      '1. # [^1]\n[^1]:&#106avascript:alert(1)',
      '<div><ol start="1"><li><h1 id="1"><a href="#1"><sup>1</sup></a></h1></li></ol><footer><div id="1">1: <!-- -->&amp;#106avascript:alert(1)</div></footer></div>',
    ],
    [
      '1. a [^1]\n[^1]:&#106avascript:alert(1)',
      '<ol start="1"><li>a [^1]\n[^1]:&amp;#106avascript:alert(1)</li></ol>',
    ],
    [
      '1. <!-- c --> x\n[^1]:&#106avascript:alert(1)\n\n[^1]',
      '<div><ol start="1"><li></li></ol><p><a href="#1"><sup>1</sup></a></p><footer><div id="1">1: <!-- -->&amp;#106avascript:alert(1)</div></footer></div>',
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
    ['- <x-y a="1\n2">y</x-y>', '<ul><li><x-y a="1\n2">y</x-y></li></ul>'],
    [
      '- ```\ny',
      '<div><ul><li><pre><code class=""></code></pre></li></ul><p>y</p></div>',
    ],
    ['1. <x-y>x\ny', '<ol start="1"><li><x-y>x y</x-y></li></ol>'],
    [
      '1. [r]:\n/u "a\nb"\n\n   [r]',
      '<ol start="1"><li><p><a href="/u" title="a\nb">r</a></p></li></ol>',
    ],
    [
      '- <b>f</b><!-- c --><img\nsrc=x>z onclick=alert(1)',
      '<link rel="preload" as="image" href="x"/><ul><li><b>f</b><img src="x"/>z onclick=alert(1)</li></ul>',
    ],
    [
      '- # h\na | b\n  --- | ---',
      '<div><ul><li><h1 id="h">h</h1></li></ul><table><thead><tr><th>a</th><th>b</th></tr></thead></table></div>',
    ],
    [
      '- - [^1]:\nz\n\n  [^1]',
      '<div><ul><li><ul><li></li></ul><p><a href="#1"><sup>1</sup></a></p></li></ul><footer><div id="1">1: <!-- -->z</div></footer></div>',
    ],
    ['[r]: a\\\nb\n\n[r]', '<div><p>b</p><p><a href="a%5C">r</a></p></div>'],
    ['[r]: a\\ "t"\n\n[r]', '<p><a href="a%5C" title="t">r</a></p>'],
    ['[r]: <a\\\nb>', '<p>[r]: &lt;a<br/>b&gt;</p>'],
    ['[x](a\\\\)', '<a href="a%5C">x</a>'],
    [
      '- a | b\n  --- | ---\nc | d',
      '<div><ul><li><table><thead><tr><th>a</th><th>b</th></tr></thead></table></li></ul><p>c | d</p></div>',
    ],
    [
      '1. [^1]:\nb\n\n   [^1]',
      '<div><ol start="1"><li><p><a href="#1"><sup>1</sup></a></p></li></ol><footer><div id="1">1: <!-- -->b</div></footer></div>',
    ],
    ['- <b>x</b>\ny\n===', '<ul><li><b>x</b>\ny\n===</li></ul>'],
    [
      '<div <b c="d"/>\n<![CDATA[</pre>\n\n```\n<b>\n```',
      '<div><div></div><pre><code class="">&lt;b&gt;</code></pre></div>',
    ],
    [
      '<p><!--\n\n<a e="--><b e=">">\n<div>"onclick=alert(1)>',
      '<div><p></p><p><a e="--&gt;&lt;b e="></a>&quot;&gt;</p><div>&quot;onclick=alert(1)&gt;</div></div>',
    ],
    [
      '<textarea>```\n```\n</script>\n    [x](&#106avascript:alert(1))',
      '<div><span>&lt;textarea&gt;```\n```\n&lt;/script&gt;</span><pre><code class="">[x](&amp;#106avascript:alert(1))</code></pre></div>',
    ],
    [
      '<details>\n<summary>x</summary>\n\n```js\ncode\n```\n\n</details>',
      '<details><summary>x</summary><pre><code class="language-js lang-js">code</code></pre></details>',
    ],
    [
      '<div>\n\n```\n``` \n\n</div>\n\n```\n<img src=x onerror=alert(1)>\n',
      '<div><div><pre><code class="">``` \n</code></pre></div><pre><code class="">&lt;img src=x onerror=alert(1)&gt;</code></pre></div>',
    ],
    [
      '<![CDATA[a]]]>\n\n```\n<img src=x onerror=alert(1)>\n```',
      '<pre><code class="">&lt;img src=x onerror=alert(1)&gt;</code></pre>',
    ],
    [
      '- <?p ?> <?q ?>[x](\njavascript:alert(1))',
      '<div><ul><li></li></ul><p>javascript:alert(1))</p></div>',
    ],
    [
      '- a <?p ?> <?q ?>[x](\njavascript:alert(1))',
      '<ul><li>a <!-- --> <a>x</a></li></ul>',
    ],
    [
      '<div>\n\n```\n```\t\n\n</div>\n\n```\n<img src=x onerror=alert(1)>\n',
      '<div><div><pre><code class=""></code></pre></div><pre><code class="">&lt;img src=x onerror=alert(1)&gt;</code></pre></div>',
    ],
    [
      '<div>\n\n```\n```~\n```\n\n</div>\n\n```\n<img src=x onerror=alert(1)>\n',
      '<div><div><pre><code class="">```~</code></pre></div><pre><code class="">&lt;img src=x onerror=alert(1)&gt;</code></pre></div>',
    ],
    [
      '<details>\n\n```\n```js\n```\n\n</details>',
      '<details><pre><code class="">```js</code></pre></details>',
    ],
    [
      '<script></textarea></script >\n\n```\n<img src=x onerror=alert(1)>\n```',
      '<div><span>&lt;script&gt;&lt;/textarea&gt;&lt;/script &gt;</span><pre><code class="">&lt;img src=x onerror=alert(1)&gt;</code></pre></div>',
    ],
    ['[^a](javascript:alert(1))', '<a>^a</a>'],
    [
      '[^a](javascript:alert(1))\n\n[^a]: y',
      '<div><p><a href="#a"><sup>a</sup></a>(javascript:alert(1))</p><footer><div id="a">a: <!-- -->y</div></footer></div>',
    ],
    [
      'y [^a<img src=x onerror=alert(1)>]\n\n[^a<img src=x onerror=alert(1)>]: a',
      '<div><p>y <a href="#aimg-srcx-onerroralert1"><sup>a&lt;img src=x onerror=alert(1)&gt;</sup></a></p><footer><div id="aimg-srcx-onerroralert1">a&lt;img src=x onerror=alert(1)&gt;: <!-- -->a</div></footer></div>',
    ],
    [
      '[^1]: a [\n[r]: a "](javascript:alert(1))"',
      '<footer><div id="1">1: <!-- -->a [</div></footer>',
    ],
    [
      '[^1]: a b\n[r]: a "[x](javascript:alert(1))"',
      '<footer><div id="1">1: <!-- -->a b</div></footer>',
    ],
    [
      '[\\[a\\](javascript:alert(1))](/u)',
      '<a href="/u">[a](javascript:alert(1))</a>',
    ],
    [
      '\\\n[^1]:&#106avascript:alert(1)\n[^1]',
      '<p><br/>[^1]:&amp;#106avascript:alert(1)\n[^1]</p>',
    ],
    ['x&#60;~~~~javascript:alert(1)>', 'x&lt;~~~~javascript:alert(1)&gt;'],
    ["<c><?><a e='?>'> onclick/", '<span><c></c>&#x27;&gt; onclick/</span>'],
    ['<![CDATA[<?><a e="?>"\n<!--"onclick>]', ''],
    [
      '<?e><a e="?>">\n<style>"onclick=alert(1)>',
      '<span>&lt;style&gt;&quot;onclick=alert(1)&gt;</span>',
    ],
    [
      '[x][^1]\n\n[^1]: &amp;#106;avascript:alert(1)',
      '<div><p>[x]<a href="#1"><sup>1</sup></a></p><footer><div id="1">1: <!-- -->&amp;#106;avascript:alert(1)</div></footer></div>',
    ],
    ['[x][^1]', '[x][^1]'],
    [
      '[^1][^2]\n\n[^1]: see [^3]',
      '<div><p><a href="#1"><sup>1</sup></a>[^2]</p><footer><div id="1">1: <!-- -->see [^3]</div></footer></div>',
    ],
    [
      '[^1]\n\n[^1]: see [^2]\n\n[^2]: y',
      '<div><p><a href="#1"><sup>1</sup></a></p><footer><div id="1">1: <!-- -->see <a href="#2"><sup>2</sup></a></div><div id="2">2: <!-- -->y</div></footer></div>',
    ],
    [
      '<?p ?><!DOCTYPE html>```\n```\n<svg onload=alert(1)>',
      '<pre><code class="">&lt;svg onload=alert(1)&gt;</code></pre>',
    ],
    [
      '[l](/u "--><img src=x onerror=alert(1)>")',
      '<a href="/u" title="--&gt;&lt;img src=x onerror=alert(1)&gt;">l</a>',
    ],
    [
      '![a"--><img src=x onerror=alert(1)>](/x)',
      '<link rel="preload" as="image" href="/x"/><img alt="a&quot;--&gt;" src="/x"/>',
    ],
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
      '<div><p><a href="#1"><sup>1</sup></a></p><footer><div id="1">1: <!-- -->data:text/html,x</div></footer></div>',
    ],
    [
      '<foreignObject>~~~~```x onmouseover="alert(1)"\n<svg onload=alert(1)>```\n',
      '<p><foreignObject></foreignObject>~~~~<code>x onmouseover=&quot;alert(1)&quot; &lt;svg onload=alert(1)&gt;</code></p>',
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
    ['<div><pre>a', '<div><pre>a</div>'],
    ['<div>\n\n', '<div></div>'],
    ["<div </div>'", '&lt;div &lt;/div&gt;&#x27;'],
    ['<?php echo 1 ?>', ''],
    ['<!DOCTYPE html>', ''],
    ['<!doctype html>', ''],
    ['<![CDATA[x]]>', ''],
    [
      '<![CDATA[<a title="</style><a title="</textarea><a href="javascript:alert(1)">l</a> x" onclick=alert(1)>',
      '<span>&lt;![CDATA[&lt;a title=&quot;<span>&lt;/style&gt;</span>&lt;a title=&quot;<span>&lt;/textarea&gt;</span><a>l</a> x&quot; onclick=alert(1)&gt;</span>',
    ],
    ['a <?b?> c', '<span>a <!-- --> c</span>'],
    ['a <!B c> d', '<span>a <!-- --> d</span>'],
    ['x <!a b> y', '<span>x <!-- --> y</span>'],
    ['a <![CDATA[b]]> c', '<span>a <!-- --> c</span>'],
    ['a <!-- b --> c', '<span>a <!-- --> c</span>'],
    ['[l](java&Tab;script:alert(1))', '<a>l</a>'],
    ['<a href="java\tscript:alert(1)">l</a>', '<a>l</a>'],
    ['<a href="java\nscript:alert(1)">l</a>', '<p><a>l</a></p>'],
    ['<my-widget onclick={alert(1)}>x</my-widget>', '<my-widget>x</my-widget>'],
    [
      '<my-widget items={x}>y</my-widget>',
      '<my-widget items="{x}">y</my-widget>',
    ],
    [
      '<my-widget href={javascript:x}>z</my-widget>',
      '<my-widget>z</my-widget>',
    ],
    [
      '<a title="?><!--[^1]: ![a](javascript:alert(1))\n</div\n-->',
      '<div><p>&lt;a title=&quot;?&gt;&lt;!--[^1]: <img alt="a"/></p><div></div></div>',
    ],
    [
      '1. </div x={a ><img src=x onerror=alert(1)>}>    innerHTML="x<img src=x onerror=alert(1)>"',
      '<link rel="preload" as="image" href="x"/><span>1. &lt;/div x={a &gt;<img src="x"/>}&gt;    innerHTML=&quot;x<img src="x"/>&quot;</span>',
    ],
    [
      '- </div x={a ><img src=x onerror=alert(1)>}>    <b onclick=alert(1)>b</b>',
      '<ul><li><div><b>b</b></div></li></ul>',
    ],
    [
      '<div x={a><a title="</textarea>[^1]: ![a](javascript:alert(1))\nprop:innerHTML="x<img src=x onerror=alert(1)>"](onclick={alert(1)}',
      '<div x="{a">&lt;a title=&quot;&lt;/textarea&gt;[^1]: <img alt="a"/> prop:innerHTML=&quot;x&lt;img src=x onerror=alert(1)&gt;&quot;](onclick={alert(1)}</div>',
    ],
    [
      '![<!---></span ](javascript:alert(1))>![a"--><img src=x onerror=alert(1)>](/x)',
      '<link rel="preload" as="image" href="/x"/><img alt="&lt;/span ](javascript:alert(1))&gt;![a&quot;--&gt;" src="/x"/>',
    ],
    [
      '![a\\\\\\](javascript:alert(1))b](/x)',
      '<link rel="preload" as="image" href="/x"/><img alt="a\\](javascript:alert(1))b" src="/x"/>',
    ],
    [
      `> <div a=1${String.fromCharCode(0x20_28)}>  onclick=alert(1) b>y</div>`,
      `<blockquote><div a="1${String.fromCharCode(0x20_28)}">onclick=alert(1) b&gt;y</div></blockquote>`,
    ],
    ['<pre>a &lt; b &amp; c</pre>', '<pre>a &lt; b &amp; c</pre>'],
    [
      `> <div </div${String.fromCharCode(0x20_28)}>\nonclick='alert(1)'`,
      '<div><blockquote><div></div></blockquote><p>onclick=&#x27;alert(1)&#x27;</p></div>',
    ],
    [
      `> a <div </div${String.fromCharCode(0x20_28)}>\nonclick='alert(1)'`,
      `<blockquote><p>a &lt;div &lt;/div${String.fromCharCode(0x20_28)}&gt;\nonclick=&#x27;alert(1)&#x27;</p></blockquote>`,
    ],
    [
      '/\n    <pre>\n```\n<img src=x onerror=alert(1)>\n```',
      '<div><p>/\n<pre></pre></p><pre><code class="">&lt;img src=x onerror=alert(1)&gt;</code></pre></div>',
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
      '<ul><li><br/><code>&lt;img src=x onerror=alert(1)&gt;</code></li></ul>',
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
    [
      '~~~<a href="javascript:alert(1)">\nq\n~~~',
      '<pre><code class="language-&lt;a lang-&lt;a">q</code></pre>',
    ],
    ['`[x](javascript:alert(1))`', '<code>[x](javascript:alert(1))</code>'],
    [
      '- <?a ?>[x]:\n  javascript:alert(1)\n\n<span>[x]</span>',
      '<div><ul><li>javascript:alert(1)</li></ul><p><span>[x]</span></p></div>',
    ],
    [
      'a[^1]\n\n[^1]: 100% of people',
      '<div><p>a<a href="#1"><sup>1</sup></a></p><footer><div id="1">1: <!-- -->100% of people</div></footer></div>',
    ],
    [
      '1. ```\n   foo\n   ```',
      '<ol start="1"><li><pre><code class="">foo</code></pre></li></ol>',
    ],
    ['a #\n=', '<h1 id="a-">a #</h1>'],
    ['`<script> https://a.b/c`', '<code>&lt;script&gt; https://a.b/c</code>'],
    [
      `> <div </div ${String.fromCharCode(0x20_28)}>\nonclick='alert(1)'`,
      '<div><blockquote><div></div></blockquote><p>onclick=&#x27;alert(1)&#x27;</p></div>',
    ],
    [
      '<pre/>\n\n```\n<img src=x onerror=alert(1)>\n```',
      '<div><pre>\n\n</pre><pre><code class="">&lt;img src=x onerror=alert(1)&gt;</code></pre></div>',
    ],
    [
      '<pre/>y\n\n```\n<img src=x onerror=alert(1)>\n```',
      '<div><pre>y\n</pre><pre><code class="">&lt;img src=x onerror=alert(1)&gt;</code></pre></div>',
    ],
    [
      '<![CDATA[\n<![CDATA[]]]>\n\n```\n<img src=x onerror=alert(1)>\n```',
      '<pre><code class="">&lt;img src=x onerror=alert(1)&gt;</code></pre>',
    ],
    [
      '<!X><?x\n\nfoo ?>- <script>f</script><img\nsrc=x> onclick=alert(1)',
      '<link rel="preload" as="image" href="x"/><p>foo ?&gt;- <span>&lt;script&gt;f&lt;/script&gt;</span><img src="x"/> onclick=alert(1)</p>',
    ],
    [
      '> <div>\n> <title title="<img onerror=1>">\n> </div>\n\n<script>window.__pwned=1</script>',
      '<div><blockquote><div>&lt;title title=&quot;&lt;img onerror=1&gt;&quot;&gt; &lt;/div&gt;</div></blockquote><p>&lt;script&gt;window.__pwned=1&lt;/script&gt;</p></div>',
    ],
    [
      '<div>\n<a title="x\n\n<script>alert(1)</script>',
      '<div><div>&lt;a title=&quot;x</div><p>&lt;script&gt;alert(1)&lt;/script&gt;</p></div>',
    ],
    [
      '<div>\n<title title="<img onerror=1>">\n\n</title a="\n\n<script>alert(1)</script>"',
      '<div><div>&lt;title title=&quot;&lt;img onerror=1&gt;&quot;&gt;</div><p>&lt;/title a=&quot;</p><p>&lt;script&gt;alert(1)&lt;/script&gt;&quot;</p></div>',
    ],
  ])('renders %j as %j with no handler prop', (input, expected) => {
    spyOn(console, 'error').mockImplementation(() => {})
    const result = compiler(input)
    render(result)
    expect(root.innerHTML).toBe(expected)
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
      '<script>`<img src=x>`</script>',
      'pre',
      'script',
    ],
    [
      '<div>\n<a title="></textarea>\nplain "text"\n<div>"onclick=alert(1)>',
      '<pre>&lt;a title=&quot;&gt;\nplain &quot;text&quot; <pre></pre>&quot;onclick=alert(1)&gt;</pre>',
      'div',
      'pre',
    ],
    [
      '<pre>\n<a title=">\n\nplain "text"\n\n<div>"onclick=alert(1)>\n</pre>',
      '<div><a title=">\n\nplain "text"\n\n<div>"onclick=alert(1)></div>',
      'pre',
      'div',
    ],
    ['<pre>x</pre>', '<script>x</script>', 'pre', 'script'],
    ['<pre>x</pre>', '<div>x</div>', 'pre', 'div'],
    [
      '<!DOCTYPE html><?x > ﻿\n<a title="?>- <b>f</b><!-- c --><img\nsrc=x> onclick=alert(1)',
      '<link rel="preload" as="image" href="x"/><p>&lt;a title=&quot;?&gt;- <script></script><img src="x"/> onclick=alert(1)</p>',
      'b',
      'script',
    ],
  ] as const)('renders %j as %j when %j is renamed to %j', (input, expected, tag, component) => {
    spyOn(console, 'error').mockImplementation(() => {})
    const result = compiler(input, { overrides: { [tag]: { component } } })
    render(result)
    expect(root.innerHTML).toBe(expected)
    expect(handlerProps(result)).toEqual([])
  })

  it('escapes a tag hidden in a quoted value that runs past the read limit', () => {
    const long = 'x'.repeat(1100)
    render(compiler(`<div>\n<a title="<b ${long}">y</a>\n</div>`))
    expect(root.innerHTML).toBe(
      `<div>&lt;a title=&quot;&lt;b ${long}&quot;&gt;y</div>`
    )
  })

  it.each([
    ['<Img onclick={alert(1)} />', undefined, '<Img></Img>', []],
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
    spyOn(console, 'error').mockImplementation(() => {})
    const result = compiler(input, options)
    render(result)
    expect(root.innerHTML).toBe(expected)
    expect(handlerProps(result)).toEqual(handlers)
  })
})

describe('a capitalized tag an override matches is a component, and every other tag is HTML', () => {
  const ATTR_NAMES = [
    'className',
    'data',
    'href',
    'onClick',
    'onclick',
    'title',
  ]
  const attrProps = (el: React.ReactNode) =>
    treeProps(el).filter(
      ([name, value]) => ATTR_NAMES.includes(name) && value !== undefined
    )

  it.each(
    ['Card', 'CARD', 'CaRd'].flatMap(tag =>
      ['Card', 'card', 'CARD'].map(key => [tag, key])
    )
  )('renders <%s> with the component a %j key names', (tag, key) => {
    const result = compiler(`a <${tag} data={[1]}>x</${tag}>`, {
      overrides: { [key]: { component: 'aside' } },
    })
    render(result)
    expect(root.innerHTML).toBe('<span>a <aside data="1">x</aside></span>')
    expect(attrProps(result)).toEqual([['data', [1]]])
  })

  it('renders <card> as HTML against a `Card` key', () => {
    const result = compiler('a <card data={[1]}>x</card>', {
      overrides: { Card: { component: 'aside' } },
    })
    render(result)
    expect(root.innerHTML).toBe('<span>a <card data="{[1]}">x</card></span>')
    expect(attrProps(result)).toEqual([['data', '{[1]}']])
  })

  it.each([
    [
      '<Card data={[1]} title="t" onClick={go}>x</Card>',
      '<Card data="{[1]}" title="t">x</Card>',
    ],
    [
      '<div>\n<Card data={[1]} title="t" onClick={go}>x</Card>\n</div>',
      '<div><Card data="{[1]}" title="t">x</Card></div>',
    ],
    [
      'a <Card data={[1]} title="t" onClick={go}>x</Card> b',
      '<span>a <Card data="{[1]}" title="t">x</Card> b</span>',
    ],
  ])('renders the unmatched capitalized tag in %j as HTML: %j', (input, expected) => {
    spyOn(console, 'error').mockImplementation(() => {})
    const result = compiler(input)
    render(result)
    expect(root.innerHTML).toBe(expected)
    expect(attrProps(result)).toEqual([
      ['data', '{[1]}'],
      ['title', 't'],
    ])
  })

  it('strips a brace handler from a lowercase tag an override restyles, with className rather than class since React warns about class', () => {
    const result = compiler('x <a href="/" onclick={alert(1)}>y</a>', {
      overrides: { a: { props: { className: 'x' } } },
    })
    render(result)
    expect(root.innerHTML).toBe('<span>x <a href="/" class="x">y</a></span>')
    expect(attrProps(result)).toEqual([
      ['href', '/'],
      ['className', 'x'],
    ])
  })

  const MyLink = (props: React.ComponentProps<'a'>) => <a {...props} />
  const Box = ({ children }: { children?: React.ReactNode }) => (
    <b>{children}</b>
  )
  const widget = { 'my-widget': { props: {} } }
  const link = '<span>x <a href="/">y</a></span>'

  it.each([
    ['x <a href="/" onclick="alert(1)">y</a>', { a: MyLink }, link],
    ['x <a href="/" onclick={alert(1)}>y</a>', { a: MyLink }, link],
    ['x <a href="/" onclick>y</a>', { a: MyLink }, link],
    [
      'x <a href="/" onclick="alert(1)">y</a>',
      { a: { props: { className: 'x' } } },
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
  ] as const)('renders %j with %j as %j, passing no handler on', (input, overrides, expected) => {
    const result = compiler(input, { overrides })
    expect(renderToStaticMarkup(result)).toBe(expected)
    expect(handlerProps(result)).toEqual([])
  })

  it('drops the non-function handler of a capitalized tag an override matches', () => {
    const result = compiler('<Btn onClick={go}>x</Btn>', {
      overrides: { Btn: Box },
    })
    expect(renderToStaticMarkup(result)).toBe('<b>x</b>')
    expect(handlerProps(result)).toEqual([])
  })

  it('gives renderRule the handler of a lowercase tag an override matches, as written', () => {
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
    expect(renderToStaticMarkup(result)).toBe(
      '<span>x <a href="/">y</a> <a>z</a></span>'
    )
    expect(handlerProps(result)).toEqual([])
  })

  it.each([
    ['an override component', { a: MyLink }],
    ['no override', undefined],
  ])('passes no handler string in a hand-built AST on, with %s', (_, overrides) => {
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
    expect(renderToStaticMarkup(result)).toBe('<a href="/"></a>')
    expect(handlerProps(result)).toEqual([])
  })

  it('drops a non-function handler string on a capitalized tag even when an override matches the tag', () => {
    const ast: MarkdownToJSX.ASTNode[] = [
      { attrs: { onClick: 'go' }, tag: 'Btn', type: RuleType.htmlSelfClosing },
    ]
    expect(handlerProps(astToJSX(ast))).toEqual([])
    expect(handlerProps(astToJSX(ast, { overrides: { Btn: Box } }))).toEqual([])
  })

  it('passes the attributes of a hand-built code block on without its handler', () => {
    const ast = parser('```js\nx\n```')
    Object.assign(ast[0], { attrs: { 'data-x': 'y', onclick: 'alert(1)' } })
    const result = astToJSX(ast)
    expect(renderToStaticMarkup(result)).toBe(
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
      '<link rel="preload" as="image" href="x"/><div><img src="x"/></div>',
    ],
  ])('renders %j with %j, stored without its private fields, as %j', (input, overrides, expected) => {
    const result = astToJSX(storedAST(input, overrides), { overrides })
    expect(renderToStaticMarkup(result)).toBe(expected)
    expect(handlerProps(result)).toEqual([])
  })
})

describe('emphasis that follows emphasis', () => {
  it('renders as two elements', () => {
    expect(renderToStaticMarkup(compiler('_a_*b*'))).toBe(
      '<span><em>a</em><em>b</em></span>'
    )
  })

  it('renders as three elements across a chain of alternating delimiters', () => {
    expect(renderToStaticMarkup(compiler('*a*_b_*c*'))).toBe(
      '<span><em>a</em><em>b</em><em>c</em></span>'
    )
  })
})

describe('emphasis nested past the inline depth limit', () => {
  it('leaves the delimiters outside the 199th level as literal text', () => {
    expect(
      renderToStaticMarkup(compiler(`${'*'.repeat(6000)}a${'*'.repeat(6000)}`))
    ).toBe(
      `<span>${'*'.repeat(5602)}${'<strong>'.repeat(199)}a${'</strong>'.repeat(199)}${'*'.repeat(5602)}</span>`
    )
  })
})

describe('a www. bare URL needs a dot inside its own span', () => {
  it('ignores a dot in the text after the URL, rendering text with no element in it as a bare string with no wrapper', () => {
    expect(renderToStaticMarkup(compiler('www.foo bar.com'))).toBe(
      'www.foo bar.com'
    )
  })

  it('links a URL whose own span holds a dot', () => {
    expect(renderToStaticMarkup(compiler('www.foo.com bar'))).toBe(
      '<span><a href="http://www.foo.com">www.foo.com</a> bar</span>'
    )
  })

  it('counts a trailing dot that ends the sentence', () => {
    expect(renderToStaticMarkup(compiler('www.foo. bar'))).toBe(
      '<span><a href="http://www.foo">www.foo</a>. bar</span>'
    )
  })
})

describe('bare URLs in a run without spaces', () => {
  it('links a later www. address whose own paren balance trims differently', () => {
    expect(renderToStaticMarkup(compiler('www.(www.ab_.))'))).toBe(
      '<span>www.(<a href="http://www.ab">www.ab</a>_.))</span>'
    )
  })

  it('links the earliest candidate whose trailing parens leave a clean domain', () => {
    expect(renderToStaticMarkup(compiler('www._)www._(www.c).).'))).toBe(
      '<span>www.<em>)www.</em>(<a href="http://www.c">www.c</a>).).</span>'
    )
  })

  it('links the whole run once its last two segments are clean', () => {
    expect(renderToStaticMarkup(compiler('www._)www._(www.c.d).).'))).toBe(
      '<span><a href="http://www._)www._(www.c.d">www._)www._(www.c.d</a>).).</span>'
    )
  })

  it('links a scheme URL after a rejected one', () => {
    expect(renderToStaticMarkup(compiler('http://a_b.c_dhttp://x.y'))).toBe(
      '<span>http://a_b.c_d<a href="http://x.y">http://x.y</a></span>'
    )
  })

  it('links a www. address past a slash that ended a rejected domain', () => {
    expect(renderToStaticMarkup(compiler('www.a_/www.b.c'))).toBe(
      '<span>www.a_/<a href="http://www.b.c">www.b.c</a></span>'
    )
  })

  it('links a later candidate past a slash that reuses the rejected domain verdict', () => {
    expect(renderToStaticMarkup(compiler('www.x_www.y/a.b'))).toBe(
      '<span>www.x_<a href="http://www.y/a.b">www.y/a.b</a></span>'
    )
  })

  it('keeps a ] inside the domain and trims the unmatched trailing ) and ]', () => {
    expect(renderToStaticMarkup(compiler('www._]www.a.b)].'))).toBe(
      '<span><a href="http://www._%5Dwww.a.b">www._]www.a.b</a>)].</span>'
    )
  })

  it('keeps a trailing ] its [ opened while trimming the unmatched one', () => {
    expect(renderToStaticMarkup(compiler('www._[www.a.b)]].'))).toBe(
      '<span><a href="http://www._%5Bwww.a.b)%5D">www._[www.a.b)]</a>].</span>'
    )
  })

  it('links a later www. address past a [ that the first candidate never closes', () => {
    expect(renderToStaticMarkup(compiler('www.[www.a.b_]'))).toBe(
      '<span>www.[<a href="http://www.a.b">www.a.b</a>_]</span>'
    )
  })

  it('keeps a trailing ] a later candidate shares with a [ inside its own run', () => {
    expect(renderToStaticMarkup(compiler('www._[www.a.b])'))).toBe(
      '<span><a href="http://www._%5Bwww.a.b%5D">www._[www.a.b]</a>)</span>'
    )
  })

  it('stays text, as a lone text node with no wrapper element, when a ] before a later candidate leaves it no clean domain', () => {
    expect(renderToStaticMarkup(compiler('www.]www.a.b_[]'))).toBe(
      'www.]www.a.b_[]'
    )
  })

  it('stays text when a nested [ pair closes after an underscore in the last segment', () => {
    expect(renderToStaticMarkup(compiler('www.[[a.b]_]'))).toBe('www.[[a.b]_]')
  })

  it('ends the link at the last closer when a kept ) and a kept ] both remain', () => {
    expect(renderToStaticMarkup(compiler('www.[.()]'))).toBe(
      '<a href="http://www.%5B.()%5D">www.[.()]</a>'
    )
  })

  it('stays text when a scheme URL has an empty domain', () => {
    expect(renderToStaticMarkup(compiler('http://.'))).toBe('http://.')
  })

  it('stays text when a www. address trims away to nothing', () => {
    expect(renderToStaticMarkup(compiler('www._www..'))).toBe('www._www..')
  })
})

describe('a bare URL inside [ ] text ends at the ] that closes it', () => {
  it.each([
    [
      '[GitHub repo][https://github.com/litejs/natural-compare-lite]',
      '<p>[GitHub repo][<a href="https://github.com/litejs/natural-compare-lite">https://github.com/litejs/natural-compare-lite</a>]</p>',
    ],
    [
      '[see https://example.com/a]',
      '<p>[see <a href="https://example.com/a">https://example.com/a</a>]</p>',
    ],
    [
      '[see www.example.com/a]',
      '<p>[see <a href="http://www.example.com/a">www.example.com/a</a>]</p>',
    ],
    [
      '[see **https://example.com/a**]',
      '<p>[see <strong><a href="https://example.com/a">https://example.com/a</a></strong>]</p>',
    ],
    [
      '[see https://example.com/?a[0]=1]',
      '<p>[see <a href="https://example.com/?a%5B0%5D=1">https://example.com/?a[0]=1</a>]</p>',
    ],
    [
      'see https://example.com/a]',
      '<p>see <a href="https://example.com/a">https://example.com/a</a>]</p>',
    ],
    [
      '[a] https://example.com/a]',
      '<p>[a] <a href="https://example.com/a">https://example.com/a</a>]</p>',
    ],
    [
      '\\[see https://example.com/a]',
      '<p>[see <a href="https://example.com/a">https://example.com/a</a>]</p>',
    ],
    [
      '[see ~~https://example.com/a]~~',
      '<p>[see <del><a href="https://example.com/a">https://example.com/a</a>]</del></p>',
    ],
    [
      '[see ==https://example.com/a]==',
      '<p>[see <mark><a href="https://example.com/a">https://example.com/a</a>]</mark></p>',
    ],
    [
      '==https://example.com/a==',
      '<p><mark><a href="https://example.com/a">https://example.com/a</a></mark></p>',
    ],
    [
      '==https://x.y/?t=YQ== b',
      '<p><mark><a href="https://x.y/?t=YQ">https://x.y/?t=YQ</a></mark> b</p>',
    ],
    [
      'https://x.y/?t=YQ== b',
      '<p><a href="https://x.y/?t=YQ==">https://x.y/?t=YQ==</a> b</p>',
    ],
    [
      '~~a https://x.y/?t=YQ== b~~',
      '<p><del>a <a href="https://x.y/?t=YQ==">https://x.y/?t=YQ==</a> b</del></p>',
    ],
    [
      "~~https://example.com/a~~'",
      '<p><del><a href="https://example.com/a">https://example.com/a</a></del>&#x27;</p>',
    ],
    [
      '[see <span>https://example.com/a]</span>',
      '<p>[see <span><a href="https://example.com/a">https://example.com/a</a>]</span></p>',
    ],
    [
      '[see https://example.com/a\\]]',
      '<p>[see <a href="https://example.com/a">https://example.com/a</a>]]</p>',
    ],
    [
      '![see https://example.com/a]',
      '<p>![see <a href="https://example.com/a">https://example.com/a</a>]</p>',
    ],
    [
      '[^see https://example.com/a]',
      '<p>[^see <a href="https://example.com/a">https://example.com/a</a>]</p>',
    ],
    [
      '[see `]` https://example.com/a]',
      '<p>[see <code>]</code> <a href="https://example.com/a">https://example.com/a</a>]</p>',
    ],
    [
      '[[see https://example.com/a]]',
      '<p>[[see <a href="https://example.com/a">https://example.com/a</a>]]</p>',
    ],
    [
      '[see https://example.com/a.]',
      '<p>[see <a href="https://example.com/a">https://example.com/a</a>.]</p>',
    ],
    [
      '[see https://example.com/?a[0=1]',
      '<p>[see <a href="https://example.com/?a%5B0=1%5D">https://example.com/?a[0=1]</a></p>',
    ],
  ])('renders %j as %j', (input, expected) => {
    render(compiler(input, { forceBlock: true }))
    expect(root.innerHTML.replaceAll('<!-- -->', '')).toBe(expected)
  })

  it('ends it there with optimizeForStreaming too', () => {
    const input = '[see https://example.com/a] after'
    const expected =
      '<p>[see <a href="https://example.com/a">https://example.com/a</a>] after</p>'
    render(compiler(input, { forceBlock: true }))
    expect(root.innerHTML.replaceAll('<!-- -->', '')).toBe(expected)

    render(compiler(input, { forceBlock: true, optimizeForStreaming: true }))
    expect(root.innerHTML.replaceAll('<!-- -->', '')).toBe(expected)
  })
})

describe('raw element detection', () => {
  function loadReactBuild(build: 'development' | 'production') {
    const priorEnv = process.env.NODE_ENV
    process.env.NODE_ENV = build
    try {
      return require(
        `${path.dirname(require.resolve('react'))}/cjs/react.${build}.js`
      )
    } finally {
      if (priorEnv === undefined) {
        delete process.env.NODE_ENV
      } else {
        process.env.NODE_ENV = priorEnv
      }
    }
  }

  it.each([
    ['react.development.js', loadReactBuild('development')],
    ['react.production.js', loadReactBuild('production')],
  ])('accepts elements from %s', (_build, runtime) => {
    expect(supportsRawElements(runtime.createElement('div'))).toBe(true)
  })

  it.each([
    ['Preact 10', undefined],
    ['Preact 11', Symbol.for('pv')],
  ])('rejects a %s vnode that carries React’s element marker', (_runtime, ownConstructor) => {
    expect(
      supportsRawElements({
        $$typeof: Symbol.for('react.element'),
        __b: 0,
        __k: null,
        constructor: ownConstructor,
        key: null,
        props: {},
        ref: null,
        type: 'div',
      })
    ).toBe(false)
  })

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['an empty object', {}],
    ['an object with a string $$typeof', { $$typeof: 'react.element' }],
  ])('rejects %s', (_shape, probe) => {
    expect(supportsRawElements(probe)).toBe(false)
  })

  it('builds the elements compiler() returns in the raw element shape', () => {
    expect(Object.keys(compiler('# hi') as object)).toEqual([
      '$$typeof',
      'type',
      'key',
      'ref',
      'props',
      '_owner',
      '_store',
      '_debugStack',
      '_debugTask',
    ])
  })
})

describe('override props that have no attribute form in the html compiler', () => {
  it('hands the element every value, leaving the DOM renderer to decide what each writes', () => {
    spyOn(console, 'error').mockImplementation(() => {})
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
    render(result)

    expect(
      treeProps(result).filter(
        ([name]) => name !== 'id' && name !== 'className'
      )
    ).toEqual([
      ['data-a', false],
      ['data-b', noop],
      ['data-c', { x: 1 }],
      ['data-d', 'k'],
      ['style', {}],
    ])
    expect(root.innerHTML).toBe(
      '<h1 id="hi" data-a="false" data-c="[object Object]" data-d="k">hi</h1>'
    )
  })
})

describe('render depth limit', () => {
  function elementDepth(tree: React.ReactNode): number {
    let depth = 0
    let current: React.ReactNode = tree
    while (current && typeof current === 'object') {
      if (Array.isArray(current)) {
        current = current[0]
      } else if (
        React.isValidElement<{ children?: React.ReactNode }>(current)
      ) {
        depth++
        current = current.props.children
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
    expect(elementDepth(astToJSX(quotesDeep(count)))).toBe(expected)
  })

  it.each([
    [$.MAX_RENDER_DEPTH, 'x'],
    [$.MAX_RENDER_DEPTH + 1, ''],
    [$.MAX_RENDER_DEPTH * 2, ''],
  ])('continues the depth through renderChildren in a renderRule for %i nested block quotes', (count, expected) => {
    expect(
      astToJSX(quotesDeep(count), {
        renderRule: (next, node, renderChildren) =>
          node.type === RuleType.blockQuote
            ? renderChildren(node.children)
            : next(),
      })
    ).toBe(expected)
  })
})

describe('a setext underline after a lazy line in a block quote', () => {
  it.each([
    ['> a\nb\n> ---', '<blockquote><h2 id="ab">a\nb</h2></blockquote>'],
    [
      '> a\nb\n>\n> c\n> ===',
      '<blockquote><p>a\nb</p><h1 id="c">c</h1></blockquote>',
    ],
    ['> a\nb\n===', '<blockquote><p>a\nb\n===</p></blockquote>'],
  ])('renders %j as %j', (input, expected) => {
    expect(renderToStaticMarkup(compiler(input))).toBe(expected)
  })
})

describe('code span edge spaces', () => {
  it.each([
    ['` a `', '<code>a</code>'],
    ['` \t `', '<code>\t</code>'],
    ['`   `', '<code> </code>'],
  ])('renders %j as %j', (input, expected) => {
    expect(renderToStaticMarkup(compiler(input))).toBe(expected)
  })
})

describe('code spans at the streaming edge', () => {
  it.each([
    ['x `` a ` b `` y', '<span>x <code>a ` b</code> y</span>'],
    ['x \\` y', 'x ` y'],
  ])('renders %j as %j with optimizeForStreaming, as without it', (input, expected) => {
    expect(
      renderToStaticMarkup(compiler(input, { optimizeForStreaming: true }))
    ).toBe(expected)
    expect(renderToStaticMarkup(compiler(input))).toBe(expected)
  })
})

describe('a bare email address with an underscore', () => {
  it.each([
    ['foo@a_b.c', '<a href="mailto:foo@a_b.c">foo@a_b.c</a>'],
    ['foo@a.b_c.d', '<a href="mailto:foo@a.b_c.d">foo@a.b_c.d</a>'],
    ['a.b-c_d@a.b_', 'a.b-c_d@a.b_'],
  ])('renders %j as %j', (input, expected) => {
    expect(renderToStaticMarkup(compiler(input))).toBe(expected)
  })
})

describe('entity text in image alt and link title', () => {
  it('shows the literal text &copy; in an image alt', () => {
    expect(renderToStaticMarkup(compiler('![&amp;copy;](x)'))).toBe(
      '<link rel="preload" as="image" href="x"/><img alt="&amp;copy;" src="x"/>'
    )
  })

  it('shows the literal text &copy; in a link title', () => {
    expect(renderToStaticMarkup(compiler('[a](x "&amp;copy;")'))).toBe(
      '<a href="x" title="&amp;copy;">a</a>'
    )
  })
})

describe('frontmatter above a reference definition', () => {
  const input = '---\ntitle: x\n---\n\n# H\n\n[a]\n\n[a]: /u'

  it('drops the frontmatter and links the reference', () => {
    expect(renderToStaticMarkup(compiler(input))).toBe(
      '<div><h1 id="h">H</h1><p><a href="/u">a</a></p></div>'
    )
  })

  it('keeps the frontmatter with preserveFrontmatter and links the reference', () => {
    expect(
      renderToStaticMarkup(compiler(input, { preserveFrontmatter: true }))
    ).toBe(
      '<div><pre>---\ntitle: x\n---</pre><h1 id="h">H</h1><p><a href="/u">a</a></p></div>'
    )
  })

  it('keeps a document that is only frontmatter, closed at the end of input, as frontmatter', () => {
    expect(
      renderToStaticMarkup(
        compiler('---\ntitle: Draft\n---', { preserveFrontmatter: true })
      )
    ).toBe('<pre>---\ntitle: Draft\n---</pre>')
  })
})

describe('alert blockquote double render', () => {
  it('does not duplicate the alert header when rendering the same AST twice', () => {
    const ast = parser('> [!NOTE]\n> Hello')
    const expected =
      '<blockquote class="markdown-alert-note"><header>NOTE</header><p>Hello</p></blockquote>'
    expect(renderToStaticMarkup(astToJSX(ast))).toBe(expected)
    expect(renderToStaticMarkup(astToJSX(ast))).toBe(expected)
  })
})
