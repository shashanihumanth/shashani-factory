Besides the labels the skill describes, tickets and specs carry these. Wayfinder maps and tickets do not: they keep only their `wayfinder:` labels.

| Group | How many | Labels |
|---|---|---|
| Priority | exactly one | `P1` urgent, `P2` high, `P3` normal, `P4` low |
| Type | exactly one | `bug`, `enhancement`, `refactor`, `chore` |
| Area | every one the ticket touches | `frontend`, `backend`, `database`, `infra`, `ci`, `security`, `testing`, `documentation` |
| Progress | set while the work runs | `in-progress`, `in-review` |

- Use `refactor` or `chore` in place of `enhancement` when they fit better.
- `frontend` means that something a user can see changes.
- `testing`, `documentation` and `ci` are for tickets that are about those. The tests and docs that come with a feature do not count.
- Show the priority, type and areas you propose wherever the skill has the user review the tickets, and apply them after the user agrees.
- On GitHub, run `gh label list --limit 200` and create the missing ones with `gh label create <name> --color <color> --description "<meaning>"`. Leave existing labels as they are. Colors: P1 b60205, P2 d93f0b, P3 fbca04, P4 c2e0c6, type 5319e7, area 1d76db, progress 0e8a16.
- In local ticket files, write them on a `**Labels:**` line below `**Status:**`.
- When `docs/agents/triage-labels.md` exists without this table, add it there, so that other agents find it.
