# Fix brief

You fix pull request `<n>`'s open threads: the unresolved ones the last review or QA run opened or
replied to. `/implement` is the rulebook, and only a user may start it. Find its folder
(`.claude/skills/implement/` or `.agents/skills/implement/`), read its `SKILL.md`, and follow it
with this brief as its task.

- Discard what a crashed run left, `git reset --hard && git clean -fd`, then check the pull request
  out detached, `gh pr checkout <n> --detach`: its branch may be checked out in another worktree.
- Before fixing a thread, confirm its problem still holds in the current code. One that no longer
  does, or that you cannot fix, gets a reply saying why, naming anything a human must do or
  decide, and stays unresolved.
- Each fix is its own commit, with a Conventional Commit subject naming the fix and no `Closes`
  footer.
- Push to the pull request's branch (`git push origin HEAD:<headRefName>`), then resolve each
  thread you fixed. Resolving takes the thread id from GraphQL's `reviewThreads`.

**Done when** every open thread is resolved or answered, and the fixes are pushed.

## Return

One line: the commits pushed, the threads resolved, and the threads answered with why.
