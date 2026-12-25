/** Adds our own rules to a bundled skill at the moment it is loaded, so the skill files stay unchanged. Mounted by the Factory preset, not by the bundle patch. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent'
import { createUserMessage, type ContextFormed, type UserMessage } from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-skill'
import type {} from '@deepseek-ai/dsh-tools'

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    'skill-extras': { kind: 'skill-extras' } & ContextFormed
  }
}

export const name = 'shashani-factory-skill-extras'

const SKILLS_DIR = fileURLToPath(new URL('../skills/mattpocock', import.meta.url))
const EXTRAS_DIR = fileURLToPath(new URL('../skills/extras', import.meta.url))

/** The files in skills/extras that each skill gets, in reading order. */
export const EXTRAS: Record<string, string[]> = {
  'setup-matt-pocock-skills': ['labels', 'stop'],
  'grill-with-docs': ['stop'],
  prototype: ['visuals'],
  'to-spec': ['labels', 'stop', 'visuals'],
  'to-tickets': ['labels', 'stop', 'visuals'],
  triage: ['labels'],
  wayfinder: ['wayfinder', 'stop'],
  implement: ['implement', 'tickets', 'screenshots'],
  'implement-spec': ['implement-spec', 'screenshots'],
  pr: ['screenshots'],
}

export function extrasFor(skill: string): string | undefined {
  const files = Object.hasOwn(EXTRAS, skill) ? EXTRAS[skill] : undefined
  if (files === undefined) return undefined
  const text = files.map(file => readFileSync(`${EXTRAS_DIR}/${file}.md`, 'utf8').trim()).join('\n\n').replaceAll('{{extras}}', EXTRAS_DIR)
  return `<skill_additions name="${skill}">\nThese rules come with the skill above. Where they differ from it, follow these.\n\n${text}\n</skill_additions>`
}

/** A skill of the project can have the same name and replaces ours. dsh reports only the name, so the text decides. */
function extrasForLoaded(skill: string, content: UserMessage['content']): string | undefined {
  const extras = extrasFor(skill)
  if (extras === undefined) return undefined
  const body = readFileSync(`${SKILLS_DIR}/${skill}/SKILL.md`, 'utf8').replace(/^---\n[^]*?\n---\n/, '').trim()
  return content.some(part => part.type === 'text' && part.text.includes(body)) ? extras : undefined
}

export function apply(ctx: Context): void {
  // The user typed `/name`: dsh adds the skill to the step as its own message.
  ctx.on('agent/pre-step', async (_step, next) => {
    const decision = await next()
    if (decision.kind === 'reject') return decision
    const messages = decision.messages.flatMap((message) => {
      const extras = message.source.kind === 'skill-invocation' ? extrasForLoaded(message.source.name, message.content) : undefined
      if (extras === undefined) return [message]
      return [message, createUserMessage({ content: [{ type: 'text', text: extras }], source: { kind: 'skill-extras', form: 'instructions' } })]
    })
    return { ...decision, messages }
  }, { prepend: true })

  // The agent loaded the skill itself: it is the result of the `skill` tool.
  ctx.on('tools/post-execute', async (exec, result, next) => {
    const decision = await next()
    const extras = exec.name === 'skill' && !result.isError ? extrasForLoaded((exec.arguments as { name: string }).name, result.content) : undefined
    if (extras === undefined || decision.kind !== 'accept' || decision.value !== undefined) return decision
    return { ...decision, content: [...decision.content ?? result.content, { type: 'text', text: extras }] }
  })
}
