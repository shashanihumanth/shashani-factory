import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { Context } from '@deepseek-ai/cordis'
import { brand, BRAND_STYLE, TAB_SCRIPT } from '../src/brand.ts'
import * as theme from '../src/theme.ts'

const { palette, tokens } = theme
const design = readFileSync(new URL('../DESIGN.md', import.meta.url), 'utf8')
const sheet = (file: string): string =>
  readFileSync(new URL(import.meta.resolve(`@deepseek-ai/dsh-client-ui-theme/src/styles/${file}`)), 'utf8')

test('DESIGN.md lists exactly the colors and tokens in the code', () => {
  const colors = [...design.matchAll(/^\| `([\w-]+)` \| `([^`]+)` \| `([^`]+)` \|/gm)].map(([, name, light, dark]) => [name, light, dark])
  assert.deepEqual(colors, Object.entries(palette).map(([name, { light, dark }]) => [name, light, dark]))

  const mapping = [...design.matchAll(/^- `([\w-]+)`: (.+)$/gm)].map(([, name, list]) => [name, [...list!.matchAll(/`([\w-]+)`/g)].map(match => match[1])])
  assert.deepEqual(mapping, Object.entries(palette).filter(([, { tokens }]) => tokens.length > 0).map(([name, { tokens }]) => [name, tokens]))
})

test('every dsh color token is either themed or listed in DESIGN.md as left alone', () => {
  const declared = [sheet('design-platform.css'), sheet('shiki.css')].flatMap(css => [...css.matchAll(/^\s*(--[\w-]+):/gm)].map(match => match[1]!))
  const ours = Object.values(palette).flatMap(color => color.tokens.map(token => `--${token}`))
  assert.equal(new Set(ours).size, ours.length, 'a token has two colors')
  const unchanged = [...design.matchAll(/^\| `(--[\w-]+)` \|/gm)].map(match => match[1]!)
  const expected = new Set(declared.filter(token => !token.startsWith('--dsw-static-')))
  assert.ok(expected.size > 150)
  assert.deepEqual([...ours, ...unchanged].sort(), [...expected].sort())
})

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
/** The color you see when a see-through black or white lies on a solid color. */
const over = (overlay: string, base: string): string => {
  const [, channel, percent] = /^rgb\((\d+) .* (\d+)%\)$/.exec(overlay)!.map(Number)
  return `#${[1, 3, 5].map(at => Math.round(Number.parseInt(base.slice(at, at + 2), 16) * (1 - percent! / 100) + channel! * percent! / 100).toString(16).padStart(2, '0')).join('')}`
}
const contrast = (one: string, two: string): number => {
  const [dark, light] = [luminance(one), luminance(two)].sort((a, b) => a - b)
  return (light! + 0.05) / (dark! + 0.05)
}

const surfaces = ['canvas', 'sidebar', 'card', 'inline-code', 'raised', 'composer', 'control']
const texts = ['ink', 'secondary', 'muted', 'coral-text', 'link', 'green', 'red', 'warning', 'purple', 'amber']
const readable: [text: string, on: string[]][] = [
  ...texts.map((text): [string, string[]] => [text, surfaces]),
  ['ink', ['selected']],
  ['secondary', ['selected']],
  ['on-solid', ['solid', 'solid-hover', 'contrast', 'coral-text', 'red']],
  ['link', ['badge']],
  ['green', ['green-tint', 'green-gutter']],
  ['red', ['red-tint', 'red-gutter']],
  ['warning', ['warning-tint']],
  ['ink', ['green-tint', 'red-tint', 'warning-tint', 'tag']],
  ...['on-dark', 'on-dark-secondary', 'on-dark-muted', 'on-dark-error', 'on-dark-done'].map((text): [string, string[]] => [text, ['hovercard']]),
  ...['on-dark', 'on-dark-link'].map((text): [string, string[]] => [text, ['tooltip']]),
]
for (const mode of ['light', 'dark'] as const) {
  test(`text is readable in ${mode} mode`, () => {
    for (const [text, on] of readable) {
      for (const surface of on) {
        const ratio = contrast(palette[text]![mode], palette[surface]![mode])
        assert.ok(ratio >= 4.5, `${text} on ${surface} is ${ratio.toFixed(2)}`)
      }
    }
    for (const surface of ['canvas', 'sidebar', 'raised']) {
      const hovered = over(palette.hover![mode], palette[surface]![mode])
      for (const text of texts) assert.ok(contrast(palette[text]![mode], hovered) >= 4.5, `${text} on hovered ${surface}`)
    }
    for (const text of texts) assert.ok(contrast(palette[text]![mode], palette.selected![mode]) >= 3, `${text} on selected`)
    // Icons need 3. The send arrow and the knob of a switch are white.
    for (const fill of ['coral', 'switch-on']) assert.ok(contrast('#ffffff', palette[fill]![mode]) >= 3, fill)
  })
}

