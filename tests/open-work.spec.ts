import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, test } from 'node:test'
import { rollupChecks, summarizeChecks } from '../src/checks.ts'
import { type Branch, type OpenWork, type PullRequests, readOpenWork, readPullRequests, splitTitle } from '../src/open-work.ts'

// Real Git repositories. Only GitHub is simulated.
process.env.GIT_CONFIG_GLOBAL = '/dev/null'
const folders: string[] = []
afterEach(() => { for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true }) })

let clock = 1_700_000_000
function git(cwd: string, ...args: string[]): string {
  // Every commit gets its own second, so the order is known.
  const date = `${clock++} +0000`
  return execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd, encoding: 'utf8', stdio: 'pipe', env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } }).trim()
}
const commit = (cwd: string, message: string): string => {
  git(cwd, 'commit', '--quiet', '--allow-empty', '-m', message)
  return git(cwd, 'rev-parse', 'HEAD')
}

function repository({ hosted = true } = {}): string {
  const folder = realpathSync(mkdtempSync(path.join(tmpdir(), 'open-work-')))
  folders.push(folder)
  const main = path.join(folder, 'main')
  git(folder, 'init', '--quiet', '--initial-branch=main', main)
  writeFileSync(path.join(main, '.gitignore'), '.agents/\n')
  git(main, 'add', '.gitignore')
  commit(main, 'Start (#1)')
  if (hosted) {
    git(folder, 'init', '--quiet', '--bare', '--initial-branch=main', 'remote.git')
    git(main, 'remote', 'add', 'origin', path.join(folder, 'remote.git'))
    git(main, 'push', '--quiet', '-u', 'origin', 'main')
  }
  return main
}
function worktree(from: string, name: string, base = 'main'): string {
  const folder = path.join(from, '.agents/worktrees', name.replaceAll('/', '-'))
  git(from, 'worktree', 'add', '--quiet', '-b', name, folder, base)
  return folder
}

const check = (conclusion: string, changes = {}) => ({ __typename: 'CheckRun' as const, name: 'test', workflowName: 'CI', status: conclusion === '' ? 'IN_PROGRESS' : 'COMPLETED', conclusion, detailsUrl: 'https://github.com/o/r/runs/1', startedAt: '2026-01-01T00:00:00Z', ...changes })
const pullRequest = (headRefName: string, headRefOid: string, changes = {}) => ({
  number: 7, url: 'https://github.com/o/r/pull/7', isCrossRepository: false, isDraft: false, mergeable: 'MERGEABLE', statusCheckRollup: [check('SUCCESS')], updatedAt: '2026-01-01T00:00:00Z', headRefName, headRefOid, ...changes,
})

const run = async (cwd: string, [command, ...args]: [string, ...string[]]) => {
  const { stdout, stderr, status } = spawnSync(command, args, { cwd, encoding: 'utf8' })
  return { stdout, stderr, exitCode: status ?? 1 }
}
async function read(cwd: string, github: Partial<PullRequests> | null = {}): Promise<Extract<OpenWork, { state: 'ready' }>> {
  const work = await readOpenWork(cwd, run, async () => github === null ? undefined : { open: [], merged: [], ...github })
  assert.equal(work.state, 'ready')
  return work as Extract<OpenWork, { state: 'ready' }>
}
const stages = (branches: Branch[]): Record<string, string> => Object.fromEntries(branches.map(({ name, stage }) => [name, stage]))

