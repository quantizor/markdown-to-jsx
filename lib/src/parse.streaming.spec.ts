import { describe, expect, it } from 'bun:test'
import { compiler as htmlCompiler } from './html.ts'
import { parseMarkdown, parser, toParseOptions } from './parse.ts'
import { type MarkdownToJSX, RuleType } from './types.ts'

describe('Streaming optimization - inline code', () => {
  it('should remove incomplete inline code backtick and content', () => {
    const _result = parser('Some text `incomplete', {
      optimizeForStreaming: true,
    })
    const html = htmlCompiler('Some text `incomplete', {
      optimizeForStreaming: true,
    })

    expect(html).toContain('Some text')
    expect(html).not.toContain('`')
  })

  it('should show complete inline code normally', () => {
    const html = htmlCompiler('Some `code` here', {
      optimizeForStreaming: true,
    })

    expect(html).toContain('<code>code</code>')
    expect(html).not.toContain('`')
  })

  it('should handle multiple incomplete backticks', () => {
    const html = htmlCompiler('Text `code` and `incomplete', {
      optimizeForStreaming: true,
    })

    expect(html).toContain('<code>code</code>')
    expect(html).toContain(' and')
    expect(html).not.toContain('incomplete')
  })
})

describe('Streaming optimization - code span runs and escapes', () => {
  it.each([
    ['x `` a ` b `` y', '<p>x <code>a ` b</code> y</p>'],
    ['x \\` y', '<p>x ` y</p>'],
    ['x \\\\` y', '<p>x \\</p>'],
    ['a ```', '<p>a </p>'],
    ['a ``` b `` c', '<p>a </p>'],
    ['x <b>`</b> tail', '<p>x <b></p>'],
    ['`a` `` b `` `c', '<p><code>a</code> <code>b</code> </p>'],
  ])('renders %j as %j while streaming', (input, html) => {
    expect(htmlCompiler(input, { optimizeForStreaming: true })).toBe(html)
  })

  it.each([
    'x `` a ` b `` y',
    'x \\` y',
    '`a` `` b `` c',
  ])('renders the complete input %j the same streaming and not', input => {
    expect(htmlCompiler(input, { optimizeForStreaming: true })).toBe(
      htmlCompiler(input)
    )
  })
})

describe('Streaming optimization - link destinations', () => {
  it('should preserve underscores in complete link destinations', () => {
    const url = 'https://example.com/search?geoShape=KLUv_WCPBdUbAFa'
    const ast = parser(`[View results](${url})`, {
      optimizeForStreaming: true,
    })
    const paragraph = ast[0] as MarkdownToJSX.ParagraphNode
    const link = paragraph.children[0] as MarkdownToJSX.LinkNode

    expect(link.target).toBe(url)
  })

  it('should still suppress the unclosed asterisk opener in an incomplete link while the intraword underscore stays literal', () => {
    const html = htmlCompiler(
      '[View_results *now](https://example.com/search?x=1',
      { optimizeForStreaming: true }
    )

    expect(html).toMatchInlineSnapshot(`"<p>View_results now</p>"`)
  })
})

describe('Streaming optimization - code blocks', () => {
  it('should show incomplete code block content', () => {
    const html = htmlCompiler('```js\nconst x = 1', {
      optimizeForStreaming: true,
    })

    expect(html).toContain('const x = 1')
  })

  it('should show complete code blocks normally', () => {
    const html = htmlCompiler('```js\nconst x = 1\n```', {
      optimizeForStreaming: true,
    })

    expect(html).toContain('<pre>')
    expect(html).toContain('const x = 1')
  })
})

