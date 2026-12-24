/** Takes every change from its own worktree to a merged branch. Mounted by the Factory preset, not by the bundle patch. */
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-experimental-worktree'
import type {} from '@deepseek-ai/dsh-sandbox'
import type {} from '@deepseek-ai/dsh-sandbox-policy'
import type {} from '@deepseek-ai/dsh-subprocess'
import type {} from '@deepseek-ai/dsh-system-prompt'
import type {} from '@deepseek-ai/dsh-user-approval'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type {} from '@deepseek-ai/dsh-working-directory'
import { finishBranch, type CommandResult } from './finish-branch.ts'

export const name = 'shashani-factory-delivery'
export const inject = ['approval', 'systemPrompt', 'tools', 'subprocess', 'sandbox', 'sandboxPolicy', 'workingDirectory']

const RULE = `Delivering changes: every change to a repository's files goes through its own branch, even a one-line fix. The exceptions are when the user says otherwise, when the directory is not a Git repository, and when it has no commits yet. When a skill defines its own branches and merging, follow the skill.

1. Start before the first edit: run \`git fetch\`, then call enter_worktree with a name that describes the task and \`from\` set to the default branch, such as \`origin/main\`, or \`main\` when there is no remote. Stay in the worktree you are in when it was made for this task. Uncommitted files in the user's checkout belong to the user: leave them alone, and ask if the task needs them. When \`git worktree list\` shows an older worktree of yours whose pull request the user has merged, enter it and call finish_branch first, which then only cleans up.
2. Prepare the worktree: it has only committed files. Install dependencies the way the project documents. Copy an ignored environment file from the user's checkout only when the app or its tests need it, and never print or commit it.
3. When the change affects what people see, install, configure or run, load the \`readme\` skill and update the README in the same pull request. Commit the work. When the repository has a remote, push the branch and open a pull request. If the repository has no CI but has something to check, first add a small CI workflow for its stack (lint, types, tests, build) in its own pull request.
4. After the code review, call finish_branch. It waits for CI, merges, and removes the worktree and the branch. Keep its default method, squash, unless the branch combines several tickets. You do not need permission to merge. Ask first only when the change is hard to undo, such as deleting data or a breaking release.

When CI fails, find the cause, fix it, push, and call finish_branch again. Rerun a check once if it looks flaky. Stop and report after three attempts at the same failure. Never skip, delete or weaken a check or a test to make it pass. When the default branch has moved and conflicts, merge it into your branch and resolve the conflict, as often as it moves: that is not a failure. Ask the user only when the two changes contradict each other.`

const SUBAGENT_RULE = 'Delivering changes: work on the branch and in the directory your task gives you, and commit there. Only create a worktree, push, open a pull request or merge when your task tells you to. finish_branch belongs to the lead agent. Never skip, delete or weaken a check or a test to make it pass.'