test('a pull request decides the stage of its branch', async () => {
  const main = repository()
  const folder = worktree(main, 'feature')
  const head = commit(folder, 'Add feature')
  const cases: [string, object][] = [
    ['ready', {}],
    ['running', { statusCheckRollup: [check('SUCCESS'), check('', { name: 'build' })] }],
    ['failed', { statusCheckRollup: [check('FAILURE'), check('', { name: 'build' })] }],
    ['unchecked', { statusCheckRollup: [] }],
    ['unchecked', { statusCheckRollup: [check('SKIPPED')] }],
    ['conflict', { mergeable: 'CONFLICTING', statusCheckRollup: [check('FAILURE')] }],
    ['draft', { isDraft: true }],
    ['failed', { isDraft: true, statusCheckRollup: [check('FAILURE')] }],
    // Somebody pushed a commit that this clone does not have.
    ['ready', { headRefOid: 'f'.repeat(40) }],
  ]
  for (const [stage, changes] of cases) {
    const { branches: [branch] } = await read(main, { open: [pullRequest('feature', head, changes)] })
    assert.equal(branch!.stage, stage, JSON.stringify(changes))
    assert.deepEqual(branch!.pullRequest, { number: 7, url: 'https://github.com/o/r/pull/7' })
  }
  commit(folder, 'Not pushed yet')
  assert.equal((await read(main, { open: [pullRequest('feature', head)] })).branches[0]!.stage, 'working')
})

test('a replaced run does not count, and a status of another service does', () => {
  const state = (rollup: Parameters<typeof rollupChecks>[0]) => summarizeChecks(rollupChecks(rollup), []).state
  assert.equal(state([check('SUCCESS', { startedAt: '2026-01-01T00:05:00Z' }), check('CANCELLED')]), 'passed')
  assert.equal(state([check('CANCELLED')]), 'failed')
  assert.equal(state([check('SUCCESS'), { __typename: 'StatusContext', context: 'deploy', state: 'PENDING', targetUrl: '', startedAt: '' }]), 'pending')
})

test('a merged branch waits for its cleanup, unless it has other work', async () => {
  const main = repository()
  const folder = worktree(main, 'feature')
  const head = commit(folder, 'Add feature')
  const merged = [pullRequest('feature', head)]
  assert.equal((await read(main, { merged })).branches[0]!.stage, 'cleanup')

  writeFileSync(path.join(folder, 'new.txt'), '')
  const [dirty] = (await read(main, { merged })).branches
  assert.deepEqual([dirty!.stage, dirty!.files], ['working', 1])
  rmSync(path.join(folder, 'new.txt'))
  commit(folder, 'More work under the same name')
  assert.equal((await read(main, { merged })).branches[0]!.stage, 'working')
})

test('without a remote, a merged branch waits for its cleanup and a new one does not', async () => {
  const main = repository({ hosted: false })
  commit(worktree(main, 'merged'), 'Add feature')
  git(main, 'merge', '--quiet', '--no-ff', '-m', 'Merge feature', 'merged')
  worktree(main, 'new')
  const work = await readOpenWork(main, run, () => assert.fail('GitHub was asked about a repository without a remote'))
  assert.equal(work.state, 'ready')
  if (work.state !== 'ready') return
  assert.deepEqual(stages(work.branches), { merged: 'cleanup', new: 'working' })
  assert.equal(work.offline, false)
})

test('the branch of the session comes first, then a stuck one, then the latest, and the default branch is not work', async () => {
  const main = repository()
  const first = worktree(main, 'first')
  commit(first, 'One')
  const second = commit(worktree(main, 'second'), 'Two')
  commit(worktree(main, 'third'), 'Three')
  const names = async (cwd: string) => (await read(cwd)).branches.map(({ name, current }) => current ? `${name}*` : name)
  assert.deepEqual(await names(main), ['third', 'second', 'first'])
  assert.deepEqual(await names(first), ['first*', 'third', 'second'])
  const { branches } = await read(first, { open: [pullRequest('second', second, { mergeable: 'CONFLICTING' })] })
  assert.deepEqual(branches.map(({ name }) => name), ['first', 'second', 'third'])
})

