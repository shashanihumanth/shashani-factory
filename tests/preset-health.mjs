/** Loaded into dsh by CI: prints whether the Factory preset, its skills and its tools work, because dsh logs nothing when they do not. */
export const name = 'preset-health'
export const inject = ['agentPresets', 'agents', 'loader', 'sessionController', 'skills', 'tools']

export function apply(ctx) {
  const check = async () => {
    await ctx.loader.await()
    const { broken } = await ctx.agentPresets.resolve('factory')
    if (broken) return broken
    // Skills and tools belong to the preset, so only a session that uses it can see them.
    const cwd = process.cwd()
    const { sessionId } = await ctx.sessionController.create({ cwd, agentPreset: 'factory' })
    const agent = ctx.agents.get(sessionId)
    const skills = await ctx.skills.list({ cwd, scope: agent })
    // One skill from each folder.
    const missing = ['grill-me', 'readme'].filter(name => !skills.some(skill => skill.provider === 'shashani-factory' && skill.name === name))
    if (missing.length > 0) return `the preset has no skill ${missing.join(' and ')}`
    return ctx.tools.get('finish_branch', agent) ? 'ok' : 'the preset has no finish_branch tool'
  }
  // Not awaited: the loader also waits for this plugin to start.
  void check().then(result => console.log(`preset-health: ${result}`), error => console.log(`preset-health: ${error.message}`))
}
