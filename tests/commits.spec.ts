import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, test } from 'node:test'
import { parseHunks, readChecks, readCommit, readDiff, readFile, readHistory } from '../src/commits.ts'

// One real Git repository. Only GitHub is simulated.
process.env.GIT_CONFIG_GLOBAL = '/dev/null'
const main = realpathSync(mkdtempSync(path.join(tmpdir(), 'commits-')))
after(() => rmSync(main, { recursive: true, force: true }))
const git = (...args: string[]): string => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: main, encoding: 'utf8', stdio: 'pipe' }).trim()
const write = (file: string, text: string | Uint8Array): void => {
  mkdirSync(path.dirname(path.join(main, file)), { recursive: true })
  writeFileSync(path.join(main, file), text)
}
const commit = (...message: string[]): string => {
  git('add', '--all')
  git('commit', '--quiet', '--allow-empty', ...message.flatMap(part => ['-m', part]))
  return git('rev-parse', 'HEAD')
}
const run = async (cwd: string, [command, ...args]: [string, ...string[]]) => {
  const { stdout, stderr, status } = spawnSync(command, args, { cwd, encoding: 'utf8' })
  return { stdout, stderr, exitCode: status ?? 1 }
}

git('init', '--quiet', '--initial-branch=main')
const body = Array.from({ length: 20 }, (_, at) => `line ${at + 1}`)
write('docs/a file.txt', `${body.join('\n')}\n`)
write('moved.txt', 'the same text\n'.repeat(5))
write('image.bin', new Uint8Array([1, 0, 2]))
const first = commit('Start')
write('docs/a file.txt', `${body.with(1, 'changed near the start').with(17, 'changed near the end').join('\n')}\n`)
git('mv', 'moved.txt', 'new name.txt')
write('image.bin', new Uint8Array([1, 0, 3]))
write('*.txt', 'its name looks like a pattern\n')
write('large.txt', 'x'.repeat(600 * 1024))
const second = commit('Change files (#4)', 'Why it changed.')
git('switch', '--quiet', '--create', 'feature', first)
write('feature.txt', 'feature\n')
const feature = commit('Add feature')
git('switch', '--quiet', 'main')
git('merge', '--quiet', '--no-ff', '-m', 'Merge feature', 'feature')
const merge = git('rev-parse', 'HEAD')
git('tag', 'v1')
git('tag', '-a', 'v0', '-m', 'Annotated', first)

test('the history has lanes, labels and pages, and can show the session only', async () => {
  const read = (limit: number, isSessionOnly = false) => readHistory(main, run, async () => undefined, limit, isSessionOnly)
  const all = await read(10)
  assert.deepEqual([all.commits.length, all.hasMore, all.commits[0]!.hash], [4, false, merge])
  const labels = Object.fromEntries(all.commits.map(({ hash, labels }) => [hash, labels]))
  assert.deepEqual(labels, {
    [merge]: [{ name: 'main', kind: 'branch', current: true }, { name: 'v1', kind: 'tag' }],
    [second]: [], [feature]: [{ name: 'feature', kind: 'branch' }], [first]: [{ name: 'v0', kind: 'tag' }],
  })
  assert.deepEqual([(await read(2)).commits.length, (await read(2)).hasMore], [2, true])

  git('branch', 'other', first)
  git('worktree', 'add', '--quiet', path.join(main, '.git/elsewhere'), 'other')
  execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@e', 'commit', '--quiet', '--allow-empty', '-m', 'Elsewhere'], { cwd: path.join(main, '.git/elsewhere') })
  assert.deepEqual([(await read(10)).commits.length, (await read(10, true)).commits.length], [5, 4])
})

