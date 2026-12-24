/** Loaded into dsh by CI: prints whether the Factory preset works, because dsh does not log a broken preset. */
export const name = 'preset-health'
export const inject = ['agentPresets', 'loader']

export function apply(ctx) {
  // Not awaited: the loader also waits for this plugin to start.
  void ctx.loader.await()
    .then(() => ctx.agentPresets.resolve('factory'))
    .then(({ broken }) => console.log(`preset-health: ${broken ?? 'ok'}`), error => console.log(`preset-health: ${error.message}`))
}
