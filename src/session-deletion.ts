/** Deletes sessions for good, which dsh cannot do. client.js adds the menu items and the dialogs; this counts and deletes. */
import { rm } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { type Context, symbols } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-api-session-controller'
import type {} from '@deepseek-ai/dsh-experimental-worktree'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type { SessionHeader, SessionId } from '@deepseek-ai/dsh-session'
import type { SessionHandle } from '@deepseek-ai/dsh-session-persistence'
import type {} from '@deepseek-ai/dsh-subagent'
import type { WorkspaceId } from '@deepseek-ai/dsh-workspace'

export const name = 'shashani-factory-session-deletion'
export const inject = ['agents', 'sessionController', 'sessionPersistence', 'sessionProjectionCache', 'subagents', 'webServer', 'workspaceRegistry']

export const SESSION_DELETION_PATH = '/shashani-factory/sessions'
/** Another site can make the browser send a plain request with the login cookie, but not one with this header. */
export const DELETE_HEADER = 'x-shashani-factory-delete'
const CLOSE_TIMEOUT_MS = 60_000
const CLAIM_RETRY_MS = 250
const CLAIM_TRIES = 20

export const SESSION_DELETION_STYLE = [
  '.shashani-delete{color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px}',
  '.shashani-delete p{margin:0 0 8px}',
  '.shashani-delete p:last-child{margin-bottom:0}',
  '.shashani-delete strong{color:var(--dsw-alias-label-primary);font-weight:600}',
  '.shashani-delete [role=alert]{color:var(--dsw-alias-state-error-primary)}',
  // The look of the delete button in dsh's own workspace dialog.
  '.shashani-delete-action:not(:disabled){color:var(--dsw-alias-state-error-primary)}',
].join('')

export interface DeletionPlan {
  sessions: number
  subagents: number
  sideChats: number
  /** Work that will be stopped, by the kind that dsh reports. */
  working: Record<string, number>
}

export type FailureReason = 'in-use' | 'unsupported' | 'error'

export interface DeletionResult {
  /** Main sessions, without what belongs to them. */
  deleted: number
  failed: number
  reason?: FailureReason
}

class DeletionRefused extends Error {
  readonly reason: FailureReason
  constructor(reason: FailureReason, message: string) {
    super(message)
    this.reason = reason
  }
}

/** Subagents and side chats cannot be reached without their session. A fork is a conversation of its own. */
const isAttached = ({ origin }: SessionHeader): boolean => origin === 'subagent' || origin === 'side'

/** The session and everything attached to it at any depth, parents first. */
export function sessionTree(root: SessionId, headers: readonly SessionHeader[]): SessionHeader[] {
  const tree = headers.filter(({ id }) => id === root)
  const seen = new Set([root])
  // Grows while it is read.
  for (const { id } of tree) {
    for (const header of headers) {
      if (header.parentSession !== id || !isAttached(header) || seen.has(header.id)) continue
      seen.add(header.id)
      tree.push(header)
    }
  }
  return tree
}

type Dispose = (() => unknown) & { [symbols.effect]?: { label: string } }

/** dsh hands the way to close a session only to whoever opened it, so this finds the cleanup that dsh itself runs when it stops. */
export function closerOf(agent: Agent): Dispose | undefined {
  const label = `agentLoop.scope(${agent.id})`
  const cleanups = agent.ctx.fiber.parent?.fiber._disposables as Iterable<Dispose> | undefined
  return [...cleanups ?? []].find(dispose => dispose[symbols.effect]?.label === label)
}

