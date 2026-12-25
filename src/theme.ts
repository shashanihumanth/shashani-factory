/** Recolors dsh's Light and Dark, restyles its message buttons and session dots, puts our logo and name on it, and greets the user. DESIGN.md explains every color; the tests keep the two equal. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { brand, BRAND_STYLE, TAB_SCRIPT } from './brand.ts'
import { GREETING_STYLE, userName, userNameStyle } from './greeting.ts'
import { MARKDOWN_STYLE } from './markdown.ts'
import { WORKING_PHRASES, workingLineStyle } from './working-line.ts'

export const name = 'shashani-factory-theme'

interface Color {
  light: string
  dark: string
  /** dsh tokens that take this color, without the `--` prefix. */
  tokens: string[]
}

export const palette: Record<string, Color> = {
  // Surfaces
  canvas: { light: '#ffffff', dark: '#1f1f1f', tokens: ['dsw-alias-bg-base', 'dsw-alias-bg-layer-1', 'dsw-alias-bg-document-preview'] },
  sidebar: { light: '#fafafa', dark: '#242424', tokens: ['dsw-specific-sidebar-fill', 'dsw-specific-login-input', 'dsw-alias-bg-multi-select', 'dsw-alias-card-fill', 'dsw-alias-illustration-background'] },
  card: { light: '#f3f3f3', dark: '#2a2a2a', tokens: ['dsw-specific-bubble', 'dsw-alias-card-fill-hover', 'dsw-alias-markdown-code-block', 'dsw-alias-markdown-code-block-banner', 'dsw-alias-markdown-code-segment-unselected', 'dsw-alias-markdown-placeholder'] },
  'inline-code': { light: '#f2f2f2', dark: '#303030', tokens: ['dsw-alias-markdown-inline-code', 'dsw-alias-markdown-tag'] },
  raised: { light: '#ffffff', dark: '#242424', tokens: ['dsw-alias-bg-layer-2', 'dsw-alias-button-floating-fill'] },
  composer: { light: '#ffffff', dark: '#333333', tokens: ['dsw-specific-input-major', 'dsw-alias-bg-layer-3', 'dsw-alias-button-elevated-fill', 'dsw-alias-markdown-code-segment-selected'] },
  control: { light: '#f3f3f3', dark: '#2f2f2f', tokens: ['dsw-alias-bg-module-platform', 'dsw-specific-selector', 'dsw-specific-tip'] },
  'control-hover': { light: '#ebebeb', dark: '#404040', tokens: ['dsw-alias-button-floating-hover', 'dsw-alias-interactive-bg-hover-solid'] },
  selected: { light: '#e1e1e1', dark: '#454545', tokens: ['dsw-specific-sidebar-nav-item-active', 'dsw-specific-bubble-highlight', 'dsw-alias-button-ghost-active-fill', 'dsw-alias-button-primary-dimmed', 'dsw-alias-markdown-citation', 'dsw-alias-illustration-inset', 'dsw-alias-illustration-shadow', 'dsw-alias-illustration-surface'] },
  'selected-strong': { light: '#cccccc', dark: '#585858', tokens: ['dsw-alias-bg-overlay', 'dsw-alias-button-ghost-active-hover', 'dsw-alias-illustration-backing', 'dsw-alias-illustration-detail', 'dsw-alias-label-dimmed', 'dsw-alias-state-idle-primary', 'dsw-specific-guide-hero'] },
  scrollbar: { light: '#adadad', dark: '#6d6d6d', tokens: ['dsw-alias-scrollbar-bg-l1', 'dsw-alias-scrollbar-bg-l2'] },
  'scrollbar-hover': { light: '#8f8f8f', dark: '#8a8a8a', tokens: ['dsw-alias-scrollbar-hover-l1', 'dsw-alias-scrollbar-hover-l2'] },
  menu: { light: 'rgb(255 255 255 / 92%)', dark: 'rgb(51 51 51 / 92%)', tokens: ['dsw-menu-surface-fill'] },
  'menu-header': { light: 'rgb(255 255 255 / 94%)', dark: 'rgb(51 51 51 / 94%)', tokens: ['dsw-alias-menu-group-header-fill'] },
  'drop-mask': { light: 'rgb(255 255 255 / 70%)', dark: 'rgb(31 31 31 / 70%)', tokens: ['dsw-alias-bg-mask-drop'] },
  // Always dark
  tooltip: { light: '#2a2a2a', dark: '#383838', tokens: ['dsw-alias-tooltip-bg', 'dsw-alias-toast-bg'] },
  hovercard: { light: '#2a2a2a', dark: '#2a2a2a', tokens: ['dsw-alias-hovercard-bg'] },
  'on-dark': { light: '#f0f0f0', dark: '#f0f0f0', tokens: ['dsw-alias-hovercard-label-primary', 'dsw-alias-toast-label', 'dsw-alias-tooltip-label'] },
  'on-dark-secondary': { light: '#c4c4c4', dark: '#c4c4c4', tokens: ['dsw-alias-hovercard-label-secondary'] },
  'on-dark-muted': { light: '#a1a1a1', dark: '#a1a1a1', tokens: ['dsw-alias-hovercard-label-tertiary'] },
  'on-dark-link': { light: '#6aaaf1', dark: '#6aaaf1', tokens: ['dsw-alias-toast-action'] },
  'on-dark-error': { light: '#f48f8f', dark: '#f48f8f', tokens: ['dsw-alias-hovercard-state-error'] },
  'on-dark-done': { light: '#a78bfa', dark: '#a78bfa', tokens: ['dsw-alias-hovercard-state-done'] },
  // Lines and overlays
  'line-faint': { light: 'rgb(0 0 0 / 8%)', dark: 'rgb(255 255 255 / 4%)', tokens: ['dsw-alias-border-l1'] },
  line: { light: 'rgb(0 0 0 / 12%)', dark: 'rgb(255 255 255 / 12%)', tokens: ['dsw-alias-border-l2'] },
  'line-thin': { light: 'rgb(0 0 0 / 12%)', dark: 'rgb(255 255 255 / 6%)', tokens: ['dsw-alias-border-l2-darkmode-thin'] },
  'line-strong': { light: 'rgb(0 0 0 / 13%)', dark: 'rgb(255 255 255 / 16%)', tokens: ['dsw-alias-border-l3', 'dsw-alias-border-l4'] },
  skeleton: { light: 'rgb(0 0 0 / 5%)', dark: 'rgb(255 255 255 / 8%)', tokens: ['dsw-alias-bg-skeleton'] },
  hover: { light: 'rgb(0 0 0 / 5%)', dark: 'rgb(255 255 255 / 8%)', tokens: ['dsw-alias-interactive-bg-hover'] },
  active: { light: 'rgb(0 0 0 / 10%)', dark: 'rgb(255 255 255 / 14%)', tokens: ['dsw-alias-interactive-bg-active'] },
  'hover-strong': { light: 'rgb(0 0 0 / 14%)', dark: 'rgb(255 255 255 / 24%)', tokens: ['dsw-alias-interactive-bg-hover-accent'] },
  // Text and main buttons
  ink: { light: '#181818', dark: '#f0f0f0', tokens: ['dsw-alias-label-primary', 'dsw-alias-label-primary-dimmed', 'dsw-alias-label-primary-bluish', 'dsw-alias-brand-text', 'dsw-alias-menu-icon', 'dsw-alias-json-tree-punctuation', 'dsw-alias-state-business-primary', 'dsw-alias-label-deep-diving-shimmer'] },
  solid: { light: '#1f1f1f', dark: '#eeeeee', tokens: ['dsw-alias-brand-primary', 'dsw-alias-brand-primary-invert'] },
  'on-solid': { light: '#ffffff', dark: '#1f1f1f', tokens: ['dsw-alias-label-primary-foreground', 'dsw-alias-label-primary-inverted'] },
  'solid-hover': { light: '#404040', dark: '#d4d4d4', tokens: ['dsw-alias-button-primary-hover'] },
  contrast: { light: '#545454', dark: '#eeeeee', tokens: ['dsw-alias-button-contrast-fill'] },
  secondary: { light: '#545454', dark: '#c4c4c4', tokens: ['dsw-alias-label-secondary', 'dsw-alias-label-document-preview', 'shiki-token-parameter', 'shiki-token-punctuation'] },
  muted: { light: '#646464', dark: '#a1a1a1', tokens: ['dsw-alias-label-tertiary', 'dsw-alias-label-caption', 'dsw-alias-appearance-selected-border', 'dsw-alias-border-selected', 'dsw-alias-button-ghost-active-border', 'dsw-alias-chart-system', 'dsw-alias-json-tree-icon', 'shiki-token-comment', 'dsw-alias-label-deep-diving'] },
  thumb: { light: '#ffffff', dark: '#ffffff', tokens: ['dsw-alias-switch-thumb'] },
  // dsh has no tokens for these. SCOPED_STYLE applies them.
  'switch-on': { light: '#2a7cdf', dark: '#2a7cdf', tokens: [] },
  'switch-off': { light: '#d0d0d0', dark: '#505050', tokens: [] },
  // The lines of the commit graph. src/git-panel.ts applies them, because every other color of dsh stands for a state.
  'graph-teal': { light: '#0b7480', dark: '#4cc3cf', tokens: [] },
  'graph-pink': { light: '#b03a8c', dark: '#ee88cd', tokens: [] },
  // Accent and links
  coral: { light: '#d87658', dark: '#d87658', tokens: ['dsw-alias-button-info-fill', 'dsw-alias-chart-messages'] },
  'coral-hover': { light: '#c4613f', dark: '#c4613f', tokens: ['dsw-alias-button-info-hover'] },
  'coral-text': { light: '#96492f', dark: '#de917a', tokens: ['dsw-alias-brand-primary-new-colorprimary-new-color', 'dsw-alias-trajectory-accent', 'dsw-alias-json-tree-property', 'dsw-specific-sidebar-right-flash', 'shiki-token-keyword'] },
  'coral-shimmer': { light: '#d87658', dark: '#f3cabd', tokens: [] },
  tag: { light: '#eeeeee', dark: '#2f2f2f', tokens: ['dsw-alias-state-business-tertiary'] },
  badge: { light: '#e4eefa', dark: '#223650', tokens: ['dsw-specific-sidebar-nav-item-active-accent'] },
  'coral-selection': { light: 'rgb(216 118 88 / 35%)', dark: 'rgb(216 118 88 / 40%)', tokens: ['dsw-alias-bg-document-selection'] },
  link: { light: '#1d5fa8', dark: '#6aaaf1', tokens: ['dsw-alias-link', 'shiki-token-link'] },
  // States
  green: { light: '#006c17', dark: '#35d64c', tokens: ['dsw-alias-state-success-primary', 'dsw-alias-state-success-secondary', 'dsw-alias-file-diff-added-marker', 'dsw-alias-json-tree-string', 'shiki-token-string', 'shiki-token-string-expression'] },
  'green-tint': { light: '#e2f1e4', dark: '#20351f', tokens: ['dsw-alias-state-success-tertiary', 'dsw-alias-file-diff-added-bg'] },
  'green-gutter': { light: '#edf7ee', dark: '#1f2b1f', tokens: ['dsw-alias-file-diff-added-gutter'] },
  'green-wash': { light: 'rgb(0 108 23 / 9%)', dark: 'rgb(53 214 76 / 12%)', tokens: ['dsw-alias-code-diff-added'] },
  red: { light: '#a32a2c', dark: '#f48f8f', tokens: ['dsw-alias-state-error-primary', 'dsw-alias-state-error-secondary', 'dsw-alias-file-diff-deleted-marker'] },
  'red-tint': { light: '#fae1e1', dark: '#412626', tokens: ['dsw-alias-file-diff-deleted-bg'] },
  'red-gutter': { light: '#fceeee', dark: '#322222', tokens: ['dsw-alias-file-diff-deleted-gutter'] },
  'red-wash': { light: 'rgb(163 42 44 / 8%)', dark: 'rgb(244 143 143 / 12%)', tokens: ['dsw-alias-code-diff-deleted', 'dsw-alias-interactive-bg-hover-danger'] },
  warning: { light: '#7b5c0d', dark: '#fbb21c', tokens: ['dsw-alias-state-warn-primary', 'dsw-alias-state-warn-secondary', 'dsw-alias-state-warn-label'] },
  'warning-tint': { light: '#fbf0d6', dark: '#362c18', tokens: ['dsw-alias-state-warn-tertiary'] },
  purple: { light: '#6d3fd1', dark: '#b49cfb', tokens: ['dsw-alias-state-done-primary', 'shiki-token-function'] },
  'purple-chart': { light: '#a78bfa', dark: '#a78bfa', tokens: ['dsw-alias-chart-tools'] },
  amber: { light: '#875510', dark: '#e8a55a', tokens: ['dsw-alias-json-tree-keyword', 'dsw-alias-json-tree-number', 'shiki-token-constant'] },
}

