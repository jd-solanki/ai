# Shepherd

confidence: provisional — an experiment run beside the pipeline; which steps it may skip, and
whether it replaces the static hand-offs, are still moving.

## Words

**Shepherd**:
The agent `agent:shepherd` requests: one run that takes a pull request to ready, picking the
review, fix and QA work its change needs and handing each to a subagent.
_Avoid_: babysitter, orchestrator, coordinator

**Scope**:
How much of a step the Shepherd runs: a review's `light`, `full` or `fix-verify`, and the QA
scenarios, devices and data states it runs rather than carries.
_Avoid_: depth (a render check's own word), level

**Carried scenario**:
A QA scenario ticked on a head without running, because it passed on an earlier commit the change
since cannot reach.
_Avoid_: skipped scenario, cached pass

**Wave**:
The QA scenarios that run at once: first everything unmarked plus each chain, then each `solo`
scenario alone.
_Avoid_: batch, group

## Rules

- The Shepherd runs beside the static pipeline, never inside it: no static hand-off applies
  `agent:shepherd`, and a run's end hands it to no other agent.
- Static code checks the Shepherd's stop: ready only when the head has a dry review and, with QA
  scenarios, a passing QA report naming the head and newer than the body's last edit. Every other
  end of a Shepherd run, a crash or an unreadable GitHub included, goes back to draft and to the
  human.
- The Shepherd and the pipeline never hold one pull request at once.
- The Shepherd reuses the pipeline's skills as rulebooks and writes their comments with their
  markers, so a pull request reads the same whichever ran.
- The pipeline's skills stay as they are for the Shepherd: what differs lives in
  `shepherd-pr`'s own briefs.
- Every call the Shepherd makes, a skip and a carry included, goes in its one log comment.
- A QA scenario's `Runs:` line says what it may run beside; no line means it touches only data it
  made. `App: preview` marks one that needs the preview deploy.

## Reasons

- An experiment beside the pipeline: the static hand-offs spend a full review and every QA
  scenario on a one-line fix, and a draft builds no preview, so preview QA waited on a human. A
  session reading the change can pick less, and the A/B shows whether its picks hold.
- The gate stays static, against the pipeline's reason that a session forgets its last action:
  what the Shepherd forgets, or misjudges, fails the gate rather than reaching ready.
- The Shepherd may mark a draft ready mid-run because preview QA needs it, and only as late as it
  can: after a dry review of the head and every local scenario passed. Static code puts it back to
  draft on any other end, so ready still means reviewed and tried.
- A body edited after the QA pass voids it: a rewrite unticks every box and can change the
  scenarios, and the gate cannot tell which.
- A QA pass counts only for the commit its report names, because a carried scenario ran on an
  earlier one: the Shepherd vouches that the change since cannot reach it.
- QA runs in waves because, on one served repo's 14-scenario pull request, 3 groups that made
  their own data ran in parallel in 21 minutes where one at a time took 138. The waves keep what
  collided apart: shared accounts, app-wide settings, server restarts, fault patches.
- Subagents replace the Workflow tool so the factory is not tied to one agent's tools.

## Fences

- **A Shepherd that ends its turn while waiting ends its run.** A clean stop is a turn with no
  background work, so a wait for a preview or a check must run as a background command, and one
  capped by a timeout: a wait that never ends holds the claim with nobody told.
  `skills/in-progress/shepherd-pr/SKILL.md`
- **A dependency update is never marked ready for a preview.** Marking it ready runs its CI on a
  head the next merge leaves behind; its preview scenarios stay blocked for the human.
  `skills/in-progress/shepherd-pr/SKILL.md`

## Where it lives

`skills/in-progress/shepherd-pr/` (the Shepherd and its briefs),
`apps/software-factory/src/hand-off.ts` (`NEXT_STEPS`: its gate), `apps/software-factory/src/session.ts`
(`TRIGGERS`: its label and what its session may do)
