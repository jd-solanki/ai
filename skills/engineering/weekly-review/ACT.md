# Land the pull request plan

The second half of [`weekly-review`](SKILL.md): land the approved pull request plan from the
report, one pull request at a time, in the plan's order.

## Security advisories

Before the first planned pull request, file each approved security finding as a draft private
security advisory on the repository, most severe first. Fix a `confirmed` one in the advisory's
temporary private fork, and merge it from there. Give the user each advisory's link.

**Done when:** every approved security finding has a draft advisory, and the user has its link.

## The loop

Run these steps for each planned pull request, then start the next one. Only one planned pull
request is open at a time.

### 1. Start from today's code

Update the default branch. Re-read each finding in this pull request against today's code; the
code may have moved since the report. A finding that no longer holds leaves the pull request, with
a note in the report.

**Done when:** every finding in this pull request still holds on the up-to-date default branch.

### 2. Build it

Dispatch one subagent for the pull request. Brief it with the finding ids, the report's fields for
each finding, the files, the risk, what a reviewer must check, and the base branch. It makes only
the changes those findings need, runs the project's checks, and opens a draft through `/create-pr`
with the finding ids in its body.

**Done when:** the draft pull request is open and the project's checks pass on it.

### 3. Report it

Give the user the pull request link, what changed, the check results, and anything the subagent
could not verify. Hand it to the project's review process, and update its Status in the report.

**Done when:** the user has the link and the report shows the pull request as open.

### 4. Wait for the merge

The user reviews, asks for changes, and merges. Carry each requested change to the subagent that
built the pull request, or a new one with the same brief. After the merge, mark the pull request
merged in the report and pull the default branch.

**Done when:** the pull request is merged and the default branch is pulled; then go back to step 1
for the next planned pull request.

## Finish

When the last planned pull request is merged, re-open the report for the user. Its Status column
shows every planned pull request merged or dropped, and the Not planned list is unchanged.
List each security advisory in chat with its state.
