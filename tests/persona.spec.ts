import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import type { AssembleContext, PromptSection } from '@deepseek-ai/dsh-system-prompt'
import { apply } from '../src/persona.ts'

/** The persona text that a session of the given origin receives. */
function personaFor(origin?: 'subagent' | 'side' | 'rewind', isSeeded = false): string {
  const sections: PromptSection[] = []
  apply({
    systemPrompt: { getSectionOrder: () => 0, section: (section: PromptSection) => { sections.push(section) } },
  } as unknown as Context)
  const { text } = sections[0]!
  assert.ok(typeof text === 'function')
  return text({ session: { header: { origin, isSeeded } } } as unknown as AssembleContext)
}

test('every session the user talks to is Veda', () => {
  for (const origin of [undefined, 'side', 'rewind'] as const) assert.match(personaFor(origin, origin !== undefined), /^Your name is Veda/)
})

test('subagents get no persona, and a fork is told that it is not Veda', () => {
  assert.equal(personaFor('subagent'), '')
  assert.match(personaFor('subagent', true), /^You are a subagent, not Veda\./)
})
