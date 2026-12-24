Screenshots are the evidence for a change that a user can see. Other changes use test results or command output instead.

- Capture before you edit, and again when the work is done, both from inside your worktree and into its private Git folder, `$(git rev-parse --path-format=absolute --git-path screenshots)`. Git never commits that folder and removes it with the worktree. Do not use `/tmp`: the sandbox can empty it between commands. Use the same page, state and window size. Take them with the browser tools the project has, otherwise `npx playwright screenshot --viewport-size=1280,800 <url> <file>`. If the "before" is missing, run the base branch in its own worktree to get it.
- Open every image before you use it, and check that it shows the change and no private data.
- Show them in this table, always with both pictures. Only a screen that did not exist has "New" under Before. Add Mobile columns only when the layout changes on small screens.

```markdown
| Screen | Before | After |
|---|---|---|
| Settings | ![Settings before](settings-before.png) | ![Settings after](settings-after.png) |
```

- **A ticket comment** shows the final state of that ticket.
- **A pull request** has at most 5 rows: the screens that matter most to a reviewer, in their final state. Leave out duplicates, small variations and work in progress, and link the tickets for the rest.
- On GitHub, gh uploads the images and puts their links into the table, but only when the text file is in the same folder as the images. Write it into the same private folder:

```sh
dir=$(git rev-parse --path-format=absolute --git-path screenshots)   # holds settings-before.png, settings-after.png and body.md with the table
gh issue comment <number> --body-file "$dir/body.md" --attach "$dir/settings-before.png" --attach "$dir/settings-after.png"
```

  `gh pr create`, `gh pr edit` and `gh pr comment` work the same way. Read the posted text afterwards: every image in the table must be an `https://` link. If gh does not know `--attach`, ask the user to update it.
- In local tickets, save the files in `screenshots/` beside the `issues/` folder and link them with relative paths.
- Delete the files you do not use. When the app cannot run here, say why in place of the table.
