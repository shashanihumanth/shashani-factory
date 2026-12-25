/** Merges the current branch once its checks passed, then removes its worktree and branch. Knows Git and GitHub, not dsh. */
import { type Check, type CheckSummary, summarizeChecks, type WorkflowRun } from './checks.ts'

export interface CommandResult {
  stdout: string
  stderr: string
  exitCode: number
}

export interface FinishOptions {
  /** Any directory inside the checkout whose branch is finished. */
  cwd: string
  method: 'squash' | 'merge'
  /** The user agreed to merge although no CI ran. Never overrides a failed check. */
  withoutCi: boolean
  signal: AbortSignal
  run: (cwd: string, argv: [string, ...string[]]) => Promise<CommandResult>
  /** Moves the session out of the worktree and returns the directory it works in afterwards. */
  leaveWorktree: (primary: string) => Promise<string>
  sleep: (ms: number) => Promise<void>
  now: () => number
}

/** Nothing was merged or removed. The message tells the agent what to do next. */
export class CannotFinishError extends Error {
  override name = 'CannotFinishError'
}

interface PullRequest {
  number: number
  url: string
  state: 'OPEN' | 'CLOSED' | 'MERGED'
  isDraft: boolean
  isCrossRepository: boolean
  headRefOid: string
  baseRefName: string
  mergeable: string
}

export interface Worktree {
  path: string
  branch?: string
  head?: string
  /** Its folder is gone. */
  prunable?: true
}

const POLL_MS = 15_000
const MAX_WAIT_MS = 30 * 60_000
/** How long GitHub may take to list the first workflow run after a push. */
const FIRST_RUN_MS = 60_000
const PULL_REQUEST_FIELDS = 'number,url,state,isDraft,isCrossRepository,headRefOid,baseRefName,mergeable'
// GitHub's wording when an account is out of Actions minutes or has a billing problem.
const NEVER_STARTED = /was not started because/

export const lines = (text: string): string[] => text.split('\n').filter(line => line !== '')
const list = (items: { name: string, link: string }[]): string => items.map(({ name, link }) => `- ${name}: ${link}`).join('\n')