// Only at the start of a command, so a commit message or a search that mentions it is not blocked.
const DIRECT_MERGE = /(?:^|[\n;&|(`]|\$\(|\b(?:ba|da|z)?sh\s+-\w*c\s+["']|\b(?:then|do|else|command|exec|time|timeout(?:\s+-\S+)*\s+\d\S*)\s)\s*(?:\w+=\S*\s+)*gh\s+(?:pr\s+(?:-\S+\s+\S+\s+)*merge\b|api\b[^\n;&|]*\/pulls\/\d+\/merge\b)/

const NEW_BRANCH = /\bgit\s+(?:checkout\s+-[bB]|switch\s+(?:-[cC]|--create))\b/
const EDIT_TOOLS = new Set(['edit', 'write', 'apply_patch'])

const MAX_OUTPUT_BYTES = 4 * 1024 * 1024
const COMMAND_TIMEOUT_MS = 5 * 60_000

export function apply(ctx: Context): void {
  // The worktree tools come with a dsh plugin that is off by default. Without them these rules cannot be followed.
  ctx.inject(['worktrees'], (scope) => {
    scope.systemPrompt.section({
      name,
      order: scope.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_SUFFIX') - 1,
      text: ({ session }) => session?.header.origin === 'subagent' ? SUBAGENT_RULE : RULE,
    })

    scope.tools.guard(({ name: tool, arguments: args }) => {
      const script = (args as { command?: unknown } | undefined)?.command
      if ((tool !== 'bash' && tool !== 'pwsh') || typeof script !== 'string' || !DIRECT_MERGE.test(script)) return undefined
      return 'Call finish_branch instead. It merges only after CI passed on the exact commit, and then removes the worktree and the branch.'
    })

    // Some models skip step 1 now and then, so the first change in the user's checkout is stopped once.
    // Edits that were sent together are all stopped: the agent has not read the message yet.
    const reminded = new WeakMap<Agent['session'], object>()
    scope.on('tools/pre-execute', async (exec, next) => {
      const decision = await next()
      const { agent, signal } = exec
      if (decision.kind !== 'allow' || agent === undefined || agent.session.header.origin === 'subagent') return decision
      const step = exec.toolStep ?? exec
      if ((reminded.get(agent.session) ?? step) !== step) return decision
      const { command, file_path: file } = exec.arguments as { command?: unknown, file_path?: unknown }
      const isBranching = (exec.name === 'bash' || exec.name === 'pwsh') && typeof command === 'string' && NEW_BRANCH.test(command)
      if (!isBranching && !EDIT_TOOLS.has(exec.name)) return decision
      const cwd = await scope.workingDirectory.ensure(agent, signal)
      // Fails outside a repository and before the first commit. Both directories are the same only in the main checkout.
      const { exitCode, stdout } = await runCommand(scope, agent, cwd, ['git', 'rev-parse', '--path-format=absolute', '--show-toplevel', '--git-dir', '--git-common-dir', '--verify', 'HEAD'], signal)
      const [top, gitDir, commonDir] = stdout.split('\n')
      if (exitCode !== 0 || gitDir !== commonDir) return decision
      if (typeof file === 'string' && path.relative(top!, path.resolve(cwd, file)).startsWith('..')) return decision
      reminded.set(agent.session, step)
      return { kind: 'deny', reason: 'Nothing was changed: this is the user\'s main checkout. Call enter_worktree first, then make the change there. Only if the user asked to work here directly, repeat the call and it will run.' }
    })

    // dsh asks the user, so the agent cannot decide alone that CI is not needed.
    scope.on('tools/pre-execute', async (exec, next) => {
      const decision = await next()
      if (decision.kind !== 'allow' || exec.name !== 'finish_branch' || (exec.arguments as { without_ci?: unknown }).without_ci !== true) return decision
      // dsh would answer "rejected" without asking, and the agent would report that the user said no.
      if (exec.agent !== undefined && (scope.approval.overrideOf(exec.agent.session) ?? scope.approval.config.policy) === 'never') {
        return { kind: 'deny', reason: 'This session never asks for approval, so it cannot merge without CI. Tell the user to merge the pull request on GitHub, then call finish_branch to clean up.' }
      }
      return { kind: 'ask', reason: 'Merge this branch although no CI ran on it.', displayReason: { en: 'Merge this branch although no CI ran on it?' } }
    })

    scope.tools.register(defineTool({
      name: 'finish_branch',
      description: 'Merge the branch of the current worktree and clean up after it. With a GitHub remote it waits up to 30 minutes for the CI of the pull request, merges only if every check passed on the current commit, and updates the default branch. Without a remote it merges locally. Then it removes the worktree and the branch, and the session returns to the main checkout. If the pull request is already merged, it only cleans up. When something is not ready, it changes nothing and says what to do.',
      parameters: {
        method: { type: 'string', enum: ['squash', 'merge'], description: 'squash (default) makes one commit. Use merge only for a branch that combines several tickets.' },
        without_ci: { type: 'boolean', description: 'Set to true only after finish_branch reported that no CI ran and the user agreed to merge anyway. It never overrides a failed check, and a repository without a remote does not need it.' },
      },
      output: {
        schema: { type: 'object', additionalProperties: false, properties: { message: { type: 'string', required: true } } },
        render: (_args, { message }) => [{ type: 'text', text: message }],
      },
      async execute({ method = 'squash', without_ci: withoutCi = false }, { agent, signal }) {
        if (agent === undefined || agent.session.header.origin === 'subagent') throw new Error('Only the lead agent finishes a branch. Report your commits to it instead.')
        const message = await finishBranch({
          cwd: await scope.workingDirectory.ensure(agent, signal),
          method,
          withoutCi,
          signal,
          run: (cwd, argv) => runCommand(scope, agent, cwd, argv, signal),
          leaveWorktree: async (primary) => {
            try {
              return (await scope.worktrees.exit(agent, signal)).repositoryRoot
            } catch (error) {
              // The session was opened in the worktree instead of entering it.
              if ((error as { code?: unknown }).code !== 'WORKTREE_NOT_ENTERED') throw error
              return scope.workingDirectory.set(agent, primary, signal)
            }
          },
          sleep: ms => sleep(ms, undefined, { signal }),
          now: Date.now,
        })
        // The session is back in the main checkout, so the next task needs its own worktree.
        reminded.delete(agent.session)
        return { message }
      },
      presentCall: args => ({ card: 'generic', title: 'finish_branch', rawInput: args }),
    }))
  })
}

/** Runs a command without a shell, under the same file policy as the agent's own commands. */
async function runCommand(ctx: Context, agent: Agent, cwd: string, argv: [string, ...string[]], signal: AbortSignal): Promise<CommandResult> {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(COMMAND_TIMEOUT_MS)])
  const policy = ctx.sandboxPolicy.resolve({ session: agent.session })
  // Repository hooks are for the agent's own commits, not for merging and cleaning up.
  const args = argv[0] === 'git' ? ['-c', 'core.hooksPath=/dev/null', ...argv.slice(1)] : argv.slice(1)
  const program = [await ctx.subprocess.resolveExecutable(argv[0], undefined, deadline), ...args]
  const confined = policy.mode === 'danger-full-access' ? program : (await ctx.sandbox.confine(program, { ...policy, mode: policy.mode }, deadline)).argv
  const child = await ctx.subprocess.spawn({
    argv: confined as [string, ...string[]],
    cwd,
    env: { GIT_TERMINAL_PROMPT: '0', GH_PROMPT_DISABLED: '1', LC_ALL: 'C' },
    signal: deadline,
    graceMs: 3_000,
    stdio: { stdin: 'ignore', stdout: { maxBytes: MAX_OUTPUT_BYTES }, stderr: { maxBytes: MAX_OUTPUT_BYTES } },
  })
  const { exitCode } = await child.done
  signal.throwIfAborted()
  return { stdout: child.collected.stdout!.readFrom(0).text, stderr: child.collected.stderr!.readFrom(0).text, exitCode: exitCode ?? 1 }
}
