import { $ } from './constants.ts'
import * as parse from './parse.ts'
import { type MarkdownToJSX, RuleType } from './types.ts'
import * as util from './utils.ts'

var hasKeys = util.hasKeys

export { parser } from './parse.ts'
export { type MarkdownToJSX, RuleType } from './types.ts'
export { sanitizer, slugify } from './utils.ts'

var _escapeRe = /[&<>"]/

function escapeHtml(text: string): string {
  if (!text) {
    return text
  }
  var i = text.search(_escapeRe)
  if (i === -1) {
    return text
  }
  var result = text.slice(0, i)
  var last = i
  var len = text.length
  while (i < len) {
    var code = text.charCodeAt(i)
    if (code <= 62) {
      var entity =
        code === $.CHAR_AMPERSAND
          ? '&amp;'
          : code === $.CHAR_LT
            ? '&lt;'
            : code === $.CHAR_GT
              ? '&gt;'
              : code === $.CHAR_DOUBLE_QUOTE
                ? '&quot;'
                : ''
      if (entity) {
        result = `${result}${text.slice(last, i)}${entity}`
        last = i + 1
      }
    }
    i++
  }
  if (last < len) {
    result += text.slice(last)
  }
  return result
}

function escapeHtmlAttr(value: string): string {
  if (value.search(_escapeRe) === -1) {
    return value
  }

  return value
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/&(?!([a-zA-Z0-9]+|#[0-9]+|#x[0-9a-fA-F]+);)/g, '&amp;')
}

function formatAttributes(attrs: Record<string, unknown>): string {
  var result = ''
  for (var key in attrs) {
    var value = attrs[key]
    if (value === undefined || value === null) {
      continue
    }
    if (value === true) {
      result += ` ${key}`
    } else if (value === '') {
      result += ` ${key}=""`
    } else if (key === 'style' && typeof value === 'object') {
      var styleStr = ''
      var styleFirst = true
      for (var styleKey in value) {
        var styleValue: unknown = Reflect.get(value, styleKey)
        if (styleValue != null) {
          if (styleFirst) {
            styleFirst = false
          } else {
            styleStr += '; '
          }
          var cssKey = ''
          for (var i = 0; i < styleKey.length; i++) {
            var code = styleKey.charCodeAt(i)
            if (code >= $.CHAR_A && code <= $.CHAR_Z) {
              cssKey += `-${String.fromCharCode(code + $.CHAR_CASE_OFFSET)}`
            } else {
              cssKey += styleKey[i]
            }
          }
          styleStr += `${cssKey}: ${styleValue}`
        }
      }
      if (styleStr) {
        result += ` style="${escapeHtmlAttr(styleStr)}"`
      }
    } else if (typeof value === 'string') {
      result += ` ${key}="${escapeHtmlAttr(value)}"`
    } else if (typeof value === 'number') {
      result += ` ${key}="${value}"`
    }
  }
  return result
}

function _withoutChildren(
  attrs: Record<string, unknown> | undefined
): Record<string, unknown> | undefined {
  if (attrs === undefined || attrs.children === undefined) {
    return attrs
  }
  var rest: Record<string, unknown> = {}
  for (var key in attrs) {
    if (key !== 'children') {
      rest[key] = attrs[key]
    }
  }
  return rest
}

function _selfClosingWithChildren(
  node: MarkdownToJSX.HTMLSelfClosingNode,
  attrs: Record<string, unknown>,
  defaultTag: string,
  tag: string,
  ctx: _Ctx
): string {
  var text = util.childrenAttrContent(attrs.children, null)
  var open = attrs === node.attrs ? node._rawOpen : undefined
  if (open && text === undefined) {
    return ctx.tagfilter ? util.applyTagFilterToText(open) : open
  }
  var overrideProps = ctx.hasOverrides
    ? util.getOverrideProps(defaultTag, ctx.overrides)
    : _emptyObj
  var attrsStr: string
  if (open) {
    var raw = util.rawOpenTagAttrs(open, defaultTag.length)
    if (ctx.tagfilter) {
      raw = util.applyTagFilterToText(raw)
    }
    attrsStr = util.prefixRawAttrs(raw) + formatAttributes(overrideProps)
  } else {
    attrsStr = formatAttributes(
      _mergeAttrs(
        _withoutChildren(util.withoutHandlerSource(attrs)),
        overrideProps
      )
    )
  }
  if (text === undefined) {
    return `<${tag}${attrsStr} />`
  }
  return util.isVoidElement(tag)
    ? `<${tag}${attrsStr}>`
    : `<${tag}${attrsStr}>${escapeHtml(text)}</${tag}>`
}

/**
 * Override configuration for HTML tags or custom components in HTML output
 */
export type HTMLOverride =
  | {
      component?: string
      props?: Record<string, string | number | boolean>
    }
  | string

/**
 * Map of HTML tags and custom components to their override configurations
 */
export type HTMLOverrides = {
  [tag in MarkdownToJSX.HTMLTags]?: HTMLOverride
} & {
  [customComponent: string]: HTMLOverride
}

/**
 * HTML compiler options
 */
export type HTMLOptions = Omit<
  MarkdownToJSX.Options,
  'createElement' | 'wrapperProps' | 'overrides' | 'renderRule'
> & {
  /** Reference definitions for link resolution */
  refs?: { [key: string]: { target: string; title: string | undefined } }
  /** Custom rendering function for AST rules */
  renderRule?: (
    next: () => string,
    node: MarkdownToJSX.ASTNode,
    renderChildren: (children: MarkdownToJSX.ASTNode[]) => string,
    state: MarkdownToJSX.State
  ) => string
  /** Override configurations for HTML tags */
  overrides?: HTMLOverrides
  /** Props for wrapper element */
  wrapperProps?: Record<string, string | number | boolean>
  /** Internal flag for wrapper auto-detection */
  wrapperWasAutoSet?: boolean
}

interface _Ctx {
  depth: number
  sanitize: (url: string, tag: string, attr: string) => string | null
  slug: (input: string, defaultFn: typeof util.slugify) => string
  refs: { [key: string]: { target: string; title: string | undefined } }
  overrides: HTMLOverrides
  hasOverrides: boolean
  preserveFrontmatter: boolean
  tagfilter: boolean
  forceInline: boolean
  renderRule?: HTMLOptions['renderRule']
}

var _emptyObj: Record<string, unknown> = {}

function screenFilteredBody(text: string): string {
  return parse.stripDangerousHtml(text, true)
}

function shouldSkipNode(
  node: MarkdownToJSX.ASTNode,
  preserveFrontmatter: boolean
): boolean {
  return (
    node.type === RuleType.footnote ||
    node.type === RuleType.ref ||
    (node.type === RuleType.frontmatter && !preserveFrontmatter)
  )
}

function _mergeAttrs(
  base: Record<string, unknown> | undefined,
  overrideProps: Record<string, unknown>
): Record<string, unknown> {
  if (!hasKeys(overrideProps)) {
    return base || _emptyObj
  }
  var merged = base ? { ...base } : {}
  for (var key in overrideProps) {
    merged[key] = overrideProps[key]
  }
  return merged
}

function _renderTag(
  defaultTag: string,
  children: string,
  ctx: _Ctx,
  attrs?: Record<string, unknown>
): string {
  if (!ctx.hasOverrides) {
    if (!(attrs && hasKeys(attrs))) {
      return `<${defaultTag}>${children}</${defaultTag}>`
    }
    return (
      '<' +
      defaultTag +
      formatAttributes(attrs) +
      '>' +
      children +
      '</' +
      defaultTag +
      '>'
    )
  }
  var tag = util.getTag(defaultTag, ctx.overrides)
  var overrideProps = util.getOverrideProps(defaultTag, ctx.overrides)
  if (!(attrs && hasKeys(attrs))) {
    return (
      '<' +
      tag +
      formatAttributes(overrideProps) +
      '>' +
      children +
      '</' +
      tag +
      '>'
    )
  }
  var finalAttrs: Record<string, unknown> = { ...overrideProps }
  for (var aKey in attrs) {
    finalAttrs[aKey] = attrs[aKey]
  }
  return `<${tag}${formatAttributes(finalAttrs)}>${children}</${tag}>`
}

function _overflowText(nodes: MarkdownToJSX.ASTNode[]): string {
  var result = ''
  for (var i = 0; i < nodes.length; i++) {
    var node = nodes[i]
    if ('text' in node && node.text) {
      result += escapeHtml(node.text)
    }
  }
  return result
}

function _renderChildren(nodes: MarkdownToJSX.ASTNode[], ctx: _Ctx): string {
  var depth = ctx.depth
  if (depth >= $.MAX_RENDER_DEPTH) {
    return _overflowText(nodes)
  }
  ctx.depth = depth + 1
  var result = ''
  if (ctx.renderRule) {
    for (var i = 0; i < nodes.length; i++) {
      result += _renderNodeEntry(nodes[i], { key: i }, ctx)
    }
  } else {
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i]
      if (node.type === RuleType.text) {
        if (node.text) {
          result += escapeHtml(node.text)
        }
      } else {
        result += _renderNode(node, ctx)
      }
    }
  }
  ctx.depth = depth
  return result
}

function _renderNodeEntry(
  node: MarkdownToJSX.ASTNode,
  state: MarkdownToJSX.State,
  ctx: _Ctx
): string {
  if (ctx.renderRule) {
    return ctx.renderRule(
      () => {
        if (
          node.type === RuleType.refCollection ||
          shouldSkipNode(node, ctx.preserveFrontmatter)
        ) {
          return ''
        }
        return _renderNode(node, ctx)
      },
      node,
      (children: MarkdownToJSX.ASTNode[]) => _renderChildren(children, ctx),
      state
    )
  }

  if (
    node.type === RuleType.refCollection ||
    shouldSkipNode(node, ctx.preserveFrontmatter)
  ) {
    return ''
  }

  return _renderNode(node, ctx)
}

function _renderNode(node: MarkdownToJSX.ASTNode, ctx: _Ctx): string {
  switch (node.type) {
    case RuleType.blockQuote: {
      var children = node.children ? _renderChildren(node.children, ctx) : ''
      if (node.alert) {
        children = `<header>${escapeHtml(node.alert)}</header>${children}`
        return _renderTag('blockquote', children, ctx, {
          class:
            'markdown-alert-' +
            ctx.slug(node.alert.toLowerCase(), util.slugify),
        })
      }
      return _renderTag('blockquote', children, ctx)
    }

    case RuleType.breakLine: {
      return '<br />\n'
    }
    case RuleType.breakThematic: {
      return '<hr />'
    }

    case RuleType.frontmatter: {
      return `<pre>${escapeHtml(node.text)}</pre>`
    }

    case RuleType.codeBlock: {
      var codeAttrs: Record<string, unknown> =
        util.withoutHandlerSource(node.attrs) || {}
      if (node.lang) {
        codeAttrs = { ...codeAttrs }
        var decodedLang = util.decodeEntityReferences(node.lang)
        var existingClass =
          (codeAttrs.class as string) || (codeAttrs.className as string) || ''
        codeAttrs.class = existingClass
          ? `${existingClass} language-${decodedLang}`
          : `language-${decodedLang}`
        codeAttrs.className = undefined
      }
      var codeAttrStr = formatAttributes(codeAttrs)
      var codeText = node.text || ''
      return (
        '<pre><code' +
        codeAttrStr +
        '>' +
        escapeHtml(codeText) +
        '</code></pre>'
      )
    }

    case RuleType.codeInline: {
      return `<code>${escapeHtml(node.text || '')}</code>`
    }

    case RuleType.footnoteReference: {
      var href = ctx.sanitize(node.target || '', 'a', 'href') || ''
      var text = escapeHtml(node.text || '')
      return `<a href="${escapeHtml(href)}"><sup>${text}</sup></a>`
    }

    case RuleType.gfmTask: {
      return (
        '<input' +
        (node.completed ? ' checked=""' : '') +
        ' disabled="" type="checkbox">'
      )
    }

    case RuleType.heading: {
      var level = node.level || 1
      var headingId = util.headingId(node.id)
      var headingAttrs = headingId ? { id: headingId } : undefined
      return _renderTag(
        `h${level}`,
        node.children ? _renderChildren(node.children, ctx) : '',
        ctx,
        headingAttrs
      )
    }

    case RuleType.htmlComment: {
      var markup = node.raw
        ? node.text
        : node._endsWithGT
          ? `<!--${node.text}>`
          : `<!--${node.text}-->`
      return ctx.tagfilter ? util.applyTagFilterToText(markup) : markup
    }

    case RuleType.htmlBlock: {
      var htmlNode = node
      var defaultTag = htmlNode.tag || 'div'
      var tag = ctx.hasOverrides
        ? util.getTag(defaultTag, ctx.overrides)
        : defaultTag
      var overrideProps = ctx.hasOverrides
        ? util.getOverrideProps(defaultTag, ctx.overrides)
        : _emptyObj
      var screenedAttrs = ctx.hasOverrides
        ? util.screenOverriddenSvgAttrs(
            htmlNode.attrs,
            defaultTag,
            ctx.overrides
          )
        : htmlNode.attrs
      var attrsStr: string
      if (
        htmlNode._rawAttrs === undefined ||
        screenedAttrs !== htmlNode.attrs
      ) {
        attrsStr = formatAttributes(
          _mergeAttrs(
            _withoutChildren(util.withoutHandlerSource(screenedAttrs)),
            overrideProps
          )
        )
      } else {
        var rawAttrsValue = ctx.tagfilter
          ? util.applyTagFilterToText(htmlNode._rawAttrs)
          : htmlNode._rawAttrs
        attrsStr =
          util.prefixRawAttrs(rawAttrsValue) + formatAttributes(overrideProps)
      }
      if (
        ctx.tagfilter &&
        util.shouldFilterTag(defaultTag) &&
        !util.isRenamedTag(defaultTag, tag)
      ) {
        var filtered = util.getFilteredTagEmit(htmlNode, screenFilteredBody)
        if (filtered.kind === 'literal') {
          return util.applyTagFilterToText(filtered.literal)
        }
        return (
          util.applyTagFilterToText(filtered.open) +
          (htmlNode.children ? _renderChildren(htmlNode.children, ctx) : '') +
          util.applyTagFilterToText(filtered.close)
        )
      }
      var rawOuter = htmlNode._rawOuter
      if (htmlNode._isClosingTag && htmlNode._rawBody) {
        var closerTrailing = ctx.tagfilter
          ? util.applyTagFilterToText(htmlNode._rawBody)
          : htmlNode._rawBody
        return `</${tag}>${closerTrailing}`
      }
      var hasRawContent =
        rawOuter === undefined && (htmlNode._rawBody || htmlNode._rawClose)
      if (
        htmlNode._verbatim &&
        !hasRawContent &&
        htmlNode.attrs !== undefined &&
        htmlNode.attrs.children !== undefined
      ) {
        var verbatimAttrText = util.childrenAttrContent(
          htmlNode.attrs.children,
          [htmlNode.children, htmlNode.text]
        )
        if (verbatimAttrText !== undefined) {
          return util.isVoidElement(tag)
            ? `<${tag}${attrsStr}>`
            : `<${tag}${attrsStr}>${escapeHtml(verbatimAttrText)}</${tag}>`
        }
      }
      if (htmlNode._verbatim && rawOuter !== undefined) {
        return ctx.tagfilter ? util.applyTagFilterToText(rawOuter) : rawOuter
      }
      if (htmlNode._verbatim && !htmlNode._isClosingTag) {
        var tagLower = tag.toLowerCase()
        var isType1Block =
          parse.isType1Block(tagLower) ||
          parse.isType1Block(defaultTag.toLowerCase())
        if (isType1Block) {
          if (util.isRenamedTag(defaultTag, tag) && htmlNode._rawClose) {
            var type1TrailingText = parse.textAfterRawCloser(htmlNode._rawClose)
            return (
              `<${tag}${attrsStr}>` +
              (ctx.tagfilter
                ? util.applyTagFilterToText(htmlNode._rawBody || '')
                : htmlNode._rawBody || '') +
              (util.isVoidElement(tag) ? '' : `</${tag}>`) +
              (ctx.tagfilter
                ? util.applyTagFilterToText(type1TrailingText)
                : type1TrailingText)
            )
          }
          var type1WrittenContent =
            (htmlNode._rawBody || '') + (htmlNode._rawClose || '')
          return (
            `<${tag}${attrsStr}>` +
            (ctx.tagfilter
              ? util.applyTagFilterToText(type1WrittenContent)
              : type1WrittenContent) +
            (htmlNode._rawClose ? '' : `</${tag}>`)
          )
        }
        var bodyAndClose =
          (htmlNode._rawBody || '') + (htmlNode._rawClose || '')
        var textContent = ctx.tagfilter
          ? util.applyTagFilterToText(bodyAndClose)
          : bodyAndClose
        if (htmlNode._emitOwnClose) {
          var ownCloseIdx67 = textContent.indexOf(`</${tagLower}>`)
          var body67 =
            ownCloseIdx67 === -1
              ? textContent
              : screenFilteredBody(textContent.slice(0, ownCloseIdx67))
          return `<${tag}${attrsStr}>${body67}</${tag}>`
        }
        var trimmedStart = 0
        while (
          trimmedStart < textContent.length &&
          textContent.charCodeAt(trimmedStart) === $.CHAR_SPACE
        ) {
          trimmedStart++
        }
        return (
          '<' +
          tag +
          attrsStr +
          '>' +
          (trimmedStart > 0
            ? textContent.slice(trimmedStart)
            : (htmlNode._rawBody || '').trim()
              ? textContent
              : '')
        )
      }
      if (htmlNode._rawBody) {
        var nonVerbatimContent = ctx.tagfilter
          ? util.applyTagFilterToText(htmlNode._rawBody)
          : htmlNode._rawBody
        return `<${tag}${attrsStr}>${nonVerbatimContent}</${tag}>`
      }
      if (util.isVoidElement(tag)) {
        return `<${tag}${attrsStr}>`
      }
      var children = htmlNode.children
        ? _renderChildren(htmlNode.children, ctx)
        : ''
      if (htmlNode._isClosingTag) {
        return `</${tag}>${children}`
      }
      if (
        htmlNode.attrs !== undefined &&
        htmlNode.attrs.children !== undefined
      ) {
        var attrChildren = util.childrenAttrContent(
          htmlNode.attrs.children,
          children
        )
        if (attrChildren !== undefined) {
          children = escapeHtml(attrChildren)
        }
      }
      if (!htmlNode._verbatim) {
        return `<${tag}${attrsStr}>${children}</${tag}>`
      }
      for (var hci = 0; hci < children.length; hci++) {
        var hcc = children.charCodeAt(hci)
        if (
          hcc !== $.CHAR_SPACE &&
          hcc !== $.CHAR_TAB &&
          hcc !== $.CHAR_NEWLINE &&
          hcc !== $.CHAR_CR
        ) {
          return `<${tag}${attrsStr}>${children}</${tag}>`
        }
      }
      return `<${tag}${attrsStr}>${children}`
    }

    case RuleType.htmlSelfClosing: {
      var scNode = node
      var scDefaultTag = scNode.tag || 'div'
      var scTag = ctx.hasOverrides
        ? util.getTag(scDefaultTag, ctx.overrides)
        : scDefaultTag
      if (
        ctx.tagfilter &&
        util.shouldFilterTag(scDefaultTag) &&
        !util.isRenamedTag(scDefaultTag, scTag)
      ) {
        var filteredSc = util.getFilteredTagEmit(scNode)
        return util.applyTagFilterToText(
          filteredSc.kind === 'literal'
            ? filteredSc.literal
            : filteredSc.open + (filteredSc.close || '')
        )
      }
      if (scNode._isClosingTag) {
        return scNode._rawClose || `</${scTag}>`
      }
      var scScreenedAttrs = ctx.hasOverrides
        ? util.screenOverriddenSvgAttrs(
            scNode.attrs,
            scDefaultTag,
            ctx.overrides
          )
        : scNode.attrs
      if (
        scScreenedAttrs !== undefined &&
        scScreenedAttrs.children !== undefined
      ) {
        return _selfClosingWithChildren(
          scNode,
          scScreenedAttrs,
          scDefaultTag,
          scTag,
          ctx
        )
      }
      var isRenamedFilteredTag =
        ctx.tagfilter &&
        util.shouldFilterTag(scDefaultTag) &&
        util.isRenamedTag(scDefaultTag, scTag)
      if (
        scNode._rawOpen &&
        !isRenamedFilteredTag &&
        scScreenedAttrs === scNode.attrs
      ) {
        return ctx.tagfilter
          ? util.applyTagFilterToText(scNode._rawOpen)
          : scNode._rawOpen
      }
      var scOverrideProps = ctx.hasOverrides
        ? util.getOverrideProps(scDefaultTag, ctx.overrides)
        : _emptyObj
      var scMergedAttrs = _mergeAttrs(
        util.withoutHandlerSource(scScreenedAttrs),
        scOverrideProps
      )
      var scAttrsStr = formatAttributes(scMergedAttrs)
      return isRenamedFilteredTag && !util.isVoidElement(scTag)
        ? `<${scTag}${scAttrsStr}></${scTag}>`
        : `<${scTag}${scAttrsStr} />`
    }

    case RuleType.image: {
      var imgTag = ctx.hasOverrides ? util.getTag('img', ctx.overrides) : 'img'
      var imgOverrideProps = ctx.hasOverrides
        ? util.getOverrideProps('img', ctx.overrides)
        : _emptyObj
      var src =
        util.sanitizeAndEncodeUrlTarget(
          node.target || '',
          ctx.sanitize,
          util.svgSlotTag('img', ctx.overrides),
          'src'
        ) || ''
      var imgAttrs: Record<string, unknown> = {
        ...imgOverrideProps,
        alt: escapeHtml(node.alt || ''),
      }
      if (node.title) {
        imgAttrs.title = escapeHtml(node.title)
      }
      return (
        '<' +
        imgTag +
        ' src="' +
        escapeHtml(src) +
        '"' +
        formatAttributes(imgAttrs) +
        ' />'
      )
    }

    case RuleType.link: {
      var linkTag = ctx.hasOverrides ? util.getTag('a', ctx.overrides) : 'a'
      var linkOverrideProps = ctx.hasOverrides
        ? util.getOverrideProps('a', ctx.overrides)
        : _emptyObj
      var linkAttrs: Record<string, unknown> = hasKeys(linkOverrideProps)
        ? { ...linkOverrideProps }
        : {}
      if (node.target != null) {
        var linkHref = util.sanitizeAndEncodeUrlTarget(
          node.target,
          ctx.sanitize,
          'a',
          'href'
        )
        if (linkHref != null) {
          linkAttrs.href = escapeHtml(linkHref)
        }
      }
      if (node.title) {
        linkAttrs.title = escapeHtml(node.title)
      }
      return (
        '<' +
        linkTag +
        formatAttributes(linkAttrs) +
        '>' +
        (node.children ? _renderChildren(node.children, ctx) : '') +
        '</' +
        linkTag +
        '>'
      )
    }

    case RuleType.table: {
      var tableNode = node
      var alignments = tableNode.align || []
      var header = ''
      var headerCells = tableNode.header || []
      for (var hi = 0; hi < headerCells.length; hi++) {
        var align = alignments[hi]
        header +=
          '<th' +
          (align ? ` align="${align}"` : '') +
          '>' +
          _renderChildren(headerCells[hi], ctx) +
          '</th>'
      }
      var rows = ''
      var tableRows = tableNode.cells || []
      for (var ri = 0; ri < tableRows.length; ri++) {
        var row = tableRows[ri] || []
        rows += '<tr>'
        for (var ci = 0; ci < row.length; ci++) {
          var align = alignments[ci]
          rows +=
            '<td' +
            (align ? ` align="${align}"` : '') +
            '>' +
            _renderChildren(row[ci], ctx) +
            '</td>'
        }
        rows += '</tr>'
      }
      return _renderTag(
        'table',
        `<thead><tr>${header}</tr></thead>${rows ? `<tbody>${rows}</tbody>` : ''}`,
        ctx
      )
    }

    case RuleType.text:
      return escapeHtml(node.text || '')

    case RuleType.textFormatted: {
      return _renderTag(
        node.tag || 'strong',
        node.children ? _renderChildren(node.children, ctx) : '',
        ctx
      )
    }

    case RuleType.orderedList:
    case RuleType.unorderedList: {
      var items = ''
      var listItems = node.items || []
      for (var li = 0; li < listItems.length; li++) {
        items += `<li>${_renderChildren(listItems[li], ctx)}</li>`
      }
      var listTag = node.type === RuleType.orderedList ? 'ol' : 'ul'
      var listAttrs =
        node.type === RuleType.orderedList &&
        node.start != null &&
        node.start !== 1
          ? { start: node.start }
          : undefined
      return _renderTag(listTag, items, ctx, listAttrs)
    }

    case RuleType.paragraph: {
      if (ctx.forceInline) {
        return node.children ? _renderChildren(node.children, ctx) : ''
      }
      var children = node.children ? _renderChildren(node.children, ctx) : ''
      var idx = 0
      if (children.indexOf('\n') !== -1) {
        var result = ''
        var segStart = 0
        var searchFrom = 0
        var inTag = false
        var quoteCount = 0
        while ((idx = children.indexOf(' \n', searchFrom)) !== -1) {
          for (var j = searchFrom; j < idx; j++) {
            var code = children.charCodeAt(j)
            if (code === $.CHAR_LT) {
              inTag = true
              quoteCount = 0
            } else if (code === $.CHAR_GT) {
              inTag = false
              quoteCount = 0
            } else if (inTag && code === $.CHAR_DOUBLE_QUOTE) {
              quoteCount++
            }
          }
          if (inTag && quoteCount % 2 === 1) {
            searchFrom = idx + 2
          } else {
            result += `${children.slice(segStart, idx)}\n`
            segStart = idx + 2
            searchFrom = segStart
          }
        }
        if (segStart > 0) {
          if (segStart < children.length) {
            result += children.slice(segStart)
          }
          children = result
        }
      }

      return _renderTag('p', children, ctx)
    }

    default:
      return ''
  }
}

/**
 * Convert AST nodes to HTML string
 *
 * @param nodes - Array of AST nodes to render
 * @param options - HTML compiler options
 * @returns HTML string
 */
export function astToHTML(
  nodes: MarkdownToJSX.ASTNode[],
  options: HTMLOptions = {}
): string {
  var sanitize = options.sanitizer || util.sanitizer
  var slug = options.slugify || util.slugify
  var refs: { [key: string]: { target: string; title: string | undefined } } =
    options.refs
      ? Object.assign(Object.create(null), options.refs)
      : Object.create(null)
  var overrides = options.overrides || {}

  var refsFromAst: {
    [key: string]: { target: string; title: string | undefined }
  } = Object.create(null)
  var nonRefCollectionNodes: MarkdownToJSX.ASTNode[] = []
  var foundRefCollection = false
  for (var i = 0; i < nodes.length; i++) {
    var node = nodes[i]
    if (node.type === RuleType.refCollection && !foundRefCollection) {
      refsFromAst = node.refs || Object.create(null)
      foundRefCollection = true
      continue
    }
    if (shouldSkipNode(node, Boolean(options.preserveFrontmatter))) {
      continue
    }
    nonRefCollectionNodes.push(node)
  }
  for (var key in refsFromAst) {
    refs[key] = refsFromAst[key]
  }

  var ctx: _Ctx = {
    depth: 1,
    sanitize,
    slug,
    refs,
    overrides,
    hasOverrides: hasKeys(overrides),
    preserveFrontmatter: Boolean(options.preserveFrontmatter),
    tagfilter: util.tagfilterEnabled(options),
    forceInline: Boolean(options.forceInline),
    renderRule: options.renderRule,
  }

  var content = ''
  if (Array.isArray(nodes)) {
    if (ctx.renderRule) {
      for (var ci = 0; ci < nonRefCollectionNodes.length; ci++) {
        content += _renderNodeEntry(
          nonRefCollectionNodes[ci],
          {
            key: ci,
            refs,
          },
          ctx
        )
      }
    } else {
      for (var ci = 0; ci < nonRefCollectionNodes.length; ci++) {
        content += _renderNode(nonRefCollectionNodes[ci], ctx)
      }
    }
  } else {
    content = _renderNodeEntry(nodes, { refs }, ctx)
  }

  var footnoteFooter = ''
  var parseOpts: parse.ParseOptions | undefined
  for (var key in refs) {
    if (key.charCodeAt(0) === $.CHAR_CARET) {
      if (!footnoteFooter) {
        footnoteFooter = '<footer>'
        parseOpts = parse.toParseOptions(options)
      }
      var id = key.slice(1)
      var parsed = parse.parseMarkdown(
        refs[key].target,
        { inline: true, refs },
        parseOpts as parse.ParseOptions
      )
      var filtered: MarkdownToJSX.ASTNode[] = []
      for (var pi = 0; pi < parsed.length; pi++) {
        if (parsed[pi].type !== RuleType.refCollection) {
          filtered.push(parsed[pi])
        }
      }
      var footnoteCtx: _Ctx = {
        ...ctx,
        refs: Object.create(null),
        forceInline: true,
      }
      var footnoteContent = _renderChildren(filtered, footnoteCtx)
      footnoteFooter +=
        '<div id="' +
        escapeHtmlAttr(slug(id, util.slugify)) +
        '">' +
        escapeHtml(id) +
        ': ' +
        footnoteContent +
        '</div>'
    }
  }
  if (footnoteFooter) {
    footnoteFooter += '</footer>'
  }

  var result: string
  if (options.wrapper === null) {
    result = content + footnoteFooter
  } else {
    var hasMultipleChildren = nonRefCollectionNodes.length > 1
    var hasExplicitWrapper = options.wrapper != null
    var wrapperWasExplicit =
      hasExplicitWrapper && typeof options.wrapper === 'string'
    var shouldWrap =
      options.forceWrapper ||
      (options.forceInline && hasExplicitWrapper) ||
      (hasMultipleChildren && hasExplicitWrapper)

    if (shouldWrap) {
      var contentToWrap = content
      var onlyNode = nonRefCollectionNodes[0]
      if (
        (options.forceInline ||
          (options.forceWrapper &&
            wrapperWasExplicit &&
            !options.wrapperWasAutoSet)) &&
        nonRefCollectionNodes.length === 1 &&
        onlyNode.type === RuleType.paragraph
      ) {
        var paragraphNode = onlyNode
        if (paragraphNode.children) {
          var inlineCtx: _Ctx = {
            ...ctx,
            refs: Object.create(null),
            forceInline: true,
          }
          contentToWrap = _renderChildren(paragraphNode.children, inlineCtx)
        }
      }

      var wrapperTag =
        typeof options.wrapper === 'string'
          ? options.wrapper
          : options.forceInline
            ? 'span'
            : 'div'

      var wrapperAttrs = ''
      if (options.wrapperProps) {
        var safeWrapperProps = util.withoutHandlerSource(options.wrapperProps)
        var sanitizedProps: Record<string, unknown> = {}
        for (var wpKey in safeWrapperProps) {
          var wpValue = safeWrapperProps[wpKey]
          if (typeof wpValue === 'string') {
            var sanitized = sanitize(wpValue, wrapperTag, wpKey)
            if (sanitized != null) {
              sanitizedProps[wpKey] = sanitized
            }
          } else if (wpValue != null) {
            sanitizedProps[wpKey] = wpValue
          }
        }
        wrapperAttrs = formatAttributes(sanitizedProps)
      }

      result =
        '<' +
        wrapperTag +
        wrapperAttrs +
        '>' +
        contentToWrap +
        footnoteFooter +
        '</' +
        wrapperTag +
        '>'
    } else {
      result = content + footnoteFooter
    }
  }

  if (!ctx.tagfilter) {
    var allowedMask = parse.getSourceLiveRawMask(nodes)
    if (allowedMask !== undefined && allowedMask !== 0x7f_ff) {
      var firstEsc = result.indexOf('&lt;')
      if (firstEsc !== -1) {
        result = parse.neutralizeEscalatedRawTags(
          result,
          allowedMask,
          false,
          firstEsc
        )
      }
    }
  }

  return result
}

/**
 * Parses markdown and renders it to an HTML string
 * (`parser()` followed by `astToHTML()`; under `forceInline` the whole source
 * is parsed as one inline run, as the JSX compilers do)
 *
 * @param markdown - Markdown string to compile
 * @param options - HTML compiler options
 * @returns HTML string
 */
export function compiler(markdown: string, options?: HTMLOptions): string {
  var inline = options?.forceInline
  var ast = inline
    ? parse.parseMarkdown(
        util.stripByteOrderMark(markdown),
        { inline: true, refs: Object.create(null) },
        parse.toParseOptions(options)
      )
    : parse.parser(markdown, options)
  var htmlOptions: HTMLOptions = {
    ...options,
    forceInline: inline,
  } as HTMLOptions
  var wrapperWasAutoSet = false
  if (options?.wrapper === undefined) {
    var nonRefCount = 0
    for (var ni = 0; ni < ast.length; ni++) {
      var n = ast[ni]
      if (
        n.type !== RuleType.refCollection &&
        n.type !== RuleType.footnote &&
        n.type !== RuleType.ref
      ) {
        nonRefCount++
      }
    }
    var needsAutoWrapper =
      nonRefCount > 1 || options?.forceWrapper || (inline && nonRefCount > 0)
    if (needsAutoWrapper) {
      htmlOptions.wrapper = inline ? 'span' : 'div'
      wrapperWasAutoSet = true
    }
  }
  htmlOptions.wrapperWasAutoSet = wrapperWasAutoSet
  return astToHTML(ast, htmlOptions)
}
