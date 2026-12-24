When this skill has done its job, stop there. The user decides what comes next, here or in a new session.

1. Deliver the files it wrote or changed, such as `GLOSSARY.md`, ADRs, `docs/agents/` and `.scratch/`, as one small change. A new worktree holds only committed files, so anything left uncommitted is missing in the next step. In a public repository, ask before you commit `.scratch/`.
2. Name the next command and end your turn. Leave starting it to the user, even when the next step is obvious.

| After | Next |
|---|---|
| `/setup-matt-pocock-skills` | `/grill-with-docs`, or `/wayfinder` for something too big for one session |
| `/grill-with-docs` | `/implement` when it fits in one session, otherwise `/to-spec` |
| `/to-spec` | `/to-tickets` |
| `/to-tickets` | `/implement-spec` for all tickets, or `/implement` for one |
| `/wayfinder` | `/wayfinder` with the map for the next ticket, or `/to-spec` when the map is clear |
