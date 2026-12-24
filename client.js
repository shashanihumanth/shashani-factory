/** Browser half of the bundle. dsh runs it as a classic script, so it is plain JavaScript and needs no build. */
window.__ModuleLoader__.load({
  id: 'shashani-factory',
  factory(require) {
    return {
      inject: ['slots', 'theme'],
      apply(ctx) {
        // Set by src/theme.ts only while the Theme component is on.
        const theme = window.__SHASHANI_FACTORY_THEME__
        if (!theme) return
        ctx.effect(() => ctx.theme.overrideTokens('shashani-factory/theme', theme.tokens))
        const { createElement } = require('react')
        for (const part of ['mark', 'name']) {
          const slot = `sidebar.brand.${part}`
          const Brand = () => createElement('span', { style: { display: 'flex' }, dangerouslySetInnerHTML: { __html: theme.brand[part] } })
          // dsh's own logo is registered at 0, and the lowest priority shows.
          ctx.slots.inject(slot, () => ctx.slots.register({ name: slot, priority: -1 }, Brand))
        }
      },
    }
  },
})
