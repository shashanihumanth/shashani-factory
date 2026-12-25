/** Sizes and spacing of formatted replies. The colors come from the tokens in theme.ts. */

/**
 * The body of dsh's markdown. The small variant of its thinking text ends in another class and stays as it is. The
 * attribute is doubled to outrank dsh's own rules, which load later.
 */
const BODY = '[class$=_markdown][class$=_markdown]'
const LINK_ICON = 'svg[class*=_linkIcon]'
const TASK = `${BODY} li input[type=checkbox]`
/** A size that follows the text size in the settings of dsh. */
const text = (size: number, line: number): string => `calc(${size}px + var(--dsh-content-font-delta,0px))/calc(${line}px + var(--dsh-content-font-delta,0px)) var(--dsw-font-family)`

export const MARKDOWN_STYLE = [
  // The code size in the settings of dsh starts at 11px and still counts.
  `${BODY}{--dsw-font-markdown-h1:700 ${text(22, 30)};--dsw-font-markdown-h2:700 ${text(18, 26)};--dsw-font-markdown-h3:700 ${text(16, 24)};`
  + '--dsw-font-markdown-code-block:calc(var(--dsh-code-font-size,11px) + 1.5px)/calc(var(--dsh-code-font-size,11px) + 9px) var(--ds-font-family-code)}',

  // As a box of its own it sat below the middle of the line and made the line taller.
  `${BODY} :not(pre)>code{display:inline;padding:1px 5px;box-decoration-break:clone;-webkit-box-decoration-break:clone}`,

  `${BODY} div:has(>table){margin:16px 0}`,
  `${BODY} th{font-weight:600}`,
  // A shadow at the side where more columns are. The first two layers move with the table and cover it at the ends. It keeps 1px to the edge, where rounding would let it through.
  `${BODY} .md-table-wide{background:linear-gradient(90deg,var(--dsw-alias-bg-base) 50%,transparent) 0 0/32px 100% no-repeat local,`
  + 'linear-gradient(270deg,var(--dsw-alias-bg-base) 50%,transparent) 100% 0/32px 100% no-repeat local,'
  + 'linear-gradient(90deg,var(--dsw-alias-interactive-bg-active),transparent) 1px 0/14px 100% no-repeat scroll,'
  + 'linear-gradient(270deg,var(--dsw-alias-interactive-bg-active),transparent) calc(100% - 1px) 0/14px 100% no-repeat scroll}',

  // The box takes the place of the bullet.
  `${BODY} li:has(>input[type=checkbox],>p>input[type=checkbox]){list-style:none}`,
  `${TASK}{appearance:none;position:relative;box-sizing:border-box;width:14px;height:14px;margin:0 0 0 -18px;border:1.5px solid var(--dsw-alias-label-tertiary);border-radius:4px;vertical-align:-2px}`,
  `${TASK}:checked{border-color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-label-secondary)}`,
  `${TASK}:checked::before{content:"";position:absolute;left:3px;top:.5px;width:3px;height:6px;border:solid var(--dsw-alias-bg-base);border-width:0 1.5px 1.5px 0;transform:rotate(45deg)}`,

  // Out of the line, the icon cannot be left behind when its link moves to the next one.
  `${BODY} ${LINK_ICON}{margin-inline-start:0}`,
  `${BODY} a:has(>${LINK_ICON}){padding-inline-start:1.225em}`,
  `${BODY} a>${LINK_ICON}{position:absolute;inset-inline-start:0;top:.05em;margin:0}`,

  // As far from the edge as other code.
  `${BODY} [class*=_diffFence] [class*=_diffLine]{padding-inline:22px}`,
  `${BODY} .footnotes>h2{margin:24px 0 8px;font:600 ${text(13, 20)};color:var(--dsw-alias-label-secondary)}`,
].join('')
