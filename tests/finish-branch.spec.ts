import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, test } from 'node:test'
import { CannotFinishError, finishBranch, type CommandResult, type FinishOptions } from '../src/finish-branch.ts'

// Real Git repositories. Only GitHub is simulated.
process.env.GIT_CONFIG_GLOBAL = '/dev/null'
const folders: string[] = []
afterEach(() => { for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true }) })

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd, encoding: 'utf8', stdio: 'pipe' }).trim()
}

function commit(cwd: string, file: string, text = file): void {
  writeFileSync(path.join(cwd, file), text)
  git(cwd, 'add', file)
  git(cwd, 'commit', '--quiet', '-m', `Add ${file}`)
}

/** A main checkout with a worktree on the branch `feature`, which has one commit. */
function repository({ hosted = false } = {}) {
  const folder = realpathSync(mkdtempSync(path.join(tmpdir(), 'finish-branch-')))
  folders.push(folder)
  const main = path.join(folder, 'main')
  git(folder, 'init', '--quiet', '--initial-branch=main', main)
  git(main, 'config', 'user.name', 'Test')
  git(main, 'config', 'user.email', 'test@example.com')
  writeFileSync(path.join(main, '.gitignore'), '.agents/\nnode_modules/\n')
  commit(main, '.gitignore', '.agents/\nnode_modules/\n')
  if (hosted) {
    git(folder, 'init', '--quiet', '--bare', '--initial-branch=main', 'remote.git')
    git(main, 'remote', 'add', 'origin', path.join(folder, 'remote.git'))
    git(main, 'push', '--quiet', '-u', 'origin', 'main')
  }
  const worktree = path.join(main, '.agents/worktrees/feature')
  git(main, 'worktree', 'add', '--quiet', '-b', 'feature', worktree)
  commit(worktree, 'feature.txt')
  if (hosted) git(worktree, 'push', '--quiet', '-u', 'origin', 'feature')
  return { main, worktree, remote: path.join(folder, 'remote.git') }
}

const workflowRun = (conclusion: string): object => ({ workflowDatabaseId: 1, workflowName: 'CI', event: 'pull_request', status: 'completed', conclusion, createdAt: '2026-01-01T00:00:00Z', url: 'https://github.com/o/r/actions/runs/1' })

interface GitHub {
  pullRequest?: Record<string, unknown>
  /** What `gh pr checks` lists on each call. The last entry repeats. */
  checks?: { name: string, bucket: string, link: string }[][]
  /** What `gh run list` lists on each call. The last entry repeats. */
  runs?: object[][]
  annotations?: string
  /** Another pull request is merged just before this one. */
  conflictsAtMerge?: boolean
}

function finish(repo: { main: string, worktree: string, remote: string }, github: GitHub = {}, changes: Partial<FinishOptions> = {}) {
  let time = 0
  let merged = false
  const calls: string[] = []
  const head = git(repo.worktree, 'rev-parse', 'HEAD')
  const gh = (args: string[]): CommandResult => {
    const reply = (value: unknown): CommandResult => ({ stdout: typeof value === 'string' ? value : JSON.stringify(value), stderr: '', exitCode: 0 })
    if (args[0] === 'pr' && args[1] === 'view') {
      return reply({ number: 1, url: 'https://github.com/o/r/pull/1', state: merged ? 'MERGED' : 'OPEN', isDraft: false, isCrossRepository: false, headRefOid: head, baseRefName: 'main', mergeable: 'MERGEABLE', ...github.pullRequest })
    }
    if (args[0] === 'pr' && args[1] === 'checks') {
      const checks = github.checks ?? [[{ name: 'test', bucket: 'pass', link: 'https://github.com/o/r/actions/runs/1/job/2' }]]
      const current = checks.length > 1 ? checks.shift()! : checks[0]!
      return current.length > 0 ? reply(current) : { stdout: '', stderr: "no checks reported on the 'feature' branch", exitCode: 1 }
    }
    if (args[0] === 'run') {
      const runs = github.runs ?? [[workflowRun('success')]]
      return reply(runs.length > 1 ? runs.shift() : runs[0])
    }
    if (args.some(arg => arg.endsWith('/annotations'))) return reply(github.annotations ?? '')
    if (args.includes('repos/o/r/pulls/1/merge')) {
      if (github.conflictsAtMerge) {
        github.pullRequest = { mergeable: 'CONFLICTING' }
        return { stdout: '', stderr: 'gh: Pull Request has merge conflicts (HTTP 405)', exitCode: 1 }
      }
      assert.ok(args.includes(`sha=${head}`))
      merged = true
      git(repo.main, 'push', '--quiet', 'origin', 'feature:main')
      return reply({ merged: true })
    }
    throw new Error(`unexpected gh ${args.join(' ')}`)
  }
  const result = finishBranch({
    cwd: repo.worktree,
    method: 'squash',
    withoutCi: false,
    signal: new AbortController().signal,
    run: async (cwd, [program, ...args]) => {
      calls.push([program, ...args].join(' '))
      if (program === 'gh') return gh(args)
      const { stdout, stderr, status } = spawnSync(program, args, { cwd, encoding: 'utf8' })
      return { stdout, stderr, exitCode: status ?? 1 }
    },
    leaveWorktree: async primary => primary,
    sleep: async (ms) => { time += ms },
    now: () => time,
    ...changes,
  })
  return { result, isMerged: () => merged, waited: () => time, calls }
}

