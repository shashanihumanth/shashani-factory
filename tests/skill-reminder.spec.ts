import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import type { PreStepDecision } from '@deepseek-ai/dsh-agent'
import { createUserMessage, type MessageSource, type UserMessage } from '@deepseek-ai/dsh-llm'
import { apply } from '../src/skill-reminder.ts'

type Listener = (payload: unknown, next: () => Promise<PreStepDecision>) => Promise<PreStepDecision>

const message = (source: MessageSource): UserMessage => createUserMessage({ content: [{ type: 'text', text: 'hi' }], source })
const fromUser = message({ kind: 'user' })
const fromPlugin = message({ kind: 'skill-reminder' })

/** The reminder that one step adds, or undefined when it adds nothing. */
async function reminderFor({ messages = [fromUser], step = 1, origin, decision }: { messages?: UserMessage[], step?: number, origin?: string, decision?: PreStepDecision }) {
  const listeners: Listener[] = []
  apply({ on: (_event: string, listener: Listener) => { listeners.push(listener) } } as unknown as Context)
  const downstream = decision ?? { kind: 'enter', messages }
  const result = await listeners[0]!({ agent: { session: { header: { origin } } }, messages, step }, async () => downstream)
  if (result === downstream) return undefined
  assert.ok(result.kind === 'enter')
  assert.deepEqual(result.messages.slice(0, -1), messages)
  const block = result.messages.at(-1)!.content[0]!
  assert.ok(block.type === 'text')
  return block.text
}

test('reminds the agent at the start of a turn and when the user writes in the middle of one', async () => {
  assert.match(await reminderFor({}) ?? '', /`code-review` when code work is finished/)
  assert.ok(await reminderFor({ messages: [fromPlugin] }))
  assert.ok(await reminderFor({ step: 4 }))
})

test('stays silent when there is no new work', async () => {
  assert.equal(await reminderFor({ messages: [] }), undefined)
  assert.equal(await reminderFor({ messages: [], step: 4 }), undefined)
  assert.equal(await reminderFor({ messages: [fromPlugin], step: 4 }), undefined)
  assert.equal(await reminderFor({ decision: { kind: 'reject' } }), undefined)
})

test('subagents leave the review and the questions to the lead agent', async () => {
  assert.match(await reminderFor({ origin: 'subagent' }) ?? '', /Leave `code-review` to the lead agent/)
})

test('every bundled skill is named after its folder, and the agent can load the ones the reminder names', () => {
  const root = new URL('../skills/mattpocock/', import.meta.url)
  const skills = readdirSync(root, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name)
  assert.ok(skills.length > 0)
  const frontmatter = (skill: string): string => readFileSync(new URL(`${skill}/SKILL.md`, root), 'utf8').split('---\n')[1]!
  for (const skill of skills) assert.match(frontmatter(skill), new RegExp(`^name: ${skill}$`, 'm'))
  for (const skill of ['diagnosing-bugs', 'tdd', 'pr', 'code-review']) assert.doesNotMatch(frontmatter(skill), /^disable-model-invocation: true$/m)
})
