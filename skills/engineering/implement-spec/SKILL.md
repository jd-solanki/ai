---
name: implement-spec
description: Deliver a spec filed by /create-spec. Its AFK issues are built in parallel on the spec branch, reviewed, and opened as one draft pull request.
argument-hint: "[the spec's issue URL or number]"
disable-model-invocation: true
metadata:
  credits:
    skill: implement-spec
    author: Matt Pocock
    url: "https://github.com/mattpocock/skills/blob/main/skills/engineering/implement-spec/SKILL.md"
    ref: 24fe0ef7737efae15c87225755e9f6f5965e4888
  requires:
    - skill: code-review
    - skill: create-pr
    - skill: create-spec
    - skill: tdd
---

# Implement Spec

The sister of `/create-spec`. That skill files a spec; this one delivers it, as one draft
pull request from the **spec branch**.

You run **AFK**: nobody answers a question, so ask none in the chat.

- A question that **stops a sub-issue** becomes a HITL issue (see **A stop for a human**), and the
  run carries on with whatever does not wait on it.
- **Any other choice is yours.** Take the answer that serves the product's user best inside the
  spec's decisions, have the sub-issue that owns the code build it, or the next one to land when
  that one has landed, and record it under `Decisions:`.
- A choice that needs a landed sub-issue's locked test changed, or that failed its first try, stays
  unbuilt. It goes to the ledger's **For the pull request**, with its options and your pick.

You are the **lead**, with four jobs: plan, brief, route, and escalate to a human.
Subagents write the code, write the tests and judge the work, and a script lands it. You read
the status fields of their files and the few lines they return; a diff or a full report stays in
the run folder. A lead that also builds and judges stops planning and calls the work done early.

## Words

- **Spec**: the issue labelled `issue:spec`. Its **sub-issues** are its native GitHub
  children, `issue:AFK` for an agent and `issue:HITL` for a human, each blocked by the
  siblings it waits on. A spec with no AFK sub-issue is its own AFK issue, blocked by
  every HITL sub-issue it has.
- **Spec branch**: `spec/<n>`, `<n>` being the spec's number. The pull request comes
  from it.
- **Done set**: the sub-issues that count as done. An AFK issue is done when a commit on
  the spec branch, and not on the default branch, has a message ending in
  `Closes <owner>/<repo>#<its number>`. A HITL issue is done when it carries `issue:HITL-done`. Open or
  closed state never counts: only the merge closes an issue.
- **Frontier**: the sub-issues outside the done set whose blockers are all inside it.
- **Run folder**: `${XDG_CACHE_HOME:-$HOME/.cache}/implement-spec/<owner>-<repo>/spec-<n>/`,
  outside the repo, so it outlives a crashed session. Every worker writes its result there
  and returns a few lines naming the file.
- **Ledger**: `ledger.md` in the run folder, your memory. You rewrite it whole after every
  event.
- **Locked tests**: the acceptance tests a shape writer commits before the build starts,
  in files of their own. No one else edits them.

## Steps

### 1. Take the spec branch

It exists on the remote when `/create-spec` pushed records: switch to it. Otherwise cut
it from the default branch.

**Done when:** `HEAD` is the spec branch, level with the remote's copy when there is one.

### 2. Read the graph

Read the spec and every sub-issue: its body, its `issue:` label, and its blockers.
Blockers are native GitHub dependencies, `blockedBy` in `gh issue view --json`, never
text in a body. Then read the done set off the spec branch's commits and the labels.

A run that was started again resumes here. The `Closes` commits are the truth for the done
set; the ledger, when the run folder holds one, carries the rest: tries, verdicts, failed
approaches, open HITL issues. Where the two disagree, the commits win.

**Done when:** every sub-issue is AFK or HITL, has its blockers listed, and is in or out
of the done set.

### 3. Open the run

Write two files in the run folder, once per run:

- **`rules.md`**, what every worker obeys: the repo's check commands, its commit
  convention, the spec's Words and Shared names by heading, the locked-test rule, and the
  report shape below.
- **`ledger.md`**:

```markdown
# Ledger: spec #<n>

Rewritten after every event. On conflict, `Closes` commits on spec/<n> win.

## Facts and decisions

- <a decision from the spec or a HITL answer, with its source>

## Sub-issues

| # | State | Try | Shape | Branch | Verdict |
| --- | --- | --- | --- | --- | --- |
| <i> | <waiting, shaping, building, verifying, landed, escalated> | <1 or 2> | shape-<i>.md | <branch> | <pass, or fail: the finding> |

## Failed approaches

- <i>, try <t>: <what was tried, why it failed>

## Collisions

- <i> and <j> both touch <file or name>: <the order, or the fixed name>

## For the pull request

- <an open choice, its options and your pick; a known limit; an Owner step>
```

**Done when:** both files exist, and the ledger lists every sub-issue in its state.

### 4. Work the frontier

**Briefs.** Each brief meets the bar of `/create-spec`'s sub-issue: the goal, what to read
first, the edges, the checks, and what to return. The sub-issue, its shape and `rules.md`
carry most of it, so a brief names those files and adds the role's job and its return.

Each AFK issue on the frontier runs this pipeline, all of them at once, each in the
background on its own branch, `spec-<n>-<i>`. **The spec is its own AFK issue** runs
the same pipeline, with the spec as its sub-issue and its `V` checks as the criteria.

