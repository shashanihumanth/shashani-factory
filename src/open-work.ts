/** Finds the open branches of a repository and the stage each one is in. Knows Git and GitHub, not dsh. */
import { type RollupEntry, rollupChecks, summarizeChecks } from './checks.ts'
import path from 'node:path'
import { type CommandResult, parseWorktrees, type Worktree } from './finish-branch.ts'

export type Stage = 'working' | 'draft' | 'running' | 'failed' | 'conflict' | 'unchecked' | 'ready' | 'cleanup'

export interface Branch {
  name: string
  stage: Stage
  /** Uncommitted files in its worktree. */
  files: number
  /** The session works on it. */
  current: boolean
  pullRequest?: { number: number, url: string }
  /** Branches whose worktrees are inside this one, as `/implement-spec` creates them. */
  tickets: Branch[]
  /** Branches that were merged into this one. */
  merged: number
}

export interface Commit {
  hash: string
  title: string
  /** From the `(#27)` that GitHub adds to a squashed commit. */
  pullRequest?: { number: number, url: string }
}

export type OpenWork =
  /** Not a repository, or one without commits. */
  | { state: 'none' }
  | {
    state: 'ready'
    /** The branch of the session first, then those that are stuck, then the latest. */
    branches: Branch[]
    /** Research and prototype branches, which stay after their work is done. */
    kept: string[]
    /** The latest commits of the default branch. */
    recent: Commit[]
    /** The repository has a remote, but GitHub gave no answer, so stages come from Git alone. */
    offline: boolean
  }

interface PullRequest {
  number: number
  url: string
  isCrossRepository: boolean
  headRefName: string
  headRefOid: string
}

interface OpenPullRequest extends PullRequest {
  isDraft: boolean
  mergeable: string
  statusCheckRollup: RollupEntry[]
  updatedAt: string
}

export interface PullRequests {
  open: OpenPullRequest[]
  merged: PullRequest[]
}

/** Gets the main checkout, so all worktrees share one answer. */
export type ReadPullRequests = (primary: string) => Promise<PullRequests | undefined>

export type Run = (cwd: string, argv: [string, ...string[]]) => Promise<CommandResult>

const KEPT = /^(?:research|prototype)\//
const FIELDS = 'number,url,isCrossRepository,headRefName,headRefOid'
const RECENT_COMMITS = 3

const lines = (text: string): string[] => text.split('\n').filter(line => line !== '')

/** Undefined when GitHub cannot be read: no `gh`, not signed in, offline, or another host. */
export async function readPullRequests(run: Run, cwd: string): Promise<PullRequests | undefined> {
  // shortcut: the latest 100 of each, read more pages when a repository has more open pull requests.
  const list = (state: string, fields: string): Promise<CommandResult> => run(cwd, ['gh', 'pr', 'list', '--state', state, '--limit', '100', '--json', fields])
  const [open, merged] = await Promise.all([list('open', `${FIELDS},isDraft,mergeable,statusCheckRollup,updatedAt`), list('merged', FIELDS)])
  if (open.exitCode !== 0 || merged.exitCode !== 0) return undefined
  return { open: JSON.parse(open.stdout) as OpenPullRequest[], merged: JSON.parse(merged.stdout) as PullRequest[] }
}

export interface Repository {
  /** The checkout that the session works in. */
  top: string
  /** The main checkout, which is the same for every worktree. */
  primary: Worktree
  worktrees: Worktree[]
  refs: Map<string, { hash: string, date: number }>
  remote: string | undefined
  /** The default branch: the local one when it has everything the remote has, otherwise the remote one. */
  base: { name: string, ref: string }
  git: (cwd: string, ...args: string[]) => Promise<string>
  /** Undefined when one of the commits is not in this clone. */
  isAncestor: (one: string, other: string) => Promise<boolean | undefined>
}

