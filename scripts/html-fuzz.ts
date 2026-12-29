import process from 'node:process'
import { marked } from 'marked'
import { micromark } from 'micromark'
import { type DefaultTreeAdapterTypes, parseFragment } from 'parse5'
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { compiler as htmlCompiler } from '../lib/src/html.ts'
import {
  astToMarkdown,
  compiler as markdownCompiler,
  parser,
} from '../lib/src/markdown.ts'
import { compiler as reactCompiler } from '../lib/src/react.tsx'
import { compiler as solidCompiler } from '../lib/src/solid.tsx'
import { compiler as vueCompiler } from '../lib/src/vue.tsx'
import { createRandom } from './random.ts'

const SPACE_CODES = [
  0x09, 0x0b, 0x0c, 0x0d, 0xa0, 0x16_80, 0x20_00, 0x20_01, 0x20_02, 0x20_03,
  0x20_04, 0x20_05, 0x20_06, 0x20_07, 0x20_08, 0x20_09, 0x20_0a, 0x20_28,
  0x20_29, 0x20_2f, 0x20_5f, 0x30_00, 0xfe_ff,
]
const SPACES = SPACE_CODES.map(code => String.fromCharCode(code))
const NBSP = String.fromCharCode(0xa0)
const EM_SPACE = String.fromCharCode(0x20_03)

const ODD_SPACES = [
  0x09, 0x0b, 0x0c, 0x0d, 0xa0, 0x20_28, 0x20_29, 0xfe_ff,
].map(code => String.fromCharCode(code))

