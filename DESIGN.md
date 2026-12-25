# Design

The look of Software Factory is that of the Claude desktop app: neutral gray surfaces, near-black or near-white main buttons, and coral used sparingly. This file is the source of truth for color. `src/theme.ts` applies it to dsh, and a test fails when the two differ.

## Rules

1. **Color only, apart from the logo and name, the greeting, your name in the sidebar, the buttons below a message and next to "Workspaces", "New Session", the grid of the sidebar and its menus, the session dots, the working line, and formatted replies.** All other fonts, sizes, spacing, corners and shadows stay those of dsh.
2. **Coral is rare.** It marks the logo, the send button, work in progress, your avatar in the sidebar and the pictures of our own tabs. Main buttons, active tabs and focused controls are near-black or near-white.
3. **Links are blue**, not coral, so they never look like a status.
4. **Color is never the only signal.** Coral and red are close to each other, so a state also needs an icon or a word.
5. **Text has a contrast of at least 4.5** on every surface it can sit on, and icons at least 3. `coral` reaches only 3.2 on a white `canvas`, so text uses `coral-text`. There is one exception: the label of the merge button in light mode reaches 3.6, because dsh shares its color with the send button. On selected and pressed rows, which the app keeps light in dark mode, only `ink` and `secondary` reach 4.5, so quiet text there uses `secondary`. Other colors reach at least 3 and are only for icons and lines.
6. **Our own interface uses the tokens of dsh**, such as `var(--dsw-alias-label-primary)`, and never a color value. It then follows the mode, and still works when the theme is off. Only the lines of the commit graph bring their own colors, `graph-teal` and `graph-pink`, because every other color of dsh stands for a state.

## Logo and name

`src/brand.ts` holds both. They take the place that dsh gives its own.

- **Logo:** the octopus in `coral`, 24px wide in the open and the collapsed sidebar. It sways, looks around and blinks once when it appears, for 4.8 seconds, and again while the pointer is on it. With reduced motion, in the browser tab and as the plugin icon it stays still.
- **Name:** "Software" in Bricolage Grotesque Bold at 18px, "Factory" in Geist Mono at 15px and 70% strength. Both are shapes in the text color, 147px wide. The narrowest sidebar has room for 175px.
- **Motion:** it sways and looks around every 6 seconds and blinks every 4.8 seconds, drawn in steps because smooth motion costs about half as much CPU again. None with reduced motion.

## Greeting

The new session page asks "What's up next, Humanth?" in place of dsh's whale, headline and Preview badge. The whale in the background is gone too. `src/greeting.ts` holds the style.

- **Font:** Newsreader Regular at 37px with -0.03em between letters, which gives the line the width it has in the app. The app's own font is private. Newsreader ships with the plugin in Latin letters only, and other scripts use the serif font of the system.
- **Narrow screens:** 8% of the window width, at most 37px, so a short name stays on one line on a phone.
- **Long names:** they wrap, and a word wider than the screen breaks.
- **While the name loads:** the line has no name, so it never changes from one name to another. After a lost connection it keeps the name it had.
- The review page of a change request has its own headline, which stays that of dsh.

## Name in the sidebar

Until you sign in to DeepSeek, the row at the bottom shows your first name instead of "More", at the same place. Before it is a round 20px avatar in `coral` with your initial in white, 11px. The initial counts as an icon, because the name is next to it. The collapsed sidebar shows only the avatar. A signed-in account keeps the picture and row of dsh, and its name starts on the same line.

## Message buttons

The buttons below a message are 24px wide with no gap between them. Their icons are 14px, of which about 12px is drawn, with lines of 1.5px, in `muted`. The spacing, the drawn size and the lines are measured in the app. dsh has 28px buttons, gaps of 8px and lines of 1px, which look fainter in the same gray. The usage button is as high, with the same icon 6px before its text.

- **Alignment:** the first icon starts where the reply starts, and the copy icon below your own message ends at the edge of the message. Both rows show the time in 12px.
- **Hover and press:** the icon turns from `muted` to `ink` on a `hover` box, which becomes `active` while you press. The change takes 0.12 seconds.
- **Chosen:** your rating and the open usage window stay in `ink`. A button that is not available does not react.

