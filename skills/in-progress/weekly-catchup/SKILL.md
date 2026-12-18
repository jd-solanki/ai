---
name: weekly-catchup
description: Write the weekly catch-up for the team lead — where the project is heading, where it stands, and what they need to know — from git, GitHub, Jira and this week's agent chats.
argument-hint: "[since YYYY-MM-DD]"
disable-model-invocation: true
---

# Weekly catch-up

The **catch-up** is what the team lead reads before the weekly meeting. They know the
project but not the week. They want three answers in one minute: where the project is
**heading**, where it **stands**, and what they **need to know**. The week's activity is
evidence for those answers, never the answer itself: no commit lists, no file names.

The project is the repository you are invoked from. The **window** runs from Monday of
this week, 00:00 local time, to now, unless the user gave a start date.

## 1. Gather

Run every source below in parallel. Fetch first: `git fetch --all --prune`.

| Source | How |
| --- | --- |
| Who I am | `git config user.name`, `gh api user --jq .login`. Jira's `currentUser()` covers Jira. |
| Commits | `git log --all --no-merges --since=<start> --format='%h\|%ad\|%an\|%s' --date=short`. Count by author. |
| Releases | Find the production and integration branches in `CONTRIBUTING.md` or the project context. `git rev-list --count <prod>..<integration>` and `git log -1 <prod>` say what is live and what waits for the next release. |
| Pull requests | `gh pr list --state all --search "updated:>=<start>" --limit 200 --json number,title,state,isDraft,author,createdAt,mergedAt,baseRefName`, then every open PR. Split bots, such as Renovate, from people. |
| Issues | `gh issue list --state all --search "updated:>=<start>" --limit 200 --json number,title,state,author,createdAt,closedAt,assignees` |
| Jira | `acli jira workitem search --jql 'assignee = currentUser() AND (created >= "<start>" OR updated >= "<start>") ORDER BY created' --fields key,summary,status,issuetype,priority --limit 100`. `created` is not a valid `--fields` value. |
| Core Loop chats | `search-chats` with `scope: "all"` and `after: <start>`. Keep chats whose folder is the project: its main checkout (first line of `git worktree list`) or any folder beside a Core Loop worktree of it (`~/.core-loop/wt/<project-id>/*`). Read each kept chat's outline with `read-chat`; read the last reply of any chat that settled a decision, a risk or a plan. |
| Claude Code sessions | `~/.claude/projects/` holds one folder per working path: the path with every character outside `[A-Za-z0-9]` turned into `-`. Take the main checkout's folder and every folder that starts with it (its worktrees). Read each `*.jsonl` changed in the window: the user's messages say what was asked. Folders named `implement-<N>`, `review-pr-<N>` or `verify-pr-<N>` are pipeline runs on PR or issue `<N>`: count them; their PR already tells the story. |

Leave out chats and sessions about other projects or personal tasks. A source that is
missing or refuses (no CLI, no login, not in Core Loop) is marked unavailable, with the
reason, and the catch-up says so in its last line.

**Done when** every source has returned a list or is marked unavailable.

## 2. Make sense of it

- Group the week into **workstreams**: a feature, a client request, a release, an
  upgrade. Every merged PR, every new ticket and every chat that changed something
  belongs to one.
- Give each workstream its **state**, proven by a source: live in production (on the
  production branch), waiting for release (on the integration branch only), in review (an
  open PR or a ticket "In Review"), in progress (a branch or a chat with no PR), planned
  (a ticket only).
- **Direction** comes from where the workstreams and the new tickets point together. Name
  where the product is going, not what was done: "the app becomes the shipping hub other
  systems ask", backed by the tickets and PRs that show it.
- **Need to know** comes mostly from the chats: risks, decisions waiting on someone,
  dates, anything switched off on purpose, anything the client asked for.

**Done when** every merged PR and new ticket sits in a workstream, and every state can name
its source.

## 3. Write

Fill this shape. Leave a section out when it would be empty. Reference PRs as `#N` and
tickets by key, in brackets after the sentence, so the sentence reads without them.

```markdown
# Weekly catch-up: <project> · <start> to <end>

**In one line:** <on track | at risk | blocked>: <why, in one sentence>.

## Where we are heading
- <a direction, one line> (<evidence>)

## Where we stand
| Workstream | State | What changed this week |
| --- | --- | --- |

## What you need to know
- <a risk, a decision we need, a date, or something switched off on purpose>

## Next week
- <the next step of a workstream, or a ticket we pick up>

<one line: sources used, and any marked unavailable>
```

- **Heading**: two to four directions.
- **Where we stand**: one row per workstream, its outcome for a user, never its
  mechanics. Upkeep, such as dependency updates and test fixes, shares one row, unless
  it changed something people notice.
- **Need to know**: at most five, the most important first. Each says who must act, if
  anyone.
- Plain words a lead skims in a minute: no commit hashes, no file paths, no code terms
  the lead does not use.

**Done when** the catch-up reads in a minute, and every claim in it traces to a source
from step 1.

## 4. Hand over

Print the catch-up in the chat, ready to paste. Below it, outside the catch-up, list what
you were unsure of: a state you could not prove, or a chat you could not place.
