# Design

The look of Shashani Factory: warm cream and warm dark surfaces, near-black or cream main buttons, and coral used sparingly. This file is the source of truth for color. `src/theme.ts` applies it to dsh, and a test fails when the two differ.

## Rules

1. **Color only.** Fonts, sizes, spacing, corners and shadows stay those of dsh.
2. **Coral is rare.** It marks what is active: the send button, the running task, the focused control. Main buttons are `ink`.
3. **Links are blue**, not coral, so they never look like a status.
4. **Color is never the only signal.** Coral and red are close to each other, so a state also needs an icon or a word.
5. **Text has a contrast of at least 4.5** on every surface it can sit on, and icons at least 3. `coral` reaches only 3.1 on `canvas`, so text uses `coral-text`.
6. **Our own interface uses the tokens of dsh**, such as `var(--dsw-alias-label-primary)`, and never a color value. It then follows the mode, and still works when the theme is off.

## Colors

The last two columns say where a value comes from:

- A name such as `surface-soft` is a color in the design analysis of claude.com that this theme started from.
- **screenshot** is a color taken from the Claude desktop app.
- **derived** is our own: a shade that the sources lack, or one that is dark or light enough for rule 5.

### Surfaces

| Name | Light | Dark | Use | Light from | Dark from |
|---|---|---|---|---|---|
| `canvas` | `#faf9f5` | `#181715` | The page | `canvas` | `surface-dark` |
| `panel` | `#faf9f5` | `#1f1e1b` | Panels on the page | `canvas` | `surface-dark-soft` |
| `soft` | `#f5f0e8` | `#1f1e1b` | Sidebar, code blocks, quiet cards | `surface-soft` | `surface-dark-soft` |
| `well` | `#efe9de` | `#181715` | Behind a document preview | `surface-card` | `surface-dark` |
| `card` | `#efe9de` | `#252320` | Your messages, inline code, tags | `surface-card` | `surface-dark-elevated` |
| `raised` | `#ffffff` | `#252320` | Message box, floating buttons, menus | `on-primary` | `surface-dark-elevated` |
| `raised-high` | `#ffffff` | `#302d29` | Surfaces above `raised` | `on-primary` | derived |
| `control` | `#f5f0e8` | `#302d29` | Selectors, tips, solid hover | `surface-soft` | derived |
| `selected` | `#e8e0d2` | `#302d29` | Selected rows, scrollbars | `surface-cream-strong` | derived |
| `selected-strong` | `#d6cdbd` | `#4a463f` | Hover on selected, disabled text | derived | derived |
| `menu` | `rgb(255 255 255 / 70%)` | `rgb(37 35 32 / 64%)` | Glass menus, with the opacity of dsh | `on-primary`, 70% | `surface-dark-elevated`, 64% |
| `menu-header` | `rgb(255 255 255 / 94%)` | `rgb(37 35 32 / 94%)` | Group titles in menus | `on-primary`, 94% | `surface-dark-elevated`, 94% |
| `drop-mask` | `rgb(250 249 245 / 70%)` | `rgb(24 23 21 / 70%)` | Page cover while you drag a file | `canvas`, 70% | `surface-dark`, 70% |

### Always dark

Tooltips, toasts and hover cards are dark in both modes, as in dsh.

| Name | Light | Dark | Use | Light from | Dark from |
|---|---|---|---|---|---|
| `tooltip` | `#252320` | `#302d29` | Tooltips and toasts | `surface-dark-elevated` | derived |
| `hovercard` | `#252320` | `#252320` | Hover cards | `surface-dark-elevated` | `surface-dark-elevated` |
| `on-dark` | `#faf9f5` | `#faf9f5` | Text on them | `on-dark` | `on-dark` |
| `on-dark-secondary` | `#ccc8bf` | `#ccc8bf` | Second level of text on them | derived | derived |
| `on-dark-muted` | `#a09d96` | `#a09d96` | Third level of text on them | `on-dark-soft` | `on-dark-soft` |
| `on-dark-link` | `#6aaaf1` | `#6aaaf1` | Actions in toasts | screenshot | screenshot |
| `on-dark-error` | `#f48f8f` | `#f48f8f` | Failed state in hover cards | screenshot | screenshot |
| `on-dark-done` | `#5db8a6` | `#5db8a6` | Done state in hover cards | `accent-teal` | `accent-teal` |

