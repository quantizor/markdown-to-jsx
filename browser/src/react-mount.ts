import ReactMarkdown from 'markdown-to-jsx/react'
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { BROWSER_CASES, OVERRIDE_SPREAD_MD, outs, overrideOut } from './harness'

export function mountReact(rootId: string) {
  outs(rootId).forEach((el, i) => {
    var c = BROWSER_CASES[i]
    createRoot(el).render(
      createElement(ReactMarkdown, { options: c.options }, c.md)
    )
  })
  createRoot(overrideOut(rootId)).render(
    createElement(
      ReactMarkdown,
      {
        options: {
          overrides: {
            Card: (props: Record<string, unknown>) =>
              createElement('img', { ...props, 'data-spread': '1' }),
          },
        },
      },
      OVERRIDE_SPREAD_MD
    )
  )
}