const branches = (cwd: string): string[] => git(cwd, 'branch', '--format=%(refname:short)').split('\n')
const refuses = (result: Promise<string>, message: RegExp): Promise<void> => assert.rejects(result, error => error instanceof CannotFinishError && message.test(error.message))

test('waits for CI, merges, removes the worktree and both branches, and updates main', async () => {
  const repo = repository({ hosted: true })
  const pending = [{ name: 'test', bucket: 'pending', link: '' }]
  const run = finish(repo, { checks: [pending, pending, [{ name: 'test', bucket: 'pass', link: '' }]] })
  assert.match(await run.result, /Removed the worktree and the branch feature/)
  assert.equal(run.waited(), 30_000)
  assert.ok(!existsSync(repo.worktree))
  assert.deepEqual(branches(repo.main), ['main'])
  assert.deepEqual(branches(repo.remote), ['main'])
  assert.ok(existsSync(path.join(repo.main, 'feature.txt')))
})

test('never merges on failed CI, even when told that CI is not needed', async () => {
  for (const bucket of ['fail', 'cancel']) {
    const repo = repository({ hosted: true })
    const run = finish(repo, { checks: [[{ name: 'test', bucket, link: 'https://github.com/o/r/actions/runs/1/job/2' }]] }, { withoutCi: true })
    await refuses(run.result, /CI failed/)
    assert.ok(!run.isMerged() && existsSync(repo.worktree))
  }
})

test('does not take the early check of another service for CI', async () => {
  const checks = [[{ name: 'preview', bucket: 'pass', link: 'https://example.com' }]]
  const early = finish(repository({ hosted: true }), { checks, runs: [[], [workflowRun('failure')]] })
  await refuses(early.result, /CI failed/)
  assert.ok(!early.isMerged())
  const external = finish(repository({ hosted: true }), { checks, runs: [[]] })
  await external.result
  assert.equal(external.waited(), 60_000)
})

test('merges without CI only when the user agreed', async () => {
  const none: GitHub = { checks: [[]] }
  const refused = finish(repository({ hosted: true }), none)
  await refuses(refused.result, /No CI ran/)
  assert.ok(!refused.isMerged())
  const agreed = finish(repository({ hosted: true }), none, { withoutCi: true })
  await agreed.result
  assert.ok(agreed.isMerged())
})

test('tells a job that never started apart from a failure', async () => {
  const blocked = { checks: [[{ name: 'test', bucket: 'fail', link: 'https://github.com/o/r/actions/runs/1/job/2' }]], annotations: 'The job was not started because recent account payments have failed or your spending limit needs to be increased.' }
  const refused = finish(repository({ hosted: true }), blocked)
  await refuses(refused.result, /did not start CI/)
  assert.ok(!refused.isMerged())
  const agreed = finish(repository({ hosted: true }), blocked, { withoutCi: true })
  await agreed.result
  assert.ok(agreed.isMerged())
})

