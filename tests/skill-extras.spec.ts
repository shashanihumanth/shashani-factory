import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import type { PreStepDecision } from '@deepseek-ai/dsh-agent'
import { createUserMessage, type MessageSource } from '@deepseek-ai/dsh-llm'
import type { PostToolDecision } from '@deepseek-ai/dsh-tools'
import { apply, EXTRAS, extrasFor } from '../src/skill-extras.ts'

type Listener = (...args: any[]) => Promise<any>

function listeners(): Record<string, Listener> {
  const found: Record<string, Listener> = {}
  apply({ on: (event: string, listener: Listener) => { found[event] = listener } } as unknown as Context)
  return found
}

const bundled = (skill: string): string => {
  const file = new URL(`../skills/mattpocock/${skill}/SKILL.md`, import.meta.url)
  return existsSync(file) ? `<skill_instructions>\n${readFileSync(file, 'utf8').split('\n---\n').slice(1).join('\n---\n').trim()}\n</skill_instructions>` : ''
}
const message = (source: MessageSource, text = source.kind === 'skill-invocation' ? bundled(source.name) : 'hi') => createUserMessage({ content: [{ type: 'text', text }], source })

test('every skill and file that is mapped exists, and every file is used', () => {
  const used = new Set(Object.values(EXTRAS).flat())
  const files = readdirSync(new URL('../skills/extras/', import.meta.url)).map(file => file.replace(/\.md$/, ''))
  assert.deepEqual([...used].sort(), files.sort())
  for (const skill of Object.keys(EXTRAS)) assert.ok(existsSync(new URL(`../skills/mattpocock/${skill}/SKILL.md`, import.meta.url)), skill)
})

test('the files that one set of rules points to exist', () => {
  const text = extrasFor('implement-spec')!
  const paths = [...text.matchAll(/`(\/[^`]+\.md)`/g)].map(match => match[1]!)
  assert.equal(paths.length, 2)
  for (const path of paths) assert.ok(existsSync(path), path)
  assert.doesNotMatch(text, /\{\{/)
})

test('follows a skill that the user started, and no other message', async () => {
  const messages = [message({ kind: 'user' }), message({ kind: 'skill-invocation', name: 'to-spec', form: 'instructions' }), message({ kind: 'skill-invocation', name: 'teach', form: 'instructions' })]
  const decision: PreStepDecision = await listeners()['agent/pre-step']!({}, async () => ({ kind: 'enter', messages }))
  assert.ok(decision.kind === 'enter')
  assert.deepEqual(decision.messages.map(({ source }) => source.kind), ['user', 'skill-invocation', 'skill-extras', 'skill-invocation'])
})

test('follows a skill that the agent loaded, and no failed or other call', async () => {
  const load = (name: string, skill: string, isError = false, text = bundled(skill)): Promise<PostToolDecision> =>
    listeners()['tools/post-execute']!({ name, arguments: { name: skill } }, { isError, content: [{ type: 'text', text }] }, async () => ({ kind: 'accept' }))
  const pr = await load('skill', 'pr')
  assert.ok(pr.kind === 'accept' && pr.content?.length === 2)
  assert.deepEqual(await load('skill', 'tdd'), { kind: 'accept' })
  assert.deepEqual(await load('skill', 'constructor'), { kind: 'accept' })
  assert.deepEqual(await load('skill', 'pr', true), { kind: 'accept' })
  assert.deepEqual(await load('read', 'pr'), { kind: 'accept' })
})

test('every skill with extras gets them, and a skill of the project with the same name does not', async () => {
  for (const skill of Object.keys(EXTRAS)) {
    const kinds = async (text?: string): Promise<string[]> => {
      const messages = [message({ kind: 'skill-invocation', name: skill, form: 'instructions' }, text)]
      const decision: PreStepDecision = await listeners()['agent/pre-step']!({}, async () => ({ kind: 'enter', messages }))
      return decision.kind === 'enter' ? decision.messages.map(({ source }) => source.kind) : []
    }
    assert.deepEqual(await kinds(), ['skill-invocation', 'skill-extras'], skill)
    assert.deepEqual(await kinds('Our own way to do this.'), ['skill-invocation'], skill)
  }
  const own = await listeners()['tools/post-execute']!({ name: 'skill', arguments: { name: 'pr' } }, { isError: false, content: [{ type: 'text', text: 'Our own way.' }] }, async () => ({ kind: 'accept' }))
  assert.deepEqual(own, { kind: 'accept' })
})