test('a commit has its message, its parents and its files', async () => {
  const details = (await readCommit(main, run, second))!
  assert.deepEqual([details.title, details.body, details.author, details.parents], ['Change files (#4)', 'Why it changed.', 'Test', [first]])
  assert.deepEqual(details.files, [
    { path: '*.txt', added: 1, deleted: 0 },
    { path: 'docs/a file.txt', added: 2, deleted: 2 },
    { path: 'image.bin' },
    { path: 'large.txt', added: 1, deleted: 0 },
    { from: 'moved.txt', path: 'new name.txt', added: 0, deleted: 0 },
  ])
  assert.deepEqual((await readCommit(main, run, merge))!.files, [{ path: 'feature.txt', added: 1, deleted: 0 }])
  assert.deepEqual((await readCommit(main, run, first))!.parents, [])
  assert.equal((await readCommit(main, run, first))!.files.length, 3)
  assert.equal(await readCommit(main, run, 'f'.repeat(40)), undefined)
})

test('a diff has one part per changed place, also from a subfolder', async () => {
  const diff = await readDiff(path.join(main, 'docs'), run, second, { path: 'docs/a file.txt' })
  assert.equal(diff.state, 'diff')
  if (diff.state !== 'diff') return
  assert.deepEqual(diff.hunks.map(({ oldText, newText }) => [oldText.split('\n')[1], newText.split('\n')[1]]), [['line 2', 'changed near the start'], ['line 16', 'line 16']])
  assert.equal(diff.hunks.length, 2)
  const pattern = await readDiff(main, run, second, { path: '*.txt' })
  assert.deepEqual(pattern, { state: 'diff', hunks: [{ oldText: '', newText: 'its name looks like a pattern\n' }] })
})

test('files that cannot be drawn say why', async () => {
  const state = async (view: Promise<{ state: string }>) => (await view).state
  assert.equal(await state(readDiff(main, run, second, { path: 'image.bin' })), 'binary')
  assert.equal(await state(readDiff(main, run, second, { path: 'large.txt' })), 'large')
  assert.equal(await state(readDiff(main, run, second, { path: 'new name.txt', from: 'moved.txt' })), 'unchanged')
  assert.equal(await state(readFile(main, run, second, 'image.bin')), 'binary')
  assert.equal(await state(readFile(main, run, second, 'large.txt')), 'large')
  assert.equal(await state(readFile(main, run, second, 'moved.txt')), 'missing')
  assert.equal(await state(readFile(main, run, second, 'docs')), 'missing')
  assert.deepEqual(await readFile(main, run, second, '*.txt'), { state: 'text', text: 'its name looks like a pattern\n' })
})

test('changed lines that look like the start of a hunk stay in their hunk', () => {
  assert.deepEqual(parseHunks('--- a/x\n+++ b/x\n@@ -1 +1,2 @@ title\n-@@ old\n+@@ new\n+--- more\n\\ No newline at end of file\n'), [{ oldText: '@@ old\n', newText: '@@ new\n--- more\n' }])
})

test('a file that became a folder, and empty lines without a space, are read right', () => {
  const patch = 'diff --git a/x b/x\n--- a/x\n+++ /dev/null\n@@ -1 +0,0 @@\n-file\ndiff --git a/x/y b/x/y\n--- /dev/null\n+++ b/x/y\n@@ -0,0 +1 @@\n+folder\n'
  assert.deepEqual(parseHunks(patch), [{ oldText: 'file\n', newText: '' }, { oldText: '', newText: 'folder\n' }])
  assert.deepEqual(parseHunks('@@ -1,3 +1,3 @@\n one\n\n-two\n+TWO\n'), [{ oldText: 'one\n\ntwo\n', newText: 'one\n\nTWO\n' }])
})

test('the checks of a pull request are summed up, and no answer is not a result', async () => {
  const answer = (stdout: string, exitCode = 0) => readChecks(main, async () => ({ stdout, stderr: '', exitCode }), 4)
  assert.equal(await answer('{"statusCheckRollup":[]}'), 'none')
  assert.equal(await answer('{"statusCheckRollup":[{"__typename":"StatusContext","context":"ci","state":"SUCCESS"}]}'), 'passed')
  assert.equal(await answer('', 1), undefined)
})
