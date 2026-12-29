import SolidMarkdown from 'markdown-to-jsx/solid'
import VueMarkdown from 'markdown-to-jsx/vue'
import { createComponent } from 'solid-js'
import {
  render as solidRender,
  spread as solidSpread,
  template,
} from 'solid-js/web'
import { createApp, h } from 'vue'
import { BROWSER_CASES, OVERRIDE_SPREAD_MD, outs, overrideOut } from './harness'
import { mountReact } from './react-mount'

var solidImg = template('<img>')

mountReact('react-root')

outs('solid-root').forEach((el, i) => {
  var c = BROWSER_CASES[i]
  solidRender(
    () =>
      createComponent(SolidMarkdown, {
        children: c.md,
        options: c.options,
      }),
    el
  )
})

solidRender(
  () =>
    createComponent(SolidMarkdown, {
      children: OVERRIDE_SPREAD_MD,
      options: {
        overrides: {
          Card: (props: Record<string, unknown>) => {
            var el = solidImg()
            solidSpread(el, props)
            el.setAttribute('data-spread', '1')
            return el
          },
        },
      },
    }),
  overrideOut('solid-root')
)

outs('vue-root').forEach((el, i) => {
  var c = BROWSER_CASES[i]
  createApp({
    render() {
      return h(VueMarkdown, { children: c.md, options: c.options })
    },
  }).mount(el)
})

createApp({
  render() {
    return h(VueMarkdown, {
      children: OVERRIDE_SPREAD_MD,
      options: {
        overrides: {
          Card: (props: Record<string, unknown>) =>
            h('img', { ...props, 'data-spread': '1' }),
        },
      },
    })
  },
}).mount(overrideOut('vue-root'))
