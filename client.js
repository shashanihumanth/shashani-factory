/** Browser half of the bundle. dsh runs it as a classic script, so it is plain JavaScript and needs no build. */
window.__ModuleLoader__.load({
  id: 'shashani-factory',
  factory() {
    return {
      inject: ['theme'],
      apply(ctx) {
        // Set by src/theme.ts only while the Theme component is on.
        const tokens = window.__SHASHANI_FACTORY_THEME__
        if (tokens) ctx.effect(() => ctx.theme.overrideTokens('shashani-factory/theme', tokens))
      },
    }
  },
})
