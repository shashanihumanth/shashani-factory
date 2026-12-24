Screenshots are the evidence for a change that a user can see. Other changes use test results or command output instead.

- Capture before you edit, and again when the work is done, with the same page, state and window size. Use the browser tools the project has, otherwise `npx playwright screenshot --viewport-size=1280,800 <url> <file>`. If the "before" is missing, run the base branch in its own worktree to get it.
- Open every image before you use it, and check that it shows the change and no private data.
- Show them in this table. Give a new screen "New" under Before. Add Mobile columns only when the layout changes on small screens.

```markdown
| Screen | Before | After |
|---|---|---|
| Settings | ![Settings before](settings-before.png) | ![Settings after](settings-after.png) |
```

- **A ticket comment** shows the final state of that ticket.
- **A pull request** has at most 5 rows: the screens that matter most to a reviewer, in their final state. Leave out duplicates, small variations and work in progress, and link the tickets for the rest.
- On GitHub, keep the files in a temporary folder outside the repository. Pass each one with `--attach <file>` to `gh pr create`, `gh pr edit`, `gh issue comment` or `gh pr comment`, next to `--body-file`: gh uploads them and replaces the names in the table. If gh does not know `--attach`, ask the user to update it.
- In local tickets, save the files in `screenshots/` beside the `issues/` folder and link them with relative paths.
- Delete the files you do not use. When the app cannot run here, say why in place of the table.
