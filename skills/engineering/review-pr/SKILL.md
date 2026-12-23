---
name: review-pr
description: >
  Review a PR or branch: parallel dimension reviewers raise candidates, an investigator proves or
  kills each defect, and the round ends in a task list an implementer works. A later round
  fix-verifies the fixes made for an earlier one. On a pull request it posts each task as a review
  thread and keeps one scored summary comment. Use when the user asks to review a PR or a branch,
  or to verify the fixes for a review.
disable-model-invocation: true
metadata:
  requires:
    - skill: ponytail-review
      source: DietrichGebert/ponytail
    - skill: write-qa-scenarios
    - skill: writing-for-humans
---

A first round runs **probe → raise → prove** and ends in a task list. It never edits the code:
whoever implements works the list. A later round, after fixes land, is **fix-verify** alone.
Handed the task list of an earlier round, run a later round. Handed none, run a first round.

You are the carrier. You probe, pick the dimensions, start the reviewing subagents on the briefs
`review.mjs` writes, and write the report. The scripts beside this file do the bookkeeping: spend
your turns on judgement, and run the script where one covers the step.

## Tuning

What a new model or machine can change. Change one at a time, and prove it on a past review.

| Setting | Value | Why |
| --- | --- | --- |
| Subagents at once | 10 | with 46 at once on a 12-core machine, a sandbox install took 145 seconds in place of 3 |
| Subagent model | your own | a smaller model at medium effort missed every minor its dimension found at high |
| Subagent effort | high, where your harness lets you set it | the same test |
| Your own effort | high | you write the tasks and the score, and nobody checks them before the implementer works them |

## What each stage is for

- **Probe** writes the range and the checks down once. Without it every agent re-runs the same
  diff and the same check scripts.
- **Raise** goes wide through narrow agents. One agent covering ten dimensions samples each of
  them; ten agents covering one dimension each close theirs. A lens lists candidates and proves
  none of them, which is what keeps it short.
- **Prove** stands between a plausible candidate and the implementer. An investigator that did not
  raise the candidate proves it or kills it, and starts the moment its lens returns. Roughly a
  quarter of what a competent reviewer reports does not survive contact with the code.
- **Judge** sees the confirmed findings together, when two or more are left. Judging a finding in
  isolation cannot see the two that only look wrong beside each other.
- **Task list** hands what survived to the implementer, specified or not at all, because the
  implementer is the agent with the least review behind it.
- **Fix-verify** reads what the fixer wrote. New code and new prose enter the range at the moment
  no reviewer is left to read them, and that is where the next round's findings come from.

## Rounds

1. **Probe once per PR, not per round.** Its artifact is the only place environment facts are
   derived. Every agent reads it.
2. **Pin the range.** `git diff <merge-base>` — no second ref, so uncommitted fixes stay in
   scope. Pin the spec too: a reviewer with no spec reports style. On a pull request `round.mjs
   begin` pins both.
3. **Hand the subagents paths, not text, and take paths back.** `args.json` names the probe, the
   range and the spec, and each brief and each answer is a file. `review.mjs` routes candidates
   between subagents; read `result.json` once, when the round is assembled.
4. **Grep every Anchor before you report it.** `grep -nF` each returned finding's `anchor` against
   the file it names: confirmed, uncertain and deferred alike. A miss drops the finding. Say in
   your report which findings died here: a paraphrased quote and an invented one look identical
   from where you sit.
5. **Hold the severity gate: a defect earns a round, a nitpick rides along.** Blocker, major and
   minor are defects. An investigator proves each, and a confirmed minor is a task beside the
   majors, fixed in the same push. A nitpick is polish: nothing breaks if it stays. In a round
   that hands a defect task to an implementer, each nitpick is a task too, unproved: fix-verify
   reads its fix. In any other round, batch nitpicks under `Nitpicks` and let the human raise one
   by id. A raised nitpick is proved in the next round before it becomes a task.
6. **An uncertain finding is not a task.** Carry it under `Unproven` with what its investigator
   could not show — never silently. The human decides.
7. **Name what went unchecked, once.** Each `accepted_risk` marked `serious`, each
   `uncovered_files` entry and each `not_reviewed` agent gets a line in your report; the other
   risks stay in the saved round. Lines naming one surface fold into one. No agent chases them,
   so the human decides which one earns a dimension of its own. An agent that died reviewed
   nothing: its dimension is not reviewed, never clean.
