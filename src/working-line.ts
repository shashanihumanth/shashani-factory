/** The line below the chat while the agent works: our phrases, and the style for the orb. The Theme component hands both to client.js. */

/** No digits: client.js reads the elapsed time from the digits in the line. */
export const WORKING_PHRASES = [
  'Sweating binaries',
  'Bribing the compiler',
  'Herding electrons',
  'Untangling tentacles',
  'Overclocking neurons',
  'Negotiating with semicolons',
  'Polishing pixels',
  'Interrogating the stack trace',
  'Feeding the hamsters',
  'Convincing ones to be zeros',
  'Caffeinating the CPU',
  'Tickling the transistors',
  'Chasing stray pointers',
  'Defragmenting thoughts',
  'Whispering to the kernel',
  'Juggling brackets',
  'Petting the octopus',
  'Reticulating tentacles',
  'Summoning more RAM',
  'Arguing with rubber ducks',
]

const CONTENT = '[data-chat-running]>span:last-child'
const ICON = `${CONTENT}>span:first-child`
const SIZE = 'calc(18px + var(--dsh-content-font-delta,0px))'

/**
 * The start of the fade tells client.js that the line is there, and hides dsh's own text until it is replaced. Without
 * our canvas, the whale stays.
 */
export const WORKING_LINE_STYLE = [
  `${CONTENT}{animation:shashani-working .15s}`,
  '@keyframes shashani-working{from{opacity:0}}',
  `${ICON}:has(>canvas){width:${SIZE};height:${SIZE}}`,
  `${ICON}:has(>canvas)>:not(canvas){display:none}`,
  // client.js reads the color of the highlights from the canvas, and the other one from the icon around it.
  `${ICON}>canvas{position:absolute;inset:0;width:100%;height:100%;color:var(--dsw-alias-label-shimmer)}`,
].join('')
