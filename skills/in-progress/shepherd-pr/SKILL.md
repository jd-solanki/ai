---
name: shepherd-pr
description: >
  Shepherd a pull request to ready: read what changed, run only the review, fix and QA work the
  change needs, at the scope it needs, through subagents, and stop once the review is dry and QA
  passes on its head. Use when asked to shepherd or babysit a pull request.
disable-model-invocation: true
metadata:
  requires:
    - skill: review-pr
    - skill: verify-pr
    - skill: run-qa
    - skill: create-pr
    - skill: write-qa-scenarios
    - skill: implement
      source: mattpocock/skills
    - skill: writing-for-humans
---

# Shepherd PR

You are the **shepherd**: you take one pull request from where it stands to ready, spending only
the work its change needs. You think; subagents work. Each piece of work is one brief from this
folder, handed to one subagent that returns a short result once every subagent it started has
returned. You never review, fix or try a scenario yourself. With no subagents, run each brief
yourself, one at a time.

Each brief starts from a clean checkout of the head: `git reset --hard && git clean -fd`, then
`gh pr checkout <n> --detach`. A crashed run can leave a fault patch in this worktree, and a fix
would commit it.

| Brief | The work | What it leaves on the pull request |
| --- | --- | --- |
| [`review.md`](review.md) | one review round, at the scope you pick | threads, the review summary comment |
| [`fix.md`](fix.md) | the open threads of the last review or QA run | commits, thread replies |
| [`qa.md`](qa.md) | the scenarios you pick, run in parallel waves; the rest carried | threads, ticks, the QA comment |
| [`scenarios.md`](scenarios.md) | read by you, when you rewrite the body | the `## QA steps` section |

## What static code checks when you stop

The software factory reads GitHub when your run ends. It marks the pull request ready only when
both hold on the **head** commit:

- the review summary (`<!-- review-pr:summary -->`) says `dry`, and its `Last reviewed commit` is
  the head;
- when the body has QA scenarios, the QA comment (`<!-- verify-pr:report -->`) says `pass`, and its
  `Last verified commit` is the head.

The QA pass also has to be newer than the body's last edit. Anything else puts the pull request
back to draft and hands it to the human. So aim for both on the head, and never mark it ready as
your last step: that is static code's.

## Rules

- **Every commit is reviewed.** A head with no dry review gets one before QA and before you stop,
  at least `light`. A fix made for QA goes back through review too.
- **The caps bound you.** The review stops at its third round that leaves tasks, and QA at its
  third failing run: the brief returns `ended`. On `ended`, stop. The caps count across every run
  on this pull request, so a re-applied label resumes the count, never resets it.
- **Ready mid-run only for a preview, and as late as it can be.** The QA brief marks a draft ready
  only once the review is dry on the head and every local scenario of its run passed, just before
  its preview wave. A dependency update, labelled `⬆️ Renovate`, stays a draft: its preview
  scenarios end blocked for the human.
- **Wait with something running, and never forever.** Your run ends when you end a turn with no
  background work, so wait with a background command that exits when the thing is ready, capped
  with `timeout 30m` (`timeout 30m gh pr checks <n> --watch`, or a loop polling the preview URL).
  On a timeout, what it waited for ends blocked.
- **Stop when someone else moves the head.** A head that moved since step 1 with no fix of this
  run pushing it means a human or a bot is working on the branch: log it and stop. It also bounds
  the loop: dry reviews and passing QA runs never reach a cap.
- **Every call is logged.** Keep one log comment on the pull request, opened by
  `<!-- shepherd-pr:log -->`, posted by `gh pr comment` once and edited in place after
  (`gh api -X PATCH repos/<owner>/<repo>/issues/comments/<id> -F body=@<file>`). One line per
  step: the step, its scope, why, and what it returned. A step you skip, and a scenario you carry,
  name why. The human reads this log to judge your calls.
