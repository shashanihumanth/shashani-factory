/** Shows `visual` and `prototype` code blocks of a reply as working pages. client.js draws them; this serves the style and checks the addresses of running apps. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from './index.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Set while blocks can be shown, so the preset only explains them then. */
    shashaniFactoryVisual: true
  }
}

export const name = 'shashani-factory-visual'
// The browser half belongs to the root component.
export const inject = ['shashaniFactory', 'webServer']

export const VISUAL_PATH = '/shashani-factory/visual'
/** The first request can start a build of the whole app. */
const CHECK_TIMEOUT_MS = 30_000

export const VISUAL_STYLE = [
  '.shashani-visual{display:flex;flex-direction:column;box-sizing:border-box;overflow:hidden;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:var(--dsw-font-xs-13)}',
  '.shashani-visual[data-fill]{height:100%;border:0;border-radius:0}',
  '.shashani-visual>header{display:flex;flex:none;align-items:center;gap:4px;min-height:28px;padding:6px 6px 6px 12px}',
  '.shashani-visual-title{flex:1;min-width:0;overflow:hidden;color:var(--dsw-alias-label-secondary);text-overflow:ellipsis;white-space:nowrap}',
  '.shashani-visual-icon{display:inline-grid;flex:none;place-items:center;width:28px;height:28px;padding:0;border:0;border-radius:var(--dsw-radius-sm);background:none;color:var(--dsw-alias-label-secondary);cursor:pointer}',
  '.shashani-visual-icon:hover{background:var(--dsw-alias-interactive-bg-hover)}',
  '.shashani-visual-icon:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}',
  '.shashani-visual-designs{flex:none;padding:0 12px 8px;overflow-x:auto}',
  '.shashani-visual-page{min-height:0;border-top:1px solid var(--dsw-alias-border-l1)}',
  '.shashani-visual[data-fill] .shashani-visual-page{flex:1}',
  '.shashani-visual iframe{display:block;width:100%;height:100%;border:0;color-scheme:normal}',
  // What a browser puts behind a page that sets no background.
  '.shashani-visual iframe[data-app]{background:#fff}',
  '.shashani-visual>footer,.shashani-visual-note{display:flex;flex:none;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 12px;border-top:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary)}',
  '.shashani-visual-note>span{flex:1;min-width:160px;overflow-wrap:anywhere}',
  '.shashani-visual-wait{height:160px;background:var(--dsw-alias-bg-skeleton)}',
  '@media (prefers-reduced-motion:no-preference){',
  '.shashani-visual-page>iframe{animation:shashani-visual-show .3s ease-out}',
  '.shashani-visual-wait{background:linear-gradient(100deg,transparent 30%,var(--dsw-alias-interactive-bg-hover) 50%,transparent 70%) 0 0/200% 100%,var(--dsw-alias-bg-skeleton);animation:shashani-visual-shimmer 1.6s linear infinite}}',
  '@keyframes shashani-visual-show{from{opacity:0}}',
  '@keyframes shashani-visual-shimmer{from{background-position:150% 0,0 0}to{background-position:-50% 0,0 0}}',
].join('')

export type AppState = 'ready' | 'stopped' | 'refused'

/** The address of a web app on this computer, but never of dsh itself on any of its names. */
export function localApp(address: string, dshPort: number | undefined): URL | undefined {
  const url = URL.parse(address)
  if (url === null || !/^https?:$/.test(url.protocol) || url.username || url.password) return undefined
  if (!/^(?:localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname)) return undefined
  const port = Number(url.port) || (url.protocol === 'https:' ? 443 : 80)
  return port === dshPort ? undefined : url
}

/** Whether the app runs and lets another page show it. A browser does not tell the page around a frame. */
export async function checkApp(url: URL, signal: AbortSignal): Promise<AppState> {
  try {
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.any([signal, AbortSignal.timeout(CHECK_TIMEOUT_MS)]) })
    // The app may have closed the connection by now, which is no reason to stop dsh.
    response.body?.cancel().catch(() => {})
    const ancestors = /(?:^|[;,])\s*frame-ancestors\s+([^;,]*)/i.exec(response.headers.get('content-security-policy') ?? '')?.[1]
    // Browsers ignore the older header when the newer one is there.
    const isRefused = ancestors === undefined ? response.headers.has('x-frame-options') : !/(?:^|\s)(?:\*|http:)(?:\s|$)/.test(ancestors)
    return isRefused ? 'refused' : 'ready'
  } catch (error) {
    // It runs, with a certificate that only a person can accept.
    const code = String(((error as Error).cause as { code?: unknown } | undefined)?.code)
    return /CERT|SELF_SIGNED|ISSUER/.test(code) ? 'refused' : 'stopped'
  }
}

export function apply(ctx: Context): void {
  ctx.provide('shashaniFactoryVisual', true)

  ctx.on('webserver/index-inject', (table, peer) => {
    table.push(
      // A guest sits at another computer, where the same address is another app.
      { kind: 'global', name: '__SHASHANI_FACTORY_VISUAL__', value: { path: peer.principal.kind === 'owner' ? VISUAL_PATH : null } },
      { kind: 'style', text: VISUAL_STYLE },
    )
  })

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: VISUAL_PATH,
    async resource(request, peer) {
      if (peer?.principal.kind !== 'owner') return new Response(null, { status: 403 })
      const url = localApp(new URL(request.url).searchParams.get('app') ?? '', ctx.webServer.port)
      if (url === undefined) return new Response(null, { status: 404 })
      return Response.json({ state: await checkApp(url, request.signal) }, { headers: { 'cache-control': 'no-store' } })
    },
  }))
}