describe('Streaming optimization - tables', () => {
  it('should suppress a lone leading-pipe line as a probable incomplete table header so raw pipes do not flash before the delimiter row arrives', () => {
    const html = htmlCompiler('| Header |', {
      optimizeForStreaming: true,
    })

    expect(html).not.toContain('<table>')
    expect(html).not.toContain('|')
    expect(html).not.toContain('Header')
  })

  it('should suppress a header line that arrives before its delimiter', () => {
    const html = htmlCompiler('Intro text.\n\n| Name | Age |', {
      optimizeForStreaming: true,
    })

    expect(html).toContain('Intro text.')
    expect(html).not.toContain('<table>')
    expect(html).not.toContain('|')
    expect(html).not.toContain('Name')
  })

  it('should suppress table with header and separator but no data rows', () => {
    const html = htmlCompiler('| Name |\n| --- |', {
      optimizeForStreaming: true,
    })

    expect(html).not.toContain('<table>')
    expect(html).not.toContain('|')
    expect(html).not.toContain('---')
  })

  it('should show partial table rows as they stream', () => {
    const html = htmlCompiler('| Name |\n| --- |\n| Alice |', {
      optimizeForStreaming: true,
    })

    expect(html).toContain('<table>')
    expect(html).toContain('Alice')
  })

  it('should suppress incomplete table with malformed separator on same line', () => {
    const html = htmlCompiler(
      '| 选项 | 类型 | 默认值 | 说明 | | :------------------------------ | :---------------------------- | :------ | :------------------------------------------------------------------------------------------------',
      {
        optimizeForStreaming: true,
      }
    )

    expect(html).not.toContain('<table>')
    expect(html).not.toContain('|')
    expect(html).not.toContain('---')
  })

  const progressiveDocs: Record<string, string> = {
    'aligned delimiters': '| L | R |\n| :--- | ---: |\n| 1 | 2 |\n',
    'single column': 'text\n\n| Only |\n| --- |\n| a |\n',
    'table after paragraph':
      'Here is a table:\n\n| Name | Age |\n| --- | --- |\n| Ann | 30 |\n| Bob | 25 |\n\nDone.',
    'table at start': '| Name | Age |\n| --- | --- |\n| Ann | 30 |\n',
    'three column': '| A | B | C |\n| --- | --- | --- |\n| 1 | 2 | 3 |\n',
  }
  for (const [name, doc] of Object.entries(progressiveDocs)) {
    it(`never flashes raw table syntax outside a rendered table in any one-character-at-a-time prefix: ${name}`, () => {
      for (let n = 1; n <= doc.length; n++) {
        const html = htmlCompiler(doc.slice(0, n), {
          optimizeForStreaming: true,
        })
        const outsideTable = html.replace(/<table[\s\S]*?<\/table>/g, '')
        expect({ prefixLength: n, outsideTable }).toEqual({
          prefixLength: n,
          outsideTable: expect.not.stringContaining('|'),
        })
      }
    })
  }

  it('never hides a multi-row table once the first body row made it renderable, even when a finished row is followed by the next row opening pipe', () => {
    const doc = '| A | B |\n| --- | --- |\n| 1 | 2 |\n| 3 | 4 |\n'
    let appeared = false
    for (let n = 1; n <= doc.length; n++) {
      const hasTable = htmlCompiler(doc.slice(0, n), {
        optimizeForStreaming: true,
      }).includes('<table>')
      if (hasTable) {
        appeared = true
      }
      expect({
        prefixLength: n,
        hasTable: appeared ? hasTable : false,
      }).toEqual({
        prefixLength: n,
        hasTable: Boolean(appeared),
      })
    }
    expect(appeared).toBe(true)
  })

  it('renders the complete table once the final rows arrive', () => {
    const html = htmlCompiler(
      '| Name | Age |\n| --- | --- |\n| Ann | 30 |\n| Bob | 25 |',
      { optimizeForStreaming: true }
    )
    expect(html).toContain('<table>')
    expect(html).toContain('Ann')
    expect(html).toContain('Bob')
  })
})

describe('Streaming optimization - list markers', () => {
  it('should suppress a lone * at end of input', () => {
    const html = htmlCompiler('*', { optimizeForStreaming: true })
    expect(html).toBe('')
  })

  it('should suppress * followed by space at end of input', () => {
    const html = htmlCompiler('* ', { optimizeForStreaming: true })
    expect(html).toBe('')
  })

  it('should render * with content as a list', () => {
    const html = htmlCompiler('* item', { optimizeForStreaming: true })
    expect(html).toBe('<ul><li>item</li></ul>')
  })

  it('should suppress trailing empty list marker after content', () => {
    const html = htmlCompiler('Hello\n* ', { optimizeForStreaming: true })
    expect(html).toBe('<p>Hello</p>')
  })

  it('should render trailing list marker with content', () => {
    const html = htmlCompiler('Hello\n* item', { optimizeForStreaming: true })
    expect(html).toMatchInlineSnapshot(
      `"<div><p>Hello</p><ul><li>item</li></ul></div>"`
    )
  })

  it('should suppress lone - at end of input', () => {
    const html = htmlCompiler('- ', { optimizeForStreaming: true })
    expect(html).toBe('')
  })

  it('should suppress lone + at end of input', () => {
    const html = htmlCompiler('+ ', { optimizeForStreaming: true })
    expect(html).toBe('')
  })

  it('should suppress empty ordered list marker at end of input', () => {
    const html = htmlCompiler('1. ', { optimizeForStreaming: true })
    expect(html).toBe('')
  })

  it('should not suppress multi-item lists', () => {
    const html = htmlCompiler('* one\n* two', { optimizeForStreaming: true })
    expect(html).toMatchInlineSnapshot(`"<ul><li>one</li><li>two</li></ul>"`)
  })

  it('should not suppress list markers without streaming mode', () => {
    const html = htmlCompiler('* ', {})
    expect(html).toBe('<ul><li></li></ul>')
  })

  it('should leave an empty item and a sibling, as CommonMark does, when an unclosed tag on a marker line is stripped before a nested marker', () => {
    expect(
      htmlCompiler('- <Foo>\n\n  - n', { optimizeForStreaming: true })
    ).toBe('<ul><li></li><li><p>n</p></li></ul>')
    expect(
      htmlCompiler('- <div>\n\n  - n', { optimizeForStreaming: true })
    ).toBe('<ul><li></li><li><p>n</p></li></ul>')
  })
})

