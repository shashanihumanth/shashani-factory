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
        const { createElement, useSyncExternalStore } = require('react')
        // dsh's own logo is registered at 0, and the lowest priority shows.
        const replace = (slot, component) => ctx.slots.inject(slot, () => ctx.slots.register({ name: slot, priority: -1 }, component))
        for (const part of ['mark', 'name']) {
          replace(`sidebar.brand.${part}`, () => createElement('span', { style: { display: 'flex' }, dangerouslySetInnerHTML: { __html: theme.brand[part] } }))
        }

        let name = theme.userName
        const listeners = new Set()
        const greet = (next) => {
          name = next
          for (const listener of listeners) listener()
        }
        const subscribe = (listener) => {
          listeners.add(listener)
          return () => listeners.delete(listener)
        }
        replace('conversation.hero.brand.mark', () => {
          const current = useSyncExternalStore(subscribe, () => name)
          return createElement('span', null, current ? `What’s up next, ${current}?` : 'What’s up next?')
        })

        // The name of a DeepSeek account wins. While it is not known yet, the greeting has no name, so it never changes from one to another.
        ctx.inject(['accountUi', 'remote', 'remote.account', 'locale'], (account) => {
          let reads = 0
          // Stays through a lost connection, after which dsh reports the account as if it were new.
          let accountName
          const update = async ({ view, failed }, reset) => {
            // A lost connection says nothing new about an account we already know.
            if (!reset || (failed && view)) return
            const read = ++reads
            if (view?.status !== 'credential-stored') {
              accountName = undefined
              return greet(view || failed ? theme.userName : undefined)
            }
            greet(accountName)
            let fullName
            try {
              const profile = await account.remote.account.getProfile(account.accountUi.clientMetadata(account.locale.getSnapshot().active))
              // Never `contact`, which is a phone number or an email address.
              if (profile.ok && profile.value?.status === 'ready') fullName = profile.value.value.name
            } catch (error) {
              console.warn('[shashani-factory] could not read the account name', error)
            }
            if (read !== reads) return
            accountName = fullName?.trim().split(/\s+/)[0] || accountName
            greet(accountName || theme.userName)
          }
          account.on('account-ui/change', update)
          account.effect(() => () => {
            reads++
            greet(theme.userName)
          })
          void update(account.accountUi.getSnapshot(), true)
        })
      },
    }
  },
})