Search, view options and add, next to "Workspaces" in the sidebar, look the same. Only the magnifier is 12px, because it fills its box. The narrow sidebar and the open search field stay those of dsh.

## Sidebar grid

Everything in the open sidebar, from the logo to your name, stands on the same lines. `SIDEBAR_STYLE` in `src/theme.ts` holds them.

- **Left:** the logo, all icons, the session dots and the avatar are centered 28px from the edge. The name of the app, all labels and your name start at 44px, 8px after a 16px icon. "Workspaces" is a heading and starts at 20px, where the icons do.
- **Right:** the sidebar button, the buttons next to "Workspaces", the buttons on a row, the pin, the time and the pull request sign end 20px from the edge. Buttons are 24px wide with no gap, so those on a row are exactly below those of the heading.
- **Rows:** 32px high and 2px apart, also between workspaces.
- **Lines of icons:** 1.3px for 16px icons, as in the pull request signs of dsh, and 1.5px for the small buttons. dsh has 1px.
- **Time of a session:** 11px on the baseline of the title. dsh has 10px, a bit higher.
- **Hover and press:** a row takes `hover`, and `active` while you press it. A button on a row gets its own box in `active`, because the row below is already filled. The fill changes in 0.12 seconds.
- **Menus:** icon lines of 1.3px. The account menu has the same 34px rows and 13px text as the other menus, and is at least 200px wide.

The collapsed sidebar only gets the thicker lines and the fills.

## New Session

In the open sidebar, "New Session" is a plain row like "Plugins" below it: the same height, icon, text, hover and focus ring, and 2px between them. dsh draws a raised button there. The collapsed sidebar stays that of dsh.

## Session dots

A dot of 6px in front of a session in the sidebar, and in its search results. A failed session has a cross of 8px, because red and blue are equally bright and hard to tell apart for some people. High contrast mode keeps all of them. dsh decides the state; `src/theme.ts` only draws it.

| State | Look | Goes away when |
|---|---|---|
| Running | `muted`, fades to 25% and back every 2 seconds | the work stops |
| Needs an approval, an answer or a plan review | `warning` | you respond |
| Finished and not seen yet, or marked as unread | `link` | you open the session |
| Failed, not seen yet | `red` cross | you open the session |

The fade is drawn in steps, like the motion of the logo, and is off with reduced motion. Everywhere else dsh keeps its spinner and its green dot.

## Commit graph

The line of the default branch is `link`. The others take turns with `graph-teal`, `graph-pink` and `muted`. None is a status color, so a line never looks like Ready or CI failed. The labels of branches are neutral, and this session's is bold with a check. A graph narrower than 480px shows one label per commit, and a long name ends in "…". When the tab is lower than 480px and a commit is open below the graph, the graph keeps 220px and the whole tab scrolls.

## Formatted replies

`src/markdown.ts` changes these sizes and distances. The rest is that of dsh. The sizes are our own and not measured in the app. They follow the text and code size in the settings of dsh.

| Part | dsh | Ours |
|---|---|---|
| Headings 1, 2 and 3 | 21, 19 and 18px | 22, 18 and 16px, so each level looks different |
| Code blocks | 11px | 12.5px |
| Inline code | A box that sits low and makes its line taller | In line with the text |
| Tables | No space around them, medium headings | 16px above and below, semibold headings |
| Tables wider than the chat | Cut off | A shadow at the side where more columns are |
| Task lists | A bullet and a pale box | A box in place of the bullet, filled when done |
| Links | A gap before the icon, which can stay behind on the line above | The icon stays with its link |
| Diffs | Start 6px left of other code | Start where other code does |
| "Footnotes" | As large as heading 2 | 13px in `secondary` |

The small text of the thinking steps stays that of dsh.

## Working line

