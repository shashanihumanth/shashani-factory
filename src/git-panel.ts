/** The Git section of the session panel. client.js draws it from what this component serves. */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-api-session-controller'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-working-directory'
import { type PullRequests, readOpenWork, readPullRequests } from './open-work.ts'
import { runCommand } from './run-command.ts'

export const name = 'shashani-factory-git-panel'
export const inject = ['agents', 'sandbox', 'sandboxPolicy', 'sessionController', 'subprocess', 'webServer', 'workingDirectory']

export const OPEN_WORK_PATH = '/shashani-factory/open-work'
const COMMAND_TIMEOUT_MS = 10_000
/** How long pull requests are kept. A page can ask for newer ones, but not more often than every 2 seconds. */
const PULL_REQUESTS_MS = 30_000
const FRESH_PULL_REQUESTS_MS = 2_000

/** Rows, focus and hover come from dsh. This adds the stages, the list of tickets and the motion. */
export const GIT_PANEL_STYLE = [
  '.shashani-git [data-ticket]{padding-inline-start:30px}',
  '.shashani-git [aria-current]{background:var(--dsw-alias-interactive-bg-hover)}',
  '.shashani-git [data-stage]{gap:5px;font-size:12px;white-space:nowrap;color:var(--dsw-alias-label-tertiary)}',
  '.shashani-git [data-stage] svg{width:14px;height:14px}',
  '.shashani-git [data-stage=ready]{color:var(--dsw-alias-state-success-primary)}',
  '.shashani-git [data-stage=failed]{color:var(--dsw-alias-state-error-primary)}',
  '.shashani-git :is([data-stage=conflict],[data-stage=cleanup]){color:var(--dsw-alias-state-warn-label)}',
  '.shashani-git-dot{box-sizing:border-box;width:7px;height:7px;margin:0 3.5px;border-radius:50%;corner-shape:round;background:currentColor;forced-color-adjust:none}',
  '.shashani-git-note{padding:6px 6px 2px;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:17px}',
  // The dot is drawn in steps, because smooth motion costs about twice the CPU.
  '@media (prefers-reduced-motion:no-preference){',
  '.shashani-git [data-session-panel-row]{animation:shashani-git-rise .3s cubic-bezier(.2,.8,.2,1) calc(min(var(--at,0),6)*30ms) backwards}',
  '.shashani-git [data-stage]{animation:shashani-git-rise .22s ease-out}',
  '.shashani-git-dot{animation:shashani-git-wait 2s steps(6) infinite}}',
  '@keyframes shashani-git-rise{from{opacity:0;transform:translateY(5px)}}',
  '@keyframes shashani-git-wait{0%,100%{opacity:1}50%{opacity:.25}}',
].join('')

export function apply(ctx: Context): void {
  const lifetime = new AbortController()
  ctx.effect(() => () => lifetime.abort())
  const pullRequests = new Map<string, { at: number, read: Promise<PullRequests | undefined> }>()

  // A guest of a shared dsh sees neither the section nor its data, which covers every branch of the repository.
  ctx.on('webserver/index-inject', (table, peer) => {
    if (peer.principal.kind !== 'owner') return
    table.push(
      { kind: 'global', name: '__SHASHANI_FACTORY_GIT_PANEL__', value: { openWork: OPEN_WORK_PATH } },
      { kind: 'style', text: GIT_PANEL_STYLE },
    )
  })

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: OPEN_WORK_PATH,
    async resource(request, peer) {
      if (peer?.principal.kind !== 'owner') return new Response(null, { status: 403 })
      const query = new URL(request.url).searchParams
      const agent = await findAgent(query.get('session') ?? '')
      if (agent === undefined) return new Response(null, { status: 404 })
      const { session } = agent
      const work = await readOpenWork(
        ctx.workingDirectory.get(session),
        (cwd, argv) => runCommand(ctx, session, cwd, argv, request.signal, COMMAND_TIMEOUT_MS),
        primary => cachedPullRequests(session, primary, query.has('fresh') ? FRESH_PULL_REQUESTS_MS : PULL_REQUESTS_MS),
      )
      return Response.json(work, { headers: { 'cache-control': 'no-store' } })
    },
  }))

  async function findAgent(id: string): Promise<Agent | undefined> {
    const sessionId = id as Agent['session']['id']
    // The controller resumes a session that is not running, but refuses those of subagents.
    const live = ctx.agents.get(sessionId)
    if (live !== undefined) return live
    const found = await ctx.sessionController.resolveAgent(sessionId)
    return 'agent' in found ? found.agent : undefined
  }

  /** Shared by every session and tab of a repository, so it must outlive the request that started it. */
  function cachedPullRequests(session: Agent['session'], primary: string, maxAge: number): Promise<PullRequests | undefined> {
    const known = pullRequests.get(primary)
    if (known !== undefined && Date.now() - known.at < maxAge) return known.read
    const read = readPullRequests((cwd, argv) => runCommand(ctx, session, cwd, argv, lifetime.signal, COMMAND_TIMEOUT_MS), primary)
      // No `gh` on this computer.
      .catch(() => undefined)
    pullRequests.set(primary, { at: Date.now(), read })
    return read
  }
}
