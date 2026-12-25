/** Registers the Factory agent preset: the plugins of dsh's Standard preset plus our own. */
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/cordis-plugin-loader'
import type { PresetDefinition } from '@deepseek-ai/dsh-agent-preset-registry'

export const name = 'shashani-factory-agent-preset'
export const inject = ['agentPresets', 'loader']

const SKILL_DIRS = ['mattpocock', 'factory'].map(directory => fileURLToPath(new URL(`../skills/${directory}`, import.meta.url)))
const BASE_ROW = 'preset-standard'

export async function* apply(ctx: Context): AsyncGenerator<() => Promise<void>, void, void> {
  // Read from the running dsh instead of copied, so dsh updates and the user's own changes carry over.
  const base = [...ctx.loader.entries()].find(entry => entry.options.id === BASE_ROW)?.options.config as PresetDefinition | undefined
  if (!base?.plugins) {
    throw new Error(`${name}: the Factory preset builds on the "${BASE_ROW}" row, which this dsh does not have`)
  }
  yield await ctx.agentPresets.register({
    id: 'factory',
    name: 'Factory',
    description: 'AI agents carry work from a ticket or alert through planning, isolated coding, automated testing, and review all the way to production.',
    order: 0,
    // Cloned because dsh writes generated ids into the rows it mounts.
    plugins: [
      ...structuredClone(base.plugins),
      { id: 'factory-delivery', name: 'shashani-factory/delivery' },
      { id: 'factory-persona', name: 'shashani-factory/persona' },
      {
        id: 'factory-skills',
        name: '@deepseek-ai/dsh-skill-filesystem',
        // Standard's own row still provides the user's and the project's skills.
        config: { providerName: 'shashani-factory', includeDefaultRoots: false, customSkillDirs: SKILL_DIRS, watch: false },
      },
      { id: 'factory-skill-extras', name: 'shashani-factory/skill-extras' },
      { id: 'factory-skill-reminder', name: 'shashani-factory/skill-reminder' },
      { id: 'factory-visual-guide', name: 'shashani-factory/visual-guide' },
    ],
  })
}
