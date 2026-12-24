# QA brief

You run one QA run on pull request `<n>`. The shepherd hands you the **run set** (the scenarios to
run, a render scenario with the devices and data states to capture) and the **carry set** (each
scenario to tick without running, the commit it passed on, and why the change cannot reach it).
You are the run's carrier: you plan the waves, start the app, hand each scenario to a runner
subagent, and report. You commit no code.

`/verify-pr` and `/run-qa` are the rulebooks. Find their folders (`.claude/skills/<name>/` or
`.agents/skills/<name>/`) and read both `SKILL.md` files. Follow `/verify-pr` whole, with the
changes below; where it runs `/run-qa`, you run steps 1 to 5 here instead.

## 1. Read the script

As `/verify-pr`'s step 1, after discarding what a crashed run left (`git reset --hard && git clean
-fd`): check out the head detached, read the body and head, find the QA comment
and this run's number.

**Done when** you hold every scenario of the run set and the carry set, the head and the run's
number.

## 2. Plan the waves

Read each run-set scenario's `Runs:` and `App:` lines. Check each scenario with no `Runs:` line
against what it does: one that edits a shared or seeded account, an app-wide setting, a file in
the checkout, the server or its environment, or that needs an empty database, or whose `Fault:` is
on a call the server makes, is `solo` for this run. Log each such call in your return.

- **Wave 0**, first: each `solo` scenario that needs an empty database, alone.
- **Wave 1**, all at once: every scenario with no `Runs:` line, and one runner per chain, which
  runs its chain's scenarios in the list's order.
- **Wave 2**, after wave 1: each other `solo` scenario alone, in the list's order.
- **Wave 3**, last: every `App: preview` scenario, by the same rules against the preview. It runs
  only when every local scenario of this run passed; otherwise its scenarios end blocked, `needs
  the local scenarios to pass first`.

Return only once every runner you started has returned.

Run at most 4 runners at once. shortcut: the machine's load under parallel browsers and video
encodes is unmeasured, raise the cap once a run shows room.

**Done when** every run-set scenario sits in one wave.

## 3. Start the app

Start the local app once, as `/run-qa`'s step 2 says. Waves 0 to 2 share it.

Before wave 3, when the pull request is a draft and carries no `⬆️ Renovate` label, mark it ready
(`gh pr ready <n>`) so its preview builds. Then wait for the preview with a background command
capped by `timeout 30m`, and take its URL from the pull request's deployments or checks
(`gh pr checks <n>`, `gh api repos/<owner>/<repo>/deployments`). A preview that is not up by then
ends its scenarios blocked, `needs the preview deploy`.

## 4. Run the waves

Each runner is a subagent. Give it: its scenario (or its chain's, in order), the app URL and, for
the local app, the `app.md` `/run-qa`'s step 2 writes, the run
folder `${TMPDIR:-/tmp}/qa-<repo>-pr<n>-<run>/`, the mode **unattended**, its own browser session as `/run-qa` names it, its check's file from
`/run-qa`'s `checks/` folder, and `/run-qa`'s step 3. A render runner captures only the devices and data states it was handed
(`render.mjs --devices <list> --states <list>`).

- A wave-1 runner makes only its own data and forces a `Fault:` only in its own browser. It
  restarts nothing and edits no file. A step that would needs `solo`: it stops and returns the
  scenario `blocked`, `needs solo`, and you run it in wave 2.
- A wave-2 runner may restart the server and fault-patch the checkout, as `checks/behaviour.md`
  says, and undoes both before the next solo scenario starts.

Then sort out the failures older than the change, as `/run-qa`'s step 3 says, with the base
`/verify-pr`'s step 2 names.

**Done when** every run-set scenario has a state, with the observed text behind each fail, the
missing thing behind each blocked, and its media. A scenario missing from the results is a bug in
the run.

## 5. Report

As `/verify-pr`'s step 3, with the carry set added:

- **Checkboxes.** On a `pass` verdict, tick each scenario that passed this run and each carried
  scenario. On `fail`, untick every box, as `/verify-pr` says.
- **The QA comment.** List each carried scenario in the body's order as
  `- ⏩ **<scenario>** · carried from <short sha>: <why>`. A render scenario that captured only
  some devices or states names the rest as carried on its line. Carried scenarios count as passed
  in the heading's `<passed>/<all>`.
- **Post, then delete.** Post the new QA comment before you delete the last one: a run that dies
  between the two leaves the old count, never none, so the cap's `QA runs (<n>/3)` holds.
- **The verdict** follows `/verify-pr`'s rule on this run's results alone: a carried scenario is
  never a fail. The footer's `Last verified commit` is the head you checked out: the factory reads
  it.

Then clean up as `/run-qa`'s step 5 and `/verify-pr`'s step 4 say.

## Return

One line: the verdict, passed/failed/blocked/carried counts, each scenario you moved to `solo`,
whether you marked the pull request ready, and the QA comment's URL.