/** Undefined for a folder that is not a repository, and for a repository without commits. */
export async function readRepository(cwd: string, run: Run): Promise<Repository | undefined> {
  const git = async (directory: string, ...args: string[]): Promise<string> => {
    const { exitCode, stdout, stderr } = await run(directory, ['git', ...args])
    if (exitCode !== 0) throw new Error(`git ${args[0]} failed: ${stderr.trim()}`)
    return stdout
  }
  const isAncestor = async (one: string, other: string): Promise<boolean | undefined> => {
    if (one === other) return true
    const { exitCode } = await run(cwd, ['git', 'merge-base', '--is-ancestor', one, other])
    return exitCode === 0 ? true : exitCode === 1 ? false : undefined
  }

  const located = await run(cwd, ['git', 'rev-parse', '--show-toplevel'])
  if (located.exitCode !== 0) return undefined
  const top = located.stdout.replace(/\n$/, '')
  const [worktreeList, refList, remoteList] = await Promise.all([
    git(top, 'worktree', 'list', '--porcelain'),
    git(top, 'for-each-ref', '--format=%(refname)%00%(objectname)%00%(symref)%00%(committerdate:unix)', 'refs/heads', 'refs/remotes'),
    git(top, 'remote'),
  ])
  const refs = new Map(lines(refList).map((line) => {
    const [name, hash, target, date] = line.split('\0') as [string, string, string, string]
    return [name, { hash, target, date: Number(date) }]
  }))
  const [primary, ...linked] = parseWorktrees(worktreeList) as [Worktree, ...Worktree[]]
  const remotes = lines(remoteList)
  const remote = remotes.includes('origin') ? 'origin' : remotes[0]

  const prefix = `refs/remotes/${remote}/`
  const target = refs.get(`${prefix}HEAD`)?.target
  const candidates = [target?.startsWith(prefix) ? target.slice(prefix.length) : undefined, 'main', 'master', primary.branch]
  const name = candidates.find(name => name !== undefined && (refs.has(`refs/heads/${name}`) || refs.has(prefix + name)))
  if (name === undefined) return undefined
  const [ours, theirs] = [`refs/heads/${name}`, prefix + name]
  const isOurs = !refs.has(theirs) || (refs.has(ours) && await isAncestor(refs.get(theirs)!.hash, refs.get(ours)!.hash))
  return { top, primary, worktrees: [primary, ...linked].filter(({ prunable }) => !prunable), refs, remote, base: { name, ref: isOurs ? ours : theirs }, git, isAncestor }
}

/** The branches of this repository and the worktrees without one, but not the default branch. */
export function findHeads({ primary, worktrees, refs, base }: Repository): { name: string, hash: string, date: number, worktree: Worktree | undefined }[] {
  const branches = [...refs].flatMap(([ref, { hash, date }]) => {
    const name = ref.startsWith('refs/heads/') ? ref.slice('refs/heads/'.length) : undefined
    return name === undefined || name === base.name ? [] : [{ name, hash, date, worktree: worktrees.find(({ branch }) => branch === name) }]
  })
  const detached = worktrees.filter(worktree => worktree.branch === undefined && worktree !== primary)
    .map(worktree => ({
      // Several worktrees can be at one commit, so the hash alone does not tell them apart.
      name: `${path.basename(worktree.path)}@${worktree.head!.slice(0, 7)}`,
      hash: worktree.head!,
      date: Number.POSITIVE_INFINITY,
      worktree,
    }))
  return [...branches, ...detached]
}

