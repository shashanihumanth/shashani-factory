---
name: readme
description: Write or update a project's README.md, its front page. Use when a change affects what people see, install, configure or run, when the README is missing or wrong, or when the user mentions the README.
---

# README

The README answers a stranger's questions in the order they ask them: what is this, is it for me, how do I run it. Everything else belongs in `docs/`, behind a link.

## Pick the job

- **Update** (the usual case): change only the sections that this change made wrong or incomplete, in the same pull request. Keep the structure, voice and language that are there. When nothing changes for a reader, such as a refactor or an internal fix, leave the README alone.
- **Create**, when there is none or only a generated template: use the structure below.
- **Rewrite** an existing README only when the user asks for it.

## Collect facts first

Every statement comes from the repository: the manifest and its scripts, the CI workflow, the example environment file, the license file, the code that reads options. Run each command you write down, in a clean checkout where you can. When the code and the old README disagree, the code is right.

## Structure

Use this order and leave out every section that has nothing real to say.

1. **Name and one sentence**: what it does and for whom.
2. **Badges**, at most four, only for things that exist: the CI workflow, the published version, the license. In a private repository use only GitHub's own workflow badge, because other badge services cannot read it.
3. **Picture**: a real screenshot of the main screen in `docs/images/`, with alt text. For a command-line tool, a short example with its output. Update it when that screen changes.
4. **Features**: three to seven things a user can do.
5. **Quick start**: requirements with versions, then commands to copy, from clone to the first visible result. Say what that result is.
6. **Usage**: the most common cases, each with an example.
7. **Configuration**: a table of name, default and meaning. Use placeholders for secrets.
8. **Development**: how to set up, test, lint and build. Link `CONTRIBUTING.md` when it exists.
9. **License**: its name and a link to the file. Without a license file, leave this out and tell the user that others may not reuse the code until they choose one.

Add a table of contents only when the page is longer than about five screens.

## Keep it honest

- Claim only what a reader can check. Leave out praise such as "blazing fast" or "production-ready", invented numbers, and planned features written as if they exist.
- State known limits where they matter.
- Use relative links inside the repository. In a public one, leave out internal addresses, private names and paths on this machine.

## Done when

- A stranger could follow the quick start on a clean machine, and you ran every command you could. Tell the user which ones you could not run.
- Every link and image resolves.
- No section describes something that is not in the repository.