/** Token overrides in the form dsh's theme service takes. */
export const tokens: Record<string, { light: string, dark: string }> = Object.fromEntries(
  Object.values(palette).flatMap(({ light, dark, tokens }) => tokens.map(token => [`--${token}`, { light, dark }])),
)

export const pair = (name: string): string => `light-dark(${palette[name]!.light},${palette[name]!.dark})`

/**
 * dsh paints some things with a token that has another job elsewhere: switches with main buttons and borders, the
 * selected sidebar row with hover, the Recommended badge with the send button. These rules change the token inside
 * that element only. They select attributes, which are steadier across dsh updates than its generated class names.
 */
const SCOPED_STYLE = [
  `[role=switch]{--dsw-alias-border-l3:${pair('switch-off')}}`,
  `[role=switch][aria-checked=true]{--dsw-alias-brand-primary:${pair('switch-on')};--dsw-alias-label-primary-foreground:${pair('thumb')}}`,
  `[data-option-line]{--dsw-alias-button-info-fill:${pair('link')}}`,
  `[role=treeitem][aria-selected=true],:has(>button[aria-current=page]){--dsw-alias-interactive-bg-hover:${pair('selected')}}`,
  // The time in that row.
  `[role=treeitem][aria-selected=true]{--dsw-alias-label-tertiary:${pair('secondary')}}`,
].join('')