### Lines and overlays

In light mode these are a see-through brown, so they stay warm on every surface.

| Name | Light | Dark | Use | Light from | Dark from |
|---|---|---|---|---|---|
| `line-faint` | `rgb(84 60 36 / 7%)` | `rgb(250 249 245 / 6%)` | Dividers | derived | `on-dark`, 6% |
| `line` | `rgb(84 60 36 / 14%)` | `rgb(250 249 245 / 12%)` | Borders. On `canvas`, close to the hairline of Claude | derived | `on-dark`, 12% |
| `line-thin` | `rgb(84 60 36 / 14%)` | `rgb(250 249 245 / 6%)` | Borders that are thinner in dark mode | derived | `on-dark`, 6% |
| `line-strong` | `rgb(84 60 36 / 18%)` | `rgb(250 249 245 / 16%)` | Borders of controls | derived | `on-dark`, 16% |
| `line-stronger` | `rgb(84 60 36 / 22%)` | `rgb(250 249 245 / 20%)` | Outline of raised surfaces | derived | `on-dark`, 20% |
| `skeleton` | `rgb(84 60 36 / 7%)` | `rgb(250 249 245 / 8%)` | Loading placeholders | derived | `on-dark`, 8% |
| `hover` | `rgb(84 60 36 / 7%)` | `rgb(250 249 245 / 8%)` | Hover | derived | `on-dark`, 8% |
| `active` | `rgb(84 60 36 / 12%)` | `rgb(250 249 245 / 14%)` | Pressed | derived | `on-dark`, 14% |
| `hover-strong` | `rgb(84 60 36 / 16%)` | `rgb(250 249 245 / 24%)` | Hover on an active control | derived | `on-dark`, 24% |

### Text and main buttons

| Name | Light | Dark | Use | Light from | Dark from |
|---|---|---|---|---|---|
| `ink` | `#141413` | `#faf9f5` | Main text, main buttons, switches | `ink` | `on-dark` |
| `on-ink` | `#faf9f5` | `#141413` | Text on main buttons | `canvas` | `ink` |
| `ink-hover` | `#3d3d3a` | `#e6dfd8` | Hover on main buttons, menu icons | `body` | `hairline` |
| `contrast` | `#605e58` | `#faf9f5` | Buttons that must stand out | derived | `on-dark` |
| `secondary` | `#605e58` | `#ccc8bf` | Second level of text | derived | derived |
| `muted` | `#65635d` | `#a09d96` | Third level of text, captions, code comments | derived | `on-dark-soft` |
| `thumb` | `#ffffff` | `#a09d96` | Knob of a switch | `on-primary` | `on-dark-soft` |

### Accent and links

| Name | Light | Dark | Use | Light from | Dark from |
|---|---|---|---|---|---|
| `coral` | `#cc785c` | `#cc785c` | Send button. Fill only, never text | `primary` | `primary` |
| `coral-hover` | `#a9583e` | `#a9583e` | Hover on the send button | `primary-active` | `primary-active` |
| `coral-text` | `#96492f` | `#d68a70` | Running, active and focused things, code keywords | derived | derived |
| `coral-shimmer` | `#cc785c` | `#f0c4b4` | Moving light on progress text | `primary` | derived |
| `coral-tint` | `#f5e4dc` | `#3b2a23` | Quiet accent background | derived | derived |
| `coral-selection` | `rgb(204 120 92 / 35%)` | `rgb(204 120 92 / 40%)` | Selected text in documents | `primary`, 35% | `primary`, 40% |
| `link` | `#1d5fa8` | `#6aaaf1` | Links | derived | screenshot |