/** Finds the pull request in `Add a theme (#27)` and `Merge pull request #27 from owner/theme`, the titles GitHub gives. */
export function splitTitle(subject: string, github: PullRequests | undefined): Pick<Commit, 'title' | 'pullRequest'> {
  const repository = [...github?.open ?? [], ...github?.merged ?? []][0]?.url.replace(/\/pull\/\d+$/, '')
  const [, title, number] = /^(.*\S)\s+\(#(\d+)\)$/.exec(subject) ?? /^(Merge pull request #(\d+) from .*)$/.exec(subject) ?? []
  return title === undefined || repository === undefined ? { title: subject } : { title, pullRequest: { number: Number(number), url: `${repository}/pull/${number}` } }
}

export async function readOpenWork(cwd: string, run: Run, pullRequests: ReadPullRequests): Promise<OpenWork> {
  const repository = await readRepository(cwd, run)
  if (repository === undefined) return { state: 'none' }
  const { top, primary, remote, base, git, isAncestor } = repository
  const [github, inBase, log] = await Promise.all([
    remote === undefined ? undefined : pullRequests(primary.path),
    git(top, 'for-each-ref', `--merged=${base.ref}`, '--format=%(refname:lstrip=2)', 'refs/heads').then(text => new Set(lines(text))),
    git(top, 'log', '--no-show-signature', '--first-parent', `--max-count=${RECENT_COMMITS}`, '--format=%H%x00%s', base.ref, '--'),
  ])

  let ownCommits: Promise<Set<string>> | undefined
  const heads = findHeads(repository)
  const local = heads.filter(({ name }) => !KEPT.test(name))
  const items = await Promise.all(local.map(async ({ name, hash, date, worktree }) => {
    const files = worktree === undefined ? 0 : lines((await run(worktree.path, ['git', 'status', '--porcelain'])).stdout).length
    const branch: Branch = { name, files, current: worktree?.path === top, tickets: [], ...await findStage(name, hash, files), merged: worktree === undefined ? 0 : await countMerged(hash) }
    return { branch, date, path: worktree?.path }
  }))
  // Work that was pushed from another computer.
  const known = new Set(heads.map(({ name }) => name))
  for (const pullRequest of github?.open ?? []) {
    if (pullRequest.isCrossRepository || known.has(pullRequest.headRefName)) continue
    items.push({
      branch: { name: pullRequest.headRefName, files: 0, current: false, tickets: [], merged: 0, stage: pullRequestStage(pullRequest), pullRequest: link(pullRequest) },
      date: Date.parse(pullRequest.updatedAt) / 1000,
      path: undefined,
    })
  }

  items.sort((a, b) => b.date - a.date)
  const roots = items.filter((item) => {
    const parent = items.filter(({ path }) => path !== undefined && path !== primary.path && item.path?.startsWith(`${path}/`))
      .reduce<typeof item | undefined>((deepest, other) => (other.path!.length > (deepest?.path!.length ?? 0) ? other : deepest), undefined)
    parent?.branch.tickets.push(item.branch)
    return parent === undefined
  }).map(({ branch }) => branch)
  const holdsCurrent = (branch: Branch): boolean => branch.current || branch.tickets.some(holdsCurrent)
  const rank = (branch: Branch): number => holdsCurrent(branch) ? 0 : branch.stage === 'failed' || branch.stage === 'conflict' ? 1 : 2

  return {
    state: 'ready',
    // The panel folds a long list, and must not hide what is stuck.
    branches: roots.sort((a, b) => rank(a) - rank(b)),
    kept: heads.filter(({ name }) => KEPT.test(name)).map(({ name }) => name),
    recent: lines(log).map((line) => {
      const [hash, subject] = line.split('\0') as [string, string]
      return { hash, ...splitTitle(subject, github) }
    }),
    offline: remote !== undefined && github === undefined,
  }

  async function findStage(name: string, hash: string, files: number): Promise<Pick<Branch, 'stage' | 'pullRequest'>> {
    const matches = ({ headRefName, headRefOid, isCrossRepository }: PullRequest): boolean => headRefName === name && (!isCrossRepository || headRefOid === hash)
    const open = github?.open.find(matches)
    if (open !== undefined) {
      // CI has not seen commits that are not pushed.
      return { stage: await isAncestor(hash, open.headRefOid) === false ? 'working' : pullRequestStage(open), pullRequest: link(open) }
    }
    for (const merged of github?.merged.filter(matches) ?? []) {
      if (files === 0 && await isAncestor(hash, merged.headRefOid)) return { stage: 'cleanup', pullRequest: link(merged) }
    }
    return { stage: files === 0 && inBase.has(name) && !await isUnstarted(hash) ? 'cleanup' : 'working' }
  }

  /** A new branch is also part of the default branch, but as one of its own commits and not through a merge. */
  async function isUnstarted(hash: string): Promise<boolean> {
    // Read once, because a repository can have hundreds of merged branches.
    ownCommits ??= git(top, 'rev-list', '--first-parent', '--max-count=20000', base.ref).then(text => new Set(lines(text)))
    return (await ownCommits).has(hash)
  }

  /** Counts merge commits that brought in a branch, and not the default branch. */
  async function countMerged(hash: string): Promise<number> {
    const parents = new Map(lines(await git(top, 'rev-list', '--parents', `${base.ref}..${hash}`)).map((line) => {
      const [commit, ...others] = line.split(' ') as [string, ...string[]]
      return [commit, others]
    }))
    let count = 0
    for (let at = parents.get(hash); at !== undefined; at = parents.get(at[0] ?? '')) if (at.slice(1).some(parent => parents.has(parent))) count++
    return count
  }
}

const link = ({ number, url }: PullRequest): { number: number, url: string } => ({ number, url })

/** What needs somebody comes before what only waits. */
function pullRequestStage({ mergeable, isDraft, statusCheckRollup }: OpenPullRequest): Stage {
  if (mergeable === 'CONFLICTING') return 'conflict'
  const { state } = summarizeChecks(rollupChecks(statusCheckRollup), [])
  if (state === 'failed') return 'failed'
  if (isDraft) return 'draft'
  return state === 'pending' ? 'running' : state === 'passed' ? 'ready' : 'unchecked'
}