/** The row below a message. The doubled attribute outranks dsh's own rules, which load later. */
const MESSAGE_ROW = 'div[data-clock][data-clock]'
/** Copy, like, read aloud and branch in it, but not the usage button, which has a text label. */
const ACTION = `${MESSAGE_ROW} button:not([aria-expanded])`
const USAGE = `${MESSAGE_ROW} button[aria-expanded]`
const scaled = (px: number): string => `calc(${px}px + var(--dsh-content-font-delta,0px))`

/**
 * The buttons below a message, as close together and with lines as thick as in the Claude app. The margins keep the
 * first icon in line with the text above it, and the last one with the edge of your message. dsh draws icons from
 * shared symbols that only an inherited variable can reach; other icons keep its 1px. The Workspaces buttons below use
 * the same variable.
 */
const MESSAGE_ACTIONS_STYLE = [
  `${MESSAGE_ROW}{gap:0}`,
  `${ACTION}{width:${scaled(24)};height:${scaled(24)};padding:0}`,
  `${MESSAGE_ROW} button[type] svg{width:${scaled(14)};height:${scaled(14)};--shashani-icon-stroke:1.5;--shashani-icon-outline:.7}`,
  `${USAGE}{height:${scaled(24)};padding:0 6px;gap:6px}`,
  // On a phone dsh hides the label of the usage button.
  `@media (max-width:480px){${USAGE}{width:${scaled(24)};padding:0}}`,
  // The time next to your message looks like the one next to a reply.
  `${MESSAGE_ROW}>span:first-child{padding-right:6px;font-size:calc(var(--dsh-content-font-size-secondary,13px) - 1px)}`,
  `${MESSAGE_ROW} button{transition:background-color .12s,color .12s}`,
  `@media (hover:hover){${MESSAGE_ROW} button:hover:not(:disabled,[aria-disabled=true]){color:var(--dsw-alias-label-primary)}}`,
  `${MESSAGE_ROW} button:active:not(:disabled,[aria-disabled=true]){background:var(--dsw-alias-interactive-bg-active)}`,
  // Your rating and the open usage window stand out from the buttons at rest.
  `${MESSAGE_ROW} :is([aria-pressed=true],[aria-expanded=true]){color:var(--dsw-alias-label-primary)}`,
  'symbol[id^=dsw-icon-][id$=-regular]{stroke-width:var(--shashani-icon-stroke,1)}',
  `[data-turn-tail]>${MESSAGE_ROW}{margin-left:-5px}`,
  'div[data-clock=start]{margin-right:-5px}',
].join('')

