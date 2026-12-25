import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test, type TestContext } from 'node:test'
import { createContext, runInContext } from 'node:vm'
import { Context, symbols } from '@deepseek-ai/cordis'
import * as deletion from '../src/session-deletion.ts'

const OWNER = { principal: { kind: 'owner' } }
const GUEST = { principal: { kind: 'guest' } }
type Header = { id: string, origin?: string, parentSession?: string }

const HEADERS: Header[] = [
  { id: 'main' },
  { id: 'child', origin: 'subagent', parentSession: 'main' },
  { id: 'grandchild', origin: 'subagent', parentSession: 'child' },
  { id: 'side', origin: 'side', parentSession: 'main' },
  { id: 'fork', parentSession: 'main' },
  { id: 'other' },
]

/** A dsh with these sessions on disk. `live` ones are loaded, and `held` ones belong to another dsh. */
async function start(t: TestContext, { live = [], held = [], hasCloser = true }: { live?: string[], held?: string[], hasCloser?: boolean } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'session-deletion-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const folder = (id: string): string => path.join(root, id)
  for (const { id } of HEADERS) {
    mkdirSync(folder(id))
    writeFileSync(path.join(folder(id), 'session.jsonl'), '')
  }
  const stored = (): Header[] => HEADERS.filter(({ id }) => existsSync(folder(id)))
  const log: string[] = []
  const members = new Set(['main', 'side', 'fork', 'other'])
  const archived = new Set(['other'])
  const pinned = new Set(['main'])
  const cached = new Set(HEADERS.map(({ id }) => id))
  const loaded = new Set(live)
  let isWorkspace = true

  const agent = (id: string) => ({
    id,
    ctx: { fiber: { parent: { fiber: { _disposables: [Object.assign(() => { loaded.delete(id); log.push(`close ${id}`) }, { [symbols.effect]: { label: hasCloser ? `agentLoop.scope(${id})` : 'renamed' } })] } } } },
  })
  const workspace = {
    getSessionHeaders: () => HEADERS.filter(({ id }) => members.has(id)),
    detachSession: async (id: string) => { members.delete(id) },
  }
  let route: any
  const ctx = new Context()
  const services = {
    agents: { get: (id: string) => loaded.has(id) ? agent(id) : undefined },
    sessionController: { resolveAgent: async (id: string) => { log.push(`load ${id}`) } },
    subagents: { drainDescendants: async () => {} },
    sessionPersistence: {
      list: async () => stored().map(header => ({ header, location: { kind: 'jsonl', path: path.join(folder(header.id), 'session.jsonl') } })),
      open: async (id: string) => {
        if (held.includes(id) || loaded.has(id)) throw Object.assign(new Error('owned'), { name: 'SessionAlreadyOwnedError' })
        return { close: async () => { log.push(`release ${id}`) } }
      },
    },
    sessionProjectionCache: { table: { delete: async (id: string) => cached.delete(id) } },
    workspaceRegistry: {
      get: (id: string) => isWorkspace && id === 'workspace' ? workspace : undefined,
      list: () => [workspace],
      delete: async () => { isWorkspace = false },
      get archivedSessionIds() { return [...archived] },
      get pinnedSessionIds() { return [...pinned] },
      archiveSession: async (id: string, options: unknown) => { assert.deepEqual(options, { stopActivity: true }); archived.add(id); pinned.delete(id); log.push(`archive ${id}`) },
      unarchiveSession: async (id: string) => { archived.delete(id) },
      pinSession: async (id: string) => { pinned.add(id) },
      unpinSession: async (id: string) => { pinned.delete(id) },
    },
    webServer: { register: (value: unknown) => { route = value; return () => { route = undefined } } },
  }
  for (const [key, value] of Object.entries(services)) ctx.provide(key as never, value as never)
  const removed: string[] = []
  ctx.on('api-session/removed' as never, ((id: string) => { removed.push(id) }) as never)
  ctx.on('workspace/session-activity' as never, (async ({ sessionId }: { sessionId: string }, next: () => Promise<unknown[]>) => [
    ...sessionId === 'main' ? [{ kind: 'turn' }, { kind: 'subagent', items: [{ id: 'child' }, { id: 'grandchild' }] }] : [], ...await next(),
  ]) as never)
  const fiber = await ctx.plugin(deletion)

  const ask = async (method: string, query: string, peer: unknown = OWNER, headers: Record<string, string> = { [deletion.DELETE_HEADER]: '1' }): Promise<{ status: number, body: any }> => {
    let status = 0
    let body = ''
    const response = { writeHead: (code: number) => { status = code; return response }, end: (text: string) => { body = text } }
    await route.handler({ method, url: `${route.path}?${query}`, headers }, response, peer)
    return { status, body: JSON.parse(body) }
  }
  return { ctx, fiber, ask, folder, log, removed, members, archived, pinned, cached, isWorkspace: () => isWorkspace, stored: () => stored().map(({ id }) => id), route: () => route }
}