### States

| Name | Light | Dark | Use | Light from | Dark from |
|---|---|---|---|---|---|
| `green` | `#006c17` | `#35d64c` | Success, added lines, strings in code | screenshot | screenshot |
| `green-tint` | `#e3ecd9` | `#22301f` | Background of added lines | derived | derived |
| `green-gutter` | `#ebf1e3` | `#1b2419` | Line numbers of added lines | derived | derived |
| `green-wash` | `rgb(0 108 23 / 9%)` | `rgb(53 214 76 / 12%)` | Added lines in code blocks | `green`, 9% | `green`, 12% |
| `red` | `#a32a2c` | `#f48f8f` | Errors, deleted lines | screenshot | screenshot |
| `red-tint` | `#f6ddd6` | `#3a211d` | Background of deleted lines | derived | derived |
| `red-gutter` | `#f8e8e2` | `#2a1b18` | Line numbers of deleted lines | derived | derived |
| `red-wash` | `rgb(163 42 44 / 8%)` | `rgb(244 143 143 / 12%)` | Deleted lines in code blocks, hover on dangerous actions | `red`, 8% | `red`, 12% |
| `warning` | `#7b5c0d` | `#d4a017` | Warnings | derived | `warning` |
| `warning-tint` | `#f6ebcf` | `#2f2715` | Background of warnings | derived | derived |
| `teal` | `#2b6e61` | `#5db8a6` | Done, function names in code | derived | `accent-teal` |
| `teal-chart` | `#5db8a6` | `#5db8a6` | Tools in charts | `accent-teal` | `accent-teal` |
| `amber` | `#875510` | `#e8a55a` | Numbers and constants in code | derived | `accent-amber` |

## dsh tokens

Each color is applied to these tokens of dsh.

