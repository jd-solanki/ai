---
name: software-factory
description: Hand a spec or a pull request to the software factory with its trigger label, and resume a run that handed work back.
argument-hint: "[issue or pull request]"
disable-model-invocation: true
metadata:
  optional:
    - skill: create-spec
---

# Software factory

The software factory runs agents on this repository's GitHub work items. A **trigger label**
(`agent:<verb>`) on an issue or pull request starts a run on the factory machine. When a run ends,
the factory reads GitHub and applies the next trigger label itself, until the pull request is ready
for review or the work waits on a human.

Your job is the label, not the work. Apply one trigger label with `gh`, confirm the claim, report,
and stop. The factory's runs implement, review, fix and run QA.

The factory's code is the source of truth for every label and hand-off: `TRIGGERS` in
`apps/software-factory/src/session.ts` and `NEXT_STEPS` in `apps/software-factory/src/hand-off.ts`
of `jd-solanki/ai`. A clone may sit on this machine at
`~/Projects/github/jd-solanki/ai/apps/software-factory`. Read those files when a case below does
not fit.

## Before the label

1. **Served**: `gh label list --search agent:` lists the trigger labels. With none, the repository
   is not set up: tell the user, pointing at Add a project in the factory's `README.md`.
2. **Free**: the work item carries no working label (`agent:<verb>ing`). A trigger label applied
   while one is on is removed and starts nothing.
3. **Reachable**, when the factory clone is on this machine: `pnpm factory:check` from the clone's
   root prints `Reachable from the internet`. Otherwise the label's delivery fails: tell the user
   to start the factory.

## Start

| Work | Trigger label | On |
| --- | --- | --- |
| Spec to a pull request ready for review | `agent:implement` | an issue carrying `issue:spec` |
| An open pull request to ready: review, fix, QA | `agent:review` | the pull request |
| A Renovate dependency update | `agent:upgrade` | a pull request carrying `⬆️ Renovate` |

Apply it with `gh issue edit <n> --add-label <label>` or `gh pr edit <n> --add-label <label>`.

Work with no spec yet gets one from `/create-spec`, which files the `issue:spec` issue and never
applies the label. The user reads the spec before an unattended run spends budget on it, so apply
`agent:implement` once they say go. A spec blocked by another gets it once that one has merged.

`agent:shepherd` is an experimental single-session path for a pull request. Apply it only when the
user names it.

The step is done when the trigger label has swapped for its working label: check with
`gh issue view <n> --json labels` or `gh pr view <n> --json labels` after a minute. A trigger label
still on means the factory never received it.

## Continue after a hand-back

A run that hands its work item to no agent adds `agent:handed-back`, assigns whoever applied the
label, and writes one **factory comment** on it, opening with `<!-- factory -->`, that says why.
Read it, then:

| The factory comment says | Do |
| --- | --- |
| the run crashed or failed to start: "Apply `<label>` again to retry" | re-apply that trigger label |
| it could not remove its working label | remove the working label, then re-apply the trigger label |
| no open draft pull request from `spec/<n>` | re-apply `agent:implement`: it resumes where it stopped |
| the review ended | the user settles the open findings, then `agent:fix` while threads stay open, else `agent:review` |
| no review verdict, or no commit the factory can read | re-apply `agent:review` |
| a fix left threads unresolved with no reply | re-apply `agent:fix` |
| QA ended with scenarios still failing | the user decides each failure, then `agent:fix` |
| no QA verdict | re-apply `agent:verify` |
| marked ready for you to merge, or a Renovate pull request stays a draft | nothing: the merge is the user's |

A spec stopped at a HITL issue carries a comment from the Implementer instead, naming the HITL
issues. The user does each one and applies `issue:HITL-done` to it, then `agent:implement` goes back
on the spec.

The findings and failures a review or QA run leaves are the user's call: relay them, recommend, and
let the user decide. A review's third round is its last, so past it every review round that leaves
tasks ends again: one more `agent:fix` buys one more fix and review, and a dry review then carries
on to QA. QA's third run ends the same way.