While the agent works, dsh shows a whale tail and "Deep diving for 3s ···" below the chat. We show an orb and a phrase there. `src/working-line.ts` holds the phrases and the style, and `client.js` draws the orb.

- **Orb:** 18px, 56 dots on a canvas, in `coral-text` with highlights in `coral-shimmer`. A cube of flickering bits turns slowly, a bright line moves down and presses it into a globe, the globe flashes and falls apart again. One round takes 4.5 seconds.
- **Text:** `muted`, the gray of the app, with a moving light in `ink`. Only the orb is coral.
- **Phrases:** 20 short nerdy jokes, in English in every language. None sounds like a real status or an error, and none has a digit. A line starts with a random one and takes another every 20 seconds with a short fade, never the same one twice in a row. On a narrow screen the phrase ends in "…", and the time always stays. The time and the moving light are those of dsh.
- **Motion:** 15 frames a second, which costs as much CPU as the logo while it moves, and none while the line is scrolled away. With reduced motion the orb is a still globe, and the phrases and the time go on.
- **Screen readers** hear "Working" and none of the jokes.
- If a new dsh changes this line, its own whale and text come back.

## Colors

The last two columns say where a value comes from:

- **app** is a color measured in screenshots of the Claude desktop app.
- **dsh** is the color dsh already had.
- **derived** is our own: a shade that the app does not show, or one that is dark or light enough for rule 5.

### Surfaces

| Name | Light | Dark | Use | Light from | Dark from |
|---|---|---|---|---|---|
| `canvas` | `#ffffff` | `#1f1f1f` | The page and its panels | app | app |
| `sidebar` | `#fafafa` | `#242424` | Sidebar, quiet cards | app | app |
| `card` | `#f3f3f3` | `#2a2a2a` | Your messages, code blocks, cards | app | app |
| `inline-code` | `#f2f2f2` | `#303030` | Inline code, tags | app | app |
| `raised` | `#ffffff` | `#242424` | Dialogs, floating buttons | derived | app |
| `composer` | `#ffffff` | `#333333` | Message box and surfaces above `raised` | app | app |
| `control` | `#f3f3f3` | `#2f2f2f` | Selectors, tips | app | app |
| `control-hover` | `#ebebeb` | `#404040` | Solid hover | derived | app |
| `selected` | `#e1e1e1` | `#454545` | Selected rows | app | app |
| `selected-strong` | `#cccccc` | `#585858` | Hover on selected, disabled text | app | app |
| `scrollbar` | `#adadad` | `#6d6d6d` | Scrollbars | app | app |
| `scrollbar-hover` | `#8f8f8f` | `#8a8a8a` | Hover on scrollbars | derived | derived |
| `menu` | `rgb(255 255 255 / 92%)` | `rgb(51 51 51 / 92%)` | Glass menus, dense enough that no text shows through | derived | derived |
| `menu-header` | `rgb(255 255 255 / 94%)` | `rgb(51 51 51 / 94%)` | Group titles in menus | derived | derived |
| `drop-mask` | `rgb(255 255 255 / 70%)` | `rgb(31 31 31 / 70%)` | Page cover while you drag a file | derived | derived |

### Always dark

Tooltips, toasts and hover cards are dark in both modes, as in dsh.

| Name | Light | Dark | Use | Light from | Dark from |
|---|---|---|---|---|---|
| `tooltip` | `#2a2a2a` | `#383838` | Tooltips and toasts | derived | derived |
| `hovercard` | `#2a2a2a` | `#2a2a2a` | Hover cards | derived | derived |
| `on-dark` | `#f0f0f0` | `#f0f0f0` | Text on them | app | app |
| `on-dark-secondary` | `#c4c4c4` | `#c4c4c4` | Second level of text on them | derived | derived |
| `on-dark-muted` | `#a1a1a1` | `#a1a1a1` | Third level of text on hover cards | app | app |
| `on-dark-link` | `#6aaaf1` | `#6aaaf1` | Actions in toasts | app | app |
| `on-dark-error` | `#f48f8f` | `#f48f8f` | Failed state in hover cards | app | app |
| `on-dark-done` | `#a78bfa` | `#a78bfa` | Done state in hover cards | dsh | dsh |