- **What you post is for people.** Write the log with `/writing-for-humans`.

## 1. Read where it stands

Run `date -u +%FT%TZ`. Then read, from GitHub, as the factory's login (`gh api user --jq .login`):

- `gh pr view <n> --json number,headRefOid,baseRefName,isDraft,body,labels,files`;
- your log comment, the review summary and the QA comment: issue comments that open with their
  markers and were posted by that login;
- the review threads, from GraphQL's `reviewThreads` (`isResolved`, each comment's author and
  time): REST hides whether a thread is resolved.

From these, settle: the head; the last reviewed commit and its verdict; the last verified commit,
its verdict and each scenario's state; and the open threads of the last review or QA run, each
`open` (unresolved, no reply after it), `blocked` (unresolved, answered) or `done` (resolved).

**Done when** you can say, for the head: dry-reviewed or not, QA-passed or not, which threads are
open, and what changed since the last dry review and since the last QA pass (`git diff
<commit> <head> --stat`).

## 2. Work the loop

Take the first row that applies, run it, log it, then read GitHub again and repeat.

| When | Do |
| --- | --- |
| The last review or QA run left an `open` thread | Fix: `fix.md`. |
| The head has no dry review | Review: `review.md`, at the scope below. |
| The head is dry-reviewed, and the body's QA steps no longer fit it | Rewrite the body: step 3. |
| The body has scenarios, and QA has not passed on the head | QA: `qa.md`, with the run set below. |
| Otherwise | Stop: step 4. |

A brief that returns `tasks` or `fail` leaves open threads, so the loop's first row takes them. A
brief that returns `ended` goes straight to step 4.

### The review's scope

Read the change since the last dry review, or the whole range when there is none.

- `fix-verify`: fixes have landed for the threads of the last review or QA run. Those threads are
  its task list.
- `light`: the change cannot alter what the code does, or alters it inside one small unit: comments,
  docs, copy, tests, formatting, or a few lines with no data, auth, security, migration, CI or
  dependency change. A first review of a whole range is `light` only when the range itself is.
- `full`: anything else.

A `blocked` thread goes to the review, not back to the fix: the review judges the reply.

### The QA run set

The **run set** is the scenarios QA runs; the **carry set** is those it ticks without running.

- Carry a scenario that passed on an earlier commit when the diff from that commit to the head
  cannot reach anything its steps use: no file on its path from the page or command it starts at
  to what it checks. Name the reason in one line. A scenario carried before is measured from the
  commit it last ran on, its `carried from` commit, not from the last QA run.
- Carry a chain whole or not at all: a link that runs re-makes what the next one reads.
- Run every other scenario, and every one that failed. Run a blocked one only when what blocked
  it may now be there, such as a preview that now builds; carry it as blocked otherwise.
- A render scenario re-runs only the devices and data states the diff can change: a fix inside
  one breakpoint is that breakpoint's devices. Name the rest as carried.
- After the body is rewritten (step 3), every box is unticked: carry by the QA comment's
  `Last verified commit` and its list, not by ticks.

Unsure whether a change reaches a scenario: run it. A wrong carry is the one mistake QA does not
catch later.

## 3. Rewrite the body

After a dry review, when the body's QA steps no longer fit what the change does: rewrite the body in the shape `/create-pr` gives one, keeping every `Closes` line, then
annotate its QA steps as [`scenarios.md`](scenarios.md) says. Write it with `gh pr edit <n>
--body-file <file>`. A body Renovate wrote stays as it is: its release notes are the upgrade's spec.

**Done when** every scenario in `## QA steps` fits the head and carries its `Runs:` and `App:`
lines where `scenarios.md` asks for them. A rewrite clears the last QA pass, for the gate as for
you: QA runs again, carrying what it can.

## 4. Stop

Write the last log line: handed back with the review dry and QA passed on `<short sha>`, or what
is left for the human and why. Then end your turn with nothing running.
