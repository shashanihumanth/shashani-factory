/** Recolors dsh's Light and Dark. DESIGN.md explains every color; the tests keep the two equal. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'

export const name = 'shashani-factory-theme'

interface Color {
  light: string
  dark: string
  /** dsh tokens that take this color, without the `--` prefix. */
  tokens: string[]
}

export const palette: Record<string, Color> = {
  // Surfaces
  canvas: { light: '#faf9f5', dark: '#181715', tokens: ['dsw-alias-bg-base'] },
  panel: { light: '#faf9f5', dark: '#1f1e1b', tokens: ['dsw-alias-bg-layer-1'] },
  soft: { light: '#f5f0e8', dark: '#1f1e1b', tokens: ['dsw-specific-sidebar-fill', 'dsw-specific-login-input', 'dsw-alias-bg-multi-select', 'dsw-alias-card-fill', 'dsw-alias-illustration-background', 'dsw-alias-markdown-code-block', 'dsw-alias-markdown-code-block-banner', 'dsw-alias-markdown-code-segment-unselected'] },
  well: { light: '#efe9de', dark: '#181715', tokens: ['dsw-alias-bg-document-preview'] },
  card: { light: '#efe9de', dark: '#252320', tokens: ['dsw-specific-bubble', 'dsw-alias-card-fill-hover', 'dsw-alias-markdown-inline-code', 'dsw-alias-markdown-placeholder', 'dsw-alias-markdown-tag'] },
  raised: { light: '#ffffff', dark: '#252320', tokens: ['dsw-alias-bg-layer-2', 'dsw-alias-button-floating-fill', 'dsw-specific-input-major'] },
  'raised-high': { light: '#ffffff', dark: '#302d29', tokens: ['dsw-alias-bg-layer-3', 'dsw-alias-button-elevated-fill', 'dsw-alias-markdown-code-segment-selected'] },
  control: { light: '#f5f0e8', dark: '#302d29', tokens: ['dsw-alias-bg-module-platform', 'dsw-alias-button-floating-hover', 'dsw-alias-interactive-bg-hover-solid', 'dsw-specific-selector', 'dsw-specific-tip'] },
  selected: { light: '#e8e0d2', dark: '#302d29', tokens: ['dsw-specific-sidebar-nav-item-active', 'dsw-specific-sidebar-nav-item-active-accent', 'dsw-specific-bubble-highlight', 'dsw-alias-button-ghost-active-fill', 'dsw-alias-button-primary-dimmed', 'dsw-alias-markdown-citation', 'dsw-alias-illustration-inset', 'dsw-alias-illustration-shadow', 'dsw-alias-illustration-surface', 'dsw-alias-scrollbar-bg-l1', 'dsw-alias-scrollbar-bg-l2'] },
  'selected-strong': { light: '#d6cdbd', dark: '#4a463f', tokens: ['dsw-alias-bg-overlay', 'dsw-alias-button-ghost-active-hover', 'dsw-alias-illustration-backing', 'dsw-alias-illustration-detail', 'dsw-alias-label-dimmed', 'dsw-alias-scrollbar-hover-l1', 'dsw-alias-scrollbar-hover-l2', 'dsw-alias-state-idle-primary', 'dsw-specific-guide-hero'] },
  menu: { light: 'rgb(255 255 255 / 70%)', dark: 'rgb(37 35 32 / 64%)', tokens: ['dsw-menu-surface-fill'] },
  'menu-header': { light: 'rgb(255 255 255 / 94%)', dark: 'rgb(37 35 32 / 94%)', tokens: ['dsw-alias-menu-group-header-fill'] },
  'drop-mask': { light: 'rgb(250 249 245 / 70%)', dark: 'rgb(24 23 21 / 70%)', tokens: ['dsw-alias-bg-mask-drop'] },
  // Always dark, in both modes
  tooltip: { light: '#252320', dark: '#302d29', tokens: ['dsw-alias-tooltip-bg', 'dsw-alias-toast-bg'] },
  hovercard: { light: '#252320', dark: '#252320', tokens: ['dsw-alias-hovercard-bg'] },
  'on-dark': { light: '#faf9f5', dark: '#faf9f5', tokens: ['dsw-alias-hovercard-label-primary', 'dsw-alias-toast-label', 'dsw-alias-tooltip-label'] },
  'on-dark-secondary': { light: '#ccc8bf', dark: '#ccc8bf', tokens: ['dsw-alias-hovercard-label-secondary'] },
  'on-dark-muted': { light: '#a09d96', dark: '#a09d96', tokens: ['dsw-alias-hovercard-label-tertiary'] },
  'on-dark-link': { light: '#6aaaf1', dark: '#6aaaf1', tokens: ['dsw-alias-toast-action'] },
  'on-dark-error': { light: '#f48f8f', dark: '#f48f8f', tokens: ['dsw-alias-hovercard-state-error'] },
  'on-dark-done': { light: '#5db8a6', dark: '#5db8a6', tokens: ['dsw-alias-hovercard-state-done'] },
  // Lines and overlays
  'line-faint': { light: 'rgb(84 60 36 / 7%)', dark: 'rgb(250 249 245 / 6%)', tokens: ['dsw-alias-border-l1'] },
  line: { light: 'rgb(84 60 36 / 14%)', dark: 'rgb(250 249 245 / 12%)', tokens: ['dsw-alias-border-l2'] },
  'line-thin': { light: 'rgb(84 60 36 / 14%)', dark: 'rgb(250 249 245 / 6%)', tokens: ['dsw-alias-border-l2-darkmode-thin'] },
  'line-strong': { light: 'rgb(84 60 36 / 18%)', dark: 'rgb(250 249 245 / 16%)', tokens: ['dsw-alias-border-l3'] },
  'line-stronger': { light: 'rgb(84 60 36 / 22%)', dark: 'rgb(250 249 245 / 20%)', tokens: ['dsw-alias-border-l4'] },
  skeleton: { light: 'rgb(84 60 36 / 7%)', dark: 'rgb(250 249 245 / 8%)', tokens: ['dsw-alias-bg-skeleton'] },
  hover: { light: 'rgb(84 60 36 / 7%)', dark: 'rgb(250 249 245 / 8%)', tokens: ['dsw-alias-interactive-bg-hover'] },
  active: { light: 'rgb(84 60 36 / 12%)', dark: 'rgb(250 249 245 / 14%)', tokens: ['dsw-alias-interactive-bg-active'] },
  'hover-strong': { light: 'rgb(84 60 36 / 16%)', dark: 'rgb(250 249 245 / 24%)', tokens: ['dsw-alias-interactive-bg-hover-accent'] },
  // Text and main buttons
  ink: { light: '#141413', dark: '#faf9f5', tokens: ['dsw-alias-label-primary', 'dsw-alias-label-primary-dimmed', 'dsw-alias-label-primary-bluish', 'dsw-alias-brand-primary', 'dsw-alias-brand-primary-invert', 'dsw-alias-brand-text', 'dsw-alias-json-tree-punctuation'] },
  'on-ink': { light: '#faf9f5', dark: '#141413', tokens: ['dsw-alias-label-primary-foreground', 'dsw-alias-label-primary-inverted'] },
  'ink-hover': { light: '#3d3d3a', dark: '#e6dfd8', tokens: ['dsw-alias-button-primary-hover', 'dsw-alias-menu-icon'] },
  contrast: { light: '#605e58', dark: '#faf9f5', tokens: ['dsw-alias-button-contrast-fill'] },
  secondary: { light: '#605e58', dark: '#ccc8bf', tokens: ['dsw-alias-label-secondary', 'dsw-alias-label-document-preview', 'shiki-token-parameter', 'shiki-token-punctuation'] },
  muted: { light: '#65635d', dark: '#a09d96', tokens: ['dsw-alias-label-tertiary', 'dsw-alias-label-caption', 'dsw-alias-appearance-selected-border', 'dsw-alias-border-selected', 'dsw-alias-button-ghost-active-border', 'dsw-alias-chart-system', 'dsw-alias-json-tree-icon', 'shiki-token-comment'] },
  thumb: { light: '#ffffff', dark: '#a09d96', tokens: ['dsw-alias-switch-thumb'] },
  // Accent
  coral: { light: '#cc785c', dark: '#cc785c', tokens: ['dsw-alias-button-info-fill', 'dsw-alias-chart-messages'] },
  'coral-hover': { light: '#a9583e', dark: '#a9583e', tokens: ['dsw-alias-button-info-hover'] },
  'coral-text': { light: '#96492f', dark: '#d68a70', tokens: ['dsw-alias-state-business-primary', 'dsw-alias-brand-primary-new-colorprimary-new-color', 'dsw-alias-trajectory-accent', 'dsw-alias-label-deep-diving', 'dsw-alias-json-tree-property', 'dsw-specific-sidebar-right-flash', 'shiki-token-keyword'] },
  'coral-shimmer': { light: '#cc785c', dark: '#f0c4b4', tokens: ['dsw-alias-label-deep-diving-shimmer'] },
  'coral-tint': { light: '#f5e4dc', dark: '#3b2a23', tokens: ['dsw-alias-state-business-tertiary'] },
  'coral-selection': { light: 'rgb(204 120 92 / 35%)', dark: 'rgb(204 120 92 / 40%)', tokens: ['dsw-alias-bg-document-selection'] },
  link: { light: '#1d5fa8', dark: '#6aaaf1', tokens: ['dsw-alias-link', 'shiki-token-link'] },
  // States
  green: { light: '#006c17', dark: '#35d64c', tokens: ['dsw-alias-state-success-primary', 'dsw-alias-state-success-secondary', 'dsw-alias-file-diff-added-marker', 'dsw-alias-json-tree-string', 'shiki-token-string', 'shiki-token-string-expression'] },
  'green-tint': { light: '#e3ecd9', dark: '#22301f', tokens: ['dsw-alias-state-success-tertiary', 'dsw-alias-file-diff-added-bg'] },
  'green-gutter': { light: '#ebf1e3', dark: '#1b2419', tokens: ['dsw-alias-file-diff-added-gutter'] },
  'green-wash': { light: 'rgb(0 108 23 / 9%)', dark: 'rgb(53 214 76 / 12%)', tokens: ['dsw-alias-code-diff-added'] },
  red: { light: '#a32a2c', dark: '#f48f8f', tokens: ['dsw-alias-state-error-primary', 'dsw-alias-state-error-secondary', 'dsw-alias-file-diff-deleted-marker'] },
  'red-tint': { light: '#f6ddd6', dark: '#3a211d', tokens: ['dsw-alias-file-diff-deleted-bg'] },
  'red-gutter': { light: '#f8e8e2', dark: '#2a1b18', tokens: ['dsw-alias-file-diff-deleted-gutter'] },
  'red-wash': { light: 'rgb(163 42 44 / 8%)', dark: 'rgb(244 143 143 / 12%)', tokens: ['dsw-alias-code-diff-deleted', 'dsw-alias-interactive-bg-hover-danger'] },
  warning: { light: '#7b5c0d', dark: '#d4a017', tokens: ['dsw-alias-state-warn-primary', 'dsw-alias-state-warn-secondary', 'dsw-alias-state-warn-label'] },
  'warning-tint': { light: '#f6ebcf', dark: '#2f2715', tokens: ['dsw-alias-state-warn-tertiary'] },
  teal: { light: '#2b6e61', dark: '#5db8a6', tokens: ['dsw-alias-state-done-primary', 'shiki-token-function'] },
  'teal-chart': { light: '#5db8a6', dark: '#5db8a6', tokens: ['dsw-alias-chart-tools'] },
  amber: { light: '#875510', dark: '#e8a55a', tokens: ['dsw-alias-json-tree-keyword', 'dsw-alias-json-tree-number', 'shiki-token-constant'] },
}

/** Token overrides in the form dsh's theme service takes. */
export const tokens: Record<string, { light: string, dark: string }> = Object.fromEntries(
  Object.values(palette).flatMap(({ light, dark, tokens }) => tokens.map(token => [`--${token}`, { light, dark }])),
)

export function apply(ctx: Context): void {
  // dsh loads a browser half only for a whole package, so client.js belongs to the bundle and acts on this global.
  ctx.on('webserver/index-inject', (table) => {
    const canvas = `light-dark(${palette.canvas!.light},${palette.canvas!.dark})`
    table.push(
      { kind: 'global', name: '__SHASHANI_FACTORY_THEME__', value: tokens },
      // Until its scripts run, dsh paints its own background. `html` outranks the white of its first stylesheet.
      { kind: 'style', text: `html body{background-color:var(--dsw-alias-bg-base,${canvas});--dsh-boot-bg:${canvas}}` },
    )
  })
}