### Lines and overlays

See-through black or white. On `canvas` the lines give exactly the solid colors of the app.

| Name | Light | Dark | Use | Light from | Dark from |
|---|---|---|---|---|---|
| `line-faint` | `rgb(0 0 0 / 8%)` | `rgb(255 255 255 / 4%)` | Outline of cards, dividers | app | app |
| `line` | `rgb(0 0 0 / 12%)` | `rgb(255 255 255 / 12%)` | Borders | app | app |
| `line-thin` | `rgb(0 0 0 / 12%)` | `rgb(255 255 255 / 6%)` | Borders that are thinner in dark mode | app | derived |
| `line-strong` | `rgb(0 0 0 / 13%)` | `rgb(255 255 255 / 16%)` | Outline of the message box, controls and raised surfaces | app | app |
| `skeleton` | `rgb(0 0 0 / 5%)` | `rgb(255 255 255 / 8%)` | Loading placeholders | derived | derived |
| `hover` | `rgb(0 0 0 / 5%)` | `rgb(255 255 255 / 8%)` | Hover | derived | derived |
| `active` | `rgb(0 0 0 / 10%)` | `rgb(255 255 255 / 14%)` | Pressed | derived | derived |
| `hover-strong` | `rgb(0 0 0 / 14%)` | `rgb(255 255 255 / 24%)` | Hover on an active control | derived | derived |

### Text and main buttons

| Name | Light | Dark | Use | Light from | Dark from |
|---|---|---|---|---|---|
| `ink` | `#181818` | `#f0f0f0` | Main text, active tabs, open folders, focus rings | app | app |
| `solid` | `#1f1f1f` | `#eeeeee` | Main buttons | app | app |
| `on-solid` | `#ffffff` | `#1f1f1f` | Text on `solid` | app | app |
| `solid-hover` | `#404040` | `#d4d4d4` | Hover on main buttons | derived | derived |
| `contrast` | `#545454` | `#eeeeee` | Buttons that must stand out | derived | app |
| `secondary` | `#545454` | `#c4c4c4` | Second level of text | derived | derived |
| `muted` | `#646464` | `#a1a1a1` | Third level of text, captions, code comments | app | app |
| `thumb` | `#ffffff` | `#ffffff` | Knob of a switch | app | app |
| `switch-on` | `#2a7cdf` | `#2a7cdf` | A switch that is on | app | app |
| `switch-off` | `#d0d0d0` | `#505050` | A switch that is off | app | app |

### Commit graph

| Name | Light | Dark | Use | Light from | Dark from |
|---|---|---|---|---|---|
| `graph-teal` | `#0b7480` | `#4cc3cf` | Lines of branches | derived | derived |
| `graph-pink` | `#b03a8c` | `#ee88cd` | Lines of branches | derived | derived |

### Accent and links

| Name | Light | Dark | Use | Light from | Dark from |
|---|---|---|---|---|---|
| `coral` | `#d87658` | `#d87658` | Send button. Fill only, never text | app | app |
| `coral-hover` | `#c4613f` | `#c4613f` | Hover on the send button | derived | derived |
| `coral-text` | `#96492f` | `#de917a` | Working orb, drop targets, code keywords | derived | derived |
| `coral-shimmer` | `#d87658` | `#f3cabd` | Highlights of the working orb | app | derived |
| `tag` | `#eeeeee` | `#2f2f2f` | Background of tags | app | app |
| `badge` | `#e4eefa` | `#223650` | Behind the `link` blue word "Recommended" in questions | derived | derived |
| `coral-selection` | `rgb(216 118 88 / 35%)` | `rgb(216 118 88 / 40%)` | Selected text in documents | derived | derived |
| `link` | `#1d5fa8` | `#6aaaf1` | Links | derived | app |

### States

