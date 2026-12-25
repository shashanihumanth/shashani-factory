/** The Git section of the session panel and the graph tab. client.js draws both from what this component serves. */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-api-session-controller'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-working-directory'
import { MAX_COMMITS, readChecks, readCommit, readDiff, readFile, readHistory } from './commits.ts'
import { type PullRequests, readOpenWork, readPullRequests, type Run } from './open-work.ts'
import { runCommand } from './run-command.ts'
import { pair } from './theme.ts'

export const name = 'shashani-factory-git-panel'
export const inject = ['agents', 'sandbox', 'sandboxPolicy', 'sessionController', 'subprocess', 'webServer', 'workingDirectory']

export const GIT_PATH = '/shashani-factory/git'
const HASH = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/
const COMMAND_TIMEOUT_MS = 10_000
/** How long pull requests are kept. A page can ask for newer ones, but not more often than every 2 seconds. */
const PULL_REQUESTS_MS = 30_000
const FRESH_PULL_REQUESTS_MS = 2_000

/** The colors of the lanes. The first is the default branch. None is a status color. client.js repeats the others. */
const LANES = ['var(--dsw-alias-link)', pair('graph-teal'), pair('graph-pink'), 'var(--dsw-alias-label-tertiary)']

/** Rows, focus and hover of the panel come from dsh. This adds the stages, the tickets, the graph tab and the motion. */
export const GIT_PANEL_STYLE = [
  '.shashani-git [data-ticket]{padding-inline-start:30px}',
  '.shashani-git [aria-current]{background:var(--dsw-alias-interactive-bg-hover)}',
  // dsh hides row actions until hover. A stuck branch shows what can be done about it.
  '.shashani-git [data-session-panel-row]>[data-row-part=menu]{opacity:1}',
  '.shashani-git-tab [data-stage]{display:inline-flex;align-items:center}',
  ':is(.shashani-git,.shashani-git-tab) [data-stage]{gap:5px;font-size:12px;white-space:nowrap;color:var(--dsw-alias-label-tertiary)}',
  ':is(.shashani-git,.shashani-git-tab) [data-stage] svg{width:14px;height:14px}',
  ':is(.shashani-git,.shashani-git-tab) [data-stage=ready]{color:var(--dsw-alias-state-success-primary)}',
  ':is(.shashani-git,.shashani-git-tab) [data-stage=failed]{color:var(--dsw-alias-state-error-primary)}',
  ':is(.shashani-git,.shashani-git-tab) :is([data-stage=conflict],[data-stage=cleanup]){color:var(--dsw-alias-state-warn-label)}',
  '.shashani-git-dot{box-sizing:border-box;width:7px;height:7px;margin:0 3.5px;border-radius:50%;corner-shape:round;background:currentColor;forced-color-adjust:none}',
  '.shashani-git-note{padding:6px 6px 2px;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:17px}',

  // The tab: the graph with the commit below it, or next to it when there is room.
  '.shashani-git-tab{height:100%;overflow-y:auto;container-type:size;color:var(--dsw-alias-label-primary);font:var(--dsw-font-xs-13)}',
  '.shashani-git-split{display:flex;flex-direction:column;height:100%}',
  '.shashani-git-split>section{display:flex;flex:1 1 0;flex-direction:column;min-width:0;min-height:0}',
  '.shashani-git-commit{border-top:1px solid var(--dsw-alias-border-l1)}',
  '.shashani-git-commit:last-child{flex-grow:1.4}',
  '@container (min-width:760px){.shashani-git-split{flex-direction:row}.shashani-git-commit{border-top:0;border-inline-start:1px solid var(--dsw-alias-border-l1)}}',
  // Too low for two lists that scroll. The graph keeps a few rows and the whole tab scrolls.
  '@container (max-width:759px) and (max-height:480px){.shashani-git-split{height:auto}.shashani-git-history:not(:last-child){flex:none;height:220px}.shashani-git-commit{flex:none}.shashani-git-commit .shashani-git-pane{overflow:visible}}',
  '.shashani-git-tab header{display:flex;flex:none;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px}',
  '.shashani-git-pane{flex:1;min-height:0;overflow:auto;padding:0 12px 12px;outline-offset:-2px}',
  '.shashani-git-history .shashani-git-pane{padding-inline:6px}',
  '.shashani-git-tab button:not([role=tab],[class*=" "]){font:inherit}',
  '.shashani-git-graph{margin-bottom:8px}',
  '.shashani-git-graph>button{display:flex;align-items:center;gap:6px;box-sizing:border-box;width:100%;height:28px;padding:0 6px 0 0;border:0;border-radius:var(--dsw-radius-sm);background:none;color:inherit;text-align:start;cursor:pointer;content-visibility:auto;contain-intrinsic-height:28px}',
  '.shashani-git-graph>button:hover{background:var(--dsw-alias-interactive-bg-hover)}',
  '.shashani-git-graph>button[aria-pressed=true]{background:var(--dsw-alias-interactive-bg-active)}',
  ':is(.shashani-git-graph,.shashani-git-files)>button:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}',
  '.shashani-git-graph>button>svg{flex:none;width:var(--graph);overflow:hidden}',
  '.shashani-git-graph path{fill:none;stroke:var(--lane);stroke-width:1.5}',
  '.shashani-git-graph circle{fill:var(--lane)}',
  ...LANES.map((token, color) => `.shashani-git-tab [data-color="${color}"]{--lane:${token}}`),
  '.shashani-git-title{flex:1;min-width:96px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
  '.shashani-git-quiet{color:var(--dsw-alias-label-tertiary);font-size:12px}',
  '.shashani-git-graph>[aria-pressed=true] .shashani-git-quiet{color:var(--dsw-alias-label-secondary)}',
  '.shashani-git-label{display:inline-flex;flex:0 1 auto;min-width:0;align-items:center;gap:3px;box-sizing:border-box;max-width:160px;height:18px;padding:0 5px;overflow:hidden;border:1px solid var(--dsw-alias-border-l3);border-radius:4px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px;white-space:nowrap}',
  '.shashani-git-label>span:last-child{overflow:hidden;text-overflow:ellipsis}',
  '.shashani-git-label[data-current]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font-weight:600}',
  '.shashani-git-named{display:inline-flex;flex:none}',
  // A narrow graph has room for one label.
  '.shashani-git-tab [data-when=narrow]{display:none}',
  '@container (max-width:479px){.shashani-git-graph .shashani-git-label~.shashani-git-label,.shashani-git-tab [data-when=wide]{display:none}.shashani-git-tab [data-when=narrow]{display:inline}}',
  '.shashani-git-details h3{margin:4px 0 8px;font-size:14px;font-weight:600;line-height:20px;overflow-wrap:anywhere}',
  '.shashani-git-details p{margin:8px 0;color:var(--dsw-alias-label-secondary);line-height:20px;white-space:pre-wrap;overflow-wrap:anywhere}',
  '.shashani-git-details a{color:var(--dsw-alias-link)}',
  '.shashani-git-fact{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-height:26px;color:var(--dsw-alias-label-secondary)}',
  '.shashani-git-fact svg{flex:none}',
  ':is(.shashani-git-fact code,.shashani-git-code){padding:2px 6px;border:0;border-radius:4px;background:var(--dsw-alias-markdown-inline-code);color:var(--dsw-alias-label-primary);font:12px/18px var(--ds-font-family-code,monospace)!important;overflow-wrap:anywhere}',
  '.shashani-git-code{cursor:pointer}',
  '.shashani-git-icon{display:inline-grid;flex:none;place-items:center;width:28px;height:28px;padding:0;border:0;border-radius:var(--dsw-radius-sm);background:none;color:var(--dsw-alias-label-secondary);cursor:pointer}',
  ':is(.shashani-git-icon,.shashani-git-code):hover{background:var(--dsw-alias-interactive-bg-hover)}',
  '.shashani-git-files{margin-top:8px;padding-top:8px;border-top:1px solid var(--dsw-alias-border-l1)}',
  '.shashani-git-files>*{display:flex;align-items:center;justify-content:space-between;gap:12px;box-sizing:border-box;width:100%;min-height:28px;padding:0 6px}',
  '.shashani-git-files>button{border:0;border-radius:var(--dsw-radius-sm);background:none;color:inherit;text-align:start;cursor:pointer}',
  '.shashani-git-files>button:hover{background:var(--dsw-alias-interactive-bg-hover)}',
  // A long path loses its start, because its end says which file it is.
  '.shashani-git-path{min-width:0;overflow:hidden;direction:rtl;text-align:left;text-overflow:ellipsis;white-space:nowrap}',
  '.shashani-git-changes{flex:none;font-size:12px}',
  '.shashani-git-changes>:first-child{color:var(--dsw-alias-state-success-primary)}',
  '.shashani-git-changes>:last-child{color:var(--dsw-alias-state-error-primary)}',
  '.shashani-git-picker{display:flex;align-items:center;gap:6px;max-width:100%;height:28px;margin-bottom:8px;padding:0 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm);background:none;color:inherit;cursor:pointer}',

  // High contrast removes the background that marks these rows.
  '@media (forced-colors:active){:is(.shashani-git [aria-current],.shashani-git-graph>[aria-pressed=true]){outline:1px solid Highlight;outline-offset:-1px}}',

  // The dot is drawn in steps, because smooth motion costs about twice the CPU.
  '@media (prefers-reduced-motion:no-preference){',
  '.shashani-git [data-session-panel-row]{animation:shashani-git-rise .3s cubic-bezier(.2,.8,.2,1) calc(min(var(--at,0),6)*30ms) backwards}',
  '.shashani-git [data-motion]{overflow:hidden;animation:shashani-git-unfold .24s cubic-bezier(.2,.8,.2,1)}',
  '.shashani-git [data-motion=fold]{animation:shashani-git-fold .2s ease-in forwards}',
  '.shashani-git [data-stage]{animation:shashani-git-rise .22s ease-out}',
  '.shashani-git-graph>[data-enter]{animation:shashani-git-rise .3s cubic-bezier(.2,.8,.2,1) calc(var(--at)*15ms) backwards}',
  '.shashani-git-graph>[data-enter] path{stroke-dasharray:1;animation:shashani-git-draw .4s ease-out calc(var(--at)*15ms) backwards}',
  '.shashani-git-graph>[data-enter] circle{transform-box:fill-box;transform-origin:center;animation:shashani-git-pop .3s cubic-bezier(.3,1.5,.5,1) calc(var(--at)*15ms + 100ms) backwards}',
  ':is(.shashani-git-commit .shashani-git-pane,.shashani-git-icon svg){animation:shashani-git-rise .22s ease-out}',
  '.shashani-git-dot{animation:shashani-git-wait 2s steps(6) infinite}}',
  '@keyframes shashani-git-rise{from{opacity:0;transform:translateY(5px)}}',
  '@keyframes shashani-git-unfold{from{height:0;min-height:0;opacity:0}to{height:28px;min-height:0}}',
  '@keyframes shashani-git-fold{from{height:28px;min-height:0}to{height:0;min-height:0;opacity:0}}',
  '@keyframes shashani-git-draw{from{stroke-dashoffset:1}}',
  '@keyframes shashani-git-pop{from{transform:scale(0)}}',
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
      { kind: 'global', name: '__SHASHANI_FACTORY_GIT_PANEL__', value: { path: GIT_PATH } },
      { kind: 'style', text: GIT_PANEL_STYLE },
    )
  })

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: GIT_PATH,
    async resource(request, peer) {
      if (peer?.principal.kind !== 'owner') return new Response(null, { status: 403 })
      const query = new URL(request.url).searchParams
      const agent = await findAgent(query.get('session') ?? '')
      if (agent === undefined) return new Response(null, { status: 404 })
      const { session } = agent
      const cwd = ctx.workingDirectory.get(session)
      const run: Run = (cwd, argv) => runCommand(ctx, session, cwd, argv, request.signal, COMMAND_TIMEOUT_MS)
      const answer = await read(session, cwd, run, query)
      return answer === undefined ? new Response(null, { status: 404 }) : Response.json(answer, { headers: { 'cache-control': 'no-store' } })
    },
  }))

  /** Undefined for a request that names nothing. */
  async function read(session: Agent['session'], cwd: string, run: Run, query: URLSearchParams): Promise<unknown> {
    const pullRequests = (primary: string) => cachedPullRequests(session, primary, query.has('fresh') ? FRESH_PULL_REQUESTS_MS : PULL_REQUESTS_MS)
    const [view, hash, path] = [query.get('view'), query.get('commit') ?? '', query.get('path')]
    if (view === 'work') return readOpenWork(cwd, run, pullRequests)
    // The graph only needs links, so it never waits for newer pull requests.
    if (view === 'history') return readHistory(cwd, run, primary => cachedPullRequests(session, primary, PULL_REQUESTS_MS), Math.min(Math.max(Number(query.get('limit')) || 200, 1), MAX_COMMITS), query.has('session-only'))
    if (view === 'checks') {
      const number = Number(query.get('number'))
      return Number.isSafeInteger(number) && number > 0 ? { state: await readChecks(cwd, run, number) } : undefined
    }
    if (!HASH.test(hash)) return undefined
    if (view === 'commit') return readCommit(cwd, run, hash)
    if (path === null) return undefined
    if (view === 'content') return readFile(cwd, run, hash, path)
    if (view === 'diff') return readDiff(cwd, run, hash, { path, ...query.has('from') ? { from: query.get('from')! } : {} })
    return undefined
  }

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
