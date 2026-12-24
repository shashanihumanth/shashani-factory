/** Runs Git and GitHub commands for a session. */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-sandbox'
import type {} from '@deepseek-ai/dsh-sandbox-policy'
import type {} from '@deepseek-ai/dsh-subprocess'
import type { CommandResult } from './finish-branch.ts'

const MAX_OUTPUT_BYTES = 4 * 1024 * 1024

/** Runs a command without a shell, under the same file policy as the agent's own commands. */
export async function runCommand(ctx: Context, session: Agent['session'], cwd: string, argv: [string, ...string[]], signal: AbortSignal, timeoutMs = 5 * 60_000): Promise<CommandResult> {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
  const policy = ctx.sandboxPolicy.resolve({ session })
  // No program that the repository names runs here: hooks are for the agent's own commits, and fsmonitor would start with every status.
  const args = argv[0] === 'git' ? ['--no-optional-locks', '-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', ...argv.slice(1)] : argv.slice(1)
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
