import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from 'node:test'
import { createContext, runInContext } from 'node:vm'
import { Context } from '@deepseek-ai/cordis'
import type { AssembleContext, PromptSection } from '@deepseek-ai/dsh-system-prompt'
import * as root from '../src/index.ts'
import * as visual from '../src/visual.ts'
import * as guide from '../src/visual-guide.ts'

// dsh runs client.js as a classic script, so its functions are globals here too.
const client: any = createContext({ window: { __ModuleLoader__: { load() {} } }, URL })
runInContext(readFileSync(new URL('../client.js', import.meta.url), 'utf8'), client)
const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value))

test('a visual block is one design, or several that share their start', () => {
  assert.deepEqual(plain(client.visualDesigns('<p>a</p>')), [{ html: '<p>a</p>' }])
  assert.deepEqual(plain(client.visualDesigns('<style></style>\n<!-- design: Side bar -->\n<p>a</p>\n  <!--Design: B-->\n<p>b</p>')), [
    { name: 'Side bar', html: '<style></style>\n\n\n<p>a</p>\n' },
    { name: 'B', html: '<style></style>\n\n\n<p>b</p>' },
  ])
})

test('a prototype block names apps and files', () => {
  assert.deepEqual(plain(client.prototypeDesigns('Side bar: http://localhost:3000/?variant=A\n\n- Rules: my demo.html\nhttp://localhost:3000/b')), [
    { name: 'Side bar', app: 'http://localhost:3000/?variant=A' },
    { name: 'Rules', file: 'my demo.html' },
    { app: 'http://localhost:3000/b' },
  ])
})

test('an app never opens on the host name of dsh, which would send it the login of dsh', () => {
  const at = (address: string, page = 'http://127.0.0.1:3080/'): string | undefined => client.appAddress(address, new URL(page))
  assert.equal(at('http://127.0.0.1:3000/a?variant=B'), 'http://localhost:3000/a?variant=B')
  assert.equal(at('http://localhost:3000/a'), 'http://localhost:3000/a')
  assert.equal(at('http://localhost:3000/a', 'http://localhost:3080/'), 'http://127.0.0.1:3000/a')
  assert.equal(at('http://[::1]:3000/a'), 'http://localhost:3000/a')
  for (const address of ['http://localhost:3080/', 'https://example.com/', 'http://localhost.example.com:3000/', 'http://localhost@example.com/', 'http://localhost:3000@example.com/', 'file:///etc/passwd', 'nonsense']) assert.equal(at(address), undefined, address)
  assert.equal(at('http://localhost:3000/', 'https://dsh.example.com/'), undefined)
})

test('the browser code has no fixed colors, so its icons follow the theme', () => {
  assert.deepEqual(readFileSync(new URL('../client.js', import.meta.url), 'utf8').match(/#[\da-f]{6}\b/gi), null)
})

test('an app cannot move to another address, such as the host name of dsh', () => {
  const page: string = client.appPage('http://localhost:3000/a?b="1"&c')
  assert.match(page, /content="default-src 'none'; style-src 'unsafe-inline'; frame-src http:\/\/localhost:3000"/)
  assert.match(page, /src="http:\/\/localhost:3000\/a\?b=&quot;1&quot;&amp;c"/)
})

test('a drawn page cannot close its frame or loosen the policy around it', () => {
  const page: string = client.sealPage('"></iframe><script>alert(1)</script>&quot;', '--bg:red')
  const [, before, inner, after] = /^(.*?)srcdoc="([^"]*)"(.*)$/s.exec(page)!
  assert.equal(after, '></iframe>')
  assert.match(before!, /content="default-src 'none'; [^"]*form-action 'none'/)
  assert.doesNotMatch(before!, /frame-src|connect-src|allow-same-origin/)
  assert.ok(inner!.endsWith('&quot;></iframe><script>alert(1)</script>&amp;quot;'))
})