test('gives up when CI does not end', async () => {
  const run = finish(repository({ hosted: true }), { checks: [[{ name: 'slow', bucket: 'pending', link: '' }]] })
  await refuses(run.result, /still running after 30 minutes/)
  assert.ok(!run.isMerged())
})

test('refuses a pull request that is not ready', async () => {
  for (const [pullRequest, message] of [
    [{ isDraft: true }, /draft/],
    [{ mergeable: 'CONFLICTING' }, /conflicts with main/],
    [{ state: 'CLOSED' }, /closed/],
    [{ headRefOid: 'a'.repeat(40) }, /Push or pull/],
  ] as const) {
    const run = finish(repository({ hosted: true }), { pullRequest })
    await refuses(run.result, message)
    assert.ok(!run.isMerged())
  }
})

test('explains a conflict that appears at the last moment', async () => {
  const repo = repository({ hosted: true })
  await refuses(finish(repo, { conflictsAtMerge: true }).result, /conflicts with main/)
  assert.ok(existsSync(repo.worktree))
})

test('only cleans up when the pull request is already merged', async () => {
  const repo = repository({ hosted: true })
  git(repo.worktree, 'push', '--quiet', 'origin', 'feature:main')
  const run = finish(repo, { pullRequest: { state: 'MERGED' } })
  await run.result
  assert.ok(!run.calls.some(call => call.includes('/merge')))
  assert.deepEqual(branches(repo.main), ['main'])
})

test('keeps commits that the merged pull request does not contain', async () => {
  const repo = repository({ hosted: true })
  const headRefOid = git(repo.worktree, 'rev-parse', 'HEAD')
  commit(repo.worktree, 'later.txt')
  await refuses(finish(repo, { pullRequest: { state: 'MERGED', headRefOid } }).result, /commits that it does not contain/)
  assert.ok(existsSync(path.join(repo.worktree, 'later.txt')))
})

test('keeps a remote branch that somebody pushed to after the merge', async () => {
  const repo = repository({ hosted: true })
  const run = finish(repo)
  git(repo.remote, 'update-ref', 'refs/heads/feature', git(repo.remote, 'commit-tree', 'feature^{tree}', '-p', 'feature', '-m', 'Later'))
  assert.match(await run.result, /Could not delete feature on origin/)
  assert.ok(branches(repo.remote).includes('feature'))
})

test('never removes uncommitted work, in this worktree or in one inside it', async () => {
  const dirty = repository()
  writeFileSync(path.join(dirty.worktree, 'draft.txt'), 'draft')
  await refuses(finish(dirty).result, /draft\.txt/)
  assert.ok(existsSync(path.join(dirty.worktree, 'draft.txt')))

  const outer = repository()
  const inner = path.join(outer.worktree, '.agents/worktrees/ticket')
  git(outer.worktree, 'worktree', 'add', '--quiet', '-b', 'ticket', inner)
  await refuses(finish(outer).result, /worktrees\/ticket/)
  assert.ok(existsSync(inner))
})

test('sees new files that the Git settings of the user hide', async () => {
  const repo = repository()
  git(repo.main, 'config', 'status.showUntrackedFiles', 'no')
  writeFileSync(path.join(repo.worktree, 'draft.txt'), 'draft')
  await refuses(finish(repo).result, /draft\.txt/)
  assert.ok(existsSync(path.join(repo.worktree, 'draft.txt')))
})