/** Reads `git worktree list --porcelain`. The main checkout comes first. */
export function parseWorktrees(porcelain: string): Worktree[] {
  return porcelain.trim().split('\n\n').map((entry) => {
    const field = (name: string): string | undefined => lines(entry).find(line => line === name || line.startsWith(`${name} `))?.slice(name.length + 1)
    const branch = field('branch')?.replace(/^refs\/heads\//, '')
    const head = field('HEAD')
    return {
      path: field('worktree')!,
      ...branch === undefined ? {} : { branch },
      ...head === undefined ? {} : { head },
      ...field('prunable') === undefined ? {} : { prunable: true },
    }
  })
}

export async function finishBranch(options: FinishOptions): Promise<string> {
  const { run, signal, method, withoutCi } = options
  const attempt = (cwd: string, ...argv: [string, ...string[]]): Promise<CommandResult> => {
    signal.throwIfAborted()
    return run(cwd, argv)
  }
  const command = async (cwd: string, ...argv: [string, ...string[]]): Promise<string> => {
    const { exitCode, stdout, stderr } = await attempt(cwd, ...argv)
    if (exitCode !== 0) throw new CannotFinishError(`\`${argv.join(' ')}\` failed: ${stderr.trim() || stdout.trim()}`)
    return stdout.trim()
  }
  const git = (cwd: string, ...args: string[]): Promise<string> => command(cwd, 'git', ...args)

  const top = await git(options.cwd, 'rev-parse', '--show-toplevel')
  const branch = (await attempt(top, 'git', 'symbolic-ref', '--quiet', '--short', 'HEAD')).stdout.trim()
  if (branch === '') throw new CannotFinishError('This checkout is not on a branch.')
  const head = await git(top, 'rev-parse', 'HEAD')
  const worktrees = await listWorktrees(top)
  const primary = worktrees[0]!
  const isLinked = top !== primary.path

  const unsaved = await findUnsaved()
  if (unsaved !== undefined) throw new CannotFinishError(unsaved)

  const remotes = lines(await git(top, 'remote'))
  return remotes.length === 0 ? finishLocally() : finishPullRequest()

  async function listWorktrees(cwd: string): Promise<Worktree[]> {
    return parseWorktrees(await git(cwd, 'worktree', 'list', '--porcelain'))
  }

  /** Says which work would be lost with this checkout. */
  async function findUnsaved(): Promise<string | undefined> {
    // The user's settings can hide new files, and `git worktree remove` would then delete them without a word.
    const changes = await git(top, 'status', '--porcelain', '--untracked-files=normal')
    if (changes !== '') return `This checkout has uncommitted changes. Commit yours. If some are not yours, leave them and ask the user:\n${changes}`
    // Git would delete them, with any uncommitted work, together with this worktree.
    const nested = isLinked ? (await listWorktrees(top)).filter(({ path }) => path.startsWith(`${top}/`)) : []
    if (nested.length > 0) return `Other worktrees are inside this one. Merge or keep their work, then remove them first:\n${nested.map(({ path }) => path).join('\n')}`
    return undefined
  }

  async function finishPullRequest(): Promise<string> {
    let pullRequest = await readPullRequest()
    if (pullRequest.state === 'OPEN') {
      pullRequest = await waitForChecks()
      if (pullRequest.state === 'OPEN') {
        const { pathname, host } = new URL(pullRequest.url)
        // Unlike `gh pr merge`, this never turns on auto-merge. GitHub refuses it when the head is another commit.
        const merge = await attempt(top, 'gh', 'api', '--hostname', host, '--method', 'PUT', `repos${pathname.replace('/pull/', '/pulls/')}/merge`, '-f', `merge_method=${method}`, '-f', `sha=${head}`)
        if (merge.exitCode !== 0) {
          // The base branch can move between the last check and the merge.
          refuseConflict(await readPullRequest())
          throw new CannotFinishError(`GitHub refused to merge ${pullRequest.url}: ${merge.stderr.trim()}`)
        }
        pullRequest = { ...pullRequest, state: 'MERGED' }
      }
    }
    if (pullRequest.state !== 'MERGED') throw new CannotFinishError(`${pullRequest.url} is closed without being merged. Ask the user what to do with it.`)
    const remote = (await attempt(top, 'git', 'config', `branch.${branch}.remote`)).stdout.trim() || (remotes.includes('origin') ? 'origin' : remotes[0]!)
    if (head !== pullRequest.headRefOid) await attempt(top, 'git', 'fetch', '--quiet', remote, `refs/pull/${pullRequest.number}/head`)
    if (head !== pullRequest.headRefOid && (await attempt(top, 'git', 'merge-base', '--is-ancestor', head, pullRequest.headRefOid)).exitCode !== 0) {
      throw new CannotFinishError(`${pullRequest.url} is merged, but this branch has commits that it does not contain. Move them to a new branch before you clean up.`)
    }
    return cleanUp(`Merged ${pullRequest.url} into ${pullRequest.baseRefName}.`, pullRequest.baseRefName, { remote, pullRequest })
  }

  async function readPullRequest(): Promise<PullRequest> {
    return JSON.parse(await command(top, 'gh', 'pr', 'view', '--json', PULL_REQUEST_FIELDS)) as PullRequest
  }

  function refuseConflict({ url, baseRefName, mergeable }: PullRequest): void {
    if (mergeable === 'CONFLICTING') throw new CannotFinishError(`${url} conflicts with ${baseRefName}. Fetch and merge the latest ${baseRefName} into this branch, resolve the conflicts, test, push and call finish_branch again.`)
  }

  /** Returns the pull request once it may be merged, or once somebody else merged it. */
  async function waitForChecks(): Promise<PullRequest> {
    const start = options.now()
    for (;;) {
      const pullRequest = await readPullRequest()
      const { url } = pullRequest
      if (pullRequest.state === 'MERGED') return pullRequest
      if (pullRequest.state === 'CLOSED') throw new CannotFinishError(`${url} was closed without being merged. Ask the user what to do with it.`)
      if (pullRequest.isDraft) throw new CannotFinishError(`${url} is a draft. Mark it ready for review once the work is complete.`)
      if (pullRequest.headRefOid !== head) throw new CannotFinishError(`${url} is at commit ${pullRequest.headRefOid}, but this branch is at ${head}. Push or pull so both are the same.`)
      // GitHub runs no pull request workflows while there is a conflict.
      refuseConflict(pullRequest)

      const summary = await readChecks(pullRequest)
      const waited = options.now() - start
      // Another service can report before GitHub has listed the workflow runs.
      if (summary.state === 'passed' && (summary.hasRuns || waited >= FIRST_RUN_MS)) return pullRequest
      if (summary.state === 'failed') {
        if (!await neverStarted(pullRequest, summary)) {
          throw new CannotFinishError(`CI failed on ${url}:\n${list(summary.items)}\nRead the log of a failed run with \`gh run view <run id> --log-failed\`.`)
        }
        if (withoutCi) return pullRequest
        throw new CannotFinishError(`GitHub did not start CI on ${url}, because the account is out of Actions minutes or has a billing problem. The code did not fail, so there is nothing to fix. ${ASK_WITHOUT_CI}`)
      }
      if (summary.state === 'none' && waited >= FIRST_RUN_MS) {
        if (withoutCi) return pullRequest
        throw new CannotFinishError(`No CI ran on ${url}. If the repository can have CI, add it. Otherwise: ${ASK_WITHOUT_CI}`)
      }
      if (waited >= MAX_WAIT_MS) throw new CannotFinishError(`CI on ${url} is still running after 30 minutes. Stop and tell the user:\n${list(summary.items)}`)
      await options.sleep(POLL_MS)
    }
  }

  async function readChecks({ url }: PullRequest): Promise<CheckSummary & { hasRuns: boolean }> {
    const { exitCode, stdout, stderr } = await attempt(top, 'gh', 'pr', 'checks', url, '--json', 'name,bucket,link')
    if (exitCode !== 0 && !stderr.includes('no checks reported')) throw new CannotFinishError(`Could not read the checks of ${url}: ${stderr.trim()}`)
    const checks = exitCode === 0 ? JSON.parse(stdout) as Check[] : []
    const repository = url.replace(/\/pull\/\d+$/, '')
    const runs = JSON.parse(await command(top, 'gh', 'run', 'list', '--repo', repository, '--commit', head, '--limit', '100', '--json', 'workflowDatabaseId,workflowName,event,status,conclusion,createdAt,url')) as WorkflowRun[]
    return { ...summarizeChecks(checks, runs), hasRuns: runs.length > 0 }
  }

  async function neverStarted({ url }: PullRequest, { items }: CheckSummary): Promise<boolean> {
    const { pathname, host } = new URL(url)
    for (const { link } of items) {
      const job = /\/job\/(\d+)$/.exec(link)?.[1]
      if (job === undefined) return false
      const annotations = await command(top, 'gh', 'api', '--hostname', host, `repos${pathname.replace(/\/pull\/\d+$/, '')}/check-runs/${job}/annotations`, '--jq', '.[].message')
      if (!NEVER_STARTED.test(annotations)) return false
    }
    return true
  }

  async function finishLocally(): Promise<string> {
    const base = await localBase()
    const baseCommit = await git(top, 'rev-parse', `refs/heads/${base}`)
    if (head === baseCommit) throw new CannotFinishError(`${branch} has no commits that ${base} does not have.`)
    if ((await attempt(top, 'git', 'merge-base', '--is-ancestor', baseCommit, head)).exitCode !== 0) {
      throw new CannotFinishError(`${base} has new commits. Merge ${base} into this branch, run the full checks again, then retry.`)
    }
    // The branch contains the base, so its files are the result of the merge and no checkout has to be touched to build it.
    const commit = async (message: string, ...parents: string[]): Promise<string> =>
      git(top, 'commit-tree', `${head}^{tree}`, ...parents.flatMap(parent => ['-p', parent]), '-m', message)
    const isSingle = await git(top, 'rev-list', '--count', `${baseCommit}..${head}`) === '1'
    const merged = method === 'merge' ? await commit(`Merge branch '${branch}'`, baseCommit, head)
      : isSingle ? head
        : await commit(await git(top, 'log', '--reverse', '--format=%B', `${baseCommit}..${head}`), baseCommit)

    const home = await leave()
    const holder = worktrees.find(worktree => worktree.branch === base)
    const moved = holder === undefined
      ? await attempt(home, 'git', 'update-ref', `refs/heads/${base}`, merged, baseCommit)
      : await attempt(holder.path, 'git', 'merge', '--ff-only', '--quiet', merged)
    if (moved.exitCode !== 0) {
      throw new CannotFinishError(`Could not update ${base}: ${moved.stderr.trim()}\nNothing was merged. ${top} still holds ${branch}, and the session is now in ${home}.`)
    }
    return cleanUp(`Merged ${branch} into ${base} locally. The repository has no remote.`, base, undefined, home)
  }

  /** Git does not record where a branch started. It is the candidate that leaves the fewest commits to merge. */
  async function localBase(): Promise<string> {
    let closest: { name: string, commits: number } | undefined
    for (const name of ['main', 'master', primary.branch]) {
      if (name === undefined || name === branch) continue
      const { exitCode, stdout } = await attempt(top, 'git', 'rev-list', '--count', `refs/heads/${name}..${head}`)
      if (exitCode === 0 && (closest === undefined || Number(stdout) < closest.commits)) closest = { name, commits: Number(stdout) }
    }
    if (closest === undefined) throw new CannotFinishError(`Could not tell which branch to merge ${branch} into.`)
    return closest.name
  }

  async function leave(): Promise<string> {
    return isLinked ? options.leaveWorktree(primary.path) : top
  }

  /** The work is merged by now, so a step that fails is reported and the others still run. */
  async function cleanUp(result: string, base: string, hosted?: { remote: string, pullRequest: PullRequest }, left?: string): Promise<string> {
    let home = left
    try {
      // Somebody can have worked here during the wait for CI.
      const unsaved = await git(top, 'rev-parse', `refs/heads/${branch}`) === head ? await findUnsaved() : `${branch} has new commits that are not merged. Move them to a new branch.`
      if (unsaved !== undefined) return `${result}\nThe worktree ${top} and the branch ${branch} are left. ${unsaved}`
      home ??= await leave()
    } catch (error) {
      return `${result}\nTell the user that the worktree ${top} and the branch ${branch} are left, because the cleanup could not start: ${error instanceof Error ? error.message : String(error)}`
    }
    const leftovers: string[] = []
    const step = async (what: string, ...argv: [string, ...string[]]): Promise<boolean> => {
      const { exitCode, stderr } = await attempt(home, ...argv)
      if (exitCode !== 0) leftovers.push(`- Could not ${what}: ${stderr.trim()}`)
      return exitCode === 0
    }

    if (hosted !== undefined) await step('fetch', 'git', 'fetch', '--quiet', hosted.remote)
    const isFree = isLinked
      ? await step(`remove the worktree ${top}`, 'git', 'worktree', 'remove', '--', top)
      : await step(`switch to ${base}`, 'git', 'switch', '--quiet', base)
    // -D, because Git cannot see that a squashed branch is merged. Every commit was compared above.
    if (isFree) await step(`delete the branch ${branch}`, 'git', 'branch', '--quiet', '-D', '--', branch)

    if (hosted !== undefined) {
      const { remote, pullRequest } = hosted
      if (!pullRequest.isCrossRepository) {
        const [remoteHead] = (await attempt(home, 'git', 'ls-remote', '--heads', remote, `refs/heads/${branch}`)).stdout.split('\t')
        // The lease keeps commits that somebody pushed after the merge.
        if (remoteHead) await step(`delete ${branch} on ${remote}`, 'git', 'push', '--quiet', `--force-with-lease=refs/heads/${branch}:${pullRequest.headRefOid}`, remote, `:refs/heads/${branch}`)
        await attempt(home, 'git', 'update-ref', '-d', `refs/remotes/${remote}/${branch}`)
      }
      const holder = (await listWorktrees(home)).find(worktree => worktree.branch === base)
      if (holder !== undefined) await step(`update ${base} in ${holder.path}`, 'git', '-C', holder.path, 'merge', '--ff-only', '--quiet', `refs/remotes/${remote}/${base}`)
      else await step(`update ${base}`, 'git', 'fetch', '--quiet', remote, `${base}:${base}`)
    }
    const cleaned = leftovers.length === 0 ? `Removed ${isLinked ? 'the worktree and ' : ''}the branch ${branch}.` : `Tell the user what is left:\n${leftovers.join('\n')}`
    return `${result}\n${cleaned}\nThe session now works in ${home}.`
  }
}

const ASK_WITHOUT_CI = 'Run the full checks locally, tell the user the result and that CI did not run, and ask whether to merge. If they agree, call finish_branch again with without_ci set to true.'