test('tickets are inside their integration branch, which counts what it merged', async () => {
  const main = repository()
  const spec = worktree(main, 'spec')
  for (const ticket of ['one', 'two']) {
    const folder = worktree(spec, ticket, 'spec')
    commit(folder, `Finish ${ticket}`)
    git(spec, 'merge', '--quiet', '--no-ff', '-m', `Merge ${ticket}`, ticket)
    git(spec, 'worktree', 'remove', folder)
    git(spec, 'branch', '-d', ticket)
  }
  // The latest default branch is brought in too, which is not a ticket.
  commit(main, 'Other work')
  git(spec, 'merge', '--quiet', '--no-ff', '-m', 'Merge main', 'main')
  const three = worktree(spec, 'three', 'spec')
  const { branches } = await read(three)
  assert.deepEqual(branches.map(({ name, merged, tickets }) => [name, merged, tickets.map(({ name, current }) => [name, current])]), [['spec', 2, [['three', true]]]])
})

test('research and prototype branches are kept apart, and work from elsewhere is listed', async () => {
  const main = repository()
  git(main, 'branch', 'research/fonts')
  git(main, 'branch', 'prototype/panel')
  const elsewhere = pullRequest('elsewhere', 'e'.repeat(40))
  const { branches, kept } = await read(main, { open: [elsewhere, pullRequest('fork', 'f'.repeat(40), { isCrossRepository: true })] })
  assert.deepEqual(kept, ['prototype/panel', 'research/fonts'])
  assert.deepEqual(stages(branches), { elsewhere: 'ready' })
})

test('recent commits link to their pull request and follow the newer default branch', async () => {
  const main = repository()
  for (const number of [2, 3, 4]) commit(main, `Change ${number} (#${number})`)
  const { recent } = await read(main, { merged: [pullRequest('gone', 'a'.repeat(40))] })
  assert.deepEqual(recent.map(({ title, pullRequest }) => [title, pullRequest?.url]), [4, 3, 2].map(number => [`Change ${number}`, `https://github.com/o/r/pull/${number}`]))

  git(main, 'push', '--quiet')
  git(main, 'reset', '--quiet', '--hard', 'HEAD~2')
  assert.equal((await read(main)).recent[0]!.title, 'Change 4 (#4)')
})

test('detached worktrees are listed, and removed folders are not', async () => {
  const main = repository()
  git(main, 'worktree', 'add', '--quiet', '--detach', path.join(main, '.agents/detached'))
  const gone = worktree(main, 'gone')
  commit(gone, 'Work that stays in the branch')
  rmSync(gone, { recursive: true })
  const { branches } = await read(main)
  assert.deepEqual(branches.map(({ name, stage }) => [name, stage]), [[`detached@${git(main, 'rev-parse', 'HEAD').slice(0, 7)}`, 'working'], ['gone', 'working']])
})

test('folders without a repository or a commit have no work', async () => {
  const folder = realpathSync(mkdtempSync(path.join(tmpdir(), 'open-work-')))
  folders.push(folder)
  assert.deepEqual(await readOpenWork(folder, run, async () => undefined), { state: 'none' })
  git(folder, 'init', '--quiet')
  assert.deepEqual(await readOpenWork(folder, run, async () => undefined), { state: 'none' })
})

test('without an answer from GitHub the stages come from Git, and the panel says so', async () => {
  const main = repository()
  commit(worktree(main, 'feature'), 'Add feature')
  const { branches, offline } = await read(main, null)
  assert.deepEqual([stages(branches), offline], [{ feature: 'working' }, true])
  assert.equal(await readPullRequests(async () => ({ stdout: '', stderr: 'not signed in', exitCode: 4 }), main), undefined)
})

test('squash and merge commits both link to their pull request', () => {
  const github: PullRequests = { open: [], merged: [{ number: 1, url: 'https://github.com/o/r/pull/1', isCrossRepository: false, headRefName: 'x', headRefOid: 'x' }] }
  const link = (number: number) => ({ number, url: `https://github.com/o/r/pull/${number}` })
  assert.deepEqual(splitTitle('Add a theme (#27)', github), { title: 'Add a theme', pullRequest: link(27) })
  assert.deepEqual(splitTitle('Merge pull request #21 from o/spec', github), { title: 'Merge pull request #21 from o/spec', pullRequest: link(21) })
  assert.deepEqual(splitTitle('Fix #21', github), { title: 'Fix #21' })
})