describe('Streaming optimization - HTML tags in code spans', () => {
  it('should preserve HTML tags inside backtick code spans', () => {
    const html = htmlCompiler('`<Markdown>`', { optimizeForStreaming: true })
    expect(html).toMatchInlineSnapshot(`"<p><code>&lt;Markdown&gt;</code></p>"`)
  })

  it('should preserve HTML tags in code spans within text', () => {
    const html = htmlCompiler('Use `<Markdown>` for rendering', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(
      `"<p>Use <code>&lt;Markdown&gt;</code> for rendering</p>"`
    )
  })

  it('should still strip bare unclosed HTML tags in streaming mode', () => {
    const html = htmlCompiler('<Markdown> some text', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(`"<p>some text</p>"`)
  })

  it('should strip bare unclosed uppercase tags with no content', () => {
    const html = htmlCompiler('<Markdown>', { optimizeForStreaming: true })
    expect(html).toBe('')
  })

  it('defers a trailing incomplete tag name whose > has not arrived', () => {
    const html = htmlCompiler('Hello <Citation', { optimizeForStreaming: true })
    expect(html).toBe('<p>Hello</p>')
  })

  it('reads a closing tag after an unfinished opener the way a full parse does', () => {
    const html = htmlCompiler('x <Comp </b>y', { optimizeForStreaming: true })
    expect(html).toBe('<p>x &lt;Comp </b>y</p>')
  })

  it('drops a prop whose value holds markup and leaves no text from it', () => {
    const nodes = parseMarkdown(
      '<A dangerouslySetInnerHTML={{__html: "<img src=x onerror=alert(1)>"}} />',
      { inline: true, refs: Object.create(null) },
      toParseOptions({ optimizeForStreaming: true })
    )
    expect(nodes).toEqual([
      {
        _isClosingTag: false,
        _rawOpen: '<A  />',
        attrs: {},
        tag: 'A',
        type: RuleType.htmlSelfClosing,
      },
    ])
  })

  it('preserves literal less-than prose while streaming', () => {
    expect(htmlCompiler('5 < 3 is false', { optimizeForStreaming: true })).toBe(
      '<p>5 &lt; 3 is false</p>'
    )
    expect(htmlCompiler('<3', { optimizeForStreaming: true })).toBe(
      '<p>&lt;3</p>'
    )
    expect(htmlCompiler('< foo', { optimizeForStreaming: true })).toBe(
      '<p>&lt; foo</p>'
    )
  })

  it('preserves a later literal less-than after a completed tag', () => {
    expect(
      htmlCompiler('Hello <div>a</div> and 1 < 2', {
        optimizeForStreaming: true,
      })
    ).toBe('<p>Hello <div>a</div> and 1 &lt; 2</p>')
  })

  it('preserves both paragraphs when a literal less-than sits in the first', () => {
    expect(
      htmlCompiler('x < y\n\nsecond para', { optimizeForStreaming: true })
    ).toMatchInlineSnapshot(`"<div><p>x &lt; y</p><p>second para</p></div>"`)
  })

  it('defers incomplete comments, declarations, and closing tags', () => {
    expect(
      htmlCompiler('Hello <!-- incomplete comment', {
        optimizeForStreaming: true,
      })
    ).toBe('<p>Hello</p>')
    expect(htmlCompiler('<?xml version', { optimizeForStreaming: true })).toBe(
      ''
    )
    expect(htmlCompiler('</div', { optimizeForStreaming: true })).toBe('')
  })
})

describe('Streaming optimization - bold/italic markers', () => {
  it('should strip incomplete italic marker', () => {
    const html = htmlCompiler('*incomplete text', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(`"<p>incomplete text</p>"`)
  })

  it('should strip incomplete bold marker', () => {
    const html = htmlCompiler('**incomplete text', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(`"<p>incomplete text</p>"`)
  })

  it('should strip incomplete italic before inline code', () => {
    const html = htmlCompiler('*`ast` option removed:', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(
      `"<p><code>ast</code> option removed:</p>"`
    )
  })

  it('should preserve complete bold wrapping inline code', () => {
    const html = htmlCompiler('**`ast` option removed:**', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(
      `"<p><strong><code>ast</code> option removed:</strong></p>"`
    )
  })

  it('should not strip closing ** from complete bold pair', () => {
    const html = htmlCompiler(
      '- **`ast` option removed**: The `ast: true` option.',
      { optimizeForStreaming: true }
    )
    expect(html).toMatchInlineSnapshot(
      `"<ul><li><strong><code>ast</code> option removed</strong>: The <code>ast: true</code> option.</li></ul>"`
    )
  })

  it('should strip incomplete italic after complete bold', () => {
    const html = htmlCompiler('**bold** *incomplete', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(
      `"<p><strong>bold</strong> incomplete</p>"`
    )
  })

  it('should not strip complete italic', () => {
    const html = htmlCompiler('*italic* text', { optimizeForStreaming: true })
    expect(html).toMatchInlineSnapshot(`"<p><em>italic</em> text</p>"`)
  })

  it.each([
    ['intraword underscore', 'customer_id'],
    ['underscore in code span', '`customer_id`'],
    ['space-surrounded asterisk', 'SELECT * FROM t'],
    ['intraword asterisk', '2*3=6'],
    ['bare URL', 'https://example.com/a_b'],
    ['autolink', '<https://example.com/a_b>'],
    ['closer without opener', '*a* b*'],
    ['escaped asterisk', 'a \\*b'],
    ['opener enclosed by a pair', '*a _b* c'],
    ['trailing intraword underscore', 'customer_'],
    ['trailing closer after punctuation', '(note)*'],
    ['rule of 3 on partly used runs', '__aa_)_.'],
    ['rule of 3 with mixed lengths', '**b*(*.'],
    ['nested closer at the end', '*foo *bar**'],
    ['leftover closer at the end', '*a**'],
    ['opener inside a complete link', '[**a](u) x'],
    ['raw HTML comment', 'a <!-- *x --> b'],
    ['tilde run of three', 'a ~~~ b'],
    ['tilde run of four', 'a ~~~~ b'],
    ['trailing tilde run of three', 'a ~~~'],
    ['trailing tilde run of four', 'a ~~~~'],
  ])('keeps an underscore or asterisk the parser renders literally, never treating it as an opener: %s', (_name, input) => {
    expect(htmlCompiler(input, { optimizeForStreaming: true })).toBe(
      htmlCompiler(input)
    )
  })

  it.each([
    ['', ''],
    ['trailing blank lines', '\n\n'],
  ])('holds back openers only in the last block, and trailing blank lines such as the JSX compilers append do not make it look as if more content follows: %s', (_name, tail) => {
    expect(
      htmlCompiler(
        `pass *args\n\n- a *b\n- c\n\n> q _x\n\nlast **held${tail}`,
        { optimizeForStreaming: true }
      )
    ).toMatchInlineSnapshot(
      `"<div><p>pass *args</p><ul><li>a *b</li><li>c</li></ul><blockquote><p>q _x</p></blockquote><p>last held</p></div>"`
    )
  })

  it('suppresses a partial table in a final blockquote before blank lines', () => {
    expect(
      htmlCompiler('> | a |\n> | - |\n\n', { optimizeForStreaming: true })
    ).toMatchInlineSnapshot(`"<blockquote></blockquote>"`)
  })

  it('holds back an opener whose next char has not arrived', () => {
    expect(
      [
        'foo **',
        'foo _',
        '**a *b',
        'a **b** c **d',
        '`a*b` and *c',
        '_see `snake_',
        '_see [docs](/my_',
        'foo **bar `x**',
        '**Note:**_x',
        '~~**a',
        '~~a ~~~~',
      ].map(input => htmlCompiler(input, { optimizeForStreaming: true }))
    ).toMatchInlineSnapshot(`
      [
        "<p>foo </p>",
        "<p>foo </p>",
        "<p>a b</p>",
        "<p>a <strong>b</strong> c d</p>",
        "<p><code>a*b</code> and c</p>",
        "<p>see </p>",
        "<p>see docs</p>",
        "<p>foo bar </p>",
        "<p><strong>Note:</strong>x</p>",
        "<p>a</p>",
        "<p>a ~~~~</p>",
      ]
    `)
  })
})

describe('Streaming optimization - links', () => {
  it('drops only the markup of incomplete links and images', () => {
    expect(
      [
        '[a](b',
        '[![alt](img',
        '[[a]](b',
        '[a]![b',
        '![a]![b]![c',
        '[a \\[b](c)',
        'x [a] y',
        'a \\[b](c) [d',
        '[a]\\[ [b](',
      ].map(input => htmlCompiler(input, { optimizeForStreaming: true }))
    ).toMatchInlineSnapshot(`
      [
        "<p>a</p>",
        "<p></p>",
        "<p>a</p>",
        "<p>a</p>",
        "<p></p>",
        "<p><a href="c">a [b</a></p>",
        "<p>x [a] y</p>",
        "<p>a [b](c) d</p>",
        "<p>[a][ b</p>",
      ]
    `)
  })

  it.each([
    ['link in an earlier block', 'p [a](b\n\nnext'],
    ['code in an earlier block', '`code\n\nnext'],
    ['closing tag', '<span>z</span> b'],
    ['void element', 'a <img src="x.png"> b'],
    ['line break element', 'a <br> b'],
  ])('keeps complete text, since only the block at the streaming edge can still be completed: %s', (_name, input) => {
    expect(htmlCompiler(input, { optimizeForStreaming: true })).toBe(
      htmlCompiler(input)
    )
  })

  it('should strip incomplete link with no closing bracket', () => {
    const html = htmlCompiler('Check [link text', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(`"<p>Check link text</p>"`)
  })

  it('should strip brackets from [text] at end of input', () => {
    const html = htmlCompiler('Check [link text]', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(`"<p>Check link text</p>"`)
  })

  it('should strip incomplete inline link [text](url', () => {
    const html = htmlCompiler('Check [link text](http://example', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(`"<p>Check link text</p>"`)
  })

  it('should strip incomplete ref link [text][ref', () => {
    const html = htmlCompiler('[ref link][ref', { optimizeForStreaming: true })
    expect(html).toMatchInlineSnapshot(`"<p>ref link</p>"`)
  })

  it('should suppress incomplete image entirely', () => {
    const html = htmlCompiler('![alt text](http://img', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(`"<p></p>"`)
  })

  it('should suppress incomplete image but keep preceding text', () => {
    const html = htmlCompiler('Text ![alt text](http://img', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(`"<p>Text </p>"`)
  })

  it('should preserve complete links', () => {
    const html = htmlCompiler('[link](http://url) text', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(
      `"<p><a href="http://url">link</a> text</p>"`
    )
  })

  it('should strip only the incomplete link after a complete one', () => {
    const html = htmlCompiler('[a](b) [c', { optimizeForStreaming: true })
    expect(html).toMatchInlineSnapshot(`"<p><a href="b">a</a> c</p>"`)
  })

  it('should suppress incomplete nested image-in-link badge', () => {
    const html = htmlCompiler('[![npm version](https://badge.svg', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(`"<p></p>"`)
  })

  it('should show image when inner image completes but outer link is incomplete', () => {
    const html = htmlCompiler(
      '[![npm version](https://badge.svg)](https://badge',
      { optimizeForStreaming: true }
    )
    expect(html).toMatchInlineSnapshot(
      `"<p><img src="https://badge.svg" alt="npm version" /></p>"`
    )
  })

  it('should render complete image-in-link badge', () => {
    const html = htmlCompiler(
      '[![npm version](https://badge.svg)](https://badge.io)',
      { optimizeForStreaming: true }
    )
    expect(html).toMatchInlineSnapshot(
      `"<p><a href="https://badge.io"><img src="https://badge.svg" alt="npm version" /></a></p>"`
    )
  })
})

describe('Streaming optimization - setext heading ambiguity', () => {
  it('should suppress dash underline at end of input (ambiguous with list)', () => {
    const html = htmlCompiler('Some Text\n---', { optimizeForStreaming: true })
    expect(html).toMatchInlineSnapshot(`"<p>Some Text</p>"`)
  })

  it('should suppress double dash underline at end of input', () => {
    const html = htmlCompiler('Some Text\n--', { optimizeForStreaming: true })
    expect(html).toMatchInlineSnapshot(`"<p>Some Text</p>"`)
  })

  it('should suppress equals underline at end of input', () => {
    const html = htmlCompiler('Some Text\n===', { optimizeForStreaming: true })
    expect(html).toMatchInlineSnapshot(`"<p>Some Text</p>"`)
  })

  it('should suppress single equals at end of input', () => {
    const html = htmlCompiler('Some Text\n=', { optimizeForStreaming: true })
    expect(html).toMatchInlineSnapshot(`"<p>Some Text</p>"`)
  })

  it('should suppress dash underline with trailing newline', () => {
    const html = htmlCompiler('Some Text\n---\n', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(`"<p>Some Text</p>"`)
  })

  it('should suppress indented dash underline at end of input', () => {
    const html = htmlCompiler('Some Text\n  ---', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(`"<p>Some Text</p>"`)
  })

  it('should preserve setext heading when disambiguated by following content', () => {
    const html = htmlCompiler('Some Text\n---\n\nMore text', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(
      `"<div><h2 id="some-text">Some Text</h2><p>More text</p></div>"`
    )
  })

  it('should preserve thematic break after blank line', () => {
    const html = htmlCompiler('Some Text\n\n---', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(`"<div><p>Some Text</p><hr /></div>"`)
  })

  it('should preserve standalone thematic break', () => {
    const html = htmlCompiler('---', { optimizeForStreaming: true })
    expect(html).toMatchInlineSnapshot(`"<hr />"`)
  })

  it('should not suppress setext heading in non-streaming mode', () => {
    const html = htmlCompiler('Some Text\n---', {})
    expect(html).toMatchInlineSnapshot(`"<h2 id="some-text">Some Text</h2>"`)
  })

  it('should render list items that follow text normally', () => {
    const html = htmlCompiler('Some Text\n- item1\n- item2', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(
      `"<div><p>Some Text</p><ul><li>item1</li><li>item2</li></ul></div>"`
    )
  })
})

describe('Streaming optimization - fenced code block protection', () => {
  it('should not strip --- inside unclosed backtick fence', () => {
    const html = htmlCompiler('```\nSome Text\n---', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(`
      "<pre><code>Some Text
      ---</code></pre>"
    `)
  })

  it('should not strip === inside unclosed backtick fence', () => {
    const html = htmlCompiler('```\nSome Text\n===', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(`
      "<pre><code>Some Text
      ===</code></pre>"
    `)
  })

  it('should not strip --- inside unclosed tilde fence', () => {
    const html = htmlCompiler('~~~\nSome Text\n---', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(`
      "<pre><code>Some Text
      ---</code></pre>"
    `)
  })

  it('should not strip list markers inside unclosed fence', () => {
    const html = htmlCompiler('```\ncode\n-', { optimizeForStreaming: true })
    expect(html).toMatchInlineSnapshot(`
      "<pre><code>code
      -</code></pre>"
    `)
  })

  it('should not strip table-like content inside unclosed fence', () => {
    const html = htmlCompiler('```\n| col |\n|---|', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(`
      "<pre><code>| col |
      |---|</code></pre>"
    `)
  })

  it('should not strip HTML tags inside unclosed fence', () => {
    const html = htmlCompiler('```\n<div>content', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(
      `"<pre><code>&lt;div&gt;content</code></pre>"`
    )
  })

  it('should still strip setext after a closed fence', () => {
    const html = htmlCompiler('```\ncode\n```\nSome Text\n---', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(
      `"<div><pre><code>code</code></pre><p>Some Text</p></div>"`
    )
  })

  it('should not strip inside fence with info string', () => {
    const html = htmlCompiler('```js\nconst x = 1\n---', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(`
      "<pre><code class="language-js">const x = 1
      ---</code></pre>"
    `)
  })

  it('should handle nested fence chars inside code block', () => {
    const html = htmlCompiler('````\n```\ncode\n---', {
      optimizeForStreaming: true,
    })
    expect(html).toMatchInlineSnapshot(`
      "<pre><code>\`\`\`
      code
      ---</code></pre>"
    `)
  })
})