/** The open sidebar, whose search field takes no focus until it opens. The narrow sidebar has no field. */
const WORKSPACES = '[data-sidebar-workspace-header]:has(input[tabindex="-1"])'

/** Search, view options and add, next to "Workspaces" in the sidebar: the same buttons as below a message. */
const WORKSPACE_ACTIONS_STYLE = [
  `${WORKSPACES},${WORKSPACES} div{gap:0}`,
  `${WORKSPACES} button{width:24px;height:24px;color:${pair('muted')}}`,
  `${WORKSPACES}>div:has(input){max-width:24px}`,
  `${WORKSPACES} button svg{width:14px;height:14px;--shashani-icon-stroke:1.5;--shashani-icon-outline:.7}`,
  // The magnifier fills its box, while the other icons leave a border of 1px.
  `${WORKSPACES} button[aria-expanded] svg{width:12px;height:12px}`,
  // The folder is a filled outline, 1 of 16 units thick, so a line around it brings it to 1.5px. Elsewhere it gets none.
  '#dsw-icon-project-add-outline-regular>[fill=currentColor]{stroke:currentColor;stroke-width:var(--shashani-icon-outline,0)}',
].join('')

/** Only the open sidebar uses the medium icon, so the collapsed one keeps its own button. */
const NEW_SESSION = '[data-slot="sidebar.session.action"] button:has([data-icon=dsw-icon-new-chat-outline-medium])'
/** The box around it. A viewer who may not start sessions has none. */
const NEW_SESSION_ROW = 'div:has(>[data-slot="sidebar.session.action"] [data-icon=dsw-icon-new-chat-outline-medium])'