/** Runs client.js as the page does and returns what it hands to dsh's theme and slot services. */
const runClient = (global: unknown): unknown[][] => {
  const calls: unknown[][] = []
  const createElement = (_tag: string, props: any): string => props.dangerouslySetInnerHTML.__html
  const window = {
    __SHASHANI_FACTORY_THEME__: global,
    __ModuleLoader__: {
      load({ id, factory }: { id: string, factory: (require: unknown) => { inject: string[], apply: (ctx: unknown) => void } }) {
        assert.equal(id, 'shashani-factory')
        const plugin = factory(() => ({ createElement }))
        assert.deepEqual([...plugin.inject], ['slots', 'theme'])
        plugin.apply({
          effect: (run: () => unknown) => run(),
          theme: { overrideTokens: (...args: unknown[]) => calls.push(args) },
          slots: {
            inject: (_slot: string, run: () => unknown) => run(),
            register: ({ name, priority }: { name: string, priority: number }, component: () => unknown) => calls.push([name, priority, component()]),
          },
        })
      },
    },
  }
  runInNewContext(readFileSync(new URL('../client.js', import.meta.url), 'utf8'), { window })
  return calls
}

test('the page gets the colors, logo and name while the component is on, and none after it is switched off', async () => {
  const ctx = new Context()
  const fiber = await ctx.plugin(theme)
  const table: any[] = []
  ctx.emit('webserver/index-inject', table, {} as never)
  assert.deepEqual(table.map(row => row.kind), ['global', 'style', 'style', 'style', 'style', 'style', 'style', 'style', 'script'])
  assert.match(table[1].text, /light-dark\(#ffffff,#1f1f1f\)/)
  assert.equal(table[2].text, [
    '[role=switch]{--dsw-alias-border-l3:light-dark(#d0d0d0,#505050)}',
    '[role=switch][aria-checked=true]{--dsw-alias-brand-primary:light-dark(#2a7cdf,#2a7cdf);--dsw-alias-label-primary-foreground:light-dark(#ffffff,#ffffff)}',
    '[data-option-line]{--dsw-alias-button-info-fill:light-dark(#1d5fa8,#6aaaf1)}',
    '[role=treeitem][aria-selected=true],:has(>button[aria-current=page]){--dsw-alias-interactive-bg-hover:light-dark(#e1e1e1,#454545)}',
  ].join(''))
  assert.deepEqual(runClient(table[0].value), [
    ['shashani-factory/theme', tokens],
    ['sidebar.brand.mark', -1, brand.mark],
    ['sidebar.brand.name', -1, brand.name],
  ])

  await fiber.dispose()
  const after: unknown[] = []
  ctx.emit('webserver/index-inject', after as never, {} as never)
  assert.deepEqual(after, [])
  assert.deepEqual(runClient(undefined), [])
})

test('the browser tab gets our icon, and our name at the end of every title', () => {
  const links = [{ href: 'favicon-dark.svg' }, { href: 'favicon.svg' }]
  const document = { title: 'DeepSeek Harness', querySelectorAll: () => links, querySelector: () => ({}) }
  let changed = (): void => {}
  class MutationObserver {
    constructor(callback: () => void) { changed = callback }
    observe(): void {}
  }
  runInNewContext(TAB_SCRIPT, { document, MutationObserver })
  assert.equal(document.title, 'Shashani Factory')
  for (const { href } of links) assert.equal(decodeURIComponent(href), `data:image/svg+xml,${brand.mark}`)

  document.title = 'Fix DeepSeek Harness login — DeepSeek Harness'
  changed()
  assert.equal(document.title, 'Fix DeepSeek Harness login — Shashani Factory')
})

test('every style closes its blocks, nests no :has(), and reads every variable it sets', async () => {
  const ctx = new Context()
  await ctx.plugin(theme)
  const table: any[] = []
  ctx.emit('webserver/index-inject', table, {} as never)
  const styles: string[] = table.filter(row => row.kind === 'style').map(row => row.text)
  // An open block would swallow the rules after it, and the browser reports nothing.
  for (const css of styles) assert.equal(css.split('{').length, css.split('}').length, css)
  // The browser drops the whole rule, without an error.
  for (const css of styles) assert.doesNotMatch(css, /:has\((?:[^()]|\([^()]*\))*:has\(/)
  const found = (pattern: RegExp): string[] => [...new Set([...styles.join('').matchAll(pattern)].map(match => match[1]!))].sort()
  const set = found(/[{;](--shashani-[\w-]+):/g)
  assert.ok(set.length > 0)
  assert.deepEqual(set, found(/var\((--shashani-[\w-]+)/g))
})

test('the finished dot is blue, and the running dot fades only without reduced motion', () => {
  assert.match(theme.SESSION_DOT_STYLE, /\[data-state=done\]\{--dsw-alias-state-success-primary:light-dark\(#1d5fa8,#6aaaf1\)\}/)
  const [before, motion] = theme.SESSION_DOT_STYLE.split('@media (prefers-reduced-motion:no-preference)')
  assert.doesNotMatch(before!, /animation/)
  const [, keyframes] = /animation:([\w-]+)/.exec(motion!)!
  assert.ok(motion!.includes(`@keyframes ${keyframes}{`))
})

test('every animation rule matches a part of the logo and has its keyframes', () => {
  const rules = [...BRAND_STYLE.matchAll(/\.([\w-]+)\{animation:([\w-]+)/g)]
  assert.equal(rules.length, 2)
  for (const [, part, keyframes] of rules) {
    assert.ok(brand.mark.includes(`class="${part}"`), part)
    assert.ok(BRAND_STYLE.includes(`@keyframes ${keyframes}{`), keyframes)
  }
})