8. **A round ends in its report, saved.** A first round's is the task list. A fix-verify round's
   is dry, or a new task list. Step 5 saves either.

You never edit the code under review. The implementer is someone else: an agent working the task
list, or the human.

## On a pull request

A pull request holds the review, so nothing has to survive in a session. A branch with no pull
request skips this section: its report stays in the session.

Write every thread, reply and summary comment with `/writing-for-humans`: a person reads them.

- **Check out the head, detached**: `gh pr checkout <n> --detach`. The range is read from the
  working tree, a review commits nothing, and the branch may be checked out in another worktree.
- **`round.mjs begin` opens the round and `round.mjs finish` closes it.** Between them you judge.
  `finish` posts the threads, the replies and the summary comment from your `report.json`: every
  write to GitHub is its.
- **Each task is a review thread** on its Anchor line, holding the Problem and the task. The
  implementer works the threads and resolves each one it fixes. The review is a `COMMENT`: it
  informs, and a human decides the merge.
- **One summary comment, edited in place every round**, is the record: `begin` reads the round's
  number, its base commit and its tasks off it. No summary comment means a first round. A later
  round's tasks are our threads the comment does not hold as done, a QA run's included.
- **`finish` derives the round's verdict**, which the software factory reads to pick who acts next:
  `dry` when no task and no Unproven finding is open and every check is green, a first round
  included; `tasks` when it leaves tasks for an implementer; `ended` when what is left goes to a
  human, because this was the last round or only Unproven findings are open. An Unproven finding
  stays open until a human's comment on the pull request settles it: `begin` prints the comments made
  since the last review.
- **A thread's state is the implementer's report.** Resolved claims `done`. Unresolved with a
  reply claims `blocked`. Unresolved and silent is open. A human's reply that declines the task
  makes it `declined`, in any thread state: the human's call closes it unfixed. A nitpick task the
  implementer answers without fixing is `declined` too, so a skipped nitpick never holds the
  review open.
- **An Unproven finding ends in a decision.** A human settles each one at the pull request, from
  its last four lines in the summary:

  ```markdown
  **If real:** <what breaks, and for whom>
  **Not shown:** <what its investigator could not show>
  **Fix:** <the edit, and what it could break>
  **Recommendation:** <build or drop> — <the one reason>
  ```

  Recommend `build` when the fix is right whether or not the finding is real, and `drop`
  otherwise, naming what would make it worth building.
- **The third round is the last.** A third round that leaves tasks ends the review: the tasks go
  to a human, not to an implementer. Every later round ends the same way. Rounds that do not
  converge spend budget with nobody watching.

### report.json

What `finish` reads, in the scratchpad. It keeps every item of earlier rounds in its place, and
lists by its title each nitpick and killed candidate of `result.json` you did not name. It checks the
whole report before it posts anything, and names each gap: fix the report and call it again.

| Field | Holds |
| --- | --- |
| `score`, `reason` | the score, and its one line of reason |
| `tasks` | each new task: `{ id, severity, file, line, title, body }`. `title` is the Problem in a line, for the summary. `body` is the thread below its heading, which `finish` writes |
| `replies` | in a later round, by task id: what is still wrong, for each task that came back `broken` or `open`. `finish` replies on its thread and reopens it |
| `declined` | the ids of tasks closed unfixed |
| `titles` | by id, a QA thread's Problem in a line, where its heading does not say it |
| `unproven`, `nitpicks`, `killed`, `died`, `unchecked` | lines to add to that section, each opening with the finding's id in backticks when it has one. An Unproven line carries its four decision lines, indented |
| `settled` | a piece of text from each earlier Unproven, Nitpicks or Unchecked line now settled, to take the line out |
| `checks` | why a failing check does not count, when the round is dry all the same |
| `round` | fields to add to the saved `round.json`, when whoever started you asks for them |
| `transcripts` | the folder your harness keeps this session's transcript in, when it shows one; in Core Loop, this chat's id |

A finding you fold into another is named in that task's `body`, in backticks.

## Step 1 — Probe

On a pull request, from its checkout:

```sh
node <this folder>/round.mjs begin <PR number> --check '<check script>' --check '<check script>'
```

