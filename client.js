/** Browser half of the bundle. dsh runs it as a classic script, so it is plain JavaScript and needs no build. */
window.__ModuleLoader__.load({
  id: 'shashani-factory',
  factory(require) {
    return {
      inject: ['slots', 'theme'],
      apply(ctx) {
        // Each global is set only while its component is on.
        if (window.__SHASHANI_FACTORY_GIT_PANEL__) addGitPanel(ctx, require, window.__SHASHANI_FACTORY_GIT_PANEL__)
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

/** The Git section of the session panel: open branches with their stage, and the latest commits. src/git-panel.ts serves the data. */
function addGitPanel(ctx, require, { openWork }) {
  const { createElement: h, useEffect, useState } = require('react')
  const ui = require('@deepseek-ai/dsh-client-ui-primitives/client')
  const REFRESH_MS = 10_000
  // dsh folds a list after five rows, and only when that hides at least two.
  const SHOWN = 5

  const STAGES = {
    working: ['Working', ui.IconEditOutlineRegular],
    draft: ['Draft', ui.IconFilesDiffOutlineRegular],
    running: ['CI running'],
    failed: ['CI failed', ui.IconCloseOutlineRegular],
    conflict: ['Conflict', ui.IconWarningTriangleOutlineRegular],
    unchecked: ['No checks', ui.IconClockOutlineRegular],
    ready: ['Ready', ui.IconCheckOutlineRegular],
    cleanup: ['Clean up', ui.IconTrashOutlineRegular],
  }
  const count = (number, word) => `${number} ${word}${number === 1 ? '' : 's'}`

  /** Reads while the panel shows and the page is visible, and at once when a turn starts or ends. */
  function useOpenWork(sessionId, running) {
    const [text, setText] = useState()
    useEffect(() => {
      let timer
      let request
      const read = async (fresh) => {
        clearTimeout(timer)
        request?.abort()
        if (document.visibilityState === 'hidden') return
        const { signal } = request = new AbortController()
        try {
          const response = await fetch(`${openWork}?session=${encodeURIComponent(sessionId)}${fresh ? '&fresh' : ''}`, { signal })
          // The same text keeps the state, so nothing is drawn again. A failure keeps what is shown.
          if (response.ok) setText(await response.text())
        } catch (error) {
          if (!signal.aborted) console.warn('[shashani-factory] could not read the open work', error)
        }
        if (!signal.aborted) timer = setTimeout(read, REFRESH_MS)
      }
      const onVisibility = () => void read()
      void read(true)
      document.addEventListener('visibilitychange', onVisibility)
      return () => {
        document.removeEventListener('visibilitychange', onVisibility)
        clearTimeout(timer)
        request?.abort()
      }
    }, [sessionId, running])
    return text === undefined ? undefined : JSON.parse(text)
  }

  /** One line of the panel. dsh styles it by these attributes. */
  function Row({ at, icon, name, detail, url, trailing, ...attributes }) {
    const body = { 'data-row-part': 'body' }
    const label = detail ? `${name}, ${detail}` : name
    return h('div', { 'data-session-panel-row': '', style: { '--at': at }, ...attributes },
      h(ui.Tooltip, { label, side: 'left', delayMs: 500 },
        h(url ? 'button' : 'span', url ? { ...body, type: 'button', 'aria-label': `${label}. Open on GitHub`, onClick: () => window.open(url, '_blank', 'noopener,noreferrer') } : body,
          icon && h('span', { 'data-row-part': 'icon', 'aria-hidden': true }, icon),
          h('span', { 'data-row-part': 'content' }, name))),
      trailing)
  }

  function Stage({ stage, files }) {
    const [word, Icon] = STAGES[stage]
    return h('span', { 'data-row-part': 'trailing', 'data-stage': stage },
      Icon ? h(Icon, { size: 14, 'aria-hidden': true }) : h('span', { className: 'shashani-git-dot' }),
      stage === 'working' && files > 0 ? count(files, 'file') : word)
  }

  const commitIcon = h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor' },
    h('circle', { cx: 8, cy: 8, r: 2.5 }), h('path', { d: 'M8 1.5v4M8 10.5v4' }))

  function branchRows({ name, stage, files, current, pullRequest, tickets, merged }, isTicket) {
    const detail = [STAGES[stage][0], files > 0 && count(files, 'uncommitted file'), pullRequest && `pull request #${pullRequest.number}`, current && 'this session'].filter(Boolean).join(', ')
    return [
      { key: name, name, detail, url: pullRequest?.url, icon: h(ui.IconBranchOutlineRegular, { size: 16 }), 
        // A new key draws the stage again, which plays its motion once.
        trailing: h(Stage, { key: stage, stage, files }),
        ...isTicket && { 'data-ticket': '' }, ...current && { 'aria-current': 'true' } },
      ...tickets.flatMap(ticket => branchRows(ticket, true)),
      ...merged > 0 ? [{ key: `${name} merged`, name: `${count(merged, 'ticket')} merged`, icon: h(ui.IconCheckOutlineRegular, { size: 16 }), 'data-ticket': '' }] : [],
    ]
  }

  function GitSection({ sessionId, useSessionStatus, renderFactorySlot }) {
    const work = useOpenWork(sessionId, useSessionStatus(statuses => statuses.get(sessionId)?.running))
    const [unfolded, setUnfolded] = useState({})
    if (work?.state !== 'ready') return null
    const { branches, kept, recent, offline } = work
    const fold = (id, label) => renderFactorySlot('conversation.session.panel.fold', {
      expanded: Boolean(unfolded[id]), label, name: label, onToggle: () => setUnfolded({ ...unfolded, [id]: !unfolded[id] }),
    })
    const isLong = branches.length > SHOWN + 1
    const rows = (isLong && !unfolded.branches ? branches.slice(0, SHOWN) : branches).flatMap(branch => branchRows(branch, false))
    return h('div', { className: 'shashani-git' },
      rows.map((row, at) => h(Row, { ...row, at })),
      rows.length === 0 && h('div', { className: 'shashani-git-note' }, 'No open work'),
      isLong && fold('branches', unfolded.branches ? 'Show less' : `${branches.length - SHOWN} more`),
      kept.length > 0 && fold('kept', `Kept: ${kept.length} research or prototype`),
      unfolded.kept && kept.map(name => h(Row, { key: `kept ${name}`, name, icon: h(ui.IconBranchOutlineRegular, { size: 16 }) })),
      offline && h('div', { className: 'shashani-git-note' }, 'No answer from GitHub, so pull requests and CI are missing'),
      h('div', { className: 'shashani-git-note' }, 'Recent commits'),
      recent.map(({ hash, title, pullRequest }, at) => h(Row, {
        key: hash, at: rows.length + at, name: title, icon: commitIcon, url: pullRequest?.url,
        detail: pullRequest && `pull request #${pullRequest.number}`,
        trailing: pullRequest && h('span', { 'data-row-part': 'trailing' }, `#${pullRequest.number}`),
      })))
  }

  ctx.slots.inject('conversation.session.panel.section', () => ctx.slots.register(
    // Between the environment (0) and the change requests (100) of dsh.
    { name: 'conversation.session.panel.section', id: 'shashani-factory.git', order: 50, label: 'Git' },
    GitSection,
  ))
}