/** "New Session" as a plain row like "Plugins" below it. The tokens also cover hover and the glass of the macOS app. */
const NEW_SESSION_STYLE = [
  `${NEW_SESSION_ROW}{margin:0 0 2px}`,
  // dsh leaves 12px above "Plugins" for its button. Without them the rows are 2px apart, like the others.
  `${NEW_SESSION_ROW}+div{margin-top:0}`,
  `${NEW_SESSION_ROW}+div>[data-sidebar-scrollport]{grid-template-rows:0 max-content 2px max-content}`,
  `${NEW_SESSION}{height:32px;padding:5px calc(var(--dsh-sidebar-row-padding) - var(--dsh-sidebar-paint-inset));border:0 solid transparent;border-inline-width:var(--dsh-sidebar-paint-inset);background-clip:padding-box;font-weight:inherit;`
  + '--dsw-alias-button-elevated-fill:transparent;--dsw-specific-sidebar-glass-fill:transparent;--dsw-alias-button-floating-hover:var(--dsw-alias-interactive-bg-hover);--dsw-specific-sidebar-glass-hover:var(--dsw-alias-interactive-bg-hover)}',
  `${NEW_SESSION}:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}`,
  `${NEW_SESSION} span:has(>svg){justify-content:flex-start;gap:var(--dsh-sidebar-label-gap)}`,
  `${NEW_SESSION} svg{width:16px;height:16px}`,
].join('')