It prints the round, its tasks and the scratchpad, and writes `spec.md` (the pull request's body, the
issues it closes and their sub-issues), `args.json` and the probe. For a branch with no pull request,
take the time, `date -u +%FT%TZ`, pin its spec by hand, and run the probe alone:

```sh
node <this folder>/probe.mjs --repo <working tree> --scratch <scratchpad> --base <merge-base> \
  --check '<check script>' --check '<check script>'
```

The scratchpad is `${XDG_CACHE_HOME:-$HOME/.cache}/review-pr/<owner>-<repo>/<PR number or branch>/`.
One per pull request, so a later round finds the probe. It sits on the repository's filesystem, so
a sandbox's install hard-links from the package store the repository already fills; on another
filesystem, such as a RAM-backed `/tmp`, every sandbox is a full copy.

Pass each check script the root `package.json` runs as its own `--check`. The script returns at
once, and the checks run on in the background: the reviewers start before they finish. The probe is
facts only. It:

- writes `range.diff` and `probe.md`: every file in the range, untracked ones included, the
  command that builds an agent its own sandbox, whether the range has a rendered surface,
  and the files that import each dependency the range bumps;
- deletes every `[scratchpad]/sandbox-*` an earlier round left;
- installs dependencies when the tree has none, then runs each check once, in the repository,
  appending its exit code and time to `checks.md` as it lands. This is the one run of the checks
  until fix-verify.

A rendered-surface hit means the review gets a Rendered surface dimension, and `probe.md` records
it so nobody reopens it. The importers of a bumped dependency go to a lens from the start; a
consumer nobody listed is found late, by an agent everyone then waits for. Add to `probe.md` what
only judgement settles: a check script you left out and why, a service no agent may start, an
environment variable the sandbox command and every command in a sandbox needs.

## Step 2 — Pick the dimensions

A dimension is a class of failure, not a file. Take every dimension below that the range touches,
and add what the range needs. Dimensions run side by side, so one more costs no wall-clock, and
one left out is a class nobody read. Leave one out only when the range holds nothing of its kind.

| Dimension | Kind | Covers |
| --- | --- | --- |
| Data and state safety | lens | what can move, corrupt, or mix persistent state and secrets |
| Logic and edge cases | lens | branches, loops, boundaries, failure modes, races, and each unhappy path in `/write-qa-scenarios`'s `unhappy-paths.md` the range can break |
| Interface and contract | lens | callers, signatures, config surfaces, back-compat |
| Build and CI | lens | pipelines, matrices, shell in job steps, injection through interpolation |
| Rendered surface | lens | only when the probe found a rendered surface |
| Tests | specialist | what each new or changed test holds, and the change it would let through; every weakened assertion, and every edit to a locked test, a path a landing commit lists under `Locked tests:` |
| Acceptance criteria | specialist | only when the spec has sub-issues: each sub-issue's acceptance criteria, one by one, as met, unmet, or met only through a weakened test |
| Docs and runbooks | specialist | every command and every claim in every doc the range touches |
| Project-context conformance | specialist | fences land line-exact; domain rules match the code; SSOT |
| Deletion | specialist | what the change makes dead and did not remove |

A **lens** hunts defects. It raises candidates and proves none: an investigator proves each
blocker and major. A **specialist** checks the range against something written down — a doc, a
rule, the code's own duplication — and finishes its own findings, sites and fix included. A
dimension you add is a lens whenever a blocker could hide in it.

**Dimension add-ons.** Pass as that dimension's `addon`, verbatim:

- *Project-context conformance*: `Every fence in /project-context names a file:symbol. Open each one
  and confirm it lands on what the fence describes. An edit in this range that renames, moves or
  deletes a cited symbol is a candidate.`
- *Deletion*: `Invoke /ponytail-review and obey its triage gate. Name what to cut and what
  replaces it.`
- *Rendered surface*, with `"budget": 60`: `Load the page, drive it, report what you saw. Stacking
  context, focus order, accessible names and anything that streams are invisible to a source read.
  The run skill launches the app and Playwright CLI drives it. Start a fresh server; a server
  another agent left running serves stale routes. Run each flow once.`

## Step 3 — Run the round

Start the moment the probe returns: a carrier that waits for the checks holds every reviewer for
minutes they would have spent reading. Add the dimensions to `[scratchpad]/args.json`:

