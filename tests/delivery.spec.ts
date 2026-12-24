import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import { apply } from '../src/delivery.ts'

type Guard = (exec: { name: string, arguments: unknown }) => string | undefined
type Decision = { kind: string }
type Listener = (exec: { name: string, arguments: unknown, agent?: unknown }, next: () => Promise<Decision>) => Promise<Decision>
interface Tool { name: string, execute: (args: object, exec: object) => Promise<unknown> }

/** Loads the plugin into a dsh that has the worktree tools. */
function load(policy = 'ask') {
  const parts = {} as { text: (input: object) => string, guard: Guard, listener: Listener, tool: Tool }
  const scope = {
    approval: { overrideOf: () => undefined, config: { policy } },
    systemPrompt: { getSectionOrder: () => 0, section: ({ text }: { text: typeof parts.text }) => { parts.text = text } },
    tools: { guard: (guard: Guard) => { parts.guard = guard }, register: (tool: Tool) => { parts.tool = tool } },
    on: (_event: string, listener: Listener) => { parts.listener = listener },
  }
  apply({ inject: (services: string[], start: (scope: unknown) => void) => {
    assert.deepEqual(services, ['worktrees'])
    start(scope)
  } } as unknown as Context)
  return parts
}

const session = (origin?: string) => ({ session: { header: { origin } } })

test('only the lead agent is told to merge and clean up', () => {
  const { text } = load()
  assert.match(text(session()), /call finish_branch/)
  assert.match(text(session('subagent')), /finish_branch belongs to the lead agent/)
})

test('a subagent cannot finish a branch', async () => {
  await assert.rejects(load().tool.execute({}, { agent: session('subagent') }), /Only the lead agent/)
})

test('blocks direct merges, not text that mentions them', () => {
  const { guard } = load()
  const isBlocked = (command: string, name = 'bash'): boolean => guard({ name, arguments: { command } }) !== undefined
  for (const command of [
    'gh pr merge 5 --squash',
    'cd app && gh pr merge',
    'gh pr checks 5 --watch; GH_TOKEN=x gh pr merge 5',
    'echo "$(gh pr merge 5)"',
    'gh pr -R o/r merge 5',
    'gh api -X PUT repos/o/r/pulls/5/merge',
  ]) assert.ok(isBlocked(command), command)
  for (const command of ['gh pr view 5', 'git commit -m "Block gh pr merge"', 'grep "gh pr merge" README.md', 'gh api repos/o/r/pulls/5/files', 'git merge main']) assert.ok(!isBlocked(command), command)
  assert.ok(!isBlocked('gh pr merge', 'write'))
})

test('dsh asks the user before a merge without CI', async () => {
  const decide = async (name: string, args: unknown, kind = 'allow', policy = 'ask'): Promise<string> => (await load(policy).listener({ name, arguments: args, agent: session() }, async () => ({ kind }))).kind
  assert.equal(await decide('finish_branch', { without_ci: true }), 'ask')
  assert.equal(await decide('finish_branch', {}), 'allow')
  assert.equal(await decide('bash', { without_ci: true }), 'allow')
  assert.equal(await decide('finish_branch', { without_ci: true }, 'deny'), 'deny')
  // A session that never asks cannot get the user's consent.
  assert.equal(await decide('finish_branch', { without_ci: true }, 'allow', 'never'), 'deny')
})