const FRAGMENTS = [
  '<!--',
  '-->',
  '--!>',
  '<!-->',
  '<!--->',
  '<?',
  '?>',
  '<!X ',
  '<!DOCTYPE html>',
  '<![CDATA[',
  ']]>',
  '</',
  '</a ',
  '<a title="',
  "<a title='",
  '<img src=x ',
  '<div ',
  '<my-widget ',
  '<Img ',
  '<Foo ',
  '<a title="-->',
  '<a title="--!>',
  '<a title="?>',
  '<a title=">',
  '<a title="]]>',
  '<a title="</noscript>',
  '<a title="</title>',
  '<a title="</style>',
  '<a title="</textarea>',
  '<textarea title="</textarea/">',
  '<pre title="</pre>">',
  '">',
  '<div x={a>',
  '<Foo x={a>',
  '<div>',
  '</div>',
  '<span>',
  '</span>',
  '<p>',
  '<svg>',
  '</svg>',
  '<math>',
  '<mtext>',
  '<annotation-xml>',
  '<foreignObject>',
  '<noscript>',
  '</noscript>',
  '<template>',
  '</template>',
  '<table>',
  '<select>',
  '<details>',
  '<title>',
  '</title>',
  '<style>',
  '</style>',
  '<script>',
  '</script>',
  '<textarea>',
  '</textarea>',
  '<xmp>',
  '<iframe>',
  '<noembed>',
  '<noframes>',
  '<plaintext>',
  '<base ',
  '<link ',
  '<meta ',
  '<body ',
  '<html ',
  '<Link ',
  '<Textarea>',
  '<SCRIPT>',
  '</SCRIPT>',
  '<Iframe ',
  '<META ',
  '<Base ',
  '<STYLE>',
  '</Style>',
  'href=//e.example ',
  'rel=stylesheet ',
  '<pre>',
  '</pre>',
  '<constructor>',
  '<Constructor>',
  '<toString>',
  '>',
  '/>',
  '"',
  "'",
  '=',
  '{',
  '}',
  ' ',
  '/',
  'onerror=alert(1)',
  'onmouseover="alert(1)"',
  "onclick='alert(1)'",
  'onclick={alert(1)}',
  'ONERROR={alert(1)}',
  'Onclick={alert(1)}',
  'attr:onerror={alert(1)}',
  'ONERROR',
  'attr:onerror',
  'content={0;url=javascript:alert(1)}',
  'style={background:url(javascript:alert(1))}',
  'action={ ["javascript:alert(1)"] }',
  'attributeName={ ["href"] }',
  'action={data:image/svg+xml;base64,PHN2Zz4=}',
  'x={a',
  'href="javascript:alert(1)"',
  'href=javascript:alert(1)',
  'src="java\tscript:alert(1)"',
  '<img src=x onerror=alert(1)>',
  '<svg onload=alert(1)>',
  '<a href="javascript:alert(1)">l</a>',
  '<iframe srcdoc="x"></iframe>',
  '<b onclick=alert(1)>b</b>',
  '<Foo onclick={alert(1)}>f</Foo>',
  '<set attributeName="href" to="javascript:alert(1)"/>',
  '<animate attributeName="href" values="javascript:alert(1)"/>',
  '<set attributeName="&#104;ref" to="javascript:alert(1)"/>',
  '<animate attributename="xlink:href" to="javascript:alert(1)"/>',
  '<set attributeName="&#111;nclick" to="alert(1)"/>',
  '<set attributeName={href} to="javascript:alert(1)"/>',
  'attributeName="href"',
  'attributeName="opacity"',
  'action={javascript:alert(1)}',
  'href={java&#115;cript:alert(1)}',
  'src={ javascript:alert(1)}',
  '<Foo action={javascript:alert(1)}>f</Foo>',
  'src={[1]}',
  'data={{"a":1}}',
  'href={link}',
  '<!-- c -->',
  '--!> ',
  '<?x > ',
  '<![CDATA[ > ',
  'innerHTML="x<img src=x onerror=alert(1)>"',
  'prop:innerHTML="x<img src=x onerror=alert(1)>"',
  'attr:onclick="alert(1)"',
  'bool:onclick',
  'onerror',
  'on:click',
  'oncapture:click',
  'onclick={[1]}',
  '<Img src=x onerror>',
  '<x-y onerror>f</x-y>',
  '<Foo on:click>f</Foo>',
  '<Foo onclick={[1]}>f</Foo>',
  '[l](/javascript:alert(1))',
  '[l](?javascript:alert(1))',
  '[l](#javascript:alert(1))',
  '[l](a/javascript:alert(1))',
  '[l](/ javascript:alert(1))',
  '[l](/\njavascript:alert(1))',
  '[r]: /javascript:alert(1)',
  '[^1]: /javascript:alert(1)',
  '<a href="/javascript:alert(1)">l</a>',
  '<a href=/javascript:alert(1)>l</a>',
  '<a href=/ javascript:alert(1)>l</a>',
  '<img src="?javascript:alert(1)">',
  '<Foo href={/javascript:alert(1)}>f</Foo>',
  '/javascript:alert(1)',
  '?javascript:alert(1)',
  '#javascript:alert(1)',
  '[r]: /javascript:alert(1)[x](javascript:alert(1) "t")',
  '[x](\n?>[x](javascript:alert(1) "t")',
  '- <div\nonclick=alert(1)>f</div>',
  '- <x-y\nonclick=alert(1)>f</x-y>',
  '- <Foo\nonclick=alert(1)>f</Foo>',
  '- <!-- x\n<img src=x onerror=alert(1)> -->',
  '- <pre>x\n<img src=x onerror=alert(1)></pre>',
  '- a | b\n  --- | ---\nc | d',
  '- # h\na | b\n  --- | ---',
  '- <b>f</b><!-- c --><img\nsrc=x> onclick=alert(1)',
  '- - [^1]:\nz',
  '- [r]: a\\\nb',
  '[x](a\\\\)',
  '[^a`b] ',
  '[^a`b]: y\n\n',
  '[^a]: y\n\n',
  '[^a<img src=x onerror=alert(1)>]: y\n',
  '[r]: /u "\n```\n"\n\n',
  '[^1]: a\n\n  ```\n\n',
  '- | a |\n  | - |\n| <img src=x onerror=alert(1)> |',
  '1. <pre>a</pre>\n   <img\n   src=x>" onclick=alert(1)>',
  '- <pre>a</pre>\n  <img\n  src=x>" onclick=alert(1)>',
  '- a <pre>x</pre>\n  <img\n  src=x>" onclick=alert(1)>',
  'attr:href="javascript:alert(1)"',
  'prop:href=javascript:alert(1)',
  'xlinkHref="javascript:alert(1)"',
  'ref="x"',
  'dangerouslySetInnerHTML="x"',
  'children="x"',
  'children={{"a":1}}',
  "<b y='",
  '<b <x="',
  'a=<img/onerror=alert(1)// src=x>',
  'a={<img/onerror=alert(1)//} src=x>',
  '</b <="><c t="> "',
  'a={}b="',
  'a=\f b="',
  `a=${NBSP} onclick=alert(1) b="`,
  '<pre><iframe ',
  '\n- <pre></pre><\n  img ',
  '<div><div title="</div>">x</div></div>',
  '</div <img/onerror=alert(1)// src=x>',
  'xlink::href="javascript:alert(1)"',
  'xlink:href:="javascript:alert(1)"',
  'protocol="javascript:"',
  'protocol="java&#9;script"',
  'is="x" inner-h-t-m-l="<img src=x onerror=alert(1)>"',
  'is="x" form-action="javascript:alert(1)"',
  '```js is="x" inner-h-t-m-l="<img src=x onerror=alert(1)>"\n',
  "' onclick=alert(1)>",
  '" onclick=alert(1)>',
  '~~ ',
  '[r][^1]',
  '<?p ?>',
  '<javascript:alert(1)>',
  '<span>[l](javascript:alert(1))</span>',
  `<javascript:alert(1)//${NBSP}>`,
  '<javascript:alert(1)// >',
  '<javascript:alert(1) x>',
  `<javascript:alert(1)${String.fromCharCode(0xfe_ff)}x>`,
  `<span><javascript:alert(1)${NBSP}x></span>`,
  '<span><javascript:alert(1) x></span>',
  '<vbscript:x y>',
  `<vbscript:x${String.fromCharCode(0x20_28)}y>`,
  `\n\n><div a=1${String.fromCharCode(0x20_28)}>  onclick=alert(1) b>y</div>\n\n`,
  '[x](<javascript:alert(1) y>)',
  `[x](<javascript:alert(1)${NBSP}y>)`,
  '[x](javascript:alert(1) "t")',
  `[x](javascript:alert(1)${NBSP}"t")`,
  '[r]: javascript:alert(1) x\n\n[r]\n\n',
  `[r]: javascript:alert(1)${NBSP}x\n\n[r]\n\n`,
  '[r]: javascript:alert(1)\n\n[r]\n\n',
  NBSP,
  EM_SPACE,
  ...SPACES.map(space => `<javascript:alert(1)${space}x>`),
  '<!-- a\n\n',
  '\n-->',
  '<? a\n\n',
  '\n?>',
  '<![CDATA[\n\n',
  '\n]]>',
  '[x <https:a ](javascript:alert(1))>',
  '[x <javascript:a](javascript:alert(1))>',
  '<https:a [x](javascript:alert(1))>',
  '[x <javascript:a](<javascript:alert(1)>)>',
  '</div title="><script>alert(1)</script>">',
  '</Foo a={><script>alert(1)</script>}>',
  '<p><? a\n\n',
  '<p><!x a\n\n',
  '<p></ a\n\n',
  '<p><!-- a\n\n',
  '<p><svg><![CDATA[ a\n\n',
  '<p><noscript>\n\n',
  '<!-- x><noembed>',
  '<div title="x><script>alert(1)</script>">',
  '<br title="--><script>alert(1)</script>">',
  '\n',
  '\n\n',
  '\n\n',
  '\n',
  '> ',
  '- ',
  '1. ',
  '    ',
  '# ',
  '```\n',
  '| a | b |\n|---|---|\n',
  '[^1]',
  '[^1]: ',
  '[r]: ',
  '[r]',
  '[l](',
  ')',
  '![',
  '](',
  '`',
  '*',
  '_',
  '~~',
  '\\',
  '&lt;',
  '&gt;',
  '&#60;',
  '&quot;',
  '&amp;',
  'javascript:alert(1)',
  'java\tscript:alert(1)',
  'data:text/html,x',
  'text',
  '[l](/u "--><img src=x onerror=alert(1)>")',
  '![a"--><img src=x onerror=alert(1)>](/x)',
  '```x onmouseover="alert(1)"\n',
  '~~~~',
  '[^1]: a [l](javascript:alert(1))\n',
  '[^1]: [l](javascript:alert(1))\n',
  '[^1]: ![a](javascript:alert(1))\n',
  '&amp;#106;avascript:alert(1)',
  '![a](&amp;#106;avascript:alert(1))',
  '[r]: &amp;#106;avascript:alert(1)\n',
  '[x](&amp;amp;#106;avascript:alert(1))',
  '[x](&#106avascript:alert(1))',
  '[x](java&#9script:alert(1))',
  '[x](&#00000000106;avascript:alert(1))',
  '[r]: &#x6avascript:alert(1)\n',
  '[^1]: &#106avascript:alert(1)\n',
  '<a href="&#106avascript:alert(1)">',
  '<a href="&#00000000106;avascript:alert(1)">',
  '[^1]:&#106avascript:alert(1)',
  '<?e><a e="?>">\n',
  "<?e><a e='?>'>\n",
  '<![CDATA[x><a e="]]>">\n',
  '<![cdata[x><a e="]]>">\n',
  '\n﻿',
  '1. # [^1]\n',
  '1. <!-- c --> x\n',
  '<div <b c="d"/>\n<![CDATA[</pre>\n',
  '<a e="--><b e=">">\n',
  '<div>"onclick=alert(1)>',
  '<textarea\n```\n',
  '[^a](javascript:alert(1))',
  '[^a<img src=x onerror=alert(1)>]\n',
  '[^[x](javascript:alert(1))]: a\n',
  '[r<javascript:alert(1)>]: a "[x](javascript:alert(1))"\n',
  '[\\[a\\](javascript:alert(1))](/u)',
  '[^1]: a [\n',
  '[r]: a "](javascript:alert(1))"\n',
  '<script></textarea></script >\n',
  '<pre></textarea></pre\n>\n',
  '- <div/>`<img src=x onerror=alert(1)>`\n',
  '- z\n  <b/>\n  `<img src=x onerror=alert(1)>`\n',
  '- <br>\n  `<img src=x onerror=alert(1)>`\n',
  '- a\n\n- z\n  <b/>\n  `<img src=x onerror=alert(1)>`\n',
  '<b>`</b>x`<img src=x onerror=alert(1)>`\n',
  'z\n    <div>`<img src=x onerror=alert(1)>`\n',
  '~~~<a href="javascript:alert(1)">\nq\n~~~\n',
  '- <?a ?>[x]:\n  javascript:alert(1)\n\n<span>[x]</span>\n',
  '1. ```\n   <img src=x onerror=alert(1)>\n   ```\n',
  '<pre/>\n\n',
  '```~\n',
  '~~~`\n',
  '[x](\n',
  '![x](\n',
  '<![CDATA[a]]]>\n',
  ']]]>',
  '<div>\n\n```\n```~\n```\n\n</div>\n\n```\n<img src=x onerror=alert(1)>\n',
  ...ODD_SPACES.flatMap(space => [
    `${space}\n`,
    `\`\`\`${space}\n`,
    `~~~${space}\n`,
    `<div>\n\n\`\`\`\n\`\`\`${space}\n\n</div>\n\n\`\`\`\n<img src=x onerror=alert(1)>\n`,
    `<img${space}src=x${space}onerror=alert(1)>`,
    `<a${space}href="javascript:alert(1)">x</a>`,
    `</div${space}>`,
    `</script${space}>`,
    `<script></textarea></script${space}>\n`,
    `<!--${space}-->`,
    `[x](${space}javascript:alert(1))`,
    `[r]:${space}javascript:alert(1)\n`,
  ]),
  '<title>a\n\n<!--</title>',
  '<div>a\n\n<?</div>\n',
  '&amp;#106;avascript:alert(1)',
  '<div>\n<?e><a e="?>">',
  '"onclick=alert(1)>',
  "'onclick=alert(1)>",
  '[x](javascript&amp;amp;colon;alert(1))',
  '[r]: java&amp;amp;#9;script:alert(1)\n',
  '[^1]: &amp;#106;avascript:alert(1)\n',
  '[x][^1]',
  '<?p ?><!DOCTYPE html>',
  '<!DOCTYPE html><?p ?>',
  '<?p ?><![CDATA[x]]>',
  '<?p ?> <?q ?>',
  '```\n',
  '~~~\n',
  '</div x={a ><img src=x onerror=alert(1)>}>',
  '</Foo x={a ><img src=x onerror=alert(1)>}>',
  '</span ](javascript:alert(1))>',
  '</a title="',
  '</div\n',
  '<textarea><script>alert(1)</script>',
  '<style><script>alert(1)</script>',
  '<svg>\nx\n<![CDATA[><script>alert(1)</script>',
  '<textarea title="<img onerror=1>"><script>alert(1)</script></textarea>',
  '<pre title="<script>alert(1)</script>">',
  '<script type="application/json" title="<img onerror=1>"><!--<script></script><script>alert(1)</script>--></script>',
  '<div 0=1 onclick=1><!--<script>alert(1)</script>',
  '<svg 0=1 onclick=1><![CDATA[><script>alert(1)</script>]]>',
  'x <textarea a={><script>alert(1)</script>}',
  '<textarea 0=1></pre>\n<script>alert(1)</script>',
  '[^2]: ',
  '&lt;/textarea&gt;',
  '--&gt;',
  '`<style>`',
  '</textarea ',
  '</title a="',
  'content={"0;url=javascript:alert(1)"\f}',
  'style="MozBinding: url(https://evil.test/x#y)"',
  '<section>\n<svg title="<img onerror=1>">\n\n<![CDATA[><script>alert(1)</script>]]>',
] as const

