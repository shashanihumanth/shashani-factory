/** The greeting on the new session page and the user's name in the sidebar. The Theme component applies both. */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { userInfo } from 'node:os'

const capitalized = (word: string): string => word.replace(/^./u, letter => letter.toUpperCase())

/** The first name in an account's full name, or else its login name. */
export const firstName = (fullName: string, login: string): string => capitalized(fullName.trim().split(/\s+/)[0] || login)

/** shortcut: Windows gives only the login name, add a lookup when someone runs dsh there. */
function fullName(uid: number): string {
  const run = (command: string, args: string[]): string =>
    execFileSync(command, args, { encoding: 'utf8', timeout: 1000, stdio: ['ignore', 'pipe', 'ignore'] })
  try {
    if (process.platform === 'darwin') return run('id', ['-F'])
    // The fifth field starts with the full name. Office and phone numbers can follow after a comma.
    if (process.platform === 'linux') return run('getent', ['passwd', String(uid)]).split(':')[4]?.split(',')[0] ?? ''
  } catch {
    // No such command or entry: the login name still works.
  }
  return ''
}

/** What to call the person whose account runs dsh. Root is nobody's name, and a container may have no account at all. */
export function userName(): string | undefined {
  try {
    const { uid, username } = userInfo()
    return uid === 0 ? undefined : firstName(fullName(uid), username)
  } catch {
    return undefined
  }
}

/** Newsreader Regular with its optical sizes, Latin letters only (SIL OFL 1.1). Part of the page, because dsh serves no files of a plugin. */
const FONT = readFileSync(new URL('../fonts/newsreader-latin.woff2', import.meta.url)).toString('base64')

const MARK = '[data-slot="conversation.hero.brand.mark"]'
/** Only dsh's own headline has a badge after its text. The review page of a change request brings its own headline, which stays. */
const HEADLINE = `div:has(>span>${MARK}):has(>span+span>span+span)`

/**
 * client.js puts the greeting where dsh has its whale. This hides the text and badge next to it, and the whale in the
 * background, whose attribute is doubled to outrank dsh's own rule, which loads later.
 */
export const GREETING_STYLE = [
  `@font-face{font-family:"Shashani Newsreader";src:url(data:font/woff2;base64,${FONT}) format("woff2")}`,
  `${HEADLINE}{margin-bottom:16px;font:400 min(37px,8vw)/1.25 "Shashani Newsreader",serif;letter-spacing:-.03em;text-align:center;text-wrap:balance;overflow-wrap:anywhere}`,
  `${HEADLINE}>span{flex:0 1 auto}`,
  `${HEADLINE}>span+span,div:not(:has(>span+span>span+span))>span:has(>${MARK}),[data-home-whale][data-home-whale]{display:none}`,
].join('')

/** The button at the bottom of the sidebar while nobody is signed in to DeepSeek. dsh calls it "More". */
const MORE = 'button[data-signed-out=true]'
/** Every character that could end a CSS string becomes an escape. */
const quoted = (text: string): string => `"${text.replace(/[^\p{L}\p{M}\p{N}]/gu, char => `\\${char.codePointAt(0)!.toString(16)} `)}"`

/** The avatar takes 16px like the icons above it, so both share their center and the name starts where their text does. */
export const userNameStyle = (name: string): string => [
  `${MORE}>*{display:none}`,
  `${MORE}::before{content:${quoted(capitalized([...name][0]!))};display:grid;place-items:center;flex:none;width:20px;height:20px;margin:0 -2px;border-radius:50%;corner-shape:round;background:var(--dsw-alias-button-info-fill);color:var(--dsw-alias-label-on-color);font-size:11px;font-weight:600;line-height:1}`,
  `${MORE}[data-collapsed=false]::after{content:${quoted(name)};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
].join('')