test('a session takes subagents and side chats at every depth with it, but no forks', () => {
  const ids = (root: string, headers: Header[] = HEADERS): string[] => deletion.sessionTree(root as never, headers as never).map(({ id }) => id)
  assert.deepEqual(ids('main'), ['main', 'child', 'side', 'grandchild'])
  assert.deepEqual(ids('fork'), ['fork'])
  assert.deepEqual(ids('missing'), [])
  // A damaged log must not make it run forever.
  assert.deepEqual(ids('a', [{ id: 'a', origin: 'subagent', parentSession: 'b' }, { id: 'b', origin: 'subagent', parentSession: 'a' }]), ['a', 'b'])
})

test('deletes a loaded session with everything that belongs to it and leaves the rest', async (t) => {
  const dsh = await start(t, { live: ['main', 'child'] })
  assert.deepEqual((await dsh.ask('GET', 'session=main')).body, { sessions: 1, subagents: 2, sideChats: 1, working: { turn: 1, subagent: 2 } })
  assert.equal(dsh.stored().length, HEADERS.length)

  assert.deepEqual(await dsh.ask('POST', 'session=main'), { status: 200, body: { deleted: 1, failed: 0 } })
  assert.deepEqual(dsh.stored(), ['fork', 'other'])
  assert.deepEqual([...dsh.members], ['fork', 'other'])
  assert.deepEqual([...dsh.cached], ['fork', 'other'])
  assert.deepEqual([...dsh.archived], ['other'])
  assert.deepEqual([...dsh.pinned], [])
  assert.deepEqual(dsh.removed.toSorted(), ['child', 'grandchild', 'main', 'side'])
  // Work is stopped before anything closes, and nothing is left open.
  assert.deepEqual(dsh.log.filter(line => /^(?:archive|close)/.test(line)), ['archive main', 'archive side', 'close main', 'close child'])
  assert.equal(dsh.log.filter(line => line.startsWith('release')).length, 4)
})

test('deletes a workspace with its archived sessions', async (t) => {
  const dsh = await start(t)
  assert.deepEqual((await dsh.ask('GET', 'workspace=workspace')).body, { sessions: 3, subagents: 2, sideChats: 1, working: { turn: 1, subagent: 2 } })
  assert.deepEqual((await dsh.ask('POST', 'workspace=workspace')).body, { deleted: 3, failed: 0 })
  assert.deepEqual(dsh.stored(), [])
  assert.equal(dsh.isWorkspace(), false)
})

test('a session that another dsh uses stays complete, and so does its workspace', async (t) => {
  const dsh = await start(t, { held: ['child'] })
  assert.deepEqual((await dsh.ask('POST', 'workspace=workspace')).body, { deleted: 2, failed: 1, reason: 'in-use' })
  assert.deepEqual(dsh.stored(), ['main', 'child', 'grandchild', 'side'])
  assert.deepEqual([...dsh.members], ['main', 'side'])
  assert.deepEqual([[...dsh.archived], [...dsh.pinned]], [[], ['main']])
  assert.ok(dsh.isWorkspace())
})

test('a session that could not be deleted is closed, because dsh starts no subagents in it any more', async (t) => {
  const dsh = await start(t, { live: ['main'], held: ['child'] })
  assert.equal((await dsh.ask('POST', 'session=main')).body.reason, 'in-use')
  assert.ok(dsh.log.includes('close main'))
  // Loaded again once it is released, so that open pages show it again.
  assert.deepEqual(dsh.log.slice(-2), ['release main', 'load main'])
})

test('a delete that fails halfway leaves nothing of the sessions that are gone', { skip: process.getuid?.() === 0 }, async (t) => {
  const dsh = await start(t)
  chmodSync(dsh.folder('main'), 0o500)
  t.after(() => existsSync(dsh.folder('main')) && chmodSync(dsh.folder('main'), 0o700))
  assert.deepEqual((await dsh.ask('POST', 'session=main')).body, { deleted: 0, failed: 1, reason: 'error' })
  assert.deepEqual(dsh.stored(), ['main', 'fork', 'other'])
  assert.deepEqual([...dsh.cached], ['main', 'fork', 'other'])
  assert.deepEqual([...dsh.members], ['main', 'fork', 'other'])
  assert.deepEqual([[...dsh.archived], [...dsh.pinned]], [['other'], ['main']])

  chmodSync(dsh.folder('main'), 0o700)
  assert.deepEqual((await dsh.ask('POST', 'session=main')).body, { deleted: 1, failed: 0 })
  assert.deepEqual(dsh.stored(), ['fork', 'other'])
})

