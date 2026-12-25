/** Browser half of the bundle. dsh runs it as a classic script, so it is plain JavaScript and needs no build. */
window.__ModuleLoader__.load({
  id: 'shashani-factory',
  factory(require) {
    return {
      inject: ['slots', 'theme'],
      apply(ctx) {
        // Each global is set only while its component is on.
        if (window.__SHASHANI_FACTORY_GIT_PANEL__) addGitPanel(ctx, require, window.__SHASHANI_FACTORY_GIT_PANEL__)
        if (window.__SHASHANI_FACTORY_VISUAL__) addVisuals(ctx, require, window.__SHASHANI_FACTORY_VISUAL__)
        if (window.__SHASHANI_FACTORY_SESSION_DELETION__) addSessionDeletion(ctx, require, window.__SHASHANI_FACTORY_SESSION_DELETION__)
        const theme = window.__SHASHANI_FACTORY_THEME__
        if (!theme) return
        ctx.effect(() => ctx.theme.overrideTokens('shashani-factory/theme', theme.tokens))
        ctx.effect(() => addWorkingLine(theme.workingPhrases))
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
          return createElement('span', { lang: 'en' }, current ? `What’s up next, ${current}?` : 'What’s up next?')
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

/**
 * Our orb and phrases in the line that dsh shows while the agent works. dsh has no slot or setting for either.
 * src/working-line.ts holds the phrases and the style.
 */
function addWorkingLine(phrases) {
  const PHRASE_MS = 20_000
  const FRAME_MS = 66
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const started = new WeakSet()
  let lastPhrase
  const nextPhrase = () => {
    const others = phrases.filter(phrase => phrase !== lastPhrase)
    return lastPhrase = others[Math.floor(Math.random() * others.length)]
  }

  const start = (row) => {
    const icon = row.querySelector(':scope>span:last-child>span:first-child')
    const text = icon?.nextElementSibling
    if (!text || started.has(row)) return
    started.add(row)
    const canvas = document.createElement('canvas')
    icon.append(canvas)
    const paint = orbPainter(canvas)
    const startedAt = performance.now()
    const draw = () => paint(reducedMotion.matches ? ORB_SOLVED : (performance.now() - startedAt) / 1000)
    let isOnScreen = true
    const screen = new IntersectionObserver((entries) => { isOnScreen = entries.at(-1).isIntersecting })
    screen.observe(icon)

    // dsh can be in another language, and a screen reader would read English words with its sounds.
    text.lang = 'en'
    const status = row.querySelector('[role=status]')
    if (status) status.lang = 'en'

    let phrase = nextPhrase()
    let phraseSince = startedAt
    const change = async () => {
      phraseSince = performance.now()
      await text.animate({ opacity: [1, 0] }, { duration: 150, easing: 'ease-in' }).finished
      phrase = nextPhrase()
      write()
      text.animate({ opacity: [0, 1] }, { duration: 250, easing: 'ease-out' })
    }
    const write = () => {
      // Rejects when the line goes away during the fade.
      if (performance.now() - phraseSince >= PHRASE_MS) change().catch(() => {})
      const label = text.querySelector(':scope>span>span')
      if (label) {
        // Hours, minutes and seconds. The words around them depend on the language of dsh.
        const time = (label.textContent.match(/\d+/g) ?? []).reverse().map((part, at) => part + 'smh'[at]).reverse().join(' ')
        const show = (words) => {
          const line = time ? `${words} for ${time} ···` : words
          // React keeps the text node, so it is changed in place.
          if (label.textContent !== line) label.firstChild.nodeValue = line
          // The moving light is a copy of the text in an attribute.
          const copy = text.querySelector('[data-shimmer-text]')
          if (copy && copy.dataset.shimmerText !== line) copy.dataset.shimmerText = line
        }
        show(phrase)
        // On a narrow screen the phrase gets shorter, never the time.
        for (let end = phrase.length - 1; end > 2 && text.scrollWidth > text.clientWidth; end--) show(`${phrase.slice(0, end).trimEnd()}…`)
      }
      if (status && status.textContent !== 'Working') status.firstChild.nodeValue = 'Working'
      // A still orb is drawn only here, once a second, so that it follows the theme.
      if (reducedMotion.matches) draw()
      // Its own changes must not call it again.
      observer.takeRecords()
    }
    // dsh writes the time every second. The observer runs before the page is drawn, so its own text never shows.
    const observer = new MutationObserver(write)
    write()
    draw()
    observer.observe(row, { subtree: true, childList: true, characterData: true, attributeFilter: ['data-shimmer-text'] })
    // A timer, because requestAnimationFrame would wake the page for every frame of the screen.
    const timer = setInterval(() => {
      if (row.isConnected) return reducedMotion.matches || !isOnScreen || draw()
      clearInterval(timer)
      observer.disconnect()
      screen.disconnect()
    }, FRAME_MS)
  }

  const appeared = ({ animationName, target }) => {
    if (animationName === 'shashani-working') start(target.parentElement)
  }
  document.addEventListener('animationstart', appeared)
  return () => document.removeEventListener('animationstart', appeared)
}

/** A moment, in seconds, at which the orb is a finished globe. */
const ORB_SOLVED = 3.5

/** A cube of flickering bits. A bright line moves down and presses it into a globe, layer by layer. Then it falls apart again. */
function orbPainter(canvas) {
  const LOOP = 4.5
  const SCAN = { from: 0.8, seconds: 1.8, reach: 1.2 }
  const SIDE = 4
  const TILT = -0.38
  const pen = canvas.getContext('2d')
  const clamp = x => Math.min(1, Math.max(0, x))
  const ease = (x) => {
    const at = clamp(x)
    return at < 0.5 ? 4 * at ** 3 : 1 - (2 - 2 * at) ** 3 / 2
  }
  /** Goes a little too far and comes back. */
  const snap = (x) => {
    const left = clamp(x) - 1
    return 1 + 2.2 * left ** 3 + 1.2 * left ** 2
  }
  /** The same number from 0 to 1 for the same seed. */
  const noise = (seed) => {
    const value = Math.sin(seed * 127.1) * 43758.5453
    return value - Math.floor(value)
  }
  const dots = []
  for (let at = 0; at < SIDE ** 3; at++) {
    const cell = [at % SIDE, Math.floor(at / SIDE) % SIDE, Math.floor(at / SIDE ** 2)]
    if (cell.some(v => v === 0 || v === SIDE - 1)) dots.push(cell.map(v => v / (SIDE - 1) * 2 - 1))
  }

  let size, base, light
  let styledAt = -Infinity
  /** Once a second, because reading a size or a style can make the page lay itself out again. */
  const readStyle = () => {
    if (performance.now() - styledAt < 1000) return
    size = canvas.clientWidth
    // Hidden. Looking again at the next frame keeps the orb from being blank for a second after it is back.
    if (size === 0) return
    styledAt = performance.now()
    const pixels = Math.round(size * Math.max(2, devicePixelRatio))
    if (canvas.width !== pixels) canvas.width = canvas.height = pixels
    base = getComputedStyle(canvas.parentElement).color
    light = getComputedStyle(canvas).color
  }

  return (seconds) => {
    readStyle()
    if (size === 0) return
    const now = seconds % LOOP
    const scan = SCAN.reach - (now - SCAN.from) / SCAN.seconds * 2 * SCAN.reach
    const scanning = now > SCAN.from && now < SCAN.from + SCAN.seconds
    const flash = clamp(1 - Math.abs(now - 3.05) / 0.35)
    const spin = seconds * 0.6
    const points = dots.map(([x, y, z], at) => {
      const reached = SCAN.from + (SCAN.reach - y) / 2 / SCAN.reach * SCAN.seconds
      const pressed = snap((now - reached) / 0.45) - ease((now - 3.7 - noise(at) * 0.3) / 0.5)
      const scale = 0.68 * (1 - pressed) + pressed / Math.hypot(x, y, z)
      const glow = scanning ? clamp(1 - Math.abs(y - scan) * 3) : 0
      const bit = noise(at + Math.floor(seconds * 7 + noise(at) * 9) * 13) > 0.5
      const across = (x * Math.cos(spin) + z * Math.sin(spin)) * scale
      const depth = (z * Math.cos(spin) - x * Math.sin(spin)) * scale
      const near = clamp((y * scale * Math.sin(TILT) + depth * Math.cos(TILT) + 1) / 2)
      const shine = Math.max(glow, flash)
      const strength = pressed > 0.5 || glow > 0.3 || bit ? 1 : 0.5
      return {
        x: across,
        y: y * scale * Math.cos(TILT) - depth * Math.sin(TILT),
        near,
        shine,
        // The cube is smaller than the globe, so its dots are larger.
        bulk: 1.15 - 0.15 * clamp(pressed),
        alpha: Math.min(1, (0.1 + 0.85 * near ** 0.9) * strength + shine * 0.3 * near),
      }
    }).sort((one, two) => one.near - two.near)

    const unit = canvas.width / size
    pen.setTransform(unit, 0, 0, unit, canvas.width / 2, canvas.height / 2)
    pen.clearRect(-size / 2, -size / 2, size, size)
    for (const { x, y, near, shine, bulk, alpha } of points) {
      pen.beginPath()
      pen.arc(x * size * 0.44, -y * size * 0.44, size / 18 * 0.92 * bulk * (0.55 + 0.5 * near + 0.22 * shine), 0, 2 * Math.PI)
      for (const [color, share] of [[base, 1 - shine], [light, shine]]) {
        if (share === 0) continue
        pen.globalAlpha = alpha * share
        pen.fillStyle = color
        pen.fill()
      }
    }
  }
}

/** `current` is set while dsh has a message box. Requests are written into it, and the user reads and sends them. */
function addMessageBox(ctx) {
  const box = { current: undefined }
  ctx.inject(['sessions', 'conversation'], scope => scope.effect(() => {
    box.current = {
      // Only the Factory preset has the persona.
      agentName: sessionId => scope.sessions.binding(sessionId)?.session.projections.faceOf('agentPreset').getSnapshot() === 'factory' ? 'Veda' : 'the agent',
      /** `replaceable` lists earlier requests that this one takes the place of, when nothing else was typed. */
      write: (sessionId, prompt, replaceable = []) => {
        const binding = scope.sessions.binding(sessionId)
        if (!binding) return
        const input = scope.conversation.input.for(binding.ctx)
        // A second click must not write it twice. Text that is already there stays.
        const { draft } = input.state.getSnapshot()
        const whenDraftExists = replaceable.includes(draft.trim()) ? 'replace' : 'append'
        if (!draft.includes(prompt) && scope.conversation.input.requestDraftInitialization(binding, { prompt, whenDraftExists }) === 'blocked') {
          input.notify('error', 'The message box is busy. Try again in a moment.')
        }
        input.focus()
      },
    }
    return () => { box.current = undefined }
  }))
  return box
}

/**
 * The Git section of the session panel, with open branches and the latest commits, and the tab in the right sidebar with
 * the graph and one commit. src/git-panel.ts serves the data and the style.
 */
function addGitPanel(ctx, require, { path: gitPath }) {
  const { createElement: h, Fragment, useEffect, useMemo, useReducer, useRef, useState } = require('react')
  const ui = require('@deepseek-ai/dsh-client-ui-primitives/client')
  const REFRESH_MS = 10_000
  const CHECKS_REFRESH_MS = 30_000
  // dsh folds a list after five rows, and only when that hides at least two.
  const SHOWN = 5
  const PAGE = 200
  const TAB = 'shashani-factory-git'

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
  /** What CI said about a pull request, as one of the stages above. */
  const CHECKS = { passed: ['CI passed', 'ready'], failed: ['CI failed', 'failed'], pending: ['CI running', 'running'], none: ['No checks', 'unchecked'] }
  const count = (number, word) => `${number.toLocaleString('en')} ${word}${number === 1 ? '' : 's'}`
  const openLink = url => window.open(url, '_blank', 'noopener,noreferrer')
  const gitUrl = (sessionId, view, query = {}) => `${gitPath}?${new URLSearchParams({ session: sessionId, view, ...query })}`

  /** The Git icon, with the canvas, margins and bold lines of dsh's own pictures on the Start page of the sidebar. */
  const GitArtwork = ({ size = 36, className, viewBox = '0 0 36 36' }) => h('svg', { width: size, height: size, className, viewBox, fill: 'none', stroke: 'var(--dsw-alias-button-info-fill)', strokeWidth: 2.5, 'aria-hidden': true },
    h('path', { d: 'M7.5 18H15L21.6 12.2M15 18L21.6 23.8' }), h('circle', { cx: 24, cy: 10.5, r: 3 }), h('circle', { cx: 24, cy: 25.5, r: 3 }))

  /** Set while dsh has a right sidebar. */
  let openGraph
  ctx.inject(['sidebarRight', 'sidebarRightTabs'], (scope) => {
    scope.effect(() => scope.sidebarRightTabs.register({
      id: TAB, kind: TAB, title: () => 'Git',
      guide: [{ id: 'graph', order: 70, title: () => 'Git', description: () => 'Commits and branches of this repository', icon: GitArtwork }],
    }))
    scope.effect(() => {
      openGraph = commit => scope.sidebarRight.openTab(TAB, commit && { params: { commit } })
      return () => { openGraph = undefined }
    })
  })

  /** What the button of a stuck branch does, and the request it writes. The user reads and sends it. */
  const REQUESTS = {
    failed: ['fix CI', (name, pr) => `CI failed on ${pr} of the branch ${name}. Find the cause, fix it on that branch and push.`],
    conflict: ['resolve the conflict', (name, pr) => `The branch ${name} of ${pr} conflicts with the branch it goes into. Merge that branch into it, resolve the conflicts and push.`],
    cleanup: ['clean up', (name, pr) => `The branch ${name}${pr ? ` of ${pr}` : ''} is merged. Remove its worktree and delete the branch. If it holds work that is not merged, stop and tell me.`],
  }

  const box = addMessageBox(ctx)

  /** Reads again while `isVisible` and the page is, and at once when a turn starts or ends. `undefined` while it loads, `null` when nothing could be read yet. */
  function useLive(url, running, isVisible = true, refreshMs = REFRESH_MS) {
    const [text, setText] = useState()
    useEffect(() => {
      if (!url || !isVisible) return
      let timer
      let request
      const read = async (fresh) => {
        clearTimeout(timer)
        request?.abort()
        if (document.visibilityState === 'hidden') return
        const { signal } = request = new AbortController()
        try {
          const response = await fetch(fresh ? `${url}&fresh` : url, { signal })
          if (!response.ok) throw new Error(`dsh answered ${response.status}`)
          // The same text keeps the state, so nothing is drawn again.
          setText(await response.text())
        } catch (error) {
          if (!signal.aborted) {
            console.warn('[shashani-factory] could not read the repository', error)
            // Keeps what is shown.
            setText(shown => shown ?? 'null')
          }
        }
        if (!signal.aborted) timer = setTimeout(read, refreshMs)
      }
      const onVisibility = () => void read()
      void read(true)
      document.addEventListener('visibilitychange', onVisibility)
      return () => {
        document.removeEventListener('visibilitychange', onVisibility)
        clearTimeout(timer)
        request?.abort()
      }
    }, [url, running, isVisible])
    return useMemo(() => text === undefined ? undefined : JSON.parse(text), [text])
  }

  /** Reads something that never changes, such as a commit. `undefined` while it loads, `null` when it cannot be read. */
  function useOnce(url) {
    const [answer, setAnswer] = useState({})
    useEffect(() => {
      if (!url) return
      const request = new AbortController()
      fetch(url, { signal: request.signal })
        .then(response => response.ok ? response.json() : null)
        .catch(() => null)
        .then((value) => { if (!request.signal.aborted) setAnswer({ url, value }) })
      return () => request.abort()
    }, [url])
    return answer.url === url ? answer.value : undefined
  }

  /** The icons of dsh are hidden from screen readers and drop a label of their own. */
  const NamedIcon = ({ label, icon, size }) => h('span', { role: 'img', 'aria-label': label, className: 'shashani-git-named' }, h(icon, { size }))

  /** What stands in place of content. A screen reader reads it aloud when it appears. */
  const Note = ({ text, isError }) => h('div', { className: 'shashani-git-note', role: isError ? 'alert' : 'status' }, text)

  /** One line of the panel. dsh styles it by these attributes. */
  function Row({ at, icon, name, detail, url, onOpen, trailing, ask, ...attributes }) {
    const body = { 'data-row-part': 'body' }
    const label = detail ? `${name}, ${detail}` : name
    const action = onOpen ? { ...body, type: 'button', 'aria-label': label, onClick: onOpen }
      : url && { ...body, type: 'button', 'aria-label': `${label}. Open on GitHub`, onClick: () => openLink(url) }
    return h('div', { 'data-session-panel-row': '', style: { '--at': at }, ...attributes },
      h(ui.Tooltip, { label, side: 'left', delayMs: 500 },
        h(action ? 'button' : 'span', action || body,
          icon && h('span', { 'data-row-part': 'icon', 'aria-hidden': true }, icon),
          h('span', { 'data-row-part': 'content' }, name))),
      trailing,
      ask && h('span', { 'data-row-part': 'menu' }, h(ui.Tooltip, { label: ask.label, side: 'left' },
        h('button', { type: 'button', 'aria-label': `${ask.label}: ${name}`, onClick: ask.onClick }, h(ui.IconNewChatOutlineRegular, { size: 16 })))))
  }

  /** Rows that unfold when they are added later and fold before they are gone. */
  function Rows({ rows, start = 0 }) {
    const drawn = useRef()
    const added = useRef(new Set())
    const [, redraw] = useReducer(times => times + 1, 0)
    const keys = new Set(rows.map(({ key }) => key))
    const list = [...rows]
    if (drawn.current) {
      const known = new Set(drawn.current.map(({ key }) => key))
      for (const key of keys) if (!known.has(key)) added.current.add(key)
      // Without motion there is no end of it to wait for.
      if (!matchMedia('(prefers-reduced-motion:reduce)').matches) {
        drawn.current.forEach((row, at, all) => {
          if (!keys.has(row.key)) list.splice(list.findIndex(({ key }) => key === all[at - 1]?.key) + 1, 0, { ...row, isLeaving: true })
        })
      }
    }
    useEffect(() => { drawn.current = list })
    return list.map(({ key, isLeaving, ...row }, at) => h(Row, {
      ...row, key, at: start + at, 'data-motion': isLeaving ? 'fold' : added.current.has(key) ? 'unfold' : undefined, inert: isLeaving,
      onAnimationEnd: isLeaving && (({ target, currentTarget }) => {
        if (target !== currentTarget) return
        added.current.delete(key)
        drawn.current = drawn.current.filter(other => other.key !== key)
        redraw()
      }),
    }))
  }

  function Stage({ stage, children, ...attributes }) {
    const Icon = STAGES[stage][1]
    return h('span', { ...attributes, 'data-stage': stage },
      Icon ? h(Icon, { size: 14, 'aria-hidden': true }) : h('span', { className: 'shashani-git-dot' }), children)
  }

  const commitIcon = h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor' },
    h('circle', { cx: 8, cy: 8, r: 2.5 }), h('path', { d: 'M8 1.5v4M8 10.5v4' }))

  function branchRows({ name, stage, files, current, pullRequest, tickets, merged }, askFor, isTicket) {
    const detail = [STAGES[stage][0], files > 0 && count(files, 'uncommitted file'), pullRequest && `pull request #${pullRequest.number}`, current && 'this session'].filter(Boolean).join(', ')
    return [
      { key: name, name, detail, url: pullRequest?.url, icon: h(ui.IconBranchOutlineRegular, { size: 16 }),
        // A new key draws the stage again, which plays its motion once.
        trailing: h(Stage, { key: stage, stage, 'data-row-part': 'trailing' }, stage === 'working' && files > 0 ? count(files, 'file') : STAGES[stage][0]),
        ask: askFor(stage, name, pullRequest), ...isTicket && { 'data-ticket': '' }, ...current && { 'aria-current': 'true' } },
      ...tickets.flatMap(ticket => branchRows(ticket, askFor, true)),
      ...merged > 0 ? [{ key: `${name} merged`, name: `${count(merged, 'ticket')} merged`, icon: h(ui.IconCheckOutlineRegular, { size: 16 }), 'data-ticket': '' }] : [],
    ]
  }

  const useRunning = (useSessionStatus, sessionId) => useSessionStatus(statuses => statuses.get(sessionId)?.running)

  function GitSection({ sessionId, useSessionStatus, renderFactorySlot, dismissOverlay }) {
    const work = useLive(gitUrl(sessionId, 'work'), useRunning(useSessionStatus, sessionId))
    const [unfolded, setUnfolded] = useState({})
    if (work?.state !== 'ready') return null
    const { branches, kept, recent, offline } = work
    const fold = (id, label) => renderFactorySlot('conversation.session.panel.fold', {
      expanded: Boolean(unfolded[id]), label, name: label, onToggle: () => setUnfolded({ ...unfolded, [id]: !unfolded[id] }),
    })
    const show = openGraph && ((commit) => {
      dismissOverlay()
      openGraph(commit)
    })
    const askFor = (stage, name, pullRequest) => {
      const [action, request] = REQUESTS[stage] ?? []
      const message = box.current
      return message && action && {
        label: `Ask ${message.agentName(sessionId)} to ${action}`,
        onClick: () => {
          dismissOverlay()
          message.write(sessionId, request(name, pullRequest && `pull request #${pullRequest.number} (${pullRequest.url})`))
        },
      }
    }
    const isLong = branches.length > SHOWN + 1
    const rows = (isLong && !unfolded.branches ? branches.slice(0, SHOWN) : branches).flatMap(branch => branchRows(branch, askFor))
    return h('div', { className: 'shashani-git', lang: 'en' },
      h(Rows, { rows }),
      rows.length === 0 && h('div', { className: 'shashani-git-note' }, 'No open work'),
      isLong && fold('branches', unfolded.branches ? 'Show less' : `${branches.length - SHOWN} more`),
      kept.length > 0 && fold('kept', `Kept: ${kept.length} research or prototype`),
      h(Rows, { rows: unfolded.kept ? kept.map(name => ({ key: name, name, icon: h(ui.IconBranchOutlineRegular, { size: 16 }) })) : [] }),
      offline && h('div', { className: 'shashani-git-note' }, 'No answer from GitHub, so pull requests and CI are missing'),
      h('div', { className: 'shashani-git-note' }, 'Recent commits'),
      h(Rows, { start: rows.length, rows: recent.map(({ hash, title, pullRequest }) => ({
        key: hash, name: title, icon: commitIcon, url: pullRequest?.url, onOpen: show && (() => show(hash)),
        detail: pullRequest && `pull request #${pullRequest.number}`,
        trailing: pullRequest && h('span', { 'data-row-part': 'trailing' }, `#${pullRequest.number}`),
      })) }),
      show && h(Row, { at: rows.length + recent.length, name: 'Show the graph', icon: h(ui.IconBranchOutlineRegular, { size: 16 }), onOpen: () => show() }))
  }

  const LANE = 12
  const ROW = 28
  const MIDDLE = ROW / 2
  const laneX = lane => 9 + lane * LANE
  function linePath({ from, to, part }) {
    const [x, y] = [laneX(from), laneX(to)]
    const [start, end] = part === 'bottom' ? [MIDDLE, ROW] : [0, part === 'top' ? MIDDLE : ROW]
    if (from === to) return `M${x} ${start}V${end}`
    // The curve leaves and arrives upright, so it joins the lines of the next rows.
    return `M${x} ${start}C${x} ${end - 2} ${y} ${start + 2} ${y} ${end}`
  }

  /** The first color is only for the default branch. The others repeat. */
  const lineColor = color => color === 0 ? 0 : (color - 1) % 3 + 1

  function Labels({ labels }) {
    return labels.map(({ name, kind, current }) => h('span', { key: `${kind} ${name}`, className: 'shashani-git-label', title: name, ...current && { 'data-current': '' } },
      current && h(NamedIcon, { label: 'This session:', icon: ui.IconCheckOutlineRegular, size: 12 }), h('span', null, kind === 'tag' ? `tag: ${name}` : name)))
  }

  function Graph({ commits, selected, onSelect }) {
    const list = useRef(null)
    const width = laneX(Math.max(0, ...commits.map(({ lane, lines }) => Math.max(lane, ...lines.map(({ from, to }) => Math.max(from, to)))))) + 9
    // A commit that was opened from the panel can be further down.
    useEffect(() => { list.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' }) }, [selected, commits.length > 0])
    const onKeyDown = (event) => {
      const next = { ArrowDown: 'nextElementSibling', ArrowUp: 'previousElementSibling' }[event.key]
      const target = next && document.activeElement[next]
      if (!target?.dataset.hash) return
      event.preventDefault()
      target.focus()
      onSelect(target.dataset.hash)
    }
    // One stop for the Tab key; the arrow keys move between commits.
    const stop = commits.some(({ hash }) => hash === selected) ? selected : commits[0]?.hash
    return h('div', { ref: list, role: 'group', 'aria-label': 'Commits', className: 'shashani-git-graph', style: { '--graph': `${Math.min(width, 9 + 10 * LANE)}px` }, onKeyDown },
      commits.map(({ hash, title, pullRequest, labels, lane, color, lines }, at) => h('button', {
        key: hash, type: 'button', 'data-hash': hash, 'aria-pressed': hash === selected, tabIndex: hash === stop ? 0 : -1, onClick: () => onSelect(hash),
        // Only what is on the first screen moves.
        ...at < 30 && { 'data-enter': '', style: { '--at': at } },
      },
      h('svg', { width, height: ROW, 'aria-hidden': true },
        lines.map((line, index) => h('path', { key: index, d: linePath(line), pathLength: 1, 'data-color': lineColor(line.color) })),
        h('circle', { cx: laneX(lane), cy: MIDDLE, r: 4, 'data-color': lineColor(color) })),
      // Many labels would leave no room for the title. The details show all of them.
      h(Labels, { labels: [...labels].sort((a, b) => Boolean(b.current) - Boolean(a.current)).slice(0, 2) }),
      // The style shows one of the two, because a narrow graph has only one label.
      [['wide', 2], ['narrow', 1]].map(([when, shown]) => labels.length > shown && h('span', { key: when, 'data-when': when, className: 'shashani-git-quiet', title: labels.map(({ name }) => name).join(', ') }, `+${labels.length - shown}`)),
      h('span', { className: 'shashani-git-title', title }, title),
      pullRequest && h('span', { className: 'shashani-git-quiet' }, `#${pullRequest.number}`))))
  }

  function CopyHash({ hash }) {
    const { copied, onCopy } = ui.useClipboardCopy(hash)
    const Icon = copied ? ui.IconCheckOutlineRegular : ui.IconCopyOutlineRegular
    return h('button', { type: 'button', className: 'shashani-git-icon', 'aria-label': copied ? 'Copied' : 'Copy hash', onClick: onCopy }, h(Icon, { key: String(copied), size: 16 }))
  }

  const Changes = ({ added, deleted, from }) => added === undefined || (from && added + deleted === 0) ? h('span', { className: 'shashani-git-quiet' }, from ? 'renamed' : 'binary')
    : h('span', { className: 'shashani-git-changes' }, h('span', null, `+${added}`), ' ', h('span', null, `−${deleted}`))

  function Details({ sessionId, hash, commit, row, isVisible, onSelect, onFile }) {
    const { title, body, author, date, parents, files } = commit
    const pullRequest = row?.pullRequest
    const checks = CHECKS[useLive(pullRequest && gitUrl(sessionId, 'checks', { number: pullRequest.number }), undefined, isVisible, CHECKS_REFRESH_MS)?.state]
    const total = key => files.reduce((sum, file) => sum + (file[key] ?? 0), 0)
    return h('div', { className: 'shashani-git-details' },
      h('h3', null, row?.title ?? title),
      h('div', { className: 'shashani-git-fact' }, h(NamedIcon, { label: 'Author', icon: ui.IconUserOutlineRegular, size: 16 }), author),
      h('div', { className: 'shashani-git-fact' }, h(NamedIcon, { label: 'Date', icon: ui.IconClockOutlineRegular, size: 16 }), new Date(date * 1000).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })),
      h('div', { className: 'shashani-git-fact' }, h('code', null, hash), h(CopyHash, { hash })),
      parents.length > 0 && h('div', { className: 'shashani-git-fact' }, parents.length === 1 ? 'Parent' : 'Parents',
        parents.map(parent => h('button', { key: parent, type: 'button', className: 'shashani-git-code', 'aria-label': `Show parent ${parent.slice(0, 7)}`, onClick: () => onSelect(parent) }, parent.slice(0, 7)))),
      row?.labels.length > 0 && h('div', { className: 'shashani-git-fact' }, h(Labels, row)),
      pullRequest && h('div', { className: 'shashani-git-fact' },
        h('a', { href: pullRequest.url, target: '_blank', rel: 'noopener noreferrer' }, `Pull request #${pullRequest.number}`),
        checks && h(Stage, { stage: checks[1] }, checks[0])),
      body && h('p', null, body),
      h('div', { className: 'shashani-git-files' },
        h('div', { className: 'shashani-git-quiet' }, h('span', null, count(files.length, 'file')), files.length > 0 && h(Changes, { added: total('added'), deleted: total('deleted') })),
        files.map(file => h('button', { key: file.path, type: 'button', 'aria-label': `Show the diff of ${file.path}`, onClick: () => onFile(file) },
          h('span', { className: 'shashani-git-path', title: file.from ? `${file.from} → ${file.path}` : file.path }, h('bdi', null, file.path)), h(Changes, file)))))
  }

  const CODE_LABELS = {
    codeLabel: 'Text', wrapLabel: 'Wrap lines', unwrapLabel: 'Do not wrap lines', copy: 'Copy', copied: 'Copied',
    window: (shown, total) => `${shown} of ${total} lines`, collapse: 'Show less', collapseAria: 'Show fewer lines',
    expand: hidden => `Show ${count(hidden, 'more line')}`, expandAria: hidden => `Show ${count(hidden, 'more line')}`,
  }
  const NOTHING = {
    binary: 'This is a binary file.', large: 'This file is too large to show here.',
    missing: 'This file does not exist in this commit.', unchanged: 'Only the name or the mode of this file changed.',
  }
  const MAX_LINES = 1_000

  function FileView({ sessionId, hash, view, file }) {
    const answer = useOnce(gitUrl(sessionId, view, { commit: hash, path: file.path, ...view === 'diff' && file.from && { from: file.from } }))
    if (answer === undefined) return h(Note, { text: 'Loading…' })
    if (answer?.state === 'diff') return h(ui.DiffBlock, { diffs: answer.hunks.map(hunk => ({ path: file.path, ...hunk })), labels: CODE_LABELS, maxLines: MAX_LINES })
    if (answer?.state === 'text') {
      const lines = answer.text.replace(/\n$/, '').split('\n')
      return h(ui.ReadBlock, { label: file.path, lines: lines.map((text, at) => ({ number: at + 1, text })), totalLines: lines.length, lang: ui.languageForPath(file.path), labels: CODE_LABELS, maxLines: MAX_LINES })
    }
    return h(Note, { text: NOTHING[answer?.state] ?? 'This file could not be read.', isError: !NOTHING[answer?.state] })
  }

  function FilePicker({ files, file, onFile }) {
    const [isOpen, setOpen] = useState(false)
    if (files.length === 1) return null
    return h(ui.Menu, {
      open: isOpen, onClose: () => setOpen(false), portal: true, selectedId: file.path, maxVisibleRows: 12,
      items: files.map(({ path }) => ({ id: path, label: path })),
      onSelect: (path) => {
        setOpen(false)
        onFile(files.find(other => other.path === path))
      },
      anchor: h('button', { type: 'button', className: 'shashani-git-picker', 'aria-haspopup': 'menu', 'aria-expanded': isOpen, onClick: () => setOpen(!isOpen) },
        h('span', { className: 'shashani-git-path' }, h('bdi', null, file.path)), h(ui.IconChevronDownOutlineRegular, { size: 14 })),
    })
  }

  const VIEWS = [{ value: 'details', label: 'Details' }, { value: 'content', label: 'Content' }, { value: 'diff', label: 'Diff' }]

  function CommitPane({ sessionId, hash, row, isVisible, onSelect, onClose }) {
    const commit = useOnce(gitUrl(sessionId, 'commit', { commit: hash }))
    const [view, setView] = useState('details')
    const [picked, setPicked] = useState()
    const file = commit?.files.find(({ path }) => path === picked) ?? commit?.files[0]
    let content
    if (commit === undefined) content = h(Note, { text: 'Loading…' })
    else if (commit === null) content = h(Note, { text: 'This commit could not be read. It may not be on this computer.', isError: true })
    else if (view === 'details') {
      content = h(Details, { sessionId, hash, commit, row, isVisible, onSelect, onFile: ({ path }) => {
        setPicked(path)
        setView('diff')
      } })
    } else if (!file) content = h(Note, { text: 'This commit changes no files.' })
    else content = h('div', null, h(FilePicker, { files: commit.files, file, onFile: ({ path }) => setPicked(path) }), h(FileView, { key: `${view} ${file.path}`, sessionId, hash, view, file }))
    return h('section', { className: 'shashani-git-commit', 'aria-label': 'Commit' },
      h('header', null,
        h(ui.SegmentedControl, { id: 'shashani-git', value: view, options: VIEWS, onChange: setView, label: 'Commit' }),
        h('button', { type: 'button', className: 'shashani-git-icon', 'aria-label': 'Close the commit', onClick: onClose }, h(ui.IconCloseOutlineRegular, { size: 16 }))),
      h('div', { key: `${view} ${hash} ${commit === undefined}`, id: `shashani-git-${view}-panel`, role: 'tabpanel', 'aria-labelledby': `shashani-git-${view}`, tabIndex: 0, className: 'shashani-git-pane' }, content))
  }

  const SCOPES = [{ value: 'all', label: 'All branches' }, { value: 'session', label: 'This session' }]

  function GitTab({ sessionId, useSessionStatus, useTabInfo }) {
    const { visible, navigation } = useTabInfo().tab
    const [scope, setScope] = useState('all')
    const [limit, setLimit] = useState(PAGE)
    const [selected, setSelected] = useState()
    // A click in the panel opens this tab again with another commit.
    useEffect(() => { if (navigation.params?.commit) setSelected(navigation.params.commit) }, [navigation.revision])
    const history = useLive(gitUrl(sessionId, 'history', { limit, ...scope === 'session' && { 'session-only': '' } }), useRunning(useSessionStatus, sessionId), visible)
    if (history === undefined) return h('div', { className: 'shashani-git-tab', lang: 'en' }, h(Note, { key: 'loading', text: 'Loading…' }))
    if (history === null) return h('div', { className: 'shashani-git-tab', lang: 'en' }, h(Note, { key: 'error', text: 'The repository could not be read. Trying again every few seconds.', isError: true }))
    const { commits, hasMore } = history
    if (commits.length === 0) return h('div', { className: 'shashani-git-tab', lang: 'en' }, h(Note, { key: 'empty', text: 'This folder has no Git history yet.' }))
    return h('div', { className: 'shashani-git-tab', lang: 'en' }, h('div', { className: 'shashani-git-split' },
      h('section', { className: 'shashani-git-history', 'aria-label': 'Graph' },
        h('header', null, h(ui.SegmentedControl, { id: 'shashani-git-scope', value: scope, options: SCOPES, onChange: setScope, label: 'Branches' })),
        h('div', { id: `shashani-git-scope-${scope}-panel`, role: 'tabpanel', 'aria-labelledby': `shashani-git-scope-${scope}`, className: 'shashani-git-pane' },
          h(Graph, { commits, selected, onSelect: setSelected }),
          hasMore && h(ui.Button, { variant: 'outline', size: 'sm', onClick: () => setLimit(limit + PAGE) }, 'Show more'))),
      selected && h(CommitPane, { key: selected, sessionId, hash: selected, row: commits.find(({ hash }) => hash === selected), isVisible: visible, onSelect: setSelected, onClose: () => setSelected(undefined) })))
  }

  ctx.slots.inject('conversation.session.panel.section', () => ctx.slots.register(
    // Between the environment (0) and the change requests (100) of dsh.
    { name: 'conversation.session.panel.section', id: 'shashani-factory.git', order: 50, label: 'Git' },
    GitSection,
  ))
  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({ name: 'sidebar.right.pane.tab', key: TAB }, GitTab))
  ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register(
    { name: 'sidebar.right.pane.tab.title', key: TAB },
    // Without the margins, which would make it tiny in a tab.
    () => h(Fragment, null, h(GitArtwork, { size: 16, viewBox: '6 6 24 24' }), 'Git'),
  ))
}

/** The designs in a `visual` block. What comes before the first `<!-- design: name -->` line belongs to all of them. */
function visualDesigns(code) {
  const [shared, ...parts] = code.split(/^[ \t]*<!--\s*design:\s*(.*?)\s*-->[ \t]*$/im)
  if (parts.length === 0) return [{ html: code }]
  return parts.flatMap((name, at) => at % 2 ? [] : [{ name, html: `${shared}\n${parts[at + 1]}` }])
}

/** The designs in a `prototype` block: one `name: address` or `name: file` per line. */
function prototypeDesigns(code) {
  return code.split('\n').flatMap((line) => {
    const [, name, target] = /^\s*(?:[-*]\s+)?(?:(.+?):\s+)?(\S.*?)\s*$/.exec(line) ?? []
    return target ? [{ name, [/^https?:/i.test(target) ? 'app' : 'file']: target }] : []
  })
}

function isLocalApp(address) {
  // Parsed, because `http://localhost:80@example.com` starts like an address of this computer and leads elsewhere.
  const { protocol, hostname, username, password } = URL.parse(address) ?? {}
  return /^https?:$/.test(protocol) && /^(?:localhost|127\.0\.0\.1|\[::1\])$/.test(hostname) && !username && !password
}

/**
 * The address under which dsh shows an app of this computer, or undefined for any other address.
 * Browsers send the cookies of a host name to all of its ports, so on dsh's own name the app would receive dsh's login.
 */
function appAddress(address, page) {
  const url = isLocalApp(address) ? URL.parse(address) : null
  if (!url || !isLocalApp(page.href) || url.port === page.port) return undefined
  url.hostname = page.hostname === 'localhost' ? '127.0.0.1' : 'localhost'
  return url.href
}

function escapeAttribute(text) {
  return text.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
}

/** A page that holds one frame and decides by its policy what that frame can load, also when the frame moves on by itself. */
function framePage(policy, frame) {
  return `<!doctype html><meta http-equiv="Content-Security-Policy" content="${escapeAttribute(policy)}">`
    + `<style>html,body,iframe{display:block;width:100%;height:100%;margin:0;border:0}</style><iframe ${frame}></iframe>`
}

/** Shows an app that can only move within its own address. Otherwise it could move to dsh's host name and receive dsh's login there. */
function appPage(address) {
  return framePage(`default-src 'none'; style-src 'unsafe-inline'; frame-src ${new URL(address).origin}`,
    `sandbox="allow-scripts allow-forms allow-same-origin" referrerpolicy="no-referrer" src="${escapeAttribute(address)}"`)
}

/** Wraps HTML of the agent for a frame with `sandbox="allow-scripts allow-forms"`. It can load nothing and go nowhere. */
function sealPage(html, colors) {
  const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'"
  const style = `:root{${colors}}*{box-sizing:border-box}body{margin:0;padding:16px;background:var(--bg);color:var(--text);font:14px/1.5 var(--font)}a{color:var(--link)}button,input,select,textarea{color:inherit;font:inherit}`
  const script = () => {
    const send = message => parent.parent.postMessage({ shashaniVisual: message }, '*')
    addEventListener('error', ({ message }) => {
      // Browsers report this when a size changes twice in one frame. Nothing is broken then.
      if (!message.startsWith('ResizeObserver loop')) send({ error: message })
    })
    addEventListener('unhandledrejection', ({ reason }) => send({ error: String(reason) }))
    // A followed link would replace the page with an error.
    addEventListener('click', (event) => {
      const link = event.target.closest?.('a[href]')
      if (!link) return
      event.preventDefault()
      const target = link.getAttribute('href')
      if (target.startsWith('#')) document.getElementById(target.slice(1))?.scrollIntoView({ block: 'nearest' })
    })
    addEventListener('submit', event => event.preventDefault())
    addEventListener('load', () => {
      const { documentElement: root, body } = document
      const measure = () => send({ height: Math.ceil(root.scrollHeight > innerHeight ? root.scrollHeight : root.getBoundingClientRect().height) })
      new ResizeObserver(measure).observe(body)
      if (!body.innerText.trim() && !body.querySelector('svg,canvas,img,input,button')) send({ error: 'The page is empty.' })
    })
  }
  const page = `<!doctype html><meta charset="utf-8"><style>${style}</style><script>(${script})()</script>${html}`
  return framePage(policy, `sandbox="allow-scripts allow-forms" srcdoc="${escapeAttribute(page)}"`)
}

/** Shows `visual` and `prototype` blocks as pages, in the reply and in a tab of the right sidebar. src/visual.ts serves the style. */
function addVisuals(ctx, require, { path: checkPath }) {
  const { createElement: h, Fragment, useEffect, useId, useMemo, useRef, useState } = require('react')
  const ui = require('@deepseek-ai/dsh-client-ui-primitives/client')
  const TAB = 'shashani-factory-visual'
  const HEIGHT = { min: 80, start: 320, max: 600 }
  const MAX_FILE_BYTES = 2_000_000
  const KINDS = { visual: visualDesigns, prototype: prototypeDesigns }
  /** The colors a page can use, and the tokens of dsh they come from. */
  const COLORS = {
    bg: 'bg-base', surface: 'card-fill-hover', text: 'label-primary', muted: 'label-tertiary', line: 'border-l2', link: 'link', accent: 'button-info-fill', 'on-accent': 'label-on-color',
    green: 'state-success-primary', red: 'state-error-primary', amber: 'state-warn-primary',
  }
  const box = addMessageBox(ctx)

  let openTab
  ctx.inject(['sidebarRight', 'sidebarRightTabs'], (scope) => {
    scope.effect(() => scope.sidebarRightTabs.register({ id: TAB, kind: TAB, title: () => 'Visual' }))
    scope.effect(() => {
      openTab = params => scope.sidebarRight.openTab(TAB, { params })
      return () => { openTab = undefined }
    })
  })

  let readFile
  ctx.inject(['remote', 'remote.workspaceFiles'], scope => scope.effect(() => {
    readFile = async (sessionId, path, signal) => {
      const answer = await scope.remote.workspaceFiles.readBytes(sessionId, path, {}, signal)
      if (!answer.ok || answer.value.data.length > MAX_FILE_BYTES) throw new Error('unreadable')
      return new TextDecoder().decode(answer.value.data)
    }
    return () => { readFile = undefined }
  }))

  /** The colors of the chat, read again when the theme changes. */
  function useColors(useTheme) {
    const scheme = useTheme(({ active }) => active.colorScheme)
    const [colors, setColors] = useState()
    useEffect(() => {
      // One frame later the new theme is on the page.
      const frame = requestAnimationFrame(() => {
        const style = getComputedStyle(document.body)
        setColors([`color-scheme:${scheme}`, `--font:${style.fontFamily}`, ...Object.entries(COLORS).map(([name, token]) => `--${name}:${style.getPropertyValue(`--dsw-alias-${token}`)}`)].join(';'))
      })
      return () => cancelAnimationFrame(frame)
    }, [scheme])
    return colors
  }

  const Note = ({ text, children }) => h('div', { className: 'shashani-visual-note', role: 'status', lang: 'en' }, h('span', null, text), children)
  const Page = ({ height, isFilling, children }) => h('div', { className: 'shashani-visual-page', style: isFilling ? undefined : { height } }, children)

  function SealedPage({ html, title, isFilling, useTheme, onError }) {
    const colors = useColors(useTheme)
    const frame = useRef(null)
    const [height, setHeight] = useState(HEIGHT.start)
    const page = useMemo(() => colors && sealPage(html, colors), [html, colors])
    useEffect(() => {
      const listen = ({ data, source }) => {
        // The page inside the frame. Its messages are only a number and a text to show.
        if (!frame.current || source !== frame.current.contentWindow?.[0]) return
        const { height, error } = data?.shashaniVisual ?? {}
        if (Number.isFinite(height)) setHeight(Math.min(Math.max(height, HEIGHT.min), HEIGHT.max))
        if (typeof error === 'string') onError(error.slice(0, 200).replace(/^Uncaught /, '').replace(/\.*$/, '.'))
      }
      addEventListener('message', listen)
      return () => removeEventListener('message', listen)
    }, [onError])
    return h(Page, { height, isFilling }, page && h('iframe', { key: page, ref: frame, title, sandbox: 'allow-scripts allow-forms', srcDoc: page }))
  }

  function FilePage({ file, sessionId, ...page }) {
    const [html, setHtml] = useState()
    useEffect(() => {
      const request = new AbortController()
      Promise.resolve().then(() => readFile(sessionId, file, request.signal)).catch(() => null)
        .then((text) => { if (!request.signal.aborted) setHtml(text) })
      return () => request.abort()
    }, [sessionId, file])
    if (html === undefined) return h('div', { className: 'shashani-visual-wait' })
    return html === null ? h(Note, { text: `The file ${file} could not be read.` }) : h(SealedPage, { ...page, html })
  }

  const APP_NOTES = {
    stopped: 'This app does not answer. Start it, or ask for it to be started, then try again.',
    refused: 'This app cannot be shown inside another page. Open it in the browser instead.',
    elsewhere: 'Only an app on the computer that runs dsh can be shown here.',
  }

  function AppPage({ app, title, isFilling }) {
    const address = checkPath && appAddress(app, location)
    const [tries, setTries] = useState(0)
    const [state, setState] = useState()
    useEffect(() => {
      if (!address) return setState('elsewhere')
      const request = new AbortController()
      setState(undefined)
      fetch(`${checkPath}?${new URLSearchParams({ app: address })}`, { signal: request.signal })
        .then(async response => response.ok ? (await response.json()).state : 'elsewhere')
        .catch(() => 'stopped')
        .then((next) => { if (!request.signal.aborted) setState(next) })
      return () => request.abort()
    }, [address, tries])
    if (state === undefined) return h('div', { className: 'shashani-visual-wait' })
    if (state !== 'ready') {
      return h(Note, { text: APP_NOTES[state] }, state === 'stopped' && h(ui.Button, { variant: 'outline', size: 'sm', onClick: () => setTries(tries + 1) }, 'Try again'))
    }
    return h(Page, { height: HEIGHT.max, isFilling }, h('iframe', { title, srcDoc: appPage(address), 'data-app': '' }))
  }

  const IconButton = ({ label, icon, onClick }) => h(ui.Tooltip, { label, side: 'top' },
    h('button', { type: 'button', className: 'shashani-visual-icon', lang: 'en', 'aria-label': label, onClick }, h(icon, { size: 16 })))

  function Visual({ kind, code, title = 'Visual', at = 0, isFilling = false, sessionId, useTheme }) {
    const id = `shashani-visual-${useId().replace(/\W/g, '')}`
    const designs = useMemo(() => KINDS[kind](code), [kind, code])
    const [picked, setPicked] = useState(at)
    const [error, setError] = useState()
    const index = designs[picked] ? picked : 0
    const design = designs[index]
    useEffect(() => setError(undefined), [design])
    if (!design) return h('section', { className: 'shashani-visual' }, h(Note, { text: 'This prototype names no page.' }))
    const isChoice = designs.length > 1
    const message = box.current
    const label = design.name ? `${title}: ${design.name}` : title
    const page = { key: index, title: label, sessionId, isFilling, useTheme, onError: setError }
    const letter = at => String.fromCharCode(65 + at)
    const choices = designs.map(({ name }, at) => `Go with ${letter(at)}${name ? ` (${name})` : ''} for “${title}”.`)
    return h('section', { className: 'shashani-visual', 'aria-label': title, 'data-fill': isFilling ? '' : undefined },
      h('header', null,
        h('span', { className: 'shashani-visual-title', title: label }, isChoice ? title : label),
        design.app && isLocalApp(design.app) && h(IconButton, { label: 'Open in the browser', icon: ui.IconLinkOutlineRegular, onClick: () => window.open(design.app, '_blank', 'noopener,noreferrer') }),
        !isFilling && openTab && h(IconButton, { label: 'Open in the sidebar', icon: ui.IconFullscreenOutlineRegular, onClick: () => openTab({ kind, code, title, at: index }) })),
      isChoice && h('div', { className: 'shashani-visual-designs' }, h(ui.SegmentedControl, {
        id, value: String(index), label: 'Designs', onChange: value => setPicked(Number(value)),
        options: designs.map(({ name }, at) => ({ value: String(at), label: name || `Design ${letter(at)}` })),
      })),
      h('div', { style: { display: 'contents' }, ...isChoice && { id: `${id}-${index}-panel`, role: 'tabpanel', 'aria-labelledby': `${id}-${index}` } },
        design.app ? h(AppPage, { ...page, app: design.app }) : design.file ? h(FilePage, { ...page, file: design.file }) : h(SealedPage, { ...page, html: design.html })),
      error && h(Note, { text: `Something in this page does not work: ${error}` }, message && h(ui.Button, {
        variant: 'outline', size: 'sm', onClick: () => message.write(sessionId, `“${label}” does not work: ${error} Fix it and show it again.`),
      }, `Ask ${message.agentName(sessionId)} to fix`)),
      isChoice && message && h('footer', { lang: 'en' }, h(ui.Button, {
        variant: 'primary', size: 'sm', onClick: () => message.write(sessionId, choices[index], choices),
      }, 'Choose this design')))
  }

  function Block({ lang, code, meta, streaming, sessionId, useTheme }) {
    const title = meta?.trim() || undefined
    if (!streaming) return h(Visual, { kind: lang, code, title, sessionId, useTheme })
    return h('section', { className: 'shashani-visual', 'aria-busy': true },
      h('header', null, h('span', { className: 'shashani-visual-title' }, `Drawing ${title ?? 'a visual'}…`)), h('div', { className: 'shashani-visual-wait' }))
  }

  function Tab({ sessionId, useTabInfo, useTheme }) {
    const { params, revision } = useTabInfo().tab.navigation
    // dsh does not keep the page of a tab when the browser reloads.
    if (!params?.code) return h('div', { className: 'shashani-visual', 'data-fill': '' }, h(Note, { text: 'Open the visual again from the chat.' }))
    return h(Visual, { ...params, key: revision, isFilling: true, sessionId, useTheme })
  }

  for (const kind of Object.keys(KINDS)) {
    ctx.slots.inject('conversation.chat.markdown.fence', () => ctx.slots.register({ name: 'conversation.chat.markdown.fence', key: kind, id: `shashani-factory.${kind}` }, Block))
  }
  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({ name: 'sidebar.right.pane.tab', key: TAB }, Tab))
  ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({ name: 'sidebar.right.pane.tab.title', key: TAB }, () => h(Fragment, null,
    h('svg', { width: 16, height: 16, viewBox: '6 6 24 24', fill: 'none', stroke: 'var(--dsw-alias-button-info-fill)', strokeWidth: 2.5, 'aria-hidden': true },
      h('rect', { x: 8, y: 9, width: 20, height: 18, rx: 3 }), h('path', { d: 'M8 15H28M15.5 15V27' })), 'Visual')))
}