| Name | Light | Dark | Use | Light from | Dark from |
|---|---|---|---|---|---|
| `green` | `#006c17` | `#35d64c` | Success, added lines, strings in code | app | app |
| `green-tint` | `#e2f1e4` | `#20351f` | Background of added lines | derived | derived |
| `green-gutter` | `#edf7ee` | `#1f2b1f` | Line numbers of added lines | derived | derived |
| `green-wash` | `rgb(0 108 23 / 9%)` | `rgb(53 214 76 / 12%)` | Added lines in code blocks | derived | derived |
| `red` | `#a32a2c` | `#f48f8f` | Errors, deleted lines | app | app |
| `red-tint` | `#fae1e1` | `#412626` | Background of deleted lines | derived | derived |
| `red-gutter` | `#fceeee` | `#322222` | Line numbers of deleted lines | derived | derived |
| `red-wash` | `rgb(163 42 44 / 8%)` | `rgb(244 143 143 / 12%)` | Deleted lines in code blocks, hover on dangerous actions | derived | derived |
| `warning` | `#7b5c0d` | `#fbb21c` | Warnings | derived | app |
| `warning-tint` | `#fbf0d6` | `#362c18` | Background of warnings | derived | derived |
| `purple` | `#6d3fd1` | `#b49cfb` | Done, function names in code | derived | derived |
| `purple-chart` | `#a78bfa` | `#a78bfa` | Tools in charts | dsh | dsh |
| `amber` | `#875510` | `#e8a55a` | Numbers and constants in code | derived | derived |

## dsh tokens

Each color is applied to these tokens of dsh.

- `canvas`: `dsw-alias-bg-base`, `dsw-alias-bg-layer-1`, `dsw-alias-bg-document-preview`
- `sidebar`: `dsw-specific-sidebar-fill`, `dsw-specific-login-input`, `dsw-alias-bg-multi-select`, `dsw-alias-card-fill`, `dsw-alias-illustration-background`
- `card`: `dsw-specific-bubble`, `dsw-alias-card-fill-hover`, `dsw-alias-markdown-code-block`, `dsw-alias-markdown-code-block-banner`, `dsw-alias-markdown-code-segment-unselected`, `dsw-alias-markdown-placeholder`
- `inline-code`: `dsw-alias-markdown-inline-code`, `dsw-alias-markdown-tag`
- `raised`: `dsw-alias-bg-layer-2`, `dsw-alias-button-floating-fill`
- `composer`: `dsw-specific-input-major`, `dsw-alias-bg-layer-3`, `dsw-alias-button-elevated-fill`, `dsw-alias-markdown-code-segment-selected`
- `control`: `dsw-alias-bg-module-platform`, `dsw-specific-selector`, `dsw-specific-tip`
- `control-hover`: `dsw-alias-button-floating-hover`, `dsw-alias-interactive-bg-hover-solid`
- `selected`: `dsw-specific-sidebar-nav-item-active`, `dsw-specific-bubble-highlight`, `dsw-alias-button-ghost-active-fill`, `dsw-alias-button-primary-dimmed`, `dsw-alias-markdown-citation`, `dsw-alias-illustration-inset`, `dsw-alias-illustration-shadow`, `dsw-alias-illustration-surface`
- `selected-strong`: `dsw-alias-bg-overlay`, `dsw-alias-button-ghost-active-hover`, `dsw-alias-illustration-backing`, `dsw-alias-illustration-detail`, `dsw-alias-label-dimmed`, `dsw-alias-state-idle-primary`, `dsw-specific-guide-hero`
- `scrollbar`: `dsw-alias-scrollbar-bg-l1`, `dsw-alias-scrollbar-bg-l2`
- `scrollbar-hover`: `dsw-alias-scrollbar-hover-l1`, `dsw-alias-scrollbar-hover-l2`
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
- `line-strong`: `dsw-alias-border-l3`, `dsw-alias-border-l4`
- `skeleton`: `dsw-alias-bg-skeleton`
- `hover`: `dsw-alias-interactive-bg-hover`
- `active`: `dsw-alias-interactive-bg-active`
- `hover-strong`: `dsw-alias-interactive-bg-hover-accent`
- `ink`: `dsw-alias-label-primary`, `dsw-alias-label-primary-dimmed`, `dsw-alias-label-primary-bluish`, `dsw-alias-brand-text`, `dsw-alias-menu-icon`, `dsw-alias-json-tree-punctuation`, `dsw-alias-state-business-primary`, `dsw-alias-label-deep-diving-shimmer`
- `solid`: `dsw-alias-brand-primary`, `dsw-alias-brand-primary-invert`
- `on-solid`: `dsw-alias-label-primary-foreground`, `dsw-alias-label-primary-inverted`
- `solid-hover`: `dsw-alias-button-primary-hover`
- `contrast`: `dsw-alias-button-contrast-fill`
- `secondary`: `dsw-alias-label-secondary`, `dsw-alias-label-document-preview`, `shiki-token-parameter`, `shiki-token-punctuation`
- `muted`: `dsw-alias-label-tertiary`, `dsw-alias-label-caption`, `dsw-alias-appearance-selected-border`, `dsw-alias-border-selected`, `dsw-alias-button-ghost-active-border`, `dsw-alias-chart-system`, `dsw-alias-json-tree-icon`, `shiki-token-comment`, `dsw-alias-label-deep-diving`
- `thumb`: `dsw-alias-switch-thumb`
- `coral`: `dsw-alias-button-info-fill`, `dsw-alias-chart-messages`
- `coral-hover`: `dsw-alias-button-info-hover`
- `coral-text`: `dsw-alias-brand-primary-new-colorprimary-new-color`, `dsw-alias-trajectory-accent`, `dsw-alias-json-tree-property`, `dsw-specific-sidebar-right-flash`, `shiki-token-keyword`
- `tag`: `dsw-alias-state-business-tertiary`
- `badge`: `dsw-specific-sidebar-nav-item-active-accent`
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
- `purple`: `dsw-alias-state-done-primary`, `shiki-token-function`
- `purple-chart`: `dsw-alias-chart-tools`
- `amber`: `dsw-alias-json-tree-keyword`, `dsw-alias-json-tree-number`, `shiki-token-constant`

