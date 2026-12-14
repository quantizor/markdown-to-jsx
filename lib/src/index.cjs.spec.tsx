import { describe, expect, it } from 'bun:test'
import * as React from 'react'
import { renderToString } from 'react-dom/server'
import md from './index.cjs.tsx'

const { parser, compiler, RuleType, Markdown } = md

describe('index.cjs.tsx exports', () => {
  it('should export parser and it should work', () => {
    const ast = parser('# Hello')
    expect(ast).toMatchInlineSnapshot(`
      [
        {
          "children": [
            {
              "text": "Hello",
              "type": "text",
            },
          ],
          "id": "hello",
          "level": 1,
          "type": "heading",
        },
      ]
    `)
  })

  it('should export compiler and it should work', () => {
    const result = compiler('# Hello')
    expect(result).toMatchInlineSnapshot(`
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
          "id": "hello",
        },
        "ref": null,
        "type": "h1",
      }
    `)
  })

  it('should export RuleType', () => {
    expect(Object.keys(RuleType)).toEqual([
      'blockQuote',
      'breakLine',
      'breakThematic',
      'codeBlock',
      'codeInline',
      'footnote',
      'footnoteReference',
      'frontmatter',
      'gfmTask',
      'heading',
      'htmlBlock',
      'htmlComment',
      'htmlSelfClosing',
      'image',
      'link',
      'orderedList',
      'paragraph',
      'ref',
      'refCollection',
      'table',
      'text',
      'textFormatted',
      'unorderedList',
    ])
  })

  it('should export Markdown component', () => {
    const html = renderToString(
      React.createElement(Markdown, { children: '# Test' })
    )
    expect(html).toMatchInlineSnapshot(`"<h1 id="test">Test</h1>"`)
  })
})
