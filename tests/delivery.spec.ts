import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import { apply } from '../src/delivery.ts'

type Guard = (exec: { name: string, arguments: unknown }) => string | undefined
type Decision = { kind: string }
type Listener = (exec: { name: string, arguments: unknown, agent?: unknown }, next: () => Promise<Decision>) => Promise<Decision>
interface Tool { name: string, execute: (args: object, exec: object) => Promise<unknown> }

/** Loads the plugin into a dsh that has the worktree tools. */
function load(policy = 'ask', cwd = tmpdir()) {
  const parts = { listeners: [] as Listener[] } as { text: (input: object) => string, guard: Guard, listeners: Listener[], tool: Tool }
  const scope = {
    approval: { overrideOf: () => undefined, config: { policy } },
    systemPrompt: { getSectionOrder: () => 0, section: ({ text }: { text: typeof parts.text }) => { parts.text = text } },
    tools: { guard: (guard: Guard) => { parts.guard = guard }, register: (tool: Tool) => { parts.tool = tool } },
    workingDirectory: { ensure: async () => cwd },
    sandboxPolicy: { resolve: () => ({ mode: 'danger-full-access' }) },
    subprocess: {
      resolveExecutable: async (program: string) => program,
      spawn: ({ argv: [program, ...args], cwd }: { argv: [string, ...string[]], cwd: string }) => {
        const { stdout, stderr, status } = spawnSync(program, args, { cwd, encoding: 'utf8' })
        const read = (text: string) => ({ readFrom: () => ({ text }) })
        return { done: Promise.resolve({ exitCode: status }), collected: { stdout: read(stdout), stderr: read(stderr) } }
      },
    },
    on: (_event: string, listener: Listener) => { parts.listeners.push(listener) },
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
    'timeout 60 gh pr merge 5',
    'bash -lc "gh pr merge 5"',
    'if npm test; then gh pr merge 5; fi',
    'cd app && gh pr merge',
    'gh pr checks 5 --watch; GH_TOKEN=x gh pr merge 5',
    'echo "$(gh pr merge 5)"',
    'gh pr -R o/r merge 5',
    'gh api -X PUT repos/o/r/pulls/5/merge',
  ]) assert.ok(isBlocked(command), command)
  for (const command of ['gh pr view 5', 'git commit -m "Block gh pr merge"', 'grep -c "gh pr merge" README.md', 'gh api repos/o/r/pulls/5/files', 'git merge main']) assert.ok(!isBlocked(command), command)
  assert.ok(!isBlocked('gh pr merge', 'write'))
})

test('dsh asks the user before a merge without CI', async () => {
  const decide = async (name: string, args: unknown, kind = 'allow', policy = 'ask'): Promise<string> => (await load(policy).listeners[1]!({ name, arguments: args, agent: session() }, async () => ({ kind }))).kind
  assert.equal(await decide('finish_branch', { without_ci: true }), 'ask')
  assert.equal(await decide('finish_branch', {}), 'allow')
  assert.equal(await decide('bash', { without_ci: true }), 'allow')
  assert.equal(await decide('finish_branch', { without_ci: true }, 'deny'), 'deny')
  // A session that never asks cannot get the user's consent.
  assert.equal(await decide('finish_branch', { without_ci: true }, 'allow', 'never'), 'deny')
})

test('stops the first step that changes the main checkout, and nothing else', async () => {
  const main = realpathSync(mkdtempSync(path.join(tmpdir(), 'delivery-')))
  try {
    const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: main, stdio: 'pipe' })
    const attempts = async (cwd: string, name: string, args: object, agent = session()): Promise<string[]> => {
      const listener = load('ask', cwd).listeners[0]!
      const send = async (toolStep: object) => (await listener({ name, arguments: args, agent, toolStep, signal: new AbortController().signal } as Parameters<Listener>[0], async () => ({ kind: 'allow' }))).kind
      const step = {}
      return [await send(step), await send(step), await send({})]
    }
    const edit = { file_path: 'a.txt' }
    const allowed = ['allow', 'allow', 'allow'], once = ['deny', 'deny', 'allow']
    assert.deepEqual(await attempts(main, 'edit', edit), allowed, 'not a repository')
    git('init', '--quiet')
    assert.deepEqual(await attempts(main, 'edit', edit), allowed, 'no commits yet')
    git('commit', '--quiet', '--allow-empty', '-m', 'Start')
    git('worktree', 'add', '--quiet', '-b', 'task', 'task')

    assert.deepEqual(await attempts(main, 'edit', edit), once)
    assert.deepEqual(await attempts(main, 'apply_patch', { input: '*** Begin Patch' }), once)
    assert.deepEqual(await attempts(main, 'bash', { command: 'npm test && git checkout -b task' }), once)
    assert.deepEqual(await attempts(main, 'bash', { command: 'git checkout main' }), allowed)
    assert.deepEqual(await attempts(main, 'read', edit), allowed)
    assert.deepEqual(await attempts(main, 'write', { file_path: path.join(tmpdir(), 'notes.md') }), allowed, 'outside the repository')
    assert.deepEqual(await attempts(main, 'edit', edit, session('subagent')), allowed)
    assert.deepEqual(await attempts(path.join(main, 'task'), 'edit', edit), allowed, 'in a worktree')
  } finally {
    rmSync(main, { recursive: true, force: true })
  }
})