test('keeps work that is added while it waits for CI', async () => {
  const pending = [{ name: 'test', bucket: 'pending', link: '' }]
  const passed = [{ name: 'test', bucket: 'pass', link: '' }]
  const whileWaiting = async (work: (repo: ReturnType<typeof repository>) => void) => {
    const repo = repository({ hosted: true })
    const run = finish(repo, { checks: [pending, passed] }, { sleep: async () => work(repo) })
    const message = await run.result
    assert.ok(run.isMerged() && existsSync(repo.worktree) && branches(repo.main).includes('feature'))
    return { repo, message }
  }
  const committed = await whileWaiting(({ worktree }) => commit(worktree, 'later.txt'))
  assert.match(committed.message, /Merged .*\n.*new commits/)
  assert.equal(git(committed.repo.main, 'log', '-1', '--format=%s', 'feature'), 'Add later.txt')

  const nested = await whileWaiting(({ worktree }) => {
    git(worktree, 'worktree', 'add', '--quiet', '-b', 'ticket', '.agents/worktrees/ticket')
    writeFileSync(path.join(worktree, '.agents/worktrees/ticket/draft.txt'), 'draft')
  })
  assert.match(nested.message, /worktrees\/ticket/)
  assert.ok(existsSync(path.join(nested.repo.worktree, '.agents/worktrees/ticket/draft.txt')))
})

test('merges locally without a remote and keeps the user\'s uncommitted files', async () => {
  const repo = repository()
  commit(repo.worktree, 'second.txt')
  writeFileSync(path.join(repo.main, 'notes.txt'), 'mine')
  assert.match(await finish(repo).result, /Merged feature into main locally/)
  assert.equal(git(repo.main, 'rev-list', '--count', 'HEAD'), '2')
  assert.equal(git(repo.main, 'log', '-1', '--format=%s'), 'Add feature.txt')
  assert.equal(git(repo.main, 'status', '--porcelain'), '?? notes.txt')
  assert.ok(existsSync(path.join(repo.main, 'second.txt')) && !existsSync(repo.worktree))
  assert.deepEqual(branches(repo.main), ['main'])
})

test('keeps every commit with the merge method', async () => {
  const repo = repository()
  await finish(repo, {}, { method: 'merge' }).result
  assert.equal(git(repo.main, 'log', '-1', '--format=%s %P').split(' ').length, "Merge branch 'feature'".split(' ').length + 2)
})

test('changes nothing locally when main moved or would overwrite the user\'s file', async () => {
  const moved = repository()
  commit(moved.main, 'other.txt')
  await refuses(finish(moved).result, /main has new commits/)

  const overlap = repository()
  writeFileSync(path.join(overlap.main, 'feature.txt'), 'mine')
  await refuses(finish(overlap).result, /Nothing was merged/)
  assert.equal(git(overlap.main, 'rev-list', '--count', 'HEAD'), '1')
  assert.ok(existsSync(overlap.worktree))
})

test('merges locally into the branch the work started from, whatever the user has checked out', async () => {
  const fromMain = repository()
  git(fromMain.main, 'switch', '--quiet', '-c', 'experiment')
  commit(fromMain.main, 'experiment.txt')
  assert.match(await finish(fromMain).result, /Merged feature into main/)
  assert.equal(git(fromMain.main, 'log', '-1', '--format=%s', 'main'), 'Add feature.txt')
  assert.equal(git(fromMain.main, 'log', '-1', '--format=%s', 'experiment'), 'Add experiment.txt')

  const fromDevelop = repository()
  git(fromDevelop.main, 'switch', '--quiet', '-c', 'develop')
  commit(fromDevelop.main, 'develop.txt')
  git(fromDevelop.worktree, 'rebase', '--quiet', 'develop')
  assert.match(await finish(fromDevelop).result, /Merged feature into develop/)
  assert.equal(git(fromDevelop.main, 'log', '-1', '--format=%s', 'main'), 'Add .gitignore')
})

test('says that the work is merged when the session cannot leave the worktree', async () => {
  const repo = repository({ hosted: true })
  const run = finish(repo, {}, { leaveWorktree: async () => { throw new Error('directory is gone') } })
  assert.match(await run.result, /Merged .*\n.*directory is gone/)
  assert.ok(existsSync(repo.worktree))
})

test('finishes a branch that is checked out in the main checkout', async () => {
  const repo = repository({ hosted: true })
  git(repo.main, 'worktree', 'remove', repo.worktree)
  git(repo.main, 'switch', '--quiet', 'feature')
  await finish({ ...repo, worktree: repo.main }).result
  assert.deepEqual(branches(repo.main), ['main'])
  assert.ok(existsSync(path.join(repo.main, 'feature.txt')))
})