- `canvas`: `dsw-alias-bg-base`
- `panel`: `dsw-alias-bg-layer-1`
- `soft`: `dsw-specific-sidebar-fill`, `dsw-specific-login-input`, `dsw-alias-bg-multi-select`, `dsw-alias-card-fill`, `dsw-alias-illustration-background`, `dsw-alias-markdown-code-block`, `dsw-alias-markdown-code-block-banner`, `dsw-alias-markdown-code-segment-unselected`
- `well`: `dsw-alias-bg-document-preview`
- `card`: `dsw-specific-bubble`, `dsw-alias-card-fill-hover`, `dsw-alias-markdown-inline-code`, `dsw-alias-markdown-placeholder`, `dsw-alias-markdown-tag`
- `raised`: `dsw-alias-bg-layer-2`, `dsw-alias-button-floating-fill`, `dsw-specific-input-major`
- `raised-high`: `dsw-alias-bg-layer-3`, `dsw-alias-button-elevated-fill`, `dsw-alias-markdown-code-segment-selected`
- `control`: `dsw-alias-bg-module-platform`, `dsw-alias-button-floating-hover`, `dsw-alias-interactive-bg-hover-solid`, `dsw-specific-selector`, `dsw-specific-tip`
- `selected`: `dsw-specific-sidebar-nav-item-active`, `dsw-specific-sidebar-nav-item-active-accent`, `dsw-specific-bubble-highlight`, `dsw-alias-button-ghost-active-fill`, `dsw-alias-button-primary-dimmed`, `dsw-alias-markdown-citation`, `dsw-alias-illustration-inset`, `dsw-alias-illustration-shadow`, `dsw-alias-illustration-surface`, `dsw-alias-scrollbar-bg-l1`, `dsw-alias-scrollbar-bg-l2`
- `selected-strong`: `dsw-alias-bg-overlay`, `dsw-alias-button-ghost-active-hover`, `dsw-alias-illustration-backing`, `dsw-alias-illustration-detail`, `dsw-alias-label-dimmed`, `dsw-alias-scrollbar-hover-l1`, `dsw-alias-scrollbar-hover-l2`, `dsw-alias-state-idle-primary`, `dsw-specific-guide-hero`
- `menu`: `dsw-menu-surface-fill`
- `menu-header`: `dsw-alias-menu-group-header-fill`
- `drop-mask`: `dsw-alias-bg-mask-drop`
- `tooltip`: `dsw-alias-tooltip-bg`, `dsw-alias-toast-bg`
- `hovercard`: `dsw-alias-hovercard-bg`
- `on-dark`: `dsw-alias-hovercard-label-primary`, `dsw-alias-toast-label`, `dsw-alias-tooltip-label`
- `on-dark-secondary`: `dsw-alias-hovercard-label-secondary`
- `on-dark-muted`: `dsw-alias-hovercard-label-tertiary`
- `on-dark-link`: `dsw-alias-toast-action`
- `on-dark-error`: `dsw-alias-hovercard-state-error`
- `on-dark-done`: `dsw-alias-hovercard-state-done`
- `line-faint`: `dsw-alias-border-l1`
- `line`: `dsw-alias-border-l2`
- `line-thin`: `dsw-alias-border-l2-darkmode-thin`
- `line-strong`: `dsw-alias-border-l3`
- `line-stronger`: `dsw-alias-border-l4`
- `skeleton`: `dsw-alias-bg-skeleton`
- `hover`: `dsw-alias-interactive-bg-hover`
- `active`: `dsw-alias-interactive-bg-active`
- `hover-strong`: `dsw-alias-interactive-bg-hover-accent`
- `ink`: `dsw-alias-label-primary`, `dsw-alias-label-primary-dimmed`, `dsw-alias-label-primary-bluish`, `dsw-alias-brand-primary`, `dsw-alias-brand-primary-invert`, `dsw-alias-brand-text`, `dsw-alias-json-tree-punctuation`
- `on-ink`: `dsw-alias-label-primary-foreground`, `dsw-alias-label-primary-inverted`
- `ink-hover`: `dsw-alias-button-primary-hover`, `dsw-alias-menu-icon`
- `contrast`: `dsw-alias-button-contrast-fill`
- `secondary`: `dsw-alias-label-secondary`, `dsw-alias-label-document-preview`, `shiki-token-parameter`, `shiki-token-punctuation`
- `muted`: `dsw-alias-label-tertiary`, `dsw-alias-label-caption`, `dsw-alias-appearance-selected-border`, `dsw-alias-border-selected`, `dsw-alias-button-ghost-active-border`, `dsw-alias-chart-system`, `dsw-alias-json-tree-icon`, `shiki-token-comment`
- `thumb`: `dsw-alias-switch-thumb`
- `coral`: `dsw-alias-button-info-fill`, `dsw-alias-chart-messages`
- `coral-hover`: `dsw-alias-button-info-hover`
- `coral-text`: `dsw-alias-state-business-primary`, `dsw-alias-brand-primary-new-colorprimary-new-color`, `dsw-alias-trajectory-accent`, `dsw-alias-label-deep-diving`, `dsw-alias-json-tree-property`, `dsw-specific-sidebar-right-flash`, `shiki-token-keyword`
- `coral-shimmer`: `dsw-alias-label-deep-diving-shimmer`
- `coral-tint`: `dsw-alias-state-business-tertiary`
- `coral-selection`: `dsw-alias-bg-document-selection`
- `link`: `dsw-alias-link`, `shiki-token-link`
- `green`: `dsw-alias-state-success-primary`, `dsw-alias-state-success-secondary`, `dsw-alias-file-diff-added-marker`, `dsw-alias-json-tree-string`, `shiki-token-string`, `shiki-token-string-expression`
- `green-tint`: `dsw-alias-state-success-tertiary`, `dsw-alias-file-diff-added-bg`
- `green-gutter`: `dsw-alias-file-diff-added-gutter`
- `green-wash`: `dsw-alias-code-diff-added`
- `red`: `dsw-alias-state-error-primary`, `dsw-alias-state-error-secondary`, `dsw-alias-file-diff-deleted-marker`
- `red-tint`: `dsw-alias-file-diff-deleted-bg`
- `red-gutter`: `dsw-alias-file-diff-deleted-gutter`
- `red-wash`: `dsw-alias-code-diff-deleted`, `dsw-alias-interactive-bg-hover-danger`
- `warning`: `dsw-alias-state-warn-primary`, `dsw-alias-state-warn-secondary`, `dsw-alias-state-warn-label`
- `warning-tint`: `dsw-alias-state-warn-tertiary`
- `teal`: `dsw-alias-state-done-primary`, `shiki-token-function`
- `teal-chart`: `dsw-alias-chart-tools`
- `amber`: `dsw-alias-json-tree-keyword`, `dsw-alias-json-tree-number`, `shiki-token-constant`