test('only web apps of this computer are checked, and never dsh', () => {
  for (const address of ['http://localhost:3000/a', 'https://127.0.0.1/', 'http://[::1]:5173/']) assert.ok(visual.localApp(address, 3080), address)
  for (const address of ['http://localhost:3080/', 'http://127.0.0.1:3080/', 'http://10.0.0.1:3000/', 'http://example.com/', 'http://a:b@localhost:3000/', 'ftp://localhost/', '']) assert.equal(visual.localApp(address, 3080), undefined, address)
  assert.equal(visual.localApp('http://localhost/', 80), undefined)
})

test('tells running, refusing and stopped apps apart', async () => {
  const headers: Record<string, Record<string, string>> = {
    '/deny': { 'x-frame-options': 'DENY' },
    '/self': { 'content-security-policy': "default-src 'self'; frame-ancestors 'self'" },
    '/all': { 'content-security-policy': 'frame-ancestors *', 'x-frame-options': 'DENY' },
    '/login': { location: 'https://example.com/' },
  }
  const server = createServer(({ url }, response) => response.writeHead(url === '/login' ? 302 : 200, headers[url!]).end('page'))
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const check = (path: string) => visual.checkApp(new URL(path, base), new AbortController().signal)
  assert.deepEqual(await Promise.all(['/', '/deny', '/self', '/all', '/login'].map(check)), ['ready', 'refused', 'refused', 'ready', 'ready'])
  server.closeAllConnections()
  await new Promise(resolve => server.close(resolve))
  assert.equal(await check('/'), 'stopped')
})

test('an app with its own certificate is not called stopped', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('fetch failed', { cause: { code: 'DEPTH_ZERO_SELF_SIGNED_CERT' } }) })
  assert.equal(await visual.checkApp(new URL('https://localhost:3000/'), new AbortController().signal), 'refused')
})

test('the agent of the user gets the guide while the component is on, and no guest can check addresses', async () => {
  const ctx = new Context()
  let route: any
  const sections: PromptSection[] = []
  ctx.provide('webServer' as never, { port: 3080, register: (value: unknown) => { route = value; return () => { route = undefined } } } as never)
  ctx.provide('systemPrompt' as never, { getSectionOrder: () => 0, section: (section: PromptSection) => { sections.push(section) } } as never)
  await ctx.plugin(guide)
  const text = (origin?: string): string => (sections[0]!.text as (context: AssembleContext) => string)({ session: { header: { origin } } } as unknown as AssembleContext)
  assert.equal(text(), '')

  // Without the root component there is nothing in the browser to show a block.
  const fiber = ctx.plugin(visual)
  assert.equal(text(), '')
  await ctx.plugin(root)
  await fiber
  assert.match(text(), /^# Visuals/)
  assert.equal(text('subagent'), '')
  const page = (kind: string): any[] => {
    const table: any[] = []
    ctx.emit('webserver/index-inject', table, { principal: { kind } } as never)
    return table
  }
  assert.equal(page('owner')[0].value.path, visual.VISUAL_PATH)
  assert.equal(page('guest')[0].value.path, null)
  const status = async (app: string, kind: string): Promise<number> => (await route.resource(new Request(`http://dsh${route.path}?app=${encodeURIComponent(app)}`), { principal: { kind } })).status
  assert.equal(await status('http://localhost:1/', 'guest'), 403)
  assert.equal(await status('http://localhost:3080/', 'owner'), 404)

  await fiber.dispose()
  assert.equal(route, undefined)
  assert.equal(text(), '')
})

test('the style closes its blocks and moves nothing with reduced motion', () => {
  const style = visual.VISUAL_STYLE
  assert.equal(style.split('{').length, style.split('}').length)
  const [still, moving] = style.split('@media (prefers-reduced-motion:no-preference)') as [string, string]
  assert.doesNotMatch(still, /animation/)
  for (const [, name] of moving.matchAll(/animation:([\w-]+)/g)) assert.ok(style.includes(`@keyframes ${name}{`))
})