/** The left sidebar, open or collapsed. */
const SIDEBAR = 'div:has(>div>[data-sidebar-toggle])'
/** What fills a whole line in it. A panel such as "Plugins" paints its fill on the box around its button. */
const ROW = ':is([role=treeitem],nav>div,button)'
/** Pin on a panel's row, and the buttons on workspace and session rows. */
const ROW_BUTTON = `${SIDEBAR} :is([role=treeitem] button,nav button+button)`

/**
 * One grid for the whole sidebar: icons are centered 28px from its left edge, text starts at 44px, and what stands at
 * the end of a line stops 20px from the right edge, as far in as the icons are on the left.
 */
const SIDEBAR_STYLE = [
  // dsh leaves 6px between icon and text. Its icon lines are 1px, but 1.3px in "Code review" and the pull request signs.
  `${SIDEBAR}{--dsh-sidebar-label-gap:8px;--shashani-icon-stroke:1.3;--shashani-icon-outline:.3}`,
  // The open folder, the three dots, the back sheet of the copy icon and the tip of the arrow are filled shapes, like
  // the folder with a plus. The see-through path is a shade.
  ':is(#dsw-icon-folder-open-regular,#dsw-icon-ellipsis-outline-regular,#dsw-icon-copy-outline-regular,#dsw-icon-right-up-outline-regular)>[fill=currentColor]:not([opacity]){stroke:currentColor;stroke-width:var(--shashani-icon-outline,0)}',
  // Only the web version has the logo as a button in front of the toggle. The desktop apps place the toggle themselves.
  `${SIDEBAR} button+[data-sidebar-toggle]{margin-right:6px}`,
  // dsh moves this header 4px out of the column with a rule that outranks any short selector.
  `${WORKSPACES}{margin-right:0!important;padding:0 7px 0 13px!important}`,
  // Workspaces are as far apart as all other rows.
  '[data-sidebar-list-area] [role=tree]>div+div{margin-top:2px}',
  // The buttons on a row, below those of the header.
  `${SIDEBAR} [role=treeitem]>span:has(button){gap:8px}`,
  `${ROW_BUTTON}{width:24px;height:24px;border-radius:var(--dsw-radius-sm);--shashani-icon-stroke:1.5;--shashani-icon-outline:.7}`,
  `${SIDEBAR} nav button+button{top:4px;right:4px}`,
  // A signed-in account has an avatar of 24px, so a smaller gap brings its name to the same line.
  'button[data-signed-out=false]{gap:4px}',
  // The time shares the baseline of the title.
  '[role=treeitem][aria-selected]>span:nth-child(3)>span:first-child{position:relative;top:1px;margin-inline-end:1px;font-size:11px;font-variant-numeric:tabular-nums}',
  // The row below is already filled, so its button takes the stronger shade.
  `@media (hover:hover){${ROW_BUTTON}:hover{background:var(--dsw-alias-interactive-bg-active)}}`,
  `${SIDEBAR} ${ROW}{transition:background-color .12s}`,
  `${SIDEBAR} ${ROW}:active:not([aria-selected=true],:has(>[aria-current=page]),:has(span button:active,button+button:active)){--dsw-alias-interactive-bg-hover:var(--dsw-alias-interactive-bg-active)}`,
  // Menus: the same lines, and the account menu with the rows of all others. Only it has these larger ones.
  '[role=menu]{--shashani-icon-stroke:1.3;--shashani-icon-outline:.3}',
  '[role=menu][role=menu]:has([data-icon=dsw-icon-settings-outline-regular]){min-width:200px}',
  '[role=menu]:has([data-icon=dsw-icon-settings-outline-regular]) [role=menuitem]{min-height:34px;padding:6px 8px;gap:6px;font-size:13px;line-height:20px}',
].join('')

