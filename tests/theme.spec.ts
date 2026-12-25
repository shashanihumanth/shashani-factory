import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { Context } from '@deepseek-ai/cordis'
import { brand, BRAND_STYLE, TAB_SCRIPT } from '../src/brand.ts'
import { firstName, GREETING_STYLE, userName, userNameStyle } from '../src/greeting.ts'
import * as theme from '../src/theme.ts'
import { MARKDOWN_STYLE } from '../src/markdown.ts'
import { WORKING_PHRASES, workingLineStyle } from '../src/working-line.ts'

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
    // The selected row of the commit graph.
    const pressed = over(palette.active![mode], palette.canvas![mode])
    for (const text of ['ink', 'secondary']) assert.ok(contrast(palette[text]![mode], pressed) >= 4.5, `${text} on pressed`)
    for (const line of ['link', 'graph-teal', 'graph-pink', 'muted']) {
      for (const base of [palette.canvas![mode], pressed]) assert.ok(contrast(palette[line]![mode], base) >= 3, `${line} on ${base}`)
    }
    for (const text of texts) assert.ok(contrast(palette[text]![mode], palette.selected![mode]) >= 3, `${text} on selected`)
    // Icons need 3. The send arrow and the knob of a switch are white.
    for (const fill of ['coral', 'switch-on']) assert.ok(contrast('#ffffff', palette[fill]![mode]) >= 3, fill)
  })
}

const OWNER = { principal: { kind: 'owner' } } as never
const GUEST = { principal: { kind: 'guest' } } as never

/** Runs client.js as the page does and returns what it hands to dsh's theme and slot services. `account` stands for dsh's account services. */
const runClient = (global: unknown, account?: Record<string, unknown>, page: Record<string, unknown> = {}): unknown[][] => {
  const calls: unknown[][] = []
  const createElement = (_tag: string, props: any, text?: string): string => text ?? props.dangerouslySetInnerHTML.__html
  const useSyncExternalStore = (_subscribe: unknown, snapshot: () => unknown): unknown => snapshot()
  const console = { warn: () => {} }
  const window = {
    __SHASHANI_FACTORY_THEME__: global,
    __ModuleLoader__: {
      load({ id, factory }: { id: string, factory: (require: unknown) => { inject: string[], apply: (ctx: unknown) => void } }) {
        assert.equal(id, 'shashani-factory')
        const plugin = factory(() => ({ createElement, useSyncExternalStore }))
        assert.deepEqual([...plugin.inject], ['slots', 'theme'])
        plugin.apply({
          effect: (run: () => unknown) => run(),
          // dsh refuses a service that was not asked for by name, also the `remote` of `remote.account`.
          inject: (services: string[], run: (scope: unknown) => unknown) => account
            && run(Object.fromEntries(Object.entries(account).filter(([key]) => ['on', 'effect', ...services].includes(key)))),
          theme: { overrideTokens: (...args: unknown[]) => calls.push(args) },
          slots: {
            inject: (_slot: string, run: () => unknown) => run(),
            // A getter, because dsh renders a component again when its state changes.
            register: ({ name, priority }: { name: string, priority: number }, component: () => unknown) =>
              calls.push(Object.defineProperty([name, priority], 2, { get: component, enumerable: true })),
          },
        })
      },
    },
  }
  runInNewContext(readFileSync(new URL('../client.js', import.meta.url), 'utf8'), {
    window, console, matchMedia: () => ({ matches: false }), document: { addEventListener: () => {} }, ...page,
  })
  return calls
}

