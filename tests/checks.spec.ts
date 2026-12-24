import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Check, summarizeChecks, type WorkflowRun } from '../src/checks.ts'

const check = (bucket: Check['bucket'], name = 'test'): Check => ({ name, bucket, link: `https://ci/${name}` })
const run = (conclusion: string, changes: Partial<WorkflowRun> = {}): WorkflowRun => ({
  workflowDatabaseId: 1, workflowName: 'CI', event: 'pull_request', status: 'completed', conclusion, createdAt: '2026-01-01T00:00:00Z', url: 'https://ci/run', ...changes,
})
const state = (checks: Check[], runs: WorkflowRun[] = []): string => summarizeChecks(checks, runs).state

test('passes only when at least one check passed and none failed or is running', () => {
  assert.equal(state([check('pass'), check('skipping')], [run('success')]), 'passed')
  assert.equal(state([check('pass')]), 'passed')
  assert.equal(state([]), 'none')
  assert.equal(state([check('skipping')], [run('skipped')]), 'none')
})

test('one failed or cancelled check fails, even while others run', () => {
  assert.equal(state([check('pass'), check('fail'), check('pending')]), 'failed')
  assert.equal(state([check('pass'), check('cancel')]), 'failed')
})

test('waits for jobs that have no check yet', () => {
  assert.equal(state([check('pass')], [run('', { status: 'in_progress' })]), 'pending')
  assert.equal(state([check('pass')], [run('success'), run('', { status: 'queued', workflowDatabaseId: 2 })]), 'pending')
})

test('fails for a workflow file that GitHub rejects, which has no checks', () => {
  assert.equal(state([], [run('startup_failure')]), 'failed')
})

test('ignores a run that a newer run of the same workflow replaced', () => {
  const newer = '2026-01-01T00:05:00Z'
  assert.equal(state([check('pass')], [run('success', { createdAt: newer }), run('cancelled')]), 'passed')
  assert.equal(state([check('pass')], [run('failure', { createdAt: newer }), run('success')]), 'failed')
})