/** What a delete takes away, such as "4 sessions and 52 subagent sessions". */
function deletionCounts({ sessions, subagents, sideChats }) {
  const parts = [[sessions, 'session'], [subagents, 'subagent session'], [sideChats, 'side chat']]
    .filter(([number]) => number > 0).map(([number, word]) => `${number.toLocaleString('en')} ${word}${number === 1 ? '' : 's'}`)
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
}

/** The work that a delete stops, by the kind that dsh reports. */
function deletionWork(working) {
  const words = { turn: ['reply in progress', 'replies in progress'], subagent: ['running subagent', 'running subagents'], job: ['background job', 'background jobs'], schedule: ['scheduled reminder', 'scheduled reminders'] }
  return Object.entries(working).map(([kind, number]) => `${number.toLocaleString('en')} ${(words[kind] ?? ['other task', 'other tasks'])[number === 1 ? 0 : 1]}`).join(', ')
}

/**
 * Remembers whether a session that is about to be deleted is on the page, and its workspace. The returned function
 * opens a new chat there, because dsh closes the page and then shows a chat without a workspace.
 */
function keepWorkspace({ sessions, workspaces, uiWorkspace }, sessionId) {
  const openPage = () => Object.values(sessions.list.getSnapshot().byId).find(({ retainedBy }) => retainedBy.mainView > 0)
  const before = openPage()
  const { byId } = sessions.list.getSnapshot()
  // The page can also show one of its subagents or side chats, at any depth. A fork stays.
  const seen = new Set()
  let page = before
  while (page && page.id !== sessionId && !seen.has(page.id)) {
    seen.add(page.id)
    page = page.origin === 'subagent' || page.origin === 'side' ? byId[page.parentId] : undefined
  }
  const workspace = page?.id === sessionId && workspaces.list.getSnapshot().items.find(({ sessionIds }) => sessionIds.includes(sessionId))
  return (isDeleted) => {
    const now = openPage()
    // The news that the page is closed can come after the answer to the delete.
    if (workspace && (!now || (isDeleted && now.id === before.id))) uiWorkspace.startSession(workspace.workspaceId)
  }
}