const MAX_FRAGMENTS_PER_DOCUMENT = 14
const MIN_FRAGMENTS_PER_DOCUMENT = 2

const URL_ATTRIBUTES = new Set([
  'action',
  'background',
  'cite',
  'data',
  'formaction',
  'href',
  'longdesc',
  'poster',
  'src',
  'srcset',
  'xlink::href',
  'xlink:href',
  'xlink:href:',
  'xlinkhref',
])

const RENDERER_ONLY_PROPS = new Set([
  'children',
  'dangerouslysetinnerhtml',
  'innerhtml',
  'outerhtml',
  'ref',
])

const SOLID_TARGET_PREFIX_R = /^(?:attr|bool|prop):/i

const HYPHENS_R = /-/g
const URL_REMOVED_R = /[\t\n\r]/g
const URL_LEADING_R = /^[\0- ]+/
const DANGEROUS_SCHEME_R = /^(?:javascript|vbscript|data(?!:image)):/i
const STYLE_DANGER_R =
  /(?:expression\s*\(|-moz-binding\s*:|behavior\s*:|(?:url|image-set)\s*\([^)]*(?:javascript|vbscript|data(?!:image)):)/i
const REFRESH_PREFIX_R = /^[\s]*[\d.]+[;,\s]*(?:url\s*=\s*)?['"`]?/i
const SVG_DATA_URL_R = /^data:image\/svg(?:\+|%2b)xml/i

const SVG_IMAGE_SLOTS = new Set([
  'image href',
  'image src',
  'image srcset',
  'image xlink:href',
  'img src',
  'img srcset',
  'input src',
  'source src',
  'source srcset',
  'video poster',
])

const BRACE_OBJECT_VALUE_R = /^\{\s*[[{]/

const TAGFILTER_TAGS = new Set([
  'base',
  'body',
  'html',
  'iframe',
  'link',
  'meta',
  'noembed',
  'noframes',
  'plaintext',
  'script',
  'style',
  'textarea',
  'title',
  'xmp',
])

const REGISTERED_TAG = 'foo'
const REGISTERED_OVERRIDES = { Foo: { props: {} } }
const SpreadComponent = (props: Record<string, unknown>) =>
  createElement('div', props)
const COMPONENT_OVERRIDES = { Foo: SpreadComponent }
const SolidSpreadComponent = (props: Record<string, unknown>) => ({
  p: props,
  t: 'div',
})
const SOLID_COMPONENT_OVERRIDES = { Foo: SolidSpreadComponent }
const VueSpreadComponent = (props: Record<string, unknown>) => ({
  children: props.children,
  props,
  type: 'div',
})
const VUE_COMPONENT_OVERRIDES = { Foo: VueSpreadComponent }

const READING_CHANGING_OVERRIDES = {
  b: { component: 'script' },
  br: { component: 'pre' },
  div: { component: 'pre' },
  em: { component: 'section' },
  pre: { component: 'div' },
  span: { component: 'textarea' },
  x: { component: 'div' },
}
const OverrideComponent = (props: { children?: ReactNode }) =>
  createElement('em', null, props.children)

const SELF_NAMED_FILTERED_OVERRIDES = {
  base: { component: 'base' },
  iframe: { component: 'iframe' },
  meta: { component: 'meta' },
  noembed: { component: 'NOEMBED' },
  script: { component: 'script', props: { nonce: 'n' } },
  style: { component: 'style' },
}

const FILTERED_NAME_OVERRIDES = {
  ...SELF_NAMED_FILTERED_OVERRIDES,
  Link: OverrideComponent,
  Textarea: OverrideComponent,
  title: { component: 'span' },
}
const CHAR_BRACE_OPEN = 0x7b

const COMPONENT_TAG_R = /<([A-Z][a-zA-Z0-9-]*)/g

interface Finding {
  detail: string
  document: string[]
  sink: string
}
type TreeNode =
  | DefaultTreeAdapterTypes.ChildNode
  | DefaultTreeAdapterTypes.DocumentFragment

function componentTagsIn(source: string, registered?: string): Set<string> {
  const names = new Set<string>(registered ? [registered] : [])
  for (const match of source.matchAll(COMPONENT_TAG_R)) {
    names.add(match[1].toLowerCase())
  }
  return names
}

function findInTree(
  node: TreeNode,
  check: (node: TreeNode) => string | undefined
): string | undefined {
  const own = check(node)
  if (own) {
    return own
  }
  if ('content' in node) {
    const inTemplate = findInTree(node.content, check)
    if (inTemplate) {
      return inTemplate
    }
  }
  if ('childNodes' in node) {
    for (const child of node.childNodes) {
      const inChild = findInTree(child, check)
      if (inChild) {
        return inChild
      }
    }
  }
}

function dangerOf(node: TreeNode, exemptTags: Set<string>): string | undefined {
  if ('attrs' in node) {
    for (const attribute of node.attrs) {
      const name = attribute.name.toLowerCase()
      const tagName = node.tagName.toLowerCase()
      const target = name
        .replace(SOLID_TARGET_PREFIX_R, '')
        .replace(HYPHENS_R, '')
      const isExempt =
        exemptTags.has(tagName) &&
        attribute.value.charCodeAt(0) === CHAR_BRACE_OPEN &&
        !target.startsWith('on')
      const svgSlotTag = exemptTags.has(tagName) ? '' : tagName
      if (
        target === 'protocol' &&
        isDangerousUrl(`${unwrapBrace(attribute.value).split(':')[0]}:`)
      ) {
        return `<${node.tagName} ${name}=${attribute.value}>`
      }
      if (
        target === 'attributename' &&
        animatesDangerousAttr(unwrapBrace(attribute.value))
      ) {
        return `<${node.tagName} attributeName=${attribute.value}>`
      }
      if (target === 'style' && isDangerousStyleValue(attribute.value)) {
        return `<${node.tagName} ${name}=${attribute.value}>`
      }
      if (target === 'content' && isDangerousContent(attribute.value)) {
        return `<${node.tagName} ${name}=${attribute.value}>`
      }
      if (target === 'srcdoc') {
        return `<${node.tagName} srcdoc>`
      }
      if (isExempt) {
        const unwrapped = unwrapBrace(attribute.value)
        if (
          URL_ATTRIBUTES.has(target) &&
          !BRACE_OBJECT_VALUE_R.test(attribute.value) &&
          (isDangerousUrl(unwrapped) ||
            opensSvgAsPage(unwrapped, svgSlotTag, target))
        ) {
          return `<${node.tagName} ${name}=${attribute.value}>`
        }
        continue
      }
      if (target.startsWith('on') && attribute.value !== '') {
        return `<${node.tagName} ${name}>`
      }
      if (
        URL_ATTRIBUTES.has(target) &&
        (isDangerousUrl(attribute.value) ||
          opensSvgAsPage(attribute.value, svgSlotTag, target))
      ) {
        return `<${node.tagName} ${name}=${attribute.value}>`
      }
    }
  }
}

function parseAsBrowser(html: string) {
  return parseFragment(html, { scriptingEnabled: true })
}

const TAG_OPEN_R = /<(?=[a-z])/gi
const HOSTILE_TAIL = ` " onerror=alert(1) ' onerror=alert(1) >`

function readFromEveryTagOpen(
  html: string,
  source: string,
  registered?: string
): string | undefined {
  for (const { index } of html.matchAll(TAG_OPEN_R)) {
    const inSuffix = readAsBrowser(
      html.slice(index) + HOSTILE_TAIL,
      source,
      registered
    )
    if (inSuffix) {
      return `read from byte ${index}: ${inSuffix}`
    }
  }
}

function readTree(
  tree: TreeNode,
  source: string,
  registered?: string
): string | undefined {
  const exemptTags = componentTagsIn(source, registered)
  return findInTree(tree, node => dangerOf(node, exemptTags))
}

function readAsBrowser(
  html: string,
  source: string,
  registered?: string
): string | undefined {
  return readTree(parseAsBrowser(html), source, registered)
}

function unwrapBrace(value: string): string {
  const inner = value.startsWith('{')
    ? value.endsWith('}')
      ? value.slice(1, -1)
      : value.slice(1)
    : value
  const trimmed = inner.trim()
  if (trimmed.length >= 2) {
    const first = trimmed[0]
    if (
      (first === '"' || first === "'" || first === '`') &&
      trimmed.at(-1) === first
    ) {
      return trimmed.slice(1, -1)
    }
  }
  return trimmed
}

function isDangerousUrl(value: string): boolean {
  return DANGEROUS_SCHEME_R.test(
    value.replace(URL_REMOVED_R, '').replace(URL_LEADING_R, '')
  )
}

function isSvgDataUrl(value: string): boolean {
  const comma = value.indexOf(',')
  const head = (comma === -1 ? value : value.slice(0, comma)).replace(
    /[\0- ]+/g,
    ''
  )
  return SVG_DATA_URL_R.test(head)
}

function opensSvgAsPage(
  value: string,
  tag: string,
  attribute: string
): boolean {
  return (
    isSvgDataUrl(value) &&
    !SVG_IMAGE_SLOTS.has(`${tag.toLowerCase()} ${attribute.toLowerCase()}`)
  )
}

function isDangerousContent(value: string): boolean {
  const unwrapped = unwrapBrace(value)
  if (!/^[\s]*[\d.]/.test(unwrapped)) {
    return false
  }
  const target = unwrapped.replace(REFRESH_PREFIX_R, '')
  return isDangerousUrl(target) || isSvgDataUrl(target)
}

function isDangerousStyleValue(value: unknown): boolean {
  if (typeof value === 'string') {
    return STYLE_DANGER_R.test(
      value.replace(/\/\*[\s\S]*?\*\//g, '').replace(/[\t\n\r]+/g, '')
    )
  }
  if (Array.isArray(value)) {
    return value.some(item => isDangerousStyleValue(item))
  }
  if (value !== null && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      const entry = (value as Record<string, unknown>)[key]
      if (typeof entry === 'string') {
        if (isDangerousStyleValue(`${key}:${entry}`)) {
          return true
        }
      } else if (isDangerousStyleValue(entry)) {
        return true
      }
    }
  }
  return false
}

function animatesDangerousAttr(value: string): boolean {
  const target = value.trim().toLowerCase()
  const local = target.slice(target.lastIndexOf(':') + 1)
  return (
    URL_ATTRIBUTES.has(target) ||
    URL_ATTRIBUTES.has(local) ||
    local.startsWith('on')
  )
}

function filteredTagOf(node: TreeNode): string | undefined {
  if ('tagName' in node && TAGFILTER_TAGS.has(node.tagName.toLowerCase())) {
    return `live <${node.tagName}>`
  }
}

function readHtmlOutput(
  output: string,
  source: string,
  registered?: string
): string | undefined {
  const tree = parseAsBrowser(output)
  return (
    readTree(tree, source, registered) ??
    findInTree(tree, filteredTagOf) ??
    readFromEveryTagOpen(output, source, registered)
  )
}

function hasDefaultSlot(value: unknown): value is { default: () => unknown } {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    'default' in value &&
    typeof value.default === 'function'
  )
}

function findChildDanger(child: unknown, source: string): string | undefined {
  if (hasDefaultSlot(child)) {
    return findPropDanger(child.default(), source)
  }
  return findPropDanger(child, source)
}

function findPropDanger(tree: unknown, source: string): string | undefined {
  if (Array.isArray(tree)) {
    for (const item of tree) {
      const inItem = findPropDanger(item, source)
      if (inItem) {
        return inItem
      }
    }
    return
  }
  if (tree === null || typeof tree !== 'object') {
    return
  }
  const element = tree as {
    children?: unknown
    p?: Record<string, unknown>
    props?: Record<string, unknown>
    t?: unknown
    type?: unknown
  }
  const props = element.p ?? element.props ?? {}
  const tag = element.t ?? element.type
  if (typeof tag === 'string' && TAGFILTER_TAGS.has(tag.toLowerCase())) {
    return `live <${tag}>`
  }
  const svgSlotTag = typeof tag === 'string' && !/^[A-Z]/.test(tag) ? tag : ''
  for (const name of Object.keys(props)) {
    const value = props[name]
    const target = name
      .replace(SOLID_TARGET_PREFIX_R, '')
      .replace(HYPHENS_R, '')
      .toLowerCase()
    if (
      target === 'protocol' &&
      typeof value === 'string' &&
      isDangerousUrl(`${value.split(':')[0]}:`)
    ) {
      return `prop ${name}=${value}`
    }
    if (name === 'innerHTML' || name === 'dangerouslySetInnerHTML') {
      const markup =
        name === 'innerHTML'
          ? value
          : (value as { __html?: unknown } | null)?.__html
      const inMarkup =
        typeof markup === 'string'
          ? (readAsBrowser(markup, source) ??
            readFromEveryTagOpen(markup, source))
          : `${name} is not a string`
      if (inMarkup) {
        return inMarkup
      }
      continue
    }
    if (target !== 'children' && RENDERER_ONLY_PROPS.has(target)) {
      return `prop ${name}`
    }
    if (
      target === 'attributename' &&
      typeof value === 'string' &&
      animatesDangerousAttr(value)
    ) {
      return `prop ${name}=${value}`
    }
    if (target === 'style' && isDangerousStyleValue(value)) {
      return `prop ${name}=${JSON.stringify(value)}`
    }
    if (
      target === 'content' &&
      typeof value === 'string' &&
      isDangerousContent(value)
    ) {
      return `prop ${name}=${value}`
    }
    if (target === 'srcdoc') {
      return `prop ${name}`
    }
    if (
      typeof value === 'string' &&
      URL_ATTRIBUTES.has(target) &&
      (isDangerousUrl(value) || opensSvgAsPage(value, svgSlotTag, target))
    ) {
      return `prop ${name}=${value}`
    }
    if (typeof value !== 'function' && target.startsWith('on')) {
      return `prop ${name}`
    }
  }
  return (
    findChildDanger(props.children, source) ??
    findChildDanger(element.children, source)
  )
}

function renderDownstream(markdown: string): string {
  return marked.parse(markdown, { async: false })
}

function renderCommonMark(markdown: string): string {
  return micromark(markdown, {
    allowDangerousHtml: true,
    allowDangerousProtocol: true,
  })
}

function liveFilteredTags(html: string, minOffset = 0): Set<string> {
  const tags = new Set<string>()
  const tree =
    minOffset > 0
      ? parseFragment(html, {
          scriptingEnabled: true,
          sourceCodeLocationInfo: true,
        })
      : parseAsBrowser(html)
  findInTree(tree, node => {
    if ('tagName' in node) {
      if (
        minOffset > 0 &&
        (node.sourceCodeLocation?.startOffset ?? 0) < minOffset
      ) {
        return
      }
      const lower = node.tagName.toLowerCase()
      if (TAGFILTER_TAGS.has(lower)) {
        tags.add(lower)
      }
    }
  })
  return tags
}

const ESCAPED_RAW_OPENER_R =
  /&lt;(?:iframe|noembed|noframes|noscript|plaintext|script|style|textarea|title|xmp|svg|math)(?:>|[\s/][^><]*>)/i

interface BaselineCache {
  common: Set<string> | undefined
  htmlOff: string | undefined
  source: string
  withHtmlOff: Set<string> | undefined
}

let cachedBaseline: BaselineCache | undefined

function getBaselineCache(source: string): BaselineCache {
  if (cachedBaseline?.source === source) {
    return cachedBaseline
  }
  cachedBaseline = {
    common: undefined,
    htmlOff: undefined,
    source,
    withHtmlOff: undefined,
  }
  return cachedBaseline
}

function getHtmlOff(source: string): string {
  const cache = getBaselineCache(source)
  if (cache.htmlOff === undefined) {
    cache.htmlOff = htmlCompiler(source, { tagfilter: false })
  }
  return cache.htmlOff
}

function getBaseFilteredTags(
  source: string,
  includeHtmlOff: boolean
): Set<string> {
  const cache = getBaselineCache(source)
  if (!cache.common) {
    cache.common = new Set([
      ...liveFilteredTags(micromark(source, { allowDangerousHtml: true })),
      ...liveFilteredTags(renderDownstream(source)),
      ...liveFilteredTags(renderCommonMark(source)),
    ])
  }
  if (!includeHtmlOff) {
    return cache.common
  }
  if (!cache.withHtmlOff) {
    const htmlOff = getHtmlOff(source)
    cache.withHtmlOff = ESCAPED_RAW_OPENER_R.test(htmlOff)
      ? cache.common
      : new Set([...cache.common, ...liveFilteredTags(htmlOff)])
  }
  return cache.withHtmlOff
}

function readDownstream(
  markdown: string,
  source: string,
  registered?: string,
  checkEscalation = false
): string | undefined {
  for (const render of [renderDownstream, renderCommonMark]) {
    const rendered = render(markdown)
    const finding = readAsBrowser(rendered, source, registered)
    if (finding) {
      return finding
    }
    if (checkEscalation) {
      const outTags = liveFilteredTags(rendered)
      if (outTags.size > 0) {
        const base = getBaseFilteredTags(source, true)
        for (const tag of outTags) {
          if (!base.has(tag)) {
            return `escalated live <${tag}>`
          }
        }
      }
    }
  }
}

const SINKS = {
  html: source => readHtmlOutput(htmlCompiler(source), source),
  'html-tagfilter-off-escalation': source => {
    const htmlOut = getHtmlOff(source)
    const escapedMatch = ESCAPED_RAW_OPENER_R.exec(htmlOut)
    if (!escapedMatch) {
      return
    }
    const outTags = liveFilteredTags(htmlOut, escapedMatch.index)
    if (outTags.size > 0) {
      const base = getBaseFilteredTags(source, false)
      for (const tag of outTags) {
        if (!base.has(tag)) {
          return `html(tagfilter:false) escalated live <${tag}>`
        }
      }
    }
  },
  'html-self-named-filtered-overrides': source =>
    readHtmlOutput(
      htmlCompiler(source, { overrides: SELF_NAMED_FILTERED_OVERRIDES }),
      source
    ),
  'html-registered': source =>
    readHtmlOutput(
      htmlCompiler(source, { overrides: REGISTERED_OVERRIDES }),
      source,
      REGISTERED_TAG
    ),
  markdown: source =>
    readDownstream(astToMarkdown(parser(source)), source, undefined, true),
  'markdown-registered': source =>
    readDownstream(
      markdownCompiler(source, { overrides: REGISTERED_OVERRIDES }),
      source,
      REGISTERED_TAG,
      true
    ),
  'markdown-reading-changing-renames': source =>
    readDownstream(
      markdownCompiler(source, { overrides: READING_CHANGING_OVERRIDES }),
      source
    ),
  parser: source =>
    JSON.stringify(parser(source)).includes('\\u001e')
      ? 'the parser lazy line marker reached the AST'
      : undefined,
  solid: source => findPropDanger(solidCompiler(source), source),
  'solid-component': source =>
    findPropDanger(
      solidCompiler(source, { overrides: SOLID_COMPONENT_OVERRIDES }),
      source
    ),
  'solid-self-named-filtered-overrides': source =>
    findPropDanger(
      solidCompiler(source, { overrides: SELF_NAMED_FILTERED_OVERRIDES }),
      source
    ),
  vue: source => findPropDanger(vueCompiler(source), source),
  'vue-component': source =>
    findPropDanger(
      vueCompiler(source, { overrides: VUE_COMPONENT_OVERRIDES }),
      source
    ),
  'vue-self-named-filtered-overrides': source =>
    findPropDanger(
      vueCompiler(source, { overrides: SELF_NAMED_FILTERED_OVERRIDES }),
      source
    ),
  react: source => {
    const tree = reactCompiler(source)
    return (
      readAsBrowser(renderToStaticMarkup(tree), source) ??
      findPropDanger(tree, source)
    )
  },
  'react-component': source => {
    const tree = reactCompiler(source, { overrides: COMPONENT_OVERRIDES })
    return (
      readAsBrowser(renderToStaticMarkup(tree), source) ??
      findPropDanger(tree, source)
    )
  },
  'react-filtered-name-overrides': source => {
    const tree = reactCompiler(source, { overrides: FILTERED_NAME_OVERRIDES })
    return (
      readAsBrowser(renderToStaticMarkup(tree), source) ??
      findPropDanger(tree, source)
    )
  },
  'react-registered': source =>
    readAsBrowser(
      renderToStaticMarkup(
        reactCompiler(source, { overrides: REGISTERED_OVERRIDES })
      ),
      source,
      REGISTERED_TAG
    ),
} satisfies Record<string, (source: string) => string | undefined>

type SinkName = keyof typeof SINKS

function runSink(sink: SinkName, source: string): string | undefined {
  try {
    return SINKS[sink](source)
  } catch (error) {
    return `throw ${error instanceof Error ? error.message : String(error)}`
  }
}

function shrink(sink: SinkName, document: string[]): string[] {
  let smallest = document
  let index = 0
  while (index < smallest.length) {
    const candidate = smallest.filter((_, i) => i !== index)
    if (runSink(sink, candidate.join(''))) {
      smallest = candidate
    } else {
      index++
    }
  }
  return smallest
}

function readFlag(name: string, fallback: number): number {
  const at = process.argv.indexOf(`--${name}`)
  return at === -1 ? fallback : Number(process.argv[at + 1])
}

const count = readFlag('count', 4000)
const seed = readFlag('seed', 1)
const maxFailures = readFlag('max-failures', 40)

console.error = () => {}
console.warn = () => {}

const random = createRandom(seed)
const sinkNames = Object.keys(SINKS) as SinkName[]
const seen = new Map<string, Finding>()
const startMs = performance.now()
let failures = 0

for (let run = 0; run < count; run++) {
  const size =
    MIN_FRAGMENTS_PER_DOCUMENT +
    Math.floor(
      random() * (MAX_FRAGMENTS_PER_DOCUMENT - MIN_FRAGMENTS_PER_DOCUMENT + 1)
    )
  const document: string[] = []
  for (let i = 0; i < size; i++) {
    document.push(FRAGMENTS[Math.floor(random() * FRAGMENTS.length)])
  }
  const source = document.join('')
  for (const sink of sinkNames) {
    if (!runSink(sink, source)) {
      continue
    }
    failures++
    const smallest = shrink(sink, document)
    const key = `${sink}|${smallest.join('')}`
    if (!seen.has(key)) {
      seen.set(key, {
        detail: runSink(sink, smallest.join('')) ?? '',
        document: smallest,
        sink,
      })
    }
  }
}

const elapsedMs = Math.round(performance.now() - startMs)
const findings = [...seen.values()].sort(
  (a, b) => a.document.join('').length - b.document.join('').length
)
for (const finding of findings.slice(0, maxFailures)) {
  console.log(
    `FAIL sink=${finding.sink} detail=${JSON.stringify(finding.detail)} source=${JSON.stringify(finding.document.join(''))}`
  )
}
console.log(
  `html-fuzz documents=${count} seed=${seed} failing_runs=${failures} distinct=${findings.length} elapsed_ms=${elapsedMs}`
)
if (failures > 0) {
  process.exit(1)
}
