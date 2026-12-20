# Land the pull request plan

The second half of [`weekly-review`](SKILL.md): land the approved pull requests, as many at once as
the plan allows, then file what is left on GitHub.

Until the issues are filed, `plan.json` in the run folder is the record. On each pull request's entry,
set `pr` to its number once it is open, `merged` to `true` once it lands, or `dropped` to the reason it
will not. A resumed run starts from there.

## Security advisories

Before the first planned pull request, file each approved security finding as a draft private
security advisory on the repository, most severe first. Fix a `confirmed` one in the advisory's
temporary private fork, and merge it from there. Give the user each advisory's link.

**Done when:** every approved security finding has a draft advisory, and the user has its link.

## The loop

Re-run `scripts/report.mjs` after any change the user made to the plan. Keep up to five pull requests
in flight. Start one as soon as a slot is free and every pull request it waits for, its `after` in the
report, is merged. Run these steps for each.

### 1. Build it

Dispatch one subagent, in its own worktree cut from today's default branch. Brief it with:

- the plan entry, and the paths of the findings files with the ids it carries. It reads each finding
  whole: a summary of yours drops parts of the fix.
- the files other pull requests in flight own, which it leaves alone.
- its first step: re-read each finding against today's code, and report one that no longer holds
  instead of building it.
- its bounds: make only the changes those findings need, run the project's checks, and open a draft
  through `/create-pr` with the finding ids in its body and `Closes <owner>/<repo>#<n>` for each
  finding's `ticket` the change finishes.

A check that fails only by timeout, in a file the pull request does not touch, is the machine under
load: run that file again alone, and report both runs.

**Done when:** the draft pull request is open and the project's checks pass on it.

### 2. Hand it over

Give the pull request to the project's review process. Where a software factory serves the
repository, hand over by applying the trigger label the user picked; from then on the branch is the
factory's, so push nothing until it hands back.

Run `scripts/prs.mjs wait <owner/repo> <number>...` in the background on every pull request handed
over. It returns when one needs you.

**Done when:** the pull request is under review, and `plan.json` holds its number.

### 3. Land it

Run `scripts/prs.mjs land <owner/repo> <number>`, the **gate**. It merges only the head it checked.

- **Exit 0:** merged. Watch CI on the default branch: a red run there stops every other merge until
  it is fixed.
- **Exit 2:** a check failed. Read why, fix it or send it back to review, then run the gate again. A
  timeout in code the change does not touch earns one re-run of that job.
- **Exit 3:** the owner's call: a blocked QA scenario, a migration, a dependency change, or a check
  nobody ran. Try first to clear it, by running the blocked scenario yourself with `/run-qa`. Then
  ask the user, quoting each line the gate printed, and pass `--owner-approved` only on their yes to
  this pull request.

A pull request marked `owner merges` is the user's to merge, or to approve by name.

**Done when:** `plan.json` says the pull request is merged and the default branch is green, or says
why it is dropped.

## File what is left

Once every planned pull request is merged or dropped, bring the follow-ups up to date:

- Add what the run turned up and did not fix: a finding with its follow-up for a piece of work, or
  one line in `plan.json`'s `notes` array, such as a QA step nobody could run.
- Re-read each follow-up against today's code, since the merged pull requests changed it, and drop
  or correct what no longer holds.

Run `scripts/report.mjs` again, then file, assigned to the user:

1. The parent issue, titled `Weekly review <date>`, from `issue.md`.
   It and every sub-issue carry the `weekly-audit` label: create it in a repository that lacks it.
2. Each `sub-issues/<id>.md`, with `gh issue create --parent <n>` and the title from its first line.
   Then swap its `SUB-ISSUE-<id>` in the parent issue for the new `#<number>`. Use the labels the
   repository already has; a `decision` label, where it exists, marks one that waits on the user.
3. On each `ticket` item's issue, a comment with what this run adds to it, if anything.

A run that has to stop early files now, with its unmerged pull requests unticked: the run folder is
temporary, and nothing else holds the follow-ups.

**Done when:** the parent issue is live with no `SUB-ISSUE-` left in it.

## Finish

Check that each issue a merged pull request finished is closed. The parent issue stays open while it
has an open sub-issue or an unticked leftover; close it, and any earlier one, that has neither.

Tell the user what merged, what was dropped, each QA step nobody could run, each security advisory
with its state, and each sub-issue that waits on them. A sub-issue moves when they are ready for it:
`/grilling` on the issue settles the decision, then `/create-spec` turns it into work, or it closes
with the reason.
