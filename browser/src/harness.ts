import { casesFor, type HarnessCase } from '../../fixtures/cases'

document.documentElement.dataset.viteMode = import.meta.env.DEV
  ? 'development'
  : 'production'

export var BROWSER_CASES: HarnessCase[] = casesFor('browser')

export var OVERRIDE_SPREAD_MD =
  '<Card src="x" alt="ok" ONERROR={window.__pwned=1} Onclick={window.__pwned=2} attr:onerror={window.__pwned=3} attr:onClick={window.__pwned=4} onClick={window.__pwned=5} onClick />'

function buildCards(root: HTMLElement, cases: HarnessCase[]) {
  cases.forEach(c => {
    var card = document.createElement('article')
    card.dataset.case = c.id
    var label = document.createElement('header')
    label.textContent = c.ref ? `${c.id} ${c.ref}` : c.id
    var out = document.createElement('div')
    out.setAttribute('data-out', '')
    card.append(label, out)
    root.append(card)
  })
}

function getRoot(rootId: string): HTMLElement {
  var root = document.getElementById(rootId)
  if (!root) {
    throw new Error(`mount root #${rootId} missing from the page`)
  }
  return root
}

export function outs(rootId: string): HTMLElement[] {
  var root = getRoot(rootId)
  buildCards(root, BROWSER_CASES)
  return Array.from(root.querySelectorAll<HTMLElement>('[data-out]'))
}

export function overrideOut(rootId: string): HTMLElement {
  var root = getRoot(rootId)
  var card = document.createElement('article')
  card.dataset.overrideCase = 'spread'
  var label = document.createElement('header')
  label.textContent = 'override-spread'
  var out = document.createElement('div')
  out.setAttribute('data-override-out', '')
  card.append(label, out)
  root.append(card)
  return out
}