/** "Delete session" and "Delete workspace and sessions" in the menus of the sidebar. src/session-deletion.ts counts and deletes. */
function addSessionDeletion(ctx, require, { path, header }) {
  const { createElement: h, useEffect, useState, useSyncExternalStore } = require('react')
  const ui = require('@deepseek-ai/dsh-client-ui-primitives/client')
  const REASONS = {
    'in-use': 'A session did not stop in time, or another dsh is using it. Try again in a moment.',
    unsupported: 'This version of dsh does not let the plugin close a session safely. Update Software Factory.',
    error: 'The log of dsh says why.',
  }

  let target
  const listeners = new Set()
  const show = (next) => {
    target = next
    for (const listener of listeners) listener()
  }
  const subscribe = (listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  let navigation
  ctx.inject(['sessions', 'workspaces', 'uiWorkspace'], scope => scope.effect(() => {
    navigation = scope
    return () => { navigation = undefined }
  }))

  async function send(query, options) {
    const response = await fetch(`${path}?${new URLSearchParams(query)}`, options)
    if (!response.ok) throw new Error(`dsh answered ${response.status}`)
    return response.json()
  }

  function DeleteDialog({ query, title, notify }) {
    const isWorkspace = 'workspace' in query
    const [plan, setPlan] = useState()
    const [isDeleting, setDeleting] = useState(false)
    const [error, setError] = useState()
    const [tries, setTries] = useState(0)
    useEffect(() => {
      const request = new AbortController()
      setPlan(undefined)
      send(query, { signal: request.signal }).then(setPlan, () => {
        if (!request.signal.aborted) setError(isWorkspace ? 'This workspace could not be read.' : 'This session could not be read. It may be deleted already.')
      })
      return () => request.abort()
    }, [tries])

    const close = () => { if (!isDeleting) show(undefined) }
    const remove = async () => {
      setDeleting(true)
      setError(undefined)
      const returnToWorkspace = !isWorkspace && navigation && keepWorkspace(navigation, query.session)
      try {
        const { deleted, failed, reason } = await send(query, { method: 'POST', headers: { [header]: '1' } })
        if (returnToWorkspace) returnToWorkspace(failed === 0)
        if (failed === 0) {
          show(undefined)
          return notify(isWorkspace ? 'Workspace and sessions deleted' : 'Session deleted', true)
        }
        setError(`${isWorkspace ? `${deleted} deleted, ${failed} not deleted. The workspace stays.` : 'The session was not deleted.'} ${REASONS[reason]}`)
      } catch {
        setError('dsh did not answer, so it is not known what was deleted.')
      }
      setDeleting(false)
      setTries(tries + 1)
    }

    const work = plan && deletionWork(plan.working)
    return h(ui.Modal, {
      open: true, onClose: close, closeLabel: 'Close', title: isWorkspace ? 'Delete workspace and sessions?' : 'Delete session?',
      footer: [
        h(ui.Button, { key: 'cancel', lang: 'en', variant: 'outline', disabled: isDeleting, onClick: close, 'data-modal-autofocus': '' }, 'Cancel'),
        h(ui.Button, { key: 'delete', lang: 'en', variant: 'outline', className: 'shashani-delete-action', disabled: isDeleting || !plan, onClick: remove }, isWorkspace ? 'Delete all' : 'Delete session'),
      ],
    }, h('div', { className: 'shashani-delete', lang: 'en' },
      h('p', null, h('strong', null, title), plan ? `: ${deletionCounts(plan) || 'no sessions'}, deleted for good. This can’t be undone.` : null),
      work && h('p', null, `Still active, and stopped first: ${work}.`),
      h('p', null, isWorkspace ? 'Archived sessions are deleted too. Your project folder and attached files stay.' : 'Your project folder, forks and attached files stay.'),
      isDeleting ? h('p', { role: 'status' }, 'Deleting…') : !plan && !error && h('p', { role: 'status' }, 'Counting…'),
      error && h('p', { role: 'alert' }, error)))
  }

  ctx.inject(['contextMenus'], (scope) => {
    const add = (kind, action) => scope.effect(() => scope.contextMenus.register({
      id: `shashani-factory.delete-${kind}`, target: kind, ...action,
    }))
    const item = (label, query, title) => ({ id: 'delete', label, icon: { key: 'workspace.delete' }, danger: true, run: () => show({ query, title }) })
    // After "Archive session" (600) and "Delete workspace" (300) of dsh. Only what is marked `afterContent` comes after the first one.
    add('session', { order: 700, resolve: ({ sessionId, displayTitle }) => [{ ...item('Delete session', { session: sessionId }, displayTitle), afterContent: true }] })
    add('workspace', { order: 400, resolve: ({ workspaceId, displayTitle }) => [item('Delete workspace and sessions', { workspace: workspaceId }, displayTitle)] })
    scope.slots.inject('shell.overlay', () => scope.slots.register({ name: 'shell.overlay', id: 'shashani-factory.delete' }, () => {
      const current = useSyncExternalStore(subscribe, () => target)
      return current ? h(DeleteDialog, { key: JSON.stringify(current.query), ...current, notify: scope.contextMenus.notify }) : null
    }))
  })
}