dsh uses some tokens for two jobs. `src/theme.ts` changes these inside one element only, found by its attributes:

| Element | Token there | Color |
|---|---|---|
| A switch that is off | `dsw-alias-border-l3` | `switch-off` |
| A switch that is on | `dsw-alias-brand-primary` | `switch-on` |
| The knob of a switch that is on | `dsw-alias-label-primary-foreground` | `thumb` |
| The word "Recommended" in a question | `dsw-alias-button-info-fill` | `link` |
| The selected sidebar row | `dsw-alias-interactive-bg-hover` | `selected` |
| The time in the selected session row | `dsw-alias-label-tertiary` | `secondary` |
| The dot of a finished session in the sidebar | `dsw-alias-state-success-primary` | `link` |

### Left alone

| Token | Why |
|---|---|
| `--dsw-alias-appearance-selected-fill` | Follow a token above |
| `--dsw-alias-button-primary-fill` | Follow a token above |
| `--dsw-alias-tooltip-key-bg` | Follow a token above |
| `--dsw-alias-turn-trigger-bg` | Follow a token above |
| `--dsw-alias-turn-trigger-bg-hover` | Follow a token above |
| `--dsw-specific-menu` | Follow a token above |
| `--dsw-alias-bg-mask-1` | See-through black or white, fine on any gray |
| `--dsw-alias-bg-mask-2` | See-through black or white, fine on any gray |
| `--dsw-alias-border-inverted` | See-through black or white, fine on any gray |
| `--dsw-alias-border-inverted2` | See-through black or white, fine on any gray |
| `--dsw-alias-card-tile-fill` | See-through black or white, fine on any gray |
| `--dsw-alias-json-tree-hover` | See-through black or white, fine on any gray |
| `--dsw-alias-label-shimmer` | See-through black or white, fine on any gray |
| `--dsw-specific-file-upload-track` | See-through black or white, fine on any gray |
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
