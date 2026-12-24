/** Decides from what GitHub reports about a pull request whether its CI passed. */

/** One entry of `gh pr checks --json name,bucket,link`. */
export interface Check {
  name: string
  bucket: 'pass' | 'fail' | 'pending' | 'skipping' | 'cancel'
  link: string
}

/** One entry of `gh run list --json workflowDatabaseId,workflowName,event,status,conclusion,createdAt,url`. */
export interface WorkflowRun {
  workflowDatabaseId: number
  workflowName: string
  event: string
  status: string
  conclusion: string
  createdAt: string
  url: string
}

export interface CheckSummary {
  state: 'none' | 'pending' | 'passed' | 'failed'
  /** The checks that failed, or the ones still running. */
  items: { name: string, link: string }[]
}

const PASSING_CONCLUSIONS = new Set(['success', 'neutral', 'skipped'])

/**
 * Workflow runs are read as well as checks: a job that waits for another job has no check until it starts,
 * and a workflow file that GitHub rejects never gets one.
 */
export function summarizeChecks(checks: Check[], runs: WorkflowRun[]): CheckSummary {
  // An older run of the same workflow was replaced, often cancelled, by the newer one.
  const latest = new Map<string, WorkflowRun>()
  for (const run of [...runs].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) latest.set(`${run.workflowDatabaseId} ${run.event}`, run)
  const current = [...latest.values()]
  const runItem = (run: WorkflowRun) => ({ name: run.workflowName, link: run.url })

  const failedChecks = checks.filter(({ bucket }) => bucket === 'fail' || bucket === 'cancel')
  if (failedChecks.length > 0) return { state: 'failed', items: failedChecks }
  const failedRuns = current.filter(({ status, conclusion }) => status === 'completed' && !PASSING_CONCLUSIONS.has(conclusion))
  if (failedRuns.length > 0) return { state: 'failed', items: failedRuns.map(runItem) }

  const pending = [
    ...checks.filter(({ bucket }) => bucket === 'pending'),
    ...current.filter(({ status }) => status !== 'completed').map(runItem),
  ]
  if (pending.length > 0) return { state: 'pending', items: pending }
  // Skipped checks alone prove nothing.
  return { state: checks.some(({ bucket }) => bucket === 'pass') ? 'passed' : 'none', items: [] }
}

/** One entry of `statusCheckRollup` from `gh pr list --json statusCheckRollup`: a job, or the status of another service. */
export type RollupEntry =
  | { __typename: 'CheckRun', name: string, workflowName: string, status: string, conclusion: string, detailsUrl: string, startedAt: string }
  | { __typename: 'StatusContext', context: string, state: string, targetUrl: string, startedAt: string }

const BUCKETS: Record<string, Check['bucket']> = {
  SUCCESS: 'pass', NEUTRAL: 'skipping', SKIPPED: 'skipping', CANCELLED: 'cancel',
  FAILURE: 'fail', ERROR: 'fail', TIMED_OUT: 'fail', ACTION_REQUIRED: 'fail', STARTUP_FAILURE: 'fail', STALE: 'fail',
}

/** The checks of a pull request as `gh pr checks` lists them. The rollup also holds runs that a newer one replaced. */
export function rollupChecks(rollup: RollupEntry[]): Check[] {
  const latest = new Map<string, Check>()
  for (const entry of [...rollup].sort((a, b) => (a.startedAt ?? '').localeCompare(b.startedAt ?? ''))) {
    const [name, key, result, link] = entry.__typename === 'CheckRun'
      ? [entry.name, `${entry.workflowName}/${entry.name}`, entry.status === 'COMPLETED' ? entry.conclusion : '', entry.detailsUrl]
      : [entry.context, entry.context, entry.state, entry.targetUrl]
    latest.set(key, { name, bucket: BUCKETS[result] ?? 'pending', link })
  }
  return [...latest.values()]
}
