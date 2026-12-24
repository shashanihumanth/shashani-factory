/** Reads the history of a repository, one commit, and one of its files. Knows Git and GitHub, not dsh. */
import { type CheckSummary, type RollupEntry, rollupChecks, summarizeChecks } from './checks.ts'
import { type GraphRow, layoutGraph } from './commit-graph.ts'
import { type Commit, findHeads, readRepository, type ReadPullRequests, type Run, splitTitle } from './open-work.ts'

export interface Label {
  name: string
  kind: 'branch' | 'tag'
  /** The branch of the session. */
  current?: true
}

export interface History {
  commits: (Commit & GraphRow & { labels: Label[] })[]
  /** There are older commits. */
  hasMore: boolean
}

export interface ChangedFile {
  path: string
  /** Its name before the commit, when that changed. */
  from?: string
  /** Not set for a binary file. */
  added?: number
  deleted?: number
}

export interface CommitDetails {
  title: string
  body: string
  author: string
  /** Seconds since 1970. */
  date: number
  parents: string[]
  files: ChangedFile[]
}

/** One changed place of a file: its lines before and after, with the unchanged lines around them. */
export interface Hunk {
  oldText: string
  newText: string
}

export type FileView =
  | { state: 'text', text: string }
  | { state: 'diff', hunks: Hunk[] }
  /** Nothing to draw: it is binary, too large, not part of the commit, or only its name or mode changed. */
  | { state: 'binary' | 'large' | 'missing' | 'unchanged' }

/** The most commits that one request can ask for. */
export const MAX_COMMITS = 5_000
const MAX_FILE_BYTES = 512 * 1024
// No program that the repository names runs, and a merge shows what it brought into its first parent.
const SHOW = ['--literal-pathspecs', 'show', '--no-show-signature', '--no-color', '--no-ext-diff', '--no-textconv', '--diff-merges=first-parent', '--find-renames', '--no-relative', '--format='] as const

const lines = (text: string): string[] => text.split('\n').filter(line => line !== '')

/** `limit` commits of the default branch and all open branches, or only of the branch of the session. */
export async function readHistory(cwd: string, run: Run, pullRequests: ReadPullRequests, limit: number, isSessionOnly: boolean): Promise<History> {
  const repository = await readRepository(cwd, run)
  if (repository === undefined) return { commits: [], hasMore: false }
  const { top, primary, refs, remote, base, git } = repository
  const heads = findHeads(repository)
  const tips = [base.ref, ...isSessionOnly ? ['HEAD'] : [...refs.has(`refs/heads/${base.name}`) ? [`refs/heads/${base.name}`] : [], ...heads.map(({ hash }) => hash)]]
  const [github, log, tagList, headHash] = await Promise.all([
    remote === undefined ? undefined : pullRequests(primary.path),
    git(top, 'log', '--no-show-signature', '--topo-order', `--max-count=${limit + 1}`, '--format=%H%x00%P%x00%s', ...new Set(tips), '--'),
    git(top, 'for-each-ref', '--format=%(refname:lstrip=2)%00%(objectname)%00%(*objectname)', 'refs/tags'),
    git(top, 'rev-parse', 'HEAD').then(text => text.trim()),
  ])

  const labels = new Map<string, Label[]>()
  const label = (hash: string, value: Label): void => void labels.set(hash, [...labels.get(hash) ?? [], value])
  const ours = refs.get(`refs/heads/${base.name}`)?.hash
  const theirs = refs.get(`refs/remotes/${remote}/${base.name}`)?.hash
  const isOnBase = !heads.some(({ worktree }) => worktree?.path === top)
  if (ours !== undefined) label(ours, { name: base.name, kind: 'branch', ...isOnBase && ours === headHash ? { current: true } : {} })
  if (theirs !== undefined && theirs !== ours) label(theirs, { name: `${remote}/${base.name}`, kind: 'branch' })
  for (const { name, hash, worktree } of heads) label(hash, { name, kind: 'branch', ...worktree?.path === top ? { current: true } : {} })
  for (const line of lines(tagList)) {
    const [name, object, target] = line.split('\0') as [string, string, string]
    label(target || object, { name, kind: 'tag' })
  }

  const commits = lines(log).map((line) => {
    const [hash, parents, subject] = line.split('\0') as [string, string, string]
    return { hash, parents: parents.split(' ').filter(parent => parent !== ''), subject }
  })
  const shown = commits.slice(0, limit)
  const rows = layoutGraph(shown, refs.get(base.ref)!.hash)
  return {
    commits: shown.map(({ hash, subject }, at) => {
      const open = github?.open.find(({ headRefOid }) => headRefOid === hash)
      return { hash, ...splitTitle(subject, github), ...open && { pullRequest: { number: open.number, url: open.url } }, labels: labels.get(hash) ?? [], ...rows[at]! }
    }),
    hasMore: commits.length > limit && limit < MAX_COMMITS,
  }
}

