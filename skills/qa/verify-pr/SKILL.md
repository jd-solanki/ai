---
name: verify-pr
description: >
  QA a pull request by its QA steps: run each scenario the change since the last QA run can
  reach on a checkout through /run-qa, carry the rest, and report every scenario pass, fail or
  blocked, with its proof media, in one QA comment. Use when asked to verify, QA or try a pull
  request.
disable-model-invocation: true
metadata:
  requires:
    - skill: run-qa
    - skill: writing-for-humans
---

# Verify PR

The pull request body's `## QA steps` is the script: a list of QA scenarios, each a checkbox whose
title names its check (behaviour or render). `/run-qa` tries each scenario the change can
reach on a checkout of the pull request; you carry the rest and post what it saw. You commit no
code: a failure goes to whoever fixes it, as a review thread.

Write every thread and the QA comment with `/writing-for-humans`: a person reads them.

## 1. Read the script

Take the time, `date -u +%FT%TZ`. Check out the head detached, `gh pr checkout <n> --detach`:
the branch may be checked out in another worktree. Read the body and head with
`gh pr view <n> --json body,headRefOid,baseRefName,files`.

A body with no checkbox under `## QA steps` has nothing to verify: say so and stop, writing
nothing to the pull request.

Find the QA comment: the issue comment on the pull request whose body starts with
`<!-- verify-pr:report -->`, posted by `gh api user --jq .login`. This run's number is one more
than its `QA runs` count, or 1 with none.

Split the scenarios into the **run set** and the **carry set**. The QA comment is the record: a
rewritten body unticks every box, so ticks prove nothing. A scenario's last commit is the comment's
`Last verified commit`, or its own `carried from` commit when it was carried.

Read the body the last run tried: the newest entry of the body's edit history
(`userContentEdits { editedAt diff }` on the pull request, through `gh api graphql`; `diff` is the
whole body) edited at or before the QA comment's `created_at`. Compare each scenario's whole text,
steps and expected results included, with its text there.

- **Carry** a scenario that passed or was carried in the QA comment, whose text says the same
  thing as it did, when `git diff <its last commit> HEAD` changes no line its path runs: from the
  page or command it starts at to what it checks. In a file every page loads, such as a plugin, a
  layout or middleware, a changed line that runs on every page load is on every path; one behind a
  condition, such as a pending purchase or a role, is on the path of each scenario that meets it.
  Trace each changed function to its callers to find which. A config or dependency change is on
  every path. Write the reason in one line, naming the condition when you carry past a changed
  shared file.
- **Carry** a 🚧 scenario as blocked, unless what blocked it may now exist.
- **Run** every other scenario: each failed, new or changed one. Run every one when there is no
  QA comment, its commit cannot be read (`git cat-file -e <sha>`), or the edit history holds no
  body that early.
- A render scenario in the run set re-runs only the devices and data states the diff can change:
  a fix inside one breakpoint is that breakpoint's devices. Name the rest as carried.

When a file every page loads changed, the run set holds at least one scenario whose path loads it:
a change that breaks the file breaks every page. When you are unsure whether the diff reaches a
scenario, run it: a wrong carry is the one QA mistake nothing catches later.

**Done when:** you hold the run set, the carry set with each reason, the head commit and this
run's number.

## 2. Try the run set

Make a run folder, `${TMPDIR:-/tmp}/qa-<repo>-pr<n>-<run>/`. With an empty run set, skip to step 3.
Run `/run-qa` with the run set, this checkout, the run folder, the mode **unattended**, because nobody
answers here, and the **base**: `git merge-base HEAD origin/<baseRefName>`. A failure the last QA comment
lists as older on that same base is older still: `/run-qa` need not try it again.

**Done when** every run-set scenario has a state, with the observed text behind each fail, the
missing thing behind each blocked, and its media. A scenario missing from the results is a bug in
the run.

## 3. Report

Write in this order: the comment goes last, because its verdict is what the software factory
acts on, and it must point at threads that already exist.

1. **Threads.** With any scenario failed, post one review, event `COMMENT`, with one inline
   comment per failed scenario, written so the Fixer can make the failure happen again:
   - a behaviour check: the scenario and its role, its steps, the failing step with expected and
     seen, and its fault patch in a `diff` block when it has one;
   - a render check: the page, then each finding with its state, device, element, what breaks
     and its one fix.

   Anchor it on the changed line most likely responsible, or the first changed line of that file
   when you cannot tell; GitHub takes only lines in the diff. An older failure gets no thread,
   and neither does a blocked scenario: no code change unblocks it.
2. **Checkboxes.** On a `fail` verdict, untick every box: the Fixer pushes next, so no pass
   would hold on the code a human sees. Otherwise tick each scenario that passed this run or
   was carried as passed, and untick every other, then `gh pr edit <n> --body-file <file>`. A
   tick means it passed on this commit, or on one whose diff cannot reach it. Change nothing else
   in the body.
3. **The QA comment.** Write it whole from the template below, as `<run folder>/comment.md`,
   referencing each media file by its path relative to the run folder. Delete the last QA comment
   with `gh api -X DELETE repos/<owner>/<repo>/issues/comments/<id>` when one exists, then post
   the new one from the run folder:
   `gh pr comment <n> --body-file comment.md --attach <file>`, one `--attach` per media file. `gh`
   attaches files only to a comment it creates, so an edit in place would drop the media. Post no
   other comment.

The second line is the run's verdict, from this run's results alone (a carried scenario never
fails):

- `fail` when any scenario failed, and this is run 1 or 2.
- `ended` when any scenario failed on run 3 or later: the failures go to a human.
- `pass` otherwise, blocked scenarios included.

```markdown
<!-- verify-pr:report -->
<!-- verify-pr:verdict <pass, fail or ended> -->
## 🧪 QA: <passed>/<all> scenarios passed — <action>

- ✅ **<scenario>**

  ![<scenario>](./<media file>)
- ❌ **<behaviour scenario>** · step <n>: expected <x>, saw <y> · <link to its thread>

  ![<scenario>, step <n>](./<media file>)
- ❌ **<render scenario>** · <count> findings · <link to its thread>

  ![<state>, <device>: <what breaks>](./<screenshot>)
- 🚧 **<scenario>** · blocked at step <n>: needs <what> · needs you
- ⏩ **<scenario>** · carried from <short sha>: <why the change cannot reach it>

  <its media lines, copied from the last QA comment>

**Older than this change:** <count>, seen on `<base short sha>` too

- <page or scenario>: <what breaks> · <its media>

<sub>QA runs (<n>/3) · Last verified commit: <short sha> · Took <minutes>m</sub>
```

The action is `Ready to merge` on a pass with nothing blocked, `<count> need you` on a pass
with blocked scenarios, `Fix the failing scenarios` on a fail, and `QA ended: a human decides`
on an ended run. List scenarios in the body's order. A carried scenario counts as passed in
`<passed>/<all>`, and keeps its `carried from` commit across runs. A carried blocked scenario keeps
its 🚧 line and adds `· carried from <short sha>`. A scenario that ran with a fault patch ends
its line with `· 🩹 fault patch`. A render scenario
shows the screenshot of each finding; a passed one shows none. The **Older than this change** list is there
only when it holds something: the human decides which of them earns a ticket. Copy a carried
scenario's entries into it from the last QA comment.

**Done when:** the comment carries this run's verdict, and every link in it opens a thread.

## 4. Clean up

`/run-qa` cleans up its sessions and servers. Leave the checkout as it started:
`git reset --hard` and `git clean -fd`.