test('the page gets the colors, logo and name while the component is on, and none after it is switched off', async () => {
  const ctx = new Context()
  const fiber = await ctx.plugin(theme)
  const table: any[] = []
  ctx.emit('webserver/index-inject', table, OWNER)
  assert.deepEqual(table.map(row => row.kind), ['global', 'style', 'style', 'style', 'style', 'style', 'style', 'style', 'style', 'style', 'style', 'style', 'style', 'script'].filter((_, at) => at !== 12 || userName() !== undefined))
  assert.match(table[1].text, /light-dark\(#ffffff,#1f1f1f\)/)
  assert.equal(table[2].text, [
    '[role=switch]{--dsw-alias-border-l3:light-dark(#d0d0d0,#505050)}',
    '[role=switch][aria-checked=true]{--dsw-alias-brand-primary:light-dark(#2a7cdf,#2a7cdf);--dsw-alias-label-primary-foreground:light-dark(#ffffff,#ffffff)}',
    '[data-option-line]{--dsw-alias-button-info-fill:light-dark(#1d5fa8,#6aaaf1)}',
    '[role=treeitem][aria-selected=true],:has(>button[aria-current=page]){--dsw-alias-interactive-bg-hover:light-dark(#e1e1e1,#454545)}',
    '[role=treeitem][aria-selected=true]{--dsw-alias-label-tertiary:light-dark(#545454,#c4c4c4)}',
  ].join(''))
  assert.deepEqual(runClient(table[0].value), [
    ['shashani-factory/theme', tokens],
    ['sidebar.brand.mark', -1, brand.mark],
    ['sidebar.brand.name', -1, brand.name],
    ['conversation.hero.brand.mark', -1, userName() ? `What’s up next, ${userName()}?` : 'What’s up next?'],
  ])

  await fiber.dispose()
  const after: unknown[] = []
  ctx.emit('webserver/index-inject', after as never, OWNER)
  assert.deepEqual(after, [])
  assert.deepEqual(runClient(undefined), [])
})

test('someone the owner shares dsh with does not see the name of the owner', async () => {
  const ctx = new Context()
  await ctx.plugin(theme)
  const table: any[] = []
  ctx.emit('webserver/index-inject', table, GUEST)
  assert.equal(table[0].value.userName, undefined)
  assert.ok(!table.some(row => row.kind === 'style' && row.text.includes('data-signed-out=true')))
})

test('the first name comes from the full name, or else from the login name', () => {
  assert.equal(firstName('Humanth Shashani', 'hs'), 'Humanth')
  assert.equal(firstName('  élodie', 'x'), 'Élodie')
  assert.equal(firstName('', 'humanth'), 'Humanth')
})

test('the greeting follows the DeepSeek account', async () => {
  let changed!: (state: unknown, reset: boolean) => void
  let unloaded!: () => void
  let answer: () => Promise<unknown> = async () => undefined
  const profile = (name: string | null) => async () => ({ ok: true, value: { status: 'ready', value: { name, contact: '138****0000' } } })
  const calls = runClient({ tokens, brand, userName: 'Owner', workingPhrases: WORKING_PHRASES }, {
    accountUi: { getSnapshot: () => ({ view: undefined, failed: false }), clientMetadata: () => ({}) },
    locale: { getSnapshot: () => ({ active: 'en' }) },
    remote: { account: { getProfile: () => answer() } },
    on: (_event: string, listener: typeof changed) => { changed = listener },
    effect: (run: () => () => void) => { unloaded = run() },
  })
  const greeting = (): unknown => calls.at(-1)![2]
  const signedIn = { view: { status: 'credential-stored' }, failed: false }
  const settled = (): Promise<void> => new Promise(resolve => setImmediate(resolve))
  assert.equal(greeting(), 'What’s up next?', 'account state not known yet')

  changed({ view: { status: 'signed-out' }, failed: false }, true)
  assert.equal(greeting(), 'What’s up next, Owner?')

  answer = profile('Ada Lovelace')
  changed(signedIn, true)
  assert.equal(greeting(), 'What’s up next?', 'account name still loading')
  await settled()
  assert.equal(greeting(), 'What’s up next, Ada?')
  changed({ ...signedIn, failed: true }, true)
  assert.equal(greeting(), 'What’s up next, Ada?', 'a lost connection changes nothing')

  answer = async () => { throw new Error('still offline') }
  changed(signedIn, true)
  assert.equal(greeting(), 'What’s up next, Ada?', 'reading the same account again after a reconnect')
  await settled()
  assert.equal(greeting(), 'What’s up next, Ada?', 'a failed read keeps the name')

  const signedOut = { view: { status: 'signed-out' }, failed: false }
  for (const nameless of [profile(null), async () => ({ ok: false }), async () => { throw new Error('offline') }]) {
    answer = nameless
    changed(signedOut, true)
    changed(signedIn, true)
    assert.equal(greeting(), 'What’s up next?', 'the name of the last account is gone')
    await settled()
    assert.equal(greeting(), 'What’s up next, Owner?')
  }

  answer = profile('Ada Lovelace')
  changed(signedIn, true)
  changed({ view: { status: 'signed-out' }, failed: false }, true)
  await settled()
  assert.equal(greeting(), 'What’s up next, Owner?', 'a late answer after signing out')

  changed(signedIn, true)
  await settled()
  unloaded()
  assert.equal(greeting(), 'What’s up next, Owner?')
})

test('a name cannot break out of the style, and the font is part of it', () => {
  const css = userNameStyle('A"}</style>\\')
  assert.ok(css.includes('content:"A\\22 \\7d \\3c \\2f style\\3e \\5c "'), css)
  assert.ok(userNameStyle('élodie').includes('content:"É"'))
  // "wOF2", the start of every such font.
  assert.match(GREETING_STYLE, /base64,d09GMg/)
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
  assert.equal(document.title, 'Software Factory')
  for (const { href } of links) assert.equal(decodeURIComponent(href), `data:image/svg+xml,${brand.mark}`)

  document.title = 'Fix DeepSeek Harness login — DeepSeek Harness'
  changed()
  assert.equal(document.title, 'Fix DeepSeek Harness login — Software Factory')
})

test('every style closes its blocks, nests no :has(), and reads every variable it sets', async () => {
  const ctx = new Context()
  await ctx.plugin(theme)
  const table: any[] = []
  ctx.emit('webserver/index-inject', table, OWNER)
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

test('the finished dot is blue, the failed one is a cross, and the running dot fades only without reduced motion', () => {
  assert.match(theme.SESSION_DOT_STYLE, /\[data-state=done\]\{--dsw-alias-state-success-primary:light-dark\(#1d5fa8,#6aaaf1\)\}/)
  assert.match(theme.SESSION_DOT_STYLE, /\[data-state=error\]::after\{[^}]*clip-path:polygon/)
  const [before, motion] = theme.SESSION_DOT_STYLE.split('@media (prefers-reduced-motion:no-preference)')
  assert.doesNotMatch(before!, /animation/)
  const [, keyframes] = /animation:([\w-]+)/.exec(motion!)!
  assert.ok(motion!.includes(`@keyframes ${keyframes}{`))
})

test('replies follow the text and code size of dsh, and use only its colors', () => {
  assert.match(MARKDOWN_STYLE, /--dsw-font-markdown-h2:700 calc\(18px \+ var\(--dsh-content-font-delta,0px\)\)/)
  assert.match(MARKDOWN_STYLE, /--dsw-font-markdown-code-block:calc\(var\(--dsh-code-font-size,11px\) \+ 1\.5px\)/)
  assert.doesNotMatch(MARKDOWN_STYLE, /#[\da-f]{3}|rgb\(/)
})

test('every animation rule matches a part of the logo and has its keyframes', () => {
  const rules = [...BRAND_STYLE.matchAll(/\.([\w-]+)\{animation:([\w-]+)/g)]
  assert.equal(rules.length, 4)
  // Moves by itself for less than 5 seconds, and longer only under the pointer.
  for (const [, seconds] of BRAND_STYLE.matchAll(/animation:[\w-]+ ([\d.]+)s/g)) assert.ok(Number(seconds) < 5)
  assert.deepEqual(BRAND_STYLE.match(/[^}]*infinite/g), ['svg:hover [class^=shashani-]{animation-iteration-count:infinite'])
  for (const [, part, keyframes] of rules) {
    assert.ok(brand.mark.includes(`class="${part}"`), part)
    assert.ok(BRAND_STYLE.includes(`@keyframes ${keyframes}{`), keyframes)
  }
})

test('the logo and the plugin icon use the coral of the theme', () => {
  for (const svg of [brand.mark, readFileSync(new URL('../icons/shashani-factory.svg', import.meta.url), 'utf8')]) assert.ok(svg.includes(`fill="${palette.coral!.light}"`))
})

test('the working line shows our phrases with the time of dsh, in every language', async () => {
  let now = 0
  let appeared!: (event: unknown) => void
  let changed!: () => void
  let tick!: () => void
  let stopped = false
  let see!: (entries: unknown[]) => void
  const label = { firstChild: { nodeValue: 'Deep diving' }, get textContent() { return this.firstChild.nodeValue } }
  const status = { firstChild: { nodeValue: 'Deep diving' }, get textContent() { return this.firstChild.nodeValue } }
  const copy = { dataset: { shimmerText: 'Deep diving' } }
  let frames = 0
  const pen = new Proxy({}, { get: (_pen, method) => () => { if (method === 'clearRect') frames++ }, set: () => true })
  const canvas = { clientWidth: 18, getContext: () => pen }
  const motion = { matches: false }
  // As wide as 10px for each letter.
  const text = {
    clientWidth: 1000,
    get scrollWidth() { return Math.max(this.clientWidth, label.textContent.length * 10) },
    animate: () => ({ finished: Promise.resolve() }),
    querySelector: (selector: string) => selector === ':scope>span>span' ? label : copy,
  }
  const icon = { append: () => {}, nextElementSibling: text }
  const row = { isConnected: true, querySelector: (selector: string) => selector === '[role=status]' ? status : icon }
  runClient({ tokens, brand, workingPhrases: WORKING_PHRASES }, undefined, {
    matchMedia: () => motion,
    performance: { now: () => now },
    devicePixelRatio: 1,
    getComputedStyle: () => ({ color: 'red' }),
    document: {
      addEventListener: (_event: string, listener: typeof appeared) => { appeared = listener },
      createElement: () => canvas,
    },
    MutationObserver: class {
      constructor(callback: () => void) { changed = callback }
      observe(): void {}
      takeRecords(): void {}
      disconnect(): void { stopped = true }
    },
    IntersectionObserver: class {
      constructor(callback: typeof see) { see = callback }
      observe(): void {}
      disconnect(): void {}
    },
    setInterval: (callback: () => void) => { tick = callback },
    clearInterval: () => {},
  })
  const show = (text: string): string => {
    label.firstChild.nodeValue = copy.dataset.shimmerText = text
    changed()
    assert.equal(copy.dataset.shimmerText, label.textContent)
    // Its own change must not change the text again.
    const line = label.textContent
    changed()
    assert.equal(label.textContent, line)
    return line
  }
  appeared({ animationName: 'shashani-working', target: { parentElement: row } })
  assert.equal(status.textContent, 'Working')
  const phrase = label.textContent
  assert.ok(WORKING_PHRASES.includes(phrase), phrase)
  assert.equal(show('Deep diving for 3s ···'), `${phrase} for 3s ···`)
  assert.equal(show('Deep diving for 1h 2m 3s ···'), `${phrase} for 1h 2m 3s ···`)
  assert.equal(show('深度求索中，用时 2分5秒 ···'), `${phrase} for 2m 5s ···`)

  for (let turn = 1; turn < 50; turn++) {
    const before = show('Deep diving for 3s ···')
    now = turn * 20_000
    assert.equal(show('Deep diving for 3s ···'), before, 'fades out first')
    await new Promise(resolve => setImmediate(resolve))
    assert.notEqual(label.textContent, before)
    assert.equal(copy.dataset.shimmerText, label.textContent)
  }

  text.clientWidth = 270
  const short = show('Deep diving for 1h 12m 48s ···')
  assert.match(short, /^.{3,}… for 1h 12m 48s ···$/)
  assert.ok(short.length <= 27, short)
  text.clientWidth = 1000
  assert.doesNotMatch(show('Deep diving for 1h 12m 49s ···'), /…/)
  const framesOf = (run: () => void): number => {
    const before = frames
    run()
    return frames - before
  }
  assert.equal(framesOf(tick), 1)
  now += 2000
  canvas.clientWidth = 0
  assert.equal(framesOf(tick), 0, 'hidden')
  canvas.clientWidth = 18
  assert.equal(framesOf(tick), 1, 'back at the next frame')
  see([{ isIntersecting: false }])
  assert.equal(framesOf(tick), 0, 'scrolled away')
  see([{ isIntersecting: false }, { isIntersecting: true }])
  assert.equal(framesOf(tick), 1, 'scrolled back')
  motion.matches = true
  assert.equal(framesOf(tick), 0, 'still with reduced motion')
  assert.equal(framesOf(changed), 1, 'and drawn again with the time')
  assert.ok(!stopped)
  row.isConnected = false
  tick()
  assert.ok(stopped, 'nothing keeps running after the line is gone')
})

test('the working phrases are unique and hold no digits, and the script waits for the animation in the style', () => {
  assert.equal(new Set(WORKING_PHRASES).size, 20)
  for (const phrase of WORKING_PHRASES) assert.doesNotMatch(phrase, /\d/)
  assert.match(workingLineStyle('red', 'pink'), /animation:shashani-working .*@keyframes shashani-working\{/)
})
