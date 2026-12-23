import { type DefaultTreeAdapterTypes, parseFragment } from 'parse5'

type ChildNode = DefaultTreeAdapterTypes.ChildNode

const SKIP_TAGS = new Set(['img', 'script', 'style'])
const BLOCK_TAGS = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'dd',
  'div',
  'dl',
  'dt',
  'figcaption',
  'figure',
  'footer',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'li',
  'main',
  'nav',
  'ol',
  'p',
  'pre',
  'section',
  'table',
  'td',
  'th',
  'tr',
  'ul',
])

function collectText(node: ChildNode, parts: string[]): void {
  if (node.nodeName === '#text') {
    parts.push((node as DefaultTreeAdapterTypes.TextNode).value)
    return
  }
  if (!('tagName' in node)) return
  if (SKIP_TAGS.has(node.tagName)) return
  if (node.tagName === 'br') {
    parts.push('\n')
    return
  }
  for (const child of node.childNodes) {
    collectText(child, parts)
  }
  if (BLOCK_TAGS.has(node.tagName)) {
    parts.push('\n')
  }
}

export default function extractText(html: string, length = 80, more = '…') {
  const fragment = parseFragment(html)
  const parts: string[] = []
  for (const child of fragment.childNodes) {
    collectText(child, parts)
  }
  const text = parts
    .join('')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  return text.slice(0, length) + more
}
