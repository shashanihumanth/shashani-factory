/** Loaded into dsh by CI: prints whether the Factory preset and its skills work, because dsh logs neither a broken preset nor a missing skill folder. */
export const name = 'preset-health'
export const inject = ['agentPresets', 'agents', 'loader', 'sessionController', 'skills']

export function apply(ctx) {
  const check = async () => {
    await ctx.loader.await()
    const { broken } = await ctx.agentPresets.resolve('factory')
    if (broken) return broken
    // Skills belong to the preset, so only a session that uses it can see them.
    const cwd = process.cwd()
    const { sessionId } = await ctx.sessionController.create({ cwd, agentPreset: 'factory' })
    const skills = await ctx.skills.list({ cwd, scope: ctx.agents.get(sessionId) })
    return skills.some(skill => skill.provider === 'shashani-factory') ? 'ok' : 'the preset has no skills'
  }
  // Not awaited: the loader also waits for this plugin to start.
  void check().then(result => console.log(`preset-health: ${result}`), error => console.log(`preset-health: ${error.message}`))
}
