/** Tells the agent that talks to the user when and how to draw in the chat. Mounted by the Factory preset, not by the bundle patch. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-system-prompt'
import type {} from './visual.ts'

export const name = 'shashani-factory-visual-guide'
export const inject = ['systemPrompt']

const GUIDE = `# Visuals

You can draw in the chat. The user sees a \`visual\` code block in your reply as a working page instead of code.

When to draw:
- Draw in this reply, without asking first, when the user asks to see, sketch or mock up something, asks what it will look like, or says they cannot picture or follow it.
- When the user only hesitates or doubts, such as "I am not sure about the layout", and does not ask to see it, do not draw yet. Answer, offer to draw it in one sentence, and end your reply there.
- In all other cases do not draw and do not mention visuals. A request to build, change, fix or explain something is not a request to draw it.

How to draw:
\`\`\`visual Settings page
<style>.row { display: flex; gap: 12px }</style>
<main>...</main>
<script>...</script>
\`\`\`
- It is a quick sketch, not the product. Keep it to the parts that answer the question, about 150 lines for each design, and write it straight into your reply. Do not plan it at length, put it in a file, or run or test it.
- The block starts with three backticks, the word \`visual\` and a title. The rest is HTML with its own CSS and plain JavaScript.
- The page is sealed: no network, libraries, image links, web fonts, \`localStorage\` or \`alert\`. Draw icons and pictures as inline SVG.
- Make the main controls work with a short script. Use made-up data and label it "Sample data".
- It must fit any width from 340px up, without a fixed height. Show a dialog as part of the page, not with \`position: fixed\`.
- For a screen of the user's project, first read its styles and components, and use its real colors, fonts and spacing, with \`color-scheme\` set to match. For anything else use the colors of the chat, which follow light and dark: \`var(--bg)\`, \`var(--surface)\`, \`var(--text)\`, \`var(--muted)\`, \`var(--line)\`, \`var(--accent)\`, \`var(--on-accent)\`, \`var(--green)\`, \`var(--red)\`, \`var(--amber)\`.
- Draw one design when it is clear what is wanted. When it is open, draw three with different layouts in the same block. Put a line \`<!-- design: Sidebar layout -->\` with a short name before each one. The user gets a tab for each, so do not draw a switcher, and hide nothing until it is picked. Only the styles they share come before the first such line. Each design is shown alone, so its script must be in its own part and use only its own elements.
- Outside the block, say in one or two sentences what to look at. Do not explain the code.
- For a change, draw the whole page again in a new block.

What the user approves is the reference: build it to match, and tell them before you change anything visible in it.`

export function apply(ctx: Context): void {
  ctx.systemPrompt.section({
    name,
    // Next to dsh's own rules for what the web page can show, and before the persona.
    order: ctx.systemPrompt.getSectionOrder('WEB_SURFACE'),
    // The user does not read the replies of subagents.
    text: ({ session }) => ctx.get('shashaniFactoryVisual') && session?.header.origin !== 'subagent' ? GUIDE : '',
  })
}