### Left alone

| Token | Why |
|---|---|
| `--dsw-alias-appearance-selected-fill` | Follow a token above |
| `--dsw-alias-button-primary-fill` | Follow a token above |
| `--dsw-alias-tooltip-key-bg` | Follow a token above |
| `--dsw-alias-turn-trigger-bg` | Follow a token above |
| `--dsw-alias-turn-trigger-bg-hover` | Follow a token above |
| `--dsw-specific-menu` | Follow a token above |
| `--dsw-alias-bg-mask-1` | See-through black or white, fine on warm colors |
| `--dsw-alias-bg-mask-2` | See-through black or white, fine on warm colors |
| `--dsw-alias-border-inverted` | See-through black or white, fine on warm colors |
| `--dsw-alias-border-inverted2` | See-through black or white, fine on warm colors |
| `--dsw-alias-card-tile-fill` | See-through black or white, fine on warm colors |
| `--dsw-alias-json-tree-hover` | See-through black or white, fine on warm colors |
| `--dsw-alias-label-shimmer` | See-through black or white, fine on warm colors |
| `--dsw-specific-file-upload-track` | See-through black or white, fine on warm colors |
| `--dsw-alias-bg-mask-3` | Lies over photos and slides |
| `--dsw-alias-bg-mask-photo` | Lies over photos and slides |
| `--dsw-alias-bg-presentation-stage` | Lies over photos and slides |
| `--dsw-alias-button-tool-bar-fill` | Lies over photos and slides |
| `--dsw-alias-button-tool-bar-fill-invisible` | Lies over photos and slides |
| `--dsw-alias-button-tool-bar-hover` | Lies over photos and slides |
| `--dsw-alias-label-on-color` | White on a colored fill |
| `--dsw-specific-sidebar-glass-collapsed-fill` | Glass sidebar of the macOS app |
| `--dsw-specific-sidebar-glass-collapsed-hover` | Glass sidebar of the macOS app |
| `--dsw-specific-sidebar-glass-fill` | Glass sidebar of the macOS app |
| `--dsw-specific-sidebar-glass-hover` | Glass sidebar of the macOS app |
| `--dsw-specific-sidebar-tint` | Glass sidebar of the macOS app |
| `--dsw-specific-sidebar-wash-bottom` | Glass sidebar of the macOS app |
| `--dsw-specific-sidebar-wash-bottom-clear` | Glass sidebar of the macOS app |
| `--dsw-specific-sidebar-wash-top` | Glass sidebar of the macOS app |
| `--dsw-specific-sidebar-wash-top-clear` | Glass sidebar of the macOS app |
| `--shiki-background` | Follow a token above |
| `--shiki-foreground` | Follow a token above |

The 16 colors of the terminal also stay, because programs choose them. Its background and text follow the theme.

## Change a color

1. Change it here and in `src/theme.ts`.
2. Run `pnpm test`. It checks that both agree, that text stays readable, and that every color token of dsh is listed above. After a dsh update, a new token fails the test until you give it a color or list it as left alone.
3. Look at the result in dsh, in light and in dark mode.
