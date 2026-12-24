/** Reminds the agent to load matching skills whenever it gets new work. Mounted by the Factory preset, not by the bundle patch. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent'
import { createUserMessage, type ContextFormed } from '@deepseek-ai/dsh-llm'

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    'skill-reminder': { kind: 'skill-reminder' } & ContextFormed
  }
}

export const name = 'shashani-factory-skill-reminder'

// dsh explains how to use skills once, next to its skills list, so this only points back to that rule.
// The named skills are the ones agents skip: their own descriptions wait for the user to ask, or the task looks too easy.
const REMINDER = 'Apply the skills rule above to this message, and again whenever the work changes, such as from planning to coding or from coding to a PR.\nAlso load `diagnosing-bugs` for every bug, even an obvious one, `tdd` for every feature or bug fix that changes behavior, and `pr` before you create any pull request, even a small one.'
const MAIN_AGENT = `${REMINDER} Load \`code-review\` when code work is finished.`
const SUBAGENT = `${REMINDER} Do so even when the task already lists the steps. Leave \`code-review\` to the lead agent, and send it any question that is meant for the user.`

export function apply(ctx: Context): void {
  // Prepended so the reminder comes last, after the skills list that dsh adds.
  ctx.on('agent/pre-step', async ({ agent, messages, step }, next) => {
    const decision = await next()
    // Every new task, reply or report starts a turn. A user can also write in the middle of one.
    const hasNewWork = messages.length > 0 && (step === 1 || messages.some(({ source }) => source.kind === 'user'))
    if (decision.kind === 'reject' || !hasNewWork) return decision
    const text = agent.session.header.origin === 'subagent' ? SUBAGENT : MAIN_AGENT
    const reminder = createUserMessage({
      content: [{ type: 'text', text: `<system-reminder>\n${text}\n</system-reminder>` }],
      source: { kind: 'skill-reminder', form: 'instructions' },
    })
    return { ...decision, messages: [...decision.messages, reminder] }
  }, { prepend: true })
}
