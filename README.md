# Software Factory

Software Factory is a plugin that turns [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (dsh) into a software factory. It is one bundle made of separate components, and you can switch each one on or off in **Plugins**.

## Components

### Factory preset

Adds **Factory** to the agent presets. It has everything in Standard mode plus the agent behavior of Software Factory, and the presets that come with dsh stay unchanged.

- Pick it when you start a session, or make it the default in **Settings → Agent presets**.
- It is built from the Standard preset each time dsh starts, so dsh updates and your own changes to Standard carry over.
- The agent is called Veda: a senior software engineer with opinions and a dry sense of humor. This shows only in chat. Files, commits, pull requests and subagents get no persona, and a skill, a project instruction file or you can ask for another tone.
- It includes 27 engineering and productivity [skills by Matt Pocock](https://github.com/mattpocock/skills). The agent loads 11 of them by itself when they fit the task. You start the other 16 by typing their name, such as `/grill-me`. Type `/ask-matt` to find the right one.
- It also has our own `readme` skill. When a change affects what people see, install, configure or run, the agent updates the project's README in the same pull request. It writes only what the repository proves.
- Each new message comes with a short reminder to load the matching skills. Subagents get it too. It is a reminder, so the agent can still miss one.
- Run `/setup-matt-pocock-skills` once in each repository. It records the issue tracker and the docs layout that several skills use.
- A project skill with the same name replaces the one in the preset, and gets none of [our additions](#what-the-pipeline-adds-to-the-skills).
- Every change gets its own worktree, branch and pull request. The agent waits for CI, merges when every check passed, and removes the worktree and the branch. See [How changes are delivered](#how-changes-are-delivered).
- If Factory is your default, choose another default before you switch the component off or uninstall the plugin. Sessions that use Factory cannot continue without it.

#### How changes are delivered

This needs dsh's own **Change requests & worktrees** plugin, which is off by default: switch it on in **Plugins**. Without it, the agent gets none of these rules.

- The first time the agent tries to change your main checkout, it is stopped once and sent to a worktree. If you asked for work without a branch, it goes on.
- The `finish_branch` tool does the merge. It waits up to 30 minutes for CI and merges only the exact commit whose checks passed. Pull requests from the agent are squashed.
- The agent cannot run `gh pr merge` itself. You can still merge on GitHub, and then ask the agent to clean up.
- A failed check always stops the merge. If no CI ran, for example because the account is out of GitHub Actions minutes, dsh asks you first. A session with full access never asks, so there you merge on GitHub yourself and the agent cleans up.
- Without a remote, the branch is merged locally after the agent has run the checks.
- Uncommitted files are never deleted, except those that Git ignores. The tool stops when the worktree, or another worktree inside it, still has work. It looks again after the wait for CI: work added meanwhile stays, with its worktree and branch, and the agent tells you.
- GitHub needs the [`gh`](https://cli.github.com/) CLI, signed in. Other hosts are not supported.

#### What the pipeline adds to the skills

The skill files stay unchanged. When one of these skills is loaded, the agent gets our additions with it:

| Skill | Addition |
|---|---|
| `/setup-matt-pocock-skills`, `/grill-with-docs`, `/to-spec`, `/to-tickets`, `/wayfinder` | Commits the documents it wrote, names the next command and stops |
| `/setup-matt-pocock-skills`, `/to-spec`, `/to-tickets`, `/triage` | Labels for priority (`P1` to `P4`), type, area and progress |
| `/implement`, `/implement-spec` | A comment on the ticket when work starts, and a detailed one when it is done |
| `/implement-spec` | CI on the integration branch after every ticket, progress comments on the spec, and cleanup. You decide when it is merged |
| `/implement`, `/implement-spec`, `pr` | Before and after screenshots in a table when something visible changes, at most 5 rows in a pull request |
| `prototype`, `/to-spec`, `/to-tickets` | Prototypes and approved designs in the chat, see [Visual](#visual) |
| `/wayfinder` | No pull requests or CI for the map, and its research and prototype branches are kept |

Tickets can live on GitHub or in local files. Screenshots on GitHub need a `gh` version with `--attach`.

### Git panel

Adds a **Git** section to dsh's session panel, so you see where every piece of work is and what it waits for, and a **Git** tab in the right sidebar with the commit graph. It works in every session and not only in the Factory preset.

| Light | Dark |
|---|---|
| ![The Git section of the session panel in light mode, with a request to fix CI in the message box](docs/images/git-panel-light.png) | ![The Git section of the session panel in dark mode, with a request to fix CI in the message box](docs/images/git-panel-dark.png) |
| ![The Git tab in light mode with the graph and the details of a commit](docs/images/git-graph-light.png) | ![The Git tab in dark mode with the graph and the details of a commit](docs/images/git-graph-dark.png) |

- It lists every open branch and worktree of the repository. The branch of this session comes first, then branches that are stuck, then the latest. Branches of `/implement-spec` tickets are below their integration branch, with the number of tickets merged so far.
- Each branch has a stage:

| Stage | Meaning |
|---|---|
| Working | No pull request yet, or commits that are not pushed. Shows the number of uncommitted files |
| Draft | Its pull request is a draft |
| CI running, CI failed | From the checks of the latest commit |
| Conflict | It conflicts with the branch it goes into |
| No checks | No CI has reported yet, or the repository has none |
| Ready | CI passed |
| Clean up | Merged, but the branch or its worktree is still there |

- `research/` and `prototype/` branches are folded away, because they are kept on purpose.
- Click a branch to open its pull request on GitHub.
- The button on a branch with CI failed, Conflict or Clean up writes a request to Veda into the message box, below what you already typed. You read it and send it. In other presets it asks the agent.
- Below are the last 3 commits of the default branch. Click one, or **Show the graph**, to open the tab.

The tab shows the default branch, always as the first line, and all open branches. **This session** narrows it to the branch of the session. It starts with the latest 200 commits, and **Show more** adds 200, up to 5,000. Click a commit, or move with the arrow keys, to see:

| View | Shows |
|---|---|
| Details | Message, author, date, hash, parents, branches and tags, the pull request with its CI result, and the changed files |
| Content | A changed file as it is in that commit |
| Diff | What the commit changed in a file. A merge commit shows what it brought into its first parent |

Binary files and files over 512 KB are not shown.

For both the section and the tab:

- It only shows. It never changes the repository.
- It updates while you look at it: Git every 10 seconds, pull requests and CI every 30 seconds, and both when the agent starts or finishes a turn.
- Pull requests and CI need the [`gh`](https://cli.github.com/) CLI, signed in. Without it, the stages come from Git alone.
- If the repository cannot be read, for example because its folder is gone, the tab says so and keeps trying. The section is hidden until it works.
- People you share dsh with do not see it.
- It needs the **Software Factory** component of the bundle. Refresh the page after you switch it on or off.

### Visual

Lets the agent draw in the chat. Mockups, diagrams and prototypes appear in the reply as working pages, so you can see an idea before it is built.

| Light | Dark |
|---|---|
| ![Three designs of a jobs dashboard drawn in a chat in light mode](docs/images/visual-light.png) | ![Three designs of a jobs dashboard drawn in a chat in dark mode](docs/images/visual-dark.png) |

In the Factory preset, Veda draws when you ask to see something, ask what it will look like, or say that you cannot picture it. When you only hesitate, she offers to draw and waits. Other presets show drawings too, but their agents are not told how to make them.

- When the design is open, she draws several, and each has a tab. **Choose this design** writes your choice into the message box, in place of an earlier choice if you typed nothing else. You can add to it, such as "but with the header of the first one", and send it.
- The arrows open the page larger in the right sidebar. After you reload the browser, open it again from the chat.
- A screen of your project takes its colors, fonts and spacing from your code. Everything else uses the colors of the chat, in light and dark.
- A drawn page is sealed: it cannot reach the internet, dsh or your files. When something in it does not work, the card says so and has a button that asks for a fix.
- The approved design is what gets built. For a spec or tickets it is saved on a `prototype/` branch.

Prototypes from the `prototype` skill run in the chat too:

![A running prototype with three designs, in the chat and in the right sidebar](docs/images/prototype-dark.png)

- Screen designs are shown live from your app, while it runs on the same computer as dsh. An app that does not answer within 30 seconds, or that cannot be shown inside another page, gets a message instead.
- To keep your dsh login away from the app, it opens under the other name of your computer: `localhost` instead of `127.0.0.1`, or the reverse, and it cannot move to another address. Because of that, most apps show you as signed out there, and signing in through another site does not work. **Open in the browser** shows the app at its own address.
- It needs the **Software Factory** component of the bundle. Refresh the page after you switch it on or off.

### Delete sessions

dsh can only archive a session, and its **Delete workspace** keeps the sessions. This adds two items to the menus of the sidebar that delete for good:

| Light | Dark |
|---|---|
| ![The dialog that asks before a session is deleted in light mode](docs/images/session-deletion-light.png) | ![The dialog that asks before a session is deleted in dark mode](docs/images/session-deletion-dark.png) |

| Item | Deletes |
|---|---|
| **Delete session** | The session, its subagent sessions at every depth and its side chats. Archived and ungrouped sessions have it too |
| **Delete workspace and sessions** | All of that for every session of the workspace, also the archived ones, and the workspace in the sidebar |

- A dialog first shows how many sessions go and which work is still running. There is no undo.
- Running replies, subagents, background jobs and scheduled reminders are stopped.
- If the deleted session was open, a new chat opens in the same workspace.
- Your project folder stays, and so do forks of a deleted session. Attached files stay on disk, because other sessions can use the same ones.
- Long tool outputs that dsh moved to the temporary folder of your system stay too, because a fork can still use them. dsh deletes them at a start after 30 days.
- Git worktrees are handled as when you archive: dsh removes a clean worktree that the session created and keeps its branch. A worktree with uncommitted changes stays.
- A session that cannot be closed, for example because another dsh is using it, stays in the sidebar with its work stopped. Its workspace then stays too, and you can try again.
- People you share dsh with do not see these items.
- It needs the **Software Factory** component of the bundle. Refresh the page after you switch it on or off.

### Theme

Gives dsh the colors of the Claude desktop app, the Software Factory logo and name, a new session page that greets you by name, clearer formatted replies, and its own animation and phrases while the agent works. It works in every session and not only in the Factory preset.

| Light | Dark |
|---|---|
| ![The new session page with the greeting in light mode](docs/images/home-light.png) | ![The new session page with the greeting in dark mode](docs/images/home-dark.png) |
| ![A dsh chat with the theme in light mode](docs/images/theme-light.png) | ![A dsh chat with the theme in dark mode](docs/images/theme-dark.png) |

- Light, Dark and System in **Settings → General** keep working.
- The logo and name replace those of dsh in the sidebar and the browser tab. The logo sways, looks around and blinks for a few seconds when it appears and while you point at it, and stays still if your system asks for reduced motion. The installed app keeps the logo of dsh.
- The new session page asks "What's up next, Humanth?" with your own name, in English, instead of showing the whales, the headline and the Preview badge of dsh.
- The name is the first name of your DeepSeek account. Without one, it is the first name of the account that runs dsh on your computer, or its login name. On Windows it is always the login name.
- Until you sign in to DeepSeek, that name also replaces "More" at the bottom of the sidebar. The menu behind it is the same. People you share dsh with do not see the name of your computer account.
- The buttons below a message, and those next to "Workspaces" in the sidebar, sit closer together and have thicker lines, as in the Claude desktop app. Those below a message line up with its edge, light up when you point at them, and keep your rating bright.
- "New Session" is a plain row like "Plugins", not a raised button.
- Everything in the sidebar, from the logo to your name, lines up on both sides, with the same distance between all rows. Icons have lines of the same thickness, rows and their buttons react when you point at or press them, and no text shines through the menus.
- Sessions in the sidebar show a dot: fading gray while running, amber when one needs you and blue when finished. A failed one shows a red cross. Blue and red go away when you open the session.
- While the agent works, the line below the chat shows an orb and phrases such as "Sweating binaries for 3s" instead of the whale tail and "Deep diving". The phrase changes every 20 seconds, gets shorter on a narrow screen and is English in every language. Screen readers hear "Working", and the orb stays still if your system asks for reduced motion.
- Replies are easier to read: clearer heading sizes, larger code, space around tables, a shadow where a wide table has more columns, and task lists with real boxes. They follow the text and code size in the settings of dsh; code blocks are always 1.5px larger than the number you choose.
- Everything else it changes is color. All other fonts, sizes and spacing stay those of dsh, and so do the 16 colors of the terminal and the artwork in dsh's own icons.
- It needs the **Software Factory** component of the bundle, so keep that one on too.
- To get the look of dsh back, switch the Theme component off. Refresh the page after you switch it on or off.
- [DESIGN.md](DESIGN.md) lists every color, what it is for and where it is used.

### Web search

The `web_search` tool uses your own [SearXNG](https://docs.searxng.org/) instance instead of the DeepSeek search API, for every model and subagent. It needs no API key. Web fetch still uses the direct fetch built into dsh.

- SearXNG must be running, with `json` listed under `search.formats` in its `settings.yml`.
- Searches use the engines in SearXNG's `general` category, best score first.
- If SearXNG cannot be reached or gives a bad answer, the search reports an error. It never falls back to a paid provider.
- If a search finds nothing while engines are failing, the agent is told which ones, so it does not assume that no pages exist.
- If you switch the component off, choose another provider in **Plugins → Web search and fetch**. Until then, searches fail.

The default address is `http://127.0.0.1:8080`. To change it, add this to `~/.dsh/profiles/web/cordis.patch.yml`:

```yaml
- id: shashani-factory-web-search
  config:
    baseURL: http://127.0.0.1:8888
```

## Requirements

- dsh 0.3.x, from 0.3.0-rc.5
- Node.js 24 or later
- pnpm
- A SearXNG instance, for web search
- Git, and the `gh` CLI for repositories on GitHub

## Install

`pnpm install` also builds the plugin:

```sh
git clone https://github.com/shashanihumanth/shashani-factory.git
cd shashani-factory
pnpm install
dsh plugin --profile web add .
```

Restart `dsh web`, then open **Plugins → Software Factory**. The profile links to the checkout, so keep the folder.

To uninstall:

```sh
dsh plugin --profile web remove shashani-factory
```

## Develop

```sh
pnpm typecheck
pnpm build
pnpm test
```

Skills, prompts, hooks and tools that change how the agent behaves go into the Factory preset: append their plugin rows to `plugins` in `src/agent-preset.ts`, as `src/persona.ts` does. Our own skills go in `skills/factory`. Rules that belong to one bundled skill go in `skills/extras`, and `src/skill-extras.ts` says which skill gets which file. They must work for any tech stack. dsh gives subagents the same preset, so a plugin that is only for the main agent must check `session.header.origin`.

The files in `skills/mattpocock` are unchanged copies from one upstream commit. To update them, set `COMMIT` in `scripts/sync-mattpocock-skills.sh`, run the script and review the diff. It needs `curl` and `jq`.

Anything else, such as a shared service or a UI panel, is its own component. To add one named `example`:

1. Write the plugin in `src/example.ts`.
2. Add its texts in `locale/example/en.json` and its icon in `icons/example.svg`.
3. Export `./example`, `./example/locale/*.json` and `./example/icon` in `package.json`.
4. Add its row to `cordis.patch.yml`.

dsh loads browser code only for a whole package, so `client.js` serves the bundle, and `src/theme.ts` hands it the colors, the logo and the names while the Theme component is on. It also draws the Git section, for which `src/git-panel.ts` serves the data and `src/open-work.ts` decides the stages. For **Delete sessions** it draws the menu items and the dialog, and `src/session-deletion.ts` counts and deletes. The styles of the buttons and session dots need no browser code: `src/theme.ts` adds them to the page itself. The artwork is in `src/brand.ts`, the greeting in `src/greeting.ts`, the look of formatted replies in `src/markdown.ts`, and the phrases for the working line in `src/working-line.ts`. To change a color, follow [DESIGN.md](DESIGN.md#change-a-color).

`pnpm test` checks that every row loads and has a title, a description and an icon. CI also starts dsh with the packed plugin and checks that the Factory preset and its skills work.

The plugin never edits dsh's own files. It changes dsh only through its rows in `cordis.patch.yml`.

## License

[MIT](LICENSE). The skills in `skills/mattpocock` are by Matt Pocock, also under the [MIT license](skills/mattpocock/LICENSE). The font in `fonts` is [Newsreader](https://github.com/productiontype/Newsreader), under the [SIL Open Font License](fonts/newsreader-OFL.txt).
