import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type GraphRow, layoutGraph } from '../src/commit-graph.ts'

/** `child: parent parent` for each commit, children first. */
const layout = (text: string, main: string): GraphRow[] =>
  layoutGraph(text.trim().split('\n').map((line) => {
    const [hash, parents] = line.trim().split(':') as [string, string]
    return { hash, parents: parents.trim().split(' ').filter(Boolean) }
  }), main)
const draw = (rows: GraphRow[]): string[] => rows.map(({ lane, lines }) => `${lane} | ${lines.map(({ from, to, part }) => `${part} ${from}${from === to ? '' : `>${to}`}`).join(', ')}`)

/** Every line that leaves a row at the bottom goes on at the top of the next, in the same lane and color. */
function assertConnected(rows: GraphRow[]): void {
  const edge = (row: GraphRow, isTop: boolean): string[] => row.lines.filter(({ part }) => part !== (isTop ? 'bottom' : 'top'))
    .map(({ from, to, color }) => `${isTop ? from : to} ${color}`)
  rows.slice(1).forEach((row, at) => assert.deepEqual([...new Set(edge(row, true))].sort(), [...new Set(edge(rows[at]!, false))].sort(), `below row ${at}`))
}

test('a history without branches is one line', () => {
  const rows = layout('c: b\nb: a\na:', 'c')
  assert.deepEqual(draw(rows), ['0 | bottom 0', '0 | top 0, bottom 0', '0 | top 0'])
  assertConnected(rows)
})

test('the default branch keeps the first lane, also below newer branches', () => {
  const rows = layout('x: a\ny: a\nb: a\na:', 'b')
  assert.deepEqual(draw(rows), [
    '1 | bottom 1',
    '2 | full 1, bottom 2',
    '0 | full 1, full 2, bottom 0',
    '0 | top 0, top 1>0, top 2>0',
  ])
  assert.deepEqual(rows.map(({ color }) => color), [1, 2, 0, 0])
  assertConnected(rows)
})

test('a merge draws a line to the branch it brought in, and a free lane is used again', () => {
  const rows = layout('m: a t\nt: a\na: z\nx: z\nz:', 'm')
  assert.deepEqual(draw(rows), [
    '0 | bottom 0, bottom 0>1',
    '1 | full 0, top 1, bottom 1',
    '0 | top 0, top 1>0, bottom 0',
    '1 | full 0, bottom 1',
    '0 | top 0, top 1>0',
  ])
  assert.notEqual(rows[1]!.color, rows[3]!.color)
  assertConnected(rows)
})

test('crossing merges, several parents and separate histories stay connected', () => {
  assertConnected(layout('m: a b c\nn: b c\nc: r\nb: r\na: r\nr:\nq: p\np:', 'm'))
})

test('10,000 commits are laid out quickly', () => {
  const commits = Array.from({ length: 10_000 }, (_, at) => ({ hash: `${at}`, parents: at % 10 === 0 ? [`${at + 1}`, `${at + 5}`] : [`${at + 1}`] }))
  const start = performance.now()
  assertConnected(layoutGraph(commits, '0'))
  assert.ok(performance.now() - start < 1_000)
})