test('stops no work when this version of dsh cannot close a session', async (t) => {
  const dsh = await start(t, { live: ['child'], hasCloser: false })
  assert.deepEqual((await dsh.ask('POST', 'session=main')).body, { deleted: 0, failed: 1, reason: 'unsupported' })
  assert.deepEqual(dsh.log, ['load main'])
  assert.equal(dsh.stored().length, HEADERS.length)
})

test('only the owner can delete, and only from the page of dsh', async (t) => {
  const dsh = await start(t)
  const page = (peer: unknown): string[] => {
    const table: any[] = []
    dsh.ctx.emit('webserver/index-inject', table, peer as never)
    return table.map(({ kind }) => kind)
  }
  assert.deepEqual([page(OWNER), page(GUEST)], [['global', 'style'], []])
  // dsh refuses a request without a sign-in, because the route does not say otherwise.
  assert.equal(dsh.route().auth, undefined)
  assert.equal((await dsh.ask('POST', 'session=main', GUEST)).status, 403)
  assert.equal((await dsh.ask('GET', 'session=main', GUEST)).status, 403)
  assert.equal((await dsh.ask('POST', 'session=main', OWNER, {})).status, 403)
  assert.equal((await dsh.ask('PUT', 'session=main')).status, 405)
  for (const query of ['', 'session=missing', 'session=child', 'session=side', 'session=..', 'workspace=missing']) {
    assert.equal((await dsh.ask('GET', query)).status, 404, query)
    assert.deepEqual((await dsh.ask('POST', query)).body, { deleted: 0, failed: 0 }, query)
  }
  assert.equal(dsh.stored().length, HEADERS.length)
  await dsh.fiber.dispose()
  assert.equal(dsh.route(), undefined)
  assert.deepEqual(page(OWNER), [])
})

const client: any = createContext({ window: { __ModuleLoader__: { load() {} } }, URL })
runInContext(readFileSync(new URL('../client.js', import.meta.url), 'utf8'), client)

test('a new chat opens in the same workspace, but only when the deleted session was on the page', () => {
  const rows = [...HEADERS, { id: 'loose' }, { id: 'lost', origin: 'subagent', parentSession: 'lost' }]
  const after = (sessionId: string, before: string | undefined, now: string | undefined, isDeleted = true): string[] => {
    let open = before
    const started: string[] = []
    const back = client.keepWorkspace({
      sessions: { list: { getSnapshot: () => ({ byId: Object.fromEntries(rows.map(({ id, origin, parentSession }) => [id, { id, origin, parentId: parentSession, retainedBy: id === open ? { mainView: 1 } : {} }])) }) } },
      workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'first', sessionIds: ['other'] }, { workspaceId: 'second', sessionIds: ['main', 'side', 'fork'] }] }) } },
      uiWorkspace: { startSession: (id: string) => { started.push(id) } },
    }, sessionId)
    open = now
    back(isDeleted)
    return started
  }
  for (const page of ['main', 'child', 'grandchild', 'side']) {
    assert.deepEqual(after('main', page, undefined), ['second'], page)
    assert.deepEqual(after('main', page, page), ['second'], `${page}, and dsh has not closed the page yet`)
  }
  assert.deepEqual(after('main', 'main', undefined, false), ['second'], 'not deleted, but closed')
  assert.deepEqual(after('main', 'main', 'main', false), [], 'not deleted and still open')
  for (const page of ['other', 'fork', 'lost']) assert.deepEqual(after('main', page, page), [], `${page} is open`)
  assert.deepEqual(after('main', 'main', 'other'), [], 'the user moved on meanwhile')
  assert.deepEqual(after('main', undefined, undefined), [], 'no session was open')
  assert.deepEqual(after('loose', 'loose', undefined), [], 'it had no workspace')
})

test('the dialog says what is deleted and what is stopped', () => {
  const counts = (sessions: number, subagents: number, sideChats: number): string => client.deletionCounts({ sessions, subagents, sideChats })
  assert.equal(counts(1, 0, 0), '1 session')
  assert.equal(counts(4, 52, 0), '4 sessions and 52 subagent sessions')
  assert.equal(counts(1, 1, 2), '1 session, 1 subagent session and 2 side chats')
  assert.equal(counts(0, 0, 0), '')
  assert.equal(client.deletionWork({ turn: 1, job: 2, custom: 1 }), '1 reply in progress, 2 background jobs, 1 other task')
})