/** Session rows and search results in the sidebar. The rows of subagents, which also show a state, have no `aria-selected`. */
const SESSION = '[role=treeitem][aria-selected]'

/**
 * The status dot of a session. dsh decides the state and when it clears; this replaces its spinner with a dot that
 * fades, drawn in steps because smooth motion costs about twice the CPU, makes "finished" blue and "failed" a cross.
 */
export const SESSION_DOT_STYLE = [
  `${SESSION} [data-state=done]{--dsw-alias-state-success-primary:${pair('link')}}`,
  // Red and blue are equally bright, so the shape tells them apart too.
  `${SESSION} [data-state=error]::after{inset:1px;border-radius:0;clip-path:polygon(20% 0,50% 30%,80% 0,100% 20%,70% 50%,100% 80%,80% 100%,50% 70%,20% 100%,0 80%,30% 50%,0 20%)}`,
  `${SESSION} [data-state=ongoing]>*{display:none}`,
  `${SESSION} [data-state=ongoing]::after{content:"";position:absolute;inset:calc(50% - 3px);border-radius:50%;corner-shape:round;background:currentColor}`,
  // High contrast would paint the dots in the color of the page.
  `${SESSION} [data-state]::after{forced-color-adjust:none}`,
  `@media (prefers-reduced-motion:no-preference){${SESSION} [data-state=ongoing]::after{animation:shashani-session 2s steps(6) infinite}}`,
  '@keyframes shashani-session{0%,100%{opacity:1}50%{opacity:.25}}',
].join('')

export function apply(ctx: Context): void {
  const owner = userName()
  // dsh loads a browser half only for a whole package, so client.js belongs to the bundle and acts on this global.
  ctx.on('webserver/index-inject', (table, peer) => {
    // Someone the owner shares dsh with is not the person this account belongs to.
    const viewer = peer.principal.kind === 'owner' ? owner : undefined
    const canvas = pair('canvas')
    table.push(
      { kind: 'global', name: '__SHASHANI_FACTORY_THEME__', value: { tokens, brand, userName: viewer, workingPhrases: WORKING_PHRASES } },
      // Until its scripts run, dsh paints its own background. `html` outranks the white of its first stylesheet.
      { kind: 'style', text: `html body{background-color:var(--dsw-alias-bg-base,${canvas});--dsh-boot-bg:${canvas}}` },
      { kind: 'style', text: SCOPED_STYLE },
      { kind: 'style', text: MESSAGE_ACTIONS_STYLE },
      { kind: 'style', text: WORKSPACE_ACTIONS_STYLE },
      { kind: 'style', text: NEW_SESSION_STYLE },
      { kind: 'style', text: SIDEBAR_STYLE },
      { kind: 'style', text: SESSION_DOT_STYLE },
      { kind: 'style', text: MARKDOWN_STYLE },
      { kind: 'style', text: BRAND_STYLE },
      { kind: 'style', text: GREETING_STYLE },
      { kind: 'style', text: workingLineStyle(pair('coral-text'), pair('coral-shimmer')) },
      ...viewer === undefined ? [] : [{ kind: 'style' as const, text: userNameStyle(viewer) }],
      { kind: 'script', placement: 'body', text: TAB_SCRIPT },
    )
  })
}
