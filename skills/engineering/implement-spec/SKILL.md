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
    - skill: capture-media
    - skill: code-review
    - skill: create-pr
    - skill: create-spec
    - skill: tdd
    - skill: write-qa-scenarios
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
- A choice that failed its first try stays unbuilt. It goes to the ledger's **For the pull
  request**, with its options and your pick.

You are the **lead**, with four jobs: plan, brief, route, and escalate to a human. Subagents write
the code and judge it, and scripts do what has one right answer. You read the status fields of
their files and the few lines they return; a diff or a full report stays in the run folder. A lead
that also builds and judges stops planning and calls the work done early.

## Words

- **Spec**: the issue labelled `issue:spec`. Its **sub-issues** are its native GitHub
  children, `issue:AFK` for an agent and `issue:HITL` for a human, each blocked by the
  siblings it waits on. A spec with no AFK sub-issue is its own AFK issue, blocked by
  every HITL sub-issue it has.
- **Brief**: the body of a sub-issue, by `/create-spec`'s template. It is **thin** when it lacks a
  section of that template.
- **Spec branch**: `spec/<n>`, `<n>` being the spec's number. The pull request comes
  from it.
- **Done set**: the sub-issues that count as done. An AFK issue is done when a commit on
  the spec branch, and not on the default branch, has a message ending in
  `Closes <owner>/<repo>#<its number>`. A HITL issue is done when it carries `issue:HITL-done`. Open or
  closed state never counts: only the merge closes an issue.
- **Frontier**: the sub-issues outside the done set whose blockers are all inside it.
- **Run folder**: outside the repo, so it outlives a crashed session. `run.mjs` makes it and prints
  its path. Every worker writes its result there and returns a few lines naming the file.
- **Ledger**: `ledger.md` in the run folder, your memory of what git and the labels do not hold.
- **Gate**: the repo's full checks, run by `gate.mjs`. It runs once for each git tree and keeps the
  result, so the builder's run is the proof that the verifier reads and the landing relies on.
- **Locked tests**: the acceptance tests of a landed sub-issue, listed in its commit. A later
  sub-issue changes one only when its brief takes away what the test asserts, and the verifier
  names it.

## Scripts

In `scripts/` beside this file. Each prints its usage and writes into the run folder.

| Script | Does |
| --- | --- |
| `run.mjs` | opens the run, prints the frontier, keeps states, notes and times |
| `gate.mjs` | runs the full checks once for a tree, one run at a time on the machine |
| `break.mjs` | puts faults into the code, one at a time, and says which the tests miss |
| `land.mjs` | lands a verified branch on the spec branch as one pushed commit |

## Steps

### 1. Take the spec branch

It exists on the remote when `/create-spec` pushed records: switch to it. While it holds no AFK
issue's commit, merge the default branch into it and push, since the specs this one builds on have
merged after it was cut. Otherwise cut it from the default branch.

**Done when:** `HEAD` is the spec branch, level with the remote's copy when there is one.

### 2. Open the run

```sh
node <this skill's folder>/scripts/run.mjs <spec> open
```

It saves the spec and each brief under `issues/`, and prints every sub-issue with its state, its
blockers and what its brief lacks. A run that was started again resumes here: the commits and
labels tell the done set, the ledger tells the rest, and the commits win.

It refuses a spec whose blockers are not met, and prints each one: an issue still open, or a spec
closed with no merged pull request. Comment on the spec with those lines, and that the run starts
once each has merged, or its blocked-by link is removed because this spec no longer needs it, and
the spec is started again. Mention whoever started the run, when you were told who. Then stop.

Then write `rules.md` in the run folder, with only what a worker cannot find in the repo's own
files: the run folder, the spec branch, the gate command, how to reach the running app as each role,
and traps of this machine. A line that a worker needed and lacked joins it during the run.

**Done when:** every sub-issue is printed, and `rules.md` holds the gate command.

### 3. Read the spec once, as a whole

One subagent at high effort, once per run. It builds nothing. It reads the spec, every open brief
and the code they name, and writes `preflight.md`:

