import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import * as gitPanel from '../src/git-panel.ts'

const OWNER = { principal: { kind: 'owner' } }
const GUEST = { principal: { kind: 'guest' } }

test('only the owner gets the section and its data, and nobody after it is switched off', async () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'git-panel-'))
  execFileSync('git', ['init', '--quiet', folder])
  const ctx = new Context()
  let route: any
  const session = { id: 'known' }
  const services = {
    agents: { get: () => undefined },
    sessionController: { resolveAgent: async (id: string) => id === 'known' ? { agent: { session } } : { error: new Error('not found') } },
    workingDirectory: { get: () => folder },
    sandboxPolicy: { resolve: () => ({ mode: 'danger-full-access' }) },
    sandbox: {},
    subprocess: {
      resolveExecutable: async (name: string) => name,
      spawn: async ({ argv: [command, ...args], cwd }: { argv: [string, ...string[]], cwd: string }) => {
        const text = execFileSync(command, args, { cwd, encoding: 'utf8' })
        const output = { readFrom: () => ({ text }) }
        return { done: Promise.resolve({ exitCode: 0 }), collected: { stdout: output, stderr: output } }
      },
    },
    webServer: { register: (value: unknown) => { route = value; return () => { route = undefined } } },
  }
  for (const [key, value] of Object.entries(services)) ctx.provide(key as never, value as never)
  const fiber = await ctx.plugin(gitPanel)

  const page = (peer: unknown): any[] => {
    const table: any[] = []
    ctx.emit('webserver/index-inject', table, peer as never)
    return table
  }
  assert.deepEqual(page(OWNER).map(({ kind }) => kind), ['global', 'style'])
  assert.deepEqual(page(GUEST), [])
  // dsh refuses a request without a sign-in, because the route does not say otherwise.
  assert.equal(route.auth, undefined)

  const status = async (id: string, peer?: unknown): Promise<number> => (await route.resource(new Request(`http://dsh${route.path}?session=${id}&view=work`), peer)).status
  assert.equal(await status('known', GUEST), 403)
  assert.equal(await status('known'), 403)
  assert.equal(await status('unknown', OWNER), 404)
  const response = await route.resource(new Request(`http://dsh${route.path}?session=known&view=work`), OWNER)
  assert.deepEqual([response.headers.get('cache-control'), await response.json()], ['no-store', { state: 'none' }])

  // Nothing but a full hash reaches Git, so no value can be read as an option.
  const ask = async (query: string): Promise<number> => (await route.resource(new Request(`http://dsh${route.path}?session=known&${query}`), OWNER)).status
  for (const query of ['', 'view=other', 'view=commit', 'view=commit&commit=--all', 'view=commit&commit=main', `view=diff&commit=${'a'.repeat(40)}`, 'view=checks&number=-1', 'view=checks&number=1.5']) assert.equal(await ask(query), 404, query)

  await fiber.dispose()
  assert.equal(route, undefined)
  assert.deepEqual(page(OWNER), [])
  rmSync(folder, { recursive: true })
})

test('no line of the graph has a status color', () => {
  const lanes = [...gitPanel.GIT_PANEL_STYLE.matchAll(/\[data-color="(\d)"\]\{--lane:([^}]+)\}/g)]
  assert.deepEqual(lanes.map(([, at]) => at), ['0', '1', '2', '3'])
  for (const [, , color] of lanes) assert.doesNotMatch(color!, /state-/)
})

test('the style closes its blocks and moves nothing with reduced motion', () => {
  const style = gitPanel.GIT_PANEL_STYLE
  assert.equal(style.split('{').length, style.split('}').length)
  const [still, moving] = style.split('@media (prefers-reduced-motion:no-preference)') as [string, string]
  assert.doesNotMatch(still, /animation/)
  for (const [, name] of moving.matchAll(/animation:([\w-]+)/g)) assert.ok(style.includes(`@keyframes ${name}{`))
})
