/** Root row of the bundle. Each feature is its own subpath plugin with its own row in cordis.patch.yml. */
import type { Context } from '@deepseek-ai/cordis'

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Set while the root component is on. dsh loads client.js only then. */
    shashaniFactory: true
  }
}

export const name = 'shashani-factory'

export function apply(ctx: Context): void {
  ctx.provide('shashaniFactory', true)
}