- each place where the spec contradicts itself, a brief, or the code, with its pick;
- each **collision**: two briefs that rewrite the same part of a file or use one name differently,
  and which goes first. Two that touch different parts of one file are none: whoever lands second
  merges;
- for each brief, the places outside its own modules that it reaches, and its **early part**: what
  shares no code with its blockers, by file.

Take each pick into the ledger with `run.mjs <spec> note`. A thin brief gets a **shape** first: a
subagent fills the missing sections from the spec into `shape-<i>.md`, with no tests and no code.

**Done when:** each contradiction has a pick or a HITL issue, and each thin brief has its shape.

### 4. Work the frontier

Each AFK issue on the frontier runs this pipeline, all of them at once but for collisions, each in
the background on its own branch, `spec-<n>-<i>`. Set each change of state with `run.mjs`. A blocked
issue with an early part starts that part now, on its own branch, and the builder goes on from there
once the blockers have landed. It is verified and landed whole.

Start each worker in a worktree your harness makes for it, or in one you cut where it makes none: a
harness can refuse a subagent's writes outside the folder it started in.

A worker's prompt names its role and sub-issue, `workers.md` beside this file, `rules.md`, and the
worst that could go wrong in this sub-issue, in one sentence. Add only what those files and
`run.mjs <spec> notes <i>` do not hold.

1. **Builder.** It lists the hard cases, writes the acceptance tests first, builds, runs the QA
   scenarios, and gates the committed branch. A `blocked` report goes to **A stop for a human**.
2. **Verifier**, at high effort, a subagent that built nothing. It proves that the tests can fail,
   replays the QA flows, attacks the hard cases, and grades each criterion. The verdict is `fail`
   only for what its section names; every smaller finding goes to the ledger's **Fix round**.
3. **On `fail`**, resume the same builder with the verdict file, then the **same verifier**: it
   judges what changed since its verdict, and its earlier grades stand for the rest.
4. **On `pass`, land it** yourself, one at a time, from the spec branch's worktree and in the
   background, because the repo's commit hooks can take minutes:

   ```sh
   node <this skill's folder>/scripts/land.mjs <run folder> <i> <branch>
   ```

   It squashes the branch into one pushed commit: the sub-issue's title, the handoff note, the
   locked tests, and `Closes <owner>/<repo>#<i>`, the done marker. Or it leaves the spec branch as
   it was and prints why. On **conflicts**, the builder merges the spec branch's tip and gates it, and
   the same verifier judges the merge, which is not a try.

**Two tries**, then **A stop for a human**. One more try is yours to grant when the verdict carries
a cure that the verifier has tried, and no decision is open. Record it for the pull request. When
each verdict finds one more case of the same cause, another patch is the wrong answer: brief a new
builder on the cause, with the one rule that the code has to hold and a property test that holds it.

Every landing moves the frontier. Read it again and start what became ready.

**Done when:** the frontier is empty, or it holds only HITL issues and no worker is
running.

### 5. Review, and one fix round

Skip to **A stop for a human** when HITL issues are left.

Run `/code-review` on the spec branch, against the default branch, once. Then one builder fixes
what it finds together with every line of the ledger's **Fix round**, in one round. A fix is its own
commit, with a Conventional Commit subject naming the fix and no `Closes` footer. One fresh subagent
re-checks only the fixed findings and reads the gate of the result. A finding still open after that
goes in the pull request body.

**Done when:** every finding and every line of the fix round is fixed, answered, or listed for the
pull request, the gate is green, and the spec branch is pushed.

### 6. Open the draft

Open the pull request with `/create-pr`. Its title is the spec's title, and its body
carries `Closes <owner>/<repo>#<n>` for the spec. The body lists every deviation from the
spec, gathered from the landing commits' handoff notes, so a reviewer tells a decided
deviation from a defect. It carries the ledger's **For the pull request** too. It stays a draft.

Then remove every worker worktree and branch.

**Done when:** the draft's link is in your last message, with the output of `run.mjs <spec> times`.

## A stop for a human

File a HITL issue when a builder reports `blocked`, when a branch has used its tries, when a
decision recorded in project context has to change, or when a line of the spec is wrong and no
one mend follows from the spec's own decisions:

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