/** Undefined when the commit is not in this clone. */
export async function readCommit(cwd: string, run: Run, hash: string): Promise<CommitDetails | undefined> {
  const [head, numbers] = await Promise.all([
    run(cwd, ['git', 'show', '--no-patch', '--no-show-signature', '--format=%P%x00%an%x00%at%x00%s%x00%b', hash, '--']),
    run(cwd, ['git', ...SHOW, '--numstat', '-z', hash, '--']),
  ])
  if (head.exitCode !== 0 || numbers.exitCode !== 0) return undefined
  const [parents, author, date, title, body] = head.stdout.split('\0') as [string, string, string, string, string]
  return { title, body: body.trim(), author, date: Number(date), parents: parents.split(' ').filter(parent => parent !== ''), files: parseNumstat(numbers.stdout) }
}

/** `added TAB deleted TAB path NUL`, or for a new name `added TAB deleted TAB NUL old NUL new NUL`. */
export function parseNumstat(text: string): ChangedFile[] {
  const fields = text.split('\0')
  const files: ChangedFile[] = []
  for (let at = 0; at < fields.length; at++) {
    const [, added, deleted, path] = /^\n?(\d+|-)\t(\d+|-)\t([^]*)$/.exec(fields[at]!) ?? []
    if (path === undefined) continue
    files.push({
      ...path === '' ? { from: fields[++at]!, path: fields[++at]! } : { path },
      ...added === '-' ? {} : { added: Number(added), deleted: Number(deleted) },
    })
  }
  return files
}

export async function readFile(cwd: string, run: Run, hash: string, path: string): Promise<FileView> {
  const size = await run(cwd, ['git', 'cat-file', '-s', `${hash}:${path}`])
  if (size.exitCode !== 0) return { state: 'missing' }
  if (Number(size.stdout) > MAX_FILE_BYTES) return { state: 'large' }
  const { stdout, exitCode } = await run(cwd, ['git', 'cat-file', 'blob', `${hash}:${path}`])
  // A submodule or a folder has a size too, but no text.
  if (exitCode !== 0) return { state: 'missing' }
  return stdout.includes('\0') ? { state: 'binary' } : { state: 'text', text: stdout }
}

export async function readDiff(cwd: string, run: Run, hash: string, { path, from }: Pick<ChangedFile, 'path' | 'from'>): Promise<FileView> {
  // The session can work in a subfolder, and Git would look for the path there.
  const top = (await run(cwd, ['git', 'rev-parse', '--show-toplevel'])).stdout.replace(/\n$/, '')
  const { stdout, exitCode } = await run(top, ['git', ...SHOW, '--patch', '--unified=3', hash, '--', path, ...from === undefined ? [] : [from]])
  if (exitCode !== 0) return { state: 'missing' }
  if (stdout.length > MAX_FILE_BYTES) return { state: 'large' }
  const hunks = parseHunks(stdout)
  if (hunks.length > 0) return { state: 'diff', hunks }
  return { state: /^Binary files .* differ$/m.test(stdout) ? 'binary' : 'unchanged' }
}

export function parseHunks(patch: string): Hunk[] {
  // Every line inside a hunk starts with a space, a sign or a backslash, so `@@` and `diff` can only start the next part.
  // A file that became a folder has more than one `diff`.
  return patch.split(/^diff --git .*\n/m).flatMap(file => file.split(/^@@ .*\n/m).slice(1)).map((hunk) => {
    // With `diff.suppressBlankEmpty`, an unchanged empty line has no space.
    const side = (sign: string): string => hunk.replace(/\n$/, '').split('\n').filter(line => line === '' || line.startsWith(' ') || line.startsWith(sign)).map(line => `${line.slice(1)}\n`).join('')
    return { oldText: side('-'), newText: side('+') }
  })
}

/** The state of CI on a pull request, also after it was merged. Undefined when GitHub gives no answer. */
export async function readChecks(cwd: string, run: Run, number: number): Promise<CheckSummary['state'] | undefined> {
  const { exitCode, stdout } = await run(cwd, ['gh', 'pr', 'view', String(number), '--json', 'statusCheckRollup'])
  return exitCode === 0 ? summarizeChecks(rollupChecks((JSON.parse(stdout) as { statusCheckRollup: RollupEntry[] }).statusCheckRollup), []).state : undefined
}