```json
"dimensions": [
  { "key": "logic", "name": "Logic and edge cases", "covers": "<its Covers cell>", "kind": "lens" }
]
```

`begin` wrote the rest. For a branch, write it too: `repo` (the absolute path of the working tree),
`scratch`, `spec` (the pinned spec's path), and `files` (every file in the range, spelled as the probe
lists it).

A `key` is short, lowercase and unique: it prefixes that dimension's finding ids, so `logic1`.

`review.mjs`, beside this file, writes the briefs and joins the answers. Every call is
`node <this folder>/review.mjs <call> [scratchpad]/args.json <label>`, and prints the paths of the
briefs it wrote. A brief's label is its file name. Start one subagent per brief and tell it only:
"Read `<the brief's path>` and do what it says." Each saves its own answer and returns one line.

Keep a queue: run as many subagents as **Tuning** allows, and start the next brief the moment one
returns.

1. **Raise.** Call `start`, once per round: it clears the last round's answers and writes one brief
   per dimension.
2. **Prove.** The moment a raiser returns, call `prove` with its label, and queue the briefs it
   prints: one investigator per candidate, nitpicks left out.
3. **Assemble.** Once every investigator has returned, call `assemble`. It writes
   `[scratchpad]/result.json` and names every subagent that saved no valid answer. Start each of
   those once more on its brief, then assemble again. One that fails twice stays under
   `not_reviewed`: its dimension is not reviewed, and an investigator's candidate is `uncertain`.
4. **Judge.** With two or more findings confirmed, `assemble` prints a judge's brief: start it last,
   then assemble again.

| Field | Holds | You |
| --- | --- | --- |
| `confirmed` | defects an investigator proved | write a task for each |
| `uncertain` | defects neither proved nor killed | report under `Unproven` |
| `killed` | candidates refuted, each with its reason | list by id, so a wrong kill can be caught |
| `deferred` | nitpicks; `verified` only where an investigator happened to confirm one | task or `Nitpicks`, as rule 5 says |
| `judged` | a score, merges and conflicts per confirmed finding; present for two or more | apply below |
| `accepted_risk`, `uncovered_files`, `not_reviewed` | surfaces, range files and agents nothing covered | name each in the report |

## Step 4 — Task list

Where `judged` is present, drop a finding scored 0, fold each `merged_with` into the finding that
names it, and keep the worst severity of the merged set. Step 3 folds nothing itself: two
candidates on one line can be two defects. Where two nitpicks describe one thing, list it once under
both ids.

Turn the confirmed findings, and the nitpicks rule 5 lets ride along, into a numbered task list:
one task per finding, each carrying the file, the exact edit, and how to tell it worked. A task you
cannot write that concretely is a finding that is not ready — report it under `Unproven`, or a
nitpick under `Nitpicks`. The list is the deliverable of your
judging. The implementer works it rather than rebuilding it, and that is what lets them work at
medium effort: a soft finding handed to a reasoning implementer becomes a fix nobody specified.

```text
N. <id> — <file:line> — <the exact edit> — <how to tell it worked>
```

Where a finding's `sites` lists more places than its `fix` names, the task names them all. Where
two tasks touch one site, say so and name which wins. Ask the implementer to report each task
`done` or `blocked`, with one line on why: fix-verify reads that report.

Score the range `N/10` as it stands when the round ends: how ready it is to merge. Weigh the
severity and number of the confirmed findings, the complexity of the change, and how well it fits
the codebase's patterns. A confirmed blocker caps the score at 5, a major at 7 and a minor at 9, so
across rounds the score climbs only as the task list empties. Give the score one line of reason:
what holds it below 10. A 10 has none.
Every round scores again. The score informs; only the task list asks for work.

| Score | Meaning |
| --- | --- |
| 10/10 | Production ready |
| 8-9/10 | Minor polish needed |
| 6-7/10 | Implementation issues |
| 4-5/10 | Significant bugs |
| 0-3/10 | Critical problems |

Your report is the score, the task list, `Unproven`, the `Nitpicks`, the killed candidates,
the findings that died at the Anchor grep, and every line rule 7 asks for.

## Step 5 — Save the round

Every round, first or later, ends saved in the review data folder on this machine:
`${XDG_DATA_HOME:-$HOME/.local/share}/review-pr/rounds/<owner>-<repo>/<PR number or branch>/round-<n>/`.
The data stays local and outlives the session; the skill is tuned from it.