**Worktrees.** Start each subagent in a worktree your harness makes for it, or in one you cut
where it makes none: a harness can refuse a subagent's writes outside the folder it started in,
so one that cuts its own cannot work there. A worker first switches to the branch, which the
shape writer makes from the spec branch's tip. It ends with all its work committed and
`git switch --detach`, so the next worker can take the branch.

1. **Shape writer**, at high effort. It makes the branch and
   reads `git log` on the spec branch first: each landing commit's handoff note. It reads
   the sub-issue, the spec items the sub-issue owns, and the code, then writes
   `shape-<i>.md`: every place the change reaches (the code it changes, its callers,
   tests, fixtures, config and exports) as `file:line-range`; the shared names it adds or
   uses; the states and limits; the unhappy paths; and one acceptance test per criterion.
   Where the sub-issue lacks a section of `/create-spec`'s template, the shape fills it
   from the spec. It then writes those tests, sees each one fail, and commits them alone as
   the locked tests. The shape's front matter carries `tests_commit` and `locked`, the
   test files.
2. **You check the shape** against the sub-issue: each criterion has a test, and each
   shared name matches the spec's. Two shapes that touch one file or one name are a
   **collision**: start the second after the first lands, and record the order.
3. **Implementer**, on the same branch. It reads `rules.md`, `git log` and the shape,
   builds the issue with `/tdd`, merges the spec branch's tip into its branch with the
   repo's checks passing, and writes `report-<i>.md` and the **handoff note**, `body-<i>.txt`. The
   locked tests stay as committed: an implementer that believes one is wrong reports `blocked`
   with why.
4. **Verifier**, a fresh subagent at high effort that built nothing. It reads the
   sub-issue, the shape, the report and the branch. It runs the repo's checks itself, and
   confirms the locked tests ran and passed, not skipped. It grades each acceptance criterion and
   each unhappy path one by one, flags any weakened assertion elsewhere in the diff, and
   flags any change outside the sub-issue's scope. A finding that fails nothing, yet users will
   meet often, it names with the smallest fix it sees. It writes `verdict-<i>.md`, over the last
   try's.
5. **Land it** yourself, on a `pass`, one landing at a time, from the spec branch's worktree and in
   the background, because the repo's commit hooks can take minutes:

   ```sh
   node <this skill's folder>/scripts/land.mjs <run folder> <i> <branch>
   ```

   It squashes the branch into one pushed commit: the sub-issue's title, the handoff note, and
   `Closes <owner>/<repo>#<i>`, the done marker. Or it leaves the spec branch as it was and prints
   why. On **conflicts**, the implementer merges the spec branch's tip again and a fresh verifier
   checks the result, which is not a try. **A locked test changed** counts as a `fail` verdict.

The handoff note is the commit's body as it will read, and nothing else:

```text
<one or two sentences: what this gives, and to whom>

Decisions: <each choice the spec left open, and why>

Deviations from the spec: <each, with its D or V ID and why; or none>

Failed approaches: <what was tried and dropped, and why; or none>
```

The report and the verdict open on front matter, which is all you read:

```yaml
# report-<i>.md
status: done | blocked
checks: <each command and its exit code>
question: <for blocked: what a human decides>
# verdict-<i>.md
verdict: pass | fail
tree: <`git rev-parse HEAD^{tree}` of the commit judged>
findings: <one line each>
```

**Every loop has a limit.** A `fail` verdict resumes the same implementer once, with the
verdict file. A second `fail`, or a `blocked` report, goes to **A stop for a human**; the
branch stays. Record each try and its failed approach in the ledger.

Every landing moves the frontier. Read it again and start what became ready.

**Done when:** the frontier is empty, or it holds only HITL issues and no worker is
running.

### 5. Review

Skip to **A stop for a human** when HITL issues are left.

Run `/code-review` on the spec branch, against the default branch, once. One implementer
fixes what it finds, in one fix round. A review fix is its own commit, with a Conventional
Commit subject naming the fix and no `Closes` footer. Then one fresh subagent re-checks
only the fixed findings, and runs the repo's checks. A finding still open after the
re-check goes in the pull request body.

**Done when:** every finding is fixed, answered, or listed for the pull request, the repo's
checks pass, and the spec branch is pushed.

### 6. Open the draft

Open the pull request with `/create-pr`. Its title is the spec's title, and its body
carries `Closes <owner>/<repo>#<n>` for the spec. The body lists every deviation from the
spec, gathered from the landing commits' handoff notes, so a reviewer tells a decided
deviation from a defect. It carries the ledger's **For the pull request** too. It stays a draft.

Then remove every worker worktree and branch.

**Done when:** the draft's link is in your last message.

## A stop for a human

File a HITL issue when an implementer reports `blocked`, when a verifier fails a branch
twice, when a decision recorded in project context has to change, or when a line of the
spec is wrong:

```bash
gh issue create --parent <spec> --label issue:HITL --blocking <the sub-issues that wait on it> \
  --title "<what the human decides or does>" --body-file <hitl.md>
```

Its body says what the human does, names the kept branch and the verdict when there is one,
and ends: "Apply `issue:HITL-done` when finished." An issue that blocks the spec itself
drops `--blocking`. Once it is done, its sub-issue starts again from the kept branch, at
try 1.

Carry on with the rest of the frontier. When only HITL issues are left, comment on the
spec: each open HITL issue, and that the run resumes once each carries `issue:HITL-done`
and the spec is started again. Mention whoever started the run, when you were told who.
Then stop, with no review and no pull request.