export function apply(ctx: Context): void {
  let last: Promise<unknown> = Promise.resolve()

  // Only the owner may delete, so a guest of a shared dsh does not see the menu items.
  ctx.on('webserver/index-inject', (table, peer) => {
    if (peer.principal.kind !== 'owner') return
    table.push(
      { kind: 'global', name: '__SHASHANI_FACTORY_SESSION_DELETION__', value: { path: SESSION_DELETION_PATH, header: DELETE_HEADER } },
      { kind: 'style', text: SESSION_DELETION_STYLE },
    )
  })

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: SESSION_DELETION_PATH,
    // A `resource` route of dsh can only read.
    async handler(request, response, peer) {
      if (peer?.principal.kind !== 'owner') return answer(response, 403)
      const query = new URL(request.url ?? '/', 'http://dsh').searchParams
      const target = { session: query.get('session') as SessionId | null, workspace: query.get('workspace') as WorkspaceId | null }
      try {
        if (request.method === 'GET') {
          const roots = await rootsOf(target)
          return answer(response, roots === undefined ? 404 : 200, roots && await plan(roots))
        }
        if (request.method !== 'POST') return answer(response, 405)
        if (request.headers[DELETE_HEADER] === undefined) return answer(response, 403)
        // One at a time, also when two pages ask. It goes on when the page is closed.
        const deletion = last.then(() => remove(target))
        last = deletion.catch(() => {})
        answer(response, 200, await deletion)
      } catch (error) {
        ctx.logger.warn(error)
        answer(response, 500)
      }
    },
  }))

  function answer(response: ServerResponse<IncomingMessage>, status: number, body?: unknown): void {
    response.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json' }).end(JSON.stringify(body ?? {}))
  }

  async function readHeaders(): Promise<SessionHeader[]> {
    return (await ctx.sessionPersistence.list()).map(({ header }) => header)
  }

  /** The main sessions that a request names, or undefined when it names nothing that can be deleted. */
  async function rootsOf({ session, workspace }: { session: SessionId | null, workspace: WorkspaceId | null }): Promise<SessionId[] | undefined> {
    if (workspace !== null) {
      const headers = ctx.workspaceRegistry.get(workspace)?.getSessionHeaders()
      const ids = new Set(headers?.map(({ id }) => id))
      // A side chat is a member too. It goes with its session, if that one is here.
      return headers?.filter(header => !isAttached(header) || !ids.has(header.parentSession!)).map(({ id }) => id)
    }
    const header = (await readHeaders()).find(({ id }) => id === session)
    return header === undefined || isAttached(header) ? undefined : [header.id]
  }

  async function plan(roots: readonly SessionId[]): Promise<DeletionPlan> {
    const headers = await readHeaders()
    const result: DeletionPlan = { sessions: 0, subagents: 0, sideChats: 0, working: {} }
    for (const root of roots) {
      for (const { id, origin } of sessionTree(root, headers)) {
        if (origin === 'subagent') {
          // Its session reports it.
          result.subagents++
          continue
        }
        result[origin === 'side' ? 'sideChats' : 'sessions']++
        const activity = await ctx.waterfall('workspace/session-activity', { sessionId: id }, async () => [])
        for (const { kind, items } of activity as readonly { kind: string, items?: readonly unknown[] }[]) {
          result.working[kind] = (result.working[kind] ?? 0) + (items?.length ?? 1)
        }
      }
    }
    return result
  }

  async function remove(target: { session: SessionId | null, workspace: WorkspaceId | null }): Promise<DeletionResult> {
    const result: DeletionResult = { deleted: 0, failed: 0 }
    const tried = new Set<SessionId>()
    // Read again after each round, because a session can start meanwhile.
    for (;;) {
      const next = (await rootsOf(target))?.filter(id => !tried.has(id)) ?? []
      if (next.length === 0) break
      for (const id of next) {
        tried.add(id)
        try {
          await removeTree(id)
          result.deleted++
        } catch (error) {
          ctx.logger.warn(error)
          result.failed++
          result.reason ??= error instanceof DeletionRefused ? error.reason : 'error'
          // Open pages dropped it when it was closed. Loading it again brings it back.
          await ctx.sessionController.resolveAgent(id)
        }
      }
    }
    if (target.workspace !== null && result.failed === 0) await ctx.workspaceRegistry.delete(target.workspace)
    return result
  }

  async function removeTree(root: SessionId): Promise<void> {
    const registry = ctx.workspaceRegistry
    const cache = cachedStates()
    const before = sessionTree(root, await readHeaders())
    // Checked before any work is stopped.
    for (const { id } of before) {
      const agent = ctx.agents.get(id)
      if (agent !== undefined && closerOf(agent) === undefined) throw new DeletionRefused('unsupported', `this version of dsh gives no way to close session ${id}`)
    }
    const wasPinned = registry.pinnedSessionIds.includes(root)
    const archived: SessionId[] = []
    const claims = new Map<SessionId, SessionHandle | undefined>()
    try {
      for (const { id, origin } of before) {
        if (origin === 'subagent' || registry.archivedSessionIds.includes(id)) continue
        // Stops the work, removes a clean worktree, and closes the session in every open page.
        await registry.archiveSession(id, { stopActivity: true })
        archived.push(id)
        const cleanup = await ctx.get('worktrees')?.cleanupOf(id, null)
        if (cleanup) await ctx.get('worktrees')?.cleanupOf(id, cleanup.revision)
      }
      for (const { id } of before) {
        const agent = ctx.agents.get(id)
        if (agent !== undefined) await inTime(ctx.subagents.drainDescendants([agent]), id)
      }
      // Until nothing is left that could write again. Parents first: after the drain above, dsh starts no subagents in a
      // session until it is loaded again, so it must also be closed when one of its subagents cannot be.
      for (;;) {
        const open = sessionTree(root, await readHeaders()).filter(({ id }) => !claims.has(id))
        if (open.length === 0) break
        for (const { id } of open) claims.set(id, await claim(id))
      }

      const stored = (await ctx.sessionPersistence.list()).filter(({ header }) => claims.has(header.id))
      const folders = new Map(stored.map(({ header: { id }, location }) => {
        const folder = location?.kind === 'jsonl' ? path.dirname(location.path) : undefined
        if (folder === undefined || path.basename(folder) !== id) throw new DeletionRefused('unsupported', `session ${id} is not stored in a folder of its own`)
        return [id, folder]
      }))
      // Children first, so a delete that fails halfway can be repeated from the session that is left.
      for (const id of [...claims.keys()].reverse()) {
        const folder = folders.get(id)
        if (folder !== undefined) await rm(folder, { recursive: true, force: true })
        // Holds the title and other parts of the conversation.
        await cache.delete(id)
        for (const workspace of registry.list()) await workspace.detachSession(id)
        await registry.unpinSession(id)
        await registry.unarchiveSession(id)
        ctx.emit('api-session/removed', id)
      }
    } catch (error) {
      for (const id of archived) await registry.unarchiveSession(id)
      if (wasPinned) await registry.pinSession(root)
      throw error
    } finally {
      for (const handle of claims.values()) await handle?.close().catch(error => ctx.logger.warn(error))
    }
  }

  /** Closes a session and keeps it closed: dsh lets only one owner write to it, and that is now us. */
  async function claim(id: SessionId): Promise<SessionHandle | undefined> {
    for (let tries = 1; ; tries++) {
      const agent = ctx.agents.get(id)
      if (agent !== undefined) {
        const close = closerOf(agent)
        if (close === undefined) throw new DeletionRefused('unsupported', `this version of dsh gives no way to close session ${id}`)
        await inTime(Promise.resolve(close()), id)
      }
      try {
        return await ctx.sessionPersistence.open(id, 'write')
      } catch (error) {
        // Never stored, or damaged: nothing can write to it, and a damaged session can still be deleted.
        if ((error as Error).name !== 'SessionAlreadyOwnedError') return undefined
        // An open page may have loaded it again just now. Otherwise another dsh has it.
        if (tries === CLAIM_TRIES) throw new DeletionRefused('in-use', `session ${id} is in use`)
        await sleep(CLAIM_RETRY_MS)
      }
    }
  }

  async function inTime(work: Promise<unknown>, id: SessionId): Promise<void> {
    const timer = new AbortController()
    const timeout = sleep(CLOSE_TIMEOUT_MS, undefined, { signal: timer.signal }).then(() => {
      throw new DeletionRefused('in-use', `session ${id} did not stop in time`)
    })
    try {
      await Promise.race([work, timeout])
    } finally {
      timer.abort()
      timeout.catch(() => {})
    }
  }

  /** dsh never deletes from this table, so it has no method for it. */
  function cachedStates(): { delete: (id: SessionId) => Promise<unknown> } {
    const { table } = ctx.get('sessionProjectionCache' as never) as unknown as { table?: { delete?: (id: SessionId) => Promise<unknown> } }
    if (typeof table?.delete !== 'function') throw new DeletionRefused('unsupported', 'this version of dsh keeps session states elsewhere')
    return table as { delete: (id: SessionId) => Promise<unknown> }
  }
}