On a pull request, write `report.json` and run `node <this folder>/round.mjs finish <PR number>` from
the checkout. It posts the round, saves it and deletes the sandboxes. **Done when** it prints the
verdict and the summary comment's address.

For a branch, save by hand `report.md` (your report), `result.json`, `args.json` and `round.json`, then
delete `[scratchpad]/sandbox-*`:

```json
{
  "repo": "<owner/repo>", "target": "<branch>", "round": 1, "head": "<sha reviewed>",
  "base": "<merge-base, or the last review's commit>", "started": "<UTC>", "ended": "<UTC>", "score": 7,
  "transcripts": "<as in report.json>"
}
```

## A later round — Fix-verify

This is the round a pull request sees most: it is run again after every batch of fixes, until
it comes back dry or the third round ends the review. It reads the fix diff alone, so it is short and
it re-raises nothing an earlier round already settled.

On a pull request `begin` opens it as it opens a first round: the fix diff since the last review, the
checks run once in the repository, and `tasks.md`, each task with what the implementer claims and
replied. The verifier reads the checks and runs none itself. The rendered surface and the dependents
are settled and stay settled. `args.json` is ready as written; add to it only:

- `raised`: each nitpick the human raised, as the earlier round's `result.json` holds it;
- to `prior`: what this round should look hardest at, when you know it.

For a branch, run `probe.mjs` with `--later` and the last review's commit as `--base`, write the last
task list, its declined tasks left out, to `[scratchpad]/tasks.md`, and add `tasks` (its path) and
`fixRange` (the commits since the review, plus any uncommitted changes) to `args.json`.

Then run Step 3's calls. `start` writes one `fix-verify` brief in place of the raisers', and an
investigator's for each nitpick in `raised`: a confirmed one is a task, not a deferred nitpick. The
result adds `tasks`, each `correct`, `broken` or `open`. A new nitpick never holds the round from
`dry`; a broken nitpick fix is a defect the fix made, and does.

Leave the pull request's QA steps to the QA run that follows a dry round. Open a browser here for two
things: to settle a candidate that turns on what a page does, and to take the screenshots the pull
request's body needs.

Then close the round as step 5 says.

## Traps

- **`Checks: pass` is a claim, not evidence.** Run them yourself, in the repository, every round.
  A fix can be broken in ways no check covers, so
  green and broken sit together comfortably — 3 of 15 fixes came back wrong in the reference run,
  2 of them new bugs the review introduced. Ask where the command ran, too: an implementer that
  runs the gate inside its own sandbox copy reports a true `pass` about a tree nobody is shipping.
- **An unproved minor is free to raise and costly to apply.** In the reference run the unproved
  minors produced one invented anchor, one refuted claim, two that were not actionable, one that
  predated the range — and the only harmful fix of the review. A minor is proved like a major
  before it becomes a task.
- **An implementer that improvises writes the bug nobody reads.** The fix is the last point the
  diff changes and the first point no reviewer is watching. Fix-verify exists for it.
- **A rendered surface skips itself.** Left as a condition an agent evaluates under load, the
  browser pass is the one that gets dropped. The reference run reached round 3 before anyone loaded
  the page, and that one browser turn found the worst bug in the PR. The probe settles it
  once so nobody re-decides it at midnight.
- **A fix names fewer sites than its own problem does.** A reviewer writes "neither call site does
  X" with three sites present, then patches two. The `sites` field exists to make that impossible;
  do not write a task from a finding without one.
- **A two-ref diff hides the round.** `git diff <base> HEAD` skips every uncommitted fix, and an
  untracked file is missing whichever refs you pin. Check `git status` before Step 3.
- **A merge mid-review invalidates it.** If the branch needs the base branch merged, do it BEFORE
  step 1. A reviewer judging against stale context reports rules the repository no longer keeps.
- **A scratch file inside the repo dirties `git status`,** which the implementer reads. The
  scratchpad sits outside it and needs no `.gitignore` entry.
- **Dimensions do not converge, and that is the design working.** Independent reviewers
  overwhelmingly flag disjoint sets of locations. Expect each dimension to return candidates the
  others missed. Two dimensions raising one defect is a strong signal, and the judge's
  `merged_with` shows it.
